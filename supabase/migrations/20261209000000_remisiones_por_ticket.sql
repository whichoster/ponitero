alter table campo.documentos_compra
  add column ticket uuid,
  add foreign key (viaje,ticket) references campo.compras(viaje,id),
  drop constraint documentos_compra_viaje_productor_version_key,
  drop constraint documentos_compra_negocio_folio_key;

create unique index documentos_compra_grupo_version
  on campo.documentos_compra(viaje,productor,version) where ticket is null;
create unique index documentos_compra_ticket_version
  on campo.documentos_compra(ticket,version) where ticket is not null;
create unique index documentos_compra_folio_historico
  on campo.documentos_compra(negocio,folio) where ticket is null;

create or replace view campo.saldos_productor as
select d.id,d.negocio,d.viaje,d.productor,d.folio,d.version,d.fecha,d.emitida_en,d.actor,
  d.motivo,d.anterior,d.datos,d.total,d.pdf,
  p.pagado+p.creditos-p.movido reconocido,p.pagado,
  greatest(d.total-p.pagado-p.creditos+p.movido,0) por_pagar,
  greatest(p.pagado+p.creditos-p.movido-d.total,0) por_recuperar,d.ticket
from campo.documentos_compra d
cross join lateral (
  with cadena as (
    select a.id from campo.documentos_compra a
    where a.viaje=d.viaje and a.productor=d.productor and a.version<=d.version
      and a.ticket is not distinct from d.ticket
  )
  select coalesce((select sum(p.importe) from campo.pagos_productor p join cadena a on a.id=p.documento),0) pagado,
    coalesce((select sum(c.importe) from campo.excedentes_productor c join cadena a on a.id=c.destino),0) creditos,
    coalesce((select sum(c.importe) from campo.excedentes_productor c join cadena a on a.id=c.origen),0) movido
) p
where not exists(select 1 from campo.documentos_compra n where n.anterior=d.id);

alter table campo.remisiones_entrega add column version integer not null default 1;
alter table campo.remisiones_entrega_historial
  add column id uuid not null default gen_random_uuid(),
  add column version integer,
  drop constraint remisiones_entrega_historial_pkey,
  add primary key(id),
  add unique(viaje,version);

create table campo.tickets_remision_entrega (
  viaje uuid references campo.remisiones_entrega(viaje),
  ticket uuid not null,
  principal boolean not null,
  primary key(viaje,ticket),
  foreign key(viaje,ticket) references campo.compras(viaje,id)
);
create unique index tickets_remision_entrega_principal
  on campo.tickets_remision_entrega(viaje) where principal;
alter table campo.tickets_remision_entrega enable row level security;
