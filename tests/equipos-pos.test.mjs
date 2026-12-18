import test from 'node:test';
import assert from 'node:assert/strict';
import { codigoBusqueda, productoEscaneado } from '../src/app/admin/ventas/lector-fisico.ts';
import { documentoTicket, ticketPrueba } from '../src/app/admin/ventas/ticket-termico.ts';

test('UPC, EAN, etiquetas internas y ceros iniciales',()=>{
  assert.equal(codigoBusqueda(' 036000291452 '),'0036000291452');
  const p={sku:'PER-01',codigoBarras:'0036000291452'};
  const interno={sku:'PER-02',codigoBarras:'0012906'};
  assert.equal(productoEscaneado([p,interno],'036000291452'),p);
  assert.equal(productoEscaneado([p,interno],'0012906'),interno);
  assert.equal(productoEscaneado([p,interno],'per-02'),interno);
  assert.equal(productoEscaneado([p,interno],'12906'),undefined);
  assert.equal(productoEscaneado([p,interno],'PER'),undefined);
});
test('código exacto gana al SKU y no agrega coincidencias ambiguas',()=>{
  const barra={sku:'ABC',codigoBarras:'X123'};
  const sku={sku:'X123',codigoBarras:'Y123'};
  assert.equal(productoEscaneado([sku,barra],'X123'),barra);
  assert.equal(productoEscaneado([barra,{sku:'OTRO',codigoBarras:'X123'}],'X123'),undefined);
});
test('ticket de 58 y 80 mm, QR, importes y escape de contenido',()=>{
  const t=ticketPrueba();
  t.articulos[0].nombre='<script>alert(1)</script>';
  for(const ancho of [58,80]){
    const html=documentoTicket(t,ancho);
    assert.ok(html.includes('width:'+(ancho===58?48:72)+'mm'));
    assert.ok(html.includes('S/ 19.90'));
    assert.ok(html.includes('NO ES COMPROBANTE TRIBUTARIO'));
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(!html.includes('<script>alert(1)'));
    assert.ok(html.includes('<svg'));
    assert.ok(html.includes('papel de '+ancho+' mm'));
  }
  assert.ok(documentoTicket(t,58,true).includes('PRUEBA · NO ES UNA VENTA'));
});
