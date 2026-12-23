# 09 — Resultado de la verificación

Checklist de `docs/06-seguridad.md §10`, ejecutado el **29 de agosto de 2026**.

> Los packs cambiaron de nombre después de varias de estas pruebas. Los nombres están
> actualizados a los de hoy; las URLs `/comprar/<id>` son las que se probaron en su momento y
> ahora redirigen a `/comprar/<slug>` (`docs/02-catalogo.md`).

## Cómo leer este documento

Cada punto está marcado con uno de estos tres estados:

- **VERIFICADO** — se ejecutó de verdad y se muestra el resultado.
- **VERIFICADO PARCIALMENTE** — se comprobó lo que se puede comprobar sin credenciales reales;
  queda una parte que solo se puede confirmar en producción.
- **PENDIENTE PARA FELIPE** — requiere Supabase real y credenciales de Mercado Pago. Está en
  `PUESTA-EN-MARCHA.md` paso 7.

**Las pruebas se pueden repetir.** Están en `scripts/verificar-seguridad.mjs`:

```bash
npm run dev                             # en una terminal
node scripts/verificar-seguridad.mjs    # en otra
```

---

## 1. `npm run build` y `npx tsc --noEmit` sin errores

**VERIFICADO.**

```
✓ Compiled successfully
  Running TypeScript ...
  Finished TypeScript in 3.8s
✓ Generating static pages (10/10)
```

`npx tsc --noEmit` termina sin salida (sin errores). TypeScript corre en modo estricto y además
con `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters` y
`noFallthroughCasesInSwitch`.

Las 18 rutas se construyen: la landing (estática, revalidada cada 60 s), los dos legales, las
tres de retorno de pago, el 404, la imagen OG, `robots.txt`, `sitemap.xml`, las dos del panel y
los cinco endpoints de API.

---

## 2. Checkout con un precio manipulado desde el cliente → el servidor lo ignora

**VERIFICADO.** Dos ataques distintos, los dos rechazados:

| Ataque | Resultado |
|---|---|
| `items: [{ id: 'gm', cantidad: 1, precio: 1 }]` | **HTTP 400** |
| `total: 100, costoEnvio: 0` en la raíz del cuerpo | **HTTP 400** |

El esquema de Zod es `.strict()`, así que un campo `precio` o `total` **hace fallar la petición
entera** en vez de ignorarse en silencio. Esto es más fuerte de lo que pide el checklist: no es
que el servidor descarte el precio, es que la petición ni siquiera se considera válida.

Aunque el esquema fuera permisivo, el total se calcula en `calcularTotales()`
(`src/lib/precios.ts`), que **solo recibe `id` y `cantidad`**. No existe una ruta de código por
la que un precio del cliente pueda llegar al monto que se cobra.

---

## 3. Compra hacia una comuna fuera de la lista → 400

**VERIFICADO.** `comuna: 'Puente Alto'` → **HTTP 400**, con el mensaje
*"Elige una de las comunas donde entregamos"*.

Tres capas independientes:

1. En el formulario la comuna es un `<select>` cerrado con solo las 9 comunas.
2. El servidor valida con `z.enum(COMUNAS)`.
3. Las 9 comunas se definen una sola vez, en `src/lib/logistica.ts`.

**Comprobaciones adicionales del mismo endpoint, todas VERIFICADAS:**

| Prueba | Resultado |
|---|---|
| Comprar sin aceptar los términos | HTTP 400 |
| Pedir 999 unidades de un SKU (el tope es 10) | HTTP 400 |
| Honeypot relleno (comportamiento de bot) | HTTP 200 falso, sin crear pedido ni preferencia |
| Formulario enviado en 400 ms (el mínimo es 3 s) | HTTP 400 |
| 7 intentos seguidos desde la misma IP (el tope es 5 / 10 min) | HTTP 429 en el séptimo |

---

## 4. Webhook con firma inválida → 401

**VERIFICADO.** Cuatro escenarios:

| Escenario | Resultado |
|---|---|
| Firma `v1` inventada | **HTTP 401** |
| Sin ninguna cabecera `x-signature` | **HTTP 401** |
| Firma **válida**, calculada con el manifiesto oficial | **No 401** — se acepta y sigue |
| Firma calculada con el manifiesto en otro orden | **HTTP 401** |

La cuarta prueba es la que confirma que la implementación es la correcta y no una que "acepta
cualquier cosa": una firma criptográficamente bien calculada pero sobre un manifiesto mal
armado se rechaza.

El manifiesto usa la plantilla exacta que publica Mercado Pago:

```
id:[data.id_url];request-id:[x-request-id_header];ts:[ts_header];
```

con `data.id` tomado del *query param* de la URL (no del cuerpo), pasado a minúsculas si viene
en mayúsculas, y omitiendo por completo los trozos ausentes. HMAC-SHA256 en hexadecimal,
comparado con `timingSafeEqual`.

> Fuente consultada durante la implementación:
> <https://www.mercadopago.cl/developers/es/docs/checkout-pro/additional-content/notifications/webhooks>

Extra sobre lo que pide el checklist: se rechazan también las notificaciones con más de 15
minutos de antigüedad, para cortar el reenvío de una notificación legítima capturada.

---

## 5. Webhook duplicado con el mismo `payment_id` → un solo descuento de stock

**VERIFICADO PARCIALMENTE.** La parte que no necesita base de datos está comprobada; la que sí,
queda para la compra de prueba.

Lo que sí está verificado: el webhook con firma válida llega hasta la llamada a
`confirmar_pago()` sin errores de código.

Lo que garantiza la idempotencia, por diseño (`supabase/migrations/002_funciones.sql`):

1. **Un índice único** sobre `pedidos.mp_payment_id`. La base de datos hace imposible que dos
   filas compartan el mismo pago, aunque el código tuviera un error.
2. **`select ... for update`** al principio de `confirmar_pago()`. Dos webhooks simultáneos se
   ponen en fila; el segundo no empieza hasta que el primero termina.
