// La base de datos compartida. Se aplica UNA vez, de golpe (o entra todo o no cambia nada).
//
// Las tablas de siempre pasan a un esquema que no se ve desde fuera ("runia") y ganan un dueño (user_id).
// En su sitio quedan unas vistas con el mismo nombre que SOLO enseñan las filas de la persona que dice la cabecera
// x-runia-user. Si la app se olvida de decir quién es, no sale nada: el filtro está en la base de datos, no en cada consulta.

const TABLES = ["profile", "activities", "wellness_daily", "planned_workouts", "messages", "kv"] as const;
export const DATA_TABLES = TABLES;

const view = (t: string) => `
  create view public.${t} as select * from runia.${t} where user_id = (select public.runia_uid()) with cascaded check option;
  revoke all on public.${t} from public, anon, authenticated;
  grant select, insert, update, delete on public.${t} to service_role;`;

export const MULTI_SQL = `
do $multi$
declare dueno uuid;
begin
  perform pg_advisory_xact_lock(72814);
  if to_regclass('runia.profile') is not null then return; end if;

  create schema runia;
  revoke all on schema runia from public, anon, authenticated;

  -- Copia de seguridad de todo, tal como estaba
  create schema if not exists runia_copia;
  revoke all on schema runia_copia from public, anon, authenticated, service_role;
  ${TABLES.map((t) => `create table runia_copia.${t} as table public.${t};`).join("\n  ")}

  -- Personas, invitaciones y ajustes de la app (solo los lee el servidor)
  create table public.cuentas (
    id uuid primary key default gen_random_uuid(),
    email text unique check (email = lower(email)),
    nombre text,
    clave_hash text,
    rol text not null default 'miembro' check (rol in ('dueno', 'miembro')),
    sesion int not null default 1,           -- al subirlo se cierran sus sesiones
    activa boolean not null default true,
    creada timestamptz not null default now(),
    ultima_sync timestamptz,
    ultimo_error text
  );
  create unique index cuentas_un_dueno on public.cuentas (rol) where rol = 'dueno';
  create table public.invitaciones (
    hash text primary key,                   -- nunca se guarda el enlace, solo su huella
    tipo text not null default 'alta' check (tipo in ('alta', 'clave')),
    nota text,
    cuenta_id uuid references public.cuentas(id) on delete cascade,
    creada timestamptz not null default now(),
    caduca timestamptz not null,
    usada timestamptz
  );
  create table public.intentos (quien text not null, cuando timestamptz not null default now());
  create index intentos_idx on public.intentos (quien, cuando desc);
  create table public.ajustes_app (clave text primary key, valor jsonb);
  ${["cuentas", "invitaciones", "intentos", "ajustes_app"].map((t) => `alter table public.${t} enable row level security; revoke all on public.${t} from public, anon, authenticated; grant all on public.${t} to service_role;`).join("\n  ")}

  insert into public.cuentas (nombre, rol) select nullif(trim(name), ''), 'dueno' from public.profile where id = 1;
  select id into dueno from public.cuentas where rol = 'dueno';
  if dueno is null then insert into public.cuentas (rol) values ('dueno') returning id into dueno; end if;

  -- Quién pregunta. La red de seguridad 'compat' solo se enciende para volver a la versión anterior de la app.
  create function public.runia_uid() returns uuid language sql stable security definer set search_path = '' as $f$
    select coalesce(
      nullif(current_setting('request.headers', true)::json ->> 'x-runia-user', '')::uuid,
      (select (valor #>> '{}')::uuid from public.ajustes_app where clave = 'compat'))
  $f$;
  revoke all on function public.runia_uid() from public, anon, authenticated;
  grant execute on function public.runia_uid() to service_role;

  alter table public.planned_workouts drop constraint if exists planned_workouts_activity_id_fkey;
  ${TABLES.map((t) => `
  alter table public.${t} set schema runia;
  alter table runia.${t} add column user_id uuid;
  execute format('update runia.${t} set user_id = %L where user_id is null', dueno);
  alter table runia.${t} alter column user_id set not null, alter column user_id set default public.runia_uid(),
    add constraint ${t}_dueno foreign key (user_id) references public.cuentas(id) on delete cascade;`).join("")}

  alter table runia.profile drop constraint profile_pkey, add primary key (user_id);
  alter table runia.activities drop constraint activities_pkey, add primary key (user_id, id);
  alter table runia.wellness_daily drop constraint wellness_daily_pkey, add primary key (user_id, date);
  alter table runia.kv drop constraint kv_pkey, add primary key (user_id, key);
  alter table runia.planned_workouts add constraint planned_workouts_activity_id_fkey
    foreign key (user_id, activity_id) references runia.activities (user_id, id) on delete set null (activity_id);
  drop index if exists runia.activities_date_idx; create index activities_date_idx on runia.activities (user_id, local_date desc);
  drop index if exists runia.planned_date_idx; create index planned_date_idx on runia.planned_workouts (user_id, date);
  drop index if exists runia.messages_created_idx; create index messages_created_idx on runia.messages (user_id, created_at desc);

  -- Las claves de cada uno, cifradas por la app
  create table runia.claves (
    user_id uuid primary key default public.runia_uid() references public.cuentas(id) on delete cascade,
    cifrado text not null,
    cambiada timestamptz not null default now()
  );
  alter table runia.claves enable row level security;
${TABLES.map(view).join("")}${view("claves")}
  notify pgrst, 'reload schema';
end $multi$;`;

/** Volver a la app anterior sin perder nada: con esto, lo que no dice quién es se toma como del dueño. */
export const COMPAT_ON = `insert into public.ajustes_app (clave, valor) select 'compat', to_jsonb(id::text) from public.cuentas where rol = 'dueno' on conflict (clave) do update set valor = excluded.valor;`;
export const COMPAT_OFF = `delete from public.ajustes_app where clave = 'compat';`;
