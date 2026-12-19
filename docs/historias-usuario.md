# Historias de usuario de ponitero

Este catálogo permite seguir un viaje desde la solicitud hasta el pago. Cada historia identifica quién decide, qué debe cambiar y qué resultado debe conservarse ante un error. Los identificadores **HU** son estables. Las referencias **CAL** llevan al [diccionario de cálculos](analisis-funcional.md#unidades-y-fuentes-de-los-importes). Para distinguir las pruebas ejecutadas de las previstas, consultar el [estado de implementación](estado-implementacion.md).

## Mapa de decisiones

| Pregunta de negocio | Fuente que responde | Historias |
|---|---|---|
| ¿Quién puede entrar y operar? | Estado del negocio, membresía, rol, permisos y asignación vigentes | HU-01 a HU-06 |
| ¿Cuánto conviene ofrecer y qué se compró? | Escenario, precio sugerido, comprobante de origen, neto y precio aprobado | HU-07 a HU-09 |
| ¿Qué gasto se autoriza y qué se debe al productor? | Gasto revisado y remisión vigente de cada ticket | HU-10 a HU-12 |
| ¿Qué salió, qué recibió la planta y qué se debe al chofer? | Remisión estimada, pesaje del cliente y recepción cotejada | HU-13 a HU-16 |
| ¿Qué sigue abierto al cerrar, cancelar o reasignar? | Estado del viaje, revisión de cancelación e historial | HU-17 a HU-19 |
| ¿Qué falta por cobrar, recuperar o conciliar? | Documento, líneas, fondos, aplicaciones, ajustes y XML | HU-20 a HU-24 |

### Condiciones comunes de aceptación

- El permiso efectivo depende del negocio seleccionado, su estado, el rol y, para la operación en campo, la asignación al viaje. Probar una llamada directa además de la pantalla. Una denegación debe conservar los datos y evitar exponer detalles de otra empresa. Las intervenciones del Superadministrador tienen historial exclusivo.
- Recuperar los campos del registro o borrador seleccionado. Cada fecha vacía propone el día de Ciudad de México. Los datos capturados por otra persona autorizada se consultan con los permisos del lector. Seleccionar otro folio cambia el contexto de gastos.
- Una resolución válida identifica actor, fecha y operación. Las correcciones, cancelaciones, devoluciones de revisión y reversiones requieren motivo donde se especifica. Verificar que una solicitud repetida no duplique el efecto y que una versión vencida obligue a consultar el estado vigente.
- Mostrar en tablas el origen y la unidad de cada cifra. Priorizar folio, estado, kilos e importes en móvil. Comprobar a 390 px y en escritorio que se puede consultar el detalle, volver y detectar qué falta sin perder borradores del mismo expediente.
- Conservar separados **aprobado**, **pagado** y **conciliado**. Una emisión conserva la copia de los datos utilizados. Un pago liquida saldos. Una corrección autorizada modifica solo las bases que corresponden a su alcance.

## Identidad y apertura

[Reglas de acceso](analisis-funcional.md#2-objetivo-y-participantes) · [Control de permisos](../api/src/main.ts) · [Apertura](../api/src/apertura.ts)

### HU-01 · Solicitar acceso y recuperar la cuenta

Como persona que trabaja en el negocio, quiero solicitar un rol y recuperar mi contraseña para consultar mi estado sin depender de que se capture otra cuenta.

- **Entrada.** Nombre completo, alias, correo, contraseña, negocio aprobado y rol solicitado entre Administración, Encargado y Estibador. Mostrar el estado de la solicitud al iniciar sesión.
- **Aceptar.** En Empleados, un revisor con facultad para dar de alta ese rol ve los datos y la fecha. Aprobar exige correo confirmado y crea una membresía. Rechazar exige motivo visible para el solicitante.
- **Control.** Dos revisiones simultáneas dejan una sola resolución. Recuperar contraseña por el enlace de Supabase Auth muestra una respuesta genérica al solicitarlo y mantiene las membresías y permisos.

### HU-02 · Controlar el ciclo de vida del negocio

Como Dueño, quiero registrar mi negocio y conservar mis datos si se suspende. Como Superadministrador, quiero autorizar su operación y gestionar las bajas.

- **Aceptar.** Un registro queda pendiente. Solo Superadministración aprueba, suspende y reactiva. Un negocio pendiente o suspendido impide la operación ordinaria. Reactivar recupera sus datos.
- **Baja.** Solo el Dueño del negocio o el Superadministrador pueden eliminarlo con motivo y confirmación. Ofrecer exportar antes. La baja lo retira de los listados y conserva el historial.
- **Restauración.** Solo Superadministración accede al historial de eliminados y restaura el estado anterior. Si el nombre normalizado está ocupado o el titular ya tiene otro negocio vigente, conservar el negocio en el historial y explicar el conflicto.

### HU-03 · Gestionar integrantes y titularidad

Como responsable del negocio, quiero ver y editar en la tabla de Empleados únicamente las funciones que puedo delegar.

- **Aceptar.** Mostrar 20 registros por página y un último renglón de alta con `--`. Conservar nombre, alias, correo, negocio y rol solicitado. Editar en fila el rol vigente y sus permisos. Un cambio de rol nunca cambia el solicitante original.
- **Alcance.** El Dueño incorpora a los tres roles de negocio. Administración puede incorporar o retirar Encargados y Estibadores si tiene gestión de personal. Ambos pueden cambiar entre esos dos roles y editar Solicitar viajes, Capturar tickets, Capturar gastos y Revisar operaciones. Al pasar a Estibador retirar la revisión e identificar asignaciones afectadas.
- **Control.** Solo Superadministración transfiere la titularidad a una cuenta confirmada desde Rol vigente o desde otra cuenta. Confirmar origen, destino y motivo. Queda un titular y el anterior pasa a Administración. Una baja por lote con alguna fila no autorizada conserva todo el lote. Una revocación se aplica en la siguiente petición, incluso con sesión abierta.

### HU-04 · Mantener catálogos y preparar una apertura

Como administrador del negocio, quiero reutilizar productores, fincas, choferes y vehículos para evitar capturas contradictorias.

- **Aceptar.** Al registrar un viaje o aprobar una solicitud, validar cliente, producto, variedad, fecha, kilos positivos, chofer, tipo de vehículo, placas y tarifa del chofer. La cantidad de canastos y la tara son opcionales. El Folio de compra puede esperar al comprobante. El folio del viaje se asigna si falta.
- **Control.** Rechazar placas equivalentes en otro viaje abierto del negocio. Una compra nueva identifica al productor por la finca activa del negocio. Un cambio posterior en el catálogo conserva las copias de los documentos emitidos.

### HU-05 · Solicitar y aprobar un viaje

Como Estibador o Encargado autorizado, quiero proponer una carga y saber quién puede completarla o aprobarla.

- **Aceptar.** La solicitud admite un Encargado habilitado o queda sin supervisor. Con permiso de revisión, el Encargado puede tomar las libres y editar, aprobar o devolver las de su ámbito. Administración y el Dueño atienden todas las del negocio.
- **Transición.** Pendiente → devuelta con motivo → corregida y reenviada como pendiente → aprobada. Aprobar una vez crea un viaje y asigna al solicitante y al Encargado elegible. Cancelar la solicitud con motivo termina ese trámite.
- **Control.** Si cambia la solicitud en otra sesión, pedir recarga. La aprobación concurrente y el doble clic conservan un solo viaje. Al rechazar una asignación fuera del negocio no se crea el expediente.

### HU-06 · Consultar el expediente sin repetir capturas

Como participante asignado, quiero ver el inventario del viaje y continuar el trabajo del folio seleccionado.

- **Aceptar.** Desde la lista de Viajes, Comprar a productores permite elegir viaje. Desde el expediente abre sus Compras. Agregar ticket lleva al mismo formulario en esa sección. En Resumen se distingue el peso de cada ticket y se consultan sus gastos. Los gastos generales aparecen una sola vez.
- **Control.** Cambiar de sección conserva los borradores del viaje. Al retomar un registro se recuperan sus datos. En una captura nueva se admiten sugerencias del mismo contexto. Cambiar de viaje o folio evita arrastrar partidas sin guardar del anterior. Un enlace directo se valida de nuevo.

## Compra, gastos y pagos

[Planeación](analisis-funcional.md#simulación-de-ofertas) · [Operaciones](../api/src/operacion.ts) · [Avisos](../api/src/reportes-compra.ts) · [Documentos y pagos](../api/src/remisiones-compra.ts)

### HU-07 · Comparar ofertas con la carga ya registrada

Como Dueño o Administración, quiero comparar el margen de completar el viaje con distintas ofertas.

- **Entrada.** Objetivo, merma, precio estimado de venta positivo, fletes, gastos comunes y partidas por productor con kilos, tarifa y gastos específicos.
- **Aceptar.** Incluir cada ticket activo una vez con su precio aprobado o la estimación guardada del mismo ticket si aún falta aprobarlo. Mostrar cuántos usan precio sugerido. Comparar sin cambiar el costo real. Guardar una versión solo al completar exactamente la carga.
- **Control.** Sin precio aprobado ni sugerido, identificar el folio antes de calcular. Con ingresos cero el margen queda pendiente. Las dos ofertas de diciembre dan $15,104.62 y 11.14 %. Conservar la reserva de la primera estimación como base del reparto comercial.

### HU-08 · Capturar el ticket de origen

Como participante autorizado, quiero guardar el pesaje de mi compra una sola vez y saber qué kilos están pendientes de confirmar.

- **Entrada.** Finca, Folio de compra, variedad o descripción de Otra, neto y, cuando exista, desglose del pesaje. En una nueva captura verificar que la finca y su productor sigan activos.
- **Aceptar.** `324356` y `C-324356` identifican `C-324356`. Guardar deja el peso pendiente y modifica el inventario según CAL-01 y CAL-02. Conservar precio sugerido y estimación calculada según CAL-03. Un reintento con la misma clave recupera la compra.
- **Control.** Bloquear un segundo uso activo en cualquier viaje del negocio y un neto inconsistente. Otra empresa puede usar el mismo folio. Cancelar el ticket libera el folio. Cancelar solo el viaje conserva la reserva del folio de sus tickets activos.

### HU-09 · Confirmar kilos, aprobar precio y corregir

Como Encargado asignado con revisión, Administración o Dueño, quiero separar la validación del peso de la negociación de compra.

- **Aceptar.** Confirmar origen incorpora los kilos a la salida. Aprobar precio determina el importe de la compra. Un precio pendiente bloquea la remisión de ese ticket y permite emitir la salida cuando están confirmados todos los pesos. Una cuenta con solo captura carece de facultad para aprobar.
- **Corrección.** Administración o el Dueño corrigen un ticket del viaje abierto con motivo y versión vigente. Al cambiar el neto, recalcular los importes con sus precios guardados, retirar la confirmación y marcar los gastos vinculados. Los PDF emitidos y sus pagos mantienen sus vínculos hasta el reemplazo que proceda.

### HU-10 · Calcular y consultar gastos por folio

Como Estibador o Encargado asignado, quiero conocer los importes de la operación sin pedir acceso a los datos comerciales.

- **Aceptar.** Al guardar un ticket, resolver cada tarifa positiva de Corte y Estiba por prioridad viaje, finca y productor. Los conceptos calculables quedan pendientes y requieren beneficiario. La captura única permite agregar los conceptos restantes. Canastos toma la cantidad del vehículo si existe. Aplicar CAL-04.
- **Borrador.** Sin ticket, conservar fecha, beneficiario y tarifa de Corte o Estiba por persona, viaje y concepto. Al vincularlo, completar el automático pendiente sin beneficiario cuando corresponda. El borrador queda fuera del costo.
- **Control.** El segundo folio muestra solo sus gastos. Rechazar la repetición de un concepto por ticket y revertir toda la captura si una partida falla. El aviso individual se centra en Corte y Canastos. En el viaje se ven además Estiba, Escalera y demás conceptos, separados por estado.

### HU-11 · Resolver gastos y correcciones

Como revisor autorizado, quiero aprobar o devolver gastos en conjunto sin aceptar información desactualizada.

- **Aceptar.** Verificar el mismo viaje, IDs distintos, estado pendiente y permisos en cada fila. Un folio provisional bloquea aprobar Corte y Estiba. Tras confirmar el neto, recalcular los importes con las tarifas guardadas. Devolver requiere motivo común.
- **Control.** Si otro revisor resolvió una fila, rechazar el lote sin modificar las restantes. Quien capturó debe dejar la aprobación a otra persona habilitada cuando exista. La excepción de revisor único requiere motivo.
- **Corrección.** Administración o el Dueño proponen y resuelven por separado cambios a un gasto aprobado o devuelto. Si existe otro revisor administrativo, quien propuso no puede aprobar. Un rechazo conserva el importe anterior. Al corregir el peso, cotejar el importe propuesto con el nuevo neto confirmado y la tarifa para Corte y Estiba.

### HU-12 · Emitir y pagar por ticket

Como responsable administrativo, quiero emitir una remisión por ticket y reconocer los pagos ya hechos si la reemplazo.

- **Aceptar.** Exigir peso confirmado y precio aprobado de ese ticket. La emisión usa su folio `C-`. Dos tickets del mismo productor generan documentos y saldos independientes. Un ticket cubierto por una remisión agrupada histórica permanece en ese documento.
- **Control.** Registrar pago parcial o total con fecha, importe y referencia. Impedir pagar más de lo exigible. Un reintento idéntico conserva un pago. Un reemplazo reconoce los movimientos de toda la cadena una sola vez, según CAL-11. Si se pagaron $48,000 y el nuevo total es $46,000, quedan $2,000 por recuperar. Aplicar $1,200 al mismo productor deja $800.

## Entrega, resultado y cierre

[Flujo de entrega](analisis-funcional.md#3-flujo-operativo-completo) · [Datos y PDF](../api/src/facturacion.ts) · [Cancelaciones](../api/src/cancelaciones.ts) · [Traslados](../api/src/saldos-operativos.ts)

### HU-13 · Preparar la remisión con las fichas del negocio

Como Administración o Dueño, quiero elegir una entidad emisora y revisar la nota antes de entregar la carga.

- **Aceptar.** Administrar varias entidades, seleccionar una predeterminada y desactivar las que dejen de usarse. Recuperar la ficha del cliente y los datos del viaje. Cambiar emisor o editar un borrador afecta a esa nota. Editar una ficha afecta a futuras precargas.
- **Control.** El borrador recupera la fecha guardada. Un emisor de otro negocio o inactivo queda fuera de la emisión. La vista previa y la emisión comparten plantilla. Mostrar orden de compra o Pendiente, origen, datos fiscales, transporte, detalle por variedad, precio por kg, total en número y letra.

### HU-14 · Emitir, consultar y reemplazar la salida

Como Administración o Dueño, quiero documentar la carga antes de que la empresa la pese.

- **Aceptar.** Confirmar todos los tickets activos, elegir uno de ellos como principal y emitir con su `C-`. Identificar cada ticket de la carga y sumar sus variedades según CAL-05. En Notas emitidas se puede consultar el PDF según el rol.
- **Control.** Un segundo envío conserva la emisión existente. Para corregir datos de la nota, exigir versión y motivo, conservar folio, ticket principal, kilos y precio, y mantener el PDF anterior en el historial. Una factura vigente bloquea el reemplazo directo. Consultar el PDF desde otra empresa debe fallar.

### HU-15 · Confirmar planta y conciliar la recepción

Como Administración o Dueño, quiero cotejar el comprobante del cliente con su correo y confirmar la venta.

- **Aceptar.** Para una salida estimada, guardar folio `F-<número impreso>`, fecha, bruto, tara, descuentos y neto. Confirmar el peso en otra acción. Al corregir, recuperar todos los valores del mismo ticket. Cambiar neto exige confirmar de nuevo y repetir el cotejo del correo.
- **Venta.** Validar folio de entrega, fecha, orden, entrada SAP, kilos del correo y precio definitivo por tonelada. Si el precio cambia respecto de la salida, pedir motivo. Aceptar una orden para varias entregas y evitar duplicar una recepción por cliente y entrada SAP en el negocio.
- **Control.** Un peso distinto o una confirmación sustituida impide usar la recepción anterior. La factura vigente bloquea correcciones directas. CAL-06 y CAL-07 distinguen 495 kg de merma, $136,260 estimados y $126,245.50 de venta definitiva en el caso de aceptación. La identificación de la fuente más reciente del precio inicial está pendiente.

### HU-16 · Determinar costo operativo, margen y flete al chofer

Como responsable de la operación, quiero distinguir lo que costó el viaje de lo que queda por pagar.

- **Aceptar.** Aplicar CAL-08 a CAL-10. Mostrar los faltantes de precio y flete al presentar un costo parcial. Los pagos al productor y abonos al chofer reducen los saldos correspondientes. Los gastos pendientes o devueltos quedan fuera del costo aprobado.
- **Control.** Sin planta confirmada, el saldo de flete está pendiente. Con $18,000 de flete y $20,000 anticipados, mostrar cero por pagar y $2,000 por recuperar. Queda pendiente registrar una devolución de ese excedente o aplicarlo al flete de otro viaje del mismo chofer.

### HU-17 · Cerrar con saldos pendientes

Como Administración o Dueño, quiero cerrar la operación y liquidar después los pagos que correspondan.

- **Aceptar.** Exigir recepción válida, gastos enviados aprobados y motivo. Si quedan borradores, revisar la lista completa de Corte y Estiba, confirmar su descarte y guardar el historial junto con el cierre. Si la lista cambia, recargar antes de cerrar.
- **Control.** Un gasto devuelto o pendiente impide cerrar. La factura y los pagos pueden quedar pendientes. Un pago posterior conserva el cierre. Un gasto posterior requiere captura administrativa con motivo y revisión antes de afectar el costo.
- **Decisión pendiente.** El control de cierre actual no comprueba todos los precios de compra, las propuestas de corrección abiertas ni las marcas de revisión por cambio de peso. Revisarlos antes del cierre. Falta acordar el bloqueo adicional o la vía de regularización para expedientes ya cerrados.

### HU-18 · Cancelar una compra o un viaje

Como participante asignado, quiero retirar la operación incorrecta de los abiertos y conservar el historial.

- **Compra.** En viaje abierto, solicitar motivo. Bloquear si tiene gastos vinculados o si el viaje tiene remisiones emitidas, gastos revisados, abonos al chofer o cobros activos. Un ticket cancelado conserva su identidad histórica y deja de participar en kilos y costos.
- **Viaje.** El Estibador cancela directamente con motivo y confirmación cuando el viaje carece de remisiones, gastos revisados, abonos y líneas de cobro vigentes. En los demás casos solicita cancelación. Admitir una sola pendiente. Un rechazo permite solicitar de nuevo con otro motivo.
- **Resolver.** El Encargado asignado, Administración, Dueño o Superadministración pueden cancelar directamente o aprobar. Retirar de abiertos, selectores, avisos y reporte operativo. Conservar en Historial de viajes. Cuando hay movimientos por revisar, bloquear pagos y cobros hasta resolver.

### HU-19 · Revisar saldos, trasladar y reasignar

Como responsable del viaje, quiero distinguir una obligación que sigue vigente de un gasto o abono aprovechable en otra operación.

- **Revisión.** Tras cancelar, el Encargado asignado puede confirmar saldos o solicitar ajustes. Administración o Dueño documentan los ajustes y resuelven. Conservar antecedentes y exponer solo los saldos que corresponda liquidar.
- **Traslado.** Desde una cancelación, Administración o el Dueño eligen un gasto aprobado o abono, un viaje abierto del mismo negocio y un importe positivo hasta el remanente. Un abono exige el mismo chofer. Cada traslado resta en origen y suma en destino.
- **Reasignación.** Desde un viaje abierto elegible sin remisión, cobro vigente ni abono, elegir responsable activo y motivo. Conservar el original de solo lectura, crear una única solicitud pendiente de corrección y dejar sus movimientos en origen.

## Cobranza y control

[Cobranza](../api/src/cobranza.ts) · [Reversiones](../api/src/reversiones-cobranza.ts) · [Expediente fiscal](../api/src/expediente-archivos.ts) · [Reportes](../api/src/reportes-negocio.ts)

### HU-20 · Registrar facturas y fletes por cobrar

Como Administración o Dueño, quiero agrupar los viajes confirmados de un cliente y saber cuánto debe por cada concepto.

- **Aceptar.** Registrar UUID de factura de producto o referencia de remisión operativa de flete, fecha y envío. Cada viaje exige recepción vigente. Conservar una línea por viaje y concepto en el documento. Una retención de producto respaldada reduce lo exigible según CAL-12. El registro operativo de flete usa su propia tarifa.
- **Control.** Impedir mezclar empresas, clientes, viajes duplicados o conceptos ya documentados y vigentes. Una factura anulada libera las líneas para un nuevo documento. El [caso del contador](analisis-funcional.md#flete-por-cobrar-de-dos-viajes--pendiente-de-confirmación-con-el-contador) sigue pendiente para definir el tratamiento fiscal del flete.

### HU-21 · Aplicar depósitos y adelantos

Como responsable de Cobranza, quiero distinguir el dinero recibido de la deuda que ya concilié.

- **Aceptar.** Registrar fondo con referencia, cliente, tipo, importe, fecha y temporada para adelantos. Aplicar un depósito por viaje con desglose identificado. Un adelanto aplicado a la remisión de flete disminuye el encabezado una sola vez. Registrar devoluciones de adelanto hasta su disponible.
- **Control.** Un depósito sin desglose queda disponible. Aplicar $70,000 a dos líneas de $60,000 y $40,000 con distribución confirmada de $60,000 y $10,000 deja $30,000 en la segunda. No exceder los saldos vigentes de fondo, documento ni línea.

### HU-22 · Ajustar facturas y gestionar excedentes

Como responsable de Cobranza, quiero regularizar un importe ya pagado sin perder su historia.

- **Aceptar.** Una aclaración conserva el saldo. Una nota de crédito o sustitución identifica el respaldo y actualiza las líneas conservando pagos. En una factura de $10,000 pagada y ajustada a $9,000, quedan $1,000 de crédito. Aplicar $600 deja $400.
- **Control.** Un crédito de cliente puede aplicarse al producto o al encabezado del flete de ese cliente, o devolverse. El excedente del productor se recupera o aplica solo al mismo productor. Admitir aplicaciones y devoluciones parciales sin superar el disponible. Nunca cruzar negocios.

### HU-23 · Revertir o anular con historial

Como responsable de Cobranza, quiero conocer el efecto sobre los saldos antes de confirmar una corrección.

- **Aceptar.** Previsualizar sin persistir, solicitar motivo y verificar dependencias de nuevo al confirmar. Una reversión recupera el fondo o saldo del tercero y restituye la obligación según el [tipo de movimiento](analisis-funcional.md#reversión-y-anulación-en-cobranza).
- **Control.** Deshacer primero los usos de un crédito y el ajuste más reciente. Bloquear la anulación de un documento con movimientos vigentes. Dos sesiones sobre la misma operación generan un solo efecto. La segunda actualiza saldo e historial sin salir de Cobranza. La anulación interna conserva los archivos y el historial.

### HU-24 · Cotejar XML y explicar el reporte

Como Administración o Dueño, quiero cotejar peso e importe y explicar el saldo del periodo con documentos del negocio.

- **Aceptar.** Conservar el XML una sola vez por UUID y negocio. Vincular sus registros y aplicar CAL-13. Para 18.43 TNE, 18,430 kg confirmados y un XML de $124,667.43 con ese neto documentado, las diferencias son 0 kg y $0.00.
- **Control.** Mostrar pendiente ante una unidad incompatible y señalar diferencias sin alterar la venta. El reporte de [operación y saldos](analisis-funcional.md#reporte-de-operación-y-saldos) incluye detalle y totales exportables. Para una factura con créditos y deudas en líneas distintas, cotejar también el saldo neto del documento.

## Cómo verificar una entrega

1. Consultar el [escenario integral](analisis-funcional.md#escenario-integral-para-validar-el-flujo-y-el-diseño) y el [arranque local](../README.md). Preparar Supabase con sus migraciones y cuentas de demostración.
2. Ejecutar `npm run validar:historias` y `npm run build` en la raíz con Node.js 22 o posterior. El [guion de integración](../scripts/validar-historias.mjs) llama a los servicios con PostgreSQL local y revierte los datos de prueba. La prueba de XML usa datos sintéticos.
3. Probar aparte la autorización HTTP, los roles, las pantallas, los PDF y la concurrencia en sesiones independientes. Por cada historia tocada registrar precondición, acción, resultado esperado, resultado observado, entorno y evidencia en el estado de implementación. Clasificar como verificada, parcial, pendiente o bloqueada y anotar el motivo.
