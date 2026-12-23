# 15 — Flow: especificación verificada de la API

> Investigado el 22 de diciembre de 2026 contra la documentación oficial
> (`developers.flow.cl/en/api` y los tutoriales de `tutorial-basics`).
> Lo que aparece acá está **verificado en la documentación**. Lo que no se pudo
> verificar está marcado como tal: ahí hay que programar a la defensiva, no
> adivinar.

## URLs base

| Entorno | Base |
|---|---|
| Producción | `https://www.flow.cl/api` |
| Sandbox | `https://sandbox.flow.cl/api` |

Se elige con la variable `FLOW_ENTORNO` (`sandbox` | `produccion`).

## Autenticación: la firma `s`

Flow no usa cabeceras de autorización. **Cada llamada va firmada.** El
algoritmo, textual de la documentación:

1. Tomar todos los parámetros **excepto `s`**.
2. Ordenar los nombres **alfabéticamente ascendente**.
3. Concatenar `nombre` seguido inmediatamente de su `valor`, **sin separadores
   de ningún tipo**.
4. HMAC-SHA256 de esa cadena, usando `FLOW_SECRET_KEY` como clave.
5. El digest en **hexadecimal** va como parámetro `s`.

Ejemplo de la documentación: con `apiKey`, `currency` y `amount`, la cadena a
firmar es `amount5000apiKeyXXXX-XXXX-XXXXcurrencyCLP`.

> ⚠ El orden alfabético es sobre el **nombre del parámetro**, no sobre el orden
> en que uno los escribe. Un error acá produce 401 en todas las llamadas y es
> difícil de diagnosticar: vale la pena un test unitario con el ejemplo de
> arriba como caso conocido.

## `payment/create`

`POST`, `Content-Type: application/x-www-form-urlencoded`.

**Obligatorios:** `apiKey`, `commerceOrder`, `subject`, `amount`, `email`,
`urlConfirmation`, `urlReturn`, `s`.

**Opcionales:** `currency`, `paymentMethod`, `optional` (string JSON),
`timeout`, `checkout_timeout`, `merchantId`, `payment_currency`.

**Devuelve:** `url`, `token`, `flowOrder`.

**La redirección es `url` + `"?token="` + `token`.** No es `url` a secas.

Notas de implementación para este proyecto:

- `commerceOrder` **debe ser único**. Usar el `numero` del pedido o su `id`.
  Si Flow rechaza un `commerceOrder` repetido, un reintento sobre el mismo
  pedido falla: hay que decidir si se reutiliza el cobro anterior (consultando
  su estado) o se genera uno nuevo con sufijo. Verificar el comportamiento
  real contra el sandbox.
- `amount` en CLP, entero, sin decimales.
- **No mandar `paymentMethod`.** Si se omite, Flow muestra todos los medios
  activos en la cuenta. Si se manda, salta directo a ese medio. La cuenta
  tiene activos Webpay, transferencia (Khipu y etpay), billeteras digitales,
  Bci/MACH, banca.me y hasta 3 cuotas sin interés: queremos que el comprador
  los vea todos.
- `currency`: `CLP`.
- `optional` puede llevar el `pedidoId` como respaldo, pero la clave de
  reconciliación es `commerceOrder`.

## `payment/getStatus`

Parámetros, todos obligatorios: `apiKey`, `token`, `s`.

Devuelve, entre otros: `flowOrder`, `commerceOrder`, `requestDate`, `status`,
`subject`, `currency`, `amount`, `payer`, `optional`, `pending_info`,
`paymentData`, `merchantId`.

> ⚠ **No verificado:** si este endpoint es GET con query string o POST con
> cuerpo. Confirmar contra el sandbox antes de dar por buena la implementación.

### Códigos de estado

| `status` | Significado | Mapeo a nuestro `EstadoPagoInterno` |
|---|---|---|
| 1 | Pendiente de pago | `pendiente` |
| 2 | Pagada | `pagado` |
| 3 | Rechazada | `rechazado` |
| 4 | Anulada | `cancelado` |

Cualquier otro valor → `otro` (no cambia el pedido solo, queda en el log).

### Códigos HTTP

- `200` éxito
- `400` error de la API
- `401` error de negocio

Un `401` en producción casi siempre es **firma mal calculada**, no un problema
de credenciales.

## `urlConfirmation` — la notificación

**Verificado:** Flow hace `POST` con `Content-Type:
application/x-www-form-urlencoded` y manda **un solo parámetro: `token`**.

