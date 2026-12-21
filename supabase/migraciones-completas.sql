-- ═══════════════════════════════════════════════════════════════════
-- La Casa del Estratega — TODAS las migraciones en un solo archivo.
-- Pegar completo en Supabase > SQL Editor > New query > Run.
-- Generado: 2026-12-21. No editar a mano: regenerar desde migrations/.
--
-- En una base vacía deja todo listo. En una base que ya existe también se
-- puede correr: todos los archivos son idempotentes y los últimos (006 y
-- 007) dejan el esquema vigente.
-- ═══════════════════════════════════════════════════════════════════

-- ╔═══════════════════════════════════════════════════════════════╗
-- ║  001_esquema.sql                                              ║
-- ╚═══════════════════════════════════════════════════════════════╝

-- ═══════════════════════════════════════════════════════════════════════════
--  La Casa del Estratega — 001: esquema base
--
--  Cómo correr esto:
--    Supabase > tu proyecto > SQL Editor > New query > pegar todo > Run.
--    Corre los archivos en orden: 001, luego 002, luego 003.
--
--  Este archivo se puede volver a correr sin romper nada (es idempotente).
-- ═══════════════════════════════════════════════════════════════════════════

-- gen_random_uuid() vive acá.
create extension if not exists pgcrypto;

-- ── productos ──────────────────────────────────────────────────────────────
-- El precio de referencia también vive en el código (src/lib/catalogo.ts), que
-- es la fuente de verdad para cobrar. Esta tabla existe sobre todo para el
-- STOCK, que Felipe edita desde el panel sin tocar código.
create table if not exists public.productos (
  id              text primary key,
  nombre          text        not null,
  precio          integer     not null check (precio >= 0),
  stock           integer     not null default 0 check (stock >= 0),
  activo          boolean     not null default true,
  orden           integer     not null default 0,
  actualizado_en  timestamptz not null default now()
);

comment on table public.productos is
  'Los 5 SKUs. El stock se edita desde el panel de administración.';
-- La columna stock se elimina en 006 (inventario por componentes). El comentario
-- va condicionado para que este archivo se pueda volver a correr después.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'productos'
                and column_name = 'stock') then
    comment on column public.productos.stock is
      'Unidades disponibles. Se descuenta solo cuando el pago queda confirmado.';
  end if;
end $$;

-- ── pedidos ────────────────────────────────────────────────────────────────
create table if not exists public.pedidos (
  id                 uuid        primary key default gen_random_uuid(),
  numero             bigserial   not null,
  estado             text        not null default 'pendiente',
  nombre             text        not null,
  email              text        not null,
  telefono           text        not null,
  comuna             text        not null,
  direccion          text        not null,
  depto              text,
  referencia         text,
  horario_preferido  text,
  es_regalo          boolean     not null default false,
  mensaje_regalo     text,
  subtotal           integer     not null check (subtotal >= 0),
  costo_envio        integer     not null check (costo_envio >= 0),
  total              integer     not null check (total >= 0),
  mp_preference_id   text,
  mp_payment_id      text,
  acepta_terminos    boolean     not null,
  acepta_marketing   boolean     not null default false,
  creado_en          timestamptz not null default now(),
  pagado_en          timestamptz,
  entregado_en       timestamptz,
  notas_internas     text
);

-- Estados posibles. 'revisar' se usa cuando el monto pagado no coincide con el
-- monto del pedido (docs/06-seguridad.md §2): nunca se marca pagado a ciegas.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'pedidos_estado_valido'
  ) then
    alter table public.pedidos add constraint pedidos_estado_valido
      check (estado in (
        'pendiente',
        'pagado',
        'pagado_sin_stock',
        'revisar',
        'entregado',
        'cancelado',
        'rechazado'
      ));
  end if;
end $$;

-- Idempotencia del webhook: un payment_id solo puede aparecer una vez.
-- En 007 la columna pasa a llamarse pago_id y el índice a ser por
-- (pasarela, pago_id); el `if` deja volver a correr este archivo después.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'pedidos'
                and column_name = 'mp_payment_id') then
    create unique index if not exists pedidos_mp_payment_id_unico
      on public.pedidos (mp_payment_id)
      where mp_payment_id is not null;
    comment on column public.pedidos.mp_payment_id is
      'Único: es la garantía de que un pago no se procesa dos veces.';
  end if;
end $$;

create unique index if not exists pedidos_numero_unico on public.pedidos (numero);

create index if not exists pedidos_estado_idx     on public.pedidos (estado);
create index if not exists pedidos_comuna_idx     on public.pedidos (comuna);
create index if not exists pedidos_creado_en_idx  on public.pedidos (creado_en desc);

comment on column public.pedidos.numero is
  'Número corto y legible para Felipe. El id uuid es el que usa el sistema.';

-- ── pedido_items ───────────────────────────────────────────────────────────
-- Guarda una FOTO del producto al momento de comprar: si mañana sube el precio,
-- el histórico de lo ya vendido no cambia.
create table if not exists public.pedido_items (
  id           uuid    primary key default gen_random_uuid(),
  pedido_id    uuid    not null references public.pedidos(id) on delete cascade,
  producto_id  text    not null,
  nombre       text    not null,
  precio_unit  integer not null check (precio_unit >= 0),
  cantidad     integer not null check (cantidad > 0)
);

