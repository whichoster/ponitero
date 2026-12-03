create unique index compras_negocio_folio_activo_key on campo.compras(negocio,folio)
where cancelada_en is null;

alter table campo.compras drop constraint compras_negocio_folio_key;
