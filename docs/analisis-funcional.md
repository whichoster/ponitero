# ponitero · Análisis funcional y definición de la aplicación

**Alcance.** Este documento conserva la definición funcional entregada para el proyecto. El estado actual de implementación y verificación se mantiene en [Estado de implementación](estado-implementacion.md).

## 1. Evidencia y estado del proyecto

| Fuente | Alcance |
|---|---|
| Conversación y cuaderno | Reglas aprobadas y ejemplo independiente de captura manual. |
| Correos y CFDI de Sabormex | Casos documentales de recepción, consolidación y conciliación. |
| Código local de ponitero | Aplicación de operaciones, administración y cobranza. |
| Sitio en la nube | El código se publica en GitHub. La verificación documentada corresponde al entorno local. |

### Estado por módulo

| Módulo | Implementado | Pendiente funcional |
|---|---|---|
| Negocios y solicitudes | Roles diferenciados, aislamiento por negocio, asignación opcional del Encargado y revisión de solicitudes según permisos. Historial privado del Superadministrador. | |
| Compras y remisiones | Folio de origen único entre tickets activos del negocio, confirmación de peso, aprobación de precio, emisión y reemplazo de remisiones, pagos al productor, saldos por recuperar, pesaje de origen y estimación por ticket. | |
| Gastos, cierre y cancelación | Gastos generales y por folio, borradores de Corte y Estiba, descarte al cierre con motivo e historial, revisión por lote, correcciones en dos pasos e historial de viajes cancelados. | |
| Recepción y facturación | Confirmación de peso y precio, tabla de cinco pesos, facturas agrupadas y cotejo de kilos del CFDI. | |
| Cobranza y expediente fiscal | Depósitos, adelantos, aplicaciones, devoluciones, ajustes de factura, saldos a favor, custodia de XML y reversión o anulación de movimientos. | El tratamiento fiscal del flete por cobrar requiere revisión con el contador. |

Las pruebas pendientes de los flujos disponibles se registran en el estado de implementación.

Los criterios de aceptación de la sección 8 describen resultados esperados. El [estado de implementación](estado-implementacion.md) registra los escenarios ejecutados y sus resultados.

## 2. Objetivo y participantes

El **viaje** concentra los ingresos, costos, documentos y pagos de una entrega. La aplicación debe responder cuánto se puede ofrecer al productor antes de comprar, cuánto dejó efectivamente el viaje y cuánto queda por pagar o cobrar.

| Participante | Función |
|---|---|
| Productor o proveedor o agricultor         | Vende la piña. Puede haber varios tickets del mismo productor. Cada ticket nuevo tiene una remisión de compra vigente y su propio saldo. |
| Empresa o Cliente, por ejemplo Sabormex | Pacta el precio del producto por viaje, recibe y pesa la carga, confirma el importe a facturar por correo y paga. Puede acordar un importe de flete por tonelada entregada, exigible por separado. |
| Chofer o transportista | Pacta una tarifa por tonelada recibida, recibe un adelanto, entrega el ticket de fábrica y cobra el saldo. |
| Cuadrilla y otros prestadores | Reciben pagos por corte, estiba y otros servicios o insumos. Se registra cada movimiento. |
| Comercializador o Dueño de negocio| Compra, coordina el embarque, registra los gastos, emite las remisiones, gestiona el CFDI y concilia cobros y pagos. |

### Registro de cuenta y solicitud de acceso

**Crear cuenta** solicita nombre completo, alias, correo y contraseña. La persona selecciona un negocio aprobado y un rol solicitado (**Estibador**, **Encargado** o **Administrador**). La solicitud queda pendiente de habilitación. El acceso requiere una membresía autorizada en el negocio y el rol efectivo se obtiene de esa membresía.

En **Empleados**, **Solicitudes pendientes de crear cuenta** muestra las solicitudes del negocio con nombre, alias, correo, fecha y rol solicitado. Los revisores autorizados pueden aprobar una cuenta con correo confirmado o rechazarla con motivo. La aprobación crea una sola membresía y la cuenta puede consultar su resolución. Las solicitudes se resuelven en una transacción que conserva el actor, la fecha y el motivo cuando corresponda.

**¿Olvidaste tu contraseña?** En inicio de sesión, solicitar el correo de la cuenta y mostrar el mismo mensaje de recepción exista o no la cuenta. Supabase Auth envía un enlace temporal de un solo uso que abre **Restablecer contraseña** en ponitero. La persona captura y confirma su nueva contraseña. La API verifica el comprobante al guardar y pide solicitar otro enlace si venció o ya se usó. Después del cambio, la persona vuelve a iniciar sesión con la misma cuenta y conserva sus negocios, roles y solicitudes. El cambio de contraseña respeta el estado de cada negocio y sus permisos.

### Negocios y permisos

Cada negocio se registra de forma independiente y queda pendiente de aprobación del superadministrador, incluido el negocio inicial. El superadministrador puede aprobar, suspender o reactivar negocios y acceder a cualquier negocio sin autorización previa para dar soporte y gestionarlo con las facultades del Dueño. El historial de sus acciones queda disponible exclusivamente para el superadministrador.

En **Administración general → Gestión de negocios**, el Superadministrador consulta los negocios pendientes de aprobación y aprobados. La tabla ordena primero los pendientes, permite filtrar por estado y muestra el titular, la fecha de registro y el número de solicitudes de cuenta pendientes de cada negocio. Ese conteo abre las solicitudes correspondientes en **Empleados**. Al aprobar desde la fila, la confirmación identifica el negocio y exige un motivo. NestJS verifica el rol de plataforma y registra la transición una sola vez. Si otra sesión ya resolvió el cambio, se actualiza el listado y se muestra el conflicto. Los negocios suspendidos se gestionan desde **Administración** del negocio.

El **Historial de negocios eliminados** solo está disponible para el Superadministrador. Muestra titular, estado anterior, fecha, responsable y motivo de la baja. **Restaurar negocio** requiere confirmación y motivo. La restauración conserva el mismo negocio, su titularidad, membresías, solicitudes, viajes, documentos y movimientos. Un negocio aprobado vuelve a operar. Si el estado previo era pendiente o suspendido, conserva el bloqueo hasta que el Superadministrador lo habilite. La API bloquea la restauración si el titular tiene otro negocio vigente o el nombre está ocupado y conserva el registro en el historial. Dos confirmaciones simultáneas generan una sola restauración con auditoría privada.

- **Superadministrador.** Puede gestionar cualquier negocio con las facultades del Dueño y administrar las altas, bajas y permisos según las reglas de titularidad y roles.
- Comercializador o Dueño de negocio. consulta el flujo de viajes capturados en proceso y completados, ve estatus de pagos, tiene el control y pantallas como cualquier rol en un apartado ver como ... (Administrador, Encargado de viaje, estibador) mostrando la informacion con los datos del rol que realizo las capturas, La baja revoca el acceso al negocio y a sus viajes asignados, y conserva el historial de las operaciones que realizó la el negocio para una posible reactivacion de negocio. el dueño puede definir los nombres de cada rol si asi lo requiere.
  - **Administrador.** Autoriza,  alta, revoca o elimina roles y permisos de empleados tales como Encargado de viajes, estibadores, da de alta o baja los datos de facturacion para las notas de remision, puede gestionar lo mismo que un Estibador o Encargado de viajes con las mismas pantallas Gestionando los viajes del negocio.
  - **Estibador.**  Solicita viajes, capturan datos de productores o agricultores, capturan datos de vehiculos, capturan datos de tickets de bascula o productores, bajo supervision de un administrador o encargado de viaje, Captura gastos en los viajes asignados. También puede iniciar sesión, seleccionar un negocio al que pertenece y usar **Solicitar viaje** desde su panel, Puede consultar sus propias solicitudes y su estado dentro del negocio.
  - **Encargado de viaje.** Coordina a los estibadores, la cuadrilla y los choferes de los vehículos de los viajes a su cargo. Con permiso de revisión, puede gestionar las solicitudes asignadas a su cuenta y las pendientes sin Encargado dentro del mismo negocio. Administración y el Dueño pueden revisar y aprobar cualquier solicitud de su negocio.
  - **Eliminación del negocio.** El Superadministrador puede eliminar cualquier negocio y el Dueño solo puede eliminar el negocio del que es titular. La API exige uno de estos roles sobre el negocio seleccionado. Antes de confirmar, la aplicación identifica el negocio, explica la revocación del acceso y ofrece exportar sus viajes. La eliminación lo retira de los listados y conserva los datos y la auditoría.


Los datos se aíslan por negocio para sus miembros. El superadministrador tiene acceso global para gestión y soporte. La API registra sus acciones con actor, negocio, fecha y acción, y restringe su historial al rol de superadministrador, incluidos los listados, detalles y exportaciones. Las altas, bajas y cambios de permisos, así como la eliminación de negocios, dejan historial de actor, fecha, acción y motivo,se mostrara en un apartado independiente, mostrando los registros por viaje y estructurados para una comprension clara.

### Altas, edición de permisos y titularidad

El Superadministrador puede gestionar empleados de cualquier negocio activo, dar de alta Administradores, Encargados y Estibadores y cambiar el rol vigente entre esos tres roles. Para asignar un Dueño usa **Transferir titularidad** con una cuenta de correo confirmado, confirmación y motivo. Cada negocio mantiene un solo Dueño y cada titular puede tener un solo negocio activo. El titular saliente queda como Administrador. El Dueño puede dar de alta los tres roles del negocio. Administración puede dar de alta Encargados y Estibadores cuando tiene permiso de gestión de personal.

El Dueño y Administración pueden cambiar el rol entre Encargado y Estibador y habilitar o revocar **Solicitar viajes**, **Capturar tickets**, **Capturar gastos** y **Revisar operaciones**. La revisión está reservada al Encargado en sus viajes asignados, además de los roles administrativos. Al cambiar un Encargado a Estibador se retira esa facultad y se muestran sus viajes abiertos asignados para revisar la supervisión. Los permisos se validan en cada solicitud a la API.

### Panel del administrador
Al abrir un negocio, **Inicio** muestra los pendientes del rol. Administración ve solicitudes por revisar.
-Pagina de empleados
-Pagina de solicitudes pendientes por revisar
    En **Solicitudes de viaje**, Administración, el Dueño o el Encargado de viaje autorizado pueden revisar y editar los datos de apertura antes de resolver la solicitud. Si otra persona autorizada actualizó la solicitud desde que se abrió la revisión, la API rechaza la acción y la aplicación pide recargar la versión vigente.
-el menu tambien tiene  Remisiones, **Entrega y cierre** y **Cobranza**
-Notas de Remision emite las notas de remision de Provedores o productores y/o notas de remision Empresa o Cliente,
-Administrador también tiene **Cobranza** y **Administración**, donde están **Empleados**, el historial y la exportación.


### Página de empleados
Al abrir un negocio, **Inicio** muestra los pendientes del rol.
-El menú del negocio contiene **Inicio**,**Viajes** si tiene asigandos y **Solicitudes** pendientes si tiene.
-puede elegir **Solicitar viaje** desde el encabezado.
  Solicitud de viaje por un Estibador:
          1. El Estibador selecciona **Solicitar viaje** y abre un formulario nuevo para captura los datos de apertura y del vehículo. En cada solicitud puede elegir un Encargado de viaje activo de su negocio, si hay alguno disponible. La selección es opcional pero debe mostrarse los encargados disponibles. Si queda sin Encargado, un Encargado autorizado del mismo negocio puede tomarla. Administración o el Dueño pueden tramitarla sin esa asignación.
          2. La solicitud queda **Pendiente de aprobación** hasta que un revisor autorizado la resuelve.
          3. En **Solicitudes de viaje**, Administración y el Dueño pueden revisar las solicitudes del negocio. El Encargado con permiso de revisión ve las solicitudes pendientes sin Encargado y las asignadas a su cuenta. Puede guardar correcciones sin aprobar, tomar una solicitud sin responsable o aprobarla. Puede asignarse al aprobarla si aún está libre. En la aprobación, el viaje conserva el Encargado asignado, si lo hay. Si otra persona autorizada actualizó la solicitud desde que se abrió la revisión, la API rechaza la acción y la aplicación pide recargar la versión vigente.
          4. **Aprobar** guarda la versión revisada, crea un solo viaje y lo asigna al estibador solicitante en la misma transacción. El Estibador consulta los datos aprobados. La bandeja de pendientes muestra las solicitudes que aún requieren revisión.
          5. **Devolver** requiere un motivo. El encargado ve el motivo y recibe la versión revisada como borrador editable. Al corregirla y reenviarla, la solicitud vuelve a **Pendiente de aprobación** por un Encargado de viaje,Adminsitrador, o Dueño de negocio.
          6. **Cancelar solicitud** requiere motivo y confirmación. El encargado puede consultar el estado **Cancelada** y su motivo. La solicitud queda cerrada para edición, reenvío y aprobación.
          7. Puede consultar sus propias solicitudes y su estado dentro del negocio, en auna pagina nueva se muestra desde el encabezado al lado de **Solicitar Viaje** El historial registra cambios en los datos y motivo cuando corresponda, actor, fecha, acción, mostrando los datos en una tabla ordenada en una sola pagina.
-El encargado ve las solicitudes por corregir y sus viajes asignados

En **Viajes**, se muestran en una lista los viajes abiertos. Cada viaje se identifica por folio del viaje, cliente y estado. **Registrar viaje** está en ese apartado en el encabezado, **Ir al viaje aprobado** abre directamente su expediente a una pagina nueva. Las secciones del expediente son **Resumen**, **Compra a Productor**, **Gastos**, según los permisos del rol. El resumen orienta a la siguiente acción y el saldo del viaje enlaza a su vista en Cobranza. El negocio, el apartado y el viaje se conservan en la dirección de la página. Cambiar de sección dentro del mismo expediente conserva el borrador.

En el encabezado de **Viajes**, **Comprar a productores** está disponible para los roles que ya tienen acceso administrativo. Desde la lista abre el selector del negocio activo, que muestra folio, cliente y estado. Desde un expediente abierto lleva directamente a **Compras** de ese viaje. **Volver al selector de viajes** conserva el negocio y permite elegir otro viaje.

**Empleados** abre una página independiente. La tabla consulta las membresías activas del negocio en PostgreSQL y presenta 20 registros por página, ordenados por correo. Muestra nombre completo, alias, correo, negocio, rol solicitado y rol vigente, además de los permisos y acciones correspondientes. El rol solicitado corresponde al registro en ese negocio y se conserva aunque cambie el rol vigente. Los campos faltantes muestran **Sin registro**. La contraseña queda fuera de la tabla y de la respuesta de la API. Solo ofrece acciones autorizadas para cada fila.

