create table campo.fichas_facturacion (
  id uuid primary key default gen_random_uuid(),
  negocio uuid not null references campo.businesses(id),
  tipo text not null check (tipo in ('emisor','cliente')),
  datos jsonb not null,
  activa boolean not null default true,
  predeterminada boolean not null default false,
  check (not predeterminada or (activa and tipo='emisor'))
);
create unique index fichas_emisor_predeterminado on campo.fichas_facturacion(negocio) where predeterminada;

create table campo.borradores_remision (
  viaje uuid primary key references campo.trips(id),
  datos jsonb not null
);

alter table campo.remisiones_entrega add column pdf bytea;
create table campo.remisiones_entrega_historial (
  viaje uuid not null references campo.remisiones_entrega(viaje),
  folio text not null,
  reemplazo text not null,
  motivo text not null,
  actor uuid not null references auth.users(id),
  fecha timestamptz not null default now(),
  documento jsonb not null,
  pdf bytea,
  primary key(viaje,folio)
);

alter table campo.fichas_facturacion enable row level security;
alter table campo.borradores_remision enable row level security;
alter table campo.remisiones_entrega_historial enable row level security;
