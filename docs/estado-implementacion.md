# Estado de implementación

## Recuperación local comprobada el 19 de diciembre de 2026

Se añadió la [guía de infraestructura y recuperación](infraestructura-y-recuperacion.md) con los comandos `db:backup`, `db:restore`, `db:migrate` y `start:local`. La copia de datos y su llave se mantienen fuera de Git. El origen continuó disponible y la verificación se realizó en un segundo proyecto de Supabase con volúmenes y puertos independientes.

| Prueba | Evidencia |
|---|---|
| Construcción desde cero | En una copia limpia de los archivos de Git, `npm ci` instaló dependencias con Node.js 22. Las 28 migraciones, hasta `20261216000000`, crearon la base vacía. Se generó su propio `api/.env`. NestJS y Next.js compilaron en ambas carpetas. |
| Respaldo y restauración | La verificación previa detectó un destino vacío. La carga comparó los conteos y el contenido de las 43 tablas de `campo`, `auth.users` y `auth.identities`. Una comparación independiente, excluidos los campos de enlaces invalidados, confirmó la igualdad de contenido, dos secuencias y cuatro disparadores. Incluyó PDF, XML, evidencias e historial. |
| Prevención de errores | Se rechazaron una copia alterada, una llave ajena, una migración editada con el mismo número y una segunda importación sobre el destino ocupado. |
| Reversión de una carga fallida | En el ensayo, una restricción temporal en viajes provocó el error SQLSTATE 23514. Quedaron cero cuentas, negocios y viajes y ningún disparador de aplicación deshabilitado. Retirada la restricción, la restauración se completó. |
| Aplicación recuperada | Con `npm run start:local`, la web, recuperación de contraseña, salud y OpenAPI respondieron HTTP 200. Tres cuentas de demostración iniciaron sesión. El Dueño y el Encargado asignado consultaron el expediente con datos distintos según permisos. El Dueño descargó el PDF y la cuenta de otro negocio recibió HTTP 404 para expediente y PDF. |
| Procesos de negocio | Los siete grupos de `npm run validar:historias` pasaron en la base restaurada. El guion revirtió sus filas de prueba. |

El ensayo se hizo en macOS sobre el mismo equipo con una instancia aislada y comprobaciones HTTP. El traslado físico a otra computadora, otros sistemas operativos y el despliegue en la nube quedan fuera de esta verificación.

## Revisión funcional

**Revisión del 18 de diciembre de 2026.** Las [historias HU-01 a HU-24](historias-usuario.md) describen las decisiones del usuario. El [análisis funcional](analisis-funcional.md) contiene las fórmulas, los estados y los criterios de aceptación. Esta bitácora distingue los resultados de la revisión actual de la evidencia acumulada de entregas anteriores.

## Verificación de historias y cálculos

Se ejecutaron `npm run build` y `npm run validar:historias` con Node.js 22 y Supabase local con 28 migraciones aplicadas hasta `20261216000000`. La [prueba de integración](../scripts/validar-historias.mjs) usa el negocio de demostración A, genera identificadores temporales y revierte las filas al terminar. El script comprobó que no quedaron viajes de la corrida.

| Historias y alcance probado | Resultado observado |
|---|---|
| HU-07 · Estimación | Las dos ofertas de diciembre dieron $135,630 de venta, $118,830 de costo, $1,695.38 de reserva, $15,104.62 de utilidad y 11.14 % de margen. El guardado incompleto se rechazó. Sin ingreso el margen quedó pendiente. |
| HU-07 a HU-09 · Precio y peso | Al faltar precio aprobado, la simulación incorporó el estimado del ticket. Con dos precios aprobados y uno sugerido se proyectaron $92,840 y se mantuvieron $50,000 de compra aprobada. Sin ninguno de los dos precios, se rechazaron simulación y guardado. Se verificó la suma del reparto de reserva a centavos. |
| HU-08 a HU-11 · Gastos | Se rechazó un neto incorrecto. El reintento recuperó el mismo ticket. Corte y Estiba automáticos quedaron pendientes. Sin peso confirmado se bloqueó su aprobación. Una partida duplicada revirtió la captura completa. Canastos y Escalera dieron $210 y $50. Una fila resuelta previamente impidió guardar el resto del lote. |
| HU-12 y HU-14 · Documentación | Tres tickets de dos productores produjeron tres remisiones de compra. Se impidió emitir la del precio pendiente. La carga por variedad sumó 18,925 kg y $136,260. Un pago de $20,000 reintentado dejó $72,840 pendientes y mantuvo el costo. |
| HU-15 a HU-17 · Planta y cierre | Se comprobaron 18,430 kg recibidos, merma de 495 kg (2.62 %), gastos de $2,623.50, flete de $18,430 y $4,000 por pagar al chofer. El cierre rechazó gastos pendientes y el descarte sin confirmar o con lista vencida. El descarte confirmado y la liquidación posterior conservaron $113,893.50 de costo y $12,352.00 de utilidad (9.78 %). |
| HU-20, HU-21, HU-23 y HU-24 · Conciliación | El XML sintético de 18.43 TNE y $124,667.43 arrojó diferencias de 0 kg y $0.00. Registrar el depósito conservó el saldo. Aplicarlo lo dejó en cero. La vista previa mantuvo ese cero y revertir restableció $124,667.43 por cobrar. |
| HU-12, HU-15, HU-16 y HU-24 · Límites | Una compra corregida de $50,000 a $45,000 conservó su documento original hasta reemplazo. Con otra de $50,000 sin remisión, el reporte mostró $95,000 de compras y $100,000 por pagar. El flete de $18,000 con adelanto de $20,000 dejó $0 por pagar y $2,000 por recuperar. Un cotejo vencido excluyó venta y flete del cliente del reporte. |
| HU-20, HU-21 y HU-24 · Flete operativo | Dos viajes de $20,000 sumaron $40,000. Se rechazó asignar el adelanto por línea. Aplicar $10,000 al encabezado dejó $30,000. Con desglose sintético de $10,000 y $20,000 el depósito liquidó el documento y cada flete conservó su importe. La decisión fiscal sigue abierta. |

**Alcance.** El guion prueba servicios de dominio y SQL. Para la salida calcula las variedades e inserta una copia de prueba que permite continuar hacia recepción. El XML es sintético. La prueba de lote reproduce una selección desactualizada en secuencia. Quedan fuera de este guion la emisión del PDF de entrega por HTTP, el recorrido en pantalla de cada rol, la concurrencia real y la validación fiscal del XML. En esta revisión se cotejaron además, con aritmética decimal, los cuatro pesajes de la guía de continuidad, el cuaderno de 21,730 kg y las remisiones 42 y 43.

