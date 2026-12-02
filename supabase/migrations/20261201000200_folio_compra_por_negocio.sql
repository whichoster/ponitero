alter table campo.compras add column negocio uuid;

create function campo.preparar_folio_compra()
returns trigger language plpgsql set search_path = '' as $$
begin
  select t.business_id into new.negocio from campo.trips t where t.id = new.viaje;
  new.folio := 'C-' || btrim(regexp_replace(btrim(new.folio), '^(C-)+', '', 'i'));
  return new;
end;
$$;

drop index campo.compras_folio_activo;

create trigger preparar_folio_compra
before insert or update of viaje, folio, negocio on campo.compras
for each row execute function campo.preparar_folio_compra();

update campo.compras set folio = folio;

alter table campo.compras
  alter column negocio set not null,
  add constraint compras_negocio_viaje_fk foreign key (negocio, viaje)
    references campo.trips(business_id, id),
  add constraint compras_folio_compra_formato check (length(folio) > 2),
  add constraint compras_negocio_folio_key unique (negocio, folio);