create index if not exists pedido_items_pedido_id_idx
  on public.pedido_items (pedido_id);

-- ── Row Level Security ─────────────────────────────────────────────────────
-- RLS activado en las tres tablas y SIN NINGUNA POLÍTICA.
-- Sin políticas, nadie con la clave anónima puede leer ni escribir nada.
-- Todo el acceso ocurre desde el servidor con la service_role key, que salta
-- RLS por diseño. Es exactamente lo que pide docs/06-seguridad.md.
alter table public.productos     enable row level security;
alter table public.pedidos       enable row level security;
alter table public.pedido_items  enable row level security;

-- Por si alguien corrió una versión anterior con políticas abiertas:
do $$
declare pol record;
begin
  for pol in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('productos', 'pedidos', 'pedido_items')
  loop
    execute format('drop policy %I on %I.%I',
                   pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end $$;

-- ── actualizado_en automático en productos ─────────────────────────────────
create or replace function public.tocar_actualizado_en()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

drop trigger if exists productos_actualizado_en on public.productos;
create trigger productos_actualizado_en
  before update on public.productos
  for each row execute function public.tocar_actualizado_en();

-- ╔═══════════════════════════════════════════════════════════════╗
-- ║  002_funciones.sql                                            ║
-- ╚═══════════════════════════════════════════════════════════════╝

-- ═══════════════════════════════════════════════════════════════════════════
--  La Casa del Estratega — 002: funciones de stock y confirmación de pago
--
--  Corre este archivo DESPUÉS de 001_esquema.sql.
--
--  Toda la lógica delicada (descontar stock, marcar pagado) vive acá dentro,
--  en una sola transacción de Postgres. Así dos compras simultáneas no pueden
--  vender la misma última unidad, y un webhook repetido no descuenta dos veces.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Descuento atómico de una unidad de stock ───────────────────────────────
-- Condicional en el propio UPDATE: si no hay suficiente, no actualiza nada y
-- devuelve false. Nunca "leer y después escribir" desde Node.
create or replace function public.descontar_stock(
  p_producto_id text,
  p_cantidad    integer
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  filas integer;
begin
  update public.productos
     set stock = stock - p_cantidad
   where id = p_producto_id
     and stock >= p_cantidad;

  get diagnostics filas = row_count;
  return filas = 1;
end;
$$;

comment on function public.descontar_stock is
  'Descuenta stock solo si alcanza. Devuelve false si no alcanzaba.';


-- ── Confirmación de pago: idempotente, atómica y con control de monto ──────
--
-- Devuelve uno de estos resultados:
--   'ya_procesado'        el pedido ya estaba pagado (webhook repetido)
--   'pagado'              todo bien: pedido pagado y stock descontado
--   'pagado_sin_stock'    el pago entró pero ya no había stock
--   'monto_no_coincide'   lo pagado no calza con el pedido -> queda en revisión
--   'pedido_no_encontrado'
--   'pago_de_otro_pedido' ese payment_id ya está asociado a otro pedido
create or replace function public.confirmar_pago(
  p_pedido_id  uuid,
  p_payment_id text,
  p_monto      integer
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_pedido        public.pedidos%rowtype;
  v_item          record;
  v_ok            boolean;
  v_todo_ok       boolean := true;
  v_dueno_actual  uuid;
begin
  -- 1. Tomar el pedido y bloquear la fila hasta el fin de la transacción.
  select * into v_pedido
    from public.pedidos
   where id = p_pedido_id
     for update;

  if not found then
    return 'pedido_no_encontrado';
  end if;

  -- 2. Idempotencia. Si el pago ya se procesó, no hacemos nada más.
  if v_pedido.mp_payment_id is not null then
    if v_pedido.mp_payment_id = p_payment_id then
      return 'ya_procesado';
    end if;
  end if;

  if v_pedido.estado in ('pagado', 'pagado_sin_stock', 'entregado') then
    return 'ya_procesado';
  end if;

  -- 3. ¿Ese payment_id ya está usado por otro pedido? Señal de algo raro.
  select id into v_dueno_actual
    from public.pedidos
   where mp_payment_id = p_payment_id
     and id <> p_pedido_id
   limit 1;

  if v_dueno_actual is not null then
    return 'pago_de_otro_pedido';
  end if;

  -- 4. El monto pagado tiene que calzar con el monto del pedido.
  --    Si no calza, NO se marca pagado: queda para revisión manual.
  if p_monto is distinct from v_pedido.total then
    update public.pedidos
       set estado = 'revisar',
           mp_payment_id = p_payment_id,
           notas_internas = coalesce(notas_internas || E'\n', '') ||
             format('Monto pagado %s no coincide con el total del pedido %s (%s).',
                    p_monto, v_pedido.total, now()::text)
     where id = p_pedido_id;
    return 'monto_no_coincide';
  end if;

  -- 5. Descontar el stock de cada ítem. Se ordena por producto_id para que dos
  --    transacciones simultáneas tomen los bloqueos en el mismo orden y no se
  --    puedan trabar entre ellas.
  for v_item in
    select producto_id, sum(cantidad)::integer as cantidad
      from public.pedido_items
     where pedido_id = p_pedido_id
     group by producto_id
     order by producto_id
  loop
    v_ok := public.descontar_stock(v_item.producto_id, v_item.cantidad);
    if not v_ok then
      v_todo_ok := false;
      exit;
    end if;
  end loop;

  -- 6. Si a algo no le alcanzó el stock, se deshace TODO el descuento y el
  --    pedido queda marcado para que Felipe contacte al comprador.
  if not v_todo_ok then
    raise exception using
      errcode = 'P0001',
      message = 'sin_stock';
  end if;

  update public.pedidos
     set estado = 'pagado',
         mp_payment_id = p_payment_id,
         pagado_en = now()
   where id = p_pedido_id;

  return 'pagado';

exception
  when sqlstate 'P0001' then
    -- El rollback del bloque revierte los descuentos parciales de stock.
    -- Registramos el pedido igual: nunca se pierde una venta en silencio.
    update public.pedidos
       set estado = 'pagado_sin_stock',
           mp_payment_id = p_payment_id,
           pagado_en = now(),
           notas_internas = coalesce(notas_internas || E'\n', '') ||
             format('Pago recibido pero sin stock suficiente (%s). Contactar al comprador.',
                    now()::text)
     where id = p_pedido_id;
    return 'pagado_sin_stock';
end;
$$;

comment on function public.confirmar_pago(uuid, text, integer) is
  'Marca un pedido como pagado y descuenta stock en una sola transacción. Idempotente.';


-- ── Devolver stock (por si Felipe cancela un pedido ya pagado) ─────────────
create or replace function public.devolver_stock(p_pedido_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_item record;
begin
  for v_item in
    select producto_id, sum(cantidad)::integer as cantidad
      from public.pedido_items
     where pedido_id = p_pedido_id
     group by producto_id
     order by producto_id
  loop
    update public.productos
       set stock = stock + v_item.cantidad
     where id = v_item.producto_id;
  end loop;
end;
$$;

-- ╔═══════════════════════════════════════════════════════════════╗
-- ║  003_seed.sql                                                 ║
-- ╚═══════════════════════════════════════════════════════════════╝

-- ═══════════════════════════════════════════════════════════════════════════
--  La Casa del Estratega — 003: carga inicial de los 5 productos
--
--  Corre este archivo DESPUÉS de 001 y 002.
--
--  El stock de partida (provisorio) se carga en 006, por componentes.
--
--  Este archivo se puede volver a correr: actualiza nombres y precios, pero
--  NUNCA pisa lo que ya hayas ajustado desde el panel.
--
--  Si tu base todavía tiene los nombres antiguos de los packs, volver a correr
--  este archivo los cambia. Los ids no cambian, y los pedidos ya hechos
--  conservan el nombre con que se vendieron.
-- ═══════════════════════════════════════════════════════════════════════════

-- Desde 006 el stock ya no vive en esta tabla sino en `componentes`
-- (docs/14-inventario-por-componentes.md). Por eso acá no va.
insert into public.productos (id, nombre, precio, activo, orden) values
  ('tradicional', 'Pack Esencial',    15990, true, 1),
  ('cm',          'Pack Portátil',    29990, true, 2),
  ('im',          'Pack Desafío',     39990, true, 3),
  ('gm',          'Pack Completo',    49990, true, 4),
  ('reloj',       'Reloj de ajedrez', 24990, true, 5)
on conflict (id) do update
  set nombre = excluded.nombre,
      precio = excluded.precio,
      orden  = excluded.orden;
      -- activo NO se toca: es de Felipe.

-- Comprobación rápida: deberías ver 5 filas.
-- select id, nombre, precio, activo from public.productos order by orden;

-- ╔═══════════════════════════════════════════════════════════════╗
-- ║  004_campana.sql                                              ║
-- ╚═══════════════════════════════════════════════════════════════╝

-- ═══════════════════════════════════════════════════════════════════════════
--  La Casa del Estratega — 004: campaña de origen del pedido
--
--  Agrega la columna `campana` a `pedidos`: el ángulo del anuncio con que
--  llegó la persona (el parámetro ?c= de la URL, docs/12-rediseno.md §6).
--  Sirve para saber después qué ángulo trajo compras.
--
--  Cómo correr esto:
--    Supabase > tu proyecto > SQL Editor > New query > pegar todo > Run.
--    Va después de 001, 002 y 003.
--
--  Se puede volver a correr sin romper nada (es idempotente). No toca ninguna
--  fila existente: los pedidos antiguos quedan con campana = null.
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.pedidos
  add column if not exists campana text;

-- Mismos valores que acepta el servidor (src/lib/campanas.ts). Si algún día
-- se agrega un ángulo nuevo, hay que sumarlo en los dos lugares.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'pedidos_campana_valida'
  ) then
    alter table public.pedidos add constraint pedidos_campana_valida
      check (campana is null or campana in ('pantalla', 'juntos', 'pensar', 'practico'));
  end if;
end $$;

comment on column public.pedidos.campana is
  'Ángulo del anuncio con que llegó (?c=): pantalla, juntos, pensar o practico. Null si no vino de un anuncio.';

-- Para que PostgREST (la API que usa el sitio) vea la columna nueva al tiro.
notify pgrst, 'reload schema';

-- ── Para mirar qué ángulo vende ────────────────────────────────────────────
-- Copia esto en una consulta nueva cuando quieras ver los números:
--
--   select coalesce(campana, '(sin anuncio)') as campana,
--          count(*)                           as pedidos_pagados,
--          sum(total)                         as total_vendido
--   from public.pedidos
--   where estado in ('pagado', 'entregado')
--   group by 1
--   order by 2 desc;

-- ╔═══════════════════════════════════════════════════════════════╗
-- ║  005_permisos_funciones.sql                                   ║
-- ╚═══════════════════════════════════════════════════════════════╝

-- ═══════════════════════════════════════════════════════════════════
--  005_permisos_funciones.sql
--
--  Defensa en profundidad. Las tres funciones de negocio ya son
--  `security invoker`, así que una llamada anónima chocaría igual
--  contra RLS. Esto cierra la puerta un paso antes: anon y
--  authenticated no pueden ni invocarlas.
--
--  service_role conserva el permiso: es quien las llama de verdad,
--  desde el servidor, en src/lib/supabase.ts.
--
--  Idempotente: se puede correr las veces que sea.
-- ═══════════════════════════════════════════════════════════════════

-- Cada una va condicionada: descontar_stock se elimina en 006 y la firma de
-- confirmar_pago cambia en 007. Así este archivo se puede volver a correr
-- en cualquier momento sin error.
do $$
declare
  v_funcion text;
begin
  foreach v_funcion in array array[
    'public.descontar_stock(text, integer)',
    'public.confirmar_pago(uuid, text, integer)',
    'public.devolver_stock(uuid)'
  ] loop
    if to_regprocedure(v_funcion) is not null then
      execute format('revoke execute on function %s from public, anon, authenticated', v_funcion);
      execute format('grant execute on function %s to service_role', v_funcion);
    end if;
  end loop;
end $$;

-- Comprobación: debería devolver tres filas, todas con `service_role`
-- como único rol con permiso de ejecución.
--
-- select p.proname, coalesce(array_to_string(p.proacl, ', '), 'sin ACL') as permisos
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public'
--    and p.proname in ('descontar_stock','confirmar_pago','devolver_stock');

-- ╔═══════════════════════════════════════════════════════════════╗
-- ║  006_inventario_componentes.sql                               ║
-- ╚═══════════════════════════════════════════════════════════════╝

-- ═══════════════════════════════════════════════════════════════════════════
--  La Casa del Estratega — 006: inventario por componentes
--
--  Qué cambia (docs/14-inventario-por-componentes.md):
--    Antes cada producto tenía su propio stock, como si los 5 packs fueran
--    5 pilas independientes. No lo son: Felipe tiene juegos, bolsos y relojes
--    sueltos y arma cada pack al despachar. Con el modelo viejo la página podía
--    vender más juegos de ajedrez de los que existen.
--
--    Ahora el stock vive en 3 componentes (juego, bolso, reloj) y cada producto
--    es una receta sobre ellos. La disponibilidad de cada pack se calcula.
--
--  Cómo correr esto:
--    Supabase > tu proyecto > SQL Editor > New query > pegar todo > Run.
--    Va después de 001 a 005.
--
--  Se puede volver a correr sin romper nada (es idempotente). Nunca pisa el
--  stock de componentes que Felipe ya haya ajustado desde el panel.
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 1. Tablas nuevas, con RLS activo y sin políticas ───────────────────────

create table if not exists public.componentes (
  id             text        primary key,
  nombre         text        not null,
  stock          integer     not null default 0 check (stock >= 0),
  actualizado_en timestamptz not null default now()
);

comment on table public.componentes is
  'Lo que Felipe tiene físicamente: juegos, bolsos y relojes. Se edita desde el panel.';
comment on column public.componentes.stock is
  'Unidades sueltas. Se descuenta solo cuando el pago queda confirmado (descontar_pedido).';

create table if not exists public.producto_componentes (
  producto_id   text    not null references public.productos(id) on delete cascade,
  componente_id text    not null references public.componentes(id),
  cantidad      integer not null check (cantidad > 0),
  primary key (producto_id, componente_id)
);

comment on table public.producto_componentes is
  'Receta de cada producto: qué componentes lleva y cuántos. Fija, la define esta migración.';

alter table public.componentes          enable row level security;
alter table public.producto_componentes enable row level security;

-- Igual que en 001: si alguien dejó una política abierta, se borra.
do $$
declare pol record;
begin
  for pol in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and tablename in ('componentes', 'producto_componentes')
  loop
    execute format('drop policy %I on %I.%I',
                   pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end $$;

drop trigger if exists componentes_actualizado_en on public.componentes;
create trigger componentes_actualizado_en
  before update on public.componentes
  for each row execute function public.tocar_actualizado_en();


-- ── 2. Los 3 componentes y las 9 filas de receta ───────────────────────────
--
-- ⚠ EL STOCK DE ACÁ ES PROVISORIO. Felipe tiene que contar lo que tiene y
--   corregirlo desde el panel (/admin/pedidos). `do nothing` en el conflicto:
--   volver a correr este archivo jamás pisa un número que él ya ajustó.

insert into public.componentes (id, nombre, stock) values
  ('juego', 'Juego de ajedrez (tablero + piezas)', 20),
  ('bolso', 'Bolso',                               10),
  ('reloj', 'Reloj de ajedrez',                    12)
on conflict (id) do update
  set nombre = excluded.nombre;
  -- stock NO se toca: es de Felipe.

-- Las recetas sí son fijas: se insertan o se corrigen siempre.
insert into public.producto_componentes (producto_id, componente_id, cantidad) values
  ('tradicional', 'juego', 1),
  ('cm',          'juego', 1),
  ('cm',          'bolso', 1),
  ('im',          'juego', 1),
  ('im',          'reloj', 1),
  ('gm',          'juego', 1),
  ('gm',          'bolso', 1),
  ('gm',          'reloj', 1),
  ('reloj',       'reloj', 1)
on conflict (producto_id, componente_id) do update
  set cantidad = excluded.cantidad;

-- Y nada que no esté en la lista de arriba.
delete from public.producto_componentes
 where (producto_id, componente_id) not in (
   values ('tradicional', 'juego'),
          ('cm', 'juego'), ('cm', 'bolso'),
          ('im', 'juego'), ('im', 'reloj'),
          ('gm', 'juego'), ('gm', 'bolso'), ('gm', 'reloj'),
          ('reloj', 'reloj')
 );


-- ── 3. Disponibilidad derivada ─────────────────────────────────────────────
--
-- Cuántas unidades de cada producto se pueden armar con lo que hay. El
-- componente más escaso manda: con 0 bolsos, Portátil y Completo quedan en 0.
--
-- security_invoker: la vista respeta el RLS de las tablas de abajo en vez de
-- correr con los permisos de su dueño. Sin esto, cualquiera con la clave
-- anónima podría leerla por la API aunque las tablas estén cerradas.

create or replace view public.v_disponibilidad
with (security_invoker = true) as
select p.id,
       coalesce(min(c.stock / pc.cantidad), 0)::integer as disponible
  from public.productos p
  join public.producto_componentes pc on pc.producto_id = p.id
  join public.componentes c           on c.id = pc.componente_id
 group by p.id;

comment on view public.v_disponibilidad is
  'Unidades armables de cada producto según el stock de componentes. Solo lectura.';

revoke all    on public.v_disponibilidad from public, anon, authenticated;
grant  select on public.v_disponibilidad to service_role;


-- ── 4. Descuento y devolución por pedido completo ──────────────────────────
--
-- Las dos funciones bloquean las filas de `componentes` en orden de id antes
-- de tocarlas. Con el orden fijo, dos webhooks simultáneos se forman en fila
-- en vez de trabarse entre ellos.

create or replace function public.descontar_pedido(p_pedido_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_sin_receta text;
  v_faltantes  text;
begin
  -- Un pedido sin líneas no tiene nada que descontar: es un error de datos.
  if not exists (select 1 from public.pedido_items where pedido_id = p_pedido_id) then
    raise exception using
      errcode = 'P0001',
      message = 'sin_items',
      detail  = format('El pedido %s no tiene líneas.', p_pedido_id);
  end if;

  -- Un producto sin receta no se puede armar. Mejor fallar que entregar aire.
  select string_agg(distinct pi.producto_id, ', ')
    into v_sin_receta
    from public.pedido_items pi
   where pi.pedido_id = p_pedido_id
     and not exists (select 1 from public.producto_componentes pc
                      where pc.producto_id = pi.producto_id);

  if v_sin_receta is not null then
    raise exception using
      errcode = 'P0001',
      message = 'sin_receta',
      detail  = format('Productos sin receta: %s.', v_sin_receta);
  end if;

  -- 1-3. Bloquear los componentes involucrados, ordenados por id. El ORDER BY
  --      va debajo del FOR UPDATE en el plan, así que las filas se bloquean
  --      en ese orden. Si otra transacción tiene alguna, esperamos acá.
  perform 1
     from public.componentes c
    where c.id in (select pc.componente_id
                     from public.pedido_items pi
                     join public.producto_componentes pc on pc.producto_id = pi.producto_id
                    where pi.pedido_id = p_pedido_id)
    order by c.id
      for update;

  -- 4. Con los bloqueos tomados, el stock que leemos ya no puede cambiar.
  --    Si algún componente no alcanza, se aborta sin tocar nada.
  with demanda as (
    select pc.componente_id, sum(pi.cantidad * pc.cantidad)::integer as necesita
      from public.pedido_items pi
      join public.producto_componentes pc on pc.producto_id = pi.producto_id
     where pi.pedido_id = p_pedido_id
     group by pc.componente_id
  )
  select string_agg(format('%s: necesita %s, hay %s', c.id, d.necesita, c.stock),
                    '; ' order by c.id)
    into v_faltantes
    from demanda d
    join public.componentes c on c.id = d.componente_id
   where c.stock < d.necesita;

  if v_faltantes is not null then
    raise exception using
      errcode = 'P0001',
      message = 'sin_stock',
      detail  = v_faltantes;
  end if;

  -- 5. Todos alcanzan: se descuentan todos, en la misma transacción.
  with demanda as (
    select pc.componente_id, sum(pi.cantidad * pc.cantidad)::integer as necesita
      from public.pedido_items pi
      join public.producto_componentes pc on pc.producto_id = pi.producto_id
     where pi.pedido_id = p_pedido_id
     group by pc.componente_id
  )
  update public.componentes c
     set stock = c.stock - d.necesita
    from demanda d
   where c.id = d.componente_id;
end;
$$;

comment on function public.descontar_pedido(uuid) is
  'Descuenta los componentes de un pedido completo, todo o nada. Lanza P0001 si no alcanza.';


-- devolver_stock: misma firma que antes, ahora devuelve componentes.
create or replace function public.devolver_stock(p_pedido_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform 1
     from public.componentes c
    where c.id in (select pc.componente_id
                     from public.pedido_items pi
                     join public.producto_componentes pc on pc.producto_id = pi.producto_id
                    where pi.pedido_id = p_pedido_id)
    order by c.id
      for update;

  with demanda as (
    select pc.componente_id, sum(pi.cantidad * pc.cantidad)::integer as necesita
      from public.pedido_items pi
      join public.producto_componentes pc on pc.producto_id = pi.producto_id
     where pi.pedido_id = p_pedido_id
     group by pc.componente_id
  )
  update public.componentes c
     set stock = c.stock + d.necesita
    from demanda d
   where c.id = d.componente_id;
end;
$$;

comment on function public.devolver_stock(uuid) is
  'Devuelve al inventario los componentes de un pedido (p. ej. si Felipe lo cancela).';


-- confirmar_pago: idéntica a la de 002 salvo el paso 5, que ahora descuenta el
-- pedido completo con descontar_pedido. Hay que reemplazarla ANTES de borrar
-- descontar_stock, porque la versión vieja la llama.
create or replace function public.confirmar_pago(
  p_pedido_id  uuid,
  p_payment_id text,
  p_monto      integer
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_pedido        public.pedidos%rowtype;
  v_dueno_actual  uuid;
  v_motivo        text;
  v_detalle       text;
begin
  -- 1. Tomar el pedido y bloquear la fila hasta el fin de la transacción.
  select * into v_pedido
    from public.pedidos
   where id = p_pedido_id
     for update;

  if not found then
    return 'pedido_no_encontrado';
  end if;

  -- 2. Idempotencia. Si el pago ya se procesó, no hacemos nada más.
  if v_pedido.mp_payment_id is not null then
    if v_pedido.mp_payment_id = p_payment_id then
      return 'ya_procesado';
    end if;
  end if;

  if v_pedido.estado in ('pagado', 'pagado_sin_stock', 'entregado') then
    return 'ya_procesado';
  end if;

  -- 3. ¿Ese payment_id ya está usado por otro pedido? Señal de algo raro.
  select id into v_dueno_actual
    from public.pedidos
   where mp_payment_id = p_payment_id
     and id <> p_pedido_id
   limit 1;

  if v_dueno_actual is not null then
    return 'pago_de_otro_pedido';
  end if;

  -- 4. El monto pagado tiene que calzar con el monto del pedido.
  --    Si no calza, NO se marca pagado: queda para revisión manual.
  if p_monto is distinct from v_pedido.total then
    update public.pedidos
       set estado = 'revisar',
           mp_payment_id = p_payment_id,
           notas_internas = coalesce(notas_internas || E'\n', '') ||
             format('Monto pagado %s no coincide con el total del pedido %s (%s).',
                    p_monto, v_pedido.total, now()::text)
     where id = p_pedido_id;
    return 'monto_no_coincide';
  end if;

  -- 5. Descontar los componentes del pedido completo, todo o nada.
  --    Si no alcanza, descontar_pedido lanza P0001 y caemos al bloque de abajo.
  perform public.descontar_pedido(p_pedido_id);

  update public.pedidos
     set estado = 'pagado',
         mp_payment_id = p_payment_id,
         pagado_en = now()
   where id = p_pedido_id;

  return 'pagado';

exception
  when sqlstate 'P0001' then
    -- El rollback del bloque deshace cualquier cambio de arriba.
    -- Registramos el pedido igual: nunca se pierde una venta en silencio.
    get stacked diagnostics v_motivo = message_text, v_detalle = pg_exception_detail;
    update public.pedidos
       set estado = 'pagado_sin_stock',
           mp_payment_id = p_payment_id,
           pagado_en = now(),
           notas_internas = coalesce(notas_internas || E'\n', '') ||
             format('Pago recibido pero sin stock suficiente (%s: %s) (%s). Contactar al comprador.',
                    v_motivo, coalesce(v_detalle, ''), now()::text)
     where id = p_pedido_id;
    return 'pagado_sin_stock';
end;
$$;

comment on function public.confirmar_pago(uuid, text, integer) is
  'Marca un pedido como pagado y descuenta sus componentes en una sola transacción. Idempotente.';

-- La función vieja, por producto, ya no la llama nadie.
drop function if exists public.descontar_stock(text, integer);


-- ── 5. Permisos de las funciones (mismo criterio que 005) ──────────────────

revoke execute on function public.descontar_pedido(uuid)              from public, anon, authenticated;
revoke execute on function public.devolver_stock(uuid)                from public, anon, authenticated;
revoke execute on function public.confirmar_pago(uuid, text, integer) from public, anon, authenticated;

grant execute on function public.descontar_pedido(uuid)               to service_role;
grant execute on function public.devolver_stock(uuid)                 to service_role;
grant execute on function public.confirmar_pago(uuid, text, integer)  to service_role;

-- Si 007 ya se corrió, confirmar_pago tiene otra firma (con la pasarela) y la
-- de 3 argumentos que se acaba de crear arriba sobra: usaría columnas que ya
-- no existen. Se borra para que volver a correr este archivo no la reviva.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'pedidos'
                and column_name = 'pago_id') then
    drop function if exists public.confirmar_pago(uuid, text, integer);
  end if;
end $$;


-- ── 6. Al final: productos.stock deja de existir ───────────────────────────
--
-- Nada la referencia ya: ni las funciones de arriba ni el sitio. Se borra
-- para que no quede un número viejo que alguien pueda confundir con el real.

alter table public.productos drop column if exists stock;

comment on table public.productos is
  'Los 5 SKUs. El stock vive en componentes; la disponibilidad, en v_disponibilidad.';

-- Para que PostgREST (la API que usa el sitio) vea las tablas nuevas al tiro.
notify pgrst, 'reload schema';


-- ── Comprobación ───────────────────────────────────────────────────────────
-- Copia esto en una consulta nueva:
--
--   select id, nombre, stock from public.componentes order by id;
--   select * from public.v_disponibilidad order by id;
--
-- Con los números de partida deberías ver:
--   tradicional 20 · cm 10 · im 12 · gm 10 · reloj 12

-- ╔═══════════════════════════════════════════════════════════════╗
-- ║  007_pasarela_generica.sql                                    ║
-- ╚═══════════════════════════════════════════════════════════════╝

-- ═══════════════════════════════════════════════════════════════════════════
--  La Casa del Estratega — 007: columnas de pago sin el nombre de la pasarela
--
--  Qué cambia:
--    El sitio ya no está casado con Mercado Pago: la pasarela es una pieza
--    intercambiable (src/lib/pagos/). La base deja de nombrarla:
--
--      mp_preference_id  →  cobro_id    id del cobro en la pasarela
--      mp_payment_id     →  pago_id     id del pago en la pasarela
--      (nueva)              pasarela    cuál la procesó: 'mercadopago', …
--
--    Los datos se conservan: es un RENAME, no copiar y borrar. Los pedidos que
--    ya tenían algo de Mercado Pago quedan con pasarela = 'mercadopago'.
--
--    La idempotencia del webhook pasa a ser por (pasarela, pago_id): dos
--    pasarelas distintas pueden usar el mismo número de pago.
--
--  Cómo correr esto:
--    Supabase > tu proyecto > SQL Editor > New query > pegar todo > Run.
--    Va después de 001 a 006.
--
--  Se puede volver a correr sin romper nada (es idempotente).
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Renombrar, conservando los datos ────────────────────────────────────
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'pedidos'
                and column_name = 'mp_payment_id')
     and not exists (select 1 from information_schema.columns
                      where table_schema = 'public' and table_name = 'pedidos'
                        and column_name = 'pago_id') then
    alter table public.pedidos rename column mp_payment_id to pago_id;
  end if;

  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'pedidos'
                and column_name = 'mp_preference_id')
     and not exists (select 1 from information_schema.columns
                      where table_schema = 'public' and table_name = 'pedidos'
                        and column_name = 'cobro_id') then
    alter table public.pedidos rename column mp_preference_id to cobro_id;
  end if;
end $$;

-- ── 2. Qué pasarela ────────────────────────────────────────────────────────
alter table public.pedidos add column if not exists pasarela text;

-- Todo lo anterior a esta migración pasó por Mercado Pago.
update public.pedidos
   set pasarela = 'mercadopago'
 where pasarela is null
   and (pago_id is not null or cobro_id is not null);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pedidos_pasarela_valida') then
    alter table public.pedidos add constraint pedidos_pasarela_valida
      check (pasarela is null or pasarela ~ '^[a-z0-9_]{2,30}$');
  end if;

  -- Sin pasarela, un pago_id no identifica nada: la llave es el par.
  if not exists (select 1 from pg_constraint where conname = 'pedidos_pago_con_pasarela') then
    alter table public.pedidos add constraint pedidos_pago_con_pasarela
      check (pago_id is null or pasarela is not null);
  end if;
end $$;

-- ── 3. Idempotencia por (pasarela, pago_id) ────────────────────────────────
drop index if exists public.pedidos_mp_payment_id_unico;
create unique index if not exists pedidos_pago_unico
  on public.pedidos (pasarela, pago_id)
  where pago_id is not null;

comment on column public.pedidos.pasarela is
  'Pasarela que procesó el cobro y el pago (src/lib/pagos/pasarela.ts).';
comment on column public.pedidos.cobro_id is
  'Id del cobro en la pasarela (en Mercado Pago, la preferencia).';
comment on column public.pedidos.pago_id is
  'Id del pago en la pasarela. Único junto con pasarela: un pago no se procesa dos veces.';

-- ── 4. confirmar_pago con la pasarela como parámetro ───────────────────────
--
-- Idéntica a la de 006 salvo que recibe p_pasarela y usa las columnas nuevas.
-- La firma cambia, así que la vieja se borra (si no, quedarían las dos).
drop function if exists public.confirmar_pago(uuid, text, integer);

create or replace function public.confirmar_pago(
  p_pedido_id uuid,
  p_pasarela  text,
  p_pago_id   text,
  p_monto     integer
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_pedido        public.pedidos%rowtype;
  v_dueno_actual  uuid;
  v_motivo        text;
  v_detalle       text;
begin
  if p_pasarela is null or p_pago_id is null then
    -- Código propio, no P0001: ese lo atrapa el bloque de abajo como "sin stock".
    raise exception using
      errcode = '22004',
      message = 'confirmar_pago: falta la pasarela o el id del pago';
  end if;

  -- 1. Tomar el pedido y bloquear la fila hasta el fin de la transacción.
  select * into v_pedido
    from public.pedidos
   where id = p_pedido_id
     for update;

  if not found then
    return 'pedido_no_encontrado';
  end if;

  -- 2. Idempotencia. Si este pago ya se procesó, no hacemos nada más.
  if v_pedido.pago_id is not null
     and v_pedido.pago_id = p_pago_id
     and v_pedido.pasarela is not distinct from p_pasarela then
    return 'ya_procesado';
  end if;

  if v_pedido.estado in ('pagado', 'pagado_sin_stock', 'entregado') then
    return 'ya_procesado';
  end if;

  -- 3. ¿Ese pago ya está usado por otro pedido? Señal de algo raro.
  select id into v_dueno_actual
    from public.pedidos
   where pasarela = p_pasarela
     and pago_id = p_pago_id
     and id <> p_pedido_id
   limit 1;

  if v_dueno_actual is not null then
    return 'pago_de_otro_pedido';
  end if;

  -- 4. El monto pagado tiene que calzar con el monto del pedido.
  --    Si no calza, NO se marca pagado: queda para revisión manual.
  if p_monto is distinct from v_pedido.total then
    update public.pedidos
       set estado = 'revisar',
           pasarela = p_pasarela,
           pago_id = p_pago_id,
           notas_internas = coalesce(notas_internas || E'\n', '') ||
             format('Monto pagado %s no coincide con el total del pedido %s (%s).',
                    p_monto, v_pedido.total, now()::text)
     where id = p_pedido_id;
    return 'monto_no_coincide';
  end if;

  -- 5. Descontar los componentes del pedido completo, todo o nada.
  perform public.descontar_pedido(p_pedido_id);

  update public.pedidos
     set estado = 'pagado',
         pasarela = p_pasarela,
         pago_id = p_pago_id,
         pagado_en = now()
   where id = p_pedido_id;

  return 'pagado';

exception
  when sqlstate 'P0001' then
    -- El rollback del bloque deshace cualquier cambio de arriba.
    -- Registramos el pedido igual: nunca se pierde una venta en silencio.
    get stacked diagnostics v_motivo = message_text, v_detalle = pg_exception_detail;
    update public.pedidos
       set estado = 'pagado_sin_stock',
           pasarela = p_pasarela,
           pago_id = p_pago_id,
           pagado_en = now(),
           notas_internas = coalesce(notas_internas || E'\n', '') ||
             format('Pago recibido pero sin stock suficiente (%s: %s) (%s). Contactar al comprador.',
                    v_motivo, coalesce(v_detalle, ''), now()::text)
     where id = p_pedido_id;
    return 'pagado_sin_stock';
end;
$$;

comment on function public.confirmar_pago(uuid, text, text, integer) is
  'Marca un pedido como pagado y descuenta sus componentes en una sola transacción. Idempotente por (pasarela, pago_id).';

-- ── 5. Permisos (mismo criterio que 005) ───────────────────────────────────
revoke execute on function public.confirmar_pago(uuid, text, text, integer) from public, anon, authenticated;
grant  execute on function public.confirmar_pago(uuid, text, text, integer) to service_role;

notify pgrst, 'reload schema';

-- ── Comprobación ───────────────────────────────────────────────────────────
--   select numero, estado, pasarela, cobro_id, pago_id
--     from public.pedidos order by creado_en desc limit 10;