3. **Salida temprana**: si el pedido ya tiene ese `mp_payment_id`, o ya está en estado `pagado`
   / `pagado_sin_stock` / `entregado`, devuelve `ya_procesado` y no toca el stock.
4. **Todo en una sola transacción**: comprobar, comparar el monto y descontar ocurren
   atómicamente. No hay ventana entre leer y escribir.

**PENDIENTE PARA FELIPE**: en `PUESTA-EN-MARCHA.md` paso 7.3 se comprueba que el stock baja
exactamente una unidad tras una compra. Mercado Pago reintenta el webhook si no recibe un 200,
así que el caso duplicado se da solo en producción.

---

## 6. Compra de un producto con `stock = 0` → bloqueada

**VERIFICADO PARCIALMENTE.** Hay cuatro barreras; las dos primeras están verificadas por código
y las dos últimas necesitan la base real.

1. **En la página**: con stock 0 la card sale en gris y el botón está `disabled` con el texto
   "Agotado".
2. **En el carrito**: `agregar()` corta de inmediato si el producto está agotado, y
   `fijarCantidad()` topea la cantidad al stock disponible.
3. **Al crear la preferencia**: `verificarDisponibilidad()` consulta Supabase antes de generar
   el cobro. Si no alcanza, responde **HTTP 409** con el detalle de qué falta, y no se crea
   ninguna preferencia de pago.
4. **Al confirmar el pago**: `descontar_stock()` actualiza con la condición
   `where id = $1 and stock >= cantidad`. Si no alcanza, no actualiza ninguna fila y toda la
   transacción se revierte.

Y si el stock se acaba entre que la persona empieza a pagar y el pago se confirma —que es la
única ventana real—, el pedido queda en estado **`pagado_sin_stock`**, se le manda un correo de
alerta a Felipe y aparece con un aviso rojo arriba del panel. **Nunca se pierde en silencio**,
como exige `docs/02-catalogo.md §6`.

**PENDIENTE PARA FELIPE**: poner un producto en 0 desde el panel y confirmar que no se puede
comprar.

---

## 7. `/admin/pedidos` sin sesión → redirige al login

**VERIFICADO.** Cuatro pruebas:

| Prueba | Resultado |
|---|---|
| `GET /admin/pedidos` sin cookie | **HTTP 307** → `/admin?error=sesion` |
| `GET /api/admin/csv` sin cookie | **HTTP 401** |
| `POST /api/admin/acciones` cambiando stock, sin cookie | **HTTP 401** |
| `POST /api/admin/entrar` con contraseña incorrecta | **HTTP 401** |

Las páginas redirigen y las APIs devuelven 401: es la distinción correcta.

Sobre el resto de los requisitos de `docs/06-seguridad.md §7`:

- La contraseña se compara con **`crypto.timingSafeEqual`** sobre los hashes SHA-256, nunca con
  `===`. Comparar hashes en vez de textos evita que la duración filtre siquiera el largo de la
  contraseña real.
- La sesión va en **cookie firmada con HMAC-SHA256**, `httpOnly` + `secure` + `sameSite=lax`,
  con expiración de 8 horas incluida dentro de la firma (no se puede extender editando la
  cookie).
- Las mutaciones exigen **token CSRF de doble envío** *más* verificación de
  `Origin`/`Sec-Fetch-Site`.
- Login limitado a **5 intentos cada 15 minutos** por IP.
- `/admin` responde con la cabecera `X-Robots-Tag: noindex, nofollow, noarchive` y está en el
  `disallow` de `robots.txt`.

---

## 8. `grep` del bundle cliente buscando secretos → sin resultados

**VERIFICADO.** Se escanearon los 18 archivos JS y CSS que se sirven al navegador
(`.next/static`), buscando tanto los nombres de las variables como los **valores literales** que
había cargados en `.env.local` durante el build:

```
LIMPIO   service_role
LIMPIO   SUPABASE_SERVICE_ROLE_KEY
LIMPIO   MP_ACCESS_TOKEN
LIMPIO   MP_WEBHOOK_SECRET
LIMPIO   ADMIN_PASSWORD
LIMPIO   ADMIN_SESSION_SECRET
LIMPIO   RESEND_API_KEY
LIMPIO   (los cinco valores literales de prueba)
```

Buscar los valores además de los nombres es lo que hace la prueba útil: un secreto filtrado
aparecería como su valor, no como el nombre de su variable.

La garantía estructural es que `src/lib/env.ts`, `src/lib/supabase.ts`, `src/lib/mercadopago.ts`
y `src/lib/correo.ts` importan **`server-only`**: si alguien intenta importarlos desde un
componente cliente, **el build falla**. No depende de que nadie se equivoque.

**Historial de git**: también revisado. Nunca se versionó un `.env` con valores. `.env.example`
sí está versionado, pero todas sus claves están vacías; las únicas coincidencias con palabras
como `service_role` o `APP_USR-` son **texto explicativo de los comentarios**, no valores.

---

## 9. Lighthouse mobile ≥ 90 en las cuatro categorías

**PENDIENTE PARA FELIPE.** No se pudo ejecutar: no hay navegador disponible en el entorno donde
se construyó el proyecto. Hay que correrlo sobre el sitio ya publicado.

Cómo hacerlo: abre `https://lacasadelestratega.cl` en Chrome → clic derecho → **Inspeccionar**
→ pestaña **Lighthouse** → modo **Mobile** → **Analyze page load**.

Lo que sí está hecho para llegar a esos números:

- **Cero JavaScript de terceros por defecto.** Meta y GA solo se cargan si hay ID configurado
  *y* la persona aceptó cookies.
- **Fuentes autohospedadas** con `next/font`: ninguna petición a Google en tiempo de ejecución.
- **Sin librerías de animación.** Todo es CSS + un `IntersectionObserver`.
- **Sin imágenes pesadas** mientras no haya fotos: las ilustraciones son SVG inline de menos de
  1 KB cada una. Cuando lleguen las fotos, `next/image` las sirve en AVIF/WebP.
