-- ═══════════════════════════════════════════════════════════════════
-- Revisión post-migración. NO modifica nada: solo lee y reporta.
-- Pegar en Supabase > SQL Editor > New query > Run.
-- ═══════════════════════════════════════════════════════════════════

select 'TABLA' as tipo,
       c.relname as nombre,
       case when c.relrowsecurity then 'RLS activo' else '⚠ RLS APAGADO' end as estado,
       (select count(*)::text || ' políticas'
          from pg_policies p
         where p.schemaname = 'public' and p.tablename = c.relname) as detalle
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r'

union all

select 'FUNCIÓN',
       p.proname,
       case p.prosecdef when true then 'security definer' else 'security invoker' end,
       pg_get_function_identity_arguments(p.oid)
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'

union all

select 'TRIGGER',
       t.tgname,
       c.relname,
       ''
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and not t.tgisinternal

union all

select 'PRODUCTO',
       p.nombre,
       '$' || to_char(p.precio, 'FM999G999'),
       'disponibles ' || coalesce(d.disponible, 0) ||
         case when p.activo then ' · activo' else ' · INACTIVO' end
  from public.productos p
  left join public.v_disponibilidad d on d.id = p.id

union all

select 'VISTA',
       c.relname,
       case when coalesce(c.reloptions::text, '') like '%security_invoker=true%'
            then 'security invoker' else '⚠ SIN security_invoker' end,
       ''
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'v'

union all

select 'COMPONENTE',
       id,
       'stock ' || stock,
       (select string_agg(pc.producto_id, ', ' order by pc.producto_id)
          from public.producto_componentes pc where pc.componente_id = componentes.id)
  from public.componentes

order by 1, 2;
