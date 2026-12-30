import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { CatalogoService, ProductoApi } from '../../tienda/data-access/catalogo.service';
import { environment } from '../../../environments/environment';

export interface EstadoWhatsappItem {
  id: string;
  productoId: string | null;
  productoNombre: string | null;
  titulo: string;
  texto: string;
  imagenUrl: string | null;
  canal: 'RECORDATORIO' | 'EVOLUTION_API' | 'WAHA';
  estado: 'PROGRAMADO' | 'PROCESANDO' | 'PUBLICADO' | 'RECORDATORIO_ENVIADO' | 'ERROR' | 'CANCELADO';
  programadoPara: string;
  procesadoEn: string | null;
  referenciaExterna: string | null;
  ultimoError: string | null;
  creadoEn: string;
}

export interface ConfiguracionWhatsapp {
  habilitado: boolean;
  recordatorioCorreoConfigurado: boolean;
  evolutionApiConfigurado: boolean;
  wahaConfigurado: boolean;
  canalPredeterminado: 'RECORDATORIO' | 'EVOLUTION_API' | 'WAHA';
  advertencia: string;
}

@Component({
  selector: 'app-estados-whatsapp',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './estados-whatsapp.component.html',
  styleUrls: ['./estados-whatsapp.component.css']
})
export class EstadosWhatsappComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly catalogo = inject(CatalogoService);
  private readonly apiUrl = environment.apiBaseUrl + '/admin/estados-whatsapp';

  cargando = false;
  guardando = false;
  procesandoId = '';
  error = '';
  mensaje = '';

  config: ConfiguracionWhatsapp | null = null;
  productos: ProductoApi[] = [];
  estados: EstadoWhatsappItem[] = [];

  productoId = '';
  titulo = '';
  texto = '';
  imagenUrl = '';
  canal: 'RECORDATORIO' | 'EVOLUTION_API' | 'WAHA' = 'RECORDATORIO';
  programadoLocal = this.fechaLimaPorDefecto();

  ngOnInit(): void {
    void this.cargar();
  }

  private fechaLimaPorDefecto(): string {
    const fecha = new Date(Date.now() + 60 * 60 * 1000);
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(fecha);
    const v = (t: string) => partes.find(p => p.type === t)?.value ?? '00';
    return `${v('year')}-${v('month')}-${v('day')}T${v('hour')}:${v('minute')}`;
  }

  private async cabeceras(): Promise<HttpHeaders> {
    const sesion = await this.auth.sesion();
    if (!sesion) {
      throw new Error('Inicia sesión con una cuenta administradora de JM Aromas.');
    }
    return new HttpHeaders({ Authorization: 'Bearer ' + sesion.access_token });
  }

  async cargar(): Promise<void> {
    this.cargando = true;
    this.error = '';
    try {
      const headers = await this.cabeceras();
      const [cfg, lista, prods] = await Promise.all([
        firstValueFrom(this.http.get<ConfiguracionWhatsapp>(this.apiUrl + '/configuracion', { headers })),
        firstValueFrom(this.http.get<EstadoWhatsappItem[]>(this.apiUrl, { headers })),
        firstValueFrom(this.catalogo.listar()).catch(() => [] as ProductoApi[])
      ]);
      this.config = cfg;
      this.estados = lista;
      this.productos = prods;
      if (!this.titulo && cfg.canalPredeterminado) {
        this.canal = cfg.canalPredeterminado;
      }
    } catch (e) {
      this.error = this.mensajeError(e, 'No se pudo cargar el programador de estados de WhatsApp.');
    } finally {
      this.cargando = false;
    }
  }

  alSeleccionarProducto(): void {
    const prod = this.productos.find(p => p.id === this.productoId);
    if (!prod) return;

    this.titulo = prod.nombre.slice(0, 120);
    this.imagenUrl = prod.imagenes?.[0] ?? '';

    const lineas: string[] = [];
    lineas.push(`✨ *${prod.nombre}*`);
    if (prod.marca) lineas.push(`Marca: ${prod.marca}`);
    if (prod.contenidoMl) lineas.push(`Presentación: ${prod.contenidoMl} ml`);
    else if (prod.contenidoGramos) lineas.push(`Presentación: ${prod.contenidoGramos} g`);
    if (prod.familiaOlfativa) lineas.push(`Familia: ${prod.familiaOlfativa}`);

    if (prod.precioAnterior && prod.precioAnterior > prod.precio) {
      lineas.push(`Antes: S/ ${prod.precioAnterior.toFixed(2)}`);
      lineas.push(`🔥 *Ahora: S/ ${prod.precio.toFixed(2)}*`);
    } else {
      lineas.push(`Precio: *S/ ${prod.precio.toFixed(2)}*`);
    }

    if (prod.descripcion) {
      lineas.push('');
      lineas.push(prod.descripcion.trim().slice(0, 280));
    }

    lineas.push('');
    lineas.push('📲 Escríbenos para pedirlo en JM-AROMAS.');
    this.texto = lineas.join('\n').slice(0, 1500);
  }

  async programar(): Promise<void> {
    if (this.guardando) return;
    this.error = '';
    this.mensaje = '';

    const titulo = this.titulo.trim();
    const texto = this.texto.trim();
    const imagenUrl = this.imagenUrl.trim();

    if (!titulo || !texto) {
      this.error = 'Completa el título y el texto del estado.';
      return;
    }
    if (imagenUrl && !/^https?:\/\//i.test(imagenUrl)) {
      this.error = 'La URL de imagen debe iniciar con http:// o https://.';
      return;
    }
    if (!this.programadoLocal) {
      this.error = 'Selecciona la fecha y hora de publicación.';
      return;
    }

    // Interpreta la fecha del selector como hora local de Lima (UTC-5).
    const programadoPara = new Date(this.programadoLocal + ':00-05:00').toISOString();

    this.guardando = true;
    try {
      const headers = await this.cabeceras();
      await firstValueFrom(this.http.post<EstadoWhatsappItem>(
        this.apiUrl,
        {
          productoId: this.productoId || null,
          titulo,
          texto,
          imagenUrl: imagenUrl || null,
          canal: this.canal,
          programadoPara
        },
        { headers }
      ));
      this.mensaje = 'Estado programado correctamente.';
      this.productoId = '';
      this.titulo = '';
      this.texto = '';
      this.imagenUrl = '';
      this.programadoLocal = this.fechaLimaPorDefecto();
      await this.cargar();
    } catch (e) {
      this.error = this.mensajeError(e, 'No se pudo programar el estado.');
    } finally {
      this.guardando = false;
    }
  }

  async ejecutarAhora(item: EstadoWhatsappItem): Promise<void> {
    if (this.procesandoId) return;
    this.procesandoId = item.id;
    this.error = '';
    this.mensaje = '';
    try {
      const headers = await this.cabeceras();
      const actualizado = await firstValueFrom(this.http.post<EstadoWhatsappItem>(
        `${this.apiUrl}/${encodeURIComponent(item.id)}/ejecutar`, {}, { headers }
      ));
      this.mensaje = actualizado.estado === 'ERROR'
        ? `Procesado con aviso: ${actualizado.ultimoError || 'revisa la configuración del canal.'}`
        : `Estado procesado: ${this.etiquetaEstado(actualizado.estado)}.`;
      await this.cargar();
    } catch (e) {
      this.error = this.mensajeError(e, 'No se pudo ejecutar el estado.');
    } finally {
      this.procesandoId = '';
    }
  }

  async cancelar(item: EstadoWhatsappItem): Promise<void> {
    if (this.procesandoId) return;
    this.procesandoId = item.id;
    this.error = '';
    this.mensaje = '';
    try {
      const headers = await this.cabeceras();
      await firstValueFrom(this.http.post<EstadoWhatsappItem>(
        `${this.apiUrl}/${encodeURIComponent(item.id)}/cancelar`, {}, { headers }
      ));
      this.mensaje = 'Estado cancelado.';
      await this.cargar();
    } catch (e) {
      this.error = this.mensajeError(e, 'No se pudo cancelar el estado.');
    } finally {
      this.procesandoId = '';
    }
  }

  async copiarTexto(texto: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.mensaje = 'Texto copiado al portapapeles.';
    } catch {
      this.error = 'No se pudo copiar automáticamente. Cópialo manualmente desde la tarjeta.';
    }
  }

  etiquetaEstado(estado: string): string {
    return ({
      PROGRAMADO: 'Programado',
      PROCESANDO: 'Procesando',
      PUBLICADO: 'Publicado',
      RECORDATORIO_ENVIADO: 'Recordatorio enviado',
      ERROR: 'Error',
      CANCELADO: 'Cancelado'
    } as Record<string, string>)[estado] || estado;
  }

  etiquetaCanal(canal: string): string {
    return ({
      RECORDATORIO: 'Recordatorio por correo',
      EVOLUTION_API: 'Evolution API (QR)',
      WAHA: 'WAHA (QR)'
    } as Record<string, string>)[canal] || canal;
  }

  private mensajeError(e: unknown, fallback: string): string {
    if (e instanceof Error && !(e instanceof HttpErrorResponse)) return e.message;
    const err = e as HttpErrorResponse;
    const body = err?.error as Record<string, unknown> | null;
    if (body && typeof body === 'object' && typeof body['error'] === 'string') {
      return body['error'];
    }
    if (err?.status === 401 || err?.status === 403) {
      return 'Necesitas iniciar sesión con una cuenta administradora autorizada.';
    }
    return fallback;
  }
}
