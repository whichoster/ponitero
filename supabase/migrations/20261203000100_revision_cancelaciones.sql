alter table campo.trips add column revision_cancelacion text
  check(revision_cancelacion in ('pendiente','ajuste_solicitado','resuelta'));

create table campo.solicitudes_cancelacion (
  id uuid primary key default gen_random_uuid(),
  viaje uuid not null references campo.trips(id),
  solicitante uuid not null references auth.users(id),
  motivo text not null,
  creada_en timestamptz not null default now(),
  estado text not null default 'pendiente' check(estado in ('pendiente','aprobada','rechazada','cancelacion_directa')),
  revisor uuid references auth.users(id),
  resuelta_en timestamptz,
  motivo_resolucion text
);
create unique index solicitudes_cancelacion_pendiente on campo.solicitudes_cancelacion(viaje) where estado='pendiente';
alter table campo.solicitudes_cancelacion enable row level security;
