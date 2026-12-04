'use client'

import { CATALOGO, PRODUCTOS, type IdProducto } from '@/lib/catalogo'
import { CardProducto } from '@/components/CardProducto'
import { useCarrito } from '@/components/CarritoProvider'

/**
 * Los packs (docs/07 §C.4 y docs/12-rediseno.md §3 y §5).
 *
 * Va inmediatamente después del hero, con una cabecera de una línea: lo que
 * importa es que el borde de las tarjetas asome en la primera pantalla.
 *
 * Celular (bajo 640px): una fila que se desliza con el dedo, con el borde de
 * la tarjeta siguiente asomando para que se entienda que hay más. Scroll
 * nativo con scroll-snap: sin librerías, sin flechas, sin avance automático
 * (docs/13 §7: un carrusel que se mueve solo esconde productos y provoca
 * toques equivocados justo sobre los botones de compra).
 *
 * Tablet y computador: grilla con todas las tarjetas a la vista; desde 1280px,
 * las cinco en una sola fila. Al entrar en
 * pantalla aparecen escalonadas, 120ms entre una y otra (.revelar-tarjeta en
 * globals.css). Con prefers-reduced-motion aparecen de inmediato.
 *
 * La franja de cobertura que iba debajo se eliminó: duplicaba la sección de
 * cobertura (docs/13 §1).
 */
export function Packs({
  titulo = 'Cuatro formas de empezar. Una de seguir.',
  orden,
  etiquetas,
  mostrarEdad = true,
}: {
  titulo?: string
  /** Orden de las cards. Por defecto, el del catálogo. */
  orden?: readonly IdProducto[]
  /** Etiquetas que reemplazan a las del catálogo en esta página. */
  etiquetas?: Partial<Record<IdProducto, string | null>>
  mostrarEdad?: boolean
}) {
  const { stock } = useCarrito()
  const productos = orden ? orden.map((id) => CATALOGO[id]) : PRODUCTOS

  return (
    <section id="packs" className="contenedor pt-5 pb-14 sm:pt-8 sm:pb-20" aria-labelledby="packs-titulo">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="packs-titulo" className="text-[length:var(--text-h3)]">
          {titulo}
        </h2>
        <p className="text-sm text-[var(--color-gris)]">
          Precios finales, IVA incluido.
        </p>
      </div>

      <ul
        className="fila-packs mt-4 sm:grid sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-5 xl:gap-4"
        aria-label="Packs disponibles"
      >
        {productos.map((producto, i) => {
          const info = stock[producto.id]
          return (
            <li
              key={producto.id}
              className="revelar-tarjeta flex"
              style={{ transitionDelay: `${i * 120}ms` }}
            >
              <CardProducto
                producto={producto}
                agotado={info?.agotado ?? false}
                mostrarUltimas={info?.mostrarUltimas ?? false}
                stock={info?.stock ?? 0}
                etiqueta={etiquetas?.[producto.id]}
                mostrarEdad={mostrarEdad}
              />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
