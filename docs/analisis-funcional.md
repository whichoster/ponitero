# ponitero · Análisis funcional y definición de la aplicación

Esta es la definición de negocio de **ponitero**. Las [24 historias de usuario](historias-usuario.md) identifican al responsable, la decisión y cómo comprobarla. Aquí se definen los datos, las reglas de cálculo y los casos de aceptación. El [estado de implementación](estado-implementacion.md) separa las verificaciones ejecutadas de las pendientes. Para retomar el proyecto desde otro equipo, seguir la [guía de continuidad](continuidad.md).

Una regla vigente aplica a registros nuevos. Los casos de cuaderno y las notas históricas ilustran sus propios documentos. Una ampliación marcada como pendiente requiere resolución antes de exigirla en producción.

## 1. Evidencia y estado del proyecto

| Fuente | Alcance |
|---|---|
| Conversación y cuaderno | Reglas aprobadas y ejemplo independiente de captura manual. |
| Correos y CFDI de Sabormex | Casos documentales de recepción, consolidación y conciliación. |
| Código local de ponitero | Aplicación de operaciones, administración y cobranza. |
| Publicación | GitHub conserva el código, las migraciones y la documentación. Las verificaciones de este documento corresponden al entorno local. |

### Estado por módulo

| Historias | Alcance actual | Límite o siguiente decisión |
|---|---|---|
| HU-01 a HU-06 | Cuentas, negocio, equipo, catálogos, solicitudes, apertura y navegación | Simulación visual de otro rol y nombres personalizados de rol pendientes de definición. |
| HU-07 a HU-12 | Planeación, pesaje de origen, gastos y saldo de cada compra | Resolver los precios pendientes antes de cerrar para evitar que queden sin posibilidad de aprobación. Ver HU-17. |
| HU-13 a HU-16 | Emisión, planta, venta confirmada, flete al chofer y margen | Falta completar la identificación de la fuente del precio de venta y la liquidación de excedentes del chofer. |
| HU-17 a HU-19 | Cierre, descarte de borradores, cancelación, revisión y traslados | Distinguir el traslado por cancelación de la reasignación. |
| HU-20 a HU-24 | Facturas registradas, remisión operativa de flete, fondos, ajustes, reversión, XML y reportes | La definición fiscal del flete, incluido su emisor, sigue pendiente del contador. |

Los criterios de la sección 8 indican qué debe ocurrir. La evidencia de una prueba solo cubre los pasos ejecutados, el rol y el entorno registrados.

## 2. Objetivo y participantes

El **viaje** concentra los ingresos, costos, documentos y pagos de una entrega. La aplicación debe responder cuánto se puede ofrecer al productor antes de comprar, cuánto dejó efectivamente el viaje y cuánto queda por pagar o cobrar.

| Participante | Función |
|---|---|
| Productor | Vende la piña. Cada ticket activo puede respaldar una remisión individual una vez confirmados el peso y el precio de compra. |
| Empresa o Cliente, por ejemplo Sabormex | Pacta el precio del producto por viaje, recibe y pesa la carga, confirma el importe a facturar por correo y paga. Puede acordar un importe de flete por tonelada entregada, exigible por separado. |
| Chofer o transportista | Pacta una tarifa por tonelada recibida, recibe un adelanto, entrega el ticket de fábrica y cobra el saldo. |
| Cuadrilla y otros prestadores | Reciben pagos por corte, estiba y otros servicios o insumos. Se registra cada movimiento. |
| Comercializador | Organiza la compra y la venta, acuerda las tarifas y gestiona la cobranza. El acceso al sistema depende del rol asignado en el negocio. |

### Registro de cuenta y solicitud de acceso

**Crear cuenta** solicita nombre completo, alias, correo y contraseña. La persona selecciona un negocio aprobado y un rol solicitado (**Estibador**, **Encargado** o **Administrador**). La solicitud queda pendiente de habilitación. El acceso requiere una membresía autorizada en el negocio y el rol efectivo se obtiene de esa membresía.

En **Empleados**, **Solicitudes pendientes de crear cuenta** muestra las solicitudes del negocio con nombre, alias, correo, fecha y rol solicitado. Los revisores autorizados pueden aprobar una cuenta con correo confirmado o rechazarla con motivo. La aprobación crea una sola membresía y la cuenta puede consultar su resolución. Las solicitudes se resuelven en una transacción que conserva el actor, la fecha y el motivo cuando corresponda.

**¿Olvidaste tu contraseña?** En inicio de sesión, solicitar el correo de la cuenta y mostrar el mismo mensaje de recepción exista o no la cuenta. Supabase Auth envía un enlace temporal de un solo uso que abre **Restablecer contraseña** en ponitero. La persona captura y confirma su nueva contraseña. La API verifica el comprobante al guardar y pide solicitar otro enlace si venció o ya se usó. Después del cambio, la persona vuelve a iniciar sesión con la misma cuenta y conserva sus negocios, roles y solicitudes. El cambio de contraseña respeta el estado de cada negocio y sus permisos.

### Negocios y permisos

Cada negocio se registra de forma independiente y queda pendiente de aprobación del superadministrador, incluido el negocio inicial. El superadministrador puede aprobar, suspender o reactivar negocios y acceder a cualquier negocio sin autorización previa para dar soporte y gestionarlo con las facultades del Dueño. El historial de sus acciones queda disponible exclusivamente para el superadministrador.

En **Administración general → Gestión de negocios**, el Superadministrador consulta los negocios pendientes de aprobación y aprobados. La tabla ordena primero los pendientes, permite filtrar por estado y muestra el titular, la fecha de registro y el número de solicitudes de cuenta pendientes de cada negocio. Ese conteo abre las solicitudes correspondientes en **Empleados**. Al aprobar desde la fila, la confirmación identifica el negocio y exige un motivo. NestJS verifica el rol de plataforma y registra la transición una sola vez. Si otra sesión ya resolvió el cambio, se actualiza el listado y se muestra el conflicto. Los negocios suspendidos se gestionan desde **Administración** del negocio.

El **Historial de negocios eliminados** solo está disponible para el Superadministrador. Muestra titular, estado anterior, fecha, responsable y motivo de la baja. **Restaurar negocio** requiere confirmación y motivo. La restauración conserva el mismo negocio, su titularidad, membresías, solicitudes, viajes, documentos y movimientos. Un negocio aprobado vuelve a operar. Si el estado previo era pendiente o suspendido, conserva el bloqueo hasta que el Superadministrador lo habilite. La API bloquea la restauración si el titular tiene otro negocio vigente o el nombre está ocupado y conserva el registro en el historial. Dos confirmaciones simultáneas generan una sola restauración con auditoría privada.

| Rol de acceso | Alcance |
|---|---|
| Superadministrador | Gestiona la plataforma y puede intervenir en cualquier negocio con facultades de Dueño. Su historial de soporte es exclusivo, incluso al consultar detalles y exportar. |
| Dueño | Es el titular registrado del negocio. Administra operación, empleados, facturación y cobranza. Puede eliminar solo su propio negocio. |
| Administración | Opera y revisa el negocio, gestiona catálogos, emite documentos y concilia saldos. La gestión de personal tiene controles adicionales. |
| Encargado | Coordina al Estibador, la cuadrilla y los choferes de sus viajes. Solo revisa operaciones con permiso vigente. Puede revisar solicitudes dirigidas a él o pendientes sin Encargado si tiene esa facultad. |
| Estibador | Consulta sus solicitudes, viajes asignados e importes operativos. Solicita viajes y captura tickets o gastos según los permisos efectivos. |

La eliminación de un negocio requiere Dueño o Superadministrador, confirmación y motivo. Antes de confirmar, identificar el negocio y ofrecer exportar los viajes. La baja retira el acceso y conserva los datos. La API valida el negocio en cada operación y conserva actor, acción, fecha y motivo cuando corresponda. La opción de ver la interfaz como otro rol y el cambio de nombres de roles son propuestas pendientes.

### Altas, edición de permisos y titularidad

El Superadministrador puede gestionar empleados de cualquier negocio activo, dar de alta Administradores, Encargados y Estibadores y cambiar el rol vigente entre esos tres roles. Para asignar un Dueño usa **Transferir titularidad** con una cuenta de correo confirmado, confirmación y motivo. Cada negocio mantiene un solo Dueño y cada titular puede tener un solo negocio vigente, incluso si está pendiente o suspendido. El titular saliente queda como Administrador. El Dueño puede dar de alta los tres roles del negocio. Administración puede dar de alta Encargados y Estibadores cuando tiene permiso de gestión de personal.

El Dueño y Administración pueden cambiar el rol entre Encargado y Estibador y habilitar o revocar **Solicitar viajes**, **Capturar tickets**, **Capturar gastos** y **Revisar operaciones**. La revisión está reservada al Encargado en sus viajes asignados, además de los roles administrativos. Al cambiar un Encargado a Estibador se retira esa facultad y se muestran sus viajes abiertos asignados para revisar la supervisión. Los permisos se validan en cada solicitud a la API.

### Inicio y solicitudes de viaje

**Inicio** presenta pendientes y accesos por rol. **Solicitudes** separa solicitudes de viaje y cancelaciones. Las solicitudes de cuenta se resuelven en **Empleados**.

1. El Estibador o Encargado con **Solicitar viajes** captura la apertura y puede seleccionar un Encargado habilitado del negocio. Enviar deja la solicitud **Pendiente**. La persona solicitante puede consultar su propio registro.
2. Administración y el Dueño revisan todas las del negocio. Un Encargado con **Revisar operaciones** puede tomar una sin responsable o revisar la que se le asignó. Puede ajustar los datos antes de la resolución. Las modificaciones y la persona responsable quedan registradas.
3. **Aprobar** valida de nuevo los datos y la disponibilidad del vehículo. Deja la solicitud **Aprobada**, crea un solo viaje y asigna al solicitante y al Encargado que siga habilitado, sin duplicarlos. El enlace **Ir al viaje aprobado** abre el expediente.
4. **Devolver** requiere motivo. La solicitud **Devuelta** muestra al solicitante la última versión para corregir y reenviar. El reenvío deja la misma solicitud **Pendiente**. **Cancelar solicitud** es una acción administrativa con motivo y deja la solicitud **Cancelada**.
5. Una resolución concurrente o una versión vencida obliga a recargar. La cancelación de un viaje ya abierto se resuelve en su expediente y conserva la solicitud aprobada.

### Viajes y empleados

**Viajes** muestra folio del viaje, cliente y estado. El expediente contiene **Resumen**, **Compras**, **Gastos y chofer**, **Entrega y cierre** y **Cobranza** según permisos. Cambiar de sección en un mismo viaje conserva lo capturado. La dirección identifica negocio, apartado y viaje. Una URL nunca concede acceso.

| Identificador | Procedencia y alcance | Ejemplo |
|---|---|---|
| Folio del viaje | Referencia del expediente, `trips.reference`. Coincide en encabezado, Compras, historial y reporte. | `QA-00057` |
| Folio de compra | Número impreso de báscula de origen con prefijo `C-`. Único entre tickets activos del negocio. | `C-324356` |
| Folio de remisión de compra | Coincide con el del ticket documentado. La versión identifica un reemplazo. | `C-324356` |
| Folio de la remisión estimada de entrega | Toma el Folio de compra del ticket principal de la carga. | `C-324356` |
| Folio del ticket de fábrica | Número impreso por la báscula del cliente con prefijo `F-`. | `F-28983` |
| UUID de factura | Identificador del comprobante fiscal. Puede corresponder a varios viajes del mismo cliente. | UUID registrado del CFDI |

El dato histórico `folio_compra` del resumen de la API proviene del consecutivo interno del viaje. Para presentar el folio del viaje se usa `folio_viaje`. Para la compra se usa `compras.folio`. Los documentos agrupados antiguos, como `C-08-1`, se conservan para consulta y pagos.

En el encabezado de **Viajes**, **Comprar a productores** está disponible para los roles que ya tienen acceso administrativo. Desde la lista abre el selector del negocio activo, que muestra folio, cliente y estado. Desde un expediente abierto lleva directamente a **Compras** de ese viaje. **Volver al selector de viajes** conserva el negocio y permite elegir otro viaje.

**Empleados** abre una página independiente. La tabla consulta las membresías activas del negocio en PostgreSQL y presenta 20 registros por página, ordenados por correo. Muestra nombre completo, alias, correo, negocio, rol solicitado y rol vigente, además de los permisos y acciones correspondientes. El rol solicitado corresponde al registro en ese negocio y se conserva aunque cambie el rol vigente. Los campos faltantes muestran **Sin registro**. La contraseña queda fuera de la tabla y de la respuesta de la API. Solo ofrece acciones autorizadas para cada fila.