- **La landing es estática** (revalidada cada 60 s), así que llega desde el CDN.
- Accesibilidad: `lang="es-CL"`, jerarquía de encabezados correcta (un `h1`, luego `h2`), foco
  visible en todo, targets táctiles de 44 px, `alt` real en las imágenes, formularios con
  `<label>` asociado y errores con `role="alert"`.
- SEO: metadatos completos, OpenGraph con imagen generada, JSON-LD de `Organization`,
  `LocalBusiness` (con las 9 comunas como `areaServed`), `FAQPage` y un `Product` con su
  `offer` por cada SKU, `robots.txt` y `sitemap.xml`.

---

## 10. Navegación completa del flujo de compra solo con teclado

**VERIFICADO POR CONSTRUCCIÓN**, sin navegador para confirmarlo visualmente.

Lo que está implementado:

- **Enlace "Saltar al contenido"** como primer elemento enfocable de la página.
- **Foco visible siempre**: `outline: 3px solid var(--color-dorado)` con `offset: 2px` en todo
  elemento interactivo. En ningún lugar se quita el outline sin reemplazarlo.
- **El carrito es un diálogo modal de verdad**: `role="dialog"`, `aria-modal="true"`, el foco
  entra al panel al abrirse, el tabulador queda **atrapado dentro** (adelante y atrás con
  Shift+Tab), cierra con **Escape** y **devuelve el foco a donde estaba** al cerrarse.
- **Todos los controles son elementos nativos**: `<button>`, `<input>`, `<select>`,
  `<details>`. No hay ni un `div` haciendo de botón.
- **Al enviar el formulario con errores, el foco salta al primer campo con problema.**
- **La FAQ usa `<details>`/`<summary>` nativos**: accesible de fábrica.
- **Los cambios dinámicos se anuncian**: la barra de despacho gratis, los avisos del carrito y
  los errores usan `aria-live` / `role="alert"` / `role="status"`.
- **Targets táctiles de 44×44 px mínimo** en todos los botones y campos.

**PENDIENTE PARA FELIPE**: recorrer la compra completa usando solo Tab, Shift+Tab, Enter,
Espacio y Escape, sin tocar el mouse. Es una prueba de dos minutos y vale la pena hacerla.

---

## Extra: cabeceras de seguridad

**VERIFICADO.** Todas presentes en la respuesta:

```
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), interest-cohort=()
Content-Security-Policy-Report-Only: ... (con nonce por petición)
```

La CSP incluye `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`,
`form-action 'self' https://*.mercadopago.com https://*.mercadolibre.com` y
`upgrade-insecure-requests`, y usa un **nonce distinto en cada petición**, generado en
`src/proxy.ts`.

Arranca en `Report-Only` tal como pide `docs/06-seguridad.md §6`. Se pasa a bloqueante con
`CSP_MODO=bloqueante`, sin tocar código (instrucciones en `PUESTA-EN-MARCHA.md` paso 8).

---

## Extra: dependencias

**VERIFICADO.** `npm audit`:

```
found 0 vulnerabilities
```

El proyecto tiene **7 dependencias directas**: `next`, `react`, `react-dom`,
`@supabase/supabase-js`, `resend`, `zod` y `server-only`. Nada más. `package-lock.json` está
versionado con las versiones fijadas.

---

## Resumen

| # | Punto del checklist | Estado |
|---|---|---|
| 1 | Build y typecheck sin errores | **VERIFICADO** |
| 2 | Precio manipulado desde el cliente | **VERIFICADO** |
| 3 | Comuna fuera de la lista | **VERIFICADO** |
| 4 | Webhook con firma inválida | **VERIFICADO** |
| 5 | Webhook duplicado | **PARCIAL** — falta la compra de prueba |
| 6 | Compra con stock 0 | **PARCIAL** — falta la compra de prueba |
| 7 | Panel sin sesión | **VERIFICADO** |
| 8 | Secretos en el bundle cliente | **VERIFICADO** |
| 9 | Lighthouse mobile ≥ 90 | **PENDIENTE** — requiere el sitio publicado |
| 10 | Navegación con teclado | **VERIFICADO POR CONSTRUCCIÓN** |
| + | Cabeceras de seguridad y CSP | **VERIFICADO** |
| + | `npm audit` | **VERIFICADO** — 0 vulnerabilidades |

**17 de 17 comprobaciones ejecutables pasaron.**

Las tres pendientes (5, 6 y 9) no se pueden resolver sin credenciales reales ni un navegador, y
están todas cubiertas por el paso 7 de `PUESTA-EN-MARCHA.md`. **La compra de prueba con
credenciales `TEST-` de Mercado Pago no es opcional**: es lo que cierra este checklist.

---

## Rediseño — verificación del 6 de octubre de 2026

Después de aplicar `docs/12-rediseno.md`:

- **`npm run build` y `npx tsc --noEmit`**: sin errores. 21 páginas generadas, entre ellas
  `/jugadores`, las cinco `/comprar/[id]` y las dos variantes `/campana/juntos` y
  `/campana/pensar`.
- **`scripts/verificar-seguridad.mjs`**: **17 de 17** comprobaciones pasan, igual que antes.
  Precio inyectado → 400, comuna fuera de cobertura → 400, webhook con firma inválida → 401,
  panel sin sesión → redirige / 401, cabeceras y CSP presentes.
- **Campaña en el checkout**: `"campana": "juntos"` pasa la validación; `"campana": "hackeo"`
  → **HTTP 400**. El cuerpo que manda el navegador sigue sin llevar ni un precio: solo ids,
  cantidades, datos de entrega y la campaña.
- **Prueba del hero** (navegador headless, sin hacer scroll), borde superior de la primera
  tarjeta respecto del alto de la ventana:

  | Ventana | `/` | `/?c=juntos` | `/?c=pensar` |
  |---|---|---|---|
  | 375 × 667 | 606 / 667 ✓ | 606 / 667 ✓ | 606 / 667 ✓ |
  | 390 × 664 | 608 / 664 ✓ | 608 / 664 ✓ | 608 / 664 ✓ |
  | 1280 × 720 | 583 / 720 ✓ | 583 / 720 ✓ | 583 / 720 ✓ |
  | 1440 × 900 | 584 / 900 ✓ | 584 / 900 ✓ | 584 / 900 ✓ |

