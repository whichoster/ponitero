// Pruebas de integración contra los servicios de NestJS y PostgreSQL local.
// Cada corrida usa identificadores nuevos y revierte sus filas al finalizar.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { operacion, registrarOperacion, expediente, borradoresAlCierre } from '../api/dist/operacion.js';
import { guardarRemisionCompra } from '../api/dist/remisiones-compra.js';
import { cargaRemision } from '../api/dist/facturacion.js';
import { cobro, registrarCobro } from '../api/dist/cobranza.js';
import { previsualizarReversion } from '../api/dist/reversiones-cobranza.js';
import { guardarXml, relacionarXml, expedienteFiscal } from '../api/dist/expediente-archivos.js';
import { reporteNegocio } from '../api/dist/reportes-negocio.js';

const url = new URL(process.env.DATABASE_URL);
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname) && !url.search,
  'La prueba requiere una conexión directa a Supabase local.');
const db = postgres(url.href, { max: 1 });
const fin = new Error('Revertir las filas de prueba');
const marca = 'QA-' + randomUUID().slice(0,8);
const fecha = '2026-06-19';
const cliente = marca + '-Cliente';

function verificar(fila, esperados) {
  assert(fila, 'Falta la fila esperada');
  for (const [campo, esperado] of Object.entries(esperados)) {
    const valor = fila[campo];
    assert.equal(typeof esperado === 'number' && valor != null ? Number(valor) : valor, esperado, campo);
  }
}