- **Agregar empleado** se activa en el último renglón de cada página, con `--` como valor de presentación de campos vacíos. Captura el correo de una cuenta confirmada, el rol autorizado y el motivo. Al guardar, la cuenta se ordena con la lista y se recuperan su nombre y alias.
- **Editar** habilita el rol vigente y sus permisos en la misma fila, con **Guardar**, **Cancelar** y motivo. Los demás datos se consultan desde la cuenta o la membresía. El Superadministrador puede abrir **Transferir titularidad** desde **Rol vigente** de la cuenta destino. Antes de guardar, la confirmación identifica al titular actual y al destinatario. Para una cuenta confirmada fuera de la lista, usar **Transferir a otra cuenta**.
- El icono de **Eliminar** confirma la baja individual. **Eliminar seleccionados** permite dar de baja a varios empleados. La casilla de encabezado selecciona las filas elegibles de la página actual. La selección y su contador se conservan al pasar de página.
- El modal de baja identifica a las personas afectadas, pide un motivo y requiere confirmación. El superadministrador puede dar de baja a cualquier Participante.
- El Dueño de negocio y/o Administrador con permiso de gestión solo puede dar de baja a encargados del mismo negocio. La API valida todo el lote y aplica las bajas en una sola transacción. Si alguna baja no procede, el lote queda intacto. Cada baja revoca la membresía y las asignaciones de ese negocio y conserva la cuenta y el historial de operaciones.

### Presentación de registros en tablas

Empleados, Viajes y Solicitudes presentan tablas con encabezados fijos al desplazar, separadores suaves y estados visibles. Compras, Gastos, Remisiones y Cobranza usan filas compactas y alternas, valores numéricos alineados a la derecha y totales donde corresponda. Los catálogos, avisos e historiales usan el mismo sistema. En celular quedan visibles las columnas esenciales y se pueden desplegar los demás datos del registro y sus acciones. Los formularios, los PDF y los indicadores de resumen conservan sus formatos.

### Registro de negocio con nombre existente

Antes de registrar un negocio, el sistema verifica si el nombre ya existe. La comparación ignora mayúsculas, minúsculas y espacios sobrantes. Si hay coincidencia, la aplicación avisa y pregunta cómo desea continuar. La persona puede **Cambiar el nombre** o **Volver**. Si ya tiene acceso al negocio existente, también puede elegir **Ir al negocio existente**. La coincidencia conserva lo capturado y no crea un segundo negocio ni concede acceso por sí sola. La API aplica esta regla también cuando dos personas intentan registrar el mismo nombre al mismo tiempo.

### Regreso al apartado o paso anterior

Cada apartado y cada paso de captura permite **Volver** con una flecha hacia la izquierda a la pantalla o al paso del que se llegó. En un formulario de varios pasos, regresar conserva lo capturado. Si volver implica salir de un formulario y perder datos sin guardar, la aplicación pide confirmación y permite permanecer en la pantalla para continuar. Volver no deshace operaciones ya guardadas.

###

## 3. Flujo operativo completo

1. **Abrir el viaje.**

   -El administrador puede abrirlo directamente o aprobar una solicitud de un encargado.
   -Antes de abrir el expediente o capturar movimientos, si datos existen carga los datos existentes, el administrador registra los datos de apertura si no existen,  Si el encargado solicita el viaje, captura estos mismos datos en la solicitud para que el administrador los revise antes de abrir el expediente. Identificar cliente, producto y variedad, fecha, kilos previstos y precio de venta estimado. Conservar por separado el precio confirmado para facturar. Registrar como datos obligatorios el chofer, las placas, el tipo de vehículo y tipo de identificaion INE o No. de Licencia y opcional adelantos al chofer, que se registran como abonos y reducen el saldo de su flete. El campo **Tipo de vehículo** muestra una lista de selección única con las opciones **Torton**, **Rabón**, **Camioneta** y **Jaula**. La cantidad de canastos y la tara del vehículo son opcionales en la solicitud y en la apertura. La tara se registra en kg. Registrar la tarifa del chofer y cuando aplique, la tarifa de flete que aportara el cliente. Guardar las tarifas de este viaje con opcion al administrador a modificar los costos posteriormente. El viaje puede llevar varias variedades y Sabormex pacta un solo precio de venta por tonelada para todo el viaje.

   En un viaje abierto con los datos de vehículo pendientes, el administrador del negocio o un encargado asignado puede registrar obligatorios el chofer, las placas, el tipo de vehículo y tipo de identificaion INE o No. de Licencia y opcional adelantos al chofer, que se registran como abonos y reducen el saldo de su flete, la cantidad de canastos y la tara, ambas opcionales. El administrador puede completar los acuerdos comerciales que falten. Las placas y ticket de Productor identifican al vehículo dentro del negocio e impiden que se asigne a dos viajes abiertos a la vez. Una solicitud propone el vehículo y la aprobación confirma su disponibilidad.

   Al abrir o solicitar un viaje, aplicar la regla general de precarga de fechas. La fecha se puede cambiar según los permisos del rol. El **Folio de compra** es opcional al abrir o solicitar el viaje. Si falta el comprobante, se puede capturar después. Si falta el folio del viaje, ponitero lo asigna al guardar o aprobar. Capturar el **Precio sugerido de compra por tonelada** como referencia de compra. En **Entrega y cierre**, Administración puede registrar por separado el precio estimado de venta antes de simular o emitir la remisión.

3. **Planear la compra.** Precargar los kilos previstos, el Precio del Cliente o Empresa, el precio a ofrecer al Productor  y las tarifas de flete del viaje. Sugerir una merma ajustable a partir del rango documentado del mes en kilos. Para una carga de 20 t, diciembre tiene una merma observada de 100–300 kg (0.5%–1.5%) y mayo de 700–800 kg (3.5%–4%).

   Administración o Comercializador o Dueño de negocio registra por productor las toneladas requeridas, el precio por tonelada ofertada y los gastos a acordar para el Comercializador o el Productor. Puede comparar opciones para completar la carga con uno o varios productores en un solo viaje. En una opción mixta se capturan los gastos aplicables y los gastos comunes se cuentan una sola vez.

   Al ajustar una opción, mostrar kilos estimados en fábrica, costo total, reserva, utilidad en pesos y margen después de la reserva. Conforme se guardan tickets, incorporar los kilos e importes ya comprometidos y simular las compras para completar la carga. **Guardar estimación** conserva una versión del escenario. mostrar la estimacion de manera clara y entendible para **Modificar estimación** precarga la última versión y guarda una nueva al confirmar.

4. **Comprar a productores.** Registrar los comprobantes de origen de la compra. Cada ticket conserva su propio **Folio de compra**, único entre los tickets activos del negocio, incluso entre viajes, junto con la finca, el productor, la variedad, los kilos, el precio de compra por tonelada y el importe. El precio puede variar entre tickets. Emitir una remisión de compra y mantener un saldo por ticket. La remisión usa el mismo Folio de compra `C-<folio impreso de báscula>`. Las remisiones agrupadas históricas conservan sus pagos y saldos. Las variedades iniciales son piña fresca Cayena, MD2, Champaca y Otra con descripción. Conservar el precio y la reserva pactados por compra. La reserva comercial se reparte entre todos los productores por kilos comprados, con o sin CFDI. Registrar los pagos y saldos por compra.

   **Agregar ticket de productor o de báscula.** En un viaje abierto, los participantes autorizados capturan el **Folio de compra**, la finca, la variedad y el peso neto indicado en el comprobante. La finca seleccionada determina el productor. Si falta el vínculo en el catálogo, se conserva el borrador hasta que un usuario autorizado lo complete. Al abrir la captura desde un grupo por productor, el mismo formulario filtra sus fincas. Al reanudar un borrador, precargar el folio, la finca, la variedad, la descripción de **Otra** y los kilos que ya estén capturados.

   **Pesaje de origen.** Capturar el peso neto impreso. Cuando el comprobante incluye el desglose, capturar el bruto y la tara, además de los descuentos si corresponden. La pantalla muestra el neto calculado como bruto menos tara y descuentos. El servidor guarda el pesaje si ese resultado coincide con el neto impreso. Si el comprobante solo indica el neto, se puede guardar sin desglose.

   **Estimación por ticket.** Al guardar el ticket, conservar el precio sugerido por tonelada vigente en la apertura del viaje, si existe. Calcular y guardar el importe estimado como kilos netos ÷ 1,000 × precio sugerido, redondeado a centavos. **Compras** y **Resumen** lo muestran a roles administrativos y al Encargado asignado con permiso de revisión. Si se corrige el neto, recalcular con el precio sugerido que quedó guardado en ese ticket. Los tickets previos y los viajes sin precio sugerido aparecen sin estimación guardada. El importe aprobado y el saldo de la remisión se consultan por separado.

   **Confirmar el peso y aprobar el precio.** El Encargado asignado con permiso de revisión, Administración o el Dueño pueden confirmar los kilos y aprobar el precio de compra en acciones separadas. El precio sugerido del viaje sirve de referencia. El importe de compra se obtiene al dividir los kilos netos entre 1,000 y multiplicar por el precio aprobado por tonelada. El saldo por pagar al productor se consulta en su remisión de compra y considera los pagos registrados.

   **Resumen y compras.** El inventario muestra una fila por folio activo con productor, finca, variedad, kilos y estado del peso. Cada fila permite consultar sus gastos vinculados. Los gastos generales se presentan una sola vez. En celular, el folio, los kilos y el estado se muestran primero. **Compras** agrupa los tickets por productor y permite consultar las remisiones según el rol.

   **Corregir un ticket.** Administración o el Dueño pueden cambiar el folio, la finca, la variedad o el peso de un ticket en un viaje abierto, con motivo e historial. Si cambia el peso confirmado, el ticket vuelve a **Pendiente de confirmar** y los gastos vinculados quedan señalados para revisión. Las remisiones emitidas conservan sus datos originales y se corrigen mediante el flujo de reemplazo. El expediente de un viaje cerrado, reasignado o cancelado conserva los tickets para consulta.

   **PDF de la remisión de compra.** Adaptar la plantilla de la remisión estimada de entrega. Mostrar productor, viaje, fecha y folio de remisión. Incluir el ticket con Folio de compra, finca, variedad, kilos confirmados, precio aprobado e importe. Mostrar el total en número y letra. Conservar el folio del comprobante y distinguir los reemplazos por versión. En documentos agrupados históricos, conservar sus folios y su historial.

   **Pagos al productor.** En **Compra a Productor**, solo Administración o el Dueño del mismo negocio pueden registrar pagos parciales o totales desde la remisión de compra. Solicitar fecha, importe y referencia, con comprobante opcional. Mostrar el total de compra, el importe pagado y el saldo pendiente. Cada pago conserva su vínculo con la remisión y queda en el historial. El pago reduce el saldo con el productor. El costo de compra se calcula con los kilos y el precio aprobado. Si se reemplaza la remisión, la nueva reconoce los pagos ya realizados para calcular su saldo. Cada pago conserva su vínculo histórico con el **Folio de remisión de compra** original y cuenta una sola vez, aun si hay varios reemplazos.

   Si los pagos reconocidos superan el total de la remisión vigente, mostrar **$0 por pagar** y registrar la diferencia como **saldo por recuperar del productor**. Administración o el Dueño pueden registrar una devolución total o parcial del productor o aplicar todo o parte del excedente a otra compra del mismo productor y negocio. Cada devolución o aplicación reduce el importe disponible y conserva su vínculo con la remisión de origen y con la compra de destino cuando corresponda. La API impide exceder el importe disponible o usarlo en otro negocio o para otro productor.

5. **Registrar gastos y adelantos.** Capturar cada pago de corte, estiba, canastos, escalera, agua, lonches, mandados y combustible para movimientos propios. Guardar fecha(poner  fecha actual por default), concepto, importe, encargado y evidencia cuando exista. Los adelantos al chofer deben ser capturados y registrados para ser considerados como parte del flete. Registrar el gasto con su beneficiario y su estado de revisión. La aprobación autoriza el importe y el registro del gasto conserva su evidencia cuando existe. El saldo de flete al chofer queda pendiente hasta su liquidación contra el ticket de entrega al cliente. Los encargados capturan desde su celular en viajes asignados. Si hay una falla de red u otro impedimento, reportan el gasto por mensaje o llamada y el administrador lo captura indicando el origen, los cambios tienen que registrarse y mostrarse para consulta para el encargado o el administrador. Solo los gastos aprobados se suman al costo y al margen. las solicitudes de aprobacion deben poder verse agrupados por viajes y en una sola pagina en un formato de tabla para modifcar facil y rapido agrupando solicitudes por viaje

   En **Gastos y chofer → Capturar gasto**, seleccionar **Gasto general del viaje** o un **Folio de compra**. Corte y Estiba por folio usan kilos netos ÷ 1,000 × tarifa por tonelada. Canastos, Escalera y los conceptos por unidad usan cantidad × tarifa unitaria. Canastos propone la cantidad del vehículo si existe. El campo **Beneficiario** se puede editar. PostgreSQL guarda todos los conceptos de la captura en una transacción.