- **Agregar empleado** se activa en el último renglón de cada página, con `--` como valor de presentación de campos vacíos. Captura el correo de una cuenta confirmada, el rol autorizado y el motivo. Al guardar, la cuenta se ordena con la lista y se recuperan su nombre y alias.
- **Editar** habilita el rol vigente y sus permisos en la misma fila, con **Guardar**, **Cancelar** y motivo. Los demás datos se consultan desde la cuenta o la membresía. El Superadministrador puede abrir **Transferir titularidad** desde **Rol vigente** de la cuenta destino. Antes de guardar, la confirmación identifica al titular actual y al destinatario. Para una cuenta confirmada fuera de la lista, usar **Transferir a otra cuenta**.
- El icono de **Eliminar** confirma la baja individual. **Eliminar seleccionados** permite dar de baja a varios empleados. La casilla de encabezado selecciona las filas elegibles de la página actual. La selección y su contador se conservan al pasar de página.
- La baja exige identificar a las personas, indicar el motivo y confirmar. El Superadministrador y el Dueño pueden gestionar los roles de negocio subordinados. Administración con gestión de personal puede dar de baja Encargados y Estibadores. Para cambiar al titular se requiere transferir la titularidad.
- La API valida todas las filas antes de aplicar la baja como una sola operación. Si alguna falla, conserva el lote intacto. La baja retira la membresía y asignaciones de ese negocio. La cuenta, las demás afiliaciones y el historial se conservan.

### Presentación de registros en tablas

Empleados, Viajes y Solicitudes presentan tablas con encabezados fijos al desplazar, separadores suaves y estados visibles. Compras, Gastos, Remisiones y Cobranza usan filas compactas y alternas, valores numéricos alineados a la derecha y totales donde corresponda. Los catálogos, avisos e historiales usan el mismo sistema. En celular quedan visibles las columnas esenciales y se pueden desplegar los demás datos del registro y sus acciones. Los formularios, los PDF y los indicadores de resumen conservan sus formatos.

### Registro de negocio con nombre existente

Antes de registrar un negocio, el sistema verifica si el nombre ya existe. La comparación ignora mayúsculas, minúsculas y espacios sobrantes. Si hay coincidencia, la aplicación avisa y pregunta cómo desea continuar. La persona puede **Cambiar el nombre** o **Volver**. Si ya tiene acceso al negocio existente, también puede elegir **Ir al negocio existente**. La coincidencia conserva lo capturado y no crea un segundo negocio ni concede acceso por sí sola. La API aplica esta regla también cuando dos personas intentan registrar el mismo nombre al mismo tiempo.

### Regreso al apartado o paso anterior

**Volver** conserva los datos al pasar al paso anterior. El primer paso de apertura presenta **Continuar**. Si salir implica perder cambios sin guardar, pedir confirmación. Una captura confirmada conserva sus efectos.

## 3. Flujo operativo completo

1. **Abrir el viaje.** Administración o el Dueño registran el viaje directamente o se genera al aprobar una solicitud. La apertura contiene cliente, producto, variedad o variedades, fecha y kilos previstos positivos. Precargar la fecha del registro o el día actual. El folio del viaje se puede omitir y se asigna al guardar o aprobar.

   El **Folio de compra** identifica el comprobante de báscula de origen, de la finca o del productor. Se guarda como `C-<folio impreso>`. Es opcional en apertura y puede sugerirse para el primer ticket. Se exige al guardar la compra. El folio del viaje, su consecutivo histórico y el número impreso en planta identifican registros diferentes.

   Registrar chofer, placas, tipo de vehículo (Torton, Rabón, Camioneta o Jaula) y tarifa de flete del chofer por tonelada. La cantidad de canastos y la tara son opcionales. Al aprobar se comprueba que las placas, normalizadas sin espacios ni guiones y sin distinguir mayúsculas, estén disponibles en el negocio. Para expedientes anteriores con vehículo pendiente, completar los datos antes de operar. La identificación del conductor se incorpora a la remisión cuando existe.

   El **Precio sugerido de compra por tonelada** sirve de referencia al comprar. El precio estimado de venta al cliente debe ser positivo para simular o emitir la remisión. El flete al cliente puede ser cero. Los adelantos al chofer se registran como abonos con fecha, importe y referencia.

2. **Planear la compra.** Administración o el Dueño comparan ofertas por productor con kilos, precio por tonelada y gastos específicos. Registrar los gastos comunes una sola vez. Para 20 t, el rango observado es de 100 a 300 kg en diciembre y de 700 a 800 kg en mayo. La sugerencia editable es 1 % y 3.75 %, respectivamente. Los demás meses requieren definir la merma.

   Incluir cada ticket activo una sola vez. Si tiene precio aprobado, usar su importe. Si solo tiene precio sugerido, incluir el estimado guardado con el ticket e identificar cuántos tickets usan ese supuesto. Cuando falten ambos, indicar el folio a resolver antes de simular o guardar. Agregar únicamente las partidas faltantes. **Guardar estimación** requiere completar exactamente la carga. **Modificar estimación** recupera la última versión y guarda otra sin cambiar las anteriores.

3. **Comprar a productores.** Cada comprobante tiene un **Folio de compra** único entre los tickets activos del negocio, incluso entre viajes. Puede tener su propio precio y reserva pactada. Agrupar por productor facilita la consulta. Cada ticket se documenta y se paga por separado. El **Folio de remisión de compra** coincide con el del ticket en las emisiones individuales. Las remisiones agrupadas históricas conservan numeración, pagos y saldos. Las variedades disponibles son Cayena, MD2, Champaca y Otra con descripción.

   **Agregar ticket de productor o de báscula.** En un viaje abierto, los participantes autorizados capturan el **Folio de compra**, la finca, la variedad y el peso neto indicado en el comprobante. La finca seleccionada determina el productor. Si falta el vínculo en el catálogo, se conserva el borrador hasta que un usuario autorizado lo complete. Al abrir la captura desde un grupo por productor, el mismo formulario filtra sus fincas. Al reanudar un borrador, precargar el folio, la finca, la variedad, la descripción de **Otra** y los kilos que ya estén capturados.

   **Pesaje de origen.** Capturar el peso neto impreso. Cuando el comprobante incluye el desglose, capturar el bruto y la tara, además de los descuentos si corresponden. La pantalla muestra el neto calculado como bruto menos tara y descuentos. El servidor guarda el pesaje si ese resultado coincide con el neto impreso. Si el comprobante solo indica el neto, se puede guardar sin desglose.

   **Estimación por ticket.** Al guardar el ticket, conservar el precio sugerido por tonelada vigente en la apertura del viaje, si existe. Calcular y guardar el importe estimado como kilos netos ÷ 1,000 × precio sugerido, redondeado a centavos. **Compras** y **Resumen** lo muestran a roles administrativos y al Encargado asignado con permiso de revisión. Si se corrige el neto, recalcular con el precio sugerido que quedó guardado en ese ticket. Los tickets previos y los viajes sin precio sugerido aparecen sin estimación guardada. El importe aprobado y el saldo de la remisión se consultan por separado.

   **Confirmar el peso y aprobar el precio.** El Encargado asignado con permiso de revisión, Administración o el Dueño pueden confirmar los kilos y aprobar el precio de compra en acciones separadas. El precio sugerido del viaje sirve de referencia. El importe de compra se obtiene al dividir los kilos netos entre 1,000 y multiplicar por el precio aprobado por tonelada. El saldo por pagar al productor se consulta en su remisión de compra y considera los pagos registrados.

   **Resumen y compras.** El inventario muestra una fila por folio activo con productor, finca, variedad, kilos y estado del peso. Cada fila permite consultar sus gastos vinculados. Los gastos generales se presentan una sola vez. En celular, el folio, los kilos y el estado se muestran primero. **Compras** agrupa los tickets por productor y permite consultar las remisiones según el rol.

   **Corregir un ticket.** Administración o el Dueño pueden cambiar el folio, la finca, la variedad o el peso de un ticket en un viaje abierto, con motivo e historial. Si cambia el peso confirmado, el ticket vuelve a **Pendiente de confirmar** y los gastos vinculados quedan señalados para revisión. Las remisiones emitidas conservan sus datos originales y se corrigen mediante el flujo de reemplazo. El expediente de un viaje cerrado, reasignado o cancelado conserva los tickets para consulta.

   **PDF de la remisión de compra.** Adaptar la plantilla de la remisión estimada de entrega. Mostrar productor, viaje, fecha y folio de remisión. Incluir el ticket con Folio de compra, finca, variedad, kilos confirmados, precio aprobado e importe. Mostrar el total en número y letra. Conservar el folio del comprobante y distinguir los reemplazos por versión. En documentos agrupados históricos, conservar sus folios y su historial.

   **Pagos al productor.** En **Compras**, solo Administración o el Dueño del mismo negocio pueden registrar pagos parciales o totales desde la remisión de compra. Solicitar fecha, importe y referencia, con comprobante opcional. La fecha debe ser igual o posterior a la emisión y el importe debe ser positivo y caber en el saldo vigente. Mostrar el total de compra, el importe pagado y el saldo pendiente. Cada pago conserva su vínculo con la remisión y queda en el historial. El pago reduce el saldo con el productor. El costo de compra se calcula con los kilos y el precio aprobado. Si se reemplaza la remisión, la nueva reconoce los pagos ya realizados para calcular su saldo. Cada pago conserva su vínculo histórico con el **Folio de remisión de compra** original y cuenta una sola vez, aun si hay varios reemplazos.

   Si los pagos reconocidos superan el total de la remisión vigente, mostrar **$0 por pagar** y registrar la diferencia como **saldo por recuperar del productor**. Administración o el Dueño pueden registrar una devolución total o parcial del productor o aplicar todo o parte del excedente a otra compra del mismo productor y negocio. Cada devolución o aplicación reduce el importe disponible y conserva su vínculo con la remisión de origen y con la compra de destino cuando corresponda. La API impide exceder el importe disponible o usarlo en otro negocio o para otro productor.

4. **Registrar gastos y adelantos.** Las personas autorizadas capturan el gasto una sola vez en el viaje asignado. Guardar fecha, beneficiario, origen, concepto, base de cálculo, importe y evidencia disponible. El origen operativo es directo. Administración y el Dueño pueden registrar un reporte por llamada o mensaje. El gasto empieza pendiente. Al aprobarlo se integra al costo. Los adelantos y el combustible entregado a cuenta del flete del camión se registran como abonos al chofer. El combustible para mandados propios es gasto operativo.

   En **Gastos y chofer → Capturar gasto**, seleccionar **Gasto general del viaje** o un **Folio de compra**. Corte y Estiba por folio usan kilos netos ÷ 1,000 × tarifa por tonelada. Canastos, Escalera y los conceptos por unidad usan cantidad × tarifa unitaria. Canastos propone la cantidad del vehículo si existe. El campo **Beneficiario** se puede editar. PostgreSQL guarda todos los conceptos de la captura en una transacción.

