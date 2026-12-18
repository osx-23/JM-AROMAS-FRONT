interface ProductoConCodigo { codigoBarras:string|null; sku:string; }
export function normalizarLectura(texto:string):string {
  return texto.trim().toUpperCase();
}
export function codigoBusqueda(texto:string):string {
  const valor=normalizarLectura(texto);
  return /^\d{12}$/.test(valor)?'0'+valor:valor;
}
/** Prioriza el código de barras exacto; nunca agrega una coincidencia parcial. */
export function productoEscaneado<T extends ProductoConCodigo>(productos:T[], texto:string):T|undefined {
  const valor=normalizarLectura(texto);
  const normalizado=codigoBusqueda(valor);
  const barras=productos.filter(p=>normalizarLectura(p.codigoBarras??'')===normalizado);
  if(barras.length===1)return barras[0];
  if(barras.length>1)return undefined;
  const sku=productos.filter(p=>normalizarLectura(p.sku)===valor);
  return sku.length===1?sku[0]:undefined;
}
