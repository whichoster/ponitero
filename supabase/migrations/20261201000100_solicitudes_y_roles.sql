alter table campo.members drop constraint members_role_check;
alter table campo.members
  add check (role in ('administrador','encargado','estibador')),
  add column solicitar_viajes boolean not null default true,
  add column capturar_tickets boolean not null default true,
  add column capturar_gastos boolean not null default true,
  add column revisar_operaciones boolean not null default false,
  add check (not revisar_operaciones or role='encargado');

update campo.members set revisar_operaciones=true where role='encargado';
insert into campo.members(business_id,user_id,role)
select id,owner_id,'administrador' from campo.businesses
on conflict (business_id,user_id) do update set role='administrador',revisar_operaciones=false;

alter table campo.audit add column privado_super boolean not null default false;
update campo.audit a set privado_super=true
where exists(select 1 from campo.platform_admins p where p.user_id=a.actor_id);

create table campo.solicitudes_acceso (
  negocio uuid not null references campo.businesses(id),
  usuario uuid not null references auth.users(id) on delete cascade,
  nombre text not null,
  alias text not null,
  rol text not null check (rol in ('administrador','encargado','estibador')),
  creada_en timestamptz not null default now(),
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobada','rechazada')),
  resuelta_por uuid references auth.users(id),
  resuelta_en timestamptz,
  motivo text,
  primary key (negocio,usuario)
);

insert into campo.solicitudes_acceso(negocio,usuario,nombre,alias,rol,creada_en)
select b.id,u.id,left(u.raw_user_meta_data->>'nombre',150),left(u.raw_user_meta_data->>'alias',80),
  u.raw_user_meta_data->>'rol_solicitado',u.created_at
from auth.users u join campo.businesses b on b.id::text=u.raw_user_meta_data->>'negocio_solicitado'
where b.deleted_at is null and u.raw_user_meta_data->>'rol_solicitado' in ('administrador','encargado','estibador')
  and nullif(btrim(u.raw_user_meta_data->>'nombre'),'') is not null
  and nullif(btrim(u.raw_user_meta_data->>'alias'),'') is not null
  and not exists(select 1 from campo.members m where m.business_id=b.id and m.user_id=u.id);

create function campo.recibir_solicitud_acceso() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into campo.solicitudes_acceso(negocio,usuario,nombre,alias,rol)
  select b.id,new.id,left(btrim(new.raw_user_meta_data->>'nombre'),150),
    left(btrim(new.raw_user_meta_data->>'alias'),80),new.raw_user_meta_data->>'rol_solicitado'
  from campo.businesses b where b.id::text=new.raw_user_meta_data->>'negocio_solicitado'
    and b.status='aprobado' and b.deleted_at is null
    and new.raw_user_meta_data->>'rol_solicitado' in ('administrador','encargado','estibador')
    and nullif(btrim(new.raw_user_meta_data->>'nombre'),'') is not null
    and nullif(btrim(new.raw_user_meta_data->>'alias'),'') is not null;
  return new;
end;
$$;

create trigger campo_solicitud_acceso after insert on auth.users
for each row execute function campo.recibir_solicitud_acceso();
