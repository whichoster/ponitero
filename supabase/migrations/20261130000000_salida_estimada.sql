alter table campo.compras alter column tarifa drop not null,
  add column peso_confirmado_en timestamptz;

update campo.compras set peso_confirmado_en=now();

alter table campo.remisiones_entrega
  add column datos_salida jsonb;

alter table campo.tickets_fabrica
  add column confirmado_en timestamptz,
  add column bruto numeric(14,3),
  add column tara numeric(14,3),
  add column descuentos numeric(14,3);

update campo.tickets_fabrica set confirmado_en=now();

alter table campo.recepciones
  add column precio_tonelada numeric(14,4),
  add column peso_validado_en timestamptz;
