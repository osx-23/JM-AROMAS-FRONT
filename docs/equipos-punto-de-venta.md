# Lector físico e impresora térmica

## Lector USB/Bluetooth
1. Conectar por USB o emparejar desde los ajustes del dispositivo. El lector debe usar modo teclado HID.
2. Usar el manual de su modelo para configurar el sufijo Enter (CR).
3. En Nueva venta, pulsar **Usar lector físico**, escanear en el campo dedicado y esperar la confirmación antes de otra lectura. Cada lectura exacta agrega una unidad, siempre que haya stock. La búsqueda manual y la cámara siguen disponibles.
4. En Productos o Inventario, abrir el lector físico e introducir el código. El ingreso de stock exige confirmación por separado.

## Impresora
1. Instalar el controlador o servicio de impresión del fabricante compatible con el dispositivo (Windows, macOS, Android o iOS).
2. En Nueva venta, elegir papel 58/80 mm y pulsar **Imprimir prueba**. No se registra una venta.
3. Elegir la impresora en el sistema. Seleccionar el ancho correspondiente, escala 100 %, sin encabezado ni pie del navegador. Confirmar que los importes y el QR salgan completos.
4. Tras confirmar una venta, imprimir el ticket. También puede reimprimirse en Ventas y pedidos > Ventas presenciales > Ver ticket.
5. Si el sistema no detecta la impresora, usar Guardar como PDF si está disponible y la aplicación del fabricante si permite importar el archivo. La integración usa la cola de impresión del sistema (no Bluetooth SPP/ESC-POS directo ni AirPrint garantizado).

La preferencia del ancho se guarda por navegador y dispositivo. El ticket no sustituye un comprobante tributario. No se ha verificado ningún modelo de equipo físico específico.

## Validación local
- `node --experimental-strip-types --test tests/equipos-pos.test.mjs`
- `npm run build:prod`
