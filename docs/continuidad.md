# Continuidad del proyecto ponitero

Las [historias de usuario](historias-usuario.md) explican quién puede actuar y cómo comprobar cada resultado. El [análisis funcional](analisis-funcional.md) reúne reglas y fórmulas. El [estado de implementación](estado-implementacion.md) registra evidencias, alcance y prioridades.

## Retomar desde otro equipo

1. Si se conservarán los datos actuales, detener las escrituras y ejecutar `npm run db:backup` en el origen. Verificar la copia y trasladar la llave por un canal separado.
2. Clonar el [repositorio](https://github.com/whichoster/ponitero). Seguir la [guía de infraestructura y recuperación](infraestructura-y-recuperacion.md) con Node.js 22 o posterior, npm, Docker y Supabase local. Para restaurar elegir la revisión de la copia antes de crear la base. Para una demostración nueva usar `main`.
3. Leer las [instrucciones del proyecto](../AGENTS.md). Ejecutar `npm run build` y `npm run start:local` desde la raíz. Comprobar el acceso y los documentos. Ejecutar `npm run validar:historias` en el entorno de pruebas con datos de demostración.

El respaldo incluye los registros e historiales de todos los negocios, las cuentas de correo y los PDF, evidencias y XML que la aplicación almacena en PostgreSQL. Las fotos o archivos que solo existan en el equipo requieren un traslado separado. Los datos, la llave privada y las credenciales locales quedan fuera del repositorio.

## Decisiones operativas para retomar el flujo

| Tema | Decisión |
| --- | --- |
| Negocios y cuentas | Superadministración aprueba, suspende, reactiva y puede eliminar cualquier negocio. El Dueño puede eliminar el suyo. El historial global de eliminados y su restauración están reservados a Superadministración. La recuperación de contraseña usa Supabase Auth y correo. |
| Acceso al expediente | Las cuentas operativas trabajan con los permisos y asignaciones del negocio. Un usuario de otro negocio no puede abrir el expediente por enlace directo. El historial de las acciones del Superadministrador tiene acceso exclusivo. |
| Viajes y compras | **Comprar a productores** abre Compras del viaje actual o el selector de Viajes. La finca determina el productor. Capturar el ticket, confirmar kilos y aprobar el precio de compra son acciones distintas. El sugerido sirve para estimar y el aprobado determina el importe de compra. |
| Folios | **Folio de compra** usa `C-<folio impreso>` del comprobante de origen. El mismo negocio admite un solo ticket activo por folio y conserva el historial de los cancelados. La remisión estimada usa el folio del ticket principal. Cada remisión de compra individual usa el folio de su ticket. Las agrupadas históricas conservan su numeración. El ticket de fábrica usa `F-<folio impreso>`. |
| Gastos | **Capturar gasto** reúne gastos generales y por Folio de compra. Las partidas se precargan dentro de la asociación seleccionada. Corte y Estiba usan neto ÷ 1,000 × tarifa por tonelada. Canastos y Escalera usan cantidad × tarifa unitaria. |
| Captura y aprobación | Con tarifa guardada, al guardar el ticket de origen se generan Corte y Estiba pendientes. Se permite el peso provisional para capturar, y la aprobación requiere peso confirmado. Los borradores conservan fecha, beneficiario y tarifa. Los kilos capturados y confirmados se presentan por separado. Los avisos incluyen Corte y Canastos y el Estibador asignado puede consultar los gastos del viaje y por folio según su acceso. |
| Entrega y facturación | La remisión estimada documenta la salida por variedad. El ticket de fábrica confirmado respalda la cantidad facturable. La remisión conserva los datos del emisor y su PDF al emitir. Las correcciones posteriores conservan las versiones y el motivo. |
| Cancelación | El Estibador puede cancelar directamente si no hay remisiones, gastos revisados, abonos al chofer ni cobros vigentes. En otro caso solicita aprobación. Al cancelar, el viaje pasa al historial. La revisión de documentos y saldos determina los movimientos que pueden continuar. |
| Cobranza | La vista previa muestra el efecto en saldos antes de confirmar. La reversión conserva el historial y respeta dependencias. Para anular una factura deben quedar resueltos sus movimientos vigentes. Los ajustes encadenados se revierten del más reciente al más antiguo. |

## Datos para reconstruir escenarios

### Pesajes de Sabormex

Datos transcritos de las fotos compartidas. Los descuentos impresos fueron de 0 kg en ambos campos para los cuatro tickets. Las fechas corresponden a los comprobantes.

| Folio impreso | Fecha | Clave de producto | Bruto (kg) | Tara (kg) | Neto (kg) |
| --- | --- | --- | ---: | ---: | ---: |
| 27322 | 2026-05-08 | MP4737 | 32,750 | 11,810 | 20,940 |
| 27454 | 2026-05-11 | MP4746 | 32,040 | 11,850 | 20,190 |
| 27667 | 2026-05-15 | MP4746 | 34,130 | 11,870 | 22,260 |
| 28983 | 2026-06-19 | MP4746 | 31,860 | 13,430 | 18,430 |

Para el [escenario integral](analisis-funcional.md#escenario-integral-para-validar-el-flujo-y-el-diseño), la remisión 00057 registra 8,745 kg de Cayena Lisa y 10,180 kg de MD2 a $7.20/kg, por $136,260.00. El pesaje de planta arroja 18,430 kg y una diferencia de 495 kg contra la salida. La venta definitiva a $6.85/kg da $126,245.50 de subtotal y $124,667.43 por conciliar tras la retención de $1,578.07. Un depósito aplicado por el importe por conciliar liquida el saldo. En el ejercicio, los 19,000 kg previstos y los 18,925 kg de compra confirmada dejan 75 kg por capturar. Se emiten tres remisiones de compra por $43,725, $6,275 y $42,840. Con $2,623.50 de gastos y $18,430 de flete al chofer, el costo es $113,893.50 y el margen sobre venta es 9.78 %.

### Planeación de compra de diciembre

Entradas del ejercicio conversado en el chat. La [planeación documentada](analisis-funcional.md#criterios-de-aceptación-para-la-planeación-de-compra) contiene los supuestos vigentes de cálculo.

| Dato | Valor |
| --- | --- |
| Carga prevista | 20,000 kg |
| Precio de venta al cliente | $6,850/t |
| Flete del ejemplo | $850/t |
| Gastos iniciales | $12,000 |
| Oferta del productor 1 | 20 t a $5,000/t, con el ajuste solicitado de $10,000 a sus gastos |
| Oferta del productor 2 | 20 t a $4,500/t |

La oferta 1 queda con $2,000 de gastos y la 2 con $12,000. A 1 % de merma se reciben 19,800 kg. Ambas opciones dejan $15,104.62 y 11.14 % de margen después de la reserva comercial.

## Siguiente sesión

1. Revisar los [pendientes funcionales priorizados](estado-implementacion.md#pendientes-funcionales). Empezar por el cierre con precios o correcciones pendientes. La precarga de planta se comprobó con un ticket histórico. Para ampliar la cobertura, verificar un ticket nuevo con descuentos positivos y confirmar que conserva su `F-` al corregirlo.
2. **Flete por cobrar.** La implementación sigue pendiente de confirmación con el contador. El [caso de dos viajes](analisis-funcional.md#flete-por-cobrar-de-dos-viajes--pendiente-de-confirmación-con-el-contador) reúne las preguntas sobre quién factura, qué aplica para Carta Porte y cómo se concilian el adelanto y el depósito.
3. **Folios históricos de prueba.** El estado de implementación registra cómo se resolvieron los cuatro grupos duplicados de Piñas del Sur en Supabase local, conservando los identificadores y el gasto vinculado. Consultar ese antecedente si aparecen duplicados en otra instalación.
