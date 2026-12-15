-- Los movimientos originales conservan su importe y la constancia del cambio.
alter table campo.movimientos_cobro add column reverso jsonb;
alter table campo.fondos_cliente add column reverso jsonb, add column corrige uuid references campo.fondos_cliente(id);
alter table campo.creditos_cliente add column reverso jsonb;
alter table campo.excedentes_productor add column reverso jsonb;
alter table campo.ajustes_cobranza add column reverso jsonb;
alter table campo.documentos_cobro add column reverso jsonb;
alter table campo.lineas_cobro add column anulada boolean not null default false;
alter table campo.lineas_cobro drop constraint lineas_cobro_negocio_concepto_viaje_key;
create unique index lineas_cobro_viaje_vigente on campo.lineas_cobro(negocio,concepto,viaje) where not anulada;

create unique index fondos_cliente_correccion on campo.fondos_cliente(corrige) where corrige is not null and reverso is null;
alter table campo.fondos_cliente drop constraint fondos_cliente_negocio_cliente_tipo_referencia_key;
create unique index fondos_cliente_referencia_vigente
  on campo.fondos_cliente(negocio,cliente,tipo,referencia) where reverso is null;

create or replace view campo.saldos_linea_cobro as
select l.negocio,l.documento,l.cliente,l.concepto,l.viaje,l.importe,l.retencion,coalesce(a.pagado,0) aplicado,l.importe-l.retencion-coalesce(a.pagado,0) saldo
from campo.lineas_cobro l
left join lateral (
  select sum(p.importe) pagado from (
    select m.importe from campo.movimientos_cobro m where m.reverso is null and m.documento=l.documento and m.viaje=l.viaje
    union all select c.importe from campo.creditos_cliente c where c.reverso is null and c.destino=l.documento and c.viaje=l.viaje
  ) p
) a on true
where not l.anulada;

create or replace view campo.saldos_documento_cobro as
select d.id,d.negocio,d.cliente,d.concepto,d.referencia,d.fecha,d.fecha_envio,l.total,l.retencion,l.saldo-coalesce(a.aplicado,0)+coalesce(u.usado,0) saldo,
  coalesce(a.aplicado,0) adelanto_agrupado
from campo.documentos_cobro d
cross join lateral (
  select sum(importe) total,sum(retencion) retencion,sum(saldo) saldo
  from campo.saldos_linea_cobro where documento=d.id
) l
left join lateral (
  select sum(p.importe) aplicado from (
    select m.importe from campo.movimientos_cobro m where m.reverso is null and m.documento=d.id and m.viaje is null
    union all select c.importe from campo.creditos_cliente c where c.reverso is null and c.destino=d.id and c.viaje is null
  ) p
) a on true
left join lateral (
  select sum(c.importe) usado from campo.creditos_cliente c where c.reverso is null and c.origen=d.id
) u on true
where d.reverso is null;

create or replace view campo.saldos_fondo_cliente as
select f.id,f.negocio,f.cliente,f.tipo,f.referencia,f.fecha,f.temporada,f.importe,
  f.importe-coalesce(m.usado,0) saldo
from campo.fondos_cliente f
left join lateral (select sum(importe) usado from campo.movimientos_cobro where fondo=f.id and reverso is null) m on true
where f.reverso is null;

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
    coalesce((select sum(c.importe) from campo.excedentes_productor c join cadena a on a.id=c.destino where c.reverso is null),0) creditos,
    coalesce((select sum(c.importe) from campo.excedentes_productor c join cadena a on a.id=c.origen where c.reverso is null),0) movido
) p
where not exists(select 1 from campo.documentos_compra n where n.anterior=d.id);
