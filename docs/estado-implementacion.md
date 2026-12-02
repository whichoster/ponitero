# Estado de implementación

## Disponible

- Registro y aprobación de negocios, roles, asignación de viajes e historial.
- Altas, bajas y permisos por negocio. La eliminación confirmada revoca el acceso y conserva las operaciones y su historial. El registro detecta nombres equivalentes por mayúsculas y espacios.
- Apertura directa y solicitudes de viaje con devolución, corrección, aprobación y asignación al solicitante. La apertura registra los datos comerciales y del vehículo en dos pasos que conservan la captura al volver.
- El panel abre en **Inicio**, con pendientes y accesos por rol. El expediente separa compras, gastos y chofer, entrega y cierre, y cobranza. La página **Empleados** pagina de 20 en 20 y ofrece alta, edición de permisos y bajas individuales o múltiples según el rol.
- Administración puede editar una solicitud antes de aprobarla o devolverla, y cancelarla con motivo. Desde el cierre puede reasignar un viaje y generar una solicitud editable que conserva el vínculo con el expediente original de solo lectura.
- Asignación de vehículo por administración o por un encargado del viaje. Las placas identifican al vehículo y se pueden reutilizar cuando termina el viaje anterior. El panel tiene **Solicitar viaje** en el encabezado y flechas de regreso.
- **Planear la compra** compara ofertas de uno o varios productores por utilidad y margen después de la reserva del 1.25%. Precarga la carga y la merma sugerida para mayo o diciembre, incorpora el costo y peso de los tickets guardados y conserva versiones al guardar. La primera estimación sigue siendo la base de la reserva sugerida por productor.
- **Modificar estimación** precarga la última versión y conserva las anteriores. El expediente reúne las capturas del viaje y aplica los permisos de consulta por rol.
- Tickets de finca, remisiones agrupadas por productor, remisión de entrega y cotejo del ticket de fábrica con el correo de recepción.
- **Comprar a productores** agrupa los tickets por productor y muestra el folio base y los kilos comprados y pendientes. Las remisiones de compra usan el consecutivo `C-n` por negocio con un sufijo fijo por productor. Administración puede corregir el ticket de un viaje abierto con motivo e historial. Los gastos vinculados a un peso corregido quedan señalados para revisión. El encargado puede iniciar un gasto desde un ticket de su viaje asignado.
- Administración puede emitir la remisión estimada antes del pesaje en planta con los pesos de origen confirmados, incluso si hay precios de compra pendientes. El expediente muestra su folio `F-n`, variedades, kilos e importe estimado. Conserva las remisiones anteriores como históricas. Para las remisiones estimadas, la captura de báscula valida bruto, tara y descuentos, requiere confirmar el neto y usa ese peso y el precio definitivo para calcular el importe de venta.
- Captura y aprobación de gastos, abonos al chofer, cierre operativo y cálculo de costo, merma y rentabilidad.
- En **Capturar gasto**, Administración y encargados asignados pueden registrar varios **Conceptos adicionales** con cantidad y tarifa unitaria. **Canastos** precarga la cantidad del vehículo cuando existe. La API calcula los importes y guarda el lote completo para revisión.

- Catálogo de tarifas de gasto por viaje, finca o productor. En un ticket, la API sugiere la tarifa por concepto y calcula el importe con el peso vigente.
- **Exportar viajes** descarga un archivo JSON con los viajes y expedientes del negocio para administración.

- **Cobranza** registra facturas de piña y remisiones de flete con uno o varios viajes confirmados del mismo cliente. Muestra importes y saldos separados, retenciones documentadas y depósitos pendientes de aplicar. La remisión de flete permite descargar su nota operativa. La vista abre en **Saldos por viaje** y organiza la captura en **Facturas y fletes**, **Depósitos y adelantos** y **Aplicaciones y devoluciones**.
- Administración registra adelantos con temporada de origen, aplica parcialidades a facturas o al encabezado de una remisión de flete y registra devoluciones con referencia. El expediente muestra los saldos por concepto y el historial conserva las aplicaciones.

- Desde **Empleados**, Administración puede abrir **Comprar a productores**, elegir un viaje del mismo negocio y entrar directamente a su sección de compras. En **Capturar gastos**, puede consultar el gasto original y aprobarlo o devolverlo con motivo si sigue pendiente.

- **Empleados** incluye solicitudes de cuenta por negocio, aprobación con correo confirmado, rechazo con motivo, alta de Estibador, edición de permisos operativos y transferencia de titularidad por el superadministrador. **Agregar ticket de productor o de báscula** abre el formulario de Compras desde la barra del viaje para quienes tienen permiso.

## Verificación

En la primera versión local se verificaron Supabase en el Mac, autenticación, aislamiento entre negocios y captura por un encargado asignado. Las pruebas operativas comprobaron el tope conservador de $3,032.50 por tonelada, la reserva de $750 y $500 por productor y el saldo de $12,000 sobre un flete de $20,000 con $8,000 de adelanto.

