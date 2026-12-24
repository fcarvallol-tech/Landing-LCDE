# DECISIONES.md

Decisiones que tomé por mi cuenta al construir la landing, con el motivo.
Ninguna contradice `docs/`; donde hubo ambigüedad, elegí la opción razonable y la anoté acá.

## Stack y versiones

- **Next.js 16 con Tailwind CSS v4** — son las versiones vigentes hoy. Tailwind v4 ya no usa
  `tailwind.config.js`: los tokens de marca van en `@theme` dentro de `src/app/globals.css`.
  Los valores de color son exactamente los de `docs/03-marca-y-estilo.md`; solo cambió dónde
  viven.
- **`src/proxy.ts` en vez de `src/middleware.ts`** — Next.js 16 renombró la convención y avisa
  que `middleware` está obsoleto. Hace exactamente lo mismo.
- **Sin SDK de Mercado Pago** — se habla con la API REST directamente. Son dos llamadas
  (crear preferencia y consultar un pago) y así hay una dependencia menos que auditar, como
  pide `docs/06-seguridad.md §9`.
- **Sin librería de estado ni de animación** — el carrito es un Context de React y las
  animaciones son CSS + IntersectionObserver, como pide `docs/05-arquitectura.md`.

## Precios y catálogo

- **El catálogo del código manda sobre el de la base de datos.** `src/lib/catalogo.ts` es la
  fuente de verdad de los precios; la tabla `productos` de Supabase existe sobre todo para el
  **stock**, que Felipe edita desde el panel. Motivo: un precio en la base es un precio que se
  puede cambiar por accidente desde un panel, y `docs/02-catalogo.md` pide explícitamente que
  el catálogo viva en un solo archivo server-side.
- **El despacho viaja a Mercado Pago como un ítem más**, no como `shipments.cost`. Así la
  persona ve el desglose completo en la pantalla de pago y el total que cobra Mercado Pago
  calza exactamente con el total guardado en el pedido, que es lo que después se compara.

## Base de datos

- **Toda la lógica delicada vive en una función de Postgres** (`confirmar_pago`), no en Node.
  Idempotencia, comparación de montos y descuento de stock ocurren dentro de una sola
  transacción. Es la única forma de garantizar que dos compras simultáneas no vendan la misma
  última unidad.
- **Se agregó el estado `revisar`**, además de los que lista `docs/05-arquitectura.md`. Lo pide
  indirectamente `docs/06-seguridad.md §2`: si el monto pagado no coincide con el del pedido,
  el pedido no se marca como pagado, queda en `revisar` y se le avisa a Felipe.
- **El seed no pisa el stock.** Se puede volver a correr `003_seed.sql` cuantas veces se
  quiera: actualiza nombres y precios, pero nunca el stock que Felipe ya ajustó.

## Seguridad

- **Rate limiting en memoria, no Upstash.** `docs/06-seguridad.md §5` lo permite explícitamente
  para este volumen. Su límite honesto está anotado en `src/lib/limite.ts`: en Vercel cada
  instancia tiene su propio contador. Si algún día hace falta exactitud, se cambia por Redis
  sin tocar a quien lo llama.
- **La IP se lee de `x-vercel-forwarded-for` antes que de `x-forwarded-for`**, porque la
  primera la escribe la plataforma y el cliente no la puede falsificar.
- **CSP arranca en `Report-Only`**, como pide `docs/06-seguridad.md §6`. Se cambia a bloqueante
  con la variable `CSP_MODO=bloqueante`, sin tocar código. El paso a paso está en
  `PUESTA-EN-MARCHA.md`.
- **La contraseña del panel se compara por hash SHA-256 con `timingSafeEqual`**, no en texto
  plano. Comparar los hashes evita que la duración de la comparación filtre siquiera el largo
  de la contraseña real.
- **El honeypot se llama "No completes este campo"** y no "Segundo apellido". Un campo con
  nombre de dato real corre el riesgo de que lo rellene el autocompletado del navegador y deje
  fuera a una persona de verdad.
- **CSRF con doble red**: token de doble envío por sesión *más* verificación de
  `Origin`/`Sec-Fetch-Site`.
- **El CSV escapa las celdas que empiezan con `=`, `+`, `-` o `@`**, para que un nombre
  malicioso no se convierta en una fórmula al abrir el archivo en Excel.

## Diseño

- ~~Las secciones siguen exactamente el orden de `docs/07 §C`: beneficios antes que packs.~~
  Reemplazada en el rediseño: ver abajo.
- **El titular es "Ajedrez… una herramienta para la vida"**, elegido de la
  lista autorizada de `docs/07 §D`. No inventé uno nuevo.
- **Cada pack tiene su pieza de ajedrez**: peón para el Esencial, alfil para el Portátil, caballo
  para el Desafío, rey para el Completo. Los distingue de un vistazo, de menos a más
  contenido, y sirve como ilustración mientras no haya fotos.
- **Las fotos se detectan en el build**, no en cada visita. `scripts/escanear-fotos.mjs` corre
  antes de `next build` y genera `src/lib/fotos-generadas.ts`. Motivo: leer el disco en cada
  render no es fiable en Vercel. Consecuencia práctica para Felipe: subir una foto y hacer push
  la publica sola, que es exactamente lo que pide `docs/08-entrega.md §7`.
- **La landing se revalida cada 60 segundos.** Un cambio de stock desde el panel se ve en la
  página pública dentro del minuto, sin volver a publicar.

## Contenido

- **Los cinco bloques de beneficios y las FAQ están copiados literalmente** de
  `docs/07-copy-y-contenido.md`, con su fuente. No hay ni una cifra que no venga de ahí.
- **Los textos legales están redactados de verdad**, cubriendo la Ley 19.496 y el derecho a
  retracto de 10 días, y ambos terminan con el aviso visible de que los revise un abogado.
- **La fecha de "última actualización" de los legales es la de hoy** (29 de agosto de 2026).
  Hay que cambiarla cuando el abogado los revise.

## Lo que quedó fuera a propósito

- **No hay CAPTCHA.** `docs/06-seguridad.md §5` lo descarta explícitamente.
- **No hay modo oscuro.** `docs/03-marca-y-estilo.md` lo descarta explícitamente.
- ~~`apple-touch-icon.png` no existe todavía.~~ Resuelto en el rediseño: ver abajo.

## Rediseño (octubre de 2026, `docs/12-rediseno.md`)

### Estructura

- **Los packs van inmediatamente después del hero**, antes que los beneficios. Es la única
  forma de pasar la prueba de `docs/12 §3` (que las tarjetas asomen en la primera pantalla).
  El resto de las secciones mantiene el orden de `docs/07 §C`.
- **La franja de cobertura con las 9 comunas pasó del hero a justo debajo de las tarjetas.**
  `docs/04` la pedía "cerca del hero", pero dentro de un hero bajo empujaba los productos fuera
  de la pantalla. La barra de anuncio dice "Santiago oriente" desde la primera línea, y las 9
  comunas siguen en la franja, en Cobertura, en la FAQ y en el pie.
- **La barra de anuncio no es sticky.** `docs/10` dice "el encabezado es sticky; nada más es
  sticky en desktop". "Fija" en `docs/12` se leyó como mensaje fijo (sin rotar), no como posición.
- **En celulares angostos la barra de anuncio ocupa dos líneas**, partida justo en el "·" (que
  se esconde). La frase completa no cabe en 390 px a un tamaño legible, y achicarla hasta que
  quepa la volvía ilegible.
