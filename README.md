# ponitero

Aplicación de control de viajes de piña. El expediente conecta planeación, tickets de báscula, compras, gastos, remisiones, recepción, pagos y cobranza. NestJS aplica permisos y reglas con PostgreSQL. Next.js presenta los resultados. El entorno local utiliza Supabase.

Para retomar el proyecto, empieza por las [historias de usuario](docs/historias-usuario.md), la [definición funcional y sus cálculos](docs/analisis-funcional.md) y la [guía de continuidad](docs/continuidad.md).

## Arrancar en Mac

Abre Docker Desktop. Instala Node.js 22 o posterior con npm. Desde esta carpeta ejecuta:

```bash
npm ci
npm run db:start
npm run db:configure
npm run demo
npm run dev
```

Para aplicar migraciones nuevas a una instancia local que ya está en ejecución, usa `npm exec -- supabase migration up --local` desde la raíz.

Abre http://localhost:3000. La documentación de la API está en http://localhost:3001/docs. El comando de configuración crea `api/.env` una sola vez. Si el archivo ya existe y corresponde a tu instalación, continúa con el siguiente paso.

La configuración de Supabase usa el identificador local `ponitero`. Si abriste la versión anterior, sus registros siguen en la instancia identificada como `campo-costos`. Para usar ambos proyectos con los mismos puertos, detén la instancia anterior antes de iniciar la nueva.

## Cuentas de ejemplo

Todas usan la contraseña `CampoDemo2026!` y se crean solo en la base local.

| Cuenta | Acceso |
|---|---|
| `super@campo.test` | Administrar estados y consultar ambos negocios |
| `admin.a@campo.test` | Dueño de Piñas del Sur |
| `encargado.a@campo.test` | Consultar el viaje DEMO-A-1 |
| `admin.b@campo.test` | Dueño de Fruta de la Costa |
| `encargado.b@campo.test` | Consultar el viaje DEMO-B-1 |

Para probar el alta, registra un negocio como titular y apruébalo como Superadministrador. El Dueño puede incorporar cuentas confirmadas. Un Encargado habilitado puede solicitar un viaje. Al aprobarse aparece entre los viajes que tiene asignados.

## Expediente del viaje

Entra como Dueño o Administración y registra el viaje. Si faltan datos de un viaje anterior, usa **Completar apertura**. Guarda una estimación, elige la finca y captura los tickets. Al confirmar los pesos se puede emitir la remisión estimada de entrega. Cada remisión de compra exige además el precio aprobado de su ticket. En planta, confirma el neto, coteja la recepción y registra el precio definitivo. Al cerrar, revisa los gastos y los saldos que siguen pendientes.

Las tarifas por tonelada se aplican a kilos divididos entre 1,000. Canastos y Escalera usan cantidad por tarifa unitaria. PostgreSQL calcula en decimales y redondea los cargos a centavos de MXN. La primera estimación alimenta el reparto sugerido de la reserva comercial. Los pagos reducen saldos y conservan el costo pactado.

En **Planear la compra** puedes comparar ofertas por utilidad y margen estimados después de la reserva. En el expediente, Administración puede configurar tarifas sugeridas de gasto por viaje, finca o productor. Desde el menú del negocio, **Exportar viajes** descarga sus expedientes en JSON.

## Comprobar los cambios

Con las migraciones y el negocio de demostración A disponibles en Supabase local, ejecuta en la raíz las dos comprobaciones.

```bash
npm run validar:historias
npm run build
```

La primera compila la API y ejecuta casos de integración con datos sintéticos en una transacción que se revierte. La segunda compila API y web. Para revisar la cobertura, consultar el [estado de implementación](docs/estado-implementacion.md).

## Documentación

Consulta el [índice de documentación](docs/README.md) y las [instrucciones para agentes](AGENTS.md).