Con Supabase local y las cuentas de demostración se verificaron el registro simultáneo de nombres equivalentes, la revocación de permisos, el aislamiento de solicitudes entre negocios, la aprobación simultánea sin duplicar el viaje, la captura de gastos por el encargado asignado y la eliminación confirmada. En el navegador se verificaron los tipos de vehículo, el regreso entre pasos y la conservación de la captura al cancelar la salida.

En Supabase local también se verificaron la asignación de vehículo por ambos roles, el rechazo de usuarios ajenos al viaje, el bloqueo de placas ocupadas y el registro separado de cada importe con el beneficiario editado.

Con cuentas de demostración y datos sintéticos se verificaron la paginación con 23 empleados, la baja múltiple sin cambios parciales, la revisión simultánea de solicitudes y la cancelación, las versiones de estimación, la emisión concurrente y el reintento de remisiones, el cierre y la reasignación sin duplicar movimientos. En el navegador se comprobó el menú del administrador, la selección de un viaje, la ruta independiente de Empleados y la apertura del modal de alta.

En Supabase local se aplicó la migración de folios de compra. Con las cuentas de demostración se verificaron dos aperturas simultáneas con folios consecutivos, compras simultáneas agrupadas por productor, corrección sin duplicar el ticket y señalamiento del gasto vinculado. La API rechazó la corrección de un encargado, la consulta de otro negocio, la consulta sin asignación, el folio duplicado y la corrección con una versión anterior.

En Supabase local se verificó que las dos opciones de diciembre dejan $15,104.62 y 11.14%, que la simulación usa compras comprometidas y que las versiones guardadas conservan sus resultados. Las cuentas de demostración comprobaron la exportación administrativa, la exclusión de otras cuentas y la prioridad de tarifas viaje, finca y productor. Un encargado asignado pudo usar la sugerencia en un gasto, con acceso restringido a la configuración.

La migración conserva las coincidencias de nombre históricas y habilita la gestión de encargados para administradores existentes. Las cuentas administrativas nuevas requieren el permiso del superadministrador. Los viajes anteriores con acuerdos conservan el acceso a su expediente. Los viajes anteriores sin acuerdos requieren completar la apertura.

Con Supabase local y cuentas de demostración se verificaron la facturación agrupada después del cierre, los depósitos sin aplicar, el pago parcial por viaje, el descuento único en una remisión de flete, el uso de adelantos entre temporadas, las devoluciones parciales y el rechazo de importes excesivos o concurrentes. La API rechazó el acceso por un encargado y por el administrador de otro negocio.

En el navegador local se verificó con una cuenta de demostración administrativa que el negocio abre en **Inicio**, que se puede abrir el expediente desde la lista de pendientes y que un borrador se conserva al cambiar de sección.

Con cuentas de demostración en Supabase local se verificó el cálculo de 7 canastos a $20 ($140) y 2 escaleras a $25.50 ($51), la consulta de cantidad y tarifa y el bloqueo a otro negocio.

Con cuentas de demostración se verificó que Administración y el encargado pueden registrar canastos, escalera y agua en un guardado, con importes de $210, $50 y $30.50. La API rechazó el lote completo si un renglón excedía el límite y bloqueó la consulta o captura desde otro negocio.

En Supabase local se ejecutó por API la parte disponible de QA-00057: emisión concurrente idempotente con un precio de compra pendiente, 18,925 kg estimados, 18,430 kg confirmados en planta, $126,245.50 de venta, $124,667.43 de saldo neto y liquidación al chofer tras el cierre. Se verificó el rechazo de captura de planta para el encargado y el aislamiento frente a otro negocio.

Con una cuenta de demostración administrativa se verificó en navegador el acceso desde **Empleados** al selector, la apertura directa de **Compras**, el regreso al selector y la consulta del desglose de 7 canastos a $30. Por API se verificaron el motivo de devolución, la conservación del importe y del identificador del gasto, el rechazo de una revisión posterior y el aislamiento por negocio.

En Supabase local se verificaron por API el alta sin folio de ticket, la separación entre precio sugerido de compra y estimado de venta, la cancelación de una compra y del viaje por un participante asignado, la reutilización de placas y el aislamiento. El registro de cuenta captura nombre, alias, negocio y rol solicitado. Solicitar Administración conserva el acceso pendiente y no crea una membresía.

En Supabase local se comprobaron la aprobación concurrente con una sola resolución, la restricción de altas administrativas, el rechazo con motivo, el aislamiento entre negocios, la revocación con token vigente, el cambio de Encargado a Estibador y la transferencia con historial privado. Se verificó que el Estibador puede capturar un ticket sin asignar su precio y que el Encargado asignado puede confirmar los kilos y aprobar el precio en acciones separadas. En el navegador se abrió la bandeja de Empleados con un Dueño y se guardó un ticket como Estibador en una vista de 390 px.

## Pendiente

