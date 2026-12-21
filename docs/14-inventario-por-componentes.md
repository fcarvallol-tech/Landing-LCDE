# 14 — Inventario por componentes

> Reemplaza el modelo de stock de `02-catalogo.md` §Stock. El resto de ese
> documento (precios, edades, reglas de precio) sigue vigente sin cambios.

## El problema

El modelo actual trata los 5 SKUs como 5 pilas independientes de stock. No lo son.
Felipe **no tiene packs armados**: tiene componentes sueltos y arma cada pack al
momento de despachar.

Con el stock provisorio actual la página vendería 51 juegos de ajedrez y 28 relojes
sin que esos objetos existan. Vender algo que no se puede entregar, habiendo cobrado,
es incumplimiento de contrato bajo la Ley 19.496. Esto es un bug de severidad alta.

## El modelo correcto

Tres componentes físicos. Todo producto es una receta sobre ellos.

| Componente | id | Va en |
|---|---|---|
| Juego de ajedrez (tablero + piezas) | `juego` | tradicional, cm, im, gm |
| Bolso | `bolso` | cm, gm |
| Reloj de ajedrez | `reloj` | im, gm, reloj |

**El bolso del Portátil y el del Completo son el mismo artículo** (confirmado por Felipe).
Ver §Nota de copy al final.

Recetas (todas las cantidades son 1):

```
tradicional  = 1 juego
cm           = 1 juego + 1 bolso
im           = 1 juego             + 1 reloj
gm           = 1 juego + 1 bolso   + 1 reloj
reloj        =                       1 reloj
```

## Esquema

Dos tablas nuevas. Ambas con RLS activo y **cero políticas**, igual que las demás.

```sql
create table public.componentes (
  id             text primary key,         -- 'juego' | 'bolso' | 'reloj'
  nombre         text not null,
  stock          integer not null default 0 check (stock >= 0),
  actualizado_en timestamptz not null default now()
);

create table public.producto_componentes (
  producto_id   text not null references public.productos(id) on delete cascade,
  componente_id text not null references public.componentes(id),
  cantidad      integer not null check (cantidad > 0),
  primary key (producto_id, componente_id)
);
```

`productos.stock` **deja de ser la fuente de verdad**. Elimina la columna. La
disponibilidad pasa a ser derivada:

```sql
create view public.v_disponibilidad as
select p.id,
       coalesce(min(c.stock / pc.cantidad), 0)::integer as disponible
  from public.productos p
  join public.producto_componentes pc on pc.producto_id = p.id
  join public.componentes c           on c.id = pc.componente_id
 group by p.id;
```

## Reglas de negocio

### 1. La validación es sobre el carrito completo, no línea por línea

Este es el punto que más fácil se implementa mal. Un carrito con 1 Pack Portátil y
1 Pack Desafío necesita **2 juegos**, no 1 y 1. Validar cada línea por separado deja
pasar carritos imposibles.

La disponibilidad se evalúa agregando la demanda de todo el carrito por componente
y comparando contra el stock de ese componente, una sola vez.

### 2. El descuento es atómico y por pedido completo

Reemplaza `descontar_stock(p_producto_id, p_cantidad)` por:

```
descontar_pedido(p_pedido_id uuid) returns void
```

Dentro de una sola transacción:

1. Lee las líneas de `pedido_items` del pedido.
2. Agrega la demanda por componente.
3. Bloquea las filas de `componentes` involucradas con `select ... for update`,
   **ordenadas por `id`**. El orden fijo es lo que evita deadlocks cuando dos
   webhooks entran al mismo tiempo.
4. Si algún componente no alcanza, lanza excepción y no toca nada.
5. Si todos alcanzan, descuenta todos.

`devolver_stock(p_pedido_id)` hace lo inverso, con el mismo orden de bloqueo.

Ambas: `security invoker`, y sin `execute` para `anon`/`authenticated`
(ver `migrations/005_permisos_funciones.sql`).

### 3. Momento del descuento — sin cambios

Se valida al crear la preferencia de pago. Se descuenta **solo** cuando el webhook
confirma el pago. El caso `pagado_sin_stock` de `02-catalogo.md` §Stock punto 6 se
mantiene igual: si el descuento falla en el webhook, el pedido se registra con ese
estado y se le avisa a Felipe por correo.

### 4. Presentación pública — sin cambios de comportamiento

Los umbrales de `02-catalogo.md` siguen idénticos, pero leen `v_disponibilidad`
en vez de `productos.stock`:

- `disponible > 5` → no se muestra número
- `1..5` → "Últimas N unidades"
- `0` → gris, "Agotado", no se puede agregar al carrito

Efecto secundario correcto y deseable: si se acaban los relojes, el Pack Desafío, el
Pack Completo **y** el reloj suelto se marcan agotados solos, y el Esencial y el Portátil
siguen a la venta. Hoy eso no pasa.

## Panel de administración

Felipe edita **tres números**, no cinco: juegos, bolsos, relojes. Es un requisito
duro que pueda hacerlo sin tocar código ni entrar a Supabase.

La pantalla debe mostrar, además de los tres campos editables, una tabla de solo
lectura con la disponibilidad derivada de cada pack, para que Felipe vea el efecto
de lo que acaba de escribir. Sin esa tabla el modelo se vuelve opaco: no es obvio
que bajar los bolsos a 2 deja el Completo en 2.

## Seed

Valores de partida **provisorios y marcados como tales**, mismo criterio que el
seed actual: no pisar nunca un stock que Felipe ya haya ajustado.

```
juego: 20,  bolso: 10,  reloj: 12
```

Las recetas de `producto_componentes` sí son fijas y se insertan con upsert.

## Migración

Archivo `migrations/006_inventario_componentes.sql`. Idempotente. Debe:

1. Crear las dos tablas, con RLS activo y sin políticas.
2. Insertar los 3 componentes y las 9 filas de receta.
3. Crear la vista `v_disponibilidad`.
4. Crear `descontar_pedido` y reescribir `devolver_stock`; eliminar
   `descontar_stock(text, integer)`.
5. Aplicar los `revoke`/`grant` de `005` a las funciones nuevas.
6. Eliminar `productos.stock` **al final**, una vez que nada la referencie.

## Nota de copy

El catálogo describe el bolso del Completo como "bolso profesional" y el del Portátil como
"bolso". Es el mismo artículo. Dos nombres distintos para el mismo objeto, donde el
más caro suena mejor, es exactamente el tipo de afirmación que `CLAUDE.md` prohíbe.

Unifica el texto: ambos dicen "bolso". La diferencia real entre Portátil y Completo es el reloj,
y esa sí se puede decir con todas sus letras.

## Verificación

Antes de dar esto por cerrado:

1. `v_disponibilidad` con juego=3, bolso=0, reloj=5 debe dar:
   tradicional 3, cm 0, im 3, gm 0, reloj 5.
2. Un carrito con 1 Portátil + 1 Desafío y juego=1 debe ser **rechazado** al crear la
   preferencia de pago. Es el caso que el modelo viejo dejaba pasar.
3. Dos llamadas simultáneas a `descontar_pedido` sobre el último juego: una
   descuenta, la otra falla limpiamente. Ninguna deja el stock negativo.
4. `devolver_stock` sobre un pedido ya descontado restaura los tres componentes
   a sus valores previos.
