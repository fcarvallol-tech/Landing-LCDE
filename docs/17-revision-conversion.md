# 17 — Revisión de conversión del sitio en vivo

_22 de diciembre de 2026. Recorrido del sitio publicado como compraría el ICP:
una mamá o un papá, desde el celular, buscando un regalo._

---

## 1. El sitio no dice nada sobre Navidad, y faltan tres días

**Este es el hallazgo más importante y el más perecedero.**

Hoy es 22 de diciembre. La Navidad es en tres días. El ICP del negocio son padres
comprando regalos para sus hijos. Es, literalmente, el día de mayor intención de
compra del año para este producto exacto.

Y el sitio no lo menciona en ninguna parte. Ni en la barra superior, ni en el
hero, ni en las fichas, ni en las preguntas frecuentes.

Peor: tiene un riesgo encima. La página promete *"te escribimos por WhatsApp
dentro de 24 horas"* y *"la entrega se realiza entre 1 y 3 días hábiles"*. Un
papá que compra hoy razonablemente espera tenerlo el 24. Si no se le dice lo
contrario, la expectativa queda creada.

**Lo que hay que decidir hoy, no mañana:**

- **Si puede entregar el 23 o el 24:** ponerlo en la barra superior con una hora
  de corte explícita. *"Compra hasta las 18:00 del 23 y lo entregamos antes de
  Navidad."* Eso es urgencia real, no inventada, que es la única que funciona.
- **Si no puede:** decirlo igual de claro. *"Los pedidos de hoy se entregan
  después del 26."* Perder una venta es barato. Un niño sin su regalo el 25 es
  caro, y además es un reclamo.

No hay tercera opción. El silencio es la peor de las dos.

## 2. La sugerencia para el despacho gratis está mal argumentada

En el Pack Portátil ($29.990) aparece:

> *"Te faltan $10.000 para el despacho gratis.
> Súmale el reloj y te llevas el despacho gratis — + $24.990"*

Le estás pidiendo que gaste **$24.990 para ahorrarse $3.990**. Leído así, parece
que la tienda cree que el cliente no sabe sumar. Es el mismo problema que ya
corregimos bajando el umbral a $39.990, en otra forma.

La lógica de qué sugerir está bien —el reloj **es** el complemento natural de un
juego sin reloj—. Lo que está mal es el argumento: se lidera con el ahorro, que
es el motivo más débil posible.

**Sugerencia:** liderar con el producto y dejar el despacho como remate.

> *"Con reloj, los dos juegan contra el tiempo. Y el despacho te queda gratis."*

Y cuando la brecha sea mayor que el ahorro —como acá, $10.000 contra $3.990—,
**no mencionar el despacho gratis en absoluto**. Vender el reloj por lo que es.

## 3. No hay una cara

La sección "Quién está detrás" tiene una cita de Felipe en primera persona —*"Armo
cada pack y la entrega la hago yo, en persona"*— y es de lo mejor escrito del
sitio. Pero no hay foto.

Para un negocio cuya promesa diferenciadora es *"te lo entrego yo en la puerta de
tu casa"*, mostrar la cara de quien va a tocar el timbre no es vanidad: es la
información que la persona necesita para decidir si abre la puerta. Una foto
normal, de buena luz, vale más que tres párrafos.

Es además lo único de esta lista que se arregla con el teléfono que ya tienes en
el bolsillo.

## 4. Lo que está bien y conviene no tocar

- **El formulario pide lo justo.** Ocho campos suena mucho, pero entrega personal
  necesita comuna, dirección, referencia y horario. Nada sobra.
- **Las dos casillas separadas** —términos y publicidad— están bien resueltas y
  además es lo que exige la ley nueva.
- **Las medidas del tablero** con el alto del rey y el "cabe en una mochila"
  responden la duda real de quien compra sin saber de ajedrez.
- **Las nueve comunas visibles antes de pagar**, con la salida por WhatsApp para
  quien está fuera. Honesto y evita pedidos imposibles.
- **La sección de evidencia** dice *"lo que dice la evidencia, y lo que no"*. Esa
  honestidad es un activo de marca, no una debilidad.

## 5. Pendientes ya conocidos

- **Las fotos de producto.** Siguen siendo el hueco más grande.
- **"Procesado por Mercado Pago"** aparece todavía porque el build publicado es
  anterior al commit de Flow. Se corrige con el push.
- **Los badges de stock** no se ven porque la base tiene los números de relleno.
  Con el stock real —20 bolsos—, el Pack Portátil va a empezar a mostrar
  "Últimas N unidades" cuando baje de 5. Esa escasez es real y vende.

---

## Prioridad

| # | Qué | Cuándo |
|---|---|---|
| 1 | Decidir y comunicar la entrega de Navidad | **Hoy** |
| 2 | Cambiar el argumento de la sugerencia de despacho | Esta semana |
| 3 | Foto de Felipe en "Quién está detrás" | Esta semana |
| 4 | Fotos de producto | Cuando pueda |
