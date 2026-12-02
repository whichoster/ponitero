create table campo.documentos_compra (
  id uuid primary key default gen_random_uuid(),
  negocio uuid not null,
  viaje uuid not null,
  productor text not null,
  folio text not null,
  version integer not null check (version > 0),
  fecha date not null,
  emitida_en timestamptz not null default now(),
  actor uuid not null references auth.users(id),
  motivo text,
  anterior uuid references campo.documentos_compra(id),
  datos jsonb not null,
  total numeric(20,2) not null check (total>=0),
  pdf bytea not null,
  unique (negocio,folio),
  unique (viaje,productor,version),
  unique (anterior),
  foreign key (negocio,viaje) references campo.trips(business_id,id),
  foreign key (viaje,productor) references campo.remisiones_compra(viaje,productor)
);

create table campo.pagos_productor (
  id uuid primary key default gen_random_uuid(),
  documento uuid not null references campo.documentos_compra(id),
  fecha date not null,
  referencia text not null,
  comprobante text,
  importe numeric(20,2) not null check (importe>0),
  actor uuid not null references auth.users(id),
  registrado_en timestamptz not null default now(),
  unique(documento,referencia)
);
alter table campo.remisiones_entrega_historial add column solicitud jsonb;
create table campo.ajustes_cobranza (
  id uuid primary key default gen_random_uuid(),
  documento uuid not null references campo.documentos_cobro(id),
  tipo text not null check (tipo in ('aclaracion','sustitucion','nota_credito')),
  referencia text,
  fecha date not null,
  motivo text not null,
  actor uuid not null references auth.users(id),
  datos jsonb not null,
  registrado_en timestamptz not null default now()
);
create unique index ajustes_cobranza_respaldo on campo.ajustes_cobranza(documento,referencia) where referencia is not null;
alter table campo.documentos_compra enable row level security;
alter table campo.pagos_productor enable row level security;
alter table campo.ajustes_cobranza enable row level security;
