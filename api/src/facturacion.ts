import { z } from 'zod';
import PDFDocument from 'pdfkit';
import type postgres from 'postgres';

const requerido = z.string().trim().min(1).max(240);
const opcional = z.string().trim().max(400).default('');
export const fichaFiscal = z.object({
  alias: requerido, razon: requerido, rfc: opcional, domicilio: requerido,
  ciudad: requerido, estado: opcional, cp: opcional,
});
export const fichaFacturacion = z.object({
  tipo: z.enum(['emisor', 'cliente']), datos: fichaFiscal,
  activa: z.boolean(), predeterminada: z.boolean(),
}).superRefine((ficha, ctx) => {
  if (ficha.tipo === 'emisor' && (!/^[A-ZÑ&0-9]{12,13}$/i.test(ficha.datos.rfc) ||
    !/^\d{5}$/.test(ficha.datos.cp) || !ficha.datos.estado)) {
    ctx.addIssue({ code: 'custom', message: 'Completa el RFC, estado y código postal del emisor.' });
  }
  if (ficha.predeterminada && (!ficha.activa || ficha.tipo !== 'emisor')) {
    ctx.addIssue({ code: 'custom', message: 'Solo un emisor activo puede ser predeterminado.' });
  }
});
export const borradorRemision = z.object({
  ticketPrincipal: z.uuid().optional(), emisorId: z.uuid(), clienteId: z.uuid().optional(), emisor: fichaFiscal, cliente: fichaFiscal,
  fecha: z.iso.date(), lugar: requerido, orden: opcional, concepto: requerido,
  identificador: opcional, descripcion: opcional, vehiculo: opcional, placas: opcional,
  conductor: opcional, identificacion: opcional, origen: opcional, brix: opcional,
  anotaciones: z.string().trim().max(1600).default(''),
  tarifa: z.string().regex(/^\d{1,9}(\.\d{1,4})?$/).refine(valor => Number(valor) > 0),
});

export async function cargaRemision(sql: postgres.TransactionSql, viaje: string, tarifa: string) {
  const [carga] = await sql`
    with variedades as (
      select variedad,sum(kg) kg,bool_and(peso_confirmado_en is not null) confirmado
      from campo.compras where cancelada_en is null and viaje=${viaje} group by variedad
    )
    select sum(kg)::text kg,bool_and(confirmado) confirmado,
      jsonb_agg(jsonb_build_object('variedad',variedad,'kg',kg::text,
        'importe',round(kg*${tarifa}::numeric/1000,2)::text) order by variedad) variedades,
      (sum(round(kg*${tarifa}::numeric/1000,2)))::text importe,
      (${tarifa}::numeric/1000)::text precio,
      (select jsonb_agg(jsonb_build_object('id',id,'folio',folio,'variedad',variedad,'kg',kg::text) order by folio)
        from campo.compras where viaje=${viaje} and cancelada_en is null) comprobantes
    from variedades`;
  return carga;
}

const unidades = ['','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce',
  'trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve','veinte','veintiuno','veintidós',
  'veintitrés','veinticuatro','veinticinco','veintiséis','veintisiete','veintiocho','veintinueve'];
const decenas = ['','','','treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'];
const centenas = ['','ciento','doscientos','trescientos','cuatrocientos','quinientos','seiscientos','setecientos','ochocientos','novecientos'];
const apocopar = (texto: string) => texto.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
function letras(n: number): string {
  if (n < 30) return unidades[n];
  if (n < 100) return decenas[Math.floor(n / 10)] + (n % 10 ? ' y ' + letras(n % 10) : '');
  if (n === 100) return 'cien';
  if (n < 1000) return [centenas[Math.floor(n / 100)], letras(n % 100)].filter(Boolean).join(' ');
  for (const [base, singular, plural] of [[1e12,'un billón','billones'],[1e6,'un millón','millones'],[1000,'mil','mil']] as const) {
    if (n >= base) {
      const bloque = Math.floor(n / base);
      return [bloque === 1 ? singular : apocopar(letras(bloque)) + ' ' + plural, letras(n % base)].filter(Boolean).join(' ');
    }
  }
  return '';
}

const dinero = new Intl.NumberFormat('es-MX', { style:'currency', currency:'MXN' });
const kilos = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 });
type Impreso = z.infer<typeof borradorRemision> & { folio: string; total: string; precio: string;
  partidas: { variedad: string; kg: string; importe: string }[];
  comprobantes?: {folio:string;kg:string;variedad:string}[] };

type ImpresoCompra = { fecha: string; folio: string; total: string; productor: string; viaje: string;
  tickets: { folio:string; finca:string; variedad:string; kg:string; tarifa:string; importe:string }[] };