5. **Emitir la remisión estimada de entrega y registrar el ticket de fábrica.** Antes de entregar en planta, confirmar todos los tickets de origen activos del viaje y consolidarlos en una sola remisión para el cliente. La emisión puede continuar mientras estén pendientes los precios de compra de uno o varios tickets. Solo Administración o el Dueño del mismo negocio pueden emitir la remisión estimada al cliente, una vez confirmados los kilos de salida y capturado el precio de venta estimado. El documento muestra los kilos estimados de salida por variedad, el precio de venta estimado y el importe estimado. Incluir folio, datos del cliente y vendedor, vehículo, conductor y origen. Si se conoce, incluir la orden de compra. Generar el PDF y conservar sus valores y una copia del documento emitido.

   **Datos de facturación.** En Administración, el Dueño y Administración gestionan las fichas de clientes y de entidades emisoras del negocio. Cada emisor tiene alias, razón social, RFC, domicilio fiscal, ciudad, estado y código postal. Se pueden conservar varias entidades activas y elegir una como predeterminada. Desactivar una ficha la retira de la selección para nuevas notas y conserva los documentos emitidos.

   **Preparar remisión.** Abrir un borrador desde Entrega y cierre con el cliente del viaje, el emisor predeterminado, el transporte, el origen, los kilos confirmados por variedad y el precio estimado. Permitir elegir otra entidad activa y editar los datos del borrador según el rol. La precarga de fecha sigue la regla general. Las ediciones del borrador se aplican a esa nota y el catálogo se gestiona por separado.

   La vista previa y el PDF emitido comparten plantilla con lugar y fecha, folio, orden de compra o **Pendiente**, datos fiscales de cliente y vendedor, producto, transporte, origen, grados Brix, anotaciones, kilos por variedad, precio por kg, importe y total en número y letra. Al emitir, conservar el PDF y los datos utilizados. Para corregir datos documentales de una nota emitida, pedir motivo y generar una nueva versión con el mismo folio. El historial conserva el PDF anterior y sus vínculos. El reemplazo documental conserva kilos y precio emitidos.

   Al emitir la remisión estimada, seleccionar un Folio de compra principal entre los tickets de la carga. El documento usa ese folio `C-<folio impreso de báscula>` y detalla todos los tickets, con kilos y variedad. La aplicación distingue la remisión de entrega de la de compra por su tipo. El reintento devuelve la misma emisión y los reemplazos quedan registrados por versión.

   **Notas emitidas** reúne en **Entrega y cierre** las remisiones de compra, entrega y flete del viaje. Cada fila identifica el folio, la fecha y el estado, y enlaza al archivo disponible. Las remisiones históricas sin archivo siguen identificadas en el listado. El acceso conserva los permisos de descarga de cada nota.

   Al recibir el ticket de báscula de la empresa, solo Administración o el Dueño del negocio pueden adjuntarlo, vincularlo a la remisión y capturar sus datos. Guardar el número impreso del ticket del cliente con el prefijo `F-`, la fecha, peso bruto, tara, descuentos y peso neto positivo. Cotejar el neto impreso con bruto − tara − descuentos. Guardar el ticket y confirmar el peso neto son acciones separadas. Solo Administración o el Dueño del mismo negocio pueden confirmar el peso neto después del cotejo. Mostrar los kilos de salida, los recibidos y su diferencia. Cuando la báscula entrega un solo neto, usar ese peso para facturar y conservar el desglose por variedad en la remisión de salida. Las correcciones del ticket quedan auditadas y la remisión conserva sus datos emitidos.

   Para corregir el ticket de planta en un viaje abierto, precargar folio `F-`, fecha, bruto, tara, descuentos y neto del propio registro. Pedir motivo. Al cambiar el neto se pierde la confirmación. El nuevo pesaje exige confirmar planta y volver a cotejar la recepción. Volver al mismo peso numérico después de una reconfirmación tampoco reactiva una recepción anterior. Con una factura de producto vigente, tramitar el ajuste en Cobranza.

6. **Determinar la merma y liquidar al chofer.** Usar el neto total confirmado de fábrica para calcular el flete. Las variedades se consultan en los tickets de origen. En **Gastos y chofer**, Administración o el Dueño registran anticipos y pagos, incluso después del cierre. Mostrar por separado lo pendiente de pagar y el excedente por recuperar. El flete completo entra una vez en el costo. Falta implementar la devolución del excedente o su aplicación a otro viaje del mismo chofer y negocio, con importe disponible, historial y referencias.

7. **Confirmar la venta con el correo de recepción.** Asociar cada renglón por cliente y remisión, guardar fecha de ingreso, entrada SAP, orden de compra, kilos netos e importe a facturar. El ticket y el correo deben confirmar **el mismo peso recibido**. Una discrepancia documental se aclara antes de confirmar el viaje. Una orden de compra o un correo puede agrupar varias entregas. Al confirmar el importe ya se puede mostrar el resultado económico con los costos registrados y señalar si hay gastos pendientes de captura. Usar la entrada SAP en el ámbito del cliente para detectar recepciones repetidas en reenvíos. En el caso de la remisión 46 repetida en los correos con la misma entrada SAP se conserva una sola recepción del cliente en el negocio.

8. **Facturar el producto y conciliar el cobro.** Usar neto de planta confirmado y precio definitivo por tonelada. En la primera recepción, la remisión estimada aporta el precio de referencia. Para una corrección, recuperar el precio de la recepción guardada. Administración o el Dueño confirman el precio y justifican los cambios respecto de la nota o una recepción anterior. Guardar el importe recalculado y conservar la estimación original. Está pendiente identificar en pantalla la fuente más reciente entre estimación y nota al iniciar la recepción, con vista previa y respaldo específico del cambio.

   En **Cobranza**, registrar UUID, fecha de emisión, fecha de envío, viajes del mismo cliente y retenciones por línea. La fecha de envío debe ser igual o posterior a la emisión. Cotejar el XML con la factura y los pesos de planta de todos sus viajes. El horario de recepción antes del mediodía corresponde al ejemplo de Sabormex. Cada cliente puede tener condiciones propias.