- **El logo oscuro no va dentro de la barra de anuncio**, aunque `docs/12 §2` la nombre como
  fondo oscuro: el logo claro está justo debajo, al centro, y repetirlo a 16 px no suma. Sí
  está en la sección de beneficios y en el pie, que ahora es oscuro.
- **Los enlaces del encabezado son "Los packs" y "Por qué ajedrez"** (`docs/12`), no "Para
  regalo" (`docs/10`): manda `docs/12`. En `/jugadores` son "Las medidas" y "Los packs", para no
  mandar a ese público a la sección de beneficios cognitivos.
- **En el celular, la franja de la foto del hero depende de la altura de la pantalla, no del
  ancho** (pedido de Felipe). Se muestra solo con `min-height: 830px`, calibrado midiendo
  (`docs/09`), y tiene un alto tope para que el cálculo valga en cualquier ancho. Cuando no se
  muestra, el `<picture>` entrega un pixel vacío para no gastar datos en una foto invisible.
  Lo mismo si el navegador pide ahorrar datos (`prefers-reduced-data`). El número vive en dos
  lugares (CSS y `ALTO_MINIMO_FRANJA` en `Hero.tsx`), porque una media query no puede leer una
  variable; los dos están comentados apuntando al otro.
- **En el celular, sin foto, el hero no muestra ilustración.** La ilustración del tablero
  empujaba los productos fuera de la pantalla, y las tarjetas que vienen justo debajo ya traen
  la suya. Con `hero.jpg`, la foto aparece como una franja baja arriba del titular.

### Tarjetas y compra directa

- **La compra directa es una página (`/comprar/[slug]`), no un panel encima de la portada.** Así
  el botón "atrás" del celular funciona como la gente espera, y el formulario se ve sin scroll
  en desktop. Se pre-genera en el build y se revalida cada 60 s, igual que la portada.
- **La compra directa no toca el carrito.** Lo que se elige ahí no se mezcla con lo que la
  persona haya ido juntando, ni lo borra al pagar.
- **El upsell sigue una regla única** (`src/lib/sugerencia.ts`): si a la compra le falta un
  reloj, se sugiere el reloj; si ya trae uno (Pack Desafío, Pack Completo o el reloj suelto), se sugiere el
  Pack Esencial. Sugerir un segundo reloj a quien compra el Pack Desafío no tiene sentido.
- **El umbral de despacho gratis bajó de $40.000 a $39.990** (pedido de Felipe), para que el
  Pack Desafío califique solo y no reciba un upsell por diez pesos de diferencia. Los textos de la
  página salen de `ENVIO_GRATIS_DESDE` (`src/lib/logistica.ts`) salvo la FAQ y la descripción
  para buscadores, que se actualizaron a mano.
- **Sin selector de cantidad en la compra directa.** Casi nadie compra dos de lo mismo; quien
  quiera, usa el carrito, que sí lo tiene.