- **Compra directa recorrida de punta a punta**: "Lo quiero" del Pack Portátil → `/comprar/cm` →
  "Súmale el reloj y te llevas el despacho gratis" → Agregar → la barra marca "Despacho gratis
  conseguido" y el total queda en $54.980 → formulario → envío. Con la base de datos falsa de
  local, el servidor responde 503 al verificar stock, que es lo esperado.
- Sin desborde horizontal en ninguna de las medidas probadas.

**PENDIENTE PARA FELIPE**: correr `supabase/migrations/004_campana.sql` y hacer una compra de
prueba entrando por `/?c=juntos`; el pedido debe quedar con `campana = 'juntos'`.

---

## Franja del hero según la altura — 15 de octubre de 2026

Con `public/hero.jpg` publicada, la franja de la foto empujaba las tarjetas fuera de la primera
pantalla en los celulares bajos. Ahora la franja (por debajo de 1024 px de ancho) se muestra solo
con `@media (min-height: 830px)`, y tiene un alto tope (`clamp(7.5rem, 40vw, 11rem)`) para que lo
que ocupa dependa de la altura y no del ancho. Cuando está oculta, un `<source>` del `<picture>`
entrega un pixel vacío y el celular no descarga la foto.

**Cómo se calibró el 830.** En cada ventana se midió el borde superior de la primera tarjeta con la
franja forzada a mostrarse: el peor caso es 784 px (390 de ancho). 830 deja al menos 46 px de
tarjeta a la vista cada vez que la franja aparece.

| Ventana | Con la franja forzada | Regla real: franja | Tarjeta | ¿Descarga la foto? |
|---|---|---|---|---|
| 375 × 667 | 776 (no asoma) | oculta | 606 ✓ | no |
| 390 × 664 | 784 (no asoma) | oculta | 608 ✓ | no |
| 360 × 800 | 768 | oculta | 604 ✓ | no |
| 390 × 800 | 784 | oculta | 608 ✓ | no |
| 375 × 812 | 776 | oculta | 606 ✓ | no |
| 390 × 844 | 784 | visible | 784 ✓ | sí |
| 414 × 896 | 771 | visible | 771 ✓ | sí |
| 430 × 932 | 780 | visible | 780 ✓ | sí |
| 768 × 1024 | 754 | visible | 754 ✓ | sí |
| 820 × 1180 | 736 | visible | 736 ✓ | sí |
| 1024 × 768 (desktop) | 667 | visible (columna derecha) | 667 ✓ | sí |
| 1280 × 720 (desktop) | 583 | visible (columna derecha) | 583 ✓ | sí |
| 1440 × 900 (desktop) | 584 | visible (columna derecha) | 584 ✓ | sí |

En ninguna ventana fallan las dos cosas a la vez: o se ve la foto y asoman las tarjetas, o no se
ve la foto y asoman las tarjetas.

**No verificado:** `prefers-reduced-data` (el navegador de pruebas no lo puede simular y casi
ningún navegador lo soporta hoy). Tampoco se probó en un iPhone real: Safari muestra y esconde
sus barras, y conviene confirmar en el teléfono que la franja aparece cuando hay espacio.

## Menos texto, más producto — 4 de diciembre de 2026

Con el hero oscuro (`docs/13`) se volvió a medir el borde superior de la primera tarjeta. La
regla de la franja no cambió (sigue en 830 px de alto); lo que cambió es lo que hay alrededor:
el hero perdió una frase, los packs ganaron 16 px de aire arriba (antes el hero crema seguía
de largo hacia los packs; ahora hay un corte de fondo).

**Con la franja forzada**, el peor caso es 774 px (430 de ancho; antes 784). Con 830 quedan al
menos 56 px de tarjeta a la vista cada vez que la franja aparece.

| Ventana | Con la franja forzada | Regla real: franja | Tarjeta | ¿Descarga la foto? |
|---|---|---|---|---|
| 375 × 667 | 744 (no asoma) | oculta | 574 ✓ | no |
| 390 × 664 | 752 (no asoma) | oculta | 576 ✓ | no |
| 360 × 800 | 736 | oculta | 572 ✓ | no |
| 390 × 800 | 752 | oculta | 576 ✓ | no |
| 375 × 812 | 744 | oculta | 574 ✓ | no |
| 390 × 844 | 752 | visible | 752 ✓ | sí |
| 414 × 896 | 765 | visible | 765 ✓ | sí |
| 430 × 932 | 774 | visible | 774 ✓ | sí |
| 768 × 1024 | 765 | visible | 765 ✓ | sí |
| 820 × 1180 | 747 | visible | 747 ✓ | sí |
| 1024 × 768 (desktop) | — | fondo del hero | 625 ✓ | sí |
| 1152 × 720 (desktop) | — | fondo del hero | 590 ✓ | sí |
| 1280 × 720 (desktop) | — | fondo del hero | 657 ✓ | sí |
| 1366 × 768 (desktop) | — | fondo del hero | 685 ✓ | sí |
| 1440 × 900 (desktop) | — | fondo del hero | 694 ✓ | sí |
| 1920 × 1080 (desktop) | — | fondo del hero | 815 ✓ | sí |

**También verificado (Chromium de Playwright, celular 390 × 844 con toque y computador):**

- Palabras visibles en la portada: 1.145 antes, ~555 después (520 en el contenido principal).
- Fila de packs en el celular: cinco tarjetas de 338 px, la siguiente asoma 20 px, el snap deja
  cada tarjeta alineada al margen y la página no se desborda a lo ancho.
- Escalonado en el computador: las tarjetas aparecen con 120 ms de diferencia al entrar.
- `prefers-reduced-motion: reduce`: sin entrada del hero, marquesina quieta, tarjetas visibles
  de inmediato. Sin esa preferencia, la marquesina se pausa con el mouse encima.