async function validar(sql) {
  const [demo] = await sql`select b.id negocio,b.owner_id actor from campo.businesses b
    join auth.users u on u.id=b.owner_id where u.email='admin.a@campo.test'
    and b.deleted_at is null and b.status='aprobado'`;
  assert(demo, 'Ejecuta npm run demo y verifica que el negocio A esté aprobado.');
  const { negocio, actor } = demo;
  async function abrir(nombre, kg, venta, fleteChofer, compraSugerida, fleteCliente='0', dia=fecha) {
    const [fila] = await sql`insert into campo.trips(business_id,reference,customer,apertura,acuerdos)
      values(${negocio},${marca+nombre},${cliente},${sql.json({fecha:dia,kg,compraSugerida})},
        ${sql.json({fecha:dia,venta,fleteChofer,fleteCliente})}) returning id`;
    return fila.id;
  }
  const operar = (id,datos) => registrarOperacion(sql,id,negocio,operacion.parse(datos),'administrador',actor);
  const reporte = async nombre => (await reporteNegocio(sql,negocio,{desde:fecha,hasta:fecha})).filas
    .find(fila => fila.folio === marca+nombre);
  async function catalogo(tipo,nombre,datos={}) {
    const [fila] = await sql`insert into campo.catalogo_operativo(negocio,tipo,nombre,datos)
      values(${negocio},${tipo},${marca+nombre},${sql.json(datos)}) returning id,nombre`;
    return fila;
  }

  const diciembre = await abrir('-DIC','20000','6850','850',undefined,'0','2026-12-01');
  const plan = {accion:'simularCompra',kg:'20000',merma:'1',gastos:'0',partidas:[]};
  for (const [tarifa,gastos] of [['5000','2000'],['4500','12000']]) {
    const partidas = [{productor:'Oferta',kg:'20000',tarifa,gastos}];
    const { resultado } = await operar(diciembre,{...plan,partidas});
    verificar(resultado,{kg_recibidos:19800,venta:135630,flete_chofer:16830,costo_total:118830,
      reserva:1695.38,utilidad:15104.62,margen:11.14,carga_completa:true});
  }
  await assert.rejects(operar(diciembre,{...plan,accion:'guardarEscenario'}),/completar la carga/);
  verificar((await operar(diciembre,plan)).resultado,{margen:null});
  console.log('HU-07 · Ofertas de diciembre, objetivo incompleto y margen sin ingreso');

  const a = await catalogo('productor','-A');
  const b = await catalogo('productor','-B');
  const a1 = await catalogo('finca','-F1',{productor:a.id});
  const a2 = await catalogo('finca','-F2',{productor:a.id});
  const b1 = await catalogo('finca','-F3',{productor:b.id});
  const compra = (finca,folio,kg) => ({accion:'compra',finca:finca.nombre,fincaId:finca.id,
    folio:marca+folio,kg,variedad:'MD2',claveCaptura:randomUUID()});
  const sinPrecio = (await operar(diciembre,compra(b1,'-P','20000'))).nuevo;
  for (const accion of ['simularCompra','guardarEscenario']) {
    await assert.rejects(operar(diciembre,{...plan,accion}),/no tiene precio sugerido/);
  }
  await operar(diciembre,{accion:'aprobarPrecioCompra',ticket:sinPrecio.id,version:sinPrecio.version,tarifa:'4500'});
  verificar((await operar(diciembre,plan)).resultado,{costo_comprometido:90000,con_sugerido:0});

  const viaje = await abrir('-57','19000','7200','1000','4800');
  const op = datos => operar(viaje,datos);
  const ver = async () => (await expediente(sql,viaje)).resumen;
  const documento = datos => guardarRemisionCompra(sql,negocio,viaje,actor,{fecha,...datos});
  for (const [concepto,tarifa] of [['corte','180'],['estiba','120']]) {
    await op({accion:'tarifaGasto',ambito:'finca',referencia:a1.nombre,concepto,tarifa,motivo:marca});
  }
  const primera = {...compra(a1,'-A1','8745'),variedad:'Otra',descripcion:'Cayena Lisa',
    bruto:'20000',tara:'11250',descuentos:'5'};
  await assert.rejects(op({...primera,kg:'8746'}),/peso neto/);
  const { nuevo:t1,gastos } = await op(primera);
  assert.equal(t1.folio,'C-'+primera.folio);
  assert.equal((await op(primera)).nuevo.id,t1.id);
  const t2 = (await op(compra(a2,'-A2','1255'))).nuevo;
  const t3 = (await op(compra(b1,'-B','8925'))).nuevo;
  assert.equal(gastos.length,2);
  const corte = gastos.find(g=>g.concepto==='corte');
  const estiba = gastos.find(g=>g.concepto==='estiba');
  verificar(corte,{importe:1574.10});
  verificar(estiba,{importe:1049.40});
  for (const g of gastos) await op({accion:'asignarBeneficiarioGasto',gasto:g.id,beneficiario:marca});
  const lote = {accion:'resolverLoteGastos',estado:'aprobado',gastos:[corte.id,estiba.id]};
  await assert.rejects(op(lote),/Confirma el peso/);
  verificar(await ver(),{folio_viaje:marca+'-57',kg_capturados:18925,kg_comprados:0,kg_pendientes_confirmar:18925,
    kg_pendientes:75,gastos_aprobados:0,costo_compra:0,por_pagar_chofer:null});
  const intento = {accion:'gastos',ticket:t1.id,fecha,beneficiario:marca,origen:'directo',
    partidas:[{concepto:'canastos',cantidad:'7',tarifaUnitaria:'30'},{concepto:'corte',tarifa:'180'}]};
  await assert.rejects(sql.savepoint(q=>registrarOperacion(q,viaje,negocio,operacion.parse(intento),'administrador',actor)),
    {code:'23505'});
  assert.equal((await expediente(sql,viaje)).gastos.length,2);
  const { gastos:unidades } = await operar(diciembre,{...intento,ticket:sinPrecio.id,
    partidas:[intento.partidas[0],{concepto:'escalera',cantidad:'2',tarifaUnitaria:'25'}]});
  verificar(unidades[0],{importe:210});
  verificar(unidades[1],{importe:50});
  console.log('HU-08 a HU-11 · Pesaje, reintento, tarifas, bloqueo provisional, duplicado y unidades');

  for (const t of [t1,t2,t3]) {
    const { nuevo } = await op({accion:'confirmarCompra',ticket:t.id,version:t.version});
    if (t!==t3) await op({accion:'aprobarPrecioCompra',ticket:t.id,version:nuevo.version,tarifa:'5000'});
  }
  const sim = await op({...plan,kg:'18925',accion:'guardarEscenario'});
  verificar(sim.resultado,{costo_comprometido:92840,con_sugerido:1});
  verificar(await ver(),{costo_compra:50000,kg_comprados:18925,kg_pendientes_confirmar:0});
  const emitir = t => documento({accion:'emitir',ticket:t.id,productor:t.productor});
  const d1 = await emitir(t1);
  assert.equal(d1.folio,t1.folio);
  await emitir(t2);
  await assert.rejects(emitir(t3),/aprueba el precio/);
  const carga = await cargaRemision(sql,viaje,'7200');
  verificar(carga,{confirmado:true,kg:18925,importe:136260,precio:7.20});
  verificar(carga.variedades.find(v=>v.variedad==='MD2'),{kg:10180,importe:73296});
  // El controlador de emisión y el render de entrega se prueban en el navegador.
  // Aquí se prepara la instantánea que consumen los servicios de recepción.
  await sql`insert into campo.remisiones_entrega(viaje,negocio,folio,fecha,kg,datos_salida)
    values(${viaje},${negocio},${t1.folio},${fecha},${carga.kg},${sql.json({...carga,tarifa:'7200'})})`;
  await op({accion:'aprobarPrecioCompra',ticket:t3.id,version:t3.version+1,tarifa:'4800'});
  await emitir(t3);
  verificar(await ver(),{saldo_productor_documentado:92840,costo_compra:92840});
  const {remisiones} = await expediente(sql,viaje);
  const centavos = valor => Math.round(Number(valor)*100);
  assert.equal(remisiones.reduce((s,r)=>s+centavos(r.reserva_sugerida),0),centavos(sim.resultado.reserva));
  console.log('HU-07, HU-12 y HU-14 · Precio sugerido, tres remisiones de compra y salida por variedad');

  const planta = {accion:'ticketFabrica',folio:marca+'-28983',fecha,bruto:'31860',tara:'13430',descuentos:'0',kg:'18430'};
  const { nuevo:pesaje } = await op(planta);
  verificar(pesaje,{folio:'F-'+planta.folio,confirmado_en:null});
  const recepcion = {accion:'recepcion',folio:t1.folio,fecha,sap:marca,orden:marca,kgCorreo:'18430',precio:'6850'};
  await assert.rejects(op(recepcion),/Confirma el peso de planta/);
  await op({accion:'confirmarPlanta',folio:pesaje.folio,fecha,kg:planta.kg});
  await assert.rejects(op(recepcion),/motivo/);
  await op({...recepcion,motivo:marca});
  await op({accion:'abono',importe:'14430',fecha,referencia:marca});
  verificar(await ver(),{venta_confirmada:126245.50,merma_kg:495,merma_pct:2.62,
    diferencia_salida_planta:495,flete_chofer:18430,por_pagar_chofer:4000,por_recuperar_chofer:0});
  await assert.rejects(op({accion:'cierre',motivo:marca}),/aprueba todos/);
  const aprobar = gasto => op({accion:'resolverGasto',gasto,estado:'aprobado'});
  await aprobar(corte.id);
  await assert.rejects(op(lote),/selección cambió/);
  verificar(await ver(),{gastos_aprobados:1574.10,gastos_pendientes:1});
  await aprobar(estiba.id);
  verificar(await ver(),{gastos_aprobados:2623.50,costo:113893.50,resultado_producto:12352,
    resultado_total:12352,margen_producto:9.78,margen_total:9.78});
  console.log('HU-11 y HU-15 a HU-17 · Recepción, lote desactualizado, costo, merma y margen');

  const cobrar = datos => registrarCobro(sql,negocio,cobro.parse({fecha,...datos}),actor);
  const uuid = randomUUID();
  const factura = await cobrar({accion:'documento',concepto:'producto',referencia:uuid,fechaEnvio:fecha,
    lineas:[{viaje,retencion:'1578.07'}]});
  const xml = `<Comprobante Total="124667.43" Moneda="MXN" TipoDeComprobante="I" Fecha="${fecha}T12:00:00">
    <Emisor Rfc="PRUEBA1"/><Receptor Rfc="PRUEBA2"/>
    <Conceptos><Concepto Cantidad="18.43" ClaveUnidad="TNE"/></Conceptos>
    <Complemento><TimbreFiscalDigital UUID="${uuid}"/></Complemento></Comprobante>`;
  await guardarXml(sql,negocio,actor,{nombre:'prueba.xml',archivo:Buffer.from(xml).toString('base64')});
  await relacionarXml(sql,negocio,actor,{uuid,tipo:'factura',registro:factura.id});
  const conciliacion = (await expedienteFiscal(sql,negocio)).archivos.find(a=>a.uuid===uuid);
  verificar(conciliacion,{kg_xml:18430,kg_planta:18430,diferencia_kg:0,diferencia:0,registrado:124667.43});
  const borrador = {accion:'guardarBorradorGasto',fecha,concepto:'corte',beneficiario:marca,tarifa:'125'};
  await op(borrador);
  const anterior = await borradoresAlCierre(sql,viaje);
  await assert.rejects(op({accion:'cierre',motivo:marca}),/Confirma el descarte/);
  await op({...borrador,tarifa:'130'});
  await assert.rejects(op({accion:'cierre',motivo:marca,confirmarDescarte:anterior.huella}),/borradores cambiaron/);
  const vigente = await borradoresAlCierre(sql,viaje);
  const cierre = await op({accion:'cierre',motivo:marca,confirmarDescarte:vigente.huella});
  assert.equal(cierre.borradoresDescartados.length,1);
  verificar(cierre.borradoresDescartados[0],{tarifa:130});
  verificar(await reporte('-57'),{estado:'Cerrado',por_cobrar:124667.43,por_pagar:96840,utilidad:12352});
  await op({accion:'abono',importe:'4000',fecha,referencia:marca+'-final'});
  const fondo = await cobrar({accion:'fondo',cliente,tipo:'deposito',importe:'124667.43',referencia:marca});
  verificar(await ver(),{saldo_producto:124667.43,por_pagar_chofer:0,costo:113893.50});
  const pago = await cobrar({accion:'aplicar',fondo:fondo.id,documento:factura.id,referencia:marca,
    partidas:[{viaje,importe:'124667.43'}]});
  verificar(await reporte('-57'),{por_cobrar:0,por_pagar:92840,utilidad:12352});
  const reverso = {accion:'revertir',tipo:'movimiento',id:pago.movimientos[0],motivo:marca};
  await previsualizarReversion(sql,negocio,actor,cobro.parse({...reverso,fecha,simular:true}));
  verificar(await ver(),{saldo_producto:0});
  await cobrar(reverso);
  verificar(await ver(),{saldo_producto:124667.43,resultado_total:12352});
  const pagoA = {accion:'pagar',documento:d1.id,productor:a.nombre,importe:'20000',referencia:marca};
  await documento(pagoA);
  assert.equal((await documento(pagoA)).existente,true);
  verificar(await ver(),{saldo_productor_documentado:72840,costo:113893.50});
  verificar(await reporte('-57'),{por_pagar:72840});
  console.log('HU-17, HU-20, HU-21, HU-23 y HU-24 · Cierre, XML sintético, informe, liquidación y reversión');

  // Una corrección de origen y un cotejo de planta desactualizado, en otro viaje.
  const control = await abrir('-control','19000','6850','1000','5000','850');
  const controlar = datos => operar(control,datos);
  const entrada = compra(b1,'-base','10000');
  const {nuevo:base} = await controlar(entrada);
  await controlar({accion:'aprobarPrecioCompra',ticket:base.id,version:base.version,tarifa:'5000'});
  await controlar({accion:'confirmarCompra',ticket:base.id,version:base.version+1});
  await guardarRemisionCompra(sql,negocio,control,actor,{accion:'emitir',ticket:base.id,productor:b.nombre,fecha});
  await controlar({...entrada,accion:'corregirCompra',ticket:base.id,version:base.version+2,kg:'9000',motivo:marca});
  const {nuevo:otro} = await controlar(compra(b1,'-otro','10000'));
  await controlar({accion:'aprobarPrecioCompra',ticket:otro.id,version:otro.version,tarifa:'5000'});
  verificar(await reporte('-control'),{compras:95000,por_pagar:100000});
  await controlar({accion:'abono',fecha,referencia:marca,importe:'20000'});
  await controlar({...planta,folio:marca+'-otro',kg:'18000',bruto:'31430'});
  verificar((await expediente(sql,control)).resumen,{por_pagar_chofer:0,por_recuperar_chofer:2000,merma_kg:null});
  await sql`insert into campo.remisiones_entrega(viaje,negocio,folio,fecha,kg,datos_salida)
    values(${control},${negocio},${base.folio},${fecha},18000,'{"tarifa":"6850"}')`;
  await controlar({...recepcion,folio:base.folio,sap:marca+'-otro',kgCorreo:'18000'});
  verificar(await reporte('-control'),{ventas:123300,flete_cliente:15300,por_cobrar:138600});
  await sql`update campo.tickets_fabrica set confirmado_en=confirmado_en+interval '1 second' where viaje=${control}`;
  verificar(await reporte('-control'),{ventas:0,flete_cliente:0,por_cobrar:0});
  console.log('HU-12, HU-15, HU-16 y HU-24 · Saldo por ticket, excedente del chofer y cotejo vencido');

  // El ejemplo solo prueba el cobro operativo, sin presuponer un tratamiento fiscal.
  const viajes = [];
  for (const sufijo of ['-F1','-F2']) {
    const id = await abrir(sufijo,'20000','6850','850',undefined,'1000');
    viajes.push(id);
    const folio = 'C-'+marca+sufijo;
    await sql`insert into campo.remisiones_entrega(viaje,negocio,folio,fecha,kg,datos_salida)
      values(${id},${negocio},${folio},${fecha},20000,'{"tarifa":"6850"}')`;
    const {nuevo} = await operar(id,{...planta,folio:marca+sufijo,kg:'20000',bruto:'33430'});
    await operar(id,{accion:'confirmarPlanta',folio:nuevo.folio,fecha,kg:'20000'});
    await operar(id,{...recepcion,folio,sap:marca+sufijo,kgCorreo:'20000'});
  }
  const flete = await cobrar({accion:'documento',concepto:'flete',referencia:marca,fechaEnvio:fecha,
    lineas:viajes.map(viaje=>({viaje}))});
  const pendiente = async () => (await sql`select saldo,adelanto_agrupado from campo.saldos_documento_cobro
    where id=${flete.id}`)[0];
  verificar(await pendiente(),{saldo:40000});
  const adelanto = await cobrar({accion:'fondo',cliente,tipo:'adelanto',temporada:'Prueba',importe:'10000',referencia:marca+'-A'});
  const aplicar = (fondo,partidas) => cobrar({accion:'aplicar',documento:flete.id,fondo:fondo.id,referencia:fondo.id,partidas});
  await assert.rejects(aplicar(adelanto,[{viaje:viajes[0],importe:'10000'}]),/encabezado/);
  await aplicar(adelanto,[{importe:'10000'}]);
  verificar(await pendiente(),{saldo:30000,adelanto_agrupado:10000});
  const ingreso = await cobrar({accion:'fondo',cliente,tipo:'deposito',importe:'30000',referencia:marca+'-D'});
  await aplicar(ingreso,[{viaje:viajes[0],importe:'10000'},{viaje:viajes[1],importe:'20000'}]);
  verificar(await pendiente(),{saldo:0,adelanto_agrupado:10000});
  for (const sufijo of ['-F1','-F2']) verificar(await reporte(sufijo),{flete_cliente:20000,por_cobrar:137000});
  console.log('HU-20, HU-21 y HU-24 · Flete de dos viajes, adelanto único y depósito desglosado');
}

try {
  await db.begin(async sql => {
    await validar(sql);
    throw fin;
  });
} catch (error) {
  if (error !== fin) throw error;
  const [control] = await db`select count(*)::int n from campo.trips where customer=${cliente}`;
  assert.equal(control.n,0);
  console.log('Validación completa. La transacción de prueba se revirtió.');
} finally {
  await db.end();
}
