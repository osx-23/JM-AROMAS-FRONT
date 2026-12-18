import { BarcodeFormat, QRCodeWriter } from '@zxing/library';

export type AnchoTicket = 58 | 80;
export interface TicketImprimible {
  codigo:string; medioPago:string; total:number; creadoEn:string;
  articulos:Array<{sku:string;nombre:string;cantidad:number;precioUnitario:number;totalLinea:number}>;
}

const CLAVE_ANCHO='jm-aromas.ticket.ancho';
const URL_TIENDA='https://jmaromas.shop/';
export function leerAnchoTicket():AnchoTicket {
  try{return localStorage.getItem(CLAVE_ANCHO)==='80'?80:58;}catch{return 58;}
}
export function guardarAnchoTicket(ancho:AnchoTicket):void {
  try{localStorage.setItem(CLAVE_ANCHO,String(ancho));}catch{/* Preferencia local opcional. */}
}
const escapar=(v:unknown)=>String(v??'').replace(/[&<>"']/g,
  ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]||ch));
const dinero=(v:number)=>'S/ '+Number(v).toFixed(2);

export function documentoTicket(t:TicketImprimible, ancho:AnchoTicket, prueba=false):string {
  // El tamaño de papel se selecciona en el controlador/servicio de impresión.
  // Reservamos margen del cabezal: 48 mm útiles en 58 mm, 72 mm en 80 mm.
  const util=ancho===80?72:48;
  const matriz=new QRCodeWriter().encode(URL_TIENDA,BarcodeFormat.QR_CODE,37,37,new Map());
  const cuadrados:string[]=[];
  for(let y=0;y<matriz.getHeight();y++)for(let x=0;x<matriz.getWidth();x++)
    if(matriz.get(x,y))cuadrados.push('<rect x="'+x+'" y="'+y+'" width="1" height="1"/>');
  const qr='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+matriz.getWidth()+' '+matriz.getHeight()+'" width="30mm" height="30mm" role="img" aria-label="QR para visitar JM Aromas" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><g fill="black">'+cuadrados.join('')+'</g></svg>';
  const filas=t.articulos.map(a=>`<li><strong>${escapar(a.nombre)}</strong><small>${escapar(a.sku)}</small><div class="importe"><span>${escapar(a.cantidad)} × ${dinero(a.precioUnitario)}</span><b>${dinero(a.totalLinea)}</b></div></li>`).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${prueba?'Prueba de impresión':'Ticket '+escapar(t.codigo)}</title>
  <style>
  @page{size:auto;margin:0}
  *{box-sizing:border-box}body{margin:0;font:11px/1.4 Arial,sans-serif;color:#000;background:white}
  .ticket{width:${util}mm;max-width:100%;margin:0 auto;padding:2mm 0;overflow-wrap:anywhere}
  h1,p{text-align:center;margin:4px 0}h1{font-size:17px;letter-spacing:.03em}.nota{font-size:9px}
  .prueba{font-weight:bold;border:1px solid #000;padding:3px}
  ul{margin:8px 0;padding:0;list-style:none;border-top:1px dashed black}
  li{padding:5px 0;border-bottom:1px dashed black;break-inside:avoid}
  small{display:block;font-size:9px}.importe{display:flex;justify-content:space-between;gap:3px;align-items:baseline}
  .importe b{white-space:nowrap}.total{font-size:14px;font-weight:bold;text-align:right;margin:8px 0}
  .qr{text-align:center;break-inside:avoid}.qr svg{display:block;margin:4px auto;max-width:100%}
  .acciones{text-align:center;margin:15px auto;padding:12px;max-width:370px}
  button{background:#684b39;color:white;border:0;padding:12px 18px;font:inherit;border-radius:8px;cursor:pointer}
  @media screen{body{padding:12px}.ticket{border:1px solid #ddd;padding:2mm 1mm;box-sizing:content-box;max-width:95%}}
  @media print{.acciones{display:none}.ticket{margin:0 auto}}
  </style></head><body>
  <main class="ticket"><h1>JM AROMAS</h1>
  ${prueba?'<p class="prueba">PRUEBA · NO ES UNA VENTA</p>':'<p class="nota">TICKET DE VENTA · NO ES COMPROBANTE TRIBUTARIO</p>'}
  <p>${escapar(t.codigo)}</p><p>${escapar(new Date(t.creadoEn).toLocaleString('es-PE',{timeZone:'America/Lima'}))}</p>
  <p>Pago: ${escapar(t.medioPago)}</p>
  <ul>${filas}</ul><div class="total">TOTAL: ${dinero(t.total)}</div>
  <p>Gracias por tu compra.</p><div class="qr"><p>Visita nuestra tienda</p>${qr}<p>jmaromas.shop</p></div></main>
  <div class="acciones"><p>Selecciona la impresora, papel de ${ancho} mm, escala 100 % y sin encabezados ni pies. También puedes guardar como PDF si tu dispositivo lo permite.</p>
  <button type="button" onclick="window.print()">Imprimir / guardar PDF</button></div></body></html>`;
}

/** Vista previa en ventana de impresión; sin registrar ventas ni asumir conexión física. */
export function abrirTicket(t:TicketImprimible, ancho:AnchoTicket, prueba=false):boolean {
  const doc=documentoTicket(t,ancho,prueba);
  const ventana=window.open('','_blank','width=420,height=700');
  if(!ventana)return false;
  ventana.document.open();ventana.document.write(doc);ventana.document.close();ventana.focus();
  // Si el navegador bloquea la apertura directa del diálogo, queda el botón de la vista previa.
  try{ventana.print();}catch{/* Vista previa disponible para impresión manual. */}
  return true;
}
export function ticketPrueba():TicketImprimible {
  return {codigo:'PRUEBA DE IMPRESIÓN',medioPago:'PRUEBA',total:19.90,creadoEn:new Date().toISOString(),
    articulos:[{sku:'DEMO-001',nombre:'Producto de demostración',cantidad:1,precioUnitario:19.90,totalLinea:19.90}]};
}
