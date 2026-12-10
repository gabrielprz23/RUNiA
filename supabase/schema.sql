-- RUNiA · esquema de base de datos
-- Pégalo entero en Supabase → SQL Editor → New query → Run.

-- Perfil del atleta (una sola fila)
create table if not exists profile (
  id int primary key default 1 check (id = 1),
  name text,
  about text,              -- quién eres, marcas, historial (se rellena en la bienvenida)
  goals text,              -- objetivos y carreras
  race_name text,          -- próxima carrera
  race_date date,
  coach_notes text,        -- cosas que el entrenador ha aprendido de ti
  weekly_schedule jsonb,   -- semana tipo
  updated_at timestamptz default now()
);
insert into profile (id) values (1) on conflict (id) do nothing;

-- Actividades que llegan de Garmin
create table if not exists activities (
  id bigint primary key,           -- id de la actividad en Garmin
  sport text not null,             -- running | hybrid | padel | crossfit | other
  garmin_type text,
  name text,
  start_time timestamptz not null,
  local_date date not null,
  distance_m numeric,
  duration_s numeric,
  elapsed_s numeric,
  avg_hr int,
  max_hr int,
  avg_speed numeric,               -- m/s
  elevation_gain numeric,
  cadence numeric,
  calories numeric,
  training_effect numeric,
  rpe int,                         -- 1-10, tu esfuerzo percibido
  feel text,                       -- tus sensaciones
  user_note text,
  splits jsonb,
  raw jsonb,
  analysis jsonb,                  -- análisis del entrenador
  analyzed_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists activities_date_idx on activities (local_date desc);

-- Datos de salud diarios
create table if not exists wellness_daily (
  date date primary key,
  resting_hr int,
  hrv_last_night int,
  hrv_weekly_avg int,
  hrv_status text,
  sleep_seconds int,
  sleep_score int,
  body_battery_high int,
  body_battery_low int,
  stress_avg int,
  raw jsonb,
  updated_at timestamptz default now()
);

-- Plan de entrenamiento
create table if not exists planned_workouts (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  slot text not null default 'unico',     -- manana | tarde | unico
  sport text not null,                    -- running | hybrid | padel | crossfit | descanso
  title text not null,
  details text,
  why text,
  target jsonb,                           -- distancia, ritmos, zonas...
  status text not null default 'planned', -- planned | done | skipped | changed
  change_note text,
  activity_id bigint references activities(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists planned_date_idx on planned_workouts (date);

-- Conversación con el entrenador
create table if not exists messages (
  id bigint generated always as identity primary key,
  role text not null check (role in ('user', 'coach')),
  kind text not null default 'chat',      -- chat | analysis | plan | weekly
  content text not null,
  meta jsonb,
  created_at timestamptz default now()
);
create index if not exists messages_created_idx on messages (created_at desc);

-- Ajustes internos (token de Garmin, última sincronización...)
create table if not exists kv (
  key text primary key,
  value jsonb,
  updated_at timestamptz default now()
);

-- Seguridad: nadie puede leer las tablas desde fuera.
-- La app entra con la clave secreta desde el servidor, que se salta estas reglas.
alter table profile enable row level security;
alter table activities enable row level security;
alter table wellness_daily enable row level security;
alter table planned_workouts enable row level security;
alter table messages enable row level security;
alter table kv enable row level security;

-- Permisos para la clave secreta de la app (los proyectos nuevos de Supabase ya no los dan solos)
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- Actualizaciones automáticas: la app aplica sola los cambios de base de datos que traigan las versiones nuevas.
-- Solo la puede usar la clave secreta de la app (nadie desde fuera).
create or replace function runia_exec(sql text) returns void
language plpgsql security definer set search_path = public as $$
begin
  execute sql;
end $$;
revoke all on function runia_exec(text) from public;
revoke all on function runia_exec(text) from anon, authenticated;
grant execute on function runia_exec(text) to service_role;