**HU-06 y HU-07 · Simulación parcial en navegador local.** El encabezado y Compras mostraron el folio de viaje `QA-NOTAS-1796241070170`, que coincidió con la respuesta de la API para el Dueño y el Encargado asignado. De 7,500 kg previstos se habían capturado y confirmado 7,187.500 kg. Quedaban 312.5 kg por capturar. Con 1 % de merma, la simulación mostró 7,115.625 kg estimados en planta, costo de $53,115.63, reserva de $640.41, pérdida de $2,523.54 y margen de −4.93 %. Se descartó la simulación sin guardar.

**Permisos en localhost.** Se consultaron dos viajes por la API. El Dueño recibió el costo. El Encargado asignado pudo consultar los expedientes sin recibir el costo de compra ni el resultado del viaje. La cuenta administrativa de otro negocio recibió HTTP 404 en ambos. La [verificación de la precarga](#precarga-de-gastos-y-tickets-por-viaje-y-folio) documenta el recorrido en navegador.

## Pendientes funcionales

| Prioridad | Historias | Decisión o trabajo faltante |
|---|---|---|
| 1 | HU-09, HU-11, HU-17 | Acordar la salida para un precio de compra pendiente al cerrar. Hoy el cierre valida recepción y estado de gastos, pero la aprobación de precio exige viaje abierto. Definir también el tratamiento de gastos marcados por cambio de peso y propuestas de corrección pendientes. |
| 2 | HU-20, HU-22, HU-24 | Acordar cómo mostrar una factura con una línea a favor y otra por cobrar después de un ajuste. El reporte suma las líneas positivas y Cobranza conserva el neto documental. Evitar inferir aplicaciones entre viajes. |
| 3 | HU-16 | La separación del saldo del chofer ya está disponible. Falta registrar devoluciones o aplicaciones de excedentes a otro viaje del mismo chofer. El traslado por cancelación es una operación distinta. |
| 4 | HU-15 | Mostrar la fuente más reciente entre estimación y nota al iniciar la confirmación del precio, el importe previo y el respaldo del cambio. La edición de una recepción conserva su precio registrado. |
| 5 | HU-03, HU-11 | Definir si se necesitan vistas por rol, nombres de rol personalizables y una bandeja de gastos de varios viajes. La revisión actual opera dentro de un viaje. |
| En espera del contador | HU-20, HU-21 | Confirmar [documento, emisor, Carta Porte, adelanto y depósito del flete](analisis-funcional.md#flete-por-cobrar-de-dos-viajes--pendiente-de-confirmación-con-el-contador). El ejemplo operativo de dos viajes no establece reglas fiscales. |

Las pruebas de esta revisión cubren los casos señalados. Las demás verificaciones de navegador y permisos se conservan abajo con su alcance original.

## Disponible

- Registro y aprobación de negocios, roles, asignación de viajes e historial.
- Altas, bajas y permisos por negocio. La eliminación confirmada revoca el acceso y conserva las operaciones y su historial. El registro detecta nombres equivalentes por mayúsculas y espacios.
- Apertura directa y solicitudes de viaje con devolución, corrección, aprobación y asignación al solicitante. La apertura registra los datos comerciales y del vehículo en dos pasos que conservan la captura al volver.
- El panel abre en **Inicio**, con pendientes y accesos por rol. El expediente separa compras, gastos y chofer, entrega y cierre, y cobranza. La página **Empleados** pagina de 20 en 20 y ofrece alta en el último renglón, edición de rol y permisos en fila y bajas individuales o múltiples según el rol.
- Administración puede editar una solicitud antes de aprobarla o devolverla, y cancelarla con motivo. Desde el cierre puede reasignar un viaje y generar una solicitud editable que conserva el vínculo con el expediente original de solo lectura.
- Asignación de vehículo por administración o por un encargado del viaje. Las placas identifican al vehículo y se pueden reutilizar cuando termina el viaje anterior. El panel tiene **Solicitar viaje** en el encabezado y flechas de regreso.
- **Planear la compra** compara ofertas de uno o varios productores por utilidad y margen después de la reserva del 1.25%. Precarga la carga y la merma sugerida para mayo o diciembre, incorpora el costo y peso de los tickets guardados y conserva versiones al guardar. La primera estimación sigue siendo la base de la reserva sugerida por productor.
- **Modificar estimación** precarga la última versión y conserva las anteriores. El expediente reúne las capturas del viaje y aplica los permisos de consulta por rol.
- Tickets de báscula de origen, remisión de compra y saldo individual por ticket, remisión estimada de entrega y cotejo del ticket de fábrica con el correo de recepción.
- **Comprar a productores** agrupa para consulta los tickets por productor. El folio del viaje es `trips.reference`. Las nuevas remisiones de compra llevan el Folio de compra de cada ticket. El consecutivo con sufijo de productor, como `C-08-1`, identifica documentos agrupados históricos. Administración y Dueño pueden corregir un ticket abierto con motivo y conservar el historial. Los gastos vinculados a un peso corregido quedan señalados para revisión. En las altas, la finca identifica al productor activo del negocio.
- Administración puede emitir la remisión estimada antes del pesaje en planta con los pesos de origen confirmados, incluso si hay precios de compra pendientes. El expediente muestra el folio `C-` principal de la carga, los tickets incluidos, las variedades, los kilos y el importe estimado. El comprobante de planta se guarda con `F-`. Conserva las remisiones anteriores como históricas. Para las remisiones estimadas, la captura de báscula valida bruto, tara y descuentos, requiere confirmar el neto y usa ese peso y el precio definitivo para calcular el importe de venta.
- Captura y revisión de gastos, abonos al chofer, cierre operativo y cálculo de costo, merma y rentabilidad. El saldo del chofer distingue por pagar y por recuperar en los apartados del viaje y la revisión de cancelación.
- **Gastos y chofer → Capturar gasto** concentra los gastos generales y los vinculados a un **Folio de compra**. El formulario muestra los kilos, precarga las tarifas sugeridas de Corte y Estiba y permite agregar conceptos por unidad. **Canastos** precarga la cantidad del vehículo cuando existe. La API calcula los importes y registra toda la captura en una transacción. La tabla muestra la asociación de cada gasto.

- Catálogo de tarifas de gasto por viaje, finca o productor. En un ticket, la API sugiere la tarifa por concepto y calcula el importe con el peso vigente.
- **Exportar viajes** descarga un archivo JSON con los viajes y expedientes del negocio para administración.

- **Cobranza** registra facturas de piña y remisiones de flete con uno o varios viajes confirmados del mismo cliente. Muestra importes y saldos separados, retenciones documentadas y depósitos pendientes de aplicar. La remisión de flete permite descargar su nota operativa. La vista abre en **Saldos por viaje** y organiza la captura en **Facturas y fletes**, **Depósitos y adelantos** y **Aplicaciones y devoluciones**.
- Administración registra adelantos con temporada de origen, aplica parcialidades a facturas o al encabezado de una remisión de flete y registra devoluciones con referencia. El expediente muestra los saldos por concepto y el historial conserva las aplicaciones.

- Desde **Viajes**, los roles administrativos pueden abrir **Comprar a productores**. La lista abre el selector y el expediente abre directamente las Compras de su viaje. En **Capturar gastos**, puede consultar el gasto original y aprobarlo o devolverlo con motivo si sigue pendiente.

- **Empleados** incluye solicitudes de cuenta por negocio, aprobación con correo confirmado, rechazo con motivo, alta de Estibador, edición de permisos operativos y transferencia de titularidad por el superadministrador. **Agregar ticket de productor o de báscula** se abre desde Compras para quienes tienen permiso.

## Verificaciones de entregas anteriores

La evidencia conserva el comportamiento y los datos de cada versión. Las referencias al tope conservador o a folios agrupados describen pruebas históricas. Para la operación actual se usan el [simulador de ofertas](analisis-funcional.md#simulación-de-ofertas) y las remisiones individuales.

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

## Implementaciones recientes

### Folio de compra único por negocio

La captura y la corrección usan **Folio de compra** con prefijo `C-`. PostgreSQL impide duplicar folios entre tickets activos del mismo negocio, incluso entre viajes. Cancelar un ticket libera su folio y conserva el registro cancelado en el historial. Las remisiones individuales conservan el Folio de compra. Las agrupadas históricas mantienen su numeración.

En Supabase local, una prueba revertida comprobó el prefijo, el rechazo de duplicados en el mismo viaje y entre viajes, la edición del ticket original y el uso del mismo folio en otro negocio. Supabase local tenía cuatro grupos duplicados, todos en viajes de prueba de Piñas del Sur (`QA-A1`, `QA-A2`, `QA-B` y `T-1`). Se conservó el folio de la primera ejecución y se añadió la referencia del viaje al folio de siete copias de prueba en `QA-00057-1796103819567`, `QA-00057-1796103865133` y `PRUEBA-TARIFA-1795826810745`. Se conservaron los identificadores y el gasto asociado al último viaje. La migración se aplicó en Supabase local.

La migración de unicidad entre tickets activos se aplicó en Supabase local. Se verificaron por API la nueva captura en otro viaje tras cancelar el ticket, la conservación del original en el historial, el bloqueo por gastos vinculados, la cancelación del viaje sin liberar sus folios y dos capturas simultáneas con un solo registro exitoso.

### Datos de facturación y remisión para la empresa

El catálogo fiscal del negocio y los borradores de remisión están disponibles para Administración y el Dueño. El servidor genera el PDF de vista previa, conserva el PDF emitido y archiva el original al reemplazarlo con motivo. Las remisiones históricas se siguen consultando con los datos que conservaron al emitirse.

Se aplicó la migración en Supabase local. Con cuentas de demostración se verificaron dos emisores, cambio de predeterminado, edición del borrador, emisión y reemplazo, conservación del PDF previo tras editar el catálogo y denegación a un Encargado y a otra empresa. El caso Mirinda produjo 18,925 kg y $136,260.00. Se revisó la salida visual del PDF.

### Precarga de formularios y avisos de gastos

La captura rápida de tickets recupera en el mismo navegador el borrador de la cuenta, el negocio y el viaje. Si hay un único productor y finca en el expediente, se proponen esos datos. La variedad puede recuperarse del ticket, del borrador o del contexto del viaje. Los kilos previstos siguen como referencia. Los campos de fecha de los formularios usan el calendario de Ciudad de México cuando falta una fecha guardada.

La implementación inicial creó una copia del reporte y un aviso en Inicio para cada Encargado y Estibador asignado. La consulta vigente del aviso se describe en **Folio de origen y avisos de Corte y Canastos**. Se aplicó la migración en Supabase local. Con cuentas de demostración se verificaron ambos roles, un total de $210.00 de canastos aprobados con la escalera pendiente, dos solicitudes de guardado simultáneas y la denegación desde otro negocio.


### Remisiones de compra, revisión por lote y ajustes de factura

- La remisión de compra se emite con kilos confirmados y precios aprobados. Se descarga el PDF vigente y los reemplazados. Los pagos conservan su documento de origen y se contabilizan en la remisión vigente.
- La remisión estimada preserva sus kilos y precio al reemplazarse. Registrar una factura de producto bloquea los reemplazos nuevos. Reintentar el mismo reemplazo recupera el folio ya emitido.
- En Gastos y chofer se pueden aprobar o devolver varios pendientes del mismo viaje en una transacción. Se valida cada gasto y el motivo común de devolución. Un conflicto deja intacto el lote.
- Cobranza registra aclaraciones sin cambiar el saldo y ajustes respaldados por el UUID de un CFDI de reemplazo o una nota de crédito. Conserva el historial de importes y las aplicaciones. Un excedente se muestra a favor del cliente.

En Supabase local se verificaron el cambio de 7,500 a 7,450 kg en la remisión de compra, el peso original en la salida, el saldo de $26,000.00 con un solo pago de $20,000.00, los PDF históricos, el rechazo de lotes desactualizados, el ajuste de factura con depósitos aplicados y el aislamiento entre negocios. En el navegador se verificaron los saldos y el historial en Compras y Cobranza. Se revisó visualmente el PDF de compra.

### Superadministración y datos de registro en Empleados

Empleados muestra nombre completo, alias, correo, negocio, rol solicitado y rol vigente. La API conserva el rol solicitado por negocio cuando cambia el vigente y la tabla identifica los campos sin registro. El Superadministrador puede cambiar el rol entre Administrador, Encargado y Estibador en cualquier negocio y asignar un Dueño confirmado mediante transferencia de titularidad.

En Supabase local se comprobaron los cambios de rol sin membresía del Superadministrador, la transferencia con un solo titular, el rol del titular saliente, las asignaciones por revisar al pasar de Encargado a Estibador, las altas directas sin rol solicitado y el aislamiento entre negocios. La compilación de API y web pasó con Node.js 22.

### Edición en Empleados y tablas adaptables

La tabla de Empleados permite editar el rol y sus permisos desde la fila, vincular una cuenta confirmada desde el último renglón de cada página y abrir la confirmación de titularidad desde Rol vigente. Se conservan los controles de acceso de NestJS y los motivos registrados. Los listados operativos, catálogos, avisos e historiales usan tablas con encabezados semánticos y detalle desplegable en celular.

Se comprobó por API en Supabase local la gestión por rol y la transferencia con cuentas de prueba. En navegador se verificaron la apertura de un viaje desde su tabla, la edición en fila, la confirmación de titularidad y el detalle y renglón de alta en un ancho de 390 px.

### Viajes, saldos y expediente fiscal

- **Viajes** abre Compras desde el listado o desde el expediente seleccionado. La cancelación del Estibador es directa en viajes elegibles sin remisión y pasa por solicitud en los demás casos. Las cancelaciones con movimientos conservan sus documentos, suspenden pagos y cobros y tienen revisión financiera con historial y respaldo vinculado.
- **Cobranza** permite devolver y aplicar excedentes de productores y saldos a favor de clientes, de forma parcial o total. El historial identifica origen, destino y referencia. **Viajes** permite trasladar gastos aprobados y abonos al chofer a otro viaje activo del negocio. Para trasladar abonos debe coincidir el chofer.
- **Administración** incluye catálogos de productores, fincas, choferes y vehículos y el reporte de operación y saldos con exportación CSV. Los catálogos se ofrecen desde apertura y captura de tickets.
- **Evidencias adjuntas** admite fotos JPEG, PNG y WebP y PDF de hasta 4 MB en registros del viaje. **Expediente fiscal** conserva XML originales, controla UUID repetidos por negocio, vincula comprobantes y muestra diferencias de importes en MXN para conciliación asistida.

En Supabase local se verificaron cancelación directa y por solicitud, rechazo y reenvío, aprobación, suspensión de movimientos, revisión con respaldo, aplicaciones y devoluciones, traslado parcial con rechazo de excesos, evidencia descargable, XML duplicado, conciliación y aislamiento entre negocios. En navegador se verificaron los dos accesos a Compras, el reporte por periodo y la vista de conciliación fiscal.

### Solicitudes para Encargados y notas emitidas

El Encargado con permiso de revisión puede ver las solicitudes pendientes asignadas a su cuenta y las que aún carecen de responsable. Puede editar los datos, tomar la solicitud y aprobarla. Al aprobar, se asigna el viaje al solicitante y al Encargado cuando corresponda. **Entrega y cierre** reúne las notas de compra, entrega y flete con un enlace por archivo disponible. El listado reemplaza los controles duplicados de descarga dentro de esa sección.

La migración se aplicó en Supabase local. Se verificaron por API la edición, la asignación, una sola aprobación ante dos solicitudes simultáneas y los permisos entre negocios. También se comprobó que las notas aparezcan tras su emisión y que se descarguen los PDF de compra y entrega y la nota de flete.

### Captura por finca y formulario único de gastos

La compilación completa pasó con Node.js 22. En Supabase local se verificó la captura para dos productores a partir de sus fincas, el rechazo de una finca inválida, el gasto general, el cálculo de $9,900.00 de Corte para 22,000 kg a $450.00 por tonelada y el de $210.00 de Canastos para 7 unidades a $30.00. También se comprobó el rechazo de un ticket de otro viaje y la reversión de toda la captura cuando falló el segundo concepto. Las pruebas de base de datos se ejecutaron con reversión de los datos de prueba.

### Borradores, correcciones y cotejo de pesos

- Corte y Estiba admiten un borrador por concepto, viaje y cuenta. Al seleccionar el **Folio de compra**, el borrador muestra el importe estimado, se convierte en gasto pendiente de revisión y sale de la lista de borradores.
- Administración y el Dueño pueden proponer una corrección y resolverla con motivo. El gasto conserva su importe vigente hasta que se apruebe la propuesta. Si existe otro revisor autorizado, la aprobación corresponde a otra persona.
- **Entrega y cierre** muestra los pesos del viaje por fuente. El expediente fiscal compara los kilos del CFDI de ingreso con los tickets confirmados de planta de las facturas vinculadas. Reconoce kilos y toneladas métricas. Si el XML no permite obtener el peso completo, el cotejo queda pendiente.

Se aplicó la migración en Supabase local y pasó la compilación con Node.js 22. En una transacción revertida se verificó que el borrador se mantiene fuera de los gastos, que otra cuenta no puede aplicarlo, que al convertirlo se calcula Corte por peso, que la corrección mantiene el importe hasta aprobarse y que el CFDI distingue coincidencia de una diferencia de 5 kg.

### Folio de origen y avisos de Corte y Canastos

El aviso usa el Folio de compra del ticket guardado y consulta el estado vigente de Corte y Canastos en el mismo viaje. El total suma los importes aprobados de esos conceptos. En Supabase local se verificaron el prefijo, la actualización del total tras aprobar siete canastos a $30, el filtro de conceptos y el aislamiento entre negocios. La compilación pasó con Node.js 22.

### Resumen por folio y capturas unificadas

**Resumen** muestra los datos del viaje, los tickets activos por **Folio de compra** y sus gastos asociados. Los gastos generales se consultan en una tabla separada. **Compras** ofrece una sola captura de tickets, también accesible desde el grupo del productor. **Capturar gasto** reúne gastos generales, gastos vinculados y borradores de Corte o Estiba.

Con una cuenta de Dueño se verificó en navegador el inventario de un viaje con tres folios de dos productores, el acceso al mismo formulario desde un productor y los controles de asociación y borradores. Con el Encargado asignado se comprobó la consulta del inventario y la captura de gastos. Al entrar con la cuenta de otro negocio, el selector solo mostró su propio negocio. Pasó la compilación con Node.js 22.

### Importes de gastos por viaje

**Resumen** y **Gastos y chofer** muestran a los participantes autorizados los gastos generales aprobados, los aprobados por folio y los importes pendientes y devueltos. En Supabase local se comprobó que $100 generales y $210 por folio suman $310 aprobados y que los importes pendientes y devueltos quedan en sus respectivos renglones. La compilación pasó con Node.js 22.

**Gastos por folio para Estibador.** Desde Resumen o Compras, el Estibador asignado puede consultar los gastos vinculados al ticket y su total aprobado. En Supabase local se comprobó que $210 aprobados por folio se suman al subtotal y que $50 pendientes y $100 generales quedan fuera de ese subtotal. Pasó la compilación con Node.js 22.

### Viajes cancelados en el historial

**Viajes → Historial de viajes** concentra los expedientes cancelados. Los enlaces operativos directos autorizados abren el histórico y la cancelación retira el viaje de las listas, selectores y reportes operativos. **Cobranza** identifica los viajes cancelados y enlaza a su histórico. En Supabase local se verificó que el viaje salga del reporte, que el saldo permanezca en Cobranza y que los movimientos se suspendan hasta resolver la revisión. La compilación pasó con Node.js 22.

### Peso de origen y aprobación de gastos por folio

Corte y Estiba asociados a un Folio de compra se pueden capturar con peso provisional. La API bloquea su aprobación individual o en lote mientras falte confirmar el peso y recalcula el importe con el neto confirmado y la tarifa guardada. Una corrección por cambio de peso conserva el importe aprobado hasta resolver su revisión con el nuevo peso confirmado. PostgreSQL evita repetir un concepto en el mismo ticket y la API dirige al registro existente. El expediente separa kilos capturados, kilos confirmados, kilos por confirmar y kilos por capturar según la apertura. El reporte cuenta los kilos confirmados como comprados.

En localhost se verificaron una captura de Estibador con peso provisional, el rechazo de dos capturas simultáneas del mismo concepto, la reversión de toda una captura mixta con un duplicado, el bloqueo de aprobación antes de confirmar el peso, la aprobación en lote y la revisión posterior por Administración. Con $450.00/t de Corte y $100.00/t de Estiba, al confirmar 21,500 kg los importes se recalcularon a $9,675.00 y $2,150.00. La API rechazó los intentos de aprobación del Estibador y de una cuenta de otro negocio. En el navegador se comprobó la presentación de los totales separados en **Resumen** y **Compras**. Los registros de prueba quedaron en Supabase local.

**Precarga de gastos.** En el navegador local, al abrir **Capturar gasto** como Estibador en un viaje con un solo ticket activo y gastos guardados, ponitero seleccionó el folio y mostró Corte y Estiba con sus tarifas, importes y estados. Se agregaron siete Canastos a $30.00 por unidad. El formulario mostró $210.00 pendientes en el mismo folio y conservó los registros de Corte y Estiba sin repetirlos. Con varios tickets, el usuario elige el folio y el formulario recupera sus gastos guardados.

**Precarga con varios tickets verificada en navegador local.** Como Estibador asignado al viaje de prueba, al cambiar entre dos folios el formulario mostró únicamente los gastos guardados del folio seleccionado. El primero conservó Corte por $9,450.00, Estiba por $2,150.00 y Canastos por $210.00. El segundo tenía Corte por $3,200.00. En ese folio se agregaron Estiba por $800.00 (8,000 kg provisionales a $100.00/t) y Canastos por $75.00 (3 a $25.00). Al cambiar de folio y regresar, cada tabla conservó sus propios importes. El segundo mostró una sola fila por concepto, y Corte, Estiba y Canastos ya no se ofrecían para recaptura. Los registros de prueba quedaron en Supabase local.

### Gestión global de negocios

**Administración general → Gestión de negocios** lista para el Superadministrador los negocios pendientes y aprobados, con titular, fecha y acceso a sus solicitudes de cuenta pendientes. El filtro distingue ambos estados. La aprobación desde la tabla exige motivo y conserva el historial privado de plataforma. Se reutiliza el cambio de estado existente de NestJS y se consulta el estado actualizado si la aprobación ya fue resuelta.

En el navegador de localhost se verificaron el filtro, el acceso a una solicitud desde el conteo y la aprobación concurrente de un negocio de prueba con dos cuentas de Superadministración. Ambas sesiones mostraron el negocio aprobado, una recibió el aviso de conflicto y Supabase local conservó una sola transición auditada. Dueño y Administración no vieron la tabla. La API devolvió HTTP 403 al consultar la gestión global y al intentar aprobar con cuentas de Dueño, Administración, Encargado y otro negocio. El negocio y las cuentas adicionales de prueba quedaron en Supabase local.

**Registro del primer negocio y habilitación del Dueño verificadas en navegador local.** Una cuenta de prueba sin negocio previo usó **Registrar negocio** y quedó como titular. El negocio apareció **Pendiente** en **Mis negocios**. Al abrirlo, la pantalla indicó que requería aprobación para operar y no mostró acceso a **Viajes**, **Registrar viaje** ni **Aprobar negocio**. Una sesión de Superadministración lo aprobó desde **Gestión de negocios** con motivo. Tras recargar y volver a iniciar sesión como Dueño, el mismo enlace mostró **Aprobado**, habilitó **Viajes** y permitió abrir el formulario **Registrar viaje**. La cuenta y el negocio de prueba quedaron en Supabase local.

**Suspensión y reactivación verificadas en navegador local.** En el negocio de prueba, el Dueño consultó un viaje abierto antes de la suspensión. El Superadministrador suspendió el negocio desde **Administración**, con motivo. Al volver a entrar con el mismo enlace, el Dueño vio el estado **Suspendido** y el aviso de bloqueo, sin acceso a Viajes ni a los controles de cambio de estado. La API devolvió HTTP 403 al Dueño al intentar suspender, reactivar o consultar directamente la operación del viaje suspendido. El Superadministrador reactivó el negocio desde el botón **Aprobar negocio** de **Administración**. Al volver a iniciar sesión como Dueño, se recuperó el mismo expediente, con su identificador, folio, cliente y estado **Abierto**. Supabase local conservó los dos cambios de estado en el historial privado de plataforma.

**Eliminación de un negocio propio verificada en navegador local.** Una cuenta Dueño abrió el enlace de otro negocio al que no pertenecía. El navegador solo mostró su propio negocio y la API rechazó la eliminación del ajeno con HTTP 404. En **Administración** de su negocio de prueba, el Dueño vio la advertencia, indicó un motivo y confirmó la eliminación. El negocio desapareció de **Mis negocios** y de **Gestión de negocios**. Su expediente tampoco abrió por enlace directo. En Supabase local se confirmó la baja lógica y la conservación del viaje abierto, su folio, cliente, titularidad, cambios de estado anteriores y auditoría de eliminación con actor y motivo. Esa conservación se comprobó en la base de datos porque los negocios eliminados quedan fuera de los listados del navegador. En esa prueba inicial, el control aún permitía eliminar a una cuenta con rol de Administrador. La prueba de aislamiento cubrió a un Dueño sin membresía en el negocio ajeno.

**Eliminación restringida a titularidad y rol de plataforma.** NestJS verifica el rol efectivo con el negocio bloqueado antes de registrar la baja. En el navegador local, una misma cuenta vio **Eliminar negocio** como Dueño de su negocio de prueba y el control quedó oculto cuando abrió otro negocio donde tenía rol de Administrador. La API rechazó con HTTP 403 a esa cuenta en el negocio ajeno y al Encargado asignado, y con HTTP 404 a una cuenta sin membresía. El Dueño eliminó su propio negocio y el Superadministrador eliminó el segundo desde **Administración**. Ambos salieron de sus listados. Supabase local conservó los viajes y la auditoría. La intervención del Superadministrador quedó en su historial privado. La compilación completa pasó con Node.js 22.

**Historial y restauración de negocios eliminados.** El Superadministrador puede consultar las bajas y restaurarlas con motivo. El sistema recupera el mismo negocio y su estado previo. En el navegador de localhost se restauraron un negocio aprobado, uno suspendido y uno pendiente. El Dueño del aprobado volvió a abrir el mismo viaje por enlace directo, con su folio, cliente y estado **Abierto**. Los otros dos conservaron el bloqueo operativo. La API rechazó el listado y la restauración para Dueño, Administración, Encargado y una cuenta de otro negocio. Los conflictos por titular y nombre ocupado devolvieron HTTP 409 y conservaron las bajas. Dos solicitudes simultáneas produjeron HTTP 201 y HTTP 409, con una sola restauración en la auditoría privada. La compilación pasó con Node.js 22.

**Conflictos de restauración verificados en el navegador local.** El Superadministrador intentó restaurar dos negocios de prueba desde el historial. El primer intento mostró **El titular ya tiene otro negocio vigente** y el segundo **Ya hay un negocio vigente con ese nombre**. Ambos registros siguieron en **Historial de negocios eliminados** en la sesión original y después de recargar y volver a iniciar sesión.

### Recuperación de contraseña

En el inicio de sesión, **¿Olvidaste tu contraseña?** solicita el correo a Supabase Auth y muestra una respuesta neutral. El correo abre la pantalla de restablecimiento. El comprobante viaja en el fragmento del enlace, se retira de la barra de direcciones al cargar el formulario y se verifica únicamente al confirmar la nueva contraseña. La API actualiza la cuenta original.

En localhost se comprobó la solicitud en el navegador y la apertura del formulario desde el enlace de Mailpit. Con cuentas sintéticas, la API aceptó la contraseña nueva, rechazó la anterior y conservó el negocio y rol de la cuenta. Los enlaces vencidos o reutilizados se rechazaron. Una dirección que no existe recibió la misma respuesta y Mailpit no registró un envío para ella. La compilación pasó con Node.js 22.

Para habilitar el correo en producción, configurar la URL del sitio y el servicio SMTP de Supabase Auth, y publicar la [plantilla de recuperación](../supabase/templates/recovery.html) en la configuración de correo del proyecto hospedado. La plantilla y el envío se verificaron en el entorno local.

### Corte y Estiba al guardar el ticket de origen

ponitero genera los gastos pendientes de Corte y Estiba con el neto del ticket y las tarifas guardadas. Prioriza viaje, finca y productor. La captura registra el origen automático y deja el beneficiario por asignar. La aprobación exige confirmar el peso y contar con beneficiario. Un borrador puede completar el gasto automático pendiente del mismo concepto.

En Supabase local se aplicó la migración del beneficiario de gastos automáticos. Por API se verificaron la precedencia de tarifas, el peso neto con bruto, tara y descuentos, la captura sin tarifa, el reintento sin duplicados, la integración con el borrador, los permisos y los bloqueos de aprobación por peso provisional o beneficiario faltante. Con 22,000 kg, Corte a $450.00/t quedó en $9,900.00 y Estiba a $100.00/t quedó en $2,200.00. En el navegador, como Estibador, ambos importes aparecieron pendientes en **Gastos y chofer**. En otra captura de prueba se confirmó el peso, se completaron los beneficiarios y se aprobaron los gastos por $12,100.00 en total.

## Validaciones de Cobranza y del expediente

- **Cobranza.** Están disponibles la previsualización, reversión y anulación con historial. En Supabase local se verificaron la reversión de aplicaciones por viaje y de flete agrupado, devolución de adelanto, corrección de depósito, aplicaciones y devoluciones de créditos de cliente y excedentes de productor, restauración del ajuste, anulación y reemisión del documento, bloqueo por dependencias, doble reversión y negocio ajeno. También se comprobó que previsualizar deja los saldos guardados intactos. La API en localhost mostró el historial a Administración y rechazó la reversión desde otro negocio con HTTP 404. La compilación pasó con Node.js 22. Las pruebas de saldos revirtieron sus datos temporales.

  **Validación en navegador local, 15 de diciembre de 2026.** Con la cuenta Dueño de Piñas del Sur se registró un depósito de prueba por $1,000.00 y se aplicaron $600.00 a una factura de prueba. La vista previa mostró $400.00 → $1,000.00 disponibles y $16,400.00 → $17,000.00 por cobrar en la factura y el viaje. La aplicación permaneció vigente hasta confirmar y después quedó revertida. La vista previa de anulación mostró $1,000.00 → Retirado. Tras confirmar, recargar y volver a iniciar sesión, el historial mostró ambos movimientos con sus estados, fecha, responsable, motivo y la referencia de respaldo de la anulación. Los registros de prueba quedan en el historial local.

  **Validación de devoluciones y saldos a favor en navegador local, 15 de diciembre de 2026.** Con la cuenta Dueño de Piñas del Sur se confirmó la reversión de una aplicación de crédito de $300.00. El saldo por cobrar de la factura y su viaje regresó de $25,700.00 a $26,000.00 y el crédito disponible pasó de $19,500.00 a $19,800.00. Al revertir una devolución de crédito por $200.00, el disponible volvió a $20,000.00. Al revertir una devolución de adelanto por $100.00, el disponible regresó de $6,900.00 a $7,000.00. Las tres filas quedaron como **Revertido** en el historial. Con una factura que tenía aplicaciones vigentes, la vista previa de anulación enumeró las referencias pendientes, el botón de confirmación siguió deshabilitado y la factura permaneció vigente. Los movimientos de prueba quedan en el historial local.

  **Actualización inmediata del historial.** Cobranza recarga sus saldos e historial después de guardar en **Excedentes y saldos a favor**, conservando la sección activa. En el navegador local, con **Reversiones y anulaciones** abierta, una devolución de $50.00 y una aplicación de $75.00 aparecieron como **Vigente** al guardar, sin cambiar de sección ni recargar la página. Ambos movimientos se revirtieron para restaurar los saldos de prueba y quedaron en el historial. La compilación pasó con Node.js 22.

  **Anulación y refacturación verificadas en navegador local.** Con la cuenta Dueño de Piñas del Sur se revirtieron cuatro aplicaciones vigentes por $83,000.00 de una factura de prueba con dos viajes. La factura recuperó un saldo de $100,000.00 y su vista previa de anulación mostró que se retiraría ese saldo y los dos saldos por viaje. Tras confirmar la anulación, el documento quedó **Anulado** en el historial y ambos viajes volvieron a estar disponibles en **Facturas y fletes**. Se registró una nueva factura local con otro UUID. Su detalle mostró $60,000.00 y $40,000.00 pendientes para los mismos viajes. Se usó una fecha posterior a las aplicaciones originales para validar las reversiones. Los movimientos y documentos de prueba quedaron en localhost.

  **Reversión de notas de crédito y sustituciones verificada en navegador local.** Con la cuenta Dueño de Piñas del Sur se registraron dos ajustes en una factura de prueba de $100,000.00. La nota de crédito dejó $95,000.00 por cobrar. El CFDI de reemplazo dejó $92,000.00 de importe y $90,000.00 por cobrar tras una retención de $2,000.00. Al intentar revertir primero la nota de crédito, Cobranza indicó que debía revertirse el ajuste más reciente y mantuvo deshabilitada la confirmación. Al revertir la sustitución, el saldo volvió a $95,000.00. Al revertir después la nota de crédito, volvió a $100,000.00. El detalle final mostró $60,000.00 y $40,000.00 por viaje, con retenciones de $0.00. Ambos ajustes quedaron como **Revertido** en el historial local.

  **Reversión de excedentes del productor verificada en navegador local.** Con la cuenta Dueño de Piñas del Sur y dos remisiones de prueba de un mismo productor, se aplicaron $400.00 y se registró una devolución de $200.00 sobre un excedente de $600.00. La vista previa de reversión de la aplicación mostró que el saldo por pagar del destino pasaría de $600.00 a $1,000.00 y el saldo por recuperar del origen de $0.00 a $400.00. Después, la vista previa de reversión de la devolución mostró que el saldo por recuperar volvería a $600.00. Tras confirmar ambas operaciones, se verificaron en Supabase local los saldos persistidos de $1,000.00 por pagar y $600.00 por recuperar. El navegador conservó ambos movimientos como **Revertido** en el historial y mostró la referencia de respaldo de la devolución. Las remisiones y los movimientos de prueba quedaron en localhost.

  **Acceso por enlace directo verificado en navegador local.** Con el mismo enlace de Cobranza de Piñas del Sur, la cuenta Dueño abrió **Reversiones y anulaciones** y consultó su historial. El Estibador del mismo negocio llegó a **Inicio**, sin acceso a Cobranza ni a su historial. La cuenta Dueño de Fruta de la Costa vio únicamente su propio negocio y el enlace no abrió Piñas del Sur. La consulta directa a la API local devolvió HTTP 200 al Dueño del negocio, HTTP 403 al Estibador y HTTP 404 a la cuenta de otro negocio. Se creó una cuenta de prueba de Estibador en Supabase local para este caso.

  **Confirmaciones concurrentes verificadas en navegador local.** Dueño y Administración de Piñas del Sur abrieron la misma devolución de adelanto de $250.00 en dos sesiones. Ambas vistas previas mostraron $750.00 → $1,000.00 de disponible y ambas confirmaciones se enviaron en paralelo. Administración obtuvo **Movimiento guardado** y Dueño recibió **El movimiento ya fue revertido o anulado**. El disponible quedó en $1,000.00 y Supabase local registró una sola confirmación en auditoría. La segunda sesión conservó la fila anterior hasta volver a entrar a Cobranza, donde mostró la misma resolución de Administración. La cuenta adicional y el movimiento de prueba quedaron en localhost.

  **Actualización tras una reversión concurrente.** Cuando la API informa que el movimiento ya fue revertido o anulado, Cobranza actualiza los saldos y el historial y conserva la sección activa. Se repitió en el navegador local con Dueño y Administración. Ambas vistas previas mostraron $750.00 → $1,000.00 para la misma devolución de $250.00. Dueño confirmó primero. Administración recibió el aviso de conflicto y vio el movimiento como **Revertido** en la misma sección, sin recargar ni salir de Cobranza. En **Depósitos y adelantos** la segunda sesión mostró $1,000.00 disponibles. Los datos de prueba quedaron en localhost.

  **Vista previa posterior a una reversión verificada en navegador local.** Dueño y Administración abrieron la misma devolución de adelanto de $250.00. Dueño confirmó la reversión primero. En ese momento, la fila de Administración todavía indicaba **Vigente** y la confirmación estaba deshabilitada porque esa sesión no había solicitado la vista previa. Al pulsar **Ver efecto en saldos**, Administración recibió **El movimiento ya fue revertido o anulado** y la fila cambió a **Revertido** en la misma sección, sin dejar una vista previa ni una confirmación disponible. En **Depósitos y adelantos** la segunda sesión mostró $1,000.00 disponibles, frente a los $750.00 iniciales, sin salir de Cobranza ni recargar la página. El movimiento de prueba quedó en localhost.

  **Caso Sabormex 00057 ejecutado en navegador local.** En Piñas del Sur se retomó el viaje sintético `QA-00057-1796103801326` con el ticket de planta 28983 ya registrado. En **Entrega y cierre** se verificaron 18,925 kg de salida, 18,430 kg netos confirmados en planta y una diferencia de 495 kg. Se guardó la confirmación de recepción con el precio definitivo de $6,850.00 por tonelada y se cerró el viaje. Se registró la factura del 23 de junio de 2026 con el UUID `b87c293d-c93d-4d39-a939-0b473060f62d`, $126,245.50 de importe, $1,578.07 de retención y $124,667.43 por cobrar. En **Expediente fiscal** se cargó el XML original y se vinculó a la factura. El cotejo mostró 18,430 kg en ambas fuentes, 0 kg de diferencia y $0.00 de diferencia entre el total del XML y el importe registrado. Mediante un depósito sintético de $124,667.43 aplicado al viaje, la factura y el disponible del depósito quedaron en $0.00. El cotejo fiscal siguió mostrando **Peso conciliado** y diferencia de $0.00 después del pago de prueba. La fecha de envío y la del depósito se usaron para la prueba local, sin validar el envío ni un pago bancario real.

### Remisiones y costos vinculados al ticket

Las compras nuevas se documentan y se pagan por ticket. La remisión estimada usa el folio `C-` del ticket principal y conserva el detalle de la carga. El folio de planta se guarda con `F-`. Los documentos históricos conservan sus folios y sus saldos. **Resumen** muestra el costo por ticket y **Entrega y cierre** reúne el costo operativo y los saldos documentados.

Se aplicó la migración local. Con una transacción revertida se verificaron dos remisiones del mismo productor, un pago de $20,000 que deja $30,000 en un ticket y $54,000 en el otro, el reemplazo con saldo conservado, el costo por ticket, ambos comprobantes en la carga y el folio de planta `F-28983`.

### Validación de la remisión estimada en localhost

El 11 de diciembre de 2026 se probó con un viaje sintético de Piñas del Sur. Desde el navegador se seleccionó el segundo ticket como folio principal, se emitió la remisión por 22,000 kg, se descargó el original y se reemplazó con motivo. La vista conservó el mismo folio y distinguió la versión vigente de la reemplazada. Una cuenta de Fruta de la Costa que abrió el enlace directo en navegador solo vio su propio negocio. Por API se verificó que ambos PDF fueran distintos, que el histórico coincidiera con el original descargado y que otro negocio recibiera 404 en el expediente, las notas, la remisión y ambos PDF.

### Validación de cancelaciones en localhost

El 11 de diciembre de 2026 se probaron dos viajes sintéticos en el navegador con una cuenta de Superadministrador de demostración. La cancelación directa trasladó el expediente al historial. El segundo viaje se mantuvo abierto mientras su solicitud de prueba estaba pendiente y pasó al historial al aprobarla. El expediente conservó el motivo de resolución y mostró la suspensión de pagos y cobros por revisión financiera pendiente.

Ambos viajes aparecieron en **Viajes → Historial de viajes**. El enlace operativo anterior abrió el histórico para la cuenta autorizada. Con una cuenta de otro negocio, el mismo enlace quedó sin expediente visible. La API devolvió 404 para el expediente operativo y el detalle de cancelación de ambos viajes.

### Validación de gastos con Estibador asignado

El 11 de diciembre de 2026 se verificó en localhost, con una cuenta de demostración y un viaje de QA ya asignado, que **Resumen** y **Gastos y chofer** mostraron $310.00 aprobados para pago ($100.00 generales y $210.00 por folio) y $140.00 pendientes de revisión. En **Resumen** y **Compras**, el folio `C-QA-MOVIL-001` mostró $210.00 de Canastos aprobados y $50.00 de Escalera pendientes. El folio `C-QA-ORIGEN` mostró $90.00 de Canastos pendientes y $0.00 aprobados. En **Gastos registrados** también se comprobó la asociación de los gastos generales y por folio.

### Captura móvil con Estibador e ingreso por enlace directo

En localhost, con un ancho real de 390 px y una cuenta de Estibador asignado con permisos de captura, se guardó el ticket sintético `C-3912611` de 10,000 kg. En **Gastos y chofer** se guardaron $100.00 de Estiba como gasto general y $4,500.00 de Corte por folio a $450.00 por tonelada. La vista y la API confirmaron ambos registros pendientes de revisión, por $4,600.00. Con una cuenta de otro negocio, el enlace directo quedó sin expediente visible y la API devolvió 404.

### Validación de borradores, correcciones y cotejo fiscal en localhost

- **Borradores de gastos.** Como Estibador de un viaje de QA se guardaron y reanudaron los borradores de Corte y Estiba. Se comprobó que el total pendiente se mantuvo en $4,600.00 mientras eran borradores. Se vincularon a `C-3912612` de 10,000 kg y quedaron pendientes de revisión por $3,500.00 y $1,000.00, respectivamente.
- **Corrección de gastos.** Una cuenta de Superadministrador propuso ajustar un gasto de Agua de $100.00 a $125.00. El importe vigente permaneció en $100.00 hasta que la cuenta de Dueño aprobó la corrección. La tabla mostró $125.00 y el detalle conservó el motivo.
- **Cotejo fiscal.** El detalle del CFDI de prueba mostró 7,505 kg facturados, 7,500 kg confirmados en planta y 5 kg de diferencia. El estado se mostró como **Diferencia pendiente de conciliación**.

### Captura y revisión por lote con Encargado asignado

En localhost, el Encargado asignado al viaje sintético seleccionó **Finca QA Lote Encargado** y comprobó que se mostrara el productor vinculado. Guardó el folio `C-3912613` por 8,000 kg, capturó $125.00 de Estiba como gasto general y $3,600.00 de Corte por folio a $450.00 por tonelada. El lote mostró dos gastos por $3,725.00.

La API rechazó la autoaprobación porque había otra persona autorizada. El Encargado devolvió el lote y en el navegador se comprobaron el estado **Devuelto** y el mismo motivo en ambos registros.

### Historial de un folio reutilizado

En localhost se canceló el ticket `C-3912614` de 8,000 kg en un viaje sintético y se reutilizó el folio para un ticket de 9,000 kg en otro viaje del mismo negocio. El historial del viaje original mostró **Cancelado** con la fecha de cancelación. El historial del segundo mostró **Activo**. Cada historial mostró solo su propio ticket. Se ajustó la interfaz para que **Historial de tickets** también se abra en viajes que solo tienen tickets activos.

### Pesaje de origen y estimación por ticket

Se aplicó la migración en Supabase local. Con un Encargado asignado, el navegador calculó 10,000 kg netos a partir de 15,250 kg brutos, 5,000 kg de tara y 250 kg de descuentos. La API rechazó 9,999 kg como neto impreso y permitió guardar 10,000 kg. El folio `C-5912611` mostró $45,000.00 de estimación en Compras y Resumen con una tarifa sugerida de $4,500.00 por tonelada. Tras aprobar $5,000.00 por tonelada, el importe de compra fue $50,000.00 y la estimación siguió en $45,000.00.

Por API se verificó que una corrección a 9,800 kg recalcula la estimación a $44,100.00 con el precio sugerido guardado y el importe aprobado a $49,000.00. Un ticket anterior siguió disponible con su peso neto y sin estimación guardada. La cuenta de otro negocio recibió 404. La compilación pasó con Node.js 22.

### Descarte de borradores al cerrar un viaje

En localhost, una cuenta de Dueño revisó dos borradores de Corte y Estiba de distintas cuentas, confirmó el descarte con motivo y cerró el viaje. El expediente cerrado mostró los dos registros en **Historial de borradores descartados**, con responsable, fecha y motivo. El costo de gastos aprobados permaneció en $0.00. La API rechazó el motivo ausente y la confirmación ausente o desactualizada, conservando el viaje abierto y sus borradores en los tres intentos. También se comprobó el bloqueo de una cuenta de otro negocio. La compilación pasó con Node.js 22.

Consulta las reglas y los criterios de aceptación en el [análisis funcional](analisis-funcional.md).

### Precarga de gastos y tickets por viaje y folio

En localhost, Administración cambió entre dos folios de un mismo viaje y verificó los gastos guardados de cada uno. Los canastos mostraron 7 × $30.00 en el primer folio y 3 × $25.00 en el segundo. Una partida adicional sin guardar dejó de mostrarse al cambiar de folio. Al reabrir un borrador de Corte se recuperaron la fecha del 10 de diciembre, el beneficiario registrado y la tarifa de $124.50/t. Al recargar y volver a iniciar sesión se recuperaron el folio y los pesos bruto, tara y neto del borrador de origen. Pasó la compilación con Node.js 22.

**HU-06 y HU-15 · Navegador local, 18 de diciembre de 2026.** En un viaje abierto de demostración con pesaje histórico, el Dueño abrió **Entrega y cierre → Corregir ticket de fábrica**. Coincidieron los valores de la API, la base y el formulario, incluido el descuento vacío. Se preservó el folio original de ese documento anterior a la normalización `F-`. Se comprobó la lectura sin guardar correcciones.

| Folio guardado | Fecha | Bruto | Tara | Descuentos | Neto |
|---|---|---:|---:|---|---:|
| `QA-PLANTA-1796241070170` | 2026-06-16 | 16,000 kg | 8,500 kg | Sin dato | 7,500 kg |

**Gastos y chofer** mostró $7,500.00 por pagar y **Entrega y cierre** separó los renglones por pagar y por recuperar. Al abrir el mismo enlace con la cuenta de otro negocio, el navegador solo mostró la empresa propia, sin expediente ni saldos. La prueba de integración comprobó el prefijo `F-` en una captura nueva. Queda por verificar en navegador la precarga de un descuento distinto de cero.
