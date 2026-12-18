import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { abrirTicket, AnchoTicket, guardarAnchoTicket, leerAnchoTicket, ticketPrueba } from './ticket-termico';
import { codigoBusqueda, normalizarLectura, productoEscaneado } from './lector-fisico';
import { AuthService } from '../../auth/auth.service';
import { environment } from '../../../environments/environment';

interface ProductoVenta {
  id:string; nombre:string; sku:string; codigoBarras:string|null;
  marca:string|null; precio:number; stock:number;
}
interface ItemVenta {
  producto:ProductoVenta; cantidad:number;
}
interface TicketVenta {
  id:string; codigo:string; medioPago:string; total:number; creadoEn:string;
  articulos:Array<{sku:string;nombre:string;cantidad:number;precioUnitario:number;totalLinea:number}>;
}

@Component({
  selector:'app-nueva-venta',
  standalone:true,
  imports:[CommonModule,FormsModule],
  template:`
  <main class="pagina">
    <header>
      <span class="eyebrow">ADMINISTRACIÓN / TIENDA FÍSICA</span>
      <h1>Nueva venta</h1>
      <p>Registra ventas del mostrador. El stock se descuenta de forma automática al confirmar.</p>
    </header>
    <p *ngIf="error" class="alerta error" role="alert">{{error}}</p>
    <p *ngIf="mensaje" class="alerta exito" role="status">{{mensaje}}</p>
    <section class="panel">
      <h2>Buscar productos</h2>
      <div class="busqueda">
        <input aria-label="Buscar perfume" [(ngModel)]="busqueda" (ngModelChange)="limpiarResultados()" (keyup.enter)="buscar()"
          placeholder="Nombre, SKU o código de barras" [disabled]="guardando||buscando||procesandoCodigo">
        <button type="button" (click)="buscar()" [disabled]="buscando||procesandoCodigo||guardando||!token||!busqueda.trim()">
          {{buscando?'Buscando…':'Buscar'}}
        </button>
      </div>
      <div class="escaneo-acciones">
        <button type="button" class="secundario" (click)="alternarEscaner()" [disabled]="!token||guardando||buscando||procesandoCodigo">
          {{escanerActivo?'Cerrar cámara':'Usar cámara'}}
        </button>
        <button type="button" class="secundario" (click)="enfocarLector()" [disabled]="!token||guardando||buscando||procesandoCodigo">Usar lector físico</button>
      </div>
      <div class="lector-fisico">
        <label for="lector-fisico-venta">Lector de códigos USB / Bluetooth</label>
        <div class="busqueda">
          <input #entradaLector id="lector-fisico-venta" type="text" inputmode="none" autocomplete="off" autocapitalize="off" spellcheck="false"
            maxlength="120" [(ngModel)]="codigoLector" (keydown.enter)="enviarLectura($event)"
            [readonly]="procesandoCodigo" [disabled]="!token||guardando||buscando" placeholder="Toca aquí y escanea">
          <button type="button" (click)="enviarLectura()" [disabled]="!token||guardando||buscando||procesandoCodigo||!codigoLector.trim()">
            {{procesandoCodigo?'Consultando…':'Agregar por código'}}
          </button>
        </div>
        <p class="ayuda">Conecta el lector en modo teclado (HID) con Enter al finalizar. Cada lectura agrega una unidad. Espera la confirmación antes de escanear otra.</p>
        <p class="lectura-estado" role="status" *ngIf="mensajeLectura">{{mensajeLectura}}</p>
      </div>
      <div class="camara" [hidden]="!escanerActivo">
        <video #videoEscaner autoplay muted playsinline aria-label="Cámara para escanear códigos de barras"></video>
        <p class="ayuda">Apunta al código de barras del producto.</p>
      </div>
      <p class="ayuda" *ngIf="!token">Cargando sesión de administración…</p>
      <p class="ayuda" *ngIf="token && !busqueda.trim() && !escanerActivo">Escribe un producto o escanea su código para buscarlo.</p>
      <div class="resultados" *ngIf="resultados.length">
        <div class="resultado" *ngFor="let p of resultados">
          <div><strong>{{p.nombre}}</strong><small>{{p.sku}} · Stock: {{p.stock}}</small></div>
          <div><b>{{p.precio | currency:'PEN'}}</b>
            <button type="button" (click)="agregar(p)" [disabled]="guardando||p.stock<1">Agregar</button></div>
        </div>
      </div>
      <p class="ayuda" *ngIf="buscado && !resultados.length">No se encontraron productos activos.</p>
    </section>
    <section class="panel">
      <h2>Detalle de la venta</h2>
      <p *ngIf="!carrito.length" class="ayuda">Busca un producto y agrégalo a la venta.</p>
      <div class="linea" *ngFor="let item of carrito">
        <div class="nombre"><strong>{{item.producto.nombre}}</strong>
          <small>{{item.producto.precio | currency:'PEN'}} por unidad · Disponible: {{item.producto.stock}}</small></div>
        <label>Cantidad
          <input type="number" min="1" [max]="item.producto.stock" step="1"
            [(ngModel)]="item.cantidad" (ngModelChange)="validarCantidades()" [disabled]="guardando">
        </label>
        <b>{{item.producto.precio*item.cantidad | currency:'PEN'}}</b>
        <button type="button" class="quitar" (click)="quitar(item.producto.id)" [disabled]="guardando" aria-label="Quitar producto">×</button>
      </div>
      <div class="total"><span>Total</span><strong>{{total | currency:'PEN'}}</strong></div>
      <label class="pago">Medio de pago
        <select [(ngModel)]="medioPago" [disabled]="guardando">
          <option value="EFECTIVO">Efectivo</option>
          <option value="YAPE">Yape</option>
          <option value="TRANSFERENCIA">Transferencia</option>
          <option value="TARJETA">Tarjeta</option>
        </select>
      </label>
      <p class="ayuda">Al confirmar se registra la venta y se descuentan las existencias. El ticket no es una boleta electrónica.</p>
      <button class="confirmar" type="button" (click)="confirmar()"
        [disabled]="guardando||buscando||procesandoCodigo||!ventaValida||!token">
        {{guardando?'Registrando venta…':'Confirmar venta'}}
      </button>
    </section>
    <section class="panel equipo" *ngIf="token">
      <h2>Impresora de tickets</h2>
      <div class="escaneo-acciones">
        <label class="formato-ticket">Papel térmico
          <select [(ngModel)]="anchoTicket" (ngModelChange)="cambiarAncho($event)">
            <option [ngValue]="58">58 mm</option>
            <option [ngValue]="80">80 mm</option>
          </select>
        </label>
        <button type="button" class="secundario" (click)="imprimirPrueba()">Imprimir prueba</button>
      </div>
      <p class="ayuda">Conecta e instala la impresora en tu equipo. Selecciónala en el diálogo de impresión; si no aparece, consulta su controlador o aplicación de impresión. La prueba no registra ventas.</p>
    </section>
    <section class="panel ticket" *ngIf="ticket as t">
      <h2>Venta registrada: {{t.codigo}}</h2>
      <p>Total {{t.total | currency:'PEN'}} · {{t.medioPago}}</p>
      <button type="button" (click)="imprimirTicket()">Imprimir ticket · {{anchoTicket}} mm / PDF</button>
      <button type="button" class="secundario" (click)="nuevaVenta()" [disabled]="guardando||buscando||procesandoCodigo">Iniciar otra venta</button>
    </section>
  </main>
  `,
  styles:[`
    :host{display:block;background:#fbf8f5;min-height:100%}
    .pagina{max-width:1050px;margin:auto;padding:30px clamp(14px,3vw,42px) 70px;color:#483529}
    header{margin-bottom:26px}.eyebrow{font-size:11px;letter-spacing:.16em;font-weight:800;color:#a37452}
    h1{font:650 clamp(28px,3.4vw,42px)/1.16 'DM Sans',sans-serif;letter-spacing:-.045em;margin:12px 0;color:#392d27}h1 em{color:#9f7050}
    header p,.ayuda{font-size:13px;color:#806f63;line-height:1.6}
    h2{font-size:18px;font-weight:700;margin:0 0 17px}
    .panel{background:white;border:1px solid #e8ddd3;border-radius:16px;padding:24px;margin-bottom:18px}
    .busqueda{display:flex;gap:10px}.busqueda input{flex:1;min-width:0}
    input,select{padding:12px;border:1px solid #d7c8bb;border-radius:9px;font:inherit}
    button{padding:11px 16px;border:0;border-radius:9px;background:#684b39;color:white;cursor:pointer;font:inherit}
    button:disabled{opacity:.5;cursor:not-allowed}
    .escaneo-acciones{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin-top:12px}
    .camara{margin-top:14px;max-width:420px}.camara video{width:100%;aspect-ratio:4/3;object-fit:cover;background:#171717;border-radius:12px}
    .resultados{margin-top:16px;max-height:360px;overflow:auto}
    .resultado,.linea{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:13px 0;border-bottom:1px solid #f0e9e3}
    .resultado>div:last-child{display:flex;align-items:center;gap:14px}
    strong,small{display:block}small{font-size:12px;color:#8c7a6c;margin-top:4px}
    .linea .nombre{flex:1;min-width:100px}.linea label{font-size:12px}
    .linea input{display:block;width:80px;max-width:100%;margin-top:5px}
    .quitar{background:#eee0d7;color:#744331;font-size:20px;padding:5px 12px}
    .total{display:flex;align-items:center;justify-content:space-between;padding:24px 0;font-size:21px}
    .pago{display:block;font-size:13px;font-weight:700;margin:0 0 22px}
    .pago select{display:block;min-width:220px;margin-top:8px}
    .confirmar{background:#6b4832;font-weight:700;padding:15px 26px;width:100%}
    .alerta{padding:14px;border-radius:10px;margin-bottom:16px}
    .error{background:#ffede9;color:#922f27}.exito{background:#eff7ed;color:#32623d}
    .ticket{border-color:#bca18c}.ticket button{margin:8px 12px 0 0}.secundario{background:#eee5dc;color:#5f422f}
    .lector-fisico{margin-top:14px;border:1px solid #ded0c1;border-radius:12px;padding:14px;background:#fcfaf7}
    .lector-fisico label,.formato-ticket{display:block;font-size:13px;font-weight:700;margin-bottom:8px}
    .lector-fisico input:focus{outline:2px solid #9f7050;outline-offset:2px}
    .lectura-estado{color:#5f422f;font-size:13px;font-weight:600;margin:8px 0 0}
    .formato-ticket{display:flex;align-items:center;gap:10px;margin:0}
    @media(max-width:640px){
      .pagina{padding:19px 12px 65px}
      .panel{padding:16px}
      .resultado,.linea{flex-wrap:wrap;align-items:flex-start}
      .resultado>div:last-child{width:100%;flex-direction:row;justify-content:space-between;align-items:center}
      .resultado>div:last-child button{min-height:44px}
      .busqueda{flex-wrap:wrap}
      .busqueda input{width:100%;flex-basis:100%;font-size:16px}
      .busqueda button{flex:1;min-height:46px}
      .escaneo-acciones button{flex:1;min-height:46px}
      .linea .nombre{flex-basis:100%}
      .linea input{width:90px;font-size:16px}
      .pago select{width:100%;min-width:0;font-size:16px}
      .total{gap:14px;flex-wrap:wrap}
      .confirmar{min-height:50px}
    }
  `]
})
export class NuevaVentaComponent implements OnInit, OnDestroy {
  @ViewChild('entradaLector') entradaLector?:ElementRef<HTMLInputElement>;
  codigoLector='';
  mensajeLectura='';
  anchoTicket:AnchoTicket=leerAnchoTicket();
  @ViewChild('videoEscaner') videoEscaner?:ElementRef<HTMLVideoElement>;
  escanerActivo=false;
  private lector?:BrowserMultiFormatReader;
  private controles?:IScannerControls;
  procesandoCodigo=false;
  private readonly auth=inject(AuthService);
  private readonly http=inject(HttpClient);
  private readonly cdr=inject(ChangeDetectorRef);
  private readonly api=environment.apiBaseUrl+'/admin/ventas-presenciales';
  token='';
  busqueda='';
  resultados:ProductoVenta[]=[];
  carrito:ItemVenta[]=[];
  ticket:TicketVenta|null=null;
  medioPago='EFECTIVO';
  error=''; mensaje=''; buscando=false; buscado=false; guardando=false;
  private idempotencia=crypto.randomUUID();

