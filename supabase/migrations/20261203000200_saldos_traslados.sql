create table campo.excedentes_productor (
  id uuid primary key default gen_random_uuid(),
  origen uuid not null references campo.documentos_compra(id),
  destino uuid references campo.documentos_compra(id),
  importe numeric(20,2) not null check(importe>0),
  fecha date not null,
  referencia text not null,
  unique(origen,referencia),
  check(destino is null or destino<>origen)
);
create table campo.creditos_cliente (
  id uuid primary key default gen_random_uuid(),
  origen uuid not null references campo.documentos_cobro(id),
  destino uuid references campo.documentos_cobro(id),
  viaje uuid,
  importe numeric(20,2) not null check(importe>0),
  fecha date not null,
  referencia text not null,
  unique(origen,referencia),
  foreign key(destino,viaje) references campo.lineas_cobro(documento,viaje),
  check(destino is null or destino<>origen)
);
create table campo.traslados_viaje (
  id uuid primary key default gen_random_uuid(),
  negocio uuid not null,
  origen uuid not null,
  destino uuid not null,
  gasto uuid references campo.gastos(id),
  abono uuid references campo.abonos_chofer(id),
  importe numeric(14,2) not null check(importe>0),
  fecha date not null,
  referencia text not null,
  check((gasto is null) <> (abono is null)),
  check(origen<>destino),
  foreign key(negocio,origen) references campo.trips(business_id,id),
  foreign key(negocio,destino) references campo.trips(business_id,id),
  unique(origen,referencia)
);
alter table campo.excedentes_productor enable row level security;
alter table campo.creditos_cliente enable row level security;
alter table campo.traslados_viaje enable row level security;

create or replace view campo.saldos_linea_cobro as
select l.*,coalesce(a.pagado,0) aplicado,l.importe-l.retencion-coalesce(a.pagado,0) saldo
from campo.lineas_cobro l
left join lateral (
  select sum(p.importe) pagado from (
    select m.importe from campo.movimientos_cobro m where m.documento=l.documento and m.viaje=l.viaje
    union all select c.importe from campo.creditos_cliente c where c.destino=l.documento and c.viaje=l.viaje
  ) p
) a on true;

create or replace view campo.saldos_documento_cobro as
select d.*,l.total,l.retencion,l.saldo-coalesce(a.aplicado,0)+coalesce(u.usado,0) saldo,
  coalesce(a.aplicado,0) adelanto_agrupado
from campo.documentos_cobro d
cross join lateral (
  select sum(importe) total,sum(retencion) retencion,sum(saldo) saldo
  from campo.saldos_linea_cobro where documento=d.id
) l
left join lateral (
  select sum(p.importe) aplicado from (
    select m.importe from campo.movimientos_cobro m where m.documento=d.id and m.viaje is null
    union all select c.importe from campo.creditos_cliente c where c.destino=d.id and c.viaje is null
  ) p
) a on true
left join lateral (
  select sum(c.importe) usado from campo.creditos_cliente c where c.origen=d.id
) u on true;

create view campo.saldos_productor as
select d.*,p.pagado+p.creditos-p.movido reconocido,p.pagado,
  greatest(d.total-p.pagado-p.creditos+p.movido,0) por_pagar,
  greatest(p.pagado+p.creditos-p.movido-d.total,0) por_recuperar
from campo.documentos_compra d
cross join lateral (
  select coalesce((select sum(p.importe) from campo.pagos_productor p
    join campo.documentos_compra a on a.id=p.documento where a.viaje=d.viaje and a.productor=d.productor and a.version<=d.version),0) pagado,
    coalesce((select sum(c.importe) from campo.excedentes_productor c join campo.documentos_compra a on a.id=c.destino
      where a.viaje=d.viaje and a.productor=d.productor and a.version<=d.version),0) creditos,
    coalesce((select sum(c.importe) from campo.excedentes_productor c join campo.documentos_compra a on a.id=c.origen
      where a.viaje=d.viaje and a.productor=d.productor and a.version<=d.version),0) movido
) p
where not exists(select 1 from campo.documentos_compra n where n.anterior=d.id);

create view campo.resumen_traslados_viaje as
select viaje,coalesce(sum(importe) filter(where gasto is not null),0) gasto,
  coalesce(sum(importe) filter(where abono is not null),0) abono from (
    select origen viaje,gasto,abono,-importe importe from campo.traslados_viaje
    union all select destino,gasto,abono,importe from campo.traslados_viaje
) t group by viaje;
revoke all on campo.saldos_productor,campo.resumen_traslados_viaje from anon,authenticated;
