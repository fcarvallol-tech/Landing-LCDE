# 04 — Logística, cobertura y despacho

## Cobertura: 27 comunas de Santiago, en tres tramos

_Desde el 24 de diciembre de 2026. Antes eran solo las 9 comunas del tramo 1, con un único
costo de $3.990._

La entrega la hace Felipe en persona. **No se despacha fuera de esta lista.** La tarifa
depende del tramo de la comuna:

| Tramo | Zona | Comunas | Despacho | Despacho gratis |
|---|---|---|---|---|
| 1 | Oriente y centro | Peñalolén, La Reina, Las Condes, Ñuñoa, Santiago Centro, Providencia, Vitacura, Lo Barnechea, Huechuraba | **$3.990** | Sí, con subtotal ≥ **$39.990** |
| 2 | Norte, poniente y sur | Recoleta, Independencia, Conchalí, Quilicura, Renca, Estación Central, Quinta Normal, Pudahuel, Cerrillos, Maipú, San Miguel, San Joaquín, Pedro Aguirre Cerda, La Cisterna, Macul, La Florida, Puente Alto | **$5.990** | No |
| 3 | Colina y Chicureo | Colina (incluye el sector de Chicureo) | **$7.990** | No |

Huechuraba queda en el tramo 1 aunque está al norte: es la tarifa que definió Felipe. Los
nombres de zona son para los textos; la verdad es la tabla.

La única definición en el código es `TRAMOS` en `src/lib/logistica.ts`. `COMUNAS`, la
validación del servidor, el desplegable, los términos, la sección de cobertura, las FAQ y los
totales salen de ahí.

### Cómo se refleja esto en la página

1. Una **sección de cobertura visible**, no escondida al final, con las comunas agrupadas
   por tramo y la tarifa de cada uno. Arriba, la cobertura en una frase por zonas
   (`TEXTO_COBERTURA`), porque enumerar 27 comunas en una frase no se lee:
   > Entregamos personalmente en 27 comunas de Santiago: el oriente y el centro, buena parte
   > del norte, el poniente y el sur, y Colina, incluido Chicureo.
2. En el formulario de compra, la comuna es un **`<select>` cerrado**, agrupado por tramo.
   El título de cada grupo dice la zona y la tarifa, y cada opción lleva su costo. Al elegir,
   debajo aparece "Despacho a Maipú: $5.990." No es texto libre: es imposible comprar hacia
   otra comuna.
3. Debajo del select, un link discreto: *"¿No estás en estas comunas? Escríbenos por WhatsApp
   y vemos qué podemos hacer."* → abre WhatsApp con mensaje prellenado.
4. El servidor **revalida** que la comuna recibida esté en la lista blanca. Si no lo está,
   rechaza el pedido con 400. Nunca confíes solo en el select.
5. Las FAQ lo repiten en texto: la cobertura por zonas y el costo por tramo.
6. /terminos trae la lista completa por tramo y las tarifas.

## Costo de despacho

| Tramo | Condición | Costo |
|---|---|---|
| 1 | Subtotal ≥ **$39.990** | **Gratis** |
| 1 | Subtotal < $39.990 | **$3.990** |
| 2 | Siempre | **$5.990** |
| 3 | Siempre | **$7.990** |

- El umbral se evalúa sobre el **subtotal de productos**, antes del despacho.
- El cálculo se hace **en el servidor**, a partir de la comuna ya validada:
  `calcularTotales(items, comuna)`. El cliente nunca manda el costo de envío, y el pedido
  guarda el costo que calculó el servidor.
- En el navegador, **antes de elegir comuna no se inventa un costo**: el despacho dice
  "desde $3.990" y el total se rotula "Total sin despacho". En cuanto la persona elige
  comuna, el carrito, la pantalla de compra y el formulario muestran el total exacto. La
  comuna elegida vive en el contexto del carrito, solo en memoria.

### Palanca de conversión (implementar)

En el carrito, cuando la comuna es del **tramo 1** y el subtotal está bajo el umbral,
mostrar una barra de progreso con:
> Te faltan **$X** para el despacho gratis.

Con `$X = 39990 - subtotal`. Es el mecanismo de upsell más importante de la página: empuja
del Pack Esencial ($15.990) hacia el Pack Desafío ($39.990, que llega justo al umbral) o hacia sumar el
reloj ($24.990). Cuando se alcanza el umbral, la barra se completa y dice
"Despacho gratis conseguido".

- **Comuna de los tramos 2 o 3:** no hay barra. Prometerle un despacho gratis que no
  aplica es peor que no decir nada.
- **Sin comuna todavía:** en vez de la barra, una línea informativa sin "te faltan": "En el
  oriente y centro, despacho gratis desde $39.990. El costo exacto lo ves al elegir tu
  comuna."
- Los textos de venta que citan el despacho gratis (barra de anuncio, tarjetas, ficha,
  imagen de compartir) dicen **dónde** aplica: "en oriente y centro".

## Plazos de entrega

- Coordinación por WhatsApp dentro de las **24 horas hábiles** siguientes al pago.
- Entrega en **1 a 3 días hábiles** según comuna y disponibilidad de horario.
- Redacción para la página: *"Te escribimos por WhatsApp dentro de 24 horas para coordinar
  día y hora de entrega. La mayoría de los pedidos llega en 1 a 3 días hábiles."*
- No prometer "entrega hoy" ni fechas exactas automáticas.

## Datos que hay que capturar del comprador

Obligatorios:
- Nombre y apellido
- Teléfono móvil (formato chileno, validar `+56 9 XXXX XXXX`; normalizar a `+569XXXXXXXX`)
- Email
- Comuna (select cerrado, lista blanca)
- Dirección: calle y número
- Depto / casa / block (opcional pero campo aparte)

Opcionales útiles:
- Referencia para la entrega (texto libre corto, máx. 200 caracteres)
- Horario preferido de entrega (mañana / tarde / indiferente)
- Checkbox: "Es un regalo" → si está marcado, campo opcional "mensaje para la tarjeta" (máx. 200)

Consentimientos (checkboxes separados, ninguno premarcado):
- [ ] Acepto los Términos y Condiciones y la Política de Privacidad **(obligatorio)**
- [ ] Quiero recibir novedades y ofertas de La Casa del Estratega **(opcional, es el opt-in de marketing)**

## Vista de entregas para Felipe

El panel de administración debe permitir, sin fricción:
- Ver los pedidos pagados **agrupados por comuna** (así arma la ruta del día).
- Ver de cada pedido: nombre, teléfono con botón directo a WhatsApp, dirección completa,
  referencia, productos, total, fecha de pago, estado.
- Marcar un pedido como **Entregado** (con fecha).
- Filtrar por estado: pendiente de pago / pagado / entregado / cancelado.
- Exportar los pedidos pagados a **CSV**.