6. **Emitir la remisión estimada de entrega y registrar el ticket de fábrica.** Antes de entregar en planta, confirmar los tickets de origen que van en la carga y consolidarlos en una sola remisión para el cliente. La emisión puede continuar mientras estén pendientes los precios de compra de uno o varios tickets. Solo Administración o el Dueño del mismo negocio pueden emitir la remisión estimada al cliente, una vez confirmados los kilos de salida y capturado el precio de venta estimado. El documento muestra los kilos estimados de salida por variedad, el precio de venta estimado y el importe estimado. Incluir folio, datos del cliente y vendedor, vehículo, conductor y origen. Si se conoce, incluir la orden de compra. Generar el PDF y conservar sus valores y una copia del documento emitido.

   **Datos de facturación.** En Administración, el Dueño y Administración gestionan las fichas de clientes y de entidades emisoras del negocio. Cada emisor tiene alias, razón social, RFC, domicilio fiscal, ciudad, estado y código postal. Se pueden conservar varias entidades activas y elegir una como predeterminada. Desactivar una ficha la retira de la selección para nuevas notas y conserva los documentos emitidos.

   **Preparar remisión.** Abrir un borrador desde Entrega y cierre con el cliente del viaje, el emisor predeterminado, el transporte, el origen, los kilos confirmados por variedad y el precio estimado. Permitir elegir otra entidad activa y editar los datos del borrador según el rol. La precarga de fecha sigue la regla general. Las ediciones del borrador se aplican a esa nota y el catálogo se gestiona por separado.

   La vista previa y el PDF emitido comparten plantilla con lugar y fecha, folio, orden de compra o **Pendiente**, datos fiscales de cliente y vendedor, producto, transporte, origen, grados Brix, anotaciones, kilos por variedad, precio por kg, importe y total en número y letra. Al emitir, conservar el PDF y los datos utilizados. Para corregir datos documentales de una nota emitida, pedir motivo y generar un nuevo folio. El historial conserva el PDF anterior y sus vínculos. El reemplazo documental conserva kilos y precio emitidos.

   Al emitir la remisión estimada, seleccionar un Folio de compra principal entre los tickets de la carga. El documento usa ese folio `C-<folio impreso de báscula>` y detalla todos los tickets, con kilos y variedad. La aplicación distingue la remisión de entrega de la de compra por su tipo. El reintento devuelve la misma emisión y los reemplazos quedan registrados por versión.

   **Notas emitidas** reúne en **Entrega y cierre** las remisiones de compra, entrega y flete del viaje. Cada fila identifica el folio, la fecha y el estado, y enlaza al archivo disponible. Las remisiones históricas sin archivo siguen identificadas en el listado. El acceso conserva los permisos de descarga de cada nota.

   Al recibir el ticket de báscula de la empresa, solo Administración o el Dueño del negocio pueden adjuntarlo, vincularlo a la remisión y capturar sus datos. Guardar el número impreso del ticket del cliente con el prefijo `F-`, la fecha, peso bruto, tara, descuentos y peso neto positivo. Cotejar el neto impreso con bruto − tara − descuentos. Guardar el ticket y confirmar el peso neto son acciones separadas. Solo Administración o el Dueño del mismo negocio pueden confirmar el peso neto después del cotejo. Mostrar los kilos de salida, los recibidos y su diferencia. Cuando la báscula entrega un solo neto, usar ese peso para facturar y conservar el desglose por variedad en la remisión de salida. Las correcciones del ticket quedan auditadas y la remisión conserva sus datos emitidos.

   Antes de vincular un CFDI, Administración o el Dueño pueden corregir el peso de planta con un motivo obligatorio. Si cambia el neto, queda **Pendiente de confirmar** y se suspende su uso para facturar. Cuando se confirme el peso corregido, mostrar el importe recalculado con el precio definitivo ya registrado para que Administración o el Dueño lo revisen y confirmen antes de enviarlo a Cobranza. Con un CFDI vinculado, tramitar la corrección en **Cobranza** y conservar el peso y los documentos que respaldaron la factura original.

7. **Determinar la merma y liquidar al chofer.** La base del flete es el peso del ticket. Restar del flete total los anticipos y demás abonos para obtener el saldo. Contabilizar el flete completo una sola vez en el costo. En **Gastos y chofer → Flete del chofer**, mostrar el flete calculado, los adelantos y demás pagos, y el saldo pendiente. Administración o el Dueño pueden registrar el pago final desde esa vista, también después del cierre. El pago reduce el saldo y el costo conserva el importe completo del flete. Si los adelantos y demás pagos superan el cargo final, mostrar $0 por pagar y el excedente como **saldo por recuperar del chofer**. Administración o el Dueño pueden registrar su devolución o aplicarlo al flete de otro viaje del mismo chofer y negocio. Cada movimiento reduce el importe disponible y conserva su vínculo con el viaje de origen y, cuando aplique, el de destino. La API impide exceder el saldo disponible o aplicarlo a otro chofer o negocio. El ticket de fábrica registra solo el peso total recibido. El desglose por variedad se obtiene de los tickets de compra. La venta, el flete a fábrica y la merma usan el peso total recibido.

8. **Confirmar la venta con el correo de recepción.** Asociar cada renglón por cliente y remisión, guardar fecha de ingreso, entrada SAP, orden de compra, kilos netos e importe a facturar. El ticket y el correo deben confirmar **el mismo peso recibido**. Una discrepancia documental se aclara antes de confirmar el viaje. Una orden de compra o un correo puede agrupar varias entregas. Al confirmar el importe ya se puede mostrar el resultado económico con los costos registrados y señalar si hay gastos pendientes de captura. Usar la entrada SAP en el ámbito del cliente para detectar recepciones repetidas en reenvíos. El último PDF contiene solicitudes de febrero a mayo, incluida la remisión 46 repetida con la misma entrada SAP.

9. **Facturar el producto y conciliar el cobro.** La cantidad a facturar es el peso neto confirmado del ticket de entrega. En **Entrega y cierre**, después de confirmar el peso neto, habilitar **Confirmar precio de venta**. Mostrar los kilos netos confirmados, el precio precargado, su fuente y el importe de venta recalculado al ajustar el precio. Para la captura, precargar el precio de venta más reciente del viaje entre la última estimación guardada y la última nota de remisión al cliente emitida. Si ambas fuentes existen, usar la de fecha de registro más reciente y mostrar de dónde salió el precio. Si falta en ambas, dejar el campo vacío para captura manual. Solo Administración o el Dueño del mismo negocio pueden modificar el valor precargado y confirmar el precio definitivo. Si el valor confirmado difiere del estimado de la remisión o del precargado, conservar los valores, el motivo y el respaldo del ajuste en el expediente. Al confirmar, el expediente envía a **Cobranza** los kilos netos, el precio definitivo y el importe de venta para vincularlos con la factura. Una factura timbrada puede agrupar varios viajes. Al importar el XML, cotejar sus kilos con la suma de los pesos netos de los tickets vinculados. Una diferencia deja el cotejo de peso del CFDI pendiente de conciliación. Para el CFDI de ingreso, el sistema suma las cantidades en kilos o toneladas métricas. Si alguna partida no indica una unidad compatible o falta un peso confirmado de planta, el cotejo queda pendiente. Guardar UUID, fecha de emisión, importe asignado a cada viaje, retenciones del CFDI y fecha de envío. En el ejemplo de Sabormex la solicitud indica recepción antes de las 12:00 para procesar el pago. Mostrar el importe de venta, las retenciones y el saldo por cobrar. Aplicar cada depósito a los viajes correspondientes y conservar los saldos y los importes aún sin aplicar.

10. **Solicitar y cobrar el flete acordado con el cliente.** Calcularlo con las toneladas recibidas y su tarifa pactada. Queda fuera de la factura del producto. Puede estar pendiente mientras se acumulan 5, 10, 15 u otro número de viajes. Al solicitarlo, seleccionar los viajes, relacionar el soporte de la solicitud y aplicar el depósito a esos saldos. El soporte operativo es una nota de remisión básica. El cobro se aplica al saldo de flete y se refleja en el total del viaje. El alcance del sistema para este flete es el historial operativo y el cuadre del viaje. Su documentación y tratamiento fiscal se revisan fuera del sistema.

11. **Consultar y cerrar.** Mostrar por viaje el plan y el resultado real, compras y gastos, flete pagado al chofer, saldo por cobrar de producto y saldo por cobrar de flete. El expediente recupera los datos guardados para ese viaje por cualquier persona autorizada que los haya capturado. Los encargados consultan únicamente los viajes asignados y los datos que su rol permite. Administración consulta el expediente completo de su negocio. La situación operativa, el resultado económico, la facturación y la cobranza deben poder avanzar en fechas distintas. Administración o el Dueño del mismo negocio pueden cerrar el viaje directamente, con o sin Encargado asignado. El cierre requiere entrega confirmada, flete al chofer calculado y que todos los gastos enviados estén resueltos. Los gastos pendientes de revisión o devueltos para corrección impiden el cierre. Si solo quedan borradores, **Entrega y cierre** lista los de Corte y Estiba de todo el viaje. Administración o el Dueño revisan la lista, confirman el descarte e indican el motivo obligatorio. Si la lista cambia, deben recargarla y confirmar la versión vigente. El descarte y el cierre se guardan juntos cuando se cumplen los demás requisitos. **Historial de borradores descartados** muestra los registros, el responsable, la fecha y el motivo según los permisos de consulta. Después del cierre pueden seguir pendientes la factura de piña, el flete por cobrar al cliente y los pagos al productor o al chofer. Mostrar **Operación cerrada** junto con los saldos separados por pagar y cobrar. Administración o el Dueño pueden registrar los pagos al productor o al chofer después del cierre. Cada pago reduce el saldo correspondiente y queda vinculado al viaje y a su remisión de compra cuando aplique. El viaje conserva su estado **Cerrado**. Solo Administración o el Dueño del mismo negocio pueden capturar un gasto después del cierre. Registrar fecha, concepto, beneficiario, importe y motivo obligatorio. Al aprobarse, el gasto actualiza el costo y la rentabilidad. El viaje sigue cerrado y su historial identifica la captura, la aprobación y el motivo.

### Remisiones históricas emitidas después del pesaje

Identificar como **Remisión histórica** la remisión de entrega que se emitió después del pesaje en planta con el flujo anterior. Conservar su folio, fecha, kilos, precio e importe consignados cuando estén disponibles, el documento original y sus vínculos con el viaje, el ticket de planta, la factura y los cobros. La identificación como histórica no modifica sus valores ni sus saldos.

La **Remisión estimada** del nuevo flujo documenta los kilos y el precio de salida. Después del pesaje, **Facturación y Cobranza** muestran los datos de la remisión vinculada como referencia y usan los kilos netos confirmados, el precio definitivo y el importe confirmado para facturar. Si ya existe una factura o un cobro asociado a una remisión histórica, conservar la asociación y mostrar los valores registrados.

### Acceso a las remisiones emitidas

Solo Administración o el Dueño del mismo negocio pueden consultar y descargar los documentos emitidos de compra y de entrega al cliente. NestJS verifica el negocio y el rol antes de devolver el documento o habilitar su descarga, también cuando se accede mediante un enlace directo. El Encargado y el Estibador pueden consultar los datos operativos que ya tienen autorizados en su expediente.

### Reemplazo de remisiones emitidas

Solo Administración o el Dueño pueden reemplazar una remisión de compra o de entrega de su negocio. La acción **Reemplazar remisión** muestra el documento vigente y solicita los datos corregidos y un motivo obligatorio. Aplicar a la nueva emisión las validaciones del tipo de remisión correspondiente. La remisión de entrega se puede reemplazar por este flujo hasta antes de vincularla a un CFDI. Una vez vinculada, conservar la remisión y el CFDI como respaldo de la operación y tramitar la corrección desde **Cobranza**, con motivo, responsable, fecha y referencia a los documentos originales.

La API asigna un folio nuevo dentro de la serie que corresponda, guarda el nuevo documento, marca el anterior como **Reemplazado** y vincula ambos en una sola transacción. El expediente muestra cuál está vigente y conserva los folios, los PDF originales, el motivo, el actor y la fecha. Un error conserva el documento anterior como vigente. Un reintento de la misma operación recupera el reemplazo creado.

### Ajustes al saldo de una factura vinculada

En **Cobranza**, Administración o el Dueño registran el motivo de la corrección y adjuntan su respaldo al expediente. El saldo se actualiza cuando se vincula el documento que respalda el nuevo importe, como un CFDI de reemplazo o una nota de crédito. Si la corrección solo aclara un dato y el importe sigue igual, registrar la aclaración en el historial. Conservar el documento original, el ajuste vinculado, los depósitos ya aplicados y la fecha y el actor de la corrección.

Si el importe neto ajustado es menor que los pagos ya aplicados, la factura queda con saldo por cobrar de cero y el excedente se registra como saldo a favor del cliente en el mismo negocio. Administración o el Dueño pueden aplicarlo total o parcialmente a otra factura de piña o a una remisión de flete del mismo cliente y negocio, o registrar su devolución. Cada aplicación identifica el documento de destino. En una remisión de flete agrupada, aplicar el crédito una sola vez al encabezado. Disminuye el saldo por cobrar de la remisión y conserva el importe de flete de cada viaje para calcular su rentabilidad. En **Cobranza** del expediente, mostrar el importe de flete del viaje y, para Administración o el Dueño, un enlace a la remisión agrupada. El detalle de la remisión muestra el importe total, el crédito aplicado y el saldo por cobrar del grupo. Cada aplicación o devolución reduce el crédito disponible y conserva su vínculo con el ajuste y los pagos que lo originaron. En **Cobranza → Depósitos y adelantos**, el apartado **Saldos a favor** muestra la factura de origen, el importe disponible y las acciones **Aplicar** y **Registrar devolución** para Administración y el Dueño.

### Datos compartidos y permisos de captura

El expediente autorizado del viaje es la fuente para mostrar y precargar los datos guardados en los apartados que los necesitan. La estimación y la entrega reutilizan los acuerdos de apertura. Los gastos por ticket y las remisiones de compra reutilizan los tickets de finca. La remisión de entrega reúne los tickets de compra y la recepción precarga el folio de la remisión emitida. La factura usa el peso neto confirmado en el ticket de fábrica.

**Precarga de gastos y tickets.** Para una captura nueva, reutilizar el contexto autorizado del mismo viaje y, si se selecciona un **Folio de compra**, consultar únicamente los gastos asociados a ese folio. Los gastos generales se consultan por separado. Precargar el último beneficiario registrado en la asociación seleccionada y el origen si el rol puede usarlo. Si falta beneficiario, usar el valor predeterminado del expediente. Mantener los conceptos guardados visibles y habilitar la captura de los conceptos faltantes. Al cambiar de folio, las partidas sin guardar de la selección anterior se limpian para evitar registrarlas en otro ticket.

Al reabrir un ticket o borrador, recuperar los campos guardados del mismo registro, incluidos folio, finca, variedad o descripción de **Otra**, peso impreso y datos de pesaje. En una compra nueva, sugerir finca y variedad si se pueden identificar con el contexto del viaje. Capturar el peso de su propio comprobante y usar el folio de apertura solo para la primera captura. En **Continuar borrador** de Corte o Estiba, mostrar fecha, beneficiario y tarifa guardados y permitir actualizarlos en **Editar borrador** antes de vincular el folio y enviar a revisión.

**Precarga de fechas.** Al abrir cualquier formulario, cada campo de fecha muestra la fecha guardada para ese campo en el mismo registro o borrador, si existe. Si el campo aún carece de fecha, precargar la fecha actual del calendario de Ciudad de México. Aplicar la regla a cada campo por separado, incluso cuando un formulario tenga varias fechas. La precarga se muestra al abrir el formulario y se guarda al confirmar la captura. La edición sigue los permisos del rol.

