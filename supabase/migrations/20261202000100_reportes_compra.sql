alter table campo.compras add column clave_captura uuid;
alter table campo.compras add unique (viaje, clave_captura);

create table campo.reportes_gastos_compra (
  ticket uuid primary key references campo.compras(id),
  datos jsonb not null,
  creado_en timestamptz not null default now()
);
create table campo.avisos_gastos_compra (
  ticket uuid references campo.reportes_gastos_compra(ticket),
  destinatario uuid references auth.users(id),
  primary key(ticket,destinatario)
);
create index avisos_gastos_destinatario on campo.avisos_gastos_compra(destinatario);

alter table campo.reportes_gastos_compra enable row level security;
alter table campo.avisos_gastos_compra enable row level security;