- Ficha `/comprar/cm` con tres fotos (copiadas a mano para la prueba y borradas después):
  puntos, contador y deslizamiento sincronizados. Con una foto, sin controles.
- Regalo marcado en la ficha: el cuerpo que va a `/api/checkout` lleva `esRegalo: true` y el
  mensaje (la llamada se interceptó en la prueba: no se creó ningún pago).
- `<title>`, descripción, canonical e imagen para compartir propios en cada ficha; `/og/cm`
  responde una imagen de 1200 × 630.

**No verificado:** un iPhone o Android real (deslizar con el dedo de verdad, Safari y sus barras).

## Hero a sangre con el encabezado flotando — 5 de diciembre de 2026

`docs/13 §8`: la barra de anuncio, el encabezado y el hero son un solo campo oscuro. El
encabezado de la portada es transparente, va encima del hero (sticky con margen inferior
negativo igual a su alto) y se vuelve sólido pasados 80 px de scroll.

**Cómo se ganó la presencia sin mover las tarjetas.** El hero ahora empieza justo bajo la
barra de anuncio y pasa por debajo del encabezado. En el computador la foto llena también esos
64 px. En el celular y la tablet la franja va a sangre (sin caja ni borde) y sube por debajo del
encabezado: su alto es la franja calibrada (`clamp(7.5rem, 40vw, 11rem)`, donde va el producto)
más lo que antes ocupaban el encabezado y el aire de arriba. El producto queda en la parte
calibrada. Resultado: cada tarjeta queda 1 px **más arriba** que antes (el borde del
encabezado ya no existe). La regla de 830 px no cambió.

**Regla real** (las 16 medidas) y **con la franja forzada** (el peor caso, las 10 de celular y
tablet):

| Ventana | Con la franja forzada | Regla real: franja | Tarjeta | ¿Descarga la foto? |
|---|---|---|---|---|
| 375 × 667 | 743 (no asoma) | oculta | 573 ✓ | no |
| 390 × 664 | 751 (no asoma) | oculta | 575 ✓ | no |
| 360 × 800 | 735 | oculta | 571 ✓ | no |
| 390 × 800 | 751 | oculta | 575 ✓ | no |
| 375 × 812 | 743 | oculta | 573 ✓ | no |
| 390 × 844 | 751 | visible | 751 ✓ | sí |
| 414 × 896 | 764 | visible | 764 ✓ | sí |
| 430 × 932 | 773 | visible | 773 ✓ | sí |
| 768 × 1024 | 764 | visible | 764 ✓ | sí |
| 820 × 1180 | 746 | visible | 746 ✓ | sí |
| 1024 × 768 (desktop) | — | fondo del hero | 608 ✓ | sí |
| 1152 × 720 (desktop) | — | fondo del hero | 589 ✓ | sí |
| 1280 × 720 (desktop) | — | fondo del hero | 656 ✓ | sí |
| 1366 × 768 (desktop) | — | fondo del hero | 684 ✓ | sí |
| 1440 × 900 (desktop) | — | fondo del hero | 693 ✓ | sí |
| 1920 × 1080 (desktop) | — | fondo del hero | 814 ✓ | sí |

El peor caso con la franja forzada es 773 px (430 de ancho): con 830 quedan 57 px de tarjeta.