Administración o Comercializador corresponde al rol administrativo existente. El encargado conserva sus permisos vigentes en viajes asignados. NestJS y PostgreSQL aplican los permisos por negocio, rol y asignación. La API devuelve los campos autorizados para consulta. Cada apartado habilita la edición según las operaciones que el rol tiene permitidas, precarga la versión vigente y conserva el historial aplicable.

Al guardar una corrección se actualizan las vistas y los cálculos que dependen del dato vigente. Los documentos emitidos y las versiones históricas conservan sus valores. Al cambiar de viaje se carga su expediente. Al actualizar los datos se conservan los borradores abiertos y se solicita confirmación cuando volver o cambiar de viaje implica descartarlos.

### Cierre o reasignación del viaje

En **Cerrar operación**, Administración o el Dueño eligen **Cerrar** o **Reasignar como nueva solicitud**. **Cerrar** aplica las validaciones normales y deja el viaje **Cerrado**.

1. **Reasignar como nueva solicitud** requiere un motivo y un encargado activo del mismo negocio. Se precarga al responsable actual si sigue activo. El administrador puede elegir a otro encargado. Cuando hay varios encargados y ninguno está identificado como responsable, el administrador debe elegir uno.
2. El sistema marca el viaje original como **Reasignado**, bloquea nuevas capturas en su expediente y crea una solicitud vinculada en estado **Pendiente de corrección**, todo en la misma transacción. Esta opción está disponible en viajes abiertos, aun cuando todavía no cumplan los requisitos del cierre normal, siempre que no tengan remisiones emitidas, CFDI vinculados ni pagos o cobros aplicados. Si existe alguno de esos documentos o movimientos, indicar cuál bloquea la reasignación y conservar el expediente para usar el flujo de corrección correspondiente. Un reintento devuelve la solicitud ya creada.
3. El encargado recibe los datos de apertura anteriores como borrador editable y puede modificarlos antes de reenviar la solicitud. El folio anterior se muestra como referencia y el nuevo viaje requiere un folio propio. Al aprobar se verifica la disponibilidad del vehículo. El viaje original deja de ocupar las placas al quedar **Reasignado**.
4. Los gastos, abonos, tickets y remisiones del viaje original se muestran como referencia de solo lectura según los permisos del usuario. Los comprobantes e importes se conservan en el viaje original. El nuevo viaje registra sus propios movimientos y los importes de referencia quedan fuera de sus cálculos.

### Aprobación y costos por ticket

En **Gastos y chofer → Capturar gasto**, elegir **Gasto general del viaje** o un **Folio de compra** del mismo viaje. El selector muestra folio, finca y kilos. Si el viaje tiene un solo ticket activo y ya cuenta con gastos, seleccionar su folio por defecto. Al elegir un folio, precargar sus conceptos, beneficiarios, fechas, cantidades, tarifas, importes y estados guardados para consulta. Habilitar la captura de los conceptos faltantes y usar el flujo de revisión o corrección para los registros existentes, según el rol. La asociación se aplica a todos los conceptos de la captura y se muestra en la tabla de gastos. La API verifica el permiso y que el ticket siga activo en ese viaje. Si falla un concepto, se revierte toda la captura.

El formulario precarga las tarifas sugeridas de Corte y Estiba al seleccionar un ticket. Los conceptos por tonelada se calculan con los kilos del ticket. Corte y Estiba pueden capturarse con el peso provisional y permanecen pendientes hasta que se confirme el peso. Al aprobarlos, el servidor recalcula el importe con el neto confirmado y la tarifa guardada. Si el peso cambia después de aprobar, el importe vigente se conserva hasta resolver la corrección con el nuevo peso confirmado. Canastos y Escalera usan cantidad por tarifa unitaria y pueden quedar vinculados al mismo folio. Los gastos generales usan sus importes capturados y permiten conceptos por unidad.

Al guardar un ticket nuevo de báscula de origen, ponitero registra **Corte** y **Estiba** en **Gastos y chofer** cuando existe una tarifa guardada para el concepto. El cálculo usa el neto del comprobante dividido entre 1,000 y multiplicado por la tarifa por tonelada, con redondeo a centavos. Si coinciden varias tarifas, se aplica la del viaje, luego la de la finca y luego la del productor. Si falta la tarifa de un concepto, queda por capturar. Los gastos automáticos quedan pendientes, con el beneficiario por asignar. Una persona autorizada debe indicar el beneficiario y confirmar el peso antes de aprobar. Si se continúa un borrador del mismo folio y concepto, este completa el gasto automático pendiente que sigue sin beneficiario. Guardar de nuevo el mismo ticket conserva sus gastos y evita duplicados.

Un ticket de finca puede respaldar corte, estiba, flete local, vaciado y pasaje. Cada Folio de compra admite un solo registro por concepto. Una captura repetida se rechaza y se debe revisar el registro existente, incluso si fue devuelto. Los gastos generales del viaje se registran aparte. Cada gasto conserva su beneficiario, tarifa e importe y se vincula al ticket cuando corresponda. El gasto de estiba corresponde a un único estibador por ticket. Conservar el ticket adjunto como evidencia.

Dentro de **Capturar gasto**, el Estibador con permiso de captura puede elegir **Guardar borrador de Corte o Estiba** con la tarifa por tonelada y el beneficiario mientras espera el ticket de origen. **Continuar borrador** recupera esos datos dentro de la misma sección. Al vincular el ticket al borrador, mostrar sus kilos netos y calcular el importe como kilos netos ÷ 1,000 × tarifa por tonelada, redondeado a centavos. Con el ticket vinculado y los datos completos se puede enviar el gasto a revisión. El borrador queda fuera del costo del viaje. Solo los gastos aprobados se incorporan al costo.

Mostrar el peso y la tarifa sugerida al capturar. Las tarifas pueden configurarse por viaje, finca o productor. Se propone usar ese orden cuando coincidan varias. En la captura por ticket, el importe resulta de la tarifa capturada. Las correcciones de un gasto registrado conservan su flujo de revisión y el motivo. El Encargado asignado al viaje, Administración o el Dueño del mismo negocio pueden aprobar los gastos capturados por el Estibador o devolverlos con motivo. Si el viaje queda sin Encargado asignado, la revisión corresponde a Administración o al Dueño. Registrar quién resolvió la captura, cuándo y el motivo de la devolución. Solo Administración o el Dueño del mismo negocio pueden proponer o aprobar una corrección de un gasto ya aprobado. La propuesta requiere un motivo y queda pendiente de revisión. El importe aprobado vigente sigue en el costo hasta que se apruebe el nuevo. Aplicar la regla de revisión por otra persona autorizada a la corrección y conservar la excepción motivada para cuando quien propuso sea el único revisor autorizado. El historial conserva el importe anterior y el nuevo, la fecha, el motivo y quién propuso y resolvió la corrección.

En **Capturar gastos**, Administración abre **Gastos capturados por participantes** para revisar los registros originales del viaje. Los pendientes aparecen primero. El detalle precarga fecha, beneficiario, concepto, origen, importe y, cuando corresponda, ticket, cantidad, tarifa y motivo. **Aprobar** o **Devolver** resuelve el mismo registro pendiente con historial. Devolver exige motivo. Si otra persona ya lo resolvió, la pantalla muestra el conflicto y pide recargar.

### Reporte de gastos al guardar un ticket de compra

Al guardar correctamente un ticket nuevo, ponitero genera el **Reporte de gastos a pagar** y deja un aviso en **Inicio** al Encargado y a los Estibadores asignados al mismo viaje y negocio. Si falta alguno de esos roles, el aviso se entrega a los destinatarios asignados que sí existan. Un reintento del mismo guardado conserva el reporte y evita duplicar el aviso por destinatario.

El aviso identifica el viaje, el productor, el peso y el **Folio de compra** del comprobante capturado. Si el ticket de origen indica `324356`, capturar `324356` o `C-324356` guarda y muestra `C-324356`.

El aviso muestra Corte y Canastos, tanto del ticket como generales del viaje. Corte asociado al ticket usa sus kilos netos divididos entre mil por la tarifa por tonelada. Canastos usa cantidad por tarifa unitaria. Al consultar el aviso se reflejan los registros y estados actuales de **Gastos y chofer**, incluidas las capturas y revisiones posteriores. El total **A pagar** suma los importes aprobados de esos dos conceptos. Los demás conceptos se consultan en **Gastos y chofer**. Si falta un concepto, el aviso indica **Pendiente de captura**.

En **Resumen** y **Gastos y chofer**, los Estibadores y Encargados asignados pueden consultar los importes de gastos registrados de cada viaje. El total aprobado para pago distingue gastos generales y gastos vinculados a un **Folio de compra**. Los importes pendientes y devueltos se muestran por separado. El total indica el importe autorizado por revisión. Los pagos realizados, el costo de compra y el flete del chofer se consultan en sus flujos correspondientes, según permisos.

En un viaje asignado, el Estibador puede abrir cada **Folio de compra** desde **Resumen** o **Compras** y consultar los gastos vinculados de Corte, Estiba, Canastos y cualquier otro concepto registrado. El desglose muestra el beneficiario, la base de cálculo, el importe, el estado y el total aprobado del ticket. Los gastos generales del viaje se consultan aparte.

### Separación entre captura y aprobación de gastos

Cuando haya otra persona activa con permiso para revisar el gasto de ese viaje, quien lo capturó no puede aprobarlo. Si quien capturó es la única persona activa autorizada para revisarlo, puede aprobarlo con un motivo obligatorio. El historial distingue la captura y la aprobación y conserva el motivo de la excepción. La regla también aplica a los gastos posteriores al cierre y se valida para cada gasto de un lote.

### Revisión de varios gastos de un viaje

En **Gastos por revisar**, mostrar una tabla agrupada por viaje con fecha, concepto, beneficiario, ticket cuando aplique, cálculo, importe y estado. El Encargado asignado, Administración o el Dueño pueden seleccionar varios gastos pendientes de un mismo viaje y aprobarlos o devolverlos juntos. Al devolver un lote, pedir un motivo común obligatorio y mostrarlo en cada gasto devuelto. Mostrar el número de gastos seleccionados y el importe total antes de confirmar. Solo se pueden seleccionar gastos pendientes del viaje abierto en la tabla. El Estibador consulta sus borradores y el motivo de los gastos devueltos en **Mis gastos**.

En la misma tabla, mostrar a Administración o al Dueño las propuestas pendientes bajo su viaje con la etiqueta **Corrección de gasto aprobado**. Cada fila muestra el importe vigente, el propuesto, la diferencia y el motivo. Desde la fila se abre la revisión de la propuesta con los permisos y validaciones de corrección.

NestJS valida el acceso al negocio, al viaje y a cada gasto. PostgreSQL aplica la aprobación o devolución del lote en una transacción y registra el actor, la fecha y, en una devolución, el motivo común para cada gasto. Si algún gasto cambió de estado o dejó de estar disponible, la API rechaza el lote completo y pide recargar la tabla.

### Cancelación operativa y de una compra

El Estibador asignado puede **Cancelar viaje** directamente, con motivo y confirmación, si el viaje está abierto, todavía carece de remisiones emitidas y cumple los demás controles de cancelación directa. Si existe una remisión o un bloqueo que impide su cancelación directa, puede usar **Solicitar cancelación** con motivo. Solo puede existir una solicitud **Pendiente** por viaje. Si se rechaza, el viaje sigue abierto, el Estibador puede consultar el motivo y puede enviar otra solicitud con un nuevo motivo. El historial conserva cada decisión.

El Encargado asignado, Administración, el Dueño y el Superadministrador pueden resolver la solicitud desde **Solicitudes** o desde el expediente, o cancelar directamente con motivo y confirmación. El Encargado asignado puede hacerlo aun con una remisión emitida. Al aprobar o cancelar directamente, el viaje sale de los listados operativos, selectores, avisos y reporte de operación. Queda **Cancelado** en **Viajes → Historial de viajes** con fecha, motivo y responsable según permisos. Un enlace autorizado al viaje cancelado abre el expediente histórico. **Cobranza** conserva los saldos vigentes, identifica el estado y ofrece acceso al historial. Si hay remisiones, gastos revisados, pagos, cobros u otros movimientos vinculados que requieren resolución, se conservan y quedan **Pendientes de revisión**. Se permite consultarlos y se bloquean nuevos pagos y cobros hasta cerrar la revisión.

El Encargado asignado, Administración o el Dueño pueden completar la revisión y confirmar qué saldos siguen vigentes. Si el Encargado detecta una diferencia, puede documentarla y solicitar un ajuste. Administración o el Dueño aplican los ajustes con motivo y respaldo antes de cerrar la revisión. Cerrar la revisión habilita únicamente los pagos y cobros que sigan procediendo, según los permisos vigentes.

NestJS valida negocio, rol, asignación y estado del viaje en cada acción. La aprobación y la cancelación se guardan en una sola transacción. En resoluciones simultáneas se conserva la primera y se pide recargar. Si se cancela directamente con una solicitud pendiente, se cierra en esa misma transacción. Registrar solicitante, revisor, fechas, motivos y resultado de la revisión.

La cancelación de una compra conserva sus permisos vigentes y exige un motivo. Una compra cancelada se excluye de los pesos, el costo y la emisión. La API conserva su registro y motivo. Si el viaje ya tiene una remisión emitida, gastos revisados o movimientos de pago o cobro, aplicar el flujo de corrección administrativa. Antes de cancelar una compra con gastos vinculados, resolver esos gastos. Al confirmar la cancelación del ticket, se libera su **Folio de compra** para una captura nueva. El historial distingue el ticket cancelado del activo y conserva su viaje, registro y motivo. Cancelar el viaje por sí solo mantiene ocupados los folios de sus tickets activos.

### Acuerdos y cancelación del viaje

Al cerrar el trato, conservar el precio de compra y la reserva pactada con cada productor. La remisión emitida conserva el precio de venta estimado. Si el cliente confirma un precio distinto para facturar la entrega, registrar el ajuste con su respaldo en el mismo expediente. Si se cancela el viaje para renegociar la operación, crear otro con sus propios acuerdos. El historial conserva el original y su vínculo con el nuevo.

En el flujo de cancelación por renegociación, Administración o el Dueño pueden trasladar un gasto o adelanto total o parcialmente a un viaje del mismo negocio. Seleccionan el movimiento, el viaje destino abierto y el importe aprovechable. Un adelanto al chofer se traslada a un viaje del mismo chofer. El resto queda en el viaje original. El historial vincula ambos expedientes y cada importe se contabiliza una sola vez. Los datos del viaje cancelado pueden pasar al nuevo como referencia para el nuevo acuerdo. La reasignación desde **Cerrar operación** conserva sus movimientos como referencia de solo lectura.

## 4. Reglas de cálculo y control

