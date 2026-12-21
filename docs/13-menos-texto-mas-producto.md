# 13 — Menos texto, más producto

Segunda ronda de ajustes, después de ver la página funcionando con fotos reales.
**Este documento manda sobre `docs/12` donde se contradigan.** No se toca el checkout,
el webhook, Supabase, el panel ni los legales.

## Por qué

La landing tiene ~1.200 palabras visibles y 11 secciones. El tráfico va a llegar frío
desde anuncios de Instagram, en celular, y decide en segundos. El diagnóstico, con datos:

- **Una sola foto por producto.** El mínimo que recomienda Baymard es **3 a 5**.
  Es la brecha más grande que tiene la página hoy.
- **El 42% de los usuarios en pruebas de usabilidad no logra juzgar el tamaño** de un
  producto sin una imagen con referencia de escala. Entre 28% y 37% de los sitios falla.
- **Cero prueba social.** Ni reseñas, ni testimonios, ni cifras de ventas.
- **El 78% de los sitios no muestra la opción de regalo** en la ficha. Acá existe, pero
  recién en la pantalla de compra, y este producto se compra para regalar.
- La sección de evidencia científica sola tiene **450 palabras**.

Lo que ya está bien y **no** hay que tocar: sin carrusel rotativo, sin pop-ups, costo
total visible antes del checkout, y qué trae cada pack en una línea.

**No convertir el sitio en un sitio de varias páginas con menú.** Con 5 productos, una
estructura de categorías es andamiaje vacío y cada click es gente que se cae. Se corta
contenido, no se reparte.

---

## 1. Recortar la landing a ~500 palabras visibles

### Eliminar: "Datos curiosos" / "Para la sobremesa"
Las cuatro tarjetas de trivia se borran completas. Son encantadoras y no venden nada;
ese contenido pertenece a Instagram. (Quedan en `docs/07` por si se usan allá.)

### Colapsar: "Por qué el ajedrez"
No se borra — la honestidad sobre la evidencia es el diferenciador de la marca. Se
reestructura:

- Cada uno de los cinco beneficios queda como **un titular corto y una línea**, p. ej.
  *"Matemáticas · efectos pequeños pero reales"*.
- El párrafo completo y la fuente pasan detrás de un **"ver el estudio"** que despliega
  (`<details>` nativo o equivalente accesible).
- El cierre honesto ("la evidencia dice que ayuda, no que hace milagros") se queda visible.
- Objetivo: de 450 palabras visibles a **menos de 100**.

