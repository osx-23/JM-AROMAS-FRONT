import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { CatalogoService, ProductoApi } from '../../tienda/data-access/catalogo.service';

interface TemaVisual {
  id: 'marfil' | 'nocturno' | 'rosa' | 'ambar';
  nombre: string;
  fondoTop: string;
  fondoBottom: string;
  tarjeta: string;
  textoPrincipal: string;
  textoSecundario: string;
  acento: string;
  acentoTexto: string;
  borde: string;
}

const TEMAS: TemaVisual[] = [
  {
    id: 'marfil',
    nombre: 'Marfil',
    fondoTop: '#FAF6F0',
    fondoBottom: '#EFE6D8',
    tarjeta: '#FFFFFF',
    textoPrincipal: '#1F1A17',
    textoSecundario: '#6E6259',
    acento: '#1F1A17',
    acentoTexto: '#FAF6F0',
    borde: '#E5DACB'
  },
  {
    id: 'nocturno',
    nombre: 'Nocturno',
    fondoTop: '#161419',
    fondoBottom: '#26212C',
    tarjeta: '#211D26',
    textoPrincipal: '#FAF7F2',
    textoSecundario: '#BEB4A9',
    acento: '#D4AF6A',
    acentoTexto: '#161419',
    borde: '#3A3242'
  },
  {
    id: 'rosa',
    nombre: 'Rosa',
    fondoTop: '#FDF4F5',
    fondoBottom: '#F5E1E6',
    tarjeta: '#FFFFFF',
    textoPrincipal: '#361E26',
    textoSecundario: '#7D5B66',
    acento: '#A64D68',
    acentoTexto: '#FFFFFF',
    borde: '#EED2D9'
  },
  {
    id: 'ambar',
    nombre: 'Ámbar',
    fondoTop: '#FBF3E8',
    fondoBottom: '#EAD3B3',
    tarjeta: '#FFFDF9',
    textoPrincipal: '#2E2012',
    textoSecundario: '#755A3E',
    acento: '#9B6224',
    acentoTexto: '#FFFFFF',
    borde: '#E6CFAF'
  }
];

@Component({
  selector: 'app-generador-estado-png',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './generador-estado-png.component.html',
  styleUrls: ['./generador-estado-png.component.css']
})
export class GeneradorEstadoPngComponent implements OnInit, AfterViewInit {
  private readonly catalogo = inject(CatalogoService);

  @ViewChild('canvasEstado') canvasRef?: ElementRef<HTMLCanvasElement>;

  readonly temas = TEMAS;
  temaId: TemaVisual['id'] = 'marfil';

  productos: ProductoApi[] = [];
  cargando = false;
  error = '';
  mensaje = '';
  avisoCors = false;
  puedeCompartir = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  productoId = '';
  imagenesDisponibles: string[] = [];
  imagenSeleccionadaUrl = '';
  imagenLocalDataUrl = '';
  private imagenCargada: HTMLImageElement | null = null;

  nombre = 'Nombre del perfume';
  marca = 'JM-AROMAS';
  detalle = '100 ml · Fragancia original';
  precio: number | null = 120;
  precioAnterior: number | null = null;
  etiqueta = 'DISPONIBLE';
  llamadoAccion = 'Pídelo por WhatsApp';

  ngOnInit(): void {
    void this.cargarProductos();
  }

  ngAfterViewInit(): void {
    this.dibujar();
  }

  get temaActual(): TemaVisual {
    return this.temas.find(t => t.id === this.temaId) ?? this.temas[0];
  }

  get porcentajeDescuento(): number | null {
    if (this.precio !== null && this.precioAnterior !== null && this.precioAnterior > this.precio && this.precio >= 0) {
      return Math.round(((this.precioAnterior - this.precio) / this.precioAnterior) * 100);
    }
    return null;
  }

  async cargarProductos(): Promise<void> {
    this.cargando = true;
    this.error = '';
    try {
      this.productos = await firstValueFrom(this.catalogo.listar());
      if (this.productos.length > 0 && !this.productoId) {
        this.productoId = this.productos[0].id;
        this.alSeleccionarProducto();
      }
    } catch {
      this.error = 'No se pudo cargar el catálogo. Igual puedes subir una foto y escribir los datos manualmente.';
    } finally {
      this.cargando = false;
    }
  }