- **El carrito sigue accesible desde cada tarjeta** con un enlace discreto bajo el botón ("o
  agrégalo al carrito"), además del ícono del encabezado.
- **Una sola etiqueta por tarjeta**, en este orden de prioridad: Agotado → Últimas N unidades
  → Más elegido. Se quitó "Tope de gama" del Pack Completo (`docs/12 §5` solo nombra las otras dos);
  el Completo conserva su borde dorado.
- **"Despacho gratis incluido" va junto al precio, no en la fila de etiquetas de arriba.** Se
  calcula con `calcularEnvio()` (la misma función con que cobra el servidor), así que sigue
  sola a `ENVIO_GRATIS_DESDE`: hoy la llevan el Pack Desafío y el Pack Completo. Es un dato del precio, no
  urgencia ni marketing, por eso va con contorno verde y no relleno, y no entra en la regla de
  "una sola etiqueta". Arriba, junto a "Últimas N unidades", se partía en dos líneas en las
  cards angostas y descuadraba los nombres; al lado del precio, en dos líneas cortas, cabe
  incluso en tablet, y la fila del precio tiene el mismo alto en todas las cards para que los
  botones queden alineados. En un producto agotado no se muestra.
- **La edad recomendada va en la misma línea de "qué trae"** ("Tablero y piezas · desde 5
  años"), porque `docs/01` pide mostrarla y `docs/12` no deja espacio para otra línea. En
  `/jugadores` no se muestra.
- **Se quitó el rótulo "Foto real muy pronto"** de las ilustraciones: hacía ver la página a
  medio terminar, y `docs/12` pide que se vea bien hoy.
- **El formulario valida al salir de cada campo** (`docs/10`), pero no marca un campo vacío
  solo porque la persona pasó por él con el tabulador: eso se revisa al enviar.

### Campañas (`?c=`)

- **Las variantes de titular se sirven reescribiendo la URL en el proxy** (`/?c=juntos` →
  `/campana/juntos`), no leyendo `searchParams` en la página. Leer `searchParams` volvía la
  portada dinámica (una consulta a Supabase por visita, sin CDN); así sigue estática, y el
  titular correcto viene en el HTML, sin parpadeo. Las rutas `/campana/*` no se indexan y su
  canónica es `/`.
- **La campaña se recuerda en `sessionStorage`** durante la visita, para que llegue al pedido
  aunque la persona navegue a `/jugadores` o a `/comprar` (donde el `?c=` ya no está). Si llega
  con otro `?c=` válido, gana el último.
- **Sin `?c=` no se guarda nada** (la columna queda `null`), aunque el titular sea el de
  `pantalla`. Así se distingue tráfico de anuncios de tráfico orgánico. Tampoco se asume
  `practico` por entrar a `/jugadores`: se guarda solo si el link lo dice.
- **El servidor acepta solo los cuatro valores conocidos** (Zod, y un `check` en la base).
  Cualquier otro valor hace fallar la petición, igual que cualquier campo desconocido.
- **Si falta la migración 004, el checkout reintenta sin la columna `campana`** y deja un aviso
  en el log. Perder el dato de la campaña es aceptable; perder una venta porque alguien olvidó
  correr un SQL, no.

### `/jugadores`

- **Titular: "Medidas de verdad. Caben en una mochila."** — la idea que pide `docs/12 §7`.
- **Las medidas son exactamente las de `docs/12 §7`.** La frase que las enmarca dice que son
  "el tamaño con que se juega en serio", sin mencionar torneos ni FIDE.
- **El Pack Desafío lleva la etiqueta "El que más llevan los jugadores"** y va primero, seguido del
  reloj; el Pack Portátil pierde "Más elegido" en esta página (ese dato es del público de regalo).
  Los otros tres packs se muestran igual, más abajo, para que nadie tenga que volver a la
  portada a buscarlos.
- **Sin las fotos de prueba, la sección de medidas muestra un plano acotado** dibujado en
  CSS, con el rey a escala real respecto del tablero (9,6 / 50).
- **La FAQ de `/jugadores` es un subconjunto de la de `docs/07 §E`** (sin las preguntas sobre
  niños o sobre aprender) más una sobre las medidas, con los números de `docs/12`.

### Logo, íconos y estilos

- **El favicon, el apple-touch-icon y la imagen OG se generan en el build desde
  `public/logo.png`** (convención `icon.tsx` / `apple-icon.tsx` de Next 16). Si se cambia el
  logo, se actualizan solos. Si el archivo faltara, caen al escudo de `public/icono.svg`. El
  apple-touch-icon va sobre fondo crema porque iOS pinta de negro lo transparente.
- **La imagen OG pasó de runtime edge a Node**, porque tiene que leer el logo desde el disco.
- **Se corrigió un error que ya existía:** la regla base de `h1`–`h4` estaba fuera de una capa
  de CSS y le ganaba a las clases de Tailwind v4, así que los títulos de las secciones oscuras
  (beneficios) se pintaban carbón sobre carbón: eran invisibles. Ahora está en `@layer base`.
- **`priority` de `next/image` está obsoleto en Next 16**; las imágenes del hero usan
  `loading="eager"` y `fetchPriority="high"`. Hay una sola imagen de hero para móvil y desktop,
  para que no se descargue dos veces.
- **Los íconos de carrito y WhatsApp están dibujados a mano** con el trazo de las piezas
  (`docs/03`: nada de sets de íconos). El de WhatsApp es un globo con auricular, no el logo
  oficial.
- **`public/Logo_opcion_1.PNG` y `Logo_opcion_2.PNG` no se versionaron.** Son copias idénticas
  de `logo.png` y `logo-oscuro.png`, y todo lo que está en `public/` se publica.

## Menos texto, más producto (diciembre de 2026, `docs/13-menos-texto-mas-producto.md`)

### Recorte de la landing

- **De 1.145 a ~555 palabras visibles** (520 dentro del contenido; el resto son la barra de anuncio, el encabezado y el pie) (medido con el texto que de verdad se ve en pantalla,
  sin contar el panel del carrito cerrado ni la segunda copia de la marquesina). El objetivo de
  `docs/13` era ~500; lo que queda por sobre eso son las cinco tarjetas de producto (~110
  palabras: nombre, qué trae, edad, precio, botones) y el plazo de despacho, que se dejó con la
  redacción literal de `docs/04`. Recortar más ahí costaba información, no relleno.
- **FAQ de 11 a 6.** `docs/13` lista siete que se quedan; para llegar a seis se fue también
  "¿Puedo comprar el reloj por separado?": el reloj ya está a la vista como tarjeta, con su
  precio. La lista completa de `docs/07 §E` sigue en `contenido.ts` (`/jugadores` toma de
  ahí sus preguntas prácticas, sin cambios). El JSON-LD de FAQ usa las mismas 6 que se ven.
- **Beneficios: titular corto + una línea**, y el párrafo y la fuente detrás de "Ver el estudio"
  (`<details>` nativo). Las líneas cortas no agregan nada que no diga el párrafo de `docs/07`:
  "Efectos pequeños pero reales", "Asociado a menor riesgo de demencia", "Un estudio piloto,
  pequeño y exploratorio", "Jugar entrena justo esa capacidad", "Un indicio, no una prueba".
  Se quitó el párrafo de introducción; el cierre honesto queda siempre visible.
- **Despacho y cobertura: dos lugares.** La barra de anuncio y la sección de cobertura. Se
  eliminaron la franja bajo los packs, el precio en la franja de confianza, las cuatro preguntas
  del FAQ, la frase "Los entregamos personalmente…" del hero y **también la lista de comunas del
  pie de página**, que era un sexto lugar que `docs/13` no contaba.
- **Franja de confianza sin despacho:** entrega en persona, Mercado Pago, WhatsApp y boleta por
  correo (dato de la FAQ de `docs/07`).
- **El cierre perdió su fila de contactos** (Instagram, correo, WhatsApp): están en el pie,
  justo debajo, y el Instagram además en la nota del dueño. Se mantiene el botón de WhatsApp.
- **`DatosCuriosos.tsx` y `DATOS_CURIOSOS` se borraron.** El texto sigue en `docs/07 §B`.

### Nota del dueño (en vez de testimonios)

- **No hay sección de testimonios, ni citas de ejemplo, ni nombres inventados.** En su lugar,
  dos líneas en primera persona firmadas "Felipe, La Casa del Estratega": que él arma cada pack
  y que la entrega la hace él, en persona (ambas cosas las afirma `docs/13 §4`), con un
  "escríbeme" que abre WhatsApp. Debajo, un botón al Instagram real con el handle visible.
- **Va con el logo, no con una foto de Felipe**: no hay foto suya en el repositorio y no se
  inventa una. Si la manda, va en `NotaDelDueno.tsx`.

### Dirección visual y movimiento

- **Ritmo de fondos:** hero (carbón) → packs (crema) → confianza (beige) → nota (crema) →
  beneficios (carbón) → no necesitas saber (beige) → cómo funciona (carbón) → marquesina
  (terracota) → cobertura (crema) → preguntas (beige) → cierre y pie (carbón).
- **La marquesina es terracota, no carbón:** va justo después de "Cómo funciona", que es
  oscuro, y dos bandas carbón seguidas se fundían en una sola.
- **Hero oscuro:** en el computador `hero.jpg` es el fondo de toda la sección (el producto
  queda a la derecha y ocupa ~52% del ancho; el texto a la izquierda sobre el carbón liso de la
  foto). Alto: `clamp(26rem, 36vw, 40rem)` o lo que pida el texto. El destacado del titular
  pasa de terracota a dorado (terracota sobre carbón no llega a buen contraste) y el botón
  principal usa la variante clara `btn-sobre-oscuro`, la misma del cierre.
- **En el celular la franja mantiene exactamente su alto calibrado** y solo cambia el encuadre:
  la foto se agranda hasta que el producto llena el alto y queda centrado. Los dos números
  (`198%` y `72%`) dependen de dónde está el producto en `hero.jpg` y están comentados en
  `Hero.tsx`. Si la foto nueva (piezas paradas, `docs/13 §7`) tiene otro encuadre, hay que
  revisarlos.
- **Entre 1024 y 1279px el titular del hero baja a 2,625rem.** Con la foto de fondo, la
  columna de texto es angosta y el titular se partía en cinco líneas: en 1024×768 las tarjetas
  asomaban solo 11px. Ahora asoman 143px.
- **Entrada del hero en CSS puro** (`@keyframes`): la foto sube 20px en 600ms y el texto la
  sigue 120ms después. No depende de que cargue JavaScript.
- **Marquesina:** 45 segundos por vuelta, se pausa con el mouse, quieta con movimiento reducido.
  Es `aria-hidden`: la lista accesible es la de las comunas fijas, justo debajo.

### Grilla de productos

- **Celular (bajo 640px): fila deslizable** con scroll-snap nativo, tarjeta = ancho de pantalla
  − 52px, así la siguiente asoma 20px. Sin flechas, sin puntos, sin avance automático.
- **Tablet: grilla de dos columnas, como antes.** `docs/13` habla de celular y computador; en
  tablet caben dos tarjetas cómodas y la fila deslizable escondía productos sin necesidad.
- **Computador: tres columnas entre 1024 y 1279px, cinco en una fila desde 1280px.** "Las cinco
  visibles a la vez" se cumple literal en pantallas anchas. En la fila de cinco la etiqueta
  "Despacho gratis incluido" no cabe junto al precio y baja debajo de él.
- **Escalonado de 120ms solo desde 640px.** En el celular las tarjetas fuera de la fila no
  "entran" en pantalla hasta deslizarlas y habrían quedado invisibles.
- **Se corrigió un error que ya existía:** `RevelarAlEntrar` vive en el layout y corría una sola
  vez. Al volver de `/comprar` a la portada con un `<Link>`, las secciones nuevas quedaban sin
  observar y por lo tanto invisibles. Ahora se vuelve a correr en cada cambio de ruta.

### Ficha de producto (`/comprar/[slug]`)

- **Orden:** galería → etiqueta, nombre, precio → resumen → qué trae (lista) → edad → medidas →
  "¿Es para regalo?" → botón "Continuar con la compra" (baja al pedido) → tu pedido, barra de
  despacho gratis y "súmale el reloj" → formulario. El formulario ya no queda a la vista sin
  scroll como pedía `docs/12 §4`: `docs/13 §2` manda y pone la ficha antes.
- **Galería:** con 0 fotos, la ilustración; con 1, solo la foto (sin controles); con varias,
  fila con scroll-snap, contador "2 / 3" siempre visible, puntos en el celular y miniaturas
  desde 640px. **Sin flechas**: los puntos y las miniaturas ya llevan a cualquier foto de un
  toque, y así nunca hay una flecha muerta en la primera o la última.
- **Las medidas no se muestran en la ficha del reloj solo:** son las del tablero y las piezas.
  El componente es el mismo del hero de `/jugadores` (`FichaMedidas.tsx`).
- **El Completo muestra la etiqueta "El regalo grande"** en la ficha (en la tarjeta solo tiene
  el borde dorado). Antes decía "El más completo"; con el nombre nuevo se repetía.
- **Regalo:** el bloque vive en la ficha y le pasa el estado al formulario por una prop nueva
  (`regalo`). Lo que viaja al servidor es idéntico (`esRegalo`, `mensajeRegalo`, máx. 200
  caracteres, el mismo límite de `validacion.ts`). En el carrito el formulario sigue mostrando
  su propia casilla. En la ficha, el ejemplo del mensaje es un texto neutro, sin nombre propio.
- **Metadatos propios por pack:** `<title>` "Pack Portátil · $29.990",
  descripción con qué trae, precio, resumen, entrega y despacho, canonical, y una imagen para
  compartir por pack generada en el build (`/og/[id]`: la foto del pack sobre carbón con el
  brillo terracota, nombre y precio del catálogo).
- **Las fichas ahora se indexan** (antes `noindex` y bloqueadas en `robots.txt`): pasan a ser la
  página de cada pack y el destino de los anuncios. Están en el sitemap.
- **Las fotos en ángulo para la ficha (`docs/13 §7`) todavía no existen.** Cuando Felipe deje
  `cm-2.png`, `cm-3.png`, etc., la galería las toma solas; el orden lo da el número. Para que la
  foto en ángulo vaya primero, hay que nombrarla `cm.png` y pasar la cenital a `cm-2.png` — pero
  ojo, la tarjeta de la grilla usa siempre la primera, y la grilla debe seguir cenital.
  **Pendiente de decidir con Felipe** cuando existan esas fotos (se puede separar con un nombre
  tipo `cm-angulo.png` sin tocar la grilla).

### `public/hero.jpg` y `public/og.jpg`

- Llegaron modificados al repositorio antes de esta ronda (son la foto oscura de `docs/13 §7`)
  y se versionaron junto con estos cambios.

## Hero a sangre (diciembre de 2026, `docs/13 §8`)

- **Solo la portada.** `/comprar/[slug]` y `/jugadores` mantienen el encabezado crema: no tienen
  un hero oscuro debajo. Es una prop (`sobreOscuro`) del mismo `Encabezado`.
- **Encabezado sticky con margen inferior negativo, no `position: absolute`.** Con absolute no
  habría podido quedarse pegado arriba al hacer scroll; así flota sobre el hero al cargar y
  sigue siendo el único elemento sticky (`docs/10`).
- **El estado sólido es carbón (95%, con desenfoque), no crema.** `docs/13 §8.5` dice "carbón,
  con algo de desenfoque" y también "vuelve a ser el encabezado de hoy". Se tomó lo primero:
  cambiar a crema obligaría a cambiar también el logo y los colores a mitad de la transición.
  El encabezado sigue siendo funcionalmente el de hoy: fijo arriba, sólido y legible sobre
  cualquier sección.
- **La barra de anuncio lleva la misma textura de grano que el hero** para que no se lea un
  cambio de tono en el empalme. El degradado de 160 px parte en el carbón exacto de la barra.
- **En el celular la foto llena ~91% de la franja calibrada (antes 100%)** y su borde inferior
  se funde con el carbón (máscara del 85% al 100%): ya no hay caja que la contenga y un corte
  recto se veía como costura. Los números del encuadre (1,8 y 72%) quedaron en `globals.css`,
  junto a la franja, en vez de en `Hero.tsx`.
- **El hero no se estiró.** En el computador la sección creció 64 px, que es exactamente el
  encabezado que ahora tiene encima; las tarjetas quedaron 1 px más arriba que antes.

## Inventario por componentes (diciembre de 2026, `docs/14`)

- **La migración quedó en `supabase/migrations/006_inventario_componentes.sql`**, junto a las
  otras cinco (el pedido decía `migrations/`, pero esa carpeta no existe).
- **`confirmar_pago` se reescribe en el 006.** El doc no lo pedía explícito, pero la versión de
  002 llama a `descontar_stock`, que el 006 borra. La nueva es idéntica salvo el paso 5, que
  ahora es `perform descontar_pedido(...)`, y que la nota interna de `pagado_sin_stock` dice
  qué componente faltó ("juego: necesita 2, hay 1").
- **`descontar_pedido` también falla si el pedido no tiene líneas o si un producto no tiene
  receta** (`sin_items`, `sin_receta`). Mismo código de error que `sin_stock`, así que el
  webhook lo deja en `pagado_sin_stock` y le avisa a Felipe, en vez de descontar nada.
- **`v_disponibilidad` es `security_invoker` y sin `select` para `anon`/`authenticated`.** Una
  vista normal de Postgres corre con los permisos de su dueño y se salta el RLS de las tablas:
  con los privilegios por defecto de Supabase, cualquiera con la clave anónima la habría
  podido leer por la API. Comprobado en `docs/09`.
- **001, 003 y 005 se tocaron lo mínimo para poder volver a correrlos después del 006**: el
  comentario de `productos.stock` (001) y los permisos de `descontar_stock` (005) van dentro de
  un `if exists`, y el seed (003) ya no inserta `stock`. Sin esto, pegar
  `migraciones-completas.sql` de nuevo fallaba en el 001. En una base vacía el resultado es
  el mismo de antes.
- **`migraciones-completas.sql` se regeneró** con 005 y 006 (antes llegaba hasta el 004).
  `verificacion.sql` ahora muestra componentes, disponibilidad por producto y si la vista es
  `security_invoker`.
- **El checkout valida `totales.lineas`, no el cuerpo crudo**: son exactamente las líneas que
  se guardan en `pedido_items` y que va a descontar el webhook.
- **La regla vive en `src/lib/inventario.ts`, sin acceso a datos**, para que el checkout y la
  vista previa del panel usen la misma cuenta. Las recetas siguen viviendo solo en la base.
- **El mensaje del 409 habla de piezas**: "No nos alcanza el stock para tu carrito: lleva 2
  juegos de ajedrez y nos queda 1." Antes decía "se nos acabó mientras comprabas", que no es
  cierto en el caso Portátil + Desafío: el stock no cambió, simplemente no alcanzaba.
- **El carrito del navegador no suma por componente.** Sigue topando cada producto con su
  propia disponibilidad, como antes (el pedido decía que los badges no cambian). Con 1 juego se
  pueden poner un Portátil y un Desafío en el carrito; el servidor lo rechaza al pagar con el mensaje de
  arriba. Es raro (solo pasa con ≤ 1–2 juegos) y no cobra nada. Si molesta, se puede bajar la
  receta al cliente.
- **`activo` sigue siendo por producto.** Un producto desactivado no se vende aunque tenga
  piezas; el panel lo muestra como "Desactivado" en la tabla.
- **Panel:** un campo y un botón "Guardar" por pieza, igual que antes era por producto. La
  tabla de solo lectura muestra "Lleva", "Disponibles" (de la vista) y "En la página"
  (Agotado / Últimas N / A la venta). Mientras Felipe escribe y antes de guardar, la tabla
  muestra "10 → 2" con la cuenta hecha en el navegador.
- **Bolso:** "Bolso profesional" del Completo pasa a "Bolso para transportarlo", igual que el Portátil, en
  el catálogo, la ficha, el alt de la foto y los docs (`02`, `11`, `public/productos/README.md`).
- **El stock por producto que había en producción no se migra a componentes.** No hay forma
  correcta de deducir piezas desde packs; el 006 carga los números provisorios del doc
  (20/10/12) y Felipe los corrige en el panel.

## Botón de pago y pasarela detrás de una interfaz (diciembre de 2026)

### Botón

- **"Pagar con tarjeta"**, y debajo, en el texto chico gris que ya existía: "Procesado por
  Mercado Pago" + "Nunca vemos ni guardamos los datos de tu tarjeta." Se reemplazó la línea
  "El pago ocurre en el entorno seguro de Mercado Pago": decía lo mismo que la nueva con más
  palabras. Sin cambios de diseño: mismas clases y mismo lugar.
- El nombre de la pasarela sale de `src/lib/pagos/pasarela.ts`, así que al cambiar de pasarela
  el texto cambia solo. El botón lo anuncia por `aria-describedby`.
- **No se tocaron** los otros textos que nombran a Mercado Pago (franja de confianza, "Cómo
  funciona", FAQ, descripción del sitio, términos y privacidad): no eran parte del pedido.
  Al cambiar de pasarela sí hay que cambiarlos (ver abajo).

### Pasarela de pago detrás de una interfaz

- **La interfaz** está en `src/lib/pagos/tipos.ts` (`ProveedorPago`): `crearCobro`,
  `verificarNotificacion` y `traducirEstado`. Nada más.
- **"Verificar" incluye consultar el pago a la API de la pasarela.** El estado nunca sale del
  cuerpo de la notificación (docs/06 §3), y cada pasarela autentica distinto: Mercado Pago
  firma la notificación; Flow no firma, manda un token que hay que consultar con la API
  firmada. Por eso la verificación devuelve el pago ya consultado (`pedidoId`, `pagoId`,
  estado crudo, monto, moneda) o `invalida` (→ 401) o `ignorar` (→ 200). Si la consulta falla,
  lanza y el webhook responde 500 para que la pasarela reintente.
- **`traducirEstado` devuelve uno de: pagado, pendiente, rechazado, cancelado, otro.** `otro`
  (devoluciones, contracargos) no cambia el pedido y queda en el log, igual que antes.
- **Fuera de la pasarela, sin cambios de comportamiento:** registro del pedido (`datos.ts`),
  idempotencia, control de monto, descuento atómico y `pagado_sin_stock` (`confirmar_pago` en
  Postgres), moneda CLP, correos y rate limiting (`/api/webhooks/[pasarela]/route.ts`).
- **Las URLs las arma el checkout, no la pasarela**: retorno (`/pago/exito|pendiente|error`) y
  notificación (`/api/webhooks/<id>`). La pasarela no conoce las rutas del sitio.
- **El webhook es `/api/webhooks/[pasarela]`**: para Mercado Pago la URL sigue siendo
  exactamente `/api/webhooks/mercadopago`, así que no hay que tocar nada en su panel y las
  preferencias que ya estaban creadas siguen notificando bien. Una pasarela que no existe da
  404. Todas las registradas reciben notificaciones aunque no sean la activa, para que un
  cambio de pasarela no deje huérfanos los pagos en curso de la anterior.
- **Mercado Pago ahora comprueba que la preferencia sume exactamente el total del pedido**
  antes de crearla. Antes calzaba por construcción; ahora que el total viaja aparte, se
  verifica en vez de suponerlo.
- **Migración 007** (`supabase/migrations/007_pasarela_generica.sql`): `mp_payment_id` →
  `pago_id`, `mp_preference_id` → `cobro_id` (RENAME: los datos no se mueven) y columna
  nueva `pasarela`, que queda en `'mercadopago'` para todo pedido que ya tenía algo de MP.
  - La idempotencia pasa a ser por **(pasarela, pago_id)**: dos pasarelas pueden usar el mismo
    número de pago. Un `pago_id` sin pasarela lo rechaza un `check`.
  - `confirmar_pago` cambia de firma (recibe `p_pasarela`), así que la vieja se borra.
  - **Hay que correrla antes de publicar este código**: el código nuevo ya usa los nombres
    nuevos. Si se publica primero, el checkout falla al guardar el cobro (el pedido queda
    guardado y la persona ve el mensaje de escribir por WhatsApp) y el webhook falla con 500
    hasta que se corra (Mercado Pago reintenta, así que no se pierden pagos).
- **001, 002, 005 y 006 se tocaron para poder volver a correr la cadena completa después del
  007**: el índice y el comentario de `mp_payment_id` (001) quedan bajo un `if`, el comentario
  de `confirmar_pago` (002, 006) lleva la firma explícita (con dos versiones de la función,
  sin firma es ambiguo; lo pilló la prueba), los permisos del 005 se dan solo a las funciones
  que existen, y el 006 borra la `confirmar_pago` vieja si el 007 ya corrió.
- **`marcarEstado` ya no recibe un id de pago**: nadie se lo pasaba.
- `obtenerPedidoPorPaymentId` se eliminó: no se usaba en ninguna parte.

### Agregar Flow (lo que habría que escribir)

> **Hecho el 22 de diciembre de 2026.** Lo que se hizo, y en qué se apartó de esta lista, está
> en §"Flow como pasarela activa", más abajo.

1. **`src/lib/pagos/flow.ts`**, que exporta `flow: ProveedorPago`:
   - `crearCobro`: `POST /payment/create` con `commerceOrder = pedidoId`, `subject`,
     `amount = total`, `currency = 'CLP'`, `email`, `urlConfirmation = urls.notificacion` y
     `urlReturn`. Todos los parámetros van firmados con HMAC-SHA256 usando la secret key.
     Devuelve `{ cobroId: token, urlPago: url + '?token=' + token }`.
   - `verificarNotificacion`: Flow manda `token` por POST como formulario
     (`application/x-www-form-urlencoded`) y no firma la notificación. Leer el token del cuerpo;
     sin token → `invalida`. Consultar `GET /payment/getStatus` (firmado) → si Flow no lo
     conoce → `ignorar`; si no → `{ pedidoId: commerceOrder, pagoId: String(flowOrder),
     estadoPasarela: String(status), monto: amount, moneda: currency }`. La autenticidad la
     da que la consulta la firmamos nosotros con nuestra clave.
   - `traducirEstado`: `1` pendiente, `2` pagado, `3` rechazado, `4` cancelado, resto `otro`.
2. **`src/lib/pagos/pasarela.ts`**: sumar `flow: { nombre: 'Flow' }` a `PASARELAS` y, para
   cambiar de pasarela, poner `PASARELA_ACTIVA = 'flow'`.
3. **`src/lib/pagos/index.ts`**: una línea en el registro, `flow: flow`.
4. **`src/lib/env.ts`**: `FLOW_API_KEY`, `FLOW_SECRET_KEY` y la URL de la API (sandbox o
   producción). Hoy `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET` son obligatorias; al activar Flow
   pasan a opcionales (mientras queden pagos de MP en curso conviene dejarlas puestas).
5. **El retorno de Flow es un POST** a `urlReturn` con el token, no un GET con parámetros como
   el de MP. `/pago/exito` es una página: hay que darle a Flow una `urlReturn` que acepte POST
   (p. ej. un route handler `/pago/retorno` que redirija con 303 a `/pago/exito?pedido=…`),
   o pasarle una URL que ya lleve `?pedido=`. Es el único punto donde Flow no calza 1:1.
6. **Textos**: franja de confianza, "Cómo funciona", FAQ (`contenido.ts`), descripción del
   sitio (`sitio.ts`), términos y privacidad nombran a Mercado Pago. Los legales sobre todo:
   la política de privacidad debe nombrar al procesador real.
7. **CSP** (`src/proxy.ts`): tiene dominios de Mercado Pago en `connect-src`, `frame-src` y
   `form-action`. La redirección al pago es una navegación normal y no la cubre CSP, así que
   probablemente no haga falta sumar Flow; si se usa un widget o un iframe, sí.
8. **Nada en la base**: la 007 ya deja `pasarela`, `cobro_id` y `pago_id` genéricos.

## Nombres de los packs: nada de títulos FIDE

**Los packs ya no usan títulos de ajedrez** (Candidato a Maestro, Maestro Internacional, Gran
Maestro, ni sus siglas CM / IM / GM). Quien compra es un papá o una mamá buscando un regalo, no
un jugador: esos títulos no le dicen nada o, peor, le sugieren que el producto no es para su
hijo. **No volver a usarlos en ningún texto visible**, tampoco en anuncios ni en packs nuevos.

| id (interno) | Antes | Ahora | Ficha |
|---|---|---|---|
| `tradicional` | Pack Tradicional | **Pack Esencial** | `/comprar/pack-esencial` |
| `cm` | Pack CM · Candidato a Maestro | **Pack Portátil** | `/comprar/pack-portatil` |
| `im` | Pack IM · Maestro Internacional | **Pack Desafío** | `/comprar/pack-desafio` |
| `gm` | Pack GM · Gran Maestro | **Pack Completo** | `/comprar/pack-completo` |
| `reloj` | Reloj de ajedrez | Reloj de ajedrez | `/comprar/reloj-de-ajedrez` |

- **La regla para un pack nuevo:** el nombre dice qué permite hacer el pack, no el nivel de
  quien juega. Lo mismo para los textos: se le habla a quien regala, sin prometer beneficios.
- **Los ids siguen siendo `cm`, `im`, `gm`** en la base, las recetas, los pedidos y los nombres
  de las fotos. Son claves internas; cambiarlas no le aporta nada a quien compra. También son
  los ids que reciben el píxel de Meta y Google Analytics, así que las métricas no se cortan.
- **La URL usa un slug** que vive en `catalogo.ts`; todo enlace sale de `rutaProducto(id)`.
  `/comprar/<id>` redirige con **301** desde `next.config.ts` y conserva los parámetros
  (`?c=…`). Se usa `statusCode: 301` porque `permanent: true` en Next es 308.
- **El cambio en la base va en `003_seed.sql`**, no en una migración nueva: ya era un upsert que
  actualiza el nombre. En una base existente basta con volver a correrlo. Los pedidos ya hechos
  conservan el nombre con que se vendieron (`pedido_items.nombre` es una foto de ese momento).
- **La imagen para compartir sigue en `/og/<id>`**: nadie ve esa URL.
- **Este archivo y `docs/` se actualizaron a los nombres nuevos**, también en lo escrito antes
  del cambio. Esta tabla es el único lugar donde quedan los antiguos.
- **El subtítulo de la portada tampoco habla de nivel.** Decía "para empezar en serio", el último
  resto del encuadre competitivo: le sugería al comprador que esto es para jugadores de verdad.
  Ahora dice **"Packs de ajedrez para regalar y jugar en casa, desde $15.990."**: el qué y el
  dónde. Se mantuvo el precio de entrada al final, que ya estaba. Mismo texto en
  `docs/07-copy-y-contenido.md` (sección D), para que no vuelva el anterior.

## Flow como pasarela activa (22 de diciembre de 2026)

Se siguió la lista de §"Agregar Flow" con `docs/15-flow.md` como fuente: la API verificada contra
la documentación oficial, con lo no verificado marcado. Nada se tomó de memoria.

**Qué quedó**

- **`src/lib/pagos/flow.ts`** implementa `ProveedorPago`. La firma `s` vive aparte, en
  `flow-firma.ts`, sin dependencias del proyecto, para poder probarla con `node --test`:
  `npm test` corre `flow-firma.test.ts`, que parte por el ejemplo de la documentación
  (`amount5000apiKeyXXXX-XXXX-XXXXcurrencyCLP`). El orden es por código de carácter, no con
  `localeCompare`, para que no dependa del idioma del servidor.
- **`PASARELA_ACTIVA = 'flow'`.** Mercado Pago sigue en `PASARELAS` y en el registro: su
  webhook (`/api/webhooks/mercadopago`) confirma los pagos que tenga en curso. Los cobros
  nuevos son todos de Flow.
- **`payment/create`**: `commerceOrder` = id del pedido (UUID), `amount` = total del servidor,
  `currency` = CLP, `urlConfirmation` = `/api/webhooks/flow`, `urlReturn` = `/pago/retorno/flow`.
  **Sin `paymentMethod`**, para que Flow muestre todos los medios activos de la cuenta.
  La persona va a `url + "?token=" + token`.
  - El `subject` es solo ASCII (`Pedido 42 - La Casa del Estratega`): así la cadena firmada
    no depende de cómo se codifiquen tildes o rayas en el formulario.
  - Antes de llamar, se comprueba que las líneas más el despacho sumen el total, igual que con
    Mercado Pago.
  - **`commerceOrder` repetido no puede pasar en nuestro flujo**: cada intento de compra crea
    un pedido nuevo con id nuevo. Qué hace Flow si se repite igual queda en la lista de
    pruebas (docs/09).
- **La notificación** (`/api/webhooks/flow`, mismo route handler que Mercado Pago): Flow manda
  solo `token`, sin firma. La autenticidad es consultar `payment/getStatus` con nuestra firma.
  - Sin token → 401.
  - Si Flow responde error, si no contesta en 15 s, o si faltan las credenciales, se lanza: el
    webhook da 500 y Flow reintenta. **No se descarta nada en silencio**: un 401 de Flow casi
    siempre es nuestra firma, no un token falso, y tratarlo como "ignorar" perdería pagos.
  - El token no se escribe en ningún log; si Flow lo repite en un mensaje de error, se reemplaza
    por `[oculto]`.
  - `pagoId` = `flowOrder` (con la pasarela, la llave de idempotencia); estados 1 → pendiente,
    2 → pagado, 3 → rechazado, 4 → cancelado, otro → `otro`.
- **El método de `getStatus` no está verificado** (docs/15). Se usa GET con query string; si
  Flow responde 405, se repite como POST con formulario y ese método queda recordado mientras
  el servidor esté arriba (se avisa en el log para anotarlo en docs/15).
- **El retorno**: `/pago/retorno/[pasarela]`, para las pasarelas que implementan
  `consultarRetorno` (hoy solo Flow; para las demás es 404). Acepta GET y POST, lee el token del
  cuerpo o del query string, consulta el estado y redirige con **303** a `/pago/exito`,
  `/pendiente` o `/error` con `?pedido=`. No toca el pedido: quien confirma es el webhook, que
  puede llegar antes. No importa, porque las tres páginas muestran lo que dice nuestra base, y
  un pedido pagado se ve como pagado en cualquiera de ellas.
  - Sin token → `/pago/error`. Si la consulta a Flow falla → `/pago/pendiente` sin pedido: el
    pago pudo haber entrado, y "sigue en proceso, te llega el correo" es lo honesto.
  - `/pago/pendiente` sin pedido muestra de entrada "Tu pago sigue en proceso" en vez de un
    "Estamos confirmando…" que antes nunca terminaba.
  - La redirección va siempre a `NEXT_PUBLIC_SITE_URL`, no al `Host` de la petición.
  - Rate limiting: 30 por minuto por IP, porque cada visita consulta la API de Flow.
- **La interfaz creció en dos cosas**: `faltaConfiguracion()` (obligatoria) y
  `consultarRetorno()` (opcional), y `SolicitudCobro.urls` trae `retorno`. Mercado Pago ignora
  `retorno` y no implementa `consultarRetorno`.

**Variables de entorno**

- `FLOW_API_KEY`, `FLOW_SECRET_KEY`, `FLOW_ENTORNO` (`sandbox` | `produccion`), documentadas en
  `.env.example` sin valores y validadas en `configFlow()` de `env.ts`. `FLOW_ENTORNO` **no tiene
  valor por defecto**: cobrar de prueba o de verdad tiene que estar escrito.
- **Las credenciales de las pasarelas ya no están en el esquema obligatorio de `env()`.** Antes,
  si faltaba `MP_ACCESS_TOKEN`, fallaba `env()` entero, y con él Supabase y el panel. Ahora
  cada pasarela valida las suyas (`configFlow()`, `configMercadoPago()`), y si faltan solo falla
  el cobro.
- **El checkout comprueba la pasarela antes de tocar la base.** Si falta algo, responde 503
  sin crear el pedido. El mensaje dice qué falta, por nombre de variable y nunca con valores,
  y el formulario lo muestra tal cual: "El pago todavía no está habilitado en el sitio (Flow:
  falta FLOW_API_KEY, …). Escríbenos por WhatsApp y te ayudamos con tu compra." Lo ve Felipe al
  probar y, si algún día pasara en producción, el comprador recibe igual una salida.
- `puedeVender()` se eliminó: nadie la usaba, y con pasarelas opcionales ya no decía la verdad.

**Textos**

- Franja de confianza: "Pago con tarjeta · Nunca vemos sus datos." Cómo funciona, paso 02:
  "Pagas con tarjeta". FAQ: tarjeta de débito o crédito, más "los otros medios disponibles,
  como transferencia" (docs/15: la cuenta tiene Webpay, transferencia, billeteras…), sin nombrar
  la pasarela. Descripción del sitio: "pago seguro con tarjeta". `EstadoPago`: "apenas se
  confirme el pago".
- **Términos y privacidad nombran al procesador con `NOMBRE_PASARELA_ACTIVA`**, así que se
  actualizan solos si se cambia de nuevo. Fecha de actualización: 22 de diciembre de 2026.
  - En privacidad se sacó "actúa como responsable independiente": era una afirmación sobre
    Mercado Pago que no está verificada para Flow. Quedó "los datos de tu medio de pago los
    trata directamente, según sus propias políticas".
  - No se puso la razón social de Flow porque no está verificada. **Que la revise el abogado**
    junto con el resto de los legales.
- `docs/07` quedó con los textos nuevos. docs/05, docs/06 y PUESTA-EN-MARCHA (paso 3) tienen una
  nota arriba; el detalle de Mercado Pago que tienen sigue siendo correcto para su
  implementación.

**Lo que no se tocó**

- Inventario por componentes, precios, las nueve comunas y el diseño (mismas clases y lugares).
- Fuera de la pasarela, sin cambios de comportamiento: registro del pedido, idempotencia,
  control de monto, descuento atómico y `pagado_sin_stock` (`confirmar_pago`), correos y rate
  limiting del webhook y del checkout. El route handler del webhook es el mismo.
- **Base de datos: nada.** La 007 ya dejó `pasarela`, `cobro_id` (acá, el token de Flow) y
  `pago_id` (el `flowOrder`) genéricos.
- **CSP** (`src/proxy.ts`): sin cambios. El paso a Flow es una navegación (`window.location`) y
  el regreso es un POST desde la página de Flow hacia nosotros; ninguno de los dos lo restringe
  nuestra CSP. Los dominios de Mercado Pago quedan mientras siga registrada.

## Revisión legal y de conversión (22 de diciembre de 2026, `docs/16` y `docs/17`)

Se aplicó lo que no requiere una decisión de Felipe. Quedan fuera: la entrega de Navidad, las
fotos, la razón social, el RUT y el domicilio, la información del art. 32 y los DPA.

- **Términos §7:** se quitó "siempre que no hayamos dispuesto expresamente lo contrario". El
  retracto de 10 días se afirma sin condición (Ley 21.398).
- **Términos §8:** primero la garantía legal de 6 meses; después, los 3 días de cambio sin
  costo como cortesía voluntaria, con la aclaración explícita de que pasado ese plazo no se
  pierde ningún derecho. Se conservó "sin costo", sin agregar promesas nuevas.
- **Privacidad §6, §9, §10 y §11:** transferencias al amparo de las cláusulas contractuales
  de protección de datos de cada proveedor; aviso de brechas a la Agencia de Protección de
  Datos Personales y al afectado, sin dilaciones indebidas y con registro; portabilidad y
  bloqueo; 30 días corridos prorrogables una vez, 2 días hábiles para el bloqueo; umbral de
  14 años. **Ojo:** §6 dice que las transferencias se hacen bajo las cláusulas de los
  proveedores. Eso es verdad solo cuando Felipe haya aceptado los DPA de Flow, Supabase,
  Vercel y Resend (docs/16, punto 10).
- **Sugerencia de despacho gratis:** `sugerencia.ts` no cambió: sigue decidiendo qué producto
  sugerir. Cambió solo el texto, en `PantallaCompra.tsx`. Lidera con el producto ("Súmale el
  reloj: con reloj, los dos juegan contra el tiempo.") y agrega "Y el despacho te queda
  gratis." solo si sumarlo alcanza el umbral **y** lo que falta no supera `COSTO_ENVIO`. Con
  los precios de hoy esa segunda condición casi nunca se da, que es justamente el punto. La
  barra de progreso ("Te faltan $X para el despacho gratis") se mantiene: es información, no
  argumento de venta.
- **Imagen de compartir (`/og`):** la causa era que, al existir `public/og.jpg`, la ruta
  redirigía a esa foto tal cual, que es solo el tablero. Ahora la foto se usa como fondo (su
  mitad izquierda es oscura y vacía) y encima va siempre el logo, el nombre, "Packs de
  ajedrez para regalar", el precio desde (mínimo del catálogo), la entrega en persona en las
  N comunas de Santiago (de `COMUNAS`) y el despacho gratis desde el umbral. Dice "comunas de
  Santiago" y no "Santiago oriente", porque Santiago Centro y Huechuraba no son del oriente.
  WhatsApp guarda en caché la vista previa de un link ya compartido: un link nuevo, o el
  mismo con `?v=2`, muestra la imagen nueva.
- **Correo al comprador (art. 12 A):** nuevo bloque "Condiciones de tu compra", en HTML y en
  texto plano. Lleva el retracto de 10 días desde la recepción, cómo ejercerlo (correo o
  WhatsApp con el número de pedido) y el enlace absoluto a `/terminos`. El correo igual no
  sale mientras `RESEND_API_KEY` esté vacía: configurar Resend sigue bloqueando el
  lanzamiento (docs/16).

## Campo trampa que bloqueaba compras reales (24 de diciembre de 2026)

En producción, una persona apretó "Pagar con tarjeta" y saltó directo a `/pago/error` sin
pasar por Flow. El honeypot se llamaba `apellidoSegundo`, y Chrome lo autocompletaba como
"segundo apellido", un campo chileno legítimo. El servidor descartaba el pedido como bot, sin
dejar nada en el log.

- **Nombre nuevo, sin significado:** `referenciaControl`, con `autoComplete="off"`,
  `data-1p-ignore`, `data-lpignore="true"` y `data-form-type="other"`.
- **Log al activarse:** `console.warn` con el nombre (máx. 60 caracteres), el correo
  **enmascarado** (`f***@dominio`), el largo de lo que traía la trampa (no su contenido) y los
  ms del formulario. Se enmascara porque la política de privacidad (§9) promete no dejar
  correos completos en los registros. El dominio y el nombre bastan para reconocer el caso.
  El time trap también deja un aviso.
- **Time trap de 3000 a 1500 ms:** con todo autocompletado, alguien que llega desde
  "Lo quiero" solo tiene que marcar los términos y apretar pagar, y eso puede tomar menos de 3
  segundos. Un script envía en milisegundos, así que 1,5 s sigue atajándolo. Este caso no
  fallaba en silencio: devolvía 400 con "Eso fue demasiado rápido".
- **El nombre viejo se acepta y se ignora:** como el esquema es estricto, una pestaña abierta
  antes del deploy, que todavía manda `apellidoSegundo`, habría recibido un 400. Ahora ese
  campo se acepta y no se mira. Se puede quitar de `validacion.ts` pasadas unas semanas.

## Despacho en tres tramos: 27 comunas (24 de diciembre de 2026)

Felipe amplió la cobertura de 9 a 27 comunas, con tres tarifas (detalle en `docs/04`):
tramo 1, oriente y centro, $3.990 y gratis desde $39.990, igual que antes; tramo 2, norte,
poniente y sur, $5.990 sin despacho gratis; tramo 3, Colina (con Chicureo), $7.990 sin
despacho gratis.

- **Un solo dato:** `TRAMOS` en `logistica.ts`. `COMUNAS` se deriva de ahí (`as const`, así
  `z.enum(COMUNAS)` y el tipo `Comuna` siguen funcionando) y `esComunaValida()` sigue igual.
  `COSTO_ENVIO` desaparece. Quedan `ENVIO_GRATIS_DESDE` (umbral del tramo 1, para los textos),
  `COSTO_ENVIO_DESDE` (la tarifa más baja, para el "desde") y `tramoDe(comuna)`.
- **Servidor:** `calcularTotales(items, comuna)` con la comuna ya validada por zod. Si el
  costo saliera `null` (una comuna sin tramo, un error nuestro), el checkout responde 500
  antes de tocar la base: mejor no cobrar que cobrar mal. El pedido guarda `costoEnvio`
  calculado por el servidor y lo mismo va a la pasarela. No hace falta migración: la base no
  restringe ni la comuna ni el costo.
- **Sin comuna no se inventa un costo:** `costoEnvio` es `null`, el despacho dice
  "desde $3.990" y el total se rotula "Total sin despacho". La comuna elegida vive en el
  contexto del carrito (solo en memoria), y el `<select>` del formulario está controlado por
  ella. Al elegirla, el carrito, la pantalla de compra y el formulario muestran el total
  exacto.
- **Barra de despacho gratis solo en el tramo 1.** Sin comuna, en vez de "te faltan $X" va
  una línea informativa: "En el oriente y centro, despacho gratis desde $39.990. El costo
  exacto lo ves al elegir tu comuna." Así el carrito, antes del formulario, no se queda sin
  la palanca de conversión y no le promete nada a quien vive en Maipú. Con una comuna de los
  tramos 2 o 3 no aparece nada. La sugerencia "Súmale el reloj" sigue igual; solo menciona el
  despacho gratis con una comuna del tramo 1.
- **Desplegable:** agrupado con `<optgroup>` por tramo. El título de cada grupo dice la zona y
  la tarifa ("Oriente y centro: despacho $3.990 (gratis desde $39.990)"), y cada opción lleva
  su costo ("Maipú · $5.990"), porque en algunos celulares el título del grupo se ve poco.
  Dentro de cada grupo, orden alfabético. Al elegir, debajo aparece "Despacho a Maipú:
  $5.990."
- **Colina** se muestra como "Colina (incluye Chicureo)" en el desplegable, la sección de
  cobertura y /terminos. El valor que viaja y se guarda sigue siendo "Colina".
- **Textos:** todo lo que decía "Santiago oriente" o "9 comunas" ahora dice "Santiago" o "27
  comunas de Santiago". Todo lo que cita el despacho gratis dice dónde aplica: "en oriente y
  centro". Eso cubre la barra de anuncio, las tarjetas, la ficha, la imagen de compartir, la
  descripción del sitio y /jugadores. Las FAQ de cobertura y costo se generan desde `TRAMOS`.
  /terminos lista las comunas por tramo con su tarifa y se actualizó su fecha. Los correos
  no necesitaban cambios: muestran el `costo_envio` guardado en el pedido.
- **Nombres de zona:** son aproximados a propósito. Huechuraba está al norte pero es tramo 1,
  y Macul, La Florida y Puente Alto, que son más bien suroriente, quedan en "sur". Lo exacto
  es la tabla de docs/04 y el desplegable.
- **Pendiente para Felipe:** los mensajes de docs/19 y los textos de Instagram siguen
  diciendo que entrega en 9 comunas o en la zona oriente.

## Boleta: el comprobante de pago vale como boleta (24 de diciembre de 2026)

Felipe se inscribió en el sistema gratuito de boleta electrónica del SII y eligió no emitir
boleta cuando recibe un pago electrónico. Desde el 1 de enero de 2027, el comprobante de
pago de una compra con tarjeta es la boleta. Lo que queda de diciembre Felipe las emite a
mano, pero los textos no cambian por eso.

El sitio prometía una boleta por correo que no iba a llegar. Se corrigió en cinco lugares:
/terminos §3, el correo de confirmación (HTML y texto plano), la franja de confianza, la
pregunta frecuente "¿Hacen boleta?" y /privacidad §4. Este último no estaba en la lista
original: decía que los datos se usan para "emitir y enviarte la boleta".

- **Redacción:** "El comprobante de pago de tu compra con tarjeta vale como boleta
  electrónica ante el SII", y si alguien quiere una aparte, se emite a pedido por WhatsApp o
  correo. Sin "modelo de emisión" ni más jerga. Se habla solo de tarjeta porque es lo
  declarado: para la transferencia por Flow no está verificado, y en ese caso queda la
  boleta a pedido.
- **Franja de confianza:** "Boleta por correo" pasa a ser "10 días para arrepentirte / Desde
  que lo recibes", el derecho a retracto de la Ley 19.496 que ya está en /terminos §7. Es
  real, le habla a quien regala y no repite "Entrega en persona" ni "Pago con tarjeta", que
  ya estaban en la franja.

