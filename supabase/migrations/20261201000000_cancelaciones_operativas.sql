alter table campo.trips add column cancelado_en timestamptz;
alter table campo.compras add column cancelada_en timestamptz;
alter table campo.compras drop constraint compras_viaje_finca_folio_key;
create unique index compras_folio_activo on campo.compras(viaje,finca,folio) where cancelada_en is null;
