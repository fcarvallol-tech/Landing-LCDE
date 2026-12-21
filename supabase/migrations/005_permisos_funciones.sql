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
