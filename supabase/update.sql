-- RUNiA · activar las actualizaciones automáticas de la base de datos.
-- Solo hace falta si instalaste RUNiA antes de diciembre de 2026 (las instalaciones nuevas ya lo traen en schema.sql).
-- Supabase → SQL Editor → New query → pega esto → Run.

create or replace function runia_exec(sql text) returns void
language plpgsql security definer set search_path = public as $$
begin
  execute sql;
end $$;
revoke all on function runia_exec(text) from public;
revoke all on function runia_exec(text) from anon, authenticated;
grant execute on function runia_exec(text) to service_role;
