alter table campo.gastos alter column beneficiario drop not null;

alter table campo.gastos add constraint gastos_beneficiario_requerido
  check (beneficiario is not null or (origen = 'automatico' and estado <> 'aprobado'));
