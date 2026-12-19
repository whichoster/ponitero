-- Solo datos administrados por ponitero y las cuentas con contraseña.
-- Las consultas de inventario nunca devuelven filas de negocio ni contraseñas.
with incluidas as (
  select oid, relnamespace::regnamespace::text || '.' || relname as nombre
  from pg_class
  where relkind = 'r' and (relnamespace = 'campo'::regnamespace
    or oid in ('auth.users'::regclass, 'auth.identities'::regclass))
)
select jsonb_build_object(
  'postgres', current_setting('server_version_num')::int / 10000,
  'migraciones', (select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'auth', (select max(version) from auth.schema_migrations),
  'tablas', (select jsonb_agg(nombre order by nombre) from incluidas),
  'columnas', (select jsonb_agg(jsonb_build_array(i.nombre, a.attname, format_type(a.atttypid,a.atttypmod),
      a.attnotnull, a.attgenerated, a.attidentity) order by i.nombre, a.attnum)
    from incluidas i join pg_attribute a on a.attrelid=i.oid
    where a.attnum>0 and not a.attisdropped),
  'secuencias', (select jsonb_agg('campo.' || sequencename order by sequencename)
    from pg_sequences where schemaname='campo' and increment_by=1),
  'disparadores', (select jsonb_agg(jsonb_build_array(i.nombre,tgname) order by i.nombre,tgname)
    from incluidas i join pg_trigger t on t.tgrelid=i.oid
    where not t.tgisinternal and t.tgenabled='O'
      and (i.nombre like 'campo.%' or t.tgname='campo_solicitud_acceso')),
  'otrosServicios', (
    exists(select from storage.objects) or exists(select from storage.buckets)
    or exists(select from auth.mfa_factors) or exists(select from auth.webauthn_credentials)
    or exists(select from auth.identities where provider <> 'email')
    or exists(select from auth.users where is_sso_user or is_anonymous)
  )
);