Fundamento: las secciones largas sin colapsar arruinan el escaneo (Baymard, guía #751).

### Deduplicar: cobertura y despacho
Hoy lo mismo se dice en **cinco** lugares: la barra de anuncio, la franja bajo los packs,
la franja de confianza, la sección "Cobertura" completa, y dos preguntas del FAQ.

Dejar **dos**: la barra de anuncio (una línea) y la sección de cobertura (las 9 comunas
+ el precio del despacho + el plazo). Eliminar la franja repetida bajo los packs y las
preguntas del FAQ que ya responde esa sección.

### Acortar: "Cómo funciona" y "No necesitas saber jugar"
- Los tres pasos: de ~90 palabras a ~35. Una línea por paso.
- "No necesitas saber jugar": de dos párrafos a uno.

### Reducir: FAQ
De 11 preguntas a **6**. Se van las que duplican la sección de cobertura: a qué comunas
llegan, cuánto cuesta el despacho, cuándo llega, y si no estoy en esas comunas. Se
mantienen las que resuelven objeciones reales: cómo pagar, si sirve para un niño que
nunca ha jugado, si sirve que el adulto tampoco sepa, desde qué edad, el reloj por
separado, boleta, y regalo.

---

## 2. Convertir `/comprar/[slug]` en ficha de producto + compra

Es el único lugar donde sí vale la pena "más página". No es un menú: es profundidad
donde el comprador ya mostró intención.

Estructura, de arriba abajo, en un solo scroll:

1. **Galería de 3 a 5 fotos** del pack. Primera foto grande; el resto como miniaturas
   que la reemplazan al tocarlas. En celular, deslizable con el dedo e indicadores de
   posición. Sin hover: en celular no existe, así que todo control debe ser visible.
2. **Nombre, precio, y qué trae exactamente**, en lista — no en una línea corrida.
   El 44% de los sitios no deja claro qué incluye y qué no.
3. **Ficha de medidas**: tablero 50 × 50 cm · casillas 5,8 cm · rey 9,6 cm · se enrolla ·
   piezas de plástico. En `/jugadores` ya existe algo así; reutilizar el mismo componente.
4. **"¿Es para regalo?"** visible acá, no escondido en el formulario. Un bloque corto con
   la casilla y el campo del mensaje.
5. **Barra de progreso al despacho gratis** y el bloque de "súmale el reloj" — ya existen,
   se mantienen.
6. **Formulario de entrega y pago** — ya existe, no se toca la lógica.

El `<title>` y los metadatos de cada ficha deben ser propios del pack: esta página pasa a
ser el destino de los anuncios y de los links que Felipe mande por mensaje directo.

---

## 3. Galerías: cómo se cargan las fotos

El escáner (`scripts/escanear-fotos.mjs`) ya soporta `tradicional-2.png`, `tradicional-3.png`,
etc. Hay que **usar ese arreglo completo** en la galería de la ficha, no solo la primera.

En la tarjeta de la grilla de la landing se sigue mostrando **solo la primera**.

Las fotos adicionales las entrega Felipe ya procesadas (recortadas y a escala). Mientras
no existan, la galería muestra solo las que haya, sin huecos ni flechas muertas.

---

## 4. Prueba social: NO hay testimonios

Felipe no tiene testimonios y no puede conseguirlos por ahora.

**No se construye la seccion de testimonios.** No se escriben citas de ejemplo, ni nombres
ficticios, ni "proximamente". Una resena inventada en una tienda que cobra con tarjeta es
fraude, no un marcador de posicion.

Lo que SI se puede mostrar, porque es verdad y verificable:

- El **Instagram real** de la marca, con su handle visible y enlazado
  (`https://www.instagram.com/lacasadelestratega/`). Que exista una cuenta con contenido
  es prueba social legitima.
- Una **nota corta del dueno**, en primera persona y firmada: quien arma los packs y quien
  los entrega. Dos o tres lineas. "La entrega la hago yo" ya es confianza, y es cierto.
- Los **hechos operativos** que ya estan en la pagina: entrega en persona, coordinacion por
  WhatsApp, pago por Mercado Pago.

Cuando existan testimonios reales se agrega la seccion. Hasta entonces, no.

---

## 4b. Direccion visual: mas producto, mas aire, mas drama

Referencias que dio Felipe, y que se toma de cada una:

**motex.ai** — es la referencia correcta de *tono*. Fondo oscuro profundo, muchisimo aire,
un titular, un boton, y una sola imagen de fuerte presencia. Se toma: la amplitud, la
contencion, y el campo de color oscuro como escenario.

**freshsupps.com** — es la referencia correcta de *principio* y la equivocada de *estetica*.
Su estetica es ruidosa, caricaturesca y de colores de dulce, dirigida a hombres jovenes de
gimnasio; copiarla destruiria la confianza que esta pagina necesita con una mama comprando
un regalo. Lo que SI se toma, y es lo que Felipe identifico bien: **el producto es enorme y
flota sobre un campo construido**, no apoyado sobre un meson de cocina.

### Reglas

1. **Ninguna foto de producto conserva su fondo original.** Todas recortadas, sobre color
   de marca. Esto ya aplica a las tarjetas; ahora aplica tambien al hero.
2. **El producto se agranda.** En el hero debe ocupar cerca de la mitad del ancho.
3. **Ritmo de fondos.** Alternar crema y carbon entre secciones para dar respiracion y
   quiebre. Hoy casi todo es crema.
4. **Un brillo calido detras del producto** sobre los fondos oscuros (radial, terracota muy
   diluido). Es lo que separa el producto del fondo sin recurrir a una sombra dura.
5. **No se generan imagenes con IA.** Hay 266 fotos propias sin usar. Para fondos y texturas
   se usan recortes de esas fotos, oscurecidos y desenfocados. Un tablero generado por un
   modelo sale con las casillas mal, y este publico las cuenta.

### Movimiento

Discreto y con proposito. Nada de parallax pesado ni de carruseles automaticos.

- **Entrada del hero**: el producto sube unos 20px y aparece en ~600ms al cargar.
- **Revelado al entrar en viewport** para cada seccion (ya existe, mantener).
- **Tarjetas**: elevacion leve y sombra mas marcada al pasar el mouse (ya existe).
- **Marquesina lenta con las 9 comunas**, en la franja de cobertura. Es el unico recurso
  que se toma prestado de freshsupps y aca cumple una funcion: decora y a la vez informa.
  Pausar al pasar el mouse. Si `prefers-reduced-motion` esta activo, queda estatica.
- **Contadores o numeros animados: no.** No hay cifras que valga la pena animar.
- Todo lo anterior debe respetar `prefers-reduced-motion: reduce`.

---

## 5. Orden final de la landing

1. Barra de anuncio
2. Encabezado (logo al centro)
3. Hero
4. **Los packs** (sin la franja repetida debajo)
5. Franja de confianza (4 ítems, sin repetir el precio del despacho)
6. Nota del dueno + Instagram real *(reemplaza a testimonios, ver seccion 4)*
7. Por qué el ajedrez *(colapsado)*
8. No necesitas saber jugar *(un párrafo)*
9. Cómo funciona *(tres líneas)*
10. Cobertura y despacho
11. Preguntas *(6)*
12. Cierre + pie de página

Se eliminan: "Datos curiosos" y la franja de cobertura duplicada.

Fondos: alternar crema y carbon entre secciones. El hero y "Por que el ajedrez" van oscuros.

---

## 6. Lo que NO se toca

- Cálculo de precios en el servidor, webhook, idempotencia, firma
- Esquema de Supabase y el panel de administración
- Páginas legales
- `docs/06-seguridad.md` sigue vigente completo
- La regla de la franja del hero según altura de pantalla (`docs/12` §3, calibrada en `docs/09`)

---

## 7. Decisiones del 4 de diciembre

### Hero
Queda el **hero oscuro**: el tablero enrollado recortado sobre fondo carbon con un brillo
terracota radial detras. Ya esta en `public/hero.jpg` (2000x1250) y `public/og.jpg`.
El producto ocupa ~52% del ancho, a la derecha; el titular y el boton van a la izquierda.

Pendiente, no bloqueante: una foto nueva con **piezas paradas detras del tablero, tomadas a
la altura de las piezas** (telefono apoyado en la mesa, modo Retrato). Cuando exista,
reemplaza a `hero.jpg` sin cambiar codigo. Los intentos de componer piezas recortadas de
fotos cenitales se descartaron: la pieza no tiene costado en el archivo y se ve tumbada.

### Grilla de productos: NO carrusel automatico
Felipe pidio un carrusel con avance automatico. **No se implementa**, por dos razones:
con 5 productos un carrusel esconde productos que hoy se ven todos, y un elemento que se
mueve solo provoca toques equivocados justo donde estan los botones de compra.

En su lugar:

- **Celular**: fila deslizable horizontalmente con el dedo, con el **borde de la tarjeta
  siguiente asomando** (~16-24px) para que se entienda que hay mas a la derecha. Scroll
  nativo con `scroll-snap`, sin librerias. Sin flechas ni avance automatico.
- **Computador**: las cinco tarjetas visibles a la vez, como hoy. Al entrar en viewport
  aparecen **escalonadas**, con ~120ms de diferencia entre una y otra.
- Todo lo anterior desactivado con `prefers-reduced-motion: reduce`.

### Angulo de las fotos de producto
- **Grilla: cenital**, como esta hoy. Es la pose que permite comparar los packs y no tapa
  nada. Se mantiene.
- **Ficha de producto: la primera foto de la galeria va en angulo** (misma altura de camara
  que el hero), y el cenital pasa a segunda como "esto es todo lo que viene".
  Esas fotos en angulo aun no existen; la galeria debe funcionar con las que haya.

### Testimonios
No existen y no se construye la seccion. Ver seccion 4.

---

## 8. Hero a sangre, con el encabezado flotando encima

Referencia: motex.ai. Ahi la barra superior no se lee como barra: el logo y los enlaces
flotan sobre la imagen, que llega hasta el borde superior de la pantalla y se funde con el
fondo. No hay linea divisoria ni cambio de color entre encabezado y hero.

### Que cambia

1. **El bloque oscuro sube hasta el borde.** La barra de anuncio, el encabezado y el hero
   dejan de ser tres franjas con bordes y pasan a ser **un solo campo oscuro continuo**.
   Se elimina la linea divisoria bajo el encabezado y el cambio de fondo entre ellos.
2. **El encabezado va transparente sobre el hero**, en posicion absoluta, sin fondo propio.
3. **Degradado de legibilidad**: un gradiente de carbon opaco a transparente en los primeros
   ~160px, para que el logo y los enlaces se lean sin importar que haya detras en la foto.
4. **El logo pasa a `public/logo-oscuro.png`** (yelmo crema sobre circulo cafe) mientras el
   encabezado esta sobre el campo oscuro. Los enlaces y los iconos, en crema.
5. **Al hacer scroll**, el encabezado se vuelve solido (carbon, con algo de desenfoque de
   fondo) a partir de unos 80px, porque mas abajo hay secciones crema y el texto crema
   dejaria de leerse. Transicion suave. En ese estado vuelve a ser el encabezado de hoy.
6. **La barra de anuncio** se mantiene —el mensaje de despacho vale— pero sin borde ni
   cambio de tono: queda integrada dentro del mismo campo oscuro.
7. **El hero crece**, pero con un limite: ver la restriccion de abajo.

### La restriccion que no se negocia

Sigue vigente la regla de `docs/12` §3 y `docs/09`: **el borde superior de la primera
tarjeta de producto tiene que asomar sin hacer scroll**, en las 16 medidas de la tabla.

Fusionar los tres bloques en uno *libera* altura (desaparecen bordes y separaciones), asi
que la presencia se gana del tratamiento a sangre, no de estirar el hero. Si al crecer el
hero alguna medida deja de cumplir la regla, **gana la regla**: se reduce el hero hasta que
vuelva a cumplirse, y se vuelve a medir la tabla completa.

### Accesibilidad

- Contraste minimo AA entre los enlaces del encabezado y lo que quede detras, en los dos
  estados (transparente y solido). Medirlo, no estimarlo.
- Foco visible en los enlaces del encabezado sobre fondo oscuro.
- La transicion del encabezado respeta `prefers-reduced-motion: reduce` (cambia de estado
  sin animar).