**Contraste del encabezado, medido.** Se escondió el texto, los íconos y el logo, se capturó lo
que queda detrás de cada enlace e ícono, y se tomó el píxel más claro de cada caja contra el
crema del texto (#FAF3E8). Siete posiciones de scroll (0, 60, 700, 1500, 2600, 3600 y 4600 px),
en 1440 × 900 y en 390 × 844:

- Transparente (sobre el degradado y la foto): peor caso **14,1:1** (ícono del carrito en el
  computador, scroll 60, fondo rgb(49, 32, 26)).
- Sólido (sobre secciones crema y oscuras): peor caso **13,7:1** (fondo rgb(41, 38, 34)).
- AA pide 4,5:1. Al pasar el mouse los enlaces van en dorado: 5,0:1 contra el peor fondo.

**Foco con teclado:** contorno dorado de 3 px, 5,0:1 contra el fondo más claro medido (para
contornos se pide 3:1).

**Cambio de estado:** transparente hasta 80 px de scroll, sólido desde 81. Transición de 0,3 s;
con `prefers-reduced-motion: reduce` la duración queda en 0,01 ms (cambia sin animar).

`/comprar/[id]` y `/jugadores` no cambian: siguen con el encabezado crema de siempre.

**No verificado:** un teléfono real (Safari muestra y esconde sus barras y eso mueve el umbral
de 80 px respecto de lo que ve la persona).

## Inventario por componentes — 17 de diciembre de 2026

Verificación de `docs/14-inventario-por-componentes.md §Verificación`. Las migraciones se
corrieron contra un **Postgres 17 local y desechable**, con los roles de Supabase recreados
(`anon`, `authenticated`, `service_role` con `bypassrls`) y los mismos privilegios por defecto
que da Supabase a las tablas nuevas. No se tocó la base de producción.

Se puede repetir con `scripts/verificar-inventario.mjs` (instrucciones en su encabezado).
Para simular la base que ya está en producción, el script corre primero 001–004 tal como
estaban en el commit `c4de643` (stock por producto, seed viejo) y después el 006 encima.

### Caso 1 — `v_disponibilidad` con juego=3, bolso=0, reloj=5

**VERIFICADO.**

```
{"tradicional":3,"reloj":5,"im":3,"gm":0,"cm":0}
✔ tradicional 3, cm 0, im 3, gm 0, reloj 5
```

### Caso 2 — carrito 1 Portátil + 1 Desafío con juego=1 → rechazado al crear la preferencia

**VERIFICADO** con la misma función (`evaluarCarrito`, `src/lib/inventario.ts`) y las mismas
tres lecturas que hace `verificarDisponibilidad()` en el checkout, contra la base real:

```
disponibilidad por producto: cm 1, im 1 → validación línea por línea lo DEJARÍA PASAR
evaluarCarrito → {"ok":false,"componentes":[{"id":"juego","necesita":2,"hay":1}],"noDisponibles":[]}
✔ Rechazado: necesita 2 juegos, hay 1
✔ Control: 1 Portátil + 1 reloj con juego=1 sí pasa
✔ 2 Completo + 4 relojes con juego=1, reloj=5 → faltan juego 2/1, reloj 6/5
✔ Producto desactivado → rechazado
✔ confirmar_pago del mismo carrito → pagado_sin_stock; stock intacto {"juego":1,"bolso":5,"reloj":5}
```

La primera línea es el bug que se corrige: cada pack por separado dice "1 disponible", y el
modelo viejo, que miraba línea por línea, lo habría cobrado. El checkout responde **HTTP 409**
con: *"No nos alcanza el stock para tu carrito: lleva 2 juegos de ajedrez y nos queda 1.
Ajusta tu carrito e inténtalo de nuevo."* La última línea es la segunda red: si un carrito
imposible llegara igual a pagarse, el webhook lo deja en `pagado_sin_stock` sin tocar el stock.

**PENDIENTE PARA FELIPE (parcial):** no se pudo levantar la API de Supabase (PostgREST) en
local, así que la petición HTTP a `/api/checkout` no se ejecutó de punta a punta. Se prueba en
producción con el paso 7 de `PUESTA-EN-MARCHA.md` después de correr el 006.

### Caso 3 — dos `descontar_pedido` simultáneos sobre el último juego

**VERIFICADO.** Dos conexiones distintas, con transacciones abiertas a la vez:

```
✔ La segunda llamada queda esperando el bloqueo de la primera
  segunda llamada: falló: sin_stock (juego: necesita 1, hay 0)
✔ Una descuenta, la otra falla limpio con sin_stock; stock {"bolso":5,"reloj":5,"juego":0}, nada negativo
```

Además, una ráfaga: 30 rondas de 6 `confirmar_pago` lanzados en paralelo con carritos cruzados
(Completo; Portátil + reloj; Desafío; 2 relojes; Esencial + Completo; 2 Portátil) sobre juego=3, bolso=2, reloj=3:

```
✔ 30 rondas de 6 confirmar_pago en paralelo: 0 deadlocks
✔ Stock negativo en 0 de 30 rondas
✔ Stock final = inicial − lo de los pedidos pagados en 30 de 30 rondas
```

### Caso 4 — `devolver_stock` restaura los tres componentes

**VERIFICADO.**

```
antes {"bolso":6,"juego":9,"reloj":8} → pagado {"bolso":4,"juego":6,"reloj":5} → devuelto {"bolso":6,"juego":9,"reloj":8}
✔ El pago descontó 3 juegos, 2 bolsos y 3 relojes
✔ devolver_stock dejó los tres componentes en sus valores previos
✔ Webhook repetido → ya_procesado, sin segundo descuento
```

(Pedido: 2 Completo + 1 Esencial + 1 reloj.)

### Migración, permisos y RLS

**VERIFICADO.**

| Comprobación | Resultado |
|---|---|
| 006 sobre una base con el modelo viejo | corre |
| 006 por segunda vez | corre (idempotente) |
| Cadena completa 001→006 otra vez encima | corre; el stock ajustado (bolso 7) no se pisa |
| `migraciones-completas.sql` en base vacía y en base existente | corre |
| Base vacía con los números de partida | tradicional 20, cm 10, im 12, gm 10, reloj 12 |
| Las 5 tablas | RLS activo, 0 políticas |
| `productos.stock` | ya no existe |
| `descontar_stock(text, integer)` | eliminada |
| `descontar_pedido`, `devolver_stock`, `confirmar_pago` | `security invoker`, solo `service_role` ejecuta |
| `anon` / `authenticated` leen `componentes`, `producto_componentes` | 0 filas (RLS) |
| `anon` / `authenticated` leen `v_disponibilidad` | *permission denied* |
| `anon` / `authenticated` llaman `descontar_pedido` | *permission denied* |
| `service_role` lee `v_disponibilidad` | 5 filas |

### Build

**VERIFICADO.** `npx tsc --noEmit` sin errores y `npm run build` completo.

**NO VERIFICADO EN PANTALLA:** el panel nuevo (`/admin/pedidos`, sección Stock) compila, pero
no se pudo abrir con datos sin una API de Supabase local. Revisarlo al entrar al panel después
de correr el 006.

## Pasarela detrás de una interfaz y migración 007 — 17 de diciembre de 2026

### Base de datos

**VERIFICADO** con `scripts/verificar-inventario.mjs` contra el mismo Postgres 17 desechable:
**57 de 57 comprobaciones**, las de la sección anterior y estas:

```
✔ 007 corre sobre la base existente
✔ 007 se puede volver a correr (idempotente)
✔ 006 se puede volver a correr después de 007
✔ 005 se puede volver a correr después de 007
✔ La cadena completa 001→007 se puede volver a correr encima
✔ pedidos ya no tiene columnas mp_* (pago_id, pasarela, cobro_id)
  [{"pasarela":"mercadopago","cobro_id":"pref-111","pago_id":"1111111111"},
   {"pasarela":"mercadopago","cobro_id":"pref-222","pago_id":null},
   {"pasarela":null,"cobro_id":null,"pago_id":null}]
✔ Los ids de los pedidos históricos se conservaron tal cual
✔ pasarela = mercadopago donde había algo de MP; null en el pedido que nunca llegó a la pasarela
✔ Índice único por (pasarela, pago_id); el de mp_payment_id ya no está
✔ Solo existe confirmar_pago(uuid, text, text, integer)
✔ Un pago_id sin pasarela se rechaza
✔ confirmar_pago(uuid, text, text, integer): security invoker, ejecuta solo service_role
✔ Mismo pago dos veces → pagado, ya_procesado
✔ El mismo pago de la misma pasarela en otro pedido → pago_de_otro_pedido
✔ El mismo número de pago en OTRA pasarela no choca → pagado
✔ Se descontaron 2 juegos (pa1 y pa3), no 3 ni 4
✔ Sin pasarela → error 22004, no "pagado_sin_stock"
```

Los pedidos "históricos" se insertan con las columnas `mp_*` **antes** de correr 006 y 007,
sobre una base armada con 001–004 del commit `c4de643`, que es como está producción.

La prueba de volver a correr la cadena encontró un error real, ya corregido: con las dos
versiones de `confirmar_pago` presentes, `comment on function public.confirmar_pago` sin firma
(002 y 006) es ambiguo y aborta el archivo.

`migraciones-completas.sql` (regenerado con 007) corre en una base vacía, otra vez encima de
sí mismo y sobre la base de las pruebas; en las tres queda una sola `confirmar_pago`.

### HTTP

**VERIFICADO** con `scripts/verificar-seguridad.mjs` contra `next start` del build nuevo
(puerto 3100), con la clave de Supabase y el token de Mercado Pago reemplazados por valores
falsos para que ningún checkout válido pudiera escribir en la base real: **17 de 17**. Las del
webhook pasan ahora por la interfaz:

| Prueba | Resultado |
|---|---|
| Firma inválida / sin firma / manifiesto en otro orden | 401 |
| Firma válida | 500: la firma se acepta y falla la consulta a MP con el token falso (`[webhook mercadopago] falló la verificación: … HTTP 401`), que es lo esperado |
| Evento `merchant_order` firmado | 200 `{"recibido":true}` (se ignora) |
| `POST` y `GET /api/webhooks/flow` (pasarela no registrada) | 404 |
| `GET /api/webhooks/mercadopago` | 200 |
| HTML de `/comprar/cm` | "Pagar con tarjeta" y "Procesado por Mercado Pago" |

`npx tsc --noEmit` sin errores y `npm run build` completo.

**PENDIENTE PARA FELIPE:** un pago de prueba real de punta a punta (paso 7 de
`PUESTA-EN-MARCHA.md`) después de correr la 007 en Supabase.

---

## Nombres nuevos de los packs y URLs legibles (21 de diciembre de 2026)

En Postgres desechable y contra `next start` del build nuevo. No se tocó la base real.

| Prueba | Resultado |
|---|---|
| Base antigua (001–004 originales) + `003_seed.sql` nuevo | Los cuatro nombres cambian; precio, `activo` y stock quedan igual |
| `003_seed.sql` corrido dos veces, y otra vez después de 005–007 | Mismo resultado |
| Base vacía con todas las migraciones, y con el archivo combinado | Nace con los nombres nuevos |
| `scripts/verificar-inventario.mjs` | 57/57 |
| `/comprar/tradicional`, `cm`, `im`, `gm`, `reloj` | 301 al slug correspondiente |
| `/comprar/cm?c=juntos` | 301 a `/comprar/pack-portatil?c=juntos` |
| Las cinco fichas con slug | 200, con título, descripción y canónica nuevos |
| `/comprar/inventado` | 404 |
| Sitemap y enlaces de la portada y `/jugadores` | Solo slugs |
| Nombres antiguos en el HTML de `/`, `/?c=juntos`, `/jugadores`, `/comprar/pack-completo` y `/terminos` | Ninguno |

## Flow como pasarela activa (22 de diciembre de 2026)

Sin credenciales de Flow: hoy no existen en `.env.local` (se cargan con
`scripts/configurar-flow.sh`). Nada de esto llamó a Flow ni escribió en la base.

### Verificado

| Prueba | Resultado |
|---|---|
| `npm test`: firma de Flow con el ejemplo de la documentación (`amount5000apiKeyXXXX-XXXX-XXXXcurrencyCLP`), orden por nombre, `s` excluido, HMAC-SHA256 hex, sin codificar para URL | 7/7 |
| `tsc --noEmit` y `npm run build` sin las variables de Flow | OK; aparece `ƒ /pago/retorno/[pasarela]` |
| `/`, `/terminos`, `/privacidad`, `/jugadores`, una ficha, `/pago/exito`, `/pendiente`, `/error` con `next start`, sin variables de Flow | 200 en todas |
| "Mercado Pago" en el HTML de esas páginas | Ninguna vez |
| Franja, paso 02, FAQ, descripción del sitio | Textos nuevos, sin marca |
| Términos y privacidad | Nombran a Flow, fecha 22 de diciembre de 2026 |
| `POST /api/checkout` válido sin variables de Flow | 503: "El pago todavía no está habilitado en el sitio (Flow: falta FLOW_API_KEY, falta FLOW_SECRET_KEY, falta FLOW_ENTORNO …)". No se crea pedido: la comprobación va antes de la base |
| `/pago/retorno/flow` sin token (GET y POST) | 303 → `/pago/error` |
| `/pago/retorno/flow` con token en el query string (GET y POST) o en el cuerpo (POST) | Consulta a Flow → sin credenciales, falla → 303 → `/pago/pendiente` |
| `/pago/retorno/mercadopago` y `/pago/retorno/otra` | 404 |
| `/pago/pendiente` sin pedido | "Tu pago sigue en proceso", sin quedarse en "confirmando…" |
| `POST /api/webhooks/flow` sin token / con token sin credenciales | 401 / 500 (Flow reintenta) |
| `POST /api/webhooks/mercadopago` sin firma | 401, como antes |
| El token no aparece en el log del servidor | Confirmado |

**`flow.ts` contra un `fetch` simulado** (script desechable, fuera del repo, con credenciales
inventadas):

| Prueba | Resultado |
|---|---|
| `payment/create`: POST, `application/x-www-form-urlencoded`, a `sandbox.flow.cl/api` | OK |
| Parámetros: `amount`, `apiKey`, `commerceOrder`, `currency`, `email`, `s`, `subject`, `urlConfirmation`, `urlReturn`; **sin `paymentMethod`** | OK |
| `s` recalculada de forma independiente | Coincide |
| URL de pago | `url + "?token=" + token` |
| Total que no suma líneas + despacho | Se rechaza sin llamar a Flow |
| `getStatus`: GET con `apiKey`, `token`, `s` firmados | OK |
| Notificación con estado 2 | `pago`: pedido = `commerceOrder`, pago = `flowOrder`, monto, CLP → `pagado` |
| Flow responde 401 | Lanza (webhook 500), el mensaje no contiene el token |
| `getStatus` responde 405 a GET | Repite como POST, firmado, y sigue con POST |
| Estados 1/2/3/4/otro | pendiente / pagado / rechazado / cancelado / otro |
| `FLOW_ENTORNO=prod` | "FLOW_ENTORNO debe ser \"sandbox\" o \"produccion\"" |

### Pendiente: probar contra el sandbox real de Flow

Basado en la lista de `docs/15-flow.md`. Requiere `./scripts/configurar-flow.sh` con
`FLOW_ENTORNO=sandbox` y la página publicada en una URL a la que Flow pueda llegar
(`NEXT_PUBLIC_SITE_URL`; `localhost` no le sirve a Flow para notificar).

1. **La firma contra Flow de verdad.** El test confirma el algoritmo documentado. Falta que
   `payment/create` responda 200. Un 401 en todas las llamadas es la firma.
2. **Método real de `payment/getStatus`.** Se usa GET. Si en el log aparece
   `[flow] payment/getStatus no acepta GET: se usa POST`, es POST: anotarlo en docs/15 y
   dejarlo fijo en `flow.ts`.
3. **Método y parámetros reales de `urlReturn`.** Ver en el log de Vercel si `/pago/retorno/flow`
   llega por GET o POST y si el token viene en el cuerpo o en la URL. Las dos formas funcionan;
   anotar cuál es en docs/15.
4. **`commerceOrder` repetido.** En nuestro flujo no pasa (cada intento es un pedido nuevo), pero
   conviene saber qué responde Flow. Se puede probar con una llamada firmada a mano con un
   `commerceOrder` ya usado.
5. **Notificación repetida.** Pagar un pedido y reenviar la notificación (o esperar el reintento
   de Flow): el stock debe descontarse una sola vez y la segunda respuesta debe ser
   `ya_procesado`.
6. **Pago rechazado.** Con un medio de prueba que rechace: el pedido debe quedar `rechazado`,
   sin tocar el stock, y la persona debe llegar a `/pago/error`.
7. **Además, de este lado:**
   - Pago aprobado de punta a punta: `/pago/exito` muestra "Tu pedido está confirmado",
     llegan los dos correos y el stock baja según la receta.
   - Que la notificación llegue antes que el comprador no cambia nada: `/pago/exito` muestra
     pagado igual.
   - Qué medios muestra Flow sin `paymentMethod` (deberían ser todos los de la cuenta).
   - Que `amount` vuelva en `getStatus` como número entero en CLP (el webhook lo compara con
     el total del pedido; si no calza, queda en `revisar`).
   - Con la CSP en modo bloqueante: ir a Flow y volver sin avisos en la consola.

## Revisión de seguridad de la integración de Flow — 22 de diciembre de 2026

Revisión de lectura, sin ejecutar nada contra Flow. Hecha por Claude
(supervisión), no por quien escribió el código.

### Lo que se verificó y está correcto

**Un token falso no puede producir un pago.** `pagoDelToken()` nunca lee el
estado de la petición entrante: siempre consulta `payment/getStatus` con
nuestra `apiKey` y nuestra firma. Un token de otro comercio, o inventado, no
existe bajo nuestra cuenta y la llamada falla. Es la propiedad que reemplaza a
la firma entrante que sí tiene Mercado Pago.

**El monto se compara y falla cerrado.** `confirmar_pago` (migración 007,
paso 4) compara `p_monto` con `pedidos.total`. Si no calza, el pedido pasa a
`revisar`, **no se descuenta stock** y queda anotado en `notas_internas`. Si
Flow no informara monto, llega `0`, que tampoco calza: el camino inseguro no
existe.

**La ruta de retorno no toca el pedido.** Solo consulta y redirige con 303.
Quien confirma sigue siendo el webhook.

**No hay redirección abierta.** `irA()` construye el destino sobre `SITIO_URL`,
nunca sobre la cabecera `Host`, y el `pedidoId` se valida contra una expresión
regular de UUID antes de ir al query string. No se puede inyectar un destino
ni un valor arbitrario.

**La ruta de retorno tiene límite por IP** (30/min). Importa porque cada
visita gatilla una llamada saliente a Flow: sin el límite sería un
amplificador.

**El token no se filtra.** `llamar()` recibe la lista de secretos a ocultar y
los reemplaza por `[oculto]` antes de registrar el detalle de un error de Flow.

**No se distingue un token válido de uno inválido desde fuera.** Un token
inventado hace fallar la consulta y manda a `pendiente`, igual que una caída
de Flow. No hay oráculo.

**La idempotencia cruzada está cubierta.** El índice único es
`(pasarela, pago_id)`: que el `flowOrder` de Flow coincida numéricamente con
un `payment id` de Mercado Pago no provoca colisión.

### Observaciones menores (no son defectos)

1. **`metodoGetStatus` es una variable de módulo mutable.** Si Flow resulta no
   aceptar GET, cada instancia serverless aprende a usar POST por su cuenta y
   lo olvida al reciclarse: una llamada extra por arranque en frío. Si la
   prueba de sandbox confirma que es POST, conviene fijarlo en el código y
   anotarlo en `docs/15-flow.md` en vez de dejarlo al descubrimiento.

2. **Un `commerceOrder` malformado haría fallar el cast a uuid en Postgres**,
   devolviendo 500 y dejando a Flow reintentando. No puede ocurrir —el
   `commerceOrder` lo ponemos nosotros— pero si alguna vez se acepta un pago
   creado fuera de este flujo, hay que validar el formato antes de la consulta.

### Lo que esta revisión NO cubre

Que Flow acepte nuestra firma y nuestros cobros. Eso solo se prueba contra el
sandbox con credenciales reales, y está pendiente.