**Flow no firma la notificación.** La autenticidad no se establece validando
una firma entrante —como hace Mercado Pago con `x-signature`— sino
**llamando de vuelta a `payment/getStatus` con ese token**. Si el token es
inválido, Flow responde error y la notificación se descarta.

Esto encaja exactamente con `verificarNotificacion` de `src/lib/pagos/tipos.ts`,
que ya incluye la consulta del estado real.

> Consecuencia de seguridad: el token es el único secreto de la notificación.
> No registrarlo en logs.

## `urlReturn` — el retorno del comprador

**NO VERIFICADO, y es el punto más delicado de la integración.**

La documentación oficial dice solamente que Flow "redirige al pagador" a esa
URL. **No especifica el método HTTP ni los parámetros.** Múltiples
implementaciones de terceros reportan que llega como `POST` con `token`, pero
no encontré confirmación en la documentación oficial.

**Por lo tanto, implementar a la defensiva:** una ruta que acepte **GET y POST**,
y que lea el `token` tanto del cuerpo (form-urlencoded) como del query string.
Con cualquiera de los dos, consulta el estado y redirige a
`/pago/exito`, `/pago/pendiente` o `/pago/error` según corresponda.

Esto resuelve además el problema que ya estaba anotado en `DECISIONES.md`:
`/pago/exito` es una página y no recibe POST.

> Advertencia de la documentación de Flow, confirmada por terceros:
> **la confirmación por `urlConfirmation` puede llegar ANTES de que el
> comprador vuelva al sitio.** El pedido no debe depender del retorno para
> quedar registrado. En nuestra arquitectura ya es así —el pedido se crea
> antes de redirigir y el stock se descuenta en el webhook—, pero la página de
> retorno tiene que tolerar que el pedido ya esté pagado cuando la persona
> llega.

## Lo que hay que probar contra el sandbox

1. La firma: un caso conocido como test unitario antes de llamar a nada.
2. Método real de `payment/getStatus` (GET o POST).
3. Método y parámetros reales de `urlReturn`.
4. Qué pasa al reenviar un `commerceOrder` ya usado.
5. Una notificación repetida: el stock debe descontarse exactamente una vez.
6. Un pago rechazado: no debe dejar el pedido en estado inconsistente.

## Costos reales (cuenta de La Casa del Estratega, diciembre 2026)

Las tarifas que Flow publica son **sin IVA**. El costo real es 1,19 veces el
publicado.

| Medio | Publicado | Real con IVA | Liquidación |
|---|---|---|---|
| Webpay tarjetas | 3,19% | **3,80%** | día hábil siguiente |
| Transferencia (Khipu / etpay) | 0,99% + $100 | **1,18% + $119** | tercer día hábil |
| banca.me (cuotas sin tarjeta) | 2,89% | **3,44%** | tercer día hábil |
| Billeteras / Bci / MACH | 3,19% | **3,80%** | día hábil siguiente |
| Hasta 3 cuotas sin interés | +1,99% | **+2,37%** | día hábil siguiente |
| Flow Pay (Apple/Google Pay) | 3,19% + $59 | **3,80% + $70** | día hábil siguiente |

Costo de cada reembolso: **$202 CLP**.

Dato útil para el negocio: en un Pack Portátil de $29.990, la comisión por
Webpay es ~$1.139 y por transferencia ~$472. La transferencia cuesta un tercio.

## Credenciales y datos de prueba (sandbox)

> ⚠ **Las credenciales de sandbox pueden ser distintas de las de producción.**
> El sandbox vive en `sandbox.flow.cl` y suele requerir registro aparte. Usar
> la API Key de producción contra el sandbox da **401 en todas las llamadas**,
> que es el mismo síntoma que una firma mal calculada. Antes de dar por mala
> la firma, confirmar que la clave corresponde al entorno.

Datos de prueba, de la documentación oficial (`developers.flow.cl/en/docs/credentials`):

| Dato | Valor |
|---|---|
| Tarjeta de crédito (Chile) | `4051885600446623` |
| Vencimiento | `11/27` |
| CVV | `123` |
| RUT para el simulador de banco | `11111111-1` |
| Clave para el simulador de banco | `123` |

El RUT y la clave son para los medios que pasan por una simulación bancaria
(transferencia / Khipu), no para la tarjeta.

> Flow **no puede notificar a `localhost`**. La prueba de punta a punta tiene
> que correr contra la URL pública del sitio.
