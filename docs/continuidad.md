# Continuidad del proyecto ponitero

Este documento reúne las decisiones operativas y los datos de referencia de la conversación. El [análisis funcional](analisis-funcional.md) contiene las reglas vigentes y sus criterios de aceptación. El [estado de implementación](estado-implementacion.md) distingue las capacidades implementadas de las pruebas y decisiones pendientes.

## Retomar desde otro equipo

1. Clonar el [repositorio](https://github.com/whichoster/ponitero) y usar la rama `main`. Si el repositorio ya existe en el equipo, actualizarlo con `git pull --ff-only origin main`.
2. Seguir la [configuración local](../README.md) con Node.js 22 o posterior, npm y Supabase local. El repositorio incluye el código, las migraciones, la semilla de demostración y estos Markdown.
3. Consultar [las instrucciones del proyecto](../AGENTS.md) antes de cambiar reglas, ejecutar `npm run build` y registrar cada validación en el estado de implementación.

Los registros, archivos adjuntos e historiales generados en Supabase local pertenecen a esa instalación. Para trasladar registros reales se requiere un respaldo autorizado de la base de datos y del almacenamiento. Los valores documentados aquí permiten recrear casos de prueba. Los PDF, las fotos, el XML original y las credenciales locales quedan fuera del repositorio.

## Decisiones operativas para retomar el flujo

| Tema | Decisión |
| --- | --- |
| Negocios y cuentas | Superadministración aprueba, suspende, reactiva y puede eliminar cualquier negocio. El Dueño puede eliminar el suyo. El historial global de eliminados y su restauración están reservados a Superadministración. La recuperación de contraseña usa Supabase Auth y correo. |
| Acceso al expediente | Las cuentas operativas trabajan con los permisos y asignaciones del negocio. Un usuario de otro negocio no puede abrir el expediente por enlace directo. El historial de las acciones del Superadministrador tiene acceso exclusivo. |
| Viajes y compras | **Comprar a productores** abre Compras del viaje actual o el selector de Viajes. La finca determina el productor. Capturar el ticket, confirmar kilos y aprobar el precio de compra son acciones distintas. El sugerido sirve para estimar y el aprobado determina el importe de compra. |
| Folios | **Folio de compra** usa `C-<folio impreso>` del comprobante de origen. El mismo negocio admite un solo ticket activo por folio y conserva el historial de los cancelados. La remisión estimada usa el folio del ticket principal. La remisión agrupada por productor tiene su propio folio. El ticket de fábrica usa `F-<folio impreso>`. |
| Gastos | **Capturar gasto** reúne gastos generales y por Folio de compra. Las partidas se precargan dentro de la asociación seleccionada. Corte y Estiba usan neto ÷ 1,000 × tarifa por tonelada. Canastos y Escalera usan cantidad × tarifa unitaria. |
| Captura y aprobación | Con tarifa guardada, al guardar el ticket de origen se generan Corte y Estiba pendientes. Se permite el peso provisional para capturar, y la aprobación requiere peso confirmado. Los borradores conservan fecha, beneficiario y tarifa. Los kilos capturados y confirmados se presentan por separado. Los avisos incluyen Corte y Canastos y el Estibador asignado puede consultar los gastos del viaje y por folio según su acceso. |
| Entrega y facturación | La remisión estimada documenta la salida por variedad. El ticket de fábrica confirmado respalda la cantidad facturable. La remisión conserva los datos del emisor y su PDF al emitir. Las correcciones posteriores conservan las versiones y el motivo. |
| Cancelación | El Estibador puede cancelar un viaje sin remisiones emitidas y solicita aprobación cuando ya existen. Al cancelar, el viaje pasa al historial. La revisión de documentos y saldos determina los movimientos que pueden continuar. |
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

Para el [escenario integral](analisis-funcional.md#escenario-integral-para-validar-el-flujo-y-el-diseño), la remisión 00057 registra 8,745 kg de Cayena Lisa y 10,180 kg de MD2 a $7.20/kg, por $136,260.00. El pesaje de planta arroja 18,430 kg y una diferencia de 495 kg contra la salida. La venta definitiva a $6.85/kg da $126,245.50 de subtotal y $124,667.43 por conciliar tras la retención de $1,578.07. Un depósito aplicado por el importe por conciliar liquida el saldo.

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

## Siguiente sesión

1. **Validar la precarga del ticket de fábrica en navegador.** Usar un viaje abierto de prueba con remisión y un ticket de planta guardado. En **Entrega y cierre → Corregir ticket de fábrica**, comprobar que el folio, la fecha, el bruto, la tara, los descuentos y el neto coincidan con el registro. Puede usarse `F-28983` con los valores de la tabla. Abrir y cotejar los campos sin guardar una corrección. Al terminar, registrar el resultado en el [estado de implementación](estado-implementacion.md#precarga-de-gastos-y-tickets-por-viaje-y-folio). La compilación ya pasó.
2. **Flete por cobrar.** La implementación sigue pendiente de confirmación con el contador. El [caso de dos viajes](analisis-funcional.md#flete-por-cobrar-de-dos-viajes--pendiente-de-confirmación-con-el-contador) reúne las preguntas sobre quién factura, qué aplica para Carta Porte y cómo se concilian el adelanto y el depósito.
3. **Folios históricos de prueba.** El estado de implementación registra cómo se resolvieron los cuatro grupos duplicados de Piñas del Sur en Supabase local, conservando los identificadores y el gasto vinculado. Consultar ese antecedente si aparecen duplicados en otra instalación.
