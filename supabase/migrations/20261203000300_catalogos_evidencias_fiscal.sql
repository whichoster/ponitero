create table campo.catalogo_operativo (
  id uuid primary key default gen_random_uuid(),
  negocio uuid not null references campo.businesses(id),
  tipo text not null check(tipo in ('productor','finca','chofer','vehiculo')),
  nombre text not null,
  datos jsonb not null,
  activo boolean not null default true
);
create unique index catalogo_operativo_nombre on campo.catalogo_operativo(negocio,tipo,lower(nombre));
create table campo.evidencias_operativas (
  id uuid primary key default gen_random_uuid(),
  negocio uuid not null,
  viaje uuid not null,
  tipo text not null check(tipo in ('compra','planta','gasto','pago_productor','abono','cobro')),
  registro uuid not null,
  nombre text not null,
  mime text not null,
  archivo bytea not null check(octet_length(archivo)<=4194304),
  actor uuid not null references auth.users(id),
  creada_en timestamptz not null default now(),
  foreign key(negocio,viaje) references campo.trips(business_id,id)
);
create table campo.xml_fiscal (
  negocio uuid not null references campo.businesses(id),
  uuid uuid not null,
  nombre text not null,
  datos jsonb not null,
  archivo bytea not null check(octet_length(archivo)<=4194304),
  actor uuid not null references auth.users(id),
  creado_en timestamptz not null default now(),
  primary key(negocio,uuid)
);
create table campo.vinculos_xml_fiscal (
  negocio uuid not null,
  uuid uuid not null,
  tipo text not null check(tipo in ('factura','compra','gasto','pago_productor','abono','cobro')),
  registro uuid not null,
  actor uuid not null references auth.users(id),
  creado_en timestamptz not null default now(),
  primary key(negocio,uuid,tipo,registro),
  foreign key(negocio,uuid) references campo.xml_fiscal(negocio,uuid)
);
alter table campo.catalogo_operativo enable row level security;
alter table campo.evidencias_operativas enable row level security;
alter table campo.xml_fiscal enable row level security;
alter table campo.vinculos_xml_fiscal enable row level security;
