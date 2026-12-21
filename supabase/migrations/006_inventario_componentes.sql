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