  alSeleccionarProducto(): void {
    const prod = this.productos.find(p => p.id === this.productoId);
    if (!prod) return;

    this.nombre = prod.nombre;
    this.marca = prod.marca?.trim() || 'JM-AROMAS';

    const partesDetalle: string[] = [];
    if (prod.contenidoMl) partesDetalle.push(`${prod.contenidoMl} ml`);
    else if (prod.contenidoGramos) partesDetalle.push(`${prod.contenidoGramos} g`);
    if (prod.familiaOlfativa) partesDetalle.push(prod.familiaOlfativa);
    if (prod.publicoObjetivo) partesDetalle.push(this.etiquetaPublico(prod.publicoObjetivo));
    this.detalle = partesDetalle.join(' · ') || 'Fragancia original';

    this.precio = prod.precio;
    this.precioAnterior = prod.precioAnterior && prod.precioAnterior > prod.precio ? prod.precioAnterior : null;
    this.etiqueta = this.precioAnterior ? 'OFERTA ESPECIAL' : (prod.disponible ? 'DISPONIBLE' : 'PRÓXIMAMENTE');

    this.imagenesDisponibles = prod.imagenes ?? [];
    this.imagenLocalDataUrl = '';
    this.imagenSeleccionadaUrl = this.imagenesDisponibles[0] ?? '';
    this.cargarImagenDesdeUrl(this.imagenSeleccionadaUrl);
  }

  seleccionarImagen(url: string): void {
    this.imagenLocalDataUrl = '';
    this.imagenSeleccionadaUrl = url;
    this.cargarImagenDesdeUrl(url);
  }

  subirImagenLocal(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.error = 'Selecciona un archivo de imagen válido (JPG, PNG o WebP).';
      return;
    }
    this.error = '';
    this.avisoCors = false;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      this.imagenLocalDataUrl = dataUrl;
      this.cargarImagenDesdeUrl(dataUrl, false);
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  seleccionarTema(id: TemaVisual['id']): void {
    this.temaId = id;
    this.dibujar();
  }