  get total():number {return this.carrito.reduce((n,item)=>n+item.producto.precio*item.cantidad,0);}
  get ventaValida():boolean {
    return this.carrito.length>0 && this.total>0 && this.carrito.every(item=>
      Number.isInteger(item.cantidad)&&item.cantidad>0&&item.cantidad<=item.producto.stock);
  }
  private headers():HttpHeaders {
    return new HttpHeaders({Authorization:'Bearer '+this.token});
  }
  async ngOnInit():Promise<void> {
    try{
      const sesion=await this.auth.sesion();
      if(!sesion)throw new Error('Sesión no encontrada');
      this.token=sesion.access_token;
    }catch{this.error='Accede con una cuenta administrativa para registrar ventas.';}
    finally{this.cdr.markForCheck();}
  }
  ngOnDestroy():void {this.cerrarEscaner();}
  limpiarResultados():void {this.resultados=[];this.buscado=false;}
  async alternarEscaner():Promise<void> {
    if(this.escanerActivo){this.cerrarEscaner();return;}
    if(this.guardando||this.buscando||this.procesandoCodigo)return;
    if(!navigator.mediaDevices?.getUserMedia){
      this.error='La cámara no está disponible. Utiliza HTTPS y un navegador compatible.';
      return;
    }
    this.error='';
    this.escanerActivo=true;
    this.cdr.detectChanges();
    try{
      this.lector=new BrowserMultiFormatReader();
      const video=this.videoEscaner?.nativeElement;
      if(!video)throw new Error('No se encontró el visor de la cámara');
      const controles=await this.lector.decodeFromVideoDevice(undefined,video,(resultado)=>{
        if(resultado && !this.procesandoCodigo){
          void this.procesarCodigo(resultado.getText());
        }
      });
      if(!this.escanerActivo){controles.stop();return;}
      this.controles=controles;
    }catch{
      this.cerrarEscaner();
      this.error='No se pudo abrir la cámara. Revisa los permisos o utiliza un lector físico.';
    }finally{this.cdr.markForCheck();}
  }
  private cerrarEscaner():void {
    this.escanerActivo=false;
    this.controles?.stop();
    this.controles=undefined;
    this.lector=undefined;
    const video=this.videoEscaner?.nativeElement;
    if(video?.srcObject){
      (video.srcObject as MediaStream).getTracks().forEach(track=>track.stop());
      video.srcObject=null;
    }
    this.cdr.markForCheck();
  }
  enfocarLector():void {
    this.cerrarEscaner();
    this.entradaLector?.nativeElement.focus();
  }
  async enviarLectura(event?:Event):Promise<void> {
    event?.preventDefault();
    if(!this.token||this.guardando||this.buscando||this.procesandoCodigo)return;
    const valor=this.codigoLector.trim();
    if(!valor)return;
    this.codigoLector='';
    await this.procesarCodigo(valor);
    this.enfocarLector();
  }
  private async procesarCodigo(codigo:string):Promise<void> {
    const valor=normalizarLectura(codigo);
    if(!valor||!this.token||this.guardando||this.buscando||this.procesandoCodigo)return;
    if(!/^[A-Z0-9._-]{1,120}$/.test(valor)){
      this.error='Código no válido o etiqueta con varios datos. Busca el código individual del producto.';
      this.mensajeLectura=this.error;
      return;
    }
    this.procesandoCodigo=true;
    this.cerrarEscaner();
    this.error='';this.mensaje='';this.mensajeLectura='Consultando '+valor+'…';
    this.limpiarResultados();
    try {
      const consultar=(termino:string)=>firstValueFrom(this.http.get<ProductoVenta[]>(this.api+'/productos',{
        headers:this.headers(),params:new HttpParams().set('buscar',termino)
      }));
      const normalizado=codigoBusqueda(valor);
      const encontrados=await consultar(normalizado);
      // Si el UPC se guardó como EAN-13, el cero inicial no debe perderse.
      let producto=productoEscaneado(encontrados,valor);
      if(!producto&&normalizado!==valor)producto=productoEscaneado(await consultar(valor),valor);
      if(!producto){
        this.error='No se encontró un producto único con el código '+valor+'.';
      }else if(this.agregar(producto)){
        this.mensaje=producto.nombre+' agregado a la venta.';
      }
      this.mensajeLectura=this.error||this.mensaje;
    }catch{
      this.error='No fue posible consultar el código. Verifica tu conexión y vuelve a escanear.';
      this.mensajeLectura=this.error;
    }finally{
      this.procesandoCodigo=false;
      this.cdr.markForCheck();
    }
  }
  async buscar():Promise<void> {
    const termino=this.busqueda.trim();
    if(!this.token||this.buscando||this.guardando||this.procesandoCodigo||!termino)return;
    this.buscando=true;this.error='';this.mensaje='';this.mensajeLectura='';
    try{
      this.resultados=await firstValueFrom(this.http.get<ProductoVenta[]>(this.api+'/productos',{
        headers:this.headers(),params:new HttpParams().set('buscar',termino)
      }));
      this.buscado=true;
    }catch(e){
      this.error='No fue posible consultar productos. Verifica tu conexión y permisos.';
    }finally{this.buscando=false;this.cdr.markForCheck();}
  }
  agregar(p:ProductoVenta):boolean {
    if(this.guardando)return false;
    const linea=this.carrito.find(x=>x.producto.id===p.id);
    if(p.stock<1||(linea&&linea.cantidad>=p.stock)){
      this.error='Stock insuficiente para '+p.nombre+'.';
      return false;
    }
    this.error='';
    if(linea){linea.producto=p;linea.cantidad++;}
    else this.carrito.push({producto:p,cantidad:1});
    this.ticket=null;
    this.busqueda='';
    this.limpiarResultados();
    return true;
  }
  quitar(id:string):void {
    this.carrito=this.carrito.filter(x=>x.producto.id!==id);
  }
  validarCantidades():void {
    this.error=this.ventaValida||!this.carrito.length?'':'Revisa las cantidades disponibles.';
  }
  async confirmar():Promise<void> {
    if(this.guardando||this.buscando||this.procesandoCodigo||!this.ventaValida||!this.token)return;
    this.cerrarEscaner();
    if(!window.confirm('¿Registrar esta venta presencial y descontar las unidades del inventario?'))return;
    this.guardando=true;this.error='';this.mensaje='';
    try{
      this.ticket=await firstValueFrom(this.http.post<TicketVenta>(this.api,{
        idempotencia:this.idempotencia,medioPago:this.medioPago,
        articulos:this.carrito.map(x=>({productoId:x.producto.id,cantidad:x.cantidad}))
      },{headers:this.headers()}));
      this.mensaje='Venta registrada. Ya puedes imprimir o guardar el ticket.';
      this.codigoLector='';this.mensajeLectura='';
      this.carrito=[];
      this.idempotencia=crypto.randomUUID();
      this.busqueda='';
      this.limpiarResultados();
    }catch(e){
      const err=e as HttpErrorResponse;
      this.error=err.error?.error||'No se pudo registrar la venta. Comprueba si ya fue guardada antes de reintentar.';
      // Conserva idempotencia tras error para prevenir un cobro duplicado.
    }finally{this.guardando=false;this.cdr.markForCheck();}
  }
  nuevaVenta():void {
    this.cerrarEscaner();
    this.busqueda='';this.limpiarResultados();
    this.ticket=null;this.carrito=[];this.mensaje='';this.error='';
    this.codigoLector='';this.mensajeLectura='';
    this.idempotencia=crypto.randomUUID();this.medioPago='EFECTIVO';
  }
  cambiarAncho(ancho:AnchoTicket):void {
    this.anchoTicket=ancho;
    guardarAnchoTicket(ancho);
  }
  imprimirTicket():void {
    if(this.ticket&&!abrirTicket(this.ticket,this.anchoTicket))
      this.error='Habilita las ventanas emergentes para imprimir el ticket.';
  }
  imprimirPrueba():void {
    if(!abrirTicket(ticketPrueba(),this.anchoTicket,true))
      this.error='Habilita las ventanas emergentes para imprimir la prueba.';
  }
}