export function pdfRemision(nota: Impreso | ImpresoCompra): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ size:'LETTER', margin:52, info:{ Title:'Remisión ' + nota.folio } });
    const partes: Buffer[] = [];
    pdf.on('data', parte => partes.push(parte));
    pdf.on('error', reject);
    pdf.on('end', () => resolve(Buffer.concat(partes)));
    const ancho = 508;
    const titulo = (texto: string) => { pdf.moveDown().fillColor('#315d92').font('Helvetica-Bold').fontSize(12).text(texto); };
    const linea = (etiqueta: string, valor: string) => {
      pdf.fillColor('#222222').fontSize(10).font('Helvetica-Bold').text(etiqueta + '  ', { continued:true });
      pdf.font('Helvetica').text(valor || '—');
    };
    const domicilio = (ficha: Impreso['cliente']) => [ficha.domicilio,ficha.ciudad,ficha.estado,ficha.cp].filter(Boolean).join(', ');
    const fecha = new Intl.DateTimeFormat('es-MX',{dateStyle:'long',timeZone:'UTC'}).format(new Date(nota.fecha));
    if ('tickets' in nota) {
      pdf.font('Helvetica-Bold').fontSize(11).text(fecha,{align:'right'});
      titulo('REMISIÓN DE COMPRA');
      linea('Productor',nota.productor);
      linea('Viaje',nota.viaje);
      pdf.fillColor('#9b2525').font('Helvetica-Bold').text('Folio  ' + nota.folio,{align:'right'});
    } else {
      pdf.font('Helvetica-Bold').fontSize(11).text(nota.lugar + ', ' + fecha,{align:'right'});
      titulo('DATOS FISCALES DEL CLIENTE');
      linea('Cliente', nota.cliente.razon);
      linea('Domicilio', nota.cliente.domicilio);
      linea('Ciudad', [nota.cliente.ciudad,nota.cliente.estado,nota.cliente.cp].filter(Boolean).join(', '));
      if (nota.cliente.rfc) linea('RFC', nota.cliente.rfc);
      pdf.fillColor('#9b2525').font('Helvetica-Bold').text('Folio  ' + nota.folio,{align:'right'});
      linea('Orden de compra',nota.orden || 'Pendiente');
      titulo('DATOS FISCALES DEL VENDEDOR');
      linea('Razón social',nota.emisor.razon);
      linea('RFC',nota.emisor.rfc);
      linea('Domicilio fiscal',domicilio(nota.emisor));
      titulo('PRODUCTO Y TRANSPORTE');
      linea('Concepto',nota.concepto);
      linea('Identificador',nota.identificador);
      linea('Descripción',nota.descripcion);
      linea('Tipo de vehículo',nota.vehiculo);
      linea('Placas',nota.placas);
      linea('Conductor',nota.conductor);
      if (nota.identificacion) linea('Identificación',nota.identificacion);
      linea('Origen',nota.origen);
      linea('Grados Brix',nota.brix);
    }
    const cabeceras = 'tickets' in nota
      ? ['Folio de compra · Finca · Variedad','Kilos','Precio por t','Importe']
      : ['Variedad','Kilos','Precio por kg','Importe'];
    const fila = (valores: string[], cabecera = false) => {
      const anchos = [200,90,105,113];
      pdf.font(cabecera ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
      const alto = Math.max(...valores.map((v,i)=>pdf.heightOfString(v,{width:anchos[i]-12}))) + 12;
      if (pdf.y + alto > 730) {
        pdf.addPage();
        if (!cabecera) fila(cabeceras,true);
        pdf.font(cabecera ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
      }
      const y = pdf.y;
      let x = 52;
      if (cabecera) pdf.rect(x,y,ancho,alto).fill('#e8eef6');
      valores.forEach((valor,i) => {
        pdf.fillColor('#222222').text(valor,x+6,y+6,{width:anchos[i]-12,align:i ? 'right' : 'left'});
        x += anchos[i];
      });
      pdf.moveTo(52,y+alto).lineTo(560,y+alto).strokeColor('#ccd6e3').stroke();
      pdf.x = 52;
      pdf.y = y + alto;
    };
    pdf.moveDown();
    fila(cabeceras,true);
    const formatoPrecio = new Intl.NumberFormat('es-MX',{minimumFractionDigits:2,maximumFractionDigits:7});
    if ('tickets' in nota) {
      for (const ticket of nota.tickets) fila([[ticket.folio,ticket.finca,ticket.variedad].join(' · '),
        kilos.format(Number(ticket.kg)),'$'+formatoPrecio.format(Number(ticket.tarifa)),dinero.format(Number(ticket.importe))]);
    } else {
      const precio = formatoPrecio.format(Number(nota.precio));
      for (const partida of nota.partidas) fila([partida.variedad,kilos.format(Number(partida.kg)),'$'+precio,dinero.format(Number(partida.importe))]);
      for (const ticket of nota.comprobantes ?? []) {
        if (pdf.y>710) pdf.addPage();
        linea('Ticket de origen',`${ticket.folio} · ${ticket.variedad} · ${kilos.format(Number(ticket.kg))} kg`);
      }
      if (nota.anotaciones) { pdf.moveDown(); linea('Anotaciones',nota.anotaciones); }
    }
    const [entero,centavos='00'] = nota.total.split('.');
    pdf.moveDown();
    const totalLetra = (apocopar(letras(Number(entero))) || 'cero') +
      (Number(entero) === 1 ? ' peso ' : ' pesos ') + centavos.padEnd(2,'0') + '/100 MXN';
    pdf.font('Helvetica-Bold').fontSize(10);
    const altoTotal = pdf.heightOfString('Total con letra  ' + totalLetra, {width:350}) + 16;
    if (pdf.y + altoTotal > 730) pdf.addPage();
    const yTotal = pdf.y;
    pdf.rect(52,yTotal,ancho,altoTotal).strokeColor('#68778c').stroke();
    pdf.moveTo(420,yTotal).lineTo(420,yTotal+altoTotal).stroke();
    pdf.fillColor('#222222').text('Total con letra  ' + totalLetra,60,yTotal+8,{width:350});
    pdf.text('Total  ' + dinero.format(Number(nota.total)),428,yTotal+8,{width:124,align:'right'});
    pdf.end();
  });
}