- **Peso previsto de recepción** = kilos previstos de compra × (1 − merma estimada). Guardar los pesos en kg y convertir a toneladas métricas para aplicar tarifas por tonelada.

En el expediente, mostrar por separado los **kilos previstos** de la apertura, los **kilos capturados** de todos los tickets activos, los **kilos confirmados** de los tickets de origen revisados y los **kilos por confirmar** de los tickets activos pendientes de revisión. Distinguir los kilos por confirmar de los **kilos por capturar** para cubrir la apertura. Mostrar también los **kilos estimados de salida** de la remisión emitida, los **kilos recibidos en planta** del ticket confirmado y los **kilos facturados** asignados al viaje en el CFDI conciliado. Identificar la fuente de cada valor y mostrar **Pendiente** cuando falte.

- **Diferencia entre remisión y recepción** = kg estimados de salida − kg netos recibidos confirmados. Si falta alguno, mostrar **Pendiente**.

- **Merma real** = kg comprados − kg recibidos. **Merma real porcentual** = merma real ÷ kg comprados × 100. Si faltan kilos comprados o recibidos, mostrar la merma como pendiente. Si el peso recibido supera al comprado, conservar ambos y marcar la diferencia para revisión. La merma la absorbe el comercializador. El peso y precio pactados de compra determinan el pago al productor.

- **Ingreso estimado de producto** = toneladas previstas de recepción × precio de venta pactado. **Flete estimado del chofer** = esas toneladas × tarifa del chofer.

- **Utilidad estimada después de la reserva** = venta estimada de piña + flete pactado por cobrar al cliente − costo de compra − flete estimado del chofer − otros gastos previstos − reserva estimada. **Margen estimado después de la reserva** = utilidad después de la reserva ÷ ingresos estimados × 100. Si los ingresos son cero, mostrar el margen como pendiente. El porcentaje expresa el resultado de la oferta y se puede comparar entre escenarios sin una meta fija de margen.

- **Costo por ticket** = importe de compra aprobado + gastos aprobados vinculados al folio.
- **Costo operativo** = suma de costos por ticket + gastos generales aprobados + flete total del chofer. Contar los gastos generales y el flete una vez por viaje. Si falta algún precio aprobado o el peso confirmado de planta, mostrar el costo conocido y señalar qué falta. Los anticipos y pagos liquidan obligaciones. La merma reduce los kilos facturables y el ingreso; los kilos perdidos ya están reflejados en el costo total de compra.

- **Resultado de producto** = importe confirmado del producto − costo operativo. **Resultado incluyendo flete del cliente** = importe confirmado del producto + flete acordado por cobrar − costo operativo. Mostrar los márgenes sobre sus respectivas bases de ingreso. La vista de producto por separado permite ver cuánto cambia el resultado mientras el flete sigue pendiente. Diferenciar importes confirmados, solicitados, facturados y cobrados.

- **Saldo** = importe exigible − pagos aplicados. Calcularlo por concepto y viaje. Si aún no existe ingreso positivo, mostrar el importe de ganancia o pérdida y dejar el porcentaje sin calcular. En la vista de margen, separar impuestos trasladados y considerar el tratamiento contable del IVA acreditable o no acreditable.

### Reserva estimada del 1.25% y retención registrada

El comercializador es **persona física en RESICO**. Las facturas revisadas de venta de piña a Sabormex muestran **ISR retenido del 1.25% sobre la venta de piña** e IVA a tasa 0%. Guardar la base, la tasa y el importe real del comprobante. El flete pactado con Sabormex se incluye en los ingresos para calcular el margen con flete y queda fuera del cálculo de esta reserva y de la factura de piña.

Calcular la **reserva estimada** como el 1.25% de la venta estimada de piña y mostrarla en cada escenario. Distribuir la reserva de la primera estimación en proporción al peso comprado a cada productor, con o sin CFDI. Por ejemplo, de una reserva inicial de $1,250 corresponden $750 y $500 a productores con compras de 12 t y 8 t. La reserva es un ajuste comercial a la oferta y el ISR real de Sabormex se registra por separado. El CFDI de compra documenta la operación.

**Ejemplo de diciembre.** Con 20 t previstas, 1% de merma y un precio de venta de $6,850/t, se estima recibir 19.8 t y vender $135,630. El flete al chofer es de $850 por tonelada recibida ($16,830). Para este ejemplo el cliente solo paga la piña. La reserva estimada es de $1,695.38.

| Opción de compra | Costo de piña | Otros gastos | Utilidad después de la reserva | Margen |
|---|---:|---:|---:|---:|
| 20 t al productor 1 a $5,000/t | $100,000 | $2,000 | $15,104.62 | 11.14% |
| 20 t al productor 2 a $4,500/t | $90,000 | $12,000 | $15,104.62 | 11.14% |

El productor 1 cuesta $10,000 más en piña y ahorra $10,000 en otros gastos. Ambas opciones dejan el mismo margen.

### Caso de aceptación de Sabormex con la remisión 00057

| Etapa | Resultado esperado |
|---|---:|
| Remisión estimada del 16 de junio de 2026 | 8,745 kg Cayena Lisa + 10,180 kg MD2 = 18,925 kg a $7.20/kg, por $136,260.00 |
| Ticket de entrega 28983 del 19 de junio de 2026 | 31,860 kg brutos − 13,430 kg de tara = 18,430 kg netos |
| Diferencia entre salida y recepción | 495 kg (2.62%) |
| CFDI del 23 de junio de 2026 | 18,430 kg a $6.85/kg = $126,245.50 antes de retención |
| ISR retenido registrado en el CFDI | $1,578.07 |
| Saldo inicial por conciliar | $124,667.43 |

La placa 96AH9V apoya el cotejo entre remisión y ticket. La coincidencia entre los kilos de báscula y los facturados permite verificar la cantidad. El cambio de precio requiere respaldo del cliente. Un depósito aplicado por $124,667.43 liquida la factura. Conservar el PDF emitido, el ticket y el XML como documentos distintos del expediente.

### Aplicación de depósitos agrupados

Solo Administración o el Dueño del mismo negocio pueden registrar un depósito del cliente y aplicarlo a los cobros correspondientes. Para registrar un depósito, solicitar cliente, fecha del depósito, importe y referencia bancaria. El comprobante se puede adjuntar de forma opcional. Si ya existe un depósito activo con la misma referencia para el mismo cliente y negocio, mostrar el registro existente y evitar una segunda captura, incluso si dos personas guardan al mismo tiempo. Al registrar el depósito, mostrar el importe disponible como **Pendiente de aplicar**. Los saldos de los viajes se reducen al guardar la aplicación. Si se aplica solo una parte, el resto se conserva disponible para conciliar.

Si se aplicó un depósito al viaje equivocado, Administración o el Dueño pueden elegir **Revertir aplicación** y registrar un motivo obligatorio. En una sola transacción, la reversión restablece el saldo del viaje y devuelve el importe al disponible del depósito. Conservar el registro original y su reversión vinculada, con actor, fecha y motivo. La API impide revertir dos veces la misma aplicación. Si la aplicación original respalda un saldo a favor que ya se utilizó, bloquear la reversión del pago original y mostrar los documentos y los importes donde se usó ese crédito. Administración o el Dueño deben revertir primero las aplicaciones dependientes. Al revertir el pago original, recalcular el crédito y los saldos afectados en una sola transacción, con el historial de cada movimiento. El importe disponible puede aplicarse después al cobro correcto.

Si el depósito se registró con datos incorrectos, Administración o el Dueño pueden **Anular depósito** con un motivo obligatorio cuando todas sus aplicaciones estén revertidas o cuando todavía no tenga aplicaciones. La anulación marca el registro como **Anulado**, retira su importe disponible e impide nuevas aplicaciones. Registrar el depósito correcto como un movimiento nuevo y vincularlo al registro anulado. Conservar ambos registros y sus movimientos, con actor, fecha y motivo. La anulación corrige únicamente la captura en ponitero.


Si una factura agrupa dos viajes por $60,000 y $40,000 y llega el pago completo conciliado, se aplica $60,000 al primero y $40,000 al segundo. Si el depósito es de $70,000 y el cliente no identifica qué viajes pagó, se registra el depósito y se deja pendiente de asignar hasta contar con su desglose o una regla de reparto aprobada. Si confirma que pagó el primer viaje completo y $10,000 del segundo, este último queda con $30,000 pendientes. Las retenciones respaldadas en el CFDI se concilian aparte para que su importe no aparezca como atraso del cliente. Producto y flete conservan saldos independientes. Sabormex normalmente paga contra factura entregada. El adelanto excepcional en efectivo se administra como un crédito separado.

### Reversión y anulación en Cobranza

Administración y el Dueño actúan en su negocio. Superadministración puede actuar en soporte con su historial de acceso exclusivo. Cobranza muestra el movimiento original y su estado, y permite consultar el efecto en saldos antes de confirmar. Cada reversión requiere motivo y fecha igual o posterior a la original. Las devoluciones en efectivo, la anulación de documentos y la reversión de ajustes de importe requieren una referencia de respaldo.

| Movimiento | Efecto al revertir o anular |
| --- | --- |
| Aplicación de depósito o adelanto | Regresa el importe al fondo y restablece el cobro del viaje o de la remisión agrupada de flete. |
| Devolución de adelanto | Restablece el disponible del adelanto con respaldo de la corrección. |
| Depósito o adelanto | Retira el fondo del disponible después de revertir sus aplicaciones y devoluciones vigentes. La captura corregida se puede vincular al fondo anulado. |
| Aplicación o devolución de saldo a favor del cliente | Restablece el saldo a favor de origen. Si hubo aplicación, restablece también el saldo por cobrar de destino. |
| Aplicación o devolución de excedente del productor | Restablece el importe por recuperar. Si hubo aplicación, restablece también el saldo por pagar de destino. |
| Nota de crédito o sustitución | Revierte primero el ajuste de importes vigente más reciente y restaura los importes y retenciones anteriores. |
| Aclaración | Cambia su estado en el historial sin afectar saldos. |
| Factura de piña o remisión de flete | Anula el registro interno después de resolver pagos, créditos y ajustes activos. Conserva el historial y libera los viajes para un nuevo documento del mismo concepto. |

La confirmación vuelve a verificar los permisos y dependencias, aplica el cambio una sola vez y recalcula todos los saldos en una transacción. Si hay créditos sin respaldo o un viaje tiene pagos suspendidos por revisión de cancelación, el sistema bloquea la operación. El historial conserva el movimiento original, la fecha, el responsable, el motivo y la referencia de respaldo cuando corresponde. La anulación de una factura se registra en ponitero. La cancelación fiscal externa se lleva por el proceso correspondiente.

### Adelanto excepcional de Sabormex

Registrar el efectivo recibido como crédito a favor del cliente, con fecha, importe, temporada de origen y saldo pendiente. Aplicarlo conforme a la indicación de Sabormex, al final o en parcialidades, a una o varias facturas de piña o a una remisión de flete. El saldo puede pasar a la siguiente temporada. Una devolución excepcional, total o parcial, reduce ese saldo y se registra con fecha, importe y referencia.

Si el flete agrupa varios viajes, registrar el descuento una sola vez en el encabezado de la remisión agrupada. Los viajes conservan sus importes de flete para el margen. Por ejemplo, una remisión de $40,000 con $10,000 de adelanto aplicado deja $30,000 por cobrar. El descuento reduce el saldo del adelanto y el cobro pendiente, sin modificar la rentabilidad.

### Flete por cobrar de dos viajes — pendiente de confirmación con el contador

**Estado.** Caso sintético para revisión. La definición fiscal y su implementación quedan pendientes de confirmación. La remisión operativa, el saldo agrupado y el detalle de flete por viaje sirven como punto de partida.

**Caso para la reunión.** El Comercializador cobra a Sabormex dos viajes del mismo negocio. Tomar $20,000.00 por viaje como importe operativo de prueba. Confirmar la base de cobro y el tratamiento fiscal antes de usar estas cifras como subtotal o total de un CFDI.

| Paso | Importe en MXN | Resultado operativo esperado |
| --- | ---: | --- |
| Flete del viaje 1 | $20,000.00 | El expediente conserva el importe de flete del viaje para su margen. |
| Flete del viaje 2 | $20,000.00 | El expediente conserva su propio importe de flete para su margen. |
| Remisión operativa agrupada | $40,000.00 | Ambos viajes quedan vinculados al mismo cobro. |
| Aplicar un adelanto de Sabormex | $10,000.00 | Aplicar una sola vez al encabezado de la remisión. Quedan $30,000.00 por cobrar. |
| Conciliar un depósito identificado para flete | $30,000.00 | Aplicar al saldo agrupado. Quedan $0.00 por cobrar y $0.00 disponibles de este depósito. El importe original de cada viaje se conserva. |

Para contrastar el caso, reunir la solicitud o remisión de cobro de flete, la factura de piña, el comprobante del transportista y la evidencia del adelanto y del depósito. Incorporar el XML del flete o el complemento de pago si existen.

**Preguntas para el contador**

1. **Naturaleza del cobro y emisor.** ¿El Comercializador presta o contrata el transporte y lo cobra al cliente, incluye el flete como concepto en la venta de piña o recupera un gasto pagado por cuenta del cliente? ¿Quién emite el comprobante y a nombre de quién?
2. **Documento y agrupación.** ¿Se usa un CFDI de flete separado, un concepto en el CFDI de piña u otro documento? ¿Cuándo se emite y qué función conserva la remisión operativa? ¿Pueden incluirse ambos viajes en el mismo comprobante? ¿Qué respaldo debe conservarse por traslado, si corresponde Carta Porte y quién la emite?
3. **Importes y datos obligatorios.** ¿Se cobra por viaje, tonelada u otra unidad? Si se cobra por peso, ¿qué ticket lo respalda y qué redondeo se usa? ¿Qué impuestos y retenciones aplican? Confirmar qué datos se capturan o precargan por viaje y documento, incluidos folios, orden del cliente, transportista, tarifa, emisor y receptor, UUID, XML, conceptos e importes.
4. **Adelanto y depósito.** ¿Qué comprobante respalda cada ingreso y cómo se vincula al cobro? ¿Cuándo corresponde PUE o PPD y cuándo se requiere complemento de recepción de pagos? Si una transferencia cubre piña y flete, ¿qué evidencia autoriza el reparto? La propuesta es conservarla pendiente de aplicar mientras falte ese desglose.
5. **Conciliación y correcciones.** ¿Qué diferencias se aceptan por redondeo, cuáles requieren revisión y quién las autoriza? ¿Cómo se documenta una devolución, nota de crédito, sustitución o cancelación? ¿Qué respaldo fiscal puede quedar pendiente aun cuando el saldo operativo llegue a $0.00?

