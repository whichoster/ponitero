alter table campo.compras
  add column bruto numeric(14,3),
  add column tara numeric(14,3),
  add column descuentos numeric(14,3),
  add column precio_sugerido numeric(14,4),
  add column importe_estimado numeric(20,2)
    generated always as (round(kg * precio_sugerido / 1000, 2)) stored,
  add constraint compras_pesaje_origen_coherente check (
    (bruto is null and tara is null and descuentos is null)
    or (bruto is not null and tara is not null and descuentos is not null
      and bruto > 0 and tara >= 0 and descuentos >= 0 and kg = bruto - tara - descuentos)
  ),
  add constraint compras_precio_sugerido_positivo check (precio_sugerido > 0);
