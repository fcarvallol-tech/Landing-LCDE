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