**Orden del trabajo después de la revisión.** Registrar el documento y emisor aprobados, completar la lista de campos obligatorios y acordar el cotejo entre viajes, remisión, CFDI y banco. Con esa definición, implementar únicamente la captura y conciliación acordadas. Validar en localhost el caso completo, un depósito mixto sin desglose y una corrección con historial. En la prueba principal, comprobar el descuento único de $10,000.00, el saldo final de $0.00 y la conservación de $20,000.00 de flete por viaje.

## 5. Caso de validación con la segunda hoja del cuaderno

| Dato | Valor | Observación |
|---|---:|---|
| Compra | 21,730 kg × $6.70 = **$145,591** | Cuadra con el importe anotado. |
| Peso recibido y merma | **21,640 kg** y **90 kg (0.41%)** | Lectura del cuaderno. Falta empatar con el ticket y el correo del mismo viaje. |
| Flete del chofer | 21.640 t × $800 = **$17,312** | Tarifa inferida por el cálculo. Con $8,000 de anticipo quedan $9,312. |
| Corte | **$10,100** | Pendiente confirmar su desglose y otros gastos del viaje. |
| Costo identificado | **$173,003** | Compra, flete completo y corte. |
| Venta de producto | 21,640 kg × $7.30 = **$157,972** | Lectura provisional del cuaderno. |
| Flete por cobrar | 21.640 t × $850 = **$18,394** | Sujeto a confirmar que dicha tarifa aplicó a este viaje. |
| Resultado con flete por cobrar | **$3,363 (1.91%)** | Usando las cifras provisionales y los gastos identificados. Solo con la venta de producto: pérdida de $15,031. |

La segunda hoja del cuaderno es un ejercicio independiente de captura manual. No se dispone del correo ni de la factura de ese viaje. El caso Sabormex de la remisión 00057, el ticket 28983 y el CFDI de junio se documenta por separado.

### Caso documental de Sabormex

El correo agrupa las remisiones 42 y 43, por $168,714 y $153,582. El CFDI suma $322,296 por 41,320 kg, registra $4,028.70 de ISR retenido y arroja $318,267.30 netos por conciliar. El total del CFDI sirve para conciliar el depósito. El subtotal alimenta la rentabilidad y cada viaje conserva su importe.

## 6. Diseño técnico y base de datos propuesta

Una base relacional permite conservar los vínculos entre viajes, documentos y movimientos. La plataforma, el motor y el alojamiento quedan por decidir.

| Entidades propuestas | Relaciones y campos principales |
|---|---|
| `terceros`, `fincas`, `productos`, `vehiculos` | Roles de productor, cliente, transportista o prestador. Catálogos operativos y fiscales con acceso por rol. |
| `viajes`, `estimaciones_viaje` | Cliente, producto, fechas, tarifas pactadas, chofer, placas, tipo de vehículo, cantidad de canastos y tara opcional en kg. Historial de escenarios de peso, merma, gastos y margen. |
| `compras`, `remisiones_compra`, `remisiones_entrega` | Varias compras por viaje. Una remisión vigente por proveedor y viaje, con renglones por ticket, y una remisión de entrega vigente por viaje. Los reemplazos conservan su vínculo y sus folios históricos. |
| `tickets_fabrica`, `tickets_remision_entrega` | El ticket de fábrica `F-` se vincula al viaje. La remisión de entrega vincula todos los tickets de origen e identifica su folio `C-` principal. |
| `recepciones`, `comprobantes_recepcion` | Recepción vigente por viaje con peso confirmado. Evidencias de ticket y correo, fecha, SAP, orden de compra y monto. Conservar correcciones y una referencia al renglón de origen. |
| `gastos`, `fletes_chofer` | Costos individuales por viaje, beneficiario y evidencias. El flete conserva su tarifa, peso base e importe. |
| `cuentas_por_pagar`, `cuentas_por_cobrar` | Obligaciones ligadas a compras, gastos y flete del chofer. Derechos de cobro del cliente diferenciados por producto y flete. |
| `facturas`, `factura_viajes`, `solicitudes_flete`, `solicitud_flete_viajes` | Encabezados y líneas de asignación por viaje. Una factura o una solicitud puede agrupar varios viajes y conserva el importe asignado a cada uno. |
| `movimientos_pago`, `aplicaciones_pago` | Depósitos, anticipos y pagos con fecha, medio y referencia. Las aplicaciones relacionan cada movimiento con una o más cuentas abiertas. |
| `adjuntos`, `eventos_auditoria` | Archivos originales, responsable, fechas, historial de cambios y motivo de ajustes. |
| `adelantos_cliente`, `aplicaciones_adelanto`, `devoluciones_adelanto`, `traslados_gasto` | Crédito por cliente y temporada de origen. Aplicaciones a facturas de piña o al encabezado de una remisión de flete. Devoluciones, saldo y trazabilidad por gasto trasladado entre viajes. |
| `negocios`, `usuarios`, `membresias`, `asignaciones_viaje` | Registro independiente por negocio, estado de aprobación, roles y asignaciones. |
| `solicitudes_viaje` | Negocio, encargado solicitante, datos de apertura, estado, fechas, administrador revisor, motivo de devolución o cancelación, versión para controlar revisiones simultáneas, vínculo único con el viaje aprobado y vínculo único con el viaje original cuando proviene de una reasignación. |
| Solicitudes de cancelación de viaje | Negocio y viaje, solicitante, fecha y motivo de la solicitud, estado, revisor, fecha y motivo de la resolución. Una sola solicitud pendiente por viaje. |
| `tickets_finca`, `tarifas_gasto`, `revisiones_gasto` | Evidencia de pesaje en finca, tarifas por concepto y ámbito, aprobación y cambios auditados. Una combinación de ticket y concepto admite un gasto. |

**Integridad.** Usar decimales de precisión fija para pesos, tarifas e importes. Definir políticas de redondeo y almacenar moneda. Validar folios dentro de su ámbito y evitar duplicados de recepciones por referencias de origen. Guardar la asignación y actualizar el saldo en una misma transacción. Limitar los importes aplicados al monto disponible y registrar excedentes aparte. Conservar el historial al corregir pesos, tarifas, documentos y pagos.

**Servicios propuestos.** Separar captura y consulta de las reglas de cálculo, generación de remisiones y conciliación. Los documentos y cálculos deben salir del mismo dato autorizado. Adjuntar archivos con permisos y trazabilidad. Separar los permisos de captura, aprobación de ajustes, tesorería y revisión fiscal. Probar restauración de respaldos antes de depender del sistema para el cierre.

## 7. Módulo fiscal para México

Incorporarlo sobre las compras, los gastos, la facturación y los pagos. Una remisión documenta la operación comercial. El CFDI y la evidencia de pago respaldan su revisión fiscal. Para persona física en RESICO, el ISR se calcula sobre ingresos efectivamente cobrados sin IVA y sin deducciones. Los gastos siguen formando parte del margen comercial. El alcance fiscal específico del flete por cobrar queda fuera de este sistema.

| Componente | Qué incorporar |
|---|---|
| **CFDI de ingresos** | Importar XML timbrado de la venta emitida por el SAT o un PAC, identificar UUID, emisor, receptor, fecha, conceptos, subtotal, impuestos, total, método y forma de pago. Relacionar el CFDI con uno o varios viajes. Confirmar con el contador el documento fiscal aplicable al flete que cobra el comercializador y cuándo debe emitirse. |
| **CFDI de egresos, ajustes y cancelaciones** | Vincular notas de crédito, sustituciones, CFDI relacionados y estado de cancelación. Recalcular saldos por ajuste registrado, preservando los documentos originales y sus relaciones. |
| **CFDI recibidos y gastos deducibles** | Adjuntar XML y comprobante de pago a compra, flete o gasto. Revisar RFC, vigencia, concepto, requisitos del medio de pago y relación con la actividad. Clasificar como pendiente, elegible, parcial o no deducible con justificación. Un gasto sin CFDI sigue formando parte del costo operativo registrado. Revisar con el contador el esquema aplicable a compras a productores y los requisitos específicos de combustible. |
| **Pagos y complementos** | Conciliar depósitos con los CFDI y las asignaciones por viaje. Cuando corresponda por método de pago y reglas aplicables, vincular CFDI de recepción de pagos y saldos por documento. Registrar pagos parciales, agrupados y fechas efectivas. |
| **IVA** | Guardar por concepto objeto de impuesto, base, tasa, traslado, retención y monto acreditable. Distinguir tasa 0%, exento y fuera del objeto según corresponda. Configurar y validar por separado el tratamiento de la piña y del flete, así como el periodo de cobro o pago que corresponda. |
| **ISR** | Clasificar ingresos, deducciones, retenciones y diferencias fiscales por periodo, según régimen, tipo de contribuyente y reglas vigentes. Generar un concentrado conciliable para revisión contable. |
| **Traslado y Carta Porte** | Vincular remisión, vehículo, operador, ruta y prestador. Validar si procede el complemento Carta Porte y quién lo emite según el servicio y el trayecto. |
| **Validación y custodia** | Conservar XML original y PDF si existe. Controlar UUID duplicados, verificar estatus ante el SAT y restringir el acceso. Si se autoriza timbrado integrado después, proteger certificados y credenciales fuera de la base operativa y auditar cada emisión. |

**Primera entrega fiscal propuesta.** Carga de XML, vinculación por viaje o gasto, revisión contable y exportación de conciliaciones. El timbrado integrado, la consulta automatizada de estatus y los reportes fiscales avanzados pueden incorporarse después de validar el régimen y el flujo real de facturación. Revisar los requisitos y catálogos vigentes antes de configurar reglas fiscales.