- Validar en navegador el recorrido completo de emisión y descarga de la remisión estimada a la empresa y la captura y resolución de lotes con Encargados.
- Completar las devoluciones y aplicaciones de excedentes de productores y los saldos a favor de clientes. Los importes ya se identifican después del reemplazo de compra o ajuste de factura.
- Incorporar reportes por negocio y ampliar la exportación del expediente a datos agregados.
- Ampliar los catálogos generales y las evidencias adjuntas. El catálogo fiscal de emisores y clientes ya está disponible.
- Definir el traslado de gastos o adelantos al cancelar, incluidos los criterios de elegibilidad y el vínculo de origen y destino.
- Incorporar el expediente fiscal, la custodia de XML y la conciliación contable. Los ajustes de factura registran el UUID de respaldo y conservan las aplicaciones previas.

Consulta los criterios de aceptación de cada módulo en el [análisis funcional](analisis-funcional.md).

### Folio de compra único por negocio

La captura y la corrección usan **Folio de compra** con prefijo `C-`. PostgreSQL impide reutilizar el mismo folio dentro del negocio, incluidos otros viajes y tickets cancelados. El folio de la remisión agrupada se identifica por separado.

En Supabase local, una prueba revertida comprobó el prefijo, el rechazo de duplicados en el mismo viaje y entre viajes, la edición del ticket original y el uso del mismo folio en otro negocio. Supabase local tenía cuatro grupos duplicados, todos en viajes de prueba de Piñas del Sur (`QA-A1`, `QA-A2`, `QA-B` y `T-1`). Se conservó el folio de la primera ejecución y se añadió la referencia del viaje al folio de siete copias de prueba en `QA-00057-1796103819567`, `QA-00057-1796103865133` y `PRUEBA-TARIFA-1795826810745`. Se conservaron los identificadores y el gasto asociado al último viaje. La migración se aplicó en Supabase local.

### Datos de facturación y remisión para la empresa

El catálogo fiscal del negocio y los borradores de remisión están disponibles para Administración y el Dueño. El servidor genera el PDF de vista previa, conserva el PDF emitido y archiva el original al reemplazarlo con motivo. Las remisiones históricas se siguen consultando con los datos que conservaron al emitirse.

Se aplicó la migración en Supabase local. Con cuentas de demostración se verificaron dos emisores, cambio de predeterminado, edición del borrador, emisión y reemplazo, conservación del PDF previo tras editar el catálogo y denegación a un Encargado y a otra empresa. El caso Mirinda produjo 18,925 kg y $136,260.00. Se revisó la salida visual del PDF.

### Precarga de formularios y avisos de gastos

La captura rápida de tickets recupera en el mismo navegador el borrador de la cuenta, el negocio y el viaje. Si hay un único productor y finca en el expediente, se proponen esos datos. La variedad puede recuperarse del ticket, del borrador o del contexto del viaje. Los kilos previstos siguen como referencia. Los campos de fecha de los formularios usan el calendario de Ciudad de México cuando falta una fecha guardada.

Al guardar una compra nueva se crea una copia del reporte y un aviso en Inicio para cada Encargado y Estibador asignado. Se aplicó la migración en Supabase local. Con cuentas de demostración se verificaron ambos roles, un total de $210.00 de canastos aprobados con la escalera pendiente, dos solicitudes de guardado simultáneas y la denegación desde otro negocio.


### Remisiones de compra, revisión por lote y ajustes de factura

- La remisión de compra se emite con kilos confirmados y precios aprobados. Se descarga el PDF vigente y los reemplazados. Los pagos conservan su documento de origen y se contabilizan en la remisión vigente.
- La remisión estimada preserva sus kilos y precio al reemplazarse. Registrar una factura de producto bloquea los reemplazos nuevos. Reintentar el mismo reemplazo recupera el folio ya emitido.
- En Gastos y chofer se pueden aprobar o devolver varios pendientes del mismo viaje en una transacción. Se valida cada gasto y el motivo común de devolución. Un conflicto deja intacto el lote.
- Cobranza registra aclaraciones sin cambiar el saldo y ajustes respaldados por el UUID de un CFDI de reemplazo o una nota de crédito. Conserva el historial de importes y las aplicaciones. Un excedente se muestra a favor del cliente.

En Supabase local se verificaron el cambio de 7,500 a 7,450 kg en la remisión de compra, el peso original en la salida, el saldo de $26,000.00 con un solo pago de $20,000.00, los PDF históricos, el rechazo de lotes desactualizados, el ajuste de factura con depósitos aplicados y el aislamiento entre negocios. En el navegador se verificaron los saldos y el historial en Compras y Cobranza. Se revisó visualmente el PDF de compra.

### Superadministración y datos de registro en Empleados

Empleados muestra nombre completo, alias, correo, negocio, rol solicitado y rol vigente. La API conserva el rol solicitado por negocio cuando cambia el vigente y la tabla identifica los campos sin registro. El Superadministrador puede cambiar el rol entre Administrador, Encargado y Estibador en cualquier negocio y asignar un Dueño confirmado mediante transferencia de titularidad.

En Supabase local se comprobaron los cambios de rol sin membresía del Superadministrador, la transferencia con un solo titular, el rol del titular saliente, las asignaciones por revisar al pasar de Encargado a Estibador, las altas directas sin rol solicitado y el aislamiento entre negocios. La compilación de API y web pasó con Node.js 22.
