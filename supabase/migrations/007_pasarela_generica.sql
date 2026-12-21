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