9. **Solicitar y cobrar el flete acordado con el cliente.** Calcular con las toneladas confirmadas en planta y su tarifa pactada. Con recepción vigente, registrar una remisión operativa de flete por uno o varios viajes del mismo cliente, separada de la venta de producto. Distinguir el importe de cada viaje del saldo agrupado. El tratamiento fiscal, emisor y Carta Porte están [pendientes de confirmación](#flete-por-cobrar-de-dos-viajes--pendiente-de-confirmación-con-el-contador).

10. **Consultar y cerrar.** Mostrar por viaje el plan y el resultado real, compras y gastos, flete pagado al chofer, saldo por cobrar de producto y saldo por cobrar de flete. El expediente recupera los datos guardados para ese viaje por cualquier persona autorizada que los haya capturado. Los encargados consultan únicamente los viajes asignados y los datos que su rol permite. Administración consulta el expediente completo de su negocio. La situación operativa, el resultado económico, la facturación y la cobranza deben poder avanzar en fechas distintas. Administración o el Dueño del mismo negocio pueden cerrar el viaje directamente, con o sin Encargado asignado. El cierre requiere entrega confirmada, flete al chofer calculado y que todos los gastos enviados estén aprobados. Los gastos pendientes de revisión o devueltos para corrección impiden el cierre. Si solo quedan borradores, **Entrega y cierre** lista los de Corte y Estiba de todo el viaje. Administración o el Dueño revisan la lista, confirman el descarte e indican el motivo obligatorio. Si la lista cambia, deben recargarla y confirmar la versión vigente. El descarte y el cierre se guardan juntos cuando se cumplen los demás requisitos. **Historial de borradores descartados** muestra los registros, el responsable, la fecha y el motivo según los permisos de consulta. Después del cierre pueden seguir pendientes la factura de piña, el flete por cobrar al cliente y los pagos al productor o al chofer. Mostrar **Operación cerrada** junto con los saldos separados por pagar y cobrar. Administración o el Dueño pueden registrar los pagos al productor o al chofer después del cierre. Cada pago reduce el saldo correspondiente y queda vinculado al viaje y a su remisión de compra cuando aplique. El viaje conserva su estado **Cerrado**. Solo Administración o el Dueño del mismo negocio pueden capturar un gasto después del cierre. Registrar fecha, concepto, beneficiario, importe y motivo obligatorio. Al aprobarse, el gasto actualiza el costo y la rentabilidad. El viaje sigue cerrado y su historial identifica la captura, la aprobación y el motivo.

### Remisiones históricas emitidas después del pesaje

Identificar como **Remisión histórica** la remisión de entrega que se emitió después del pesaje en planta con el flujo anterior. Conservar su folio, fecha, kilos, precio e importe consignados cuando estén disponibles, el documento original y sus vínculos con el viaje, el ticket de planta, la factura y los cobros. La identificación como histórica no modifica sus valores ni sus saldos.

La **Remisión estimada** del nuevo flujo documenta los kilos y el precio de salida. Después del pesaje, **Facturación y Cobranza** muestran los datos de la remisión vinculada como referencia y usan los kilos netos confirmados, el precio definitivo y el importe confirmado para facturar. Si ya existe una factura o un cobro asociado a una remisión histórica, conservar la asociación y mostrar los valores registrados.

### Acceso a las remisiones emitidas

Solo Administración o el Dueño del mismo negocio pueden consultar y descargar los documentos emitidos de compra y de entrega al cliente. NestJS verifica el negocio y el rol antes de devolver el documento o habilitar su descarga, también cuando se accede mediante un enlace directo. El Encargado y el Estibador pueden consultar los datos operativos que ya tienen autorizados en su expediente.

### Reemplazo de remisiones emitidas

Solo Administración o el Dueño pueden reemplazar una remisión de compra o de entrega de su negocio. La acción **Reemplazar remisión** muestra el documento vigente y solicita los datos corregidos y un motivo obligatorio. Aplicar a la nueva emisión las validaciones del tipo de remisión correspondiente. La remisión de entrega se puede reemplazar por este flujo hasta antes de vincularla a un CFDI. Una vez vinculada, conservar la remisión y el CFDI como respaldo de la operación y tramitar la corrección desde **Cobranza**, con motivo, responsable, fecha y referencia a los documentos originales.

El reemplazo genera una versión vinculada con actor, fecha, motivo y respaldo del documento anterior. La remisión estimada conserva folio, ticket principal, comprobantes, kilos y precio de salida. La remisión de compra individual toma el folio y los datos vigentes de su ticket confirmado. Solo las remisiones de compra agrupadas históricas emplean el sufijo de reemplazo `-R1`, `-R2` y sucesivos. El reintento idéntico recupera la misma operación. Una versión desactualizada o un error dejan vigente el documento anterior.

### Ajustes al saldo de una factura vinculada

En **Cobranza**, Administración o el Dueño indican fecha y motivo. Una aclaración conserva las líneas y el saldo. Para una sustitución o nota de crédito, registrar el UUID de respaldo, distinto del original, y los nuevos importes y retenciones por viaje. Cada línea debe pertenecer a la factura y aparecer una sola vez. La retención no puede exceder el importe. Una nota de crédito solo puede mantener o reducir el neto de cada línea. El ajuste actualiza la obligación de cobro y conserva el documento original, la venta operativa registrada en recepción, los pagos, el actor y la fecha. La carga del XML es una acción independiente.

Si el importe neto ajustado es menor que los pagos ya aplicados, la factura queda con saldo por cobrar de cero y el excedente se registra como saldo a favor del cliente en el mismo negocio. Administración o el Dueño pueden aplicarlo total o parcialmente a otra factura de piña o a una remisión de flete del mismo cliente y negocio, o registrar su devolución. Cada aplicación identifica el documento de destino. En una remisión de flete agrupada, aplicar el crédito una sola vez al encabezado. Disminuye el saldo por cobrar de la remisión y conserva el importe de flete de cada viaje para calcular su rentabilidad. En **Cobranza** del expediente, mostrar el importe de flete del viaje y, para Administración o el Dueño, un enlace a la remisión agrupada. El detalle de la remisión muestra el importe total, el crédito aplicado y el saldo por cobrar del grupo. Cada aplicación o devolución reduce el crédito disponible y conserva su vínculo con el ajuste y los pagos que lo originaron. En **Cobranza**, el apartado **Excedentes y saldos a favor** muestra la factura de origen, el importe disponible y las acciones **Aplicar** y **Registrar devolución** para Administración y el Dueño.

### Datos compartidos y permisos de captura

El expediente autorizado del viaje es la fuente para mostrar y precargar los datos guardados en los apartados que los necesitan. La estimación y la entrega reutilizan los acuerdos de apertura. Los gastos por ticket y las remisiones de compra reutilizan los tickets de finca. La remisión de entrega reúne los tickets de compra y la recepción precarga el folio de la remisión emitida. La factura usa el peso neto confirmado en el ticket de fábrica.

**Precarga de gastos y tickets.** Para una captura nueva, reutilizar el contexto autorizado del mismo viaje y, si se selecciona un **Folio de compra**, consultar únicamente los gastos asociados a ese folio. Los gastos generales se consultan por separado. Precargar el último beneficiario registrado en la asociación seleccionada y el origen si el rol puede usarlo. Si falta beneficiario, usar el valor predeterminado del expediente. Mantener los conceptos guardados visibles y habilitar la captura de los conceptos faltantes. Al cambiar de folio, las partidas sin guardar de la selección anterior se limpian para evitar registrarlas en otro ticket.

Al reabrir un ticket o borrador, recuperar los campos guardados del mismo registro, incluidos folio, finca, variedad o descripción de **Otra**, peso impreso y datos de pesaje. En una compra nueva, sugerir finca y variedad si se pueden identificar con el contexto del viaje. Capturar el peso de su propio comprobante y usar el folio de apertura solo para la primera captura. En **Continuar borrador** de Corte o Estiba, mostrar fecha, beneficiario y tarifa guardados y permitir actualizarlos en **Editar borrador** antes de vincular el folio y enviar a revisión.

**Precarga de fechas.** Al abrir cualquier formulario, cada campo de fecha muestra la fecha guardada para ese campo en el mismo registro o borrador, si existe. Si el campo aún carece de fecha, precargar la fecha actual del calendario de Ciudad de México. Aplicar la regla a cada campo por separado, incluso cuando un formulario tenga varias fechas. La precarga se muestra al abrir el formulario y se guarda al confirmar la captura. La edición sigue los permisos del rol.

El rol comercial describe al negocio que vende. Los roles de acceso son los indicados en la sección 2. NestJS y PostgreSQL aplican permisos por negocio, rol, estado y asignación. La API limita los campos devueltos y valida cada escritura con los permisos vigentes.

Al guardar una corrección se actualizan las vistas y los cálculos que dependen del dato vigente. Los documentos emitidos y las versiones históricas conservan sus valores. Al cambiar de viaje se carga su expediente. Al actualizar los datos se conservan los borradores abiertos y se solicita confirmación cuando volver o cambiar de viaje implica descartarlos.

### Cierre o reasignación del viaje

En **Cerrar operación**, Administración o el Dueño eligen **Cerrar** o **Reasignar como nueva solicitud**. **Cerrar** aplica las validaciones normales y deja el viaje **Cerrado**.

1. **Reasignar como nueva solicitud** requiere motivo y una persona activa del mismo negocio con rol Encargado o Estibador. El original debe estar abierto, sin remisiones, abonos al chofer ni líneas de cobro vigentes.
2. El viaje pasa a **Reasignado** y queda de solo lectura. Se crea una única solicitud vinculada en **Pendiente de corrección**. Un reintento recupera la solicitud existente.
3. El destinatario revisa la apertura precargada y reenvía. Al aprobar, el nuevo viaje recibe su propio folio. Los tickets, gastos y documentos del expediente original conservan sus vínculos y quedan fuera de la nueva operación.

### Aprobación y costos por ticket

En **Gastos y chofer → Capturar gasto**, elegir **Gasto general del viaje** o un **Folio de compra** del mismo viaje. El selector muestra folio, finca y kilos. Si el viaje tiene un solo ticket activo y ya cuenta con gastos, seleccionar su folio por defecto. Al elegir un folio, precargar sus conceptos, beneficiarios, fechas, cantidades, tarifas, importes y estados guardados para consulta. Habilitar la captura de los conceptos faltantes y usar el flujo de revisión o corrección para los registros existentes, según el rol. La asociación se aplica a todos los conceptos de la captura y se muestra en la tabla de gastos. La API verifica el permiso y que el ticket siga activo en ese viaje. Si falla un concepto, se revierte toda la captura.

El formulario precarga las tarifas sugeridas de Corte y Estiba al seleccionar un ticket. Los conceptos por tonelada se calculan con los kilos del ticket. Corte y Estiba pueden capturarse con el peso provisional y permanecen pendientes hasta que se confirme el peso. Al aprobarlos, el servidor recalcula el importe con el neto confirmado y la tarifa guardada. Si el peso cambia después de aprobar, el importe vigente se conserva hasta resolver la corrección con el nuevo peso confirmado. Canastos y Escalera usan cantidad por tarifa unitaria y pueden quedar vinculados al mismo folio. Los gastos generales usan sus importes capturados y permiten conceptos por unidad.

Al guardar un ticket nuevo de báscula de origen, ponitero registra **Corte** y **Estiba** en **Gastos y chofer** cuando existe una tarifa guardada para el concepto. El cálculo usa el neto del comprobante dividido entre 1,000 y multiplicado por la tarifa por tonelada, con redondeo a centavos. Si coinciden varias tarifas, se aplica la del viaje, luego la de la finca y luego la del productor. Si falta la tarifa de un concepto, queda por capturar. Los gastos automáticos quedan pendientes, con el beneficiario por asignar. Una persona autorizada debe indicar el beneficiario y confirmar el peso antes de aprobar. Si se continúa un borrador del mismo folio y concepto, este completa el gasto automático pendiente que sigue sin beneficiario. Guardar de nuevo el mismo ticket conserva sus gastos y evita duplicados.

Un ticket de finca puede respaldar corte, estiba, flete local, vaciado y pasaje. Cada Folio de compra admite un solo registro por concepto. Una captura repetida se rechaza y se debe revisar el registro existente, incluso si fue devuelto. Los gastos generales del viaje se registran aparte. Cada gasto conserva su beneficiario, tarifa e importe y se vincula al ticket cuando corresponda. El gasto de estiba corresponde a un único estibador por ticket. Conservar el ticket adjunto como evidencia.

Dentro de **Capturar gasto**, el Estibador con permiso de captura puede elegir **Guardar borrador de Corte o Estiba** con la tarifa por tonelada y el beneficiario mientras espera el ticket de origen. **Continuar borrador** recupera esos datos dentro de la misma sección. Al vincular el ticket al borrador, mostrar sus kilos netos y calcular el importe como kilos netos ÷ 1,000 × tarifa por tonelada, redondeado a centavos. Con el ticket vinculado y los datos completos se puede enviar el gasto a revisión. El borrador queda fuera del costo del viaje. Solo los gastos aprobados se incorporan al costo.

El Encargado asignado con **Revisar operaciones**, Administración o el Dueño pueden resolver un gasto pendiente. Después del cierre, solo Administración o el Dueño pueden revisar. Para corregir un aprobado o devuelto, Administración o el Dueño proponen el importe y estado destino con motivo. La propuesta se aprueba o rechaza en una segunda acción. Conservar el valor vigente hasta la aprobación y guardar ambos importes, fechas, responsables y motivos. La corrección de Corte o Estiba tras un cambio de peso requiere revisar la base confirmada y la tarifa del registro.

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

En **Gastos y chofer**, seleccionar entre 1 y 100 gastos pendientes distintos del mismo viaje. Mostrar beneficiario, concepto, fecha, folio cuando aplique, importe, total seleccionado y estado. Un Encargado asignado con revisión, Administración o el Dueño pueden aprobar el lote o devolverlo con un motivo común que queda visible en cada gasto. La propuesta de corrección se resuelve por separado. La bandeja global de revisión por viaje y la vista personal de devoluciones son mejoras de presentación pendientes.

NestJS valida el acceso al negocio, al viaje y a cada gasto. PostgreSQL aplica la aprobación o devolución del lote en una transacción y registra el actor, la fecha y, en una devolución, el motivo común para cada gasto. Si algún gasto cambió de estado o dejó de estar disponible, la API rechaza el lote completo y pide recargar la tabla.

### Cancelación operativa y de una compra

El Estibador asignado puede **Cancelar viaje** directamente, con motivo y confirmación, si el viaje está abierto, carece de remisiones de compra o entrega, todos sus gastos siguen pendientes y no hay abonos al chofer ni líneas de cobro vigentes. Si existe una remisión o un bloqueo que impide su cancelación directa, puede usar **Solicitar cancelación** con motivo. Solo puede existir una solicitud **Pendiente** por viaje. Si se rechaza, el viaje sigue abierto, el Estibador puede consultar el motivo y puede enviar otra solicitud con un nuevo motivo. El historial conserva cada decisión.

El Encargado asignado, Administración, el Dueño y el Superadministrador pueden resolver la solicitud desde **Solicitudes** o desde el expediente, o cancelar directamente con motivo y confirmación. El Encargado asignado puede hacerlo aun con una remisión emitida. Al aprobar o cancelar directamente, el viaje sale de los listados operativos, selectores, avisos y reporte de operación. Queda **Cancelado** en **Viajes → Historial de viajes** con fecha, motivo y responsable según permisos. Un enlace autorizado al viaje cancelado abre el expediente histórico. **Cobranza** conserva los saldos vigentes, identifica el estado y ofrece acceso al historial. Si hay remisiones, gastos revisados, pagos, cobros u otros movimientos vinculados que requieren resolución, se conservan y quedan **Pendientes de revisión**. Se permite consultarlos y se bloquean nuevos pagos y cobros hasta cerrar la revisión.

El Encargado asignado, Administración o el Dueño pueden completar la revisión y confirmar qué saldos siguen vigentes. Si el Encargado detecta una diferencia, puede documentarla y solicitar un ajuste. Administración o el Dueño aplican los ajustes con motivo y respaldo antes de cerrar la revisión. Cerrar la revisión habilita únicamente los pagos y cobros que sigan procediendo, según los permisos vigentes.

NestJS valida negocio, rol, asignación y estado del viaje en cada acción. La aprobación y la cancelación se guardan en una sola transacción. En resoluciones simultáneas se conserva la primera y se pide recargar. Si se cancela directamente con una solicitud pendiente, se cierra en esa misma transacción. Registrar solicitante, revisor, fechas, motivos y resultado de la revisión.

La cancelación de una compra conserva sus permisos vigentes y exige un motivo. Una compra cancelada se excluye de los pesos, el costo y la emisión. La API conserva su registro y motivo. Si el viaje ya tiene una remisión emitida, gastos revisados o movimientos de pago o cobro, aplicar el flujo de corrección administrativa. Un gasto vinculado al ticket, incluso pendiente o devuelto, impide cancelarlo. Revisar el comprobante mediante corrección administrativa. Al confirmar la cancelación del ticket, se libera su **Folio de compra** para una captura nueva. El historial distingue el ticket cancelado del activo y conserva su viaje, registro y motivo. Cancelar el viaje por sí solo mantiene ocupados los folios de sus tickets activos.

### Acuerdos y cancelación del viaje

Al cerrar el trato, conservar el precio de compra y la reserva pactada con cada productor. La remisión emitida conserva el precio de venta estimado. Si el cliente confirma un precio distinto para facturar la entrega, registrar el ajuste con su respaldo en el mismo expediente. Si se cancela el viaje para renegociar la operación, crear otro con sus propios acuerdos. El historial conserva el original y su vínculo con el nuevo.

En el flujo de cancelación por renegociación, Administración o el Dueño pueden trasladar un gasto aprobado o un abono al chofer total o parcialmente a un viaje del mismo negocio. Seleccionan el movimiento, el viaje destino abierto y el importe aprovechable. Un adelanto al chofer se traslada a un viaje del mismo chofer. El importe debe ser positivo y caber en el remanente del movimiento. El resto queda en el viaje original. El historial vincula ambos expedientes y cada importe se contabiliza una sola vez. Los datos del viaje cancelado pueden pasar al nuevo como referencia para el nuevo acuerdo. La reasignación desde **Cerrar operación** conserva sus movimientos como referencia de solo lectura.

## 4. Reglas de cálculo y control

### Unidades y fuentes de los importes

Los importes se expresan en MXN. La captura admite kilos con hasta tres decimales, tarifas por tonelada con hasta cuatro y dinero o tarifa por unidad con hasta dos. Una tonelada métrica equivale a 1,000 kg. En las fórmulas, `R(x)` significa `round(x::numeric, 2)` de PostgreSQL. Redondear el cargo de cada partida antes de sumar, conservar los kilos originales y evitar conversiones intermedias a toneladas redondeadas. El límite de presentación en pantalla nunca modifica la base. Un porcentaje con denominador cero queda pendiente.

| Regla | Datos y operación | Momento de uso |
|---|---|---|
| CAL-01 · Neto | `kg = bruto − tara − descuentos`. Sumar los descuentos de báscula expresados en kg. Neto estrictamente positivo. | En origen se admite solo el neto impreso o el desglose completo. En planta, para una salida estimada, exigir desglose y confirmar por separado. |
| CAL-02 · Inventario | `kg_capturados` suma el neto de compras activas. `kg_comprados` suma solo las confirmadas. `kg_pendientes_confirmar = kg_capturados − kg_comprados`. `kg_pendientes = máximo(0, kg_previstos − kg_capturados)`. | Un ticket provisional ocupa carga y queda pendiente de confirmar. Un ticket cancelado queda fuera de las cuatro cifras. Si falta la previsión, el faltante queda pendiente. |
| CAL-03 · Compra | `importe_estimado = R(kg × precio_sugerido / 1000)`. `importe = R(kg × tarifa / 1000)` usa el precio aprobado. | La sugerencia se conserva al guardar el ticket. El precio aprobado determina el compromiso. Si falta, el ticket tiene importe de compra pendiente. El pago exige remisión vigente. |
| CAL-04 · Gastos | Por tonelada, `R(kg del ticket × tarifa / 1000)`. Por unidad, `R(cantidad × tarifa_unitaria)`. En gastos generales de Corte o Estiba se usa el importe explícito. | La captura no genera costo aprobado. Para Corte y Estiba por folio, recalcular al aprobar con neto confirmado y tarifa guardada. Un ajuste posterior conserva el valor anterior hasta su resolución. |
| CAL-05 · Salida | Agrupar por variedad los kilos de los tickets confirmados. `importe de variedad = R(kg de variedad × tarifa de venta estimada / 1000)`. Sumar importes de las variedades. | El precio por kg del PDF conserva la precisión de la tarifa dividida entre 1,000. La emisión requiere que todos los tickets activos estén confirmados. El principal fija el folio de entrega. |
| CAL-06 · Diferencias | `diferencia_salida_planta = kg emitidos − kg de planta`. `merma_kg = kg_comprados − kg de planta`. `merma_pct = R(100 × merma_kg / kg_comprados)`. | Usar planta confirmada. Para merma exigir origen confirmado completo. Si falta una base, mostrar pendiente. Una diferencia negativa se revisa sin cambiar el signo. Los faltantes del plan se informan aparte. |
| CAL-07 · Venta y fletes | `venta_confirmada = R(kg de planta × precio_tonelada / 1000)`. `flete_chofer` y `flete_cliente` usan la misma fórmula con su propia tarifa. | El pesaje confirmado permite calcular fletes. Para reconocer la venta y presentar el flete al cliente en el reporte se exige recepción cotejada vigente. El flete al chofer entra completo al costo. |
| CAL-08 · Costo | `costo_ticket = importe + gastos aprobados del ticket`. `costo = costo_compra + gastos_aprobados + flete_chofer`. Los gastos incluyen los generales una vez, los vinculados una vez y el neto de traslados aprobados recibidos menos enviados. | El total conocido incluye los importes aprobados incluso si otro ticket sigue sin precio. Si falta precio o flete, señalar el faltante y tratar el resultado como parcial. No sumar nuevamente merma, reserva, abonos ni pagos. |
| CAL-09 · Resultado | `resultado_producto = venta_confirmada − costo`. `resultado_total = venta_confirmada + flete_cliente − costo`. Cada margen es `R(100 × resultado / ingreso correspondiente)`. | Con venta confirmada, antes o después del depósito. La base de producto es la venta bruta. La base total incluye además el flete al cliente. |
| CAL-10 · Chofer | `saldo_chofer = flete_chofer − abonos netos`. `por_pagar_chofer = máximo(saldo_chofer, 0)`. `por_recuperar_chofer = máximo(−saldo_chofer, 0)`. | Ambos saldos quedan pendientes sin peso confirmado de planta. Los abonos incluyen traslados recibidos y excluyen los enviados. |
| CAL-11 · Productor | Reconocido = pagos de la cadena de versiones + excedentes aplicados a la compra − aplicaciones y devoluciones desde esa compra. Por pagar = máximo(total vigente − reconocido, 0). Por recuperar = máximo(reconocido − total vigente, 0). | Calcular por documento vigente y ticket. Una sustitución conserva lo reconocido. En el reporte se añade el importe de compras con precio aprobado sin documento que las cubra. |
| CAL-12 · Cobranza | Por línea = importe vigente − retención documentada − aplicaciones vigentes a esa línea. Saldo del documento = suma de líneas − aplicaciones al encabezado + crédito de ese origen ya aplicado o devuelto. Disponible del fondo = ingreso − aplicaciones y devoluciones vigentes. | Un saldo negativo de documento representa crédito disponible. Una aplicación se descuenta una sola vez. Las reversiones operan sobre los movimientos enlazados. |
| CAL-13 · XML | Diferencia monetaria = `R(total XML − importe vinculado)` en MXN. Diferencia de peso = `kg XML − suma de kg de planta confirmados`. `KGM` vale 1 kg y `TNE` vale 1,000 kg por unidad. | Se coteja el documento completo. Cuando hay facturas vinculadas, prevalece su importe neto frente a otras evidencias. Sin unidad compatible o sin peso confirmado, queda pendiente el cotejo. |

### Variables del gasto y su efecto en el viaje

| Dato en `campo.gastos` | Regla de captura y control |
|---|---|
| `viaje` y `ticket` | El viaje es obligatorio. `ticket` vacío identifica un gasto general. Si tiene valor, identifica el comprobante activo de ese viaje por su ID. La pantalla usa el Folio de compra. |
| `concepto` | Por folio se admite una fila de cada concepto, incluso cuando el registro previo esté devuelto. Una misma captura tampoco admite repetir un concepto. Los gastos generales pueden repetirse en capturas diferentes. |
| `fecha`, `beneficiario` y `origen` | Conservar fecha y beneficiario propios del registro. Orígenes directo, mensaje, llamada o automático. Un automático sin beneficiario exige asignarlo antes de aprobar. |
| `tarifa` | MXN/t para Corte, Estiba, flete local, vaciado o pasaje por peso. La sugerencia se elige por concepto con prioridad viaje, finca y productor. Solo Corte y Estiba se generan al guardar el ticket, con importe positivo. |
| `cantidad` y `tarifa_unitaria` | Cantidad entera positiva y MXN por unidad. Incluye Canastos, Escalera, flete local o pasaje por unidad, mandados, combustible propio, agua, lonches y otro. Elegir una sola base de cálculo por partida. |
| `importe` y `estado` | Separar pendiente, aprobado y devuelto. Solo el aprobado integra el costo. La aprobación autoriza el gasto y por sí sola no acredita una salida de efectivo. |
| `motivo`, `motivo_resolucion` y `requiere_revision_ticket` | Conservar la causa de ajuste o devolución. Un cambio de kilos marca los gastos vinculados para revisión. Las propuestas se conservan en `campo.correcciones_gasto`. |

**Ejemplo de control de avisos.** Para 7,500 kg, Corte a $180/t produce $1,350 y Estiba a $120/t produce $900. Siete canastos a $30 suman $210 y dos escaleras a $25 suman $50. Si todo está aprobado, el costo por gastos es $2,510. El aviso de Corte y Canastos muestra $1,560. Si Corte sigue pendiente, el costo aprobado baja a $1,160 y el aviso a $210. La consulta de un segundo folio conserva sus propios conceptos.

### Simulación de ofertas

1. Sumar los kilos de tickets activos y las partidas propuestas. Restar esta suma del objetivo para mostrar lo pendiente, con mínimo cero. La igualdad exacta habilita guardar. Un exceso tampoco permite guardar.
2. Calcular `kg_recibidos = (kg registrados + kg propuestos) × (1 − merma porcentual / 100)`. La simulación parcial usa la carga incluida. Aplicar el precio estimado y las dos tarifas de flete a ese peso, con redondeo independiente.
3. Sumar el importe aprobado o, si falta, el estimado del mismo ticket. Sumar `R(kg × tarifa / 1000)` por propuesta, gastos comunes, gastos específicos de las ofertas y flete del chofer. Los gastos del escenario son entradas del plan. Los gastos reales aprobados se integran al expediente por CAL-08.
4. Ingreso estimado = venta estimada de producto + flete al cliente. Utilidad estimada = ingreso estimado − costo estimado − reserva. Margen = `R(100 × utilidad estimada / ingreso estimado)`. Un escenario sin ingresos muestra el margen pendiente.
5. La comparación de ofertas muestra el porcentaje obtenido. Los campos históricos `tope_comercial` y `tope_conservador` calculan una referencia con meta del 30 % y, en el segundo, descuentan la reserva. Esa meta queda fuera del costo, la reserva y el margen del simulador actual.

### Reserva estimada del 1.25% y retención registrada

En los comprobantes de piña revisados de Sabormex se observó una retención de 1.25 % sobre producto e IVA a tasa 0 %. El ejemplo describe esos comprobantes. La retención real se captura de cada factura. La reserva comercial de ponitero se limita al producto y excluye el flete del cliente.

Reserva de la simulación = `R(venta estimada de piña × 0.0125)`. La sugerencia por productor usa la reserva de la primera estimación. Ordenar por productor, sumar kilos activos por productor y restar dos valores acumulados redondeados, `R(reserva × kg acumulados / kg totales) − R(reserva × kg previos / kg totales)`. Esto distribuye los centavos sin alterar la suma. De $1,250 corresponden $750 y $500 a 12 t y 8 t. La reserva pactada se conserva por ticket. La obligación al productor se obtiene del precio aprobado. La retención real disminuye el saldo del cliente una sola vez.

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

Administración y el Dueño registran el depósito con cliente, fecha, importe y referencia bancaria. La referencia activa se controla por negocio y cliente. Un depósito nuevo queda **Pendiente de aplicar**. La aplicación indica importes por viaje, tanto en producto como en flete. No puede preceder al ingreso ni a la emisión, superar el disponible, el saldo del documento o el de una línea, ni repetir un viaje en la misma aplicación. Un sobrante queda disponible. Los comprobantes de cobro se vinculan a los movimientos correspondientes.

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
| Conciliar un depósito identificado para flete | $30,000.00 | Para probar el registro operativo con desglose autorizado, aplicar $10,000 al viaje 1 y $20,000 al viaje 2. El saldo del documento y el disponible del depósito quedan en $0.00. El adelanto se mantiene en el encabezado. Este desglose es un supuesto de prueba pendiente de confirmación. |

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
| Resultado con flete por cobrar | **$3,363 (1.91%)** | Usando las cifras provisionales y los gastos identificados. La pérdida con la sola venta de producto es de $15,031. |

La segunda hoja del cuaderno es un ejercicio independiente de captura manual. No se dispone del correo ni de la factura de ese viaje. El caso Sabormex de la remisión 00057, el ticket 28983 y el CFDI de junio se documenta por separado.

### Caso documental de Sabormex

El correo agrupa las remisiones 42 y 43, por $168,714 y $153,582. El CFDI suma $322,296 por 41,320 kg, registra $4,028.70 de ISR retenido y arroja $318,267.30 netos por conciliar. El total del CFDI sirve para conciliar el depósito. El subtotal alimenta la rentabilidad y cada viaje conserva su importe.

## 6. Modelo de datos y trazabilidad

La identidad de una operación incluye su negocio y su registro interno. El folio impreso facilita localizar el documento. Los vínculos entre viajes, tickets, versiones y pagos se mantienen por identificador. Las [migraciones de PostgreSQL](../supabase/migrations) definen el esquema `campo`. La [API NestJS](../api/src) valida la sesión y la pertenencia antes de ejecutar las operaciones.

| Dominio | Registros principales | Invariante |
|---|---|---|
| Identidad y acceso | `businesses`, `members`, `platform_admins`, `solicitudes_acceso`, `assignments` | Un titular por negocio vigente. Un rol por membresía y permisos efectivos al consultar o escribir. |
| Solicitud y viaje | `trip_requests`, `trips`, `planes` | La aprobación crea un viaje. Una reasignación conserva el origen. La estimación guarda versiones. |
| Catálogos | `catalogo_operativo`, `fichas_facturacion` | La finca identifica al productor en el alta. Cada negocio mantiene sus propios emisores y clientes. |
| Compra | `compras`, `documentos_compra`, `pagos_productor`, `saldos_productor` | El ticket es la unidad de emisión y pago. `remisiones_compra` conserva el agrupamiento y el sufijo histórico. |
| Gastos y avisos | `tarifas_gasto`, `borradores_gasto`, `gastos`, `correcciones_gasto`, `reportes_gastos_compra`, `avisos_gastos_compra` | Una fila por concepto y ticket. Los avisos referencian los datos del viaje sin generar gastos nuevos. |
| Entrega | `borradores_remision`, `remisiones_entrega`, `tickets_remision_entrega`, `remisiones_entrega_historial` | Una emisión vigente por viaje con copia de datos, comprobantes y PDF. El reemplazo conserva el historial. |
| Recepción | `tickets_fabrica`, `recepciones` | En la salida estimada, el neto del correo debe coincidir con planta y su validación debe corresponder a la confirmación vigente. |
| Viaje y liquidación | `abonos_chofer`, `solicitudes_cancelacion`, `traslados_viaje`, `resumen_traslados_viaje` | El abono modifica el saldo. Un traslado afecta a origen y destino en la misma operación. |
| Cobranza | `documentos_cobro`, `lineas_cobro`, `fondos_cliente`, `movimientos_cobro`, `ajustes_cobranza` | Producto y flete se concilian por separado. La factura vigente conserva sus aplicaciones y ajustes. |
| Excedentes | `creditos_cliente`, `excedentes_productor` | Mismo tercero y negocio. Evitar que la aplicación o devolución excedan el disponible. |
| Saldos | `saldos_linea_cobro`, `saldos_documento_cobro`, `saldos_fondo_cliente` | Separar saldo del viaje, importe pendiente del documento y dinero del fondo aún disponible. |
| Respaldo | `audit`, `evidencias_operativas`, `xml_fiscal`, `vinculos_xml_fiscal` | Conservar archivos y referencias de la operación. Restringir por negocio y las intervenciones de soporte por rol. |

Las correcciones y reversiones conservan la operación anterior. Guardar en una sola transacción las acciones que afecten a varios registros. Ante una versión desactualizada, solicitar recarga antes de confirmar. Un reintento identificado de una captura ya procesada devuelve la operación existente.

## 7. Módulo fiscal para México

El alcance actual es la custodia y conciliación asistida de documentos. Una remisión registra datos comerciales. El XML y los pagos aportan evidencia para la revisión contable. La tabla siguiente reúne posibles ampliaciones que deben confirmarse con el contador antes de implementarlas.

| Componente | Alcance por confirmar o ampliar |
|---|---|
| **CFDI de ingresos** | Importar XML timbrado de la venta emitida por el SAT o un PAC, identificar UUID, emisor, receptor, fecha, conceptos, subtotal, impuestos, total, método y forma de pago. Relacionar el CFDI con uno o varios viajes. Confirmar con el contador el documento fiscal aplicable al flete que cobra el comercializador y cuándo debe emitirse. |
| **CFDI de egresos, ajustes y cancelaciones** | Vincular notas de crédito, sustituciones, CFDI relacionados y estado de cancelación. Recalcular saldos por ajuste registrado, preservando los documentos originales y sus relaciones. |
| **CFDI recibidos y gastos deducibles** | Adjuntar XML y comprobante de pago a compra, flete o gasto. Revisar RFC, vigencia, concepto, requisitos del medio de pago y relación con la actividad. Clasificar como pendiente, elegible, parcial o no deducible con justificación. Un gasto sin CFDI sigue formando parte del costo operativo registrado. Revisar con el contador el esquema aplicable a compras a productores y los requisitos específicos de combustible. |
| **Pagos y complementos** | Conciliar depósitos con los CFDI y las asignaciones por viaje. Cuando corresponda por método de pago y reglas aplicables, vincular CFDI de recepción de pagos y saldos por documento. Registrar pagos parciales, agrupados y fechas efectivas. |
| **IVA** | Guardar por concepto objeto de impuesto, base, tasa, traslado, retención y monto acreditable. Distinguir tasa 0%, exento y fuera del objeto según corresponda. Configurar y validar por separado el tratamiento de la piña y del flete, así como el periodo de cobro o pago que corresponda. |
| **ISR** | Clasificar ingresos, deducciones, retenciones y diferencias fiscales por periodo, según régimen, tipo de contribuyente y reglas vigentes. Generar un concentrado conciliable para revisión contable. |
| **Traslado y Carta Porte** | Vincular remisión, vehículo, operador, ruta y prestador. Validar si procede el complemento Carta Porte y quién lo emite según el servicio y el trayecto. |
| **Validación y custodia** | Conservar XML original y PDF si existe. Controlar UUID duplicados, verificar estatus ante el SAT y restringir el acceso. Si se autoriza timbrado integrado después, proteger certificados y credenciales fuera de la base operativa y auditar cada emisión. |

**Alcance implementado.** Carga y custodia del XML, detección de UUID duplicado por negocio, vínculos a registros, cotejo de importes y verificación de peso en facturas de producto. El timbrado integrado, la consulta automatizada de estatus, la exportación de conciliaciones fiscales y las determinaciones fiscales quedan pendientes. La anulación de un registro interno mantiene intacto el XML original.

Consultar para esa etapa las referencias oficiales del [SAT](https://www.sat.gob.mx/), [Código Fiscal de la Federación](https://www.diputados.gob.mx/LeyesBiblio/pdf/CFF.pdf), [Ley del IVA](https://www.diputados.gob.mx/LeyesBiblio/pdf/LIVA.pdf), [Ley del ISR](https://www.diputados.gob.mx/LeyesBiblio/pdf/LISR.pdf).

## 8. Módulos y criterios de aceptación

| Módulo | Prueba de aceptación |
|---|---|
| Negocios, roles y viajes asignados | Solo el Superadministrador aprueba, suspende o restaura un negocio. Solo el titular o Superadministración lo eliminan. Una persona operativa con permiso puede solicitar viaje aunque aún no tenga asignaciones. Un Encargado habilitado atiende solicitudes propias de su supervisión o sin responsable. La aprobación asigna al solicitante. Ninguna acción ordinaria concede acceso a otro negocio. |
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
- Con más de 20 empleados, la tabla pagina desde la base y conserva la selección entre páginas. El alta y los permisos se editan en la tabla. La confirmación de bajas identifica a las personas seleccionadas. Un usuario de otro negocio queda excluido. Una baja múltiple con una fila no autorizada conserva todas las membresías y asignaciones.
- Guardar la primera estimación muestra los resultados del viaje. Modificarla precarga la última versión, muestra los resultados recalculados al guardar y conserva las versiones anteriores. El expediente recupera las capturas previas de otras personas autorizadas según los permisos del lector.
- Una remisión emitida después del pesaje en el flujo anterior se muestra como **Remisión histórica**. El expediente conserva su folio, datos y vínculos de facturación y cobro. Una remisión nueva muestra sus valores estimados de salida y Facturación usa los datos definitivos confirmados después del pesaje.
- La remisión de entrega se emite antes de contar con el ticket de fábrica y conserva los kilos estimados por variedad y el precio estimado. Dos intentos simultáneos sobre el mismo viaje conservan una sola emisión con el folio de origen seleccionado.
- Un depósito se puede registrar con cliente, fecha, importe y referencia bancaria, con evidencia opcional asociada a los movimientos de aplicación. Dos altas simultáneas con la misma referencia para el mismo cliente y negocio generan un solo depósito activo.
- Un depósito registrado por $10,000 con $6,000 aplicados requiere revertir esa aplicación antes de anularlo. Tras registrar el importe correcto de $7,000 y aplicar $6,000 al viaje, quedan $1,000 disponibles. El historial conserva la captura original, la reversión, la anulación y el nuevo registro.
- Si un pago de $10,000 genera un crédito de $1,000 después de ajustar la factura a $9,000 y ese crédito ya se aplicó a otra factura, la API bloquea la reversión del pago original y muestra la aplicación dependiente. Al revertir primero esa aplicación, se puede revertir el pago y recalcular los saldos.
- Al revertir una aplicación de $1,000 al viaje equivocado, ese viaje recupera $1,000 de saldo por cobrar y el depósito vuelve a tener $1,000 disponibles. El historial conserva ambos movimientos. Un segundo intento sobre la misma aplicación deja los saldos intactos.
- Si una factura pagada por $10,000 se ajusta a $9,000, queda liquidada y genera $1,000 a favor del cliente. En **Saldos a favor** se muestra la factura de origen y el crédito disponible. Si se aplican $600 a otro cobro del mismo cliente, la lista muestra $400 disponibles. La API permite aplicarlo a una factura de piña o a una remisión de flete del mismo cliente y negocio, y rechaza aplicaciones que excedan el saldo disponible.
- Una remisión de flete de $30,000 que agrupa tres viajes queda con $29,000 por cobrar al aplicar $1,000 de saldo a favor. El crédito se descuenta una sola vez del total y los importes de flete de los tres viajes se conservan. Cada expediente muestra su propio importe de flete y el enlace a la remisión. Los $29,000 se muestran como saldo de la remisión agrupada.
- En **Cobranza**, una aclaración conserva el saldo. Una corrección de importe actualiza el saldo al registrar el UUID de respaldo y los importes corregidos. Conserva las aplicaciones de depósitos y el historial de la factura original.
- Si la remisión de entrega ya respalda un CFDI vinculado, la API bloquea su reemplazo directo. Administración o el Dueño registran la corrección en **Cobranza** y pueden consultar los documentos que respaldaron la factura original.
- Al reemplazar una remisión, Administración o el Dueño registran un motivo. La nueva versión queda vigente con el folio del comprobante. El PDF anterior conserva su folio y contenido y aparece como **Reemplazado**. Si se reintenta la acción, se recupera el mismo reemplazo.
- Administración y el Dueño pueden consultar y descargar las remisiones emitidas de su negocio. La API rechaza el acceso al documento completo para Estibadores, Encargados y usuarios de otro negocio, incluso mediante un enlace directo.
- En QA-00057, 19,000 kg son la previsión. Con 18,925 kg confirmados y emitidos, y 18,430 kg recibidos, faltaron 75 kg para cubrir el plan y la merma fue de 495 kg (2.62 %). En un caso distinto, si una corrección posterior deja 19,000 kg comprados y reconfirmados, la salida emitida sigue en 18,925 kg. La diferencia documental sigue en 495 kg y la merma real pasa a 570 kg (3.00 %).
- Si se corrige un ticket confirmado de 7,500 a 7,450 kg, queda **Pendiente de confirmar**. La remisión ya emitida conserva 7,500 kg en su PDF y el expediente muestra la diferencia. Al confirmar los 7,450 kg, se pueden usar en el reemplazo de la remisión de compra. La remisión estimada de entrega conserva sus kilos de salida.
- El Estibador asignado con permiso puede capturar un ticket de origen. El Encargado asignado con permiso de revisión, Administración o el Dueño pueden confirmar sus kilos. Si falta el Encargado, Administración o el Dueño pueden hacerlo. Los kilos quedan disponibles para la remisión estimada después de la confirmación.
- Con los tickets de origen confirmados y el precio estimado de venta capturado, Administración o el Dueño pueden emitir la remisión estimada al cliente aunque haya un precio de compra pendiente. La API rechaza la emisión por el Encargado o el Estibador, incluso si están asignados al viaje. Solo queda pendiente la remisión de compra del ticket que carece de precio aprobado.
- Solo Administración o el Dueño del mismo negocio pueden adjuntar el ticket de báscula en planta, capturar sus datos y, en una acción separada, confirmar el peso neto. Guardar el ticket deja el peso pendiente de confirmación para facturar. La API rechaza estas acciones para el Estibador y el Encargado, aun si están asignados al viaje.
- Al confirmar planta, **Entrega y cierre** permite confirmar la venta en MXN/t con los kilos de recepción. **Cobranza** utiliza los valores confirmados. Una corrección recupera el precio definitivo guardado.
- **Ampliación pendiente de la precarga.** Si una estimación indica $7,200/t y luego se emite una nota a $7,150/t, identificar la nota como fuente. Permitir cambiar a $6,850/t con motivo y respaldo. Si la última estimación es posterior a la nota, identificar la estimación como fuente inicial. Preservar los valores emitidos y cualquier precio ya confirmado.
- Corregir el neto de planta antes de registrar una factura requiere motivo, nueva confirmación del peso y nueva recepción. El resultado anterior queda fuera de la venta vigente. Con factura activa la corrección se tramita en Cobranza.
- La diferencia entre los kilos estimados de la remisión y el neto recibido se muestra en el expediente. Cuando la factura agrupa viajes, sus kilos deben coincidir con la suma de sus tickets de entrega. La API excluye a usuarios de otro negocio.

### Criterios de aceptación para compras desde Viajes y cancelación del viaje

- **Comprar a productores** abre el selector desde la lista de Viajes. Si el expediente ya está abierto, lleva a Compras de ese viaje.
- Un Estibador asignado puede cancelar directamente un viaje abierto sin remisiones si pasa los demás controles. Con una remisión emitida, solo puede solicitar la cancelación. La API rechaza el acceso ajeno al negocio y las solicitudes pendientes duplicadas.
- Rechazar una solicitud mantiene el viaje abierto y permite otra con un nuevo motivo. Aprobarla cancela el viaje y conserva sus documentos y movimientos pendientes de revisión. Un Encargado sin asignación queda fuera de la revisión.
- El Encargado asignado puede cancelar directamente un viaje con remisión. Dos resoluciones simultáneas producen una sola decisión y la cancelación directa cierra la solicitud que esté pendiente.
- Consultar un viaje cancelado con movimientos pendientes conserva sus documentos y saldos. La API bloquea nuevos pagos o cobros hasta que el Encargado asignado, Administración o el Dueño confirme los saldos. Si el Encargado solicita un ajuste, Administración o el Dueño lo aplica con respaldo antes del cierre.

### Criterios de aceptación para la planeación de compra

- La simulación precarga los acuerdos del viaje. Cambiar la merma, el precio de compra o los gastos y volver a simular actualiza la utilidad y el margen después de la reserva.
- Las dos ofertas del ejemplo de diciembre muestran $15,104.62 y 11.14%. Al comparar una opción mixta, se incluyen sus gastos aplicables y los gastos comunes se cuentan una sola vez.
- Un ticket de 1,000 kg con precio sugerido de $4,800/t y sin precio aprobado aporta $4,800 a la simulación. Si luego se aprueban $5,000/t, la siguiente simulación toma $5,000 y el ticket conserva su estimación original. Sin ambos precios, se identifica el folio pendiente y se evita guardar un escenario con costo omitido. La primera versión sigue siendo la referencia de la reserva.
- Administración y el Dueño pueden comparar y guardar ofertas. Los participantes operativos conservan sus permisos sobre las capturas del viaje asignado.

### Criterios de aceptación para el Folio de compra, las remisiones y los datos compartidos

- Un formulario nuevo muestra la fecha actual en cada campo de fecha vacío. Al reabrir un registro o borrador, cada campo conserva su fecha guardada. Si un formulario tiene una fecha guardada y otra vacía, muestra la guardada en el primer campo y la fecha actual en el segundo.
- Cada ticket del mismo productor tiene una remisión individual y un saldo propio. Las remisiones históricas agrupadas conservan su folio, sus tickets, sus pagos y su saldo.
- Dos aperturas simultáneas reciben folios de viaje distintos. Dos solicitudes de emisión del mismo ticket recuperan la misma remisión individual.
- Al reasignar un viaje, el original conserva sus folios y el nuevo obtiene su propio consecutivo al aprobarse.
- En el navegador, los apartados precargan los datos del viaje, muestran los cambios al guardar y conservan el borrador al volver entre pasos. Con Supabase local y cuentas de demostración se verifica que administración puede consultar y editar según sus permisos, que un encargado asignado ve y modifica solo los datos autorizados y que un usuario de otro negocio queda excluido. La implementación se comprueba con `npm run build` desde la raíz.

- Capturar `731` o `C-731` guarda `C-731`. Un segundo ticket activo con ese folio se rechaza en el mismo viaje y en cualquier otro viaje del negocio. Si llegan dos capturas simultáneas, solo una se guarda. El ticket original puede conservar su folio al editarse y otro negocio puede usar ese mismo valor. Al cancelar el ticket, el folio queda disponible para otro viaje y el anterior sigue como **Cancelado**. Una cancelación rechazada mantiene ocupado el folio.

### Criterios de aceptación para la pantalla de compras

- Al guardar un ticket, el Encargado y los Estibadores asignados reciben el aviso de Corte y Canastos. Un gasto general aparece una sola vez. El total a pagar excluye gastos pendientes de aprobación y el mismo guardado reintentado deja un solo aviso por destinatario.
- **Agregar ticket** desde un grupo precarga el contexto del productor. Guardar aumenta los kilos capturados y por confirmar. Confirmar el peso suma esos kilos a los confirmados sin volver a sumarlos a los capturados.
- Al retomar un ticket con datos guardados, el formulario muestra el productor, el **Folio de compra**, la finca, la variedad y el peso en kg. Si la variedad es personalizada, muestra **Otra** con su descripción. Al iniciar otro ticket, su folio y peso quedan disponibles para captura hasta contar con los datos de ese comprobante.
- Al abrir un ticket se muestran los datos guardados. Administración puede corregir el peso de un ticket de un viaje abierto con motivo. El cambio actualiza los totales, conserva los vínculos y señala los gastos asociados que requieren revisión. La API rechaza duplicados del **Folio de compra** en el negocio, ediciones desactualizadas e intentos fuera del negocio o del estado permitido.
- Si se pagaron $48,000 y la remisión de reemplazo queda en $46,000, la pantalla muestra $0 por pagar y $2,000 por recuperar. Si se aplican $1,200 a otra compra del mismo productor y negocio, quedan $800 disponibles. El historial conserva el origen y el destino de la aplicación.
- Si una remisión de compra de $48,000 con $20,000 pagados se reemplaza por una de $46,000, la remisión vigente muestra $26,000 pendientes. El historial conserva el pago de $20,000 asociado al **Folio de remisión de compra** original.
- Desde una remisión de compra de $48,000, Administración o el Dueño registran un pago de $20,000 con fecha y referencia. La pantalla muestra $20,000 pagados y $28,000 pendientes. El costo de compra conserva los $48,000 y el pago queda vinculado a la remisión.
- El Estibador asignado con permiso guarda los datos del ticket. El Encargado del viaje con revisión puede sugerir y aprobar el precio. Administración y el Dueño del mismo negocio también pueden aprobarlo. La remisión de compra utiliza el precio aprobado y el expediente conserva el registro de aprobación. Solo Administración o el Dueño del mismo negocio pueden emitirla. La API rechaza la emisión por el Encargado y el Estibador.
- Un Encargado asignado con permiso abre **Capturar gasto** desde el ticket y consulta los campos autorizados. Los importes aprobados de compra y la corrección quedan restringidos. Un Encargado sin asignación al viaje queda excluido.

### Criterios de aceptación para solicitudes y reasignación

- La edición administrativa se refleja en los datos que consulta el encargado después de aprobar o devolver la solicitud. La devolución muestra el motivo y permite corregir y reenviar. La cancelación muestra el motivo y bloquea nuevas acciones sobre la solicitud.
- Un usuario de otro negocio queda excluido. Una revisión desactualizada exige recargar. Dos aprobaciones simultáneas crean un solo viaje. Se conserva la asignación del solicitante y se agrega el Encargado seleccionado si corresponde.
- La API rechaza reasignar un viaje cerrado o un viaje con una remisión emitida, un CFDI vinculado o un pago o cobro aplicado. La pantalla muestra la causa del bloqueo y conserva el expediente.
- Una reasignación válida antes de emitir remisiones, registrar cobros o abonar al chofer marca el original como **Reasignado** y genera una sola solicitud **Pendiente de corrección**, incluso si se reintenta la acción.
- El responsable elegido, Encargado o Estibador activo del negocio, edita la apertura precargada y reenvía. Al aprobar se genera otro viaje sin copiar movimientos del original.

### Escenarios de aceptación de las reglas operativas

- Al registrar un nombre que ya existe con distintas mayúsculas o espacios sobrantes, la aplicación muestra las opciones para continuar sin duplicar el negocio. Solo una persona con acceso puede abrir el negocio existente desde ese aviso.
- En un flujo de varios pasos, **Volver** recupera la pantalla previa y conserva la captura. Si salir descarta datos sin guardar, la persona puede cancelar la salida y seguir editando.

- Un viaje con dos productores reparte $1,250 de reserva en $750 y $500 para compras de 12 t y 8 t, con independencia del CFDI. Una merma de 500 kg reduce la venta y conserva el peso comprado.

- Un viaje cancelado registra el corte como pérdida y traslada el adelanto al nuevo viaje. Cada importe cuenta una vez.

- Un adelanto de cliente conserva saldo entre temporadas, admite devolución y se aplica a una remisión agrupada de flete sin prorratear el descuento entre viajes.

- Dos negocios aprobados conservan datos separados. El superadministrador puede intervenir para dar soporte y su acción queda auditada.

- Si se adelantaron $20,000 y el flete final es $18,000, mostrar $0 por pagar y $2,000 por recuperar. El costo sigue en $18,000. Queda pendiente registrar la devolución o aplicar el excedente a otro viaje del mismo chofer y negocio.
- En **Flete del chofer**, un cargo de $20,000 y adelantos de $16,000 dejan $4,000 pendientes. Al registrar ese pago final, el saldo queda en $0 y el costo del flete sigue siendo $20,000.
- Un viaje que cumple los requisitos de cierre puede quedar **Cerrado** con $28,000 por pagar al productor y $4,000 por pagar al chofer. Ambos saldos se muestran por separado. Si Administración o el Dueño registra un pago de $4,000 al chofer, su saldo se liquida y el viaje sigue cerrado.
- Con la entrega confirmada, el flete calculado y los gastos resueltos, Administración o el Dueño pueden cerrar directamente un viaje con o sin Encargado asignado. Un gasto pendiente de revisión o devuelto impide el cierre. Si solo quedan borradores, Administración o el Dueño pueden descartarlos con motivo y cerrar el viaje. El expediente conserva el descarte y esos importes quedan fuera del costo.
- Ante una propuesta de corregir un gasto aprobado de $500 a $550, se conservan $500 en el costo hasta aprobar la diferencia de $50. La aprobación sustituye el importe por $550. El rechazo conserva $500. El historial registra importes, motivo y revisión.
- Si hay otro revisor activo con permiso sobre el viaje, la API rechaza que el autor apruebe su propio gasto. Si el autor es el único revisor autorizado, puede aprobarlo con motivo e historial. En una aprobación por lote, cada gasto debe cumplir esta regla.
- El revisor puede seleccionar y aprobar o devolver varios gastos pendientes de un mismo viaje. La devolución requiere un motivo común que el Estibador puede consultar en cada gasto. Una selección con gastos de distintos viajes se rechaza. Si una fila ya fue resuelta por otra persona, el lote queda intacto.
- El Encargado del viaje con revisión, Administración o el Dueño pueden aprobar o devolver con motivo un gasto del Estibador. Sin Encargado asignado, lo resuelve Administración o el Dueño. Un Encargado sin asignación al viaje queda excluido de esa revisión.
- El Estibador puede guardar Corte o Estiba como borrador mientras falta el ticket. Al vincular uno del mismo viaje de 7,500 kg, una tarifa de $180 por tonelada calcula $1,350.00 de Corte. El gasto se puede enviar a revisión y se incorpora al costo al aprobarlo.
- Dos tickets de un productor con variedades o precios diferentes generan dos remisiones individuales y dos saldos. Cada ticket admite una Estiba y un Corte. Se rechaza la segunda Estiba del mismo ticket.

- En el alta directa y en la solicitud de viaje se requieren chofer, placas y tipo de vehículo según los requisitos de apertura. La cantidad de canastos es opcional al solicitar, abrir o completar los datos del vehículo. Al capturar un gasto de Canastos, la cantidad es obligatoria. Si el vehículo ya tiene una cantidad registrada, se precarga y puede ajustarse al cobro real. Se debe elegir un tipo de vehículo de la lista: Torton, Rabón, Camioneta o Jaula. La tara puede quedar vacía y, si se captura, se conserva en kg.

- Un Estibador con permiso y sin viajes asignados envía una solicitud. Si el Estibador elige a un Encargado activo con revisión, este puede revisar y aprobar la solicitud. Si queda sin Encargado, un Encargado autorizado puede tomarla o editarla y aprobarla. Administración o el Dueño también pueden tramitarla. Un Encargado ajeno a la solicitud y un usuario de otro negocio quedan excluidos. Administración o el Dueño pueden devolverla con motivo. El estibador la corrige y, al aprobarla, se crea un solo viaje asignado al solicitante.

- El gasto pendiente se excluye del margen y bloquea el cierre operativo. Tras cerrar con cobros pendientes, Administración o el Dueño pueden registrar cobros y capturar un gasto posterior con fecha, concepto, beneficiario, importe y motivo. El gasto modifica la rentabilidad al aprobarse y el viaje sigue cerrado.

### Escenario integral para validar el flujo y el diseño

Usar un viaje de prueba **QA-00057**. Los importes y pesos reproducen los documentos de Sabormex. `00057` identifica la nota histórica y `28983` el ticket de planta. Los productores, la división de los tickets, las tarifas de gastos y flete y los pagos son sintéticos. Para una emisión nueva se usa `C-QA-A1`, el Folio de compra principal. En las pruebas repetibles se añade un identificador de corrida para evitar conflictos.

**Preparación.** Crear un negocio de prueba con cuatro cuentas independientes para el Estibador, el Encargado, Administración y el Dueño. Usar una cuenta de Administración de otro negocio para probar el aislamiento. El Estibador envía la solicitud y elige al Encargado del mismo negocio. El Encargado la aprueba una vez. Abrir el expediente del viaje resultante y conservar su enlace para las pruebas de permisos y navegación.

| Dato de prueba | Valor |
|---|---|
| Cliente y carga prevista | Sabormex, 19,000 kg. Sugerencia de compra de $4,800/t. Flete al cliente de $0/t. |
| Productor A | Finca 1, `C-QA-A1`, 8,745 kg de Cayena Lisa (Otra con descripción). Finca 2, `C-QA-A2`, 1,255 kg de MD2. Aprobar $5,000/t en ambos. |
| Productor B | Finca 3, `C-QA-B`, 8,925 kg de MD2, con $4,800/t sugeridos y pendientes de aprobación al emitir la remisión estimada. |
| Venta estimada | $7.20/kg ($7,200/t) |
| Ticket de planta 28983 | Bruto 31,860 kg, tara 13,430 kg, descuentos 0 kg, neto 18,430 kg |
| Venta definitiva y CFDI | $6.85/kg ($6,850/t), subtotal $126,245.50, retención $1,578.07, neto $124,667.43 |
| Gastos a revisar | Registrar tarifas solo para Finca 1 antes de la captura. Corte a $180/t y Estiba a $120/t producen $1,574.10 y $1,049.40 respectivamente. Asignar beneficiarios sin crear nuevas partidas. |
| Flete del chofer | $1,000/t recibida, adelanto de $14,430 y pago final de $4,000 |

#### 1. Confirmar pesos y emitir la remisión estimada

1. El Estibador registra los tres tickets. Antes de confirmar hay 18,925 kg capturados, 0 kg confirmados, 18,925 kg por confirmar y 75 kg por capturar. Intentar aprobar Corte y Estiba con peso provisional debe fallar sin cambiar el costo.
2. El Encargado con revisión confirma los tres pesos y aprueba los precios de A. Administración emite **dos remisiones de compra de A** por $43,725 y $6,275. Son $50,000 en conjunto. El ticket de B conserva $42,840 estimados y sigue sin remisión mientras falta aprobar su precio.
3. En **Entrega y cierre**, Administración selecciona `C-QA-A1` y emite la remisión estimada antes de planta. Verificar 8,745 kg de Cayena Lisa por $62,964 y 10,180 kg de MD2 por $73,296. La vista previa y el PDF suman **18,925 kg y $136,260.00** a $7.20/kg. El folio de entrega coincide con el de compra principal y su tipo de documento los distingue.
4. El Encargado aprueba los $4,800/t de B. Administración emite la tercera remisión individual por $42,840. Hay **$92,840 por pagar** entre las tres antes de pagos. La nota estimada del cliente conserva sus valores.

#### 2. Confirmar la recepción y conciliar la factura

1. Administración guarda `F-28983` con 31,860 kg brutos, 13,430 kg de tara y descuentos de 0 kg. El neto queda pendiente de confirmar. Al confirmarlo quedan 18,430 kg recibidos y 495 kg de diferencia con la salida. La merma coincide con esa diferencia y representa 2.62 % de la compra.
2. En **Confirmar precio de venta y recepción**, verificar $7,200/t precargados de la nota. Registrar SAP, orden, fecha y 18,430 kg del correo. Ajustar a $6,850/t con motivo y confirmar **$126,245.50**. Una diferencia de peso impide confirmarlo.
3. En **Cobranza**, registrar la factura de producto con $1,578.07 retenidos y vincular su XML. Verificar 18,430 kg, $124,667.43 por conciliar y diferencias de $0.00 y 0 kg. Conservar los vínculos entre salida, ticket, factura y depósito.

#### 3. Revisar un lote y cerrar con saldos pendientes

1. Los gastos automáticos ya tienen beneficiario. El Encargado selecciona Corte y Estiba por **$2,623.50**. En otra sesión, Administración aprueba Corte antes de que el Encargado confirme el lote.
2. El Encargado intenta confirmar su selección anterior. La API rechaza el lote completo y la pantalla pide recargar. Corte conserva la aprobación de Administración y Estiba sigue pendiente. Tras recargar, el Encargado aprueba Estiba.
3. Tras registrar $14,430 de adelanto al chofer, Administración cierra con recepción y gastos aprobados. Deben quedar **$4,000 por pagar al chofer**, **$92,840 por pagar a productores** y **$124,667.43 por cobrar**. El reporte suma $96,840 por pagar. Verificar costo de $92,840 + $2,623.50 + $18,430 = **$113,893.50** y utilidad de $126,245.50 − $113,893.50 = **$12,352.00 (9.78 %)**.
4. Administración abona $4,000 al chofer. Su saldo queda en cero, el flete en $18,430 y la operación cerrada. Registrar el depósito de $124,667.43 conserva el saldo hasta aplicarlo. Al aplicarlo, el saldo por cobrar queda en cero. La vista previa de reversión conserva ese cero. Al confirmar la reversión, vuelven $124,667.43 por cobrar y disponibles en el fondo. La utilidad y el estado del viaje permanecen iguales.

#### 4. Validar el acceso y la presentación por rol

| Sesión | Qué debe poder hacer | Comprobación adicional |
|---|---|---|
| Estibador | Abrir su viaje, capturar tickets y enviar gastos. | Las acciones de emitir remisiones, descargar sus PDF, confirmar planta y registrar cobros quedan fuera de su vista. La API bloquea esos intentos directos. |
| Encargado asignado con revisión | Revisar la solicitud, confirmar kilos de origen, sugerir o aprobar compra y revisar gastos. | Las acciones de emitir o descargar remisiones y confirmar planta quedan restringidas. |
| Administración | Emitir y descargar remisiones, confirmar planta y precio, consultar Cobranza y cerrar. | La vista muestra qué dato falta cuando una acción aún no está disponible. |
| Administración de otro negocio | Consultar sus propios expedientes. | Abrir el enlace de QA-00057 y consultar sus datos o PDF por API debe rechazarse sin revelar el cliente, los folios ni los importes. |

Ejecutar el recorrido en computadora y celular. En ambas vistas, comprobar que se identifiquen el viaje y su estado, se pueda volver a la lista o al documento de origen y se conserve una captura en curso al cambiar de sección del mismo viaje. Al intentar salir del viaje con cambios sin guardar, comprobar que cancelar la salida conserve lo capturado.

**Orden de ejecución.** Validar primero la preparación, los permisos y los estados. Después ejecutar la emisión y la recepción. Completar con revisión concurrente, cierre, pagos, saldos y navegación. Por cada prueba registrar el rol, el resultado observado y la evidencia. Usar **Pasa**, **Falla** o **Bloqueada por funcionalidad pendiente**. Este guion describe resultados esperados y se marca como verificado en el estado de implementación cuando se ejecute.

### Pendientes antes de ampliar el alcance

1. Revisar con el responsable de operación los casos de cierre con precios sin aprobar o gastos marcados para revisión y el tratamiento de excedentes de chofer. El [estado de implementación](estado-implementacion.md#pendientes-funcionales) identifica los límites actuales.
2. Confirmar con el contador el [caso de flete por cobrar de dos viajes](#flete-por-cobrar-de-dos-viajes--pendiente-de-confirmación-con-el-contador), incluido el documento, el emisor y las reglas de conciliación.
3. Conservar el cuaderno como ejercicio independiente. Usar las historias y los comprobantes de Sabormex para validar la recepción, facturación y cobranza. Registrar las pruebas por entorno sin trasladar datos privados al repositorio.

### Reporte de operación y saldos

**Operación y saldos** filtra los viajes del negocio por fecha de apertura, en su defecto por fecha del acuerdo o de creación en Ciudad de México. El intervalo incluye ambas fechas y excluye los cancelados. Mostrar detalle, totales y CSV. Los saldos corresponden al momento de la consulta. **Exportar viajes** en JSON permite respaldar los expedientes antes de eliminar un negocio.

| Indicador | Base |
|---|---|
| Compra y entrega | Kilos confirmados de cada origen y de planta. Importes de compra con precio aprobado. |
| Ventas y resultado | La recepción válida aporta venta de producto y flete del cliente. Restar compras, gastos aprobados netos de traslados y flete del chofer. El reporte muestra acumulados parciales si faltan datos. |
| Por pagar | Deuda de productores documentada + compras aprobadas aún sin remisión + saldo positivo del chofer. Los gastos aprobados forman parte del costo. El reporte no dispone de un registro de liquidación individual de la cuadrilla. |
| Por cobrar | Por concepto y viaje, tomar la línea vigente o, si todavía falta el documento, el importe confirmado correspondiente. Los saldos negativos se excluyen del total positivo. Para el flete agrupado, el reporte descuenta la aplicación de encabezado una vez, en orden de creación de viajes e identificador, solo para presentar las filas. El libro de movimientos conserva la aplicación agrupada. |

Ante varias líneas con saldos de signo distinto tras un ajuste, consultar el saldo neto de la factura en **Cobranza**. La suma de líneas positivas del reporte puede diferir del saldo neto del documento. Queda pendiente acordar cómo presentar ese caso sin asignar créditos de un viaje a otro de forma implícita.

### Catálogos operativos y evidencias

Mantener catálogos de productores, fincas, choferes y vehículos por negocio. Al abrir un viaje o capturar un ticket, permitir seleccionar los datos ya registrados que correspondan al formulario. Conservar los datos de las operaciones históricas cuando cambien las fichas del catálogo.

Permitir adjuntar fotos JPEG, PNG o WebP y PDF de hasta 4 MB a tickets de origen y de planta, gastos y pagos del viaje. Vincular cada archivo al registro respaldado y aplicar los permisos de su negocio y expediente.

### Primera etapa de custodia fiscal

Conservar el XML original, controlar el UUID por negocio y vincularlo a facturas, compras, gastos, pagos a productor, abonos o movimientos de cobro. Mostrar los resultados de CAL-13. Para varias entregas cotejar el conjunto de la factura. Una unidad incompatible deja el peso pendiente. Los archivos en otra moneda se conservan para revisión sin convertirlos automáticamente a MXN.

## 9. Arquitectura aprobada y ejecución local

| Capa | Decisión |
|---|---|
| Web | Next.js y TypeScript. Interfaz adaptable a celular y computadora. Captura datos y presenta resultados, estados y permisos informados por la API. |
| Backend | NestJS y TypeScript como aplicación independiente. API REST con contrato OpenAPI. Abarca validación de permisos, reglas de compra, gastos, cálculo de margen, cierre, pagos y auditoría conforme se implementan los módulos. |
| Datos | Supabase PostgreSQL con migraciones versionadas. El backend controla el acceso por negocio y la base de datos protege la integridad de las relaciones. |
| Identidad y documentos | Supabase Auth para identidad y recuperación. PostgreSQL conserva PDF, XML y evidencias en el esquema del negocio. La migración a almacenamiento privado de objetos es una ampliación prevista. |
| Desarrollo en Mac | Node.js 22 o posterior, npm y Docker Desktop. Supabase CLI inicia los servicios locales. La web está en `http://localhost:3000` y OpenAPI en `http://localhost:3001/docs`. |
| Publicación posterior | Vercel para la web, Railway para la API y Supabase en la nube. Pruebas y producción tendrán bases, usuarios y archivos separados. |

**Límite entre la web y el backend.** La web valida formatos para ayudar a capturar. La API determina si una operación procede, calcula importes y aplica las reglas. Una futura app móvil podrá utilizar el mismo contrato sin reimplementar la lógica. La primera versión usa conexión a internet; si el encargado no tiene acceso, reporta el gasto por mensaje o llamada y lo captura el administrador.

### Migración del flujo de remisiones

La migración conserva los tickets y las remisiones históricas. Las nuevas remisiones estimadas identifican su ticket principal, mantienen la lista de comprobantes de origen y se vinculan por viaje con el ticket `F-` de fábrica cuando llega.

### Migración de folios de viaje y de remisión de compra

Conservar la numeración de viaje y los folios de documentos históricos. Las nuevas remisiones de compra usan el Folio de compra de su ticket. El consecutivo histórico del grupo queda como referencia interna.

### Migración de solicitudes y reasignaciones

La migración incorpora **Reasignado** en viajes y **Pendiente de corrección** y **Cancelada** en solicitudes. El vínculo único con el origen evita duplicar la solicitud de reasignación. Mantener los estados, asignaciones e historiales al aplicar migraciones posteriores.

### Continuidad y recuperación de la instalación

El operador autorizado de infraestructura puede trasladar todos los negocios de la instalación local con sus cuentas, permisos, asignaciones, saldos, archivos registrados e historial. Esta operación técnica es independiente de la exportación de viajes por negocio. La copia cifrada y su llave se custodian por separado. El destino requiere la estructura compatible y las tablas vacías. La recuperación debe conservar los identificadores, las relaciones y los consecutivos sin volver a generar solicitudes ni documentos. Cada usuario inicia sesión de nuevo.

La [guía de infraestructura](infraestructura-y-recuperacion.md) describe cómo reconstruir y comprobar los componentes. Se acepta la recuperación cuando el contenido coincide, los documentos se abren y se mantiene el aislamiento entre negocios. Una llave incorrecta, datos alterados, una instalación incompatible o un destino ocupado deben impedir la carga. Una falla durante la importación revierte la transacción.

### Prueba en el Mac

Después de clonar el repositorio y abrir Docker Desktop, ejecutar estos comandos en la raíz solo para una demostración local nueva. Si se recuperarán datos existentes, seguir la [restauración en el equipo nuevo](infraestructura-y-recuperacion.md#restauración-en-el-equipo-nuevo) y omitir la creación de cuentas de prueba.

```bash
npm ci
npm run db:start
npm run db:configure
npm run demo
npm run dev
```

El [README](../README.md) contiene las cuentas de demostración y el arranque local. Con las migraciones aplicadas, ejecutar `npm run validar:historias` para comprobar cálculos y transiciones sobre Supabase local. Ejecutar también `npm run build` y las pruebas de interfaz y permisos correspondientes a cada cambio. Consultar el [estado de implementación](estado-implementacion.md) para identificar la cobertura de cada verificación.