Referencias oficiales para esa etapa: [SAT](https://www.sat.gob.mx/), [Código Fiscal de la Federación](https://www.diputados.gob.mx/LeyesBiblio/pdf/CFF.pdf), [Ley del IVA](https://www.diputados.gob.mx/LeyesBiblio/pdf/LIVA.pdf), [Ley del ISR](https://www.diputados.gob.mx/LeyesBiblio/pdf/LISR.pdf).

## 8. Módulos y criterios de aceptación

| Módulo | Prueba de aceptación |
|---|---|
| Negocios, roles y viajes asignados | Un negocio pendiente requiere aprobación. El superadministrador puede agregar o dar de baja administradores y gestionar sus permisos por negocio. Un administrador con el permiso correspondiente puede agregar o dar de baja encargados de su negocio. La baja revoca el acceso y conserva el historial. Los encargados consultan sus propias solicitudes y los viajes asignados. Un encargado sin viajes asignados puede enviar una solicitud. El Encargado de viaje puede aprobarla si la solicitud está asignada a él. Administración y el Dueño pueden aprobar cualquier solicitud de su negocio. El viaje se asigna al solicitante. El Superadministrador puede eliminar cualquier negocio y el Dueño únicamente el suyo, previa advertencia y confirmación. Dos negocios conservan sus datos separados. |
| Catálogos, viajes y estimación | Dos viajes con el mismo cliente conservan tarifas propias. Al variar la merma prevista se recalculan los kilos recibidos, la reserva, la utilidad y el margen estimados. |
| Compras y remisiones | Dos tickets del mismo proveedor generan dos remisiones de compra con saldos separados. Las compras de varios productores se consolidan en una sola remisión estimada para el cliente antes de la entrega en planta. |
| Gastos y flete del chofer | Un flete de $20,000 con $8,000 adelantados muestra $12,000 por pagar y aporta $20,000 al costo. El combustible de un mandado queda como gasto adicional. |
| Recepción y rentabilidad | El mismo peso recibido alimenta la venta y el flete. Una discrepancia de documentos queda pendiente. El margen puede consultarse antes del depósito. |
| Facturación y cobro de producto | Una factura puede cubrir dos viajes. Administración o el Dueño registran el depósito y lo ven como **Pendiente de aplicar**. Una aplicación parcial o agrupada identifica los viajes y los importes, reduce los saldos correspondientes y conserva el monto sin aplicar. |
| Flete por cobrar al cliente | A $850/t, una entrega de 20 t genera $17,000 de saldo de flete. Se pueden agrupar viajes en una solicitud y liquidarlos conservando sus saldos individuales. |
| Expediente fiscal | Se importa un XML una sola vez, se vincula con las operaciones correspondientes y se conserva el historial de ajustes y revisión. |

### Criterios de aceptación para el panel y la emisión de remisiones

- La última fila de cada página de Empleados presenta el alta con `--`. Abrirla permite vincular por correo una cuenta confirmada. Una edición de rol o permisos requiere motivo y puede cancelarse antes de guardar.
- Desde Rol vigente, el Superadministrador puede iniciar la transferencia a esa persona y confirmar los nombres o correos de origen y destino. En celular se pueden consultar las columnas secundarias de la tabla y operar el alta y la edición.

- Al entrar al negocio aparece **Inicio** con los pendientes del rol. Abrir un viaje desde **Inicio** o **Viajes** muestra su expediente. El enlace de una solicitud aprobada abre su viaje. Cambiar de sección conserva el borrador y cancelar la salida permite seguir editándolo. La navegación de regreso recupera el negocio y la vista anterior.
- Con más de 20 empleados, la tabla pagina desde la base y conserva la selección entre páginas. Los modales permiten agregar una cuenta, editar el permiso y confirmar bajas. Un usuario de otro negocio queda excluido. Una baja múltiple con una fila no autorizada conserva todas las membresías y asignaciones.
- Guardar la primera estimación muestra los resultados del viaje. Modificarla precarga la última versión, muestra los resultados recalculados al guardar y conserva las versiones anteriores. El expediente recupera las capturas previas de otras personas autorizadas según los permisos del lector.
- Una remisión emitida después del pesaje en el flujo anterior se muestra como **Remisión histórica**. El expediente conserva su folio, datos y vínculos de facturación y cobro. Una remisión nueva muestra sus valores estimados de salida y Facturación usa los datos definitivos confirmados después del pesaje.
- La remisión de entrega se emite antes de contar con el ticket de fábrica y conserva los kilos estimados por variedad y el precio estimado. Dos intentos simultáneos sobre el mismo viaje conservan una sola emisión con el folio de origen seleccionado.
- Un depósito se puede registrar con cliente, fecha, importe y referencia bancaria, con comprobante opcional. Dos altas simultáneas con la misma referencia para el mismo cliente y negocio generan un solo depósito activo.
- Un depósito registrado por $10,000 con $6,000 aplicados requiere revertir esa aplicación antes de anularlo. Tras registrar el importe correcto de $7,000 y aplicar $6,000 al viaje, quedan $1,000 disponibles. El historial conserva la captura original, la reversión, la anulación y el nuevo registro.
- Si un pago de $10,000 genera un crédito de $1,000 después de ajustar la factura a $9,000 y ese crédito ya se aplicó a otra factura, la API bloquea la reversión del pago original y muestra la aplicación dependiente. Al revertir primero esa aplicación, se puede revertir el pago y recalcular los saldos.
- Al revertir una aplicación de $1,000 al viaje equivocado, ese viaje recupera $1,000 de saldo por cobrar y el depósito vuelve a tener $1,000 disponibles. El historial conserva ambos movimientos. Un segundo intento sobre la misma aplicación deja los saldos intactos.
- Si una factura pagada por $10,000 se ajusta a $9,000, queda liquidada y genera $1,000 a favor del cliente. En **Saldos a favor** se muestra la factura de origen y el crédito disponible. Si se aplican $600 a otro cobro del mismo cliente, la lista muestra $400 disponibles. La API permite aplicarlo a una factura de piña o a una remisión de flete del mismo cliente y negocio, y rechaza aplicaciones que excedan el saldo disponible.
- Una remisión de flete de $30,000 que agrupa tres viajes queda con $29,000 por cobrar al aplicar $1,000 de saldo a favor. El crédito se descuenta una sola vez del total y los importes de flete de los tres viajes se conservan. Cada expediente muestra su propio importe de flete y el enlace a la remisión. Los $29,000 se muestran como saldo de la remisión agrupada.
- En **Cobranza**, una aclaración conserva el saldo. Una corrección de importe actualiza el saldo al vincular el documento de respaldo y conserva las aplicaciones de depósitos y el historial de la factura original.
- Si la remisión de entrega ya respalda un CFDI vinculado, la API bloquea su reemplazo directo. Administración o el Dueño registran la corrección en **Cobranza** y pueden consultar los documentos que respaldaron la factura original.
- Al reemplazar una remisión, Administración o el Dueño registran un motivo. La nueva versión queda vigente con el folio del comprobante. El PDF anterior conserva su folio y contenido y aparece como **Reemplazado**. Si se reintenta la acción, se recupera el mismo reemplazo.
- Administración y el Dueño pueden consultar y descargar las remisiones emitidas de su negocio. La API rechaza el acceso al documento completo para Estibadores, Encargados y usuarios de otro negocio, incluso mediante un enlace directo.
- Con 19,000 kg comprados, 18,925 kg estimados en la remisión y 18,430 kg recibidos, el expediente muestra 495 kg de diferencia entre salida y recepción y 570 kg (3.00%) de merma sobre la compra. Cada peso identifica su fuente y los cálculos sin datos suficientes aparecen como **Pendiente**.
- Si se corrige un ticket confirmado de 7,500 a 7,450 kg, queda **Pendiente de confirmar**. La remisión ya emitida conserva 7,500 kg en su PDF y el expediente muestra la diferencia. Al confirmar los 7,450 kg, se pueden usar en el reemplazo de la remisión de compra. La remisión estimada de entrega conserva sus kilos de salida.
- El Estibador puede capturar un ticket de origen. El Encargado asignado, Administración o el Dueño pueden confirmar sus kilos. Si falta el Encargado, Administración o el Dueño pueden hacerlo. Los kilos quedan disponibles para la remisión estimada después de la confirmación.
- Con los tickets de origen confirmados y el precio estimado de venta capturado, Administración o el Dueño pueden emitir la remisión estimada al cliente aunque haya un precio de compra pendiente. La API rechaza la emisión por el Encargado o el Estibador, incluso si están asignados al viaje. La remisión del productor correspondiente queda pendiente hasta aprobar los precios de todos sus tickets incluidos.
- Solo Administración o el Dueño del mismo negocio pueden adjuntar el ticket de báscula en planta, capturar sus datos y, en una acción separada, confirmar el peso neto. Guardar el ticket deja el peso pendiente de confirmación para facturar. La API rechaza estas acciones para el Estibador y el Encargado, aun si están asignados al viaje.
- **Entrega y cierre** habilita la confirmación del precio después de confirmar el peso neto. Muestra los kilos, el precio, su fuente y el importe calculado. **Cobranza** recibe los valores confirmados para asociarlos con el CFDI.
- Si la última estimación guardada registra $7.20/kg y después se emite una nota de remisión por $7.15/kg, **Confirmar precio de venta** precarga $7.15/kg e identifica la nota como fuente. Si el cliente confirma $6.85/kg, Administración o el Dueño pueden ajustar el precio con respaldo. La factura usa $6.85/kg y la nota emitida conserva $7.15/kg.
- Corregir un peso de planta antes de vincular el CFDI deja el peso pendiente de confirmación y suspende su uso para facturar. Al confirmar el nuevo neto se recalcula el importe para revisión. Con un CFDI vinculado, la corrección se tramita en Cobranza y conserva el peso que respaldó la factura original.
- La diferencia entre los kilos estimados de la remisión y el neto recibido se muestra en el expediente. Cuando la factura agrupa viajes, sus kilos deben coincidir con la suma de sus tickets de entrega. La API excluye a usuarios de otro negocio.

### Criterios de aceptación para compras desde Viajes y cancelación del viaje

- **Comprar a productores** abre el selector desde la lista de Viajes. Si el expediente ya está abierto, lleva a Compras de ese viaje.
- Un Estibador asignado puede cancelar directamente un viaje abierto sin remisiones si pasa los demás controles. Con una remisión emitida, solo puede solicitar la cancelación. La API rechaza el acceso ajeno al negocio y las solicitudes pendientes duplicadas.
- Rechazar una solicitud mantiene el viaje abierto y permite otra con un nuevo motivo. Aprobarla cancela el viaje y conserva sus documentos y movimientos pendientes de revisión. Un Encargado sin asignación queda fuera de la revisión.
- El Encargado asignado puede cancelar directamente un viaje con remisión. Dos resoluciones simultáneas producen una sola decisión y la cancelación directa cierra la solicitud que esté pendiente.
- Consultar un viaje cancelado con movimientos pendientes conserva sus documentos y saldos. La API bloquea nuevos pagos o cobros hasta que el Encargado asignado, Administración o el Dueño confirme los saldos. Si el Encargado solicita un ajuste, Administración o el Dueño lo aplica con respaldo antes del cierre.

### Criterios de aceptación para la planeación de compra

- La simulación precarga los acuerdos del viaje. Cambiar la merma, el precio de compra o los gastos actualiza la utilidad y el margen después de la reserva.
- Las dos ofertas del ejemplo de diciembre muestran $15,104.62 y 11.14%. Al comparar una opción mixta, se incluyen sus gastos aplicables y los gastos comunes se cuentan una sola vez.
- Al registrar un ticket, el plan muestra los kilos e importes comprometidos y los kilos pendientes. Una nueva versión conserva la primera estimación como base del reparto sugerido de la reserva.
- Administración o Comercializador puede simular y guardar ofertas. El encargado conserva los permisos vigentes en viajes asignados.

### Criterios de aceptación para el Folio de compra, las remisiones y los datos compartidos

- Un formulario nuevo muestra la fecha actual en cada campo de fecha vacío. Al reabrir un registro o borrador, cada campo conserva su fecha guardada. Si un formulario tiene una fecha guardada y otra vacía, muestra la guardada en el primer campo y la fecha actual en el segundo.
- Cada ticket del mismo productor tiene una remisión individual y un saldo propio. Las remisiones históricas agrupadas conservan su folio, sus tickets, sus pagos y su saldo.
- Dos aperturas simultáneas reciben folios de viaje distintos. Dos solicitudes de emisión del mismo ticket recuperan la misma remisión individual.
- Al reasignar un viaje, el original conserva sus folios y el nuevo obtiene su propio consecutivo al aprobarse.
- En el navegador, los apartados precargan los datos del viaje, muestran los cambios al guardar y conservan el borrador al volver entre pasos. Con Supabase local y cuentas de demostración se verifica que administración puede consultar y editar según sus permisos, que un encargado asignado ve y modifica solo los datos autorizados y que un usuario de otro negocio queda excluido. La implementación se comprueba con `npm run build` desde la raíz.

- Capturar `731` o `C-731` guarda `C-731`. Un segundo ticket activo con ese folio se rechaza en el mismo viaje y en cualquier otro viaje del negocio. Si llegan dos capturas simultáneas, solo una se guarda. El ticket original puede conservar su folio al editarse y otro negocio puede usar ese mismo valor. Al cancelar el ticket, el folio queda disponible para otro viaje y el anterior sigue como **Cancelado**. Una cancelación rechazada mantiene ocupado el folio.

### Criterios de aceptación para la pantalla de compras

- Al guardar un ticket, el Encargado y los Estibadores asignados reciben el aviso de Corte y Canastos. Un gasto general aparece una sola vez. El total a pagar excluye gastos pendientes de aprobación y el mismo guardado reintentado deja un solo aviso por destinatario.
- **Agregar ticket** desde el grupo de un productor precarga su contexto y actualiza los kilos comprados y pendientes. El ticket nuevo se documenta por separado.
- Al retomar un ticket con datos guardados, el formulario muestra el productor, el **Folio de compra**, la finca, la variedad y el peso en kg. Si la variedad es personalizada, muestra **Otra** con su descripción. Al iniciar otro ticket, su folio y peso quedan disponibles para captura hasta contar con los datos de ese comprobante.
- Al abrir un ticket se muestran los datos guardados. Administración puede corregir el peso de un ticket de un viaje abierto con motivo. El cambio actualiza los totales, conserva los vínculos y señala los gastos asociados que requieren revisión. La API rechaza duplicados del **Folio de compra** en el negocio, ediciones desactualizadas e intentos fuera del negocio o del estado permitido.
- Si se pagaron $48,000 y la remisión de reemplazo queda en $46,000, la pantalla muestra $0 por pagar y $2,000 por recuperar. Si se aplican $1,200 a otra compra del mismo productor y negocio, quedan $800 disponibles. El historial conserva el origen y el destino de la aplicación.
- Si una remisión de compra de $48,000 con $20,000 pagados se reemplaza por una de $46,000, la remisión vigente muestra $26,000 pendientes. El historial conserva el pago de $20,000 asociado al **Folio de remisión de compra** original.
- Desde una remisión de compra de $48,000, Administración o el Dueño registran un pago de $20,000 con fecha y referencia. La pantalla muestra $20,000 pagados y $28,000 pendientes. El costo de compra conserva los $48,000 y el pago queda vinculado a la remisión.
- El Estibador guarda los datos del ticket. El Encargado del viaje puede sugerir y aprobar el precio. Administración y el Dueño del mismo negocio también pueden aprobarlo. La remisión de compra utiliza el precio aprobado y el expediente conserva el registro de aprobación. Solo Administración o el Dueño del mismo negocio pueden emitirla. La API rechaza la emisión por el Encargado y el Estibador.
- Un encargado asignado abre **Registrar gasto** con el ticket seleccionado y consulta los campos autorizados. Los importes de compra y la corrección quedan restringidos. Un encargado sin asignación queda excluido.

### Criterios de aceptación para solicitudes y reasignación

- La edición administrativa se refleja en los datos que consulta el encargado después de aprobar o devolver la solicitud. La devolución muestra el motivo y permite corregir y reenviar. La cancelación muestra el motivo y bloquea nuevas acciones sobre la solicitud.
- Un usuario de otro negocio queda excluido. Una revisión desactualizada exige recargar. Dos aprobaciones simultáneas crean un solo viaje. Se conserva la asignación del solicitante y se agrega el Encargado seleccionado si corresponde.
- La API rechaza reasignar un viaje cerrado o un viaje con una remisión emitida, un CFDI vinculado o un pago o cobro aplicado. La pantalla muestra la causa del bloqueo y conserva el expediente.
- El cierre normal exige completar las validaciones de recepción y gastos. La reasignación de un viaje que aún no cumple esas validaciones marca el original como **Reasignado**, bloquea nuevas capturas y genera una sola solicitud **Pendiente de corrección**, incluso si se reintenta la acción.
- La reasignación propone al responsable activo y permite elegir a otro encargado del negocio. El encargado edita los datos de apertura precargados sin afectar el expediente original. Al aprobar la solicitud se crea un viaje con folio propio y sin duplicar gastos, abonos ni comprobantes.

### Escenarios de aceptación de las reglas operativas

- Al registrar un nombre que ya existe con distintas mayúsculas o espacios sobrantes, la aplicación muestra las opciones para continuar sin duplicar el negocio. Solo una persona con acceso puede abrir el negocio existente desde ese aviso.
- En un flujo de varios pasos, **Volver** recupera la pantalla previa y conserva la captura. Si salir descarta datos sin guardar, la persona puede cancelar la salida y seguir editando.

- Un viaje con dos productores reparte $1,250 de reserva en $750 y $500 para compras de 12 t y 8 t, con independencia del CFDI. Una merma de 500 kg reduce la venta y conserva el peso comprado.

- Un viaje cancelado registra el corte como pérdida y traslada el adelanto al nuevo viaje. Cada importe cuenta una vez.

- Un adelanto de cliente conserva saldo entre temporadas, admite devolución y se aplica a una remisión agrupada de flete sin prorratear el descuento entre viajes.

- Dos negocios aprobados conservan datos separados. El superadministrador puede intervenir para dar soporte y su acción queda auditada.

- Si se adelantaron $20,000 y el flete final es de $18,000, el viaje muestra $0 por pagar y $2,000 por recuperar del chofer. Administración o el Dueño pueden registrar la devolución o aplicar el excedente al flete de otro viaje del mismo chofer y negocio. El costo del flete original conserva $18,000.
- En **Flete del chofer**, un cargo de $20,000 y adelantos de $16,000 dejan $4,000 pendientes. Al registrar ese pago final, el saldo queda en $0 y el costo del flete sigue siendo $20,000.
- Un viaje que cumple los requisitos de cierre puede quedar **Cerrado** con $28,000 por pagar al productor y $4,000 por pagar al chofer. Ambos saldos se muestran por separado. Si Administración o el Dueño registra un pago de $4,000 al chofer, su saldo se liquida y el viaje sigue cerrado.
- Con la entrega confirmada, el flete calculado y los gastos resueltos, Administración o el Dueño pueden cerrar directamente un viaje con o sin Encargado asignado. Un gasto pendiente de revisión o devuelto impide el cierre. Si solo quedan borradores, Administración o el Dueño pueden descartarlos con motivo y cerrar el viaje. El expediente conserva el descarte y esos importes quedan fuera del costo.
- Si se propone corregir un gasto aprobado de $500 a $550, **Gastos por revisar** muestra $500 vigentes, $550 propuestos, $50 de diferencia y el motivo, bajo el viaje correspondiente. El costo conserva $500 mientras la corrección esté pendiente. Tras la aprobación autorizada, el costo usa $550 y el expediente conserva ambos importes y la revisión. Una propuesta devuelta conserva el importe vigente.
- Si hay otro revisor activo con permiso sobre el viaje, la API rechaza que el autor apruebe su propio gasto. Si el autor es el único revisor autorizado, puede aprobarlo con motivo e historial. En una aprobación por lote, cada gasto debe cumplir esta regla.
- El revisor puede seleccionar y aprobar o devolver varios gastos pendientes de un mismo viaje. La devolución requiere un motivo común que el Estibador puede consultar en cada gasto. Una selección con gastos de distintos viajes se rechaza. Si una fila ya fue resuelta por otra persona, el lote queda intacto.
- El Encargado del viaje, Administración o el Dueño pueden aprobar o devolver con motivo un gasto del Estibador. Sin Encargado asignado, lo resuelve Administración o el Dueño. Un Encargado sin asignación al viaje queda excluido de esa revisión.
- El Estibador puede guardar Corte o Estiba como borrador mientras falta el ticket. Al vincular uno del mismo viaje de 7,500 kg, una tarifa de $180 por tonelada calcula $1,350.00 de Corte. El gasto se puede enviar a revisión y se incorpora al costo al aprobarlo.
- Dos tickets de un proveedor registran variedades y precios distintos dentro de una remisión. El mismo ticket admite una estiba y un corte. Una segunda estiba para ese ticket se rechaza.

- En el alta directa y en la solicitud de viaje se requieren chofer, placas y tipo de vehículo según los requisitos de apertura. La cantidad de canastos es opcional al solicitar, abrir o completar los datos del vehículo. Al capturar un gasto de Canastos, la cantidad es obligatoria. Si el vehículo ya tiene una cantidad registrada, se precarga y puede ajustarse al cobro real. Se debe elegir un tipo de vehículo de la lista: Torton, Rabón, Camioneta o Jaula. La tara puede quedar vacía y, si se captura, se conserva en kg.

- Un estibador sin viajes asignados envía una solicitud. Si el Estibador elige a un Encargado activo, este puede revisar y aprobar la solicitud. Si queda sin Encargado, un Encargado autorizado puede tomarla o editarla y aprobarla. Administración o el Dueño también pueden tramitarla. Un Encargado ajeno a la solicitud y un usuario de otro negocio quedan excluidos. Administración o el Dueño pueden devolverla con motivo. El estibador la corrige y, al aprobarla, se crea un solo viaje asignado al solicitante.

- El gasto pendiente se excluye del margen y bloquea el cierre operativo. Tras cerrar con cobros pendientes, Administración o el Dueño pueden registrar cobros y capturar un gasto posterior con fecha, concepto, beneficiario, importe y motivo. El gasto modifica la rentabilidad al aprobarse y el viaje sigue cerrado.

### Escenario integral para validar el flujo y el diseño

Usar un viaje de prueba **QA-00057**. El caso toma los valores documentales de la remisión 00057, el ticket 28983 y su CFDI. La división entre productores, las identidades de prueba, los gastos, las tarifas de flete y los pagos son datos sintéticos del escenario. Los identificadores 00057 y 28983 sirven como referencias documentales. La prueba conserva el folio interno que asigne ponitero al emitir.

**Preparación.** Crear un negocio de prueba con cuatro cuentas independientes para el Estibador, el Encargado, Administración y el Dueño. Usar una cuenta de Administración de otro negocio para probar el aislamiento. El Estibador envía la solicitud y elige al Encargado del mismo negocio. El Encargado la aprueba una vez. Abrir el expediente del viaje resultante y conservar su enlace para las pruebas de permisos y navegación.

| Dato de prueba | Valor |
|---|---|
| Cliente y carga prevista | Sabormex, 19,000 kg |
| Productor A | Dos tickets por 10,000 kg en total. QA-A1 de 8,745 kg de Cayena Lisa y QA-A2 de 1,255 kg de MD2. Aprobar $5,000/t para ambos renglones. |
| Productor B | Ticket QA-B de 8,925 kg de MD2, con $4,800/t sugeridos y pendientes de aprobación al emitir la remisión estimada. |
| Venta estimada | $7.20/kg ($7,200/t) |
| Ticket de planta 28983 | Bruto 31,860 kg, tara 13,430 kg, descuentos 0 kg, neto 18,430 kg |
| Venta definitiva y CFDI | $6.85/kg ($6,850/t), subtotal $126,245.50, retención $1,578.07, neto $124,667.43 |
| Gastos a revisar | Corte de $1,574.10 y Estiba de $1,049.40, sobre los 8,745 kg del ticket Cayena Lisa del Productor A, a $180/t y $120/t respectivamente |
| Flete del chofer | $1,000/t recibida, adelanto de $14,430 y pago final de $4,000 |

#### 1. Confirmar pesos y emitir la remisión estimada

1. El Estibador registra los tickets. El Encargado confirma los tres pesos de origen y aprueba únicamente el precio de los tickets del Productor A. En **Compra a Productor**, comprobar que el peso del Productor B esté confirmado y el precio siga pendiente.
2. Administración emite la remisión de compra del Productor A por **$50,000.00**. Al intentar la del Productor B, la pantalla indica **Precio de compra pendiente de aprobación**.
3. En **Entrega y cierre**, Administración emite la remisión estimada antes de que exista el ticket de planta. La vista previa y el PDF muestran **8,745 kg de Cayena Lisa**, **10,180 kg de MD2**, **18,925 kg de salida** y **$136,260.00 estimados**. El PDF conserva el folio y los valores emitidos.
4. El Encargado aprueba después los $4,800/t del Productor B. Administración emite su remisión por **$42,840.00**. La remisión estimada del cliente conserva sus valores y su folio.

#### 2. Confirmar la recepción y conciliar la factura

1. Administración adjunta y guarda el ticket 28983. En **Entrega y cierre**, comprobar que el neto quede **Pendiente de confirmar**. Al confirmarlo, se muestran **18,430 kg recibidos** y **495 kg (2.62%) de diferencia respecto a la salida**. El peso previsto sigue siendo 19,000 kg.
2. En **Confirmar precio de venta**, comprobar que se precargue **$7.20/kg** si la remisión es la fuente más reciente. Ajustar a **$6.85/kg**, registrar el motivo y un respaldo de prueba y confirmar. La pantalla muestra el importe calculado de **$126,245.50** y conserva por separado el precio estimado.
3. En **Cobranza**, vincular el XML al viaje y verificar **18,430 kg facturados**, **$1,578.07 de retención** y **$124,667.43 por conciliar**. En la pantalla, los kilos de salida enlazan a la remisión, los kilos recibidos al ticket y el saldo al detalle de la factura. Una cuenta autorizada debe poder volver al viaje desde esos detalles sin perder el contexto.

#### 3. Revisar un lote y cerrar con saldos pendientes

1. El Estibador envía Corte y Estiba. En una sesión, el Encargado selecciona ambos gastos y comprueba el total de **$2,623.50**. En otra sesión, Administración aprueba Corte antes de que el Encargado confirme el lote.
2. El Encargado intenta confirmar su selección anterior. La API rechaza el lote completo y la pantalla pide recargar. Corte conserva la aprobación de Administración y Estiba sigue pendiente. Tras recargar, el Encargado aprueba Estiba.
3. Con recepción confirmada, flete calculado y gastos resueltos, Administración cierra el viaje. El expediente muestra **Operación cerrada**, **$4,000.00 por pagar al chofer** y **$124,667.43 por cobrar** si aún no se aplica un depósito. Si las compras siguen sin pagar, mostrar también su saldo separado.
4. Administración registra el pago final al chofer desde **Gastos y chofer → Flete del chofer**. El saldo queda en **$0.00**, el costo de flete se mantiene en **$18,430.00** y el viaje sigue cerrado. Si se prueba la liquidación del cliente, un depósito aplicado de **$124,667.43** deja su saldo en **$0.00**.

#### 4. Validar el acceso y la presentación por rol

| Sesión | Qué debe poder hacer | Comprobación adicional |
|---|---|---|
| Estibador | Abrir su viaje, capturar tickets y enviar gastos. | Las acciones de emitir remisiones, descargar sus PDF, confirmar planta y registrar cobros quedan fuera de su vista. La API bloquea esos intentos directos. |
| Encargado asignado | Revisar la solicitud, confirmar kilos de origen, sugerir o aprobar compra y revisar gastos. | Las acciones de emitir o descargar remisiones y confirmar planta quedan restringidas. |
| Administración | Emitir y descargar remisiones, confirmar planta y precio, consultar Cobranza y cerrar. | La vista muestra qué dato falta cuando una acción aún no está disponible. |
| Administración de otro negocio | Consultar sus propios expedientes. | Abrir el enlace de QA-00057 y consultar sus datos o PDF por API debe rechazarse sin revelar el cliente, los folios ni los importes. |

Ejecutar el recorrido en computadora y celular. En ambas vistas, comprobar que se identifiquen el viaje y su estado, se pueda volver a la lista o al documento de origen y se conserve una captura en curso al cambiar de sección del mismo viaje. Al intentar salir del viaje con cambios sin guardar, comprobar que cancelar la salida conserve lo capturado.

**Orden de ejecución.** Validar primero la preparación, los permisos y los estados. Después ejecutar la emisión y la recepción. Completar con revisión concurrente, cierre, pagos, saldos y navegación. Por cada prueba registrar el rol, el resultado observado y la evidencia. Usar **Pasa**, **Falla** o **Bloqueada por funcionalidad pendiente**. Este guion describe resultados esperados y se marca como verificado en el estado de implementación cuando se ejecute.

### Pendientes antes de ampliar el alcance

1. Confirmar los datos y formatos para la captura inicial y la conciliación fiscal de la venta de piña.

2. Confirmar con el contador el [caso de flete por cobrar de dos viajes](#flete-por-cobrar-de-dos-viajes--pendiente-de-confirmación-con-el-contador), incluido el documento, el emisor y las reglas de conciliación.

3. Mantener el ejemplo del cuaderno como caso independiente y usar los comprobantes de Sabormex para validar el flujo de recepción, facturación y cobro.

4. Completar las pruebas de navegador registradas en el estado de implementación.

### Reporte de operación y saldos

El reporte de **Operación y saldos** se consulta por periodo dentro del negocio. Presenta viajes, kilos comprados y entregados, ventas, compras, gastos, fletes, utilidad, saldos por pagar y saldos por cobrar. Incluye totales y exportación a CSV. El periodo filtra por fecha del viaje y los saldos corresponden a los movimientos vigentes al consultar. Mantener disponible la exportación del expediente antes de confirmar la eliminación de un negocio.

### Catálogos operativos y evidencias

Mantener catálogos de productores, fincas, choferes y vehículos por negocio. Al abrir un viaje o capturar un ticket, permitir seleccionar los datos ya registrados que correspondan al formulario. Conservar los datos de las operaciones históricas cuando cambien las fichas del catálogo.

Permitir adjuntar fotos JPEG, PNG o WebP y PDF de hasta 4 MB a tickets de origen y de planta, gastos y pagos del viaje. Vincular cada archivo al registro respaldado y aplicar los permisos de su negocio y expediente.

### Primera etapa de custodia fiscal

Cargar y conservar el XML original, detectar UUID duplicados y vincular cada archivo con las operaciones o documentos que respalda. Comparar los importes en MXN del XML con los registros vinculados y mostrar las diferencias a Administración para conciliación asistida. Los archivos en otra moneda se conservan para revisión.

## 9. Arquitectura aprobada y ejecución local

| Capa | Decisión |
|---|---|
| Web | Next.js y TypeScript. Interfaz adaptable a celular y computadora. Captura datos y presenta resultados, estados y permisos informados por la API. |
| Backend | NestJS y TypeScript como aplicación independiente. API REST con contrato OpenAPI. Abarca validación de permisos, reglas de compra, gastos, cálculo de margen, cierre, pagos y auditoría conforme se implementan los módulos. |
| Datos | Supabase PostgreSQL con migraciones versionadas. El backend controla el acceso por negocio y la base de datos protege la integridad de las relaciones. |
| Identidad y documentos | Supabase Auth para inicio de sesión y Supabase Storage privado previsto para tickets, facturas y comprobantes. |
| Desarrollo en Mac | Node.js 22 o posterior, npm y Docker Desktop. Supabase CLI inicia los servicios locales. La web está en `http://localhost:3000` y OpenAPI en `http://localhost:3001/docs`. |
| Publicación posterior | Vercel para la web, Railway para la API y Supabase en la nube. Pruebas y producción tendrán bases, usuarios y archivos separados. |

**Límite entre la web y el backend.** La web valida formatos para ayudar a capturar. La API determina si una operación procede, calcula importes y aplica las reglas. Una futura app móvil podrá utilizar el mismo contrato sin reimplementar la lógica. La primera versión usa conexión a internet; si el encargado no tiene acceso, reporta el gasto por mensaje o llamada y lo captura el administrador.

### Migración del flujo de remisiones

La migración conserva los tickets y las remisiones históricas. Las nuevas remisiones estimadas identifican su ticket principal, mantienen la lista de comprobantes de origen y se vinculan por viaje con el ticket `F-` de fábrica cuando llega.

### Migración de folios de viaje y de remisión de compra

Conservar la numeración de viaje y los folios de documentos históricos. Las nuevas remisiones de compra usan el Folio de compra de su ticket. El consecutivo histórico del grupo queda como referencia interna.

### Migración de solicitudes y reasignaciones

Usar una migración nueva para incorporar el estado **Reasignado** en viajes y los estados **Pendiente de corrección** y **Cancelada** en solicitudes. Registrar el vínculo de origen y proteger su unicidad para impedir dos solicitudes de reasignación del mismo viaje. Conservar las solicitudes, asignaciones e historiales existentes. Verificar los permisos y las transiciones con cuentas de demostración en Supabase local.

### Prueba en el Mac

Después de descomprimir el paquete y abrir Docker Desktop, ejecuta en la raíz del repositorio:

```bash
npm ci
npm run db:start
npm run db:configure
npm run demo
npm run dev
```

El README contiene las cuentas de demostración. El primer bloque reconstruido compiló correctamente en Linux. Su arranque con la instalación completa de Supabase CLI y Docker en el Mac sigue pendiente de verificación. Los siguientes módulos funcionales cubren tickets de finca, aprobación de gastos y el cálculo de costo por viaje.
