create table campo.borradores_gasto (
  id uuid primary key default gen_random_uuid(),
  viaje uuid not null references campo.trips(id),
  actor uuid not null references auth.users(id),
  fecha date not null,
  beneficiario text not null,
  concepto text not null check (concepto in ('corte','estiba')),
  tarifa numeric(14,4) not null check (tarifa > 0),
  unique (viaje,actor,concepto)
);

create table campo.correcciones_gasto (
  id uuid primary key default gen_random_uuid(),
  gasto uuid not null references campo.gastos(id),
  propuesto_por uuid not null references auth.users(id),
  propuesto_en timestamptz not null default now(),
  previo_estado text not null,
  previo_importe numeric(14,2) not null,
  estado_propuesto text not null check (estado_propuesto in ('aprobado','devuelto')),
  importe_propuesto numeric(14,2) not null check (importe_propuesto >= 0),
  motivo text not null,
  decision text check (decision in ('aprobada','rechazada')),
  resuelto_por uuid references auth.users(id),
  resuelto_en timestamptz,
  motivo_resolucion text
);

create unique index correccion_gasto_pendiente on campo.correcciones_gasto(gasto) where decision is null;
alter table campo.borradores_gasto enable row level security;
alter table campo.correcciones_gasto enable row level security;
