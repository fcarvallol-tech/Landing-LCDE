'use client'

import Image from 'next/image'
import { useCallback, useRef, useState } from 'react'
import { FOTOS_PRODUCTO } from '@/lib/fotos-generadas'
import { FotoProducto } from '@/components/FotoProducto'
import type { Producto } from '@/lib/catalogo'

/**
 * Galería de la ficha de producto (docs/13 §2 y §3).
 *
 * Usa el arreglo COMPLETO de fotos del producto (tradicional.png,
 * tradicional-2.png, …; lo arma scripts/escanear-fotos.mjs). La tarjeta de la
 * grilla sigue mostrando solo la primera.
 *
 * - Sin fotos: la ilustración, igual que en la tarjeta.
 * - Una foto: la foto, y nada más. Ni flechas, ni puntos, ni miniaturas.
 * - Varias: una fila con scroll-snap que se desliza con el dedo, puntos de
 *   posición en el celular y miniaturas desde la tablet. No hay controles que
 *   aparezcan solo con hover (en el celular no existe): todo está a la vista.
 *   Sin flechas: los puntos y las miniaturas ya dicen dónde estás y llevan a
 *   cualquier foto de un toque.
 */
export function GaleriaProducto({ producto }: { producto: Producto }) {
  const fotos = FOTOS_PRODUCTO[producto.id]
  const fila = useRef<HTMLUListElement>(null)
  const [actual, setActual] = useState(0)

  const alDeslizar = useCallback(() => {
    const el = fila.current
    if (!el || el.clientWidth === 0) return
    setActual(Math.round(el.scrollLeft / el.clientWidth))
  }, [])

  function irA(i: number) {
    const el = fila.current
    if (!el) return
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: i * el.clientWidth, behavior: suave ? 'smooth' : 'auto' })
    setActual(i)
  }

  const marco =
    'relative aspect-square overflow-hidden rounded-2xl border-2 border-[var(--color-carbon)] bg-[var(--color-beige)] sombra-block'

  if (fotos.length <= 1) {
    return (
      <div className={marco}>
        {fotos[0] ? (
          <Image
            src={fotos[0]}
            alt={producto.alt}
            fill
            loading="eager"
            fetchPriority="high"
            sizes="(min-width: 1024px) 34rem, 100vw"
            className="object-cover"
          />
        ) : (
          <FotoProducto
            producto={producto}
            sizes="(min-width: 1024px) 34rem, 100vw"
            dorado={producto.etiqueta === 'tope-de-gama'}
            piezaClassName="max-h-64"
          />
        )}
      </div>
    )
  }

  const total = fotos.length

  return (
    <div role="region" aria-roledescription="galería" aria-label={`Fotos de ${producto.nombre}`}>
      <div className={marco}>
        <ul
          ref={fila}
          onScroll={alDeslizar}
          tabIndex={0}
          aria-label="Desliza para ver más fotos"
          className="absolute inset-0 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {fotos.map((src, i) => (
            <li
              key={src}
              className="relative h-full w-full shrink-0 snap-start"
              aria-label={`Foto ${i + 1} de ${total}`}
            >
              <Image
                src={src}
                alt={i === 0 ? producto.alt : `${producto.alt} (foto ${i + 1} de ${total})`}
                fill
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : 'auto'}
                sizes="(min-width: 1024px) 34rem, 100vw"
                className="object-cover"
              />
            </li>
          ))}
        </ul>

        {/* Contador, siempre visible: dice que hay más sin depender del hover. */}
        <p
          className="numeros pointer-events-none absolute top-3 right-3 rounded-md bg-[var(--color-carbon)]/80 px-2 py-0.5 text-xs font-semibold text-[var(--color-crema)]"
          aria-hidden="true"
        >
          {actual + 1} / {total}
        </p>
      </div>

      {/* Celular: puntos de posición. Cada uno es un botón de 44px de alto. */}
      <div className="mt-2 flex justify-center sm:hidden">
        {fotos.map((src, i) => (
          <button
            key={src}
            type="button"
            onClick={() => irA(i)}
            aria-label={`Ver foto ${i + 1} de ${total}`}
            aria-current={i === actual ? 'true' : undefined}
            className="grid size-11 place-items-center"
          >
            <span
              className={`block rounded-full transition-all ${
                i === actual
                  ? 'h-2.5 w-6 bg-[var(--color-terracota)]'
                  : 'size-2.5 bg-[var(--color-beige-borde)]'
              }`}
            />
          </button>
        ))}
      </div>

      {/* Tablet y computador: miniaturas que reemplazan a la foto grande. */}
      <ul className="mt-4 hidden gap-3 sm:flex">
        {fotos.map((src, i) => (
          <li key={src}>
            <button
              type="button"
              onClick={() => irA(i)}
              aria-label={`Ver foto ${i + 1} de ${total}`}
              aria-current={i === actual ? 'true' : undefined}
              className={`relative block size-20 overflow-hidden rounded-lg border-2 bg-[var(--color-beige)] ${
                i === actual
                  ? 'border-[var(--color-terracota)]'
                  : 'border-[var(--color-beige-borde)] hover:border-[var(--color-carbon)]'
              }`}
            >
              <Image src={src} alt="" fill sizes="80px" className="object-cover" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