  private cargarImagenDesdeUrl(url: string, esRemota = true): void {
    this.avisoCors = false;
    if (!url) {
      this.imagenCargada = null;
      this.dibujar();
      return;
    }
    const img = new Image();
    if (esRemota) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      this.imagenCargada = img;
      this.dibujar();
    };
    img.onerror = () => {
      this.imagenCargada = null;
      if (esRemota) {
        this.avisoCors = true;
      }
      this.dibujar();
    };
    img.src = url;
  }

  dibujar(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;
    const t = this.temaActual;

    // Fondo degradado vertical
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, t.fondoTop);
    grad.addColorStop(1, t.fondoBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Marco sutil exterior
    ctx.strokeStyle = t.borde;
    ctx.lineWidth = 3;
    this.roundRect(ctx, 48, 48, W - 96, H - 96, 42);
    ctx.stroke();

    // Cabecera JM-AROMAS
    ctx.textAlign = 'center';
    ctx.fillStyle = t.textoPrincipal;
    ctx.font = '700 44px Georgia, "Times New Roman", serif';
    ctx.fillText('JM · AROMAS', W / 2, 160);

    ctx.fillStyle = t.textoSecundario;
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('PERFUMERÍA ORIGINAL', W / 2, 202);

    // Etiqueta superior
    if (this.etiqueta.trim()) {
      const et = this.etiqueta.trim().toUpperCase().slice(0, 26);
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(et).width;
      const pw = tw + 64;
      const ph = 54;
      const px = (W - pw) / 2;
      const py = 250;
      ctx.fillStyle = t.acento;
      this.roundRect(ctx, px, py, pw, ph, 27);
      ctx.fill();
      ctx.fillStyle = t.acentoTexto;
      ctx.fillText(et, W / 2, py + 36);
    }

    // Contenedor de imagen del producto
    const imgBoxX = 110;
    const imgBoxY = 345;
    const imgBoxW = W - 220;
    const imgBoxH = 880;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = t.tarjeta;
    this.roundRect(ctx, imgBoxX, imgBoxY, imgBoxW, imgBoxH, 44);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = t.borde;
    ctx.lineWidth = 2;
    this.roundRect(ctx, imgBoxX, imgBoxY, imgBoxW, imgBoxH, 44);
    ctx.stroke();

    // Foto centrada con recorte redondeado sin deformar
    if (this.imagenCargada) {
      ctx.save();
      this.roundRect(ctx, imgBoxX + 16, imgBoxY + 16, imgBoxW - 32, imgBoxH - 32, 32);
      ctx.clip();
      this.dibujarImagenContain(
        ctx,
        this.imagenCargada,
        imgBoxX + 24,
        imgBoxY + 24,
        imgBoxW - 48,
        imgBoxH - 48
      );
      ctx.restore();
    } else {
      ctx.fillStyle = t.textoSecundario;
      ctx.font = '500 30px system-ui, -apple-system, sans-serif';
      ctx.fillText('Sube o selecciona una foto del producto', W / 2, imgBoxY + imgBoxH / 2);
    }

    // Globo de descuento
    const desc = this.porcentajeDescuento;
    if (desc !== null && desc > 0) {
      const bx = imgBoxX + imgBoxW - 92;
      const by = imgBoxY + 92;
      ctx.beginPath();
      ctx.arc(bx, by, 72, 0, Math.PI * 2);
      ctx.fillStyle = '#B91C1C';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 36px system-ui, -apple-system, sans-serif';
      ctx.fillText(`-${desc}%`, bx, by + 13);
    }

    // Marca
    let cursorY = 1300;
    if (this.marca.trim()) {
      ctx.fillStyle = t.textoSecundario;
      ctx.font = '600 28px system-ui, -apple-system, sans-serif';
      ctx.fillText(this.marca.trim().toUpperCase(), W / 2, cursorY);
      cursorY += 68;
    }

    // Nombre del producto (envuelto hasta 2 líneas)
    ctx.fillStyle = t.textoPrincipal;
    ctx.font = '700 58px Georgia, "Times New Roman", serif';
    cursorY = this.dibujarTextoMultilinea(ctx, this.nombre.trim() || 'Producto', W / 2, cursorY, 880, 68, 2);

    // Detalle (ml / familia olfativa)
    if (this.detalle.trim()) {
      cursorY += 12;
      ctx.fillStyle = t.textoSecundario;
      ctx.font = '500 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(this.detalle.trim(), W / 2, cursorY);
      cursorY += 76;
    } else {
      cursorY += 46;
    }

    // Precio anterior tachado
    if (this.precioAnterior !== null && this.precio !== null && this.precioAnterior > this.precio) {
      const antesTexto = `Antes S/ ${this.precioAnterior.toFixed(2)}`;
      ctx.fillStyle = t.textoSecundario;
      ctx.font = '500 34px system-ui, -apple-system, sans-serif';
      ctx.fillText(antesTexto, W / 2, cursorY);
      const aw = ctx.measureText(antesTexto).width;
      ctx.strokeStyle = t.textoSecundario;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(W / 2 - aw / 2, cursorY - 11);
      ctx.lineTo(W / 2 + aw / 2, cursorY - 11);
      ctx.stroke();
      cursorY += 86;
    }

    // Precio principal
    if (this.precio !== null && !Number.isNaN(this.precio)) {
      ctx.fillStyle = t.textoPrincipal;
      ctx.font = '700 92px system-ui, -apple-system, sans-serif';
      ctx.fillText(`S/ ${this.precio.toFixed(2)}`, W / 2, cursorY);
    }

    // Botón inferior CTA
    const cta = (this.llamadoAccion.trim() || 'Pídelo por WhatsApp').slice(0, 38);
    const ctaW = 680;
    const ctaH = 92;
    const ctaX = (W - ctaW) / 2;
    const ctaY = 1720;
    ctx.fillStyle = t.acento;
    this.roundRect(ctx, ctaX, ctaY, ctaW, ctaH, 46);
    ctx.fill();
    ctx.fillStyle = t.acentoTexto;
    ctx.font = '700 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(cta, W / 2, ctaY + 58);
  }

  async descargarPng(): Promise<void> {
    this.error = '';
    this.mensaje = '';
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    try {
      this.dibujar();
      const blob = await this.canvasABlob(canvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = this.nombreArchivo();
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.mensaje = 'PNG descargado en formato 1080×1920 listo para tu estado de WhatsApp.';
    } catch {
      this.avisoCors = true;
      this.error = 'La foto externa bloquea la descarga directa (CORS). Súbela desde tu dispositivo con el botón "Subir foto" y vuelve a descargar.';
    }
  }

  async compartir(): Promise<void> {
    this.error = '';
    this.mensaje = '';
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || !this.puedeCompartir) return;
    try {
      this.dibujar();
      const blob = await this.canvasABlob(canvas);
      const archivo = new File([blob], this.nombreArchivo(), { type: 'image/png' });
      if (navigator.canShare && !navigator.canShare({ files: [archivo] })) {
        await this.descargarPng();
        return;
      }
      await navigator.share({
        title: this.nombre,
        text: this.textoParaCopiar(),
        files: [archivo]
      });
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return;
      this.error = 'No se pudo abrir el menú de compartir. Usa "Descargar PNG".';
    }
  }

  async copiarTexto(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.textoParaCopiar());
      this.mensaje = 'Texto copiado para pegar junto a tu estado.';
    } catch {
      this.error = 'No se pudo copiar automáticamente.';
    }
  }

  private textoParaCopiar(): string {
    const lineas: string[] = [`✨ *${this.nombre.trim()}*`];
    if (this.detalle.trim()) lineas.push(this.detalle.trim());
    if (this.precio !== null) {
      if (this.precioAnterior !== null && this.precioAnterior > this.precio) {
        lineas.push(`Antes: S/ ${this.precioAnterior.toFixed(2)} · 🔥 *Ahora: S/ ${this.precio.toFixed(2)}*`);
      } else {
        lineas.push(`Precio: *S/ ${this.precio.toFixed(2)}*`);
      }
    }
    lineas.push(`📲 ${this.llamadoAccion.trim() || 'Pídelo por WhatsApp'} · JM-AROMAS`);
    return lineas.join('\n');
  }

  private canvasABlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo exportar el PNG.'));
      }, 'image/png');
    });
  }

  private nombreArchivo(): string {
    const slug = (this.nombre || 'producto')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'producto';
    return `estado-jm-aromas-${slug}.png`;
  }

  private etiquetaPublico(p: 'HOMBRE' | 'MUJER' | 'UNISEX'): string {
    return p === 'HOMBRE' ? 'Hombre' : p === 'MUJER' ? 'Mujer' : 'Unisex';
  }

  private dibujarImagenContain(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    x: number,
    y: number,
    maxW: number,
    maxH: number
  ): void {
    const escala = Math.min(maxW / img.width, maxH / img.height);
    const w = img.width * escala;
    const h = img.height * escala;
    const dx = x + (maxW - w) / 2;
    const dy = y + (maxH - h) / 2;
    ctx.drawImage(img, dx, dy, w, h);
  }

  private dibujarTextoMultilinea(
    ctx: CanvasRenderingContext2D,
    texto: string,
    cx: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
    maxLines: number
  ): number {
    const palabras = texto.split(/\s+/);
    const lineas: string[] = [];
    let actual = '';
    for (const palabra of palabras) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (ctx.measureText(prueba).width > maxWidth && actual) {
        lineas.push(actual);
        actual = palabra;
        if (lineas.length === maxLines - 1) break;
      } else {
        actual = prueba;
      }
    }
    if (actual && lineas.length < maxLines) {
      lineas.push(actual);
    }
    for (const linea of lineas) {
      ctx.fillText(linea, cx, y);
      y += lineHeight;
    }
    return y;
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
