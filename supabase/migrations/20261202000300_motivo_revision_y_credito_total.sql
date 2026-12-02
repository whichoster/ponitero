alter table campo.gastos add column motivo_resolucion text;
alter table campo.lineas_cobro drop constraint lineas_cobro_importe_check;
alter table campo.lineas_cobro add constraint lineas_cobro_importe_check check (importe>=0);
