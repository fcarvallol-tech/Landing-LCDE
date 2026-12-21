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

revoke execute on function public.confirmar_pago(uuid, text, integer)  from public, anon, authenticated;
revoke execute on function public.devolver_stock(uuid)                 from public, anon, authenticated;

grant execute on function public.confirmar_pago(uuid, text, integer)   to service_role;
grant execute on function public.devolver_stock(uuid)                  to service_role;


-- descontar_stock(text, integer) se elimina en 006. Va condicionada para que
-- este archivo se pueda volver a correr después de 006 sin error.
do $$
begin
  if to_regprocedure('public.descontar_stock(text, integer)') is not null then
    revoke execute on function public.descontar_stock(text, integer) from public, anon, authenticated;
    grant  execute on function public.descontar_stock(text, integer) to service_role;
  end if;
end $$;

-- Comprobación: debería devolver tres filas, todas con `service_role`
-- como único rol con permiso de ejecución.
--
-- select p.proname, coalesce(array_to_string(p.proacl, ', '), 'sin ACL') as permisos
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public'
--    and p.proname in ('descontar_stock','confirmar_pago','devolver_stock');
