'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useCarrito } from '@/components/CarritoProvider'
import { Logo } from '@/components/Logo'
import { IconoBolsa, IconoWhatsApp } from '@/components/Iconos'
import { NEGOCIO, WA_CONSULTA } from '@/lib/negocio'

/**
 * Encabezado (docs/12-rediseno.md §1).
 *
 * Logo al centro, como en deathwishcoffee.com. A la izquierda dos enlaces; a
 * la derecha el carrito y WhatsApp, como íconos. En móvil solo el logo y los
 * dos íconos.
 *
 * El carrito es un ícono discreto con un contador que aparece solo cuando hay
 * algo adentro: para una visita nueva el carrito siempre está vacío y no puede
 * ser lo más llamativo de la pantalla.
 *
 * Es lo único sticky de la página (docs/10).
 *
 * `sobreOscuro` (solo la portada, docs/13 §8): el encabezado no tiene fondo
 * propio y flota encima del hero, que sube por debajo de él gracias a un
 * margen inferior negativo igual a su alto. Logo de fondo oscuro, enlaces e
 * íconos en crema. Pasados 80px de scroll se vuelve sólido (carbón con
 * desenfoque), porque más abajo hay secciones crema donde el texto crema no
 * se leería. El cambio es una transición de fondo que la regla global de
 * prefers-reduced-motion deja instantánea.
 */

/** Scroll (px) desde el que el encabezado sobre oscuro se vuelve sólido. */
const UMBRAL_SOLIDO = 80

export type EnlaceEncabezado = { href: string; texto: string }

export function Encabezado({
  enlaces,
  inicio = '/',
  sobreOscuro = false,
}: {
  /** Los dos enlaces de la izquierda. Cada página decide a dónde llevan. */
  enlaces: EnlaceEncabezado[]
  /** A dónde lleva el logo. En la portada, al ancla del hero. */
  inicio?: string
  /** Transparente sobre el hero oscuro, sólido al hacer scroll. */
  sobreOscuro?: boolean
}) {
  const { totales, abrir } = useCarrito()
  const unidades = totales.unidades
  const [solido, setSolido] = useState(false)

  useEffect(() => {
    if (!sobreOscuro) return
    let pendiente = false
    const revisar = () => {
      pendiente = false
      setSolido(window.scrollY > UMBRAL_SOLIDO)
    }
    const alHacerScroll = () => {
      if (pendiente) return
      pendiente = true
      requestAnimationFrame(revisar)
    }
    revisar()
    window.addEventListener('scroll', alHacerScroll, { passive: true })
    return () => window.removeEventListener('scroll', alHacerScroll)
  }, [sobreOscuro])

  const claseHeader = sobreOscuro
    ? `sticky top-0 z-40 -mb-14 text-[var(--color-crema)] transition-[background-color,box-shadow,backdrop-filter] duration-300 ease-out motion-reduce:transition-none md:-mb-16 ${
        solido
          ? 'bg-[var(--color-carbon)]/95 shadow-[0_1px_0_var(--color-borde-oscuro)] backdrop-blur-md'
          : 'bg-transparent'
      }`
    : 'sticky top-0 z-40 border-b border-[var(--color-beige-borde)] bg-[var(--color-crema)]/95 backdrop-blur-sm'
  const claseEnlace = sobreOscuro
    ? 'py-2 hover:text-[var(--color-dorado)] hover:underline hover:underline-offset-4'
    : 'py-2 hover:text-[var(--color-terracota)] hover:underline hover:underline-offset-4'
  const claseIcono = sobreOscuro
    ? 'relative grid size-11 place-items-center rounded-lg text-[var(--color-crema)] hover:bg-white/10'
    : 'relative grid size-11 place-items-center rounded-lg text-[var(--color-carbon)] hover:bg-[var(--color-beige)]'

  return (
    <header className={claseHeader} data-estado={sobreOscuro ? (solido ? 'solido' : 'transparente') : undefined}>
      <div className="contenedor grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-4 md:h-16">
        <nav className="hidden items-center gap-7 text-sm font-medium md:flex" aria-label="Secciones">
          {enlaces.map((enlace) => (
            <Link
              key={enlace.href}
              href={enlace.href}
              className={claseEnlace}
            >
              {enlace.texto}
            </Link>
          ))}
        </nav>
        {/* En móvil la columna izquierda queda vacía: mantiene el logo centrado. */}
        <span className="md:hidden" aria-hidden="true" />

        <Link
          href={inicio}
          className="grid place-items-center rounded-full"
          aria-label={`${NEGOCIO.nombre}, ir al inicio`}
        >
          <Logo fondo={sobreOscuro ? 'oscuro' : 'claro'} tamano={40} prioridad className="size-8 md:size-10" />
        </Link>

        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={abrir}
            className={claseIcono}
            aria-label={
              unidades > 0
                ? `Abrir el carrito, ${unidades} ${unidades === 1 ? 'producto' : 'productos'}`
                : 'Abrir el carrito, está vacío'
            }
          >
            <IconoBolsa className="size-6" />
            {unidades > 0 && (
              <span
                className="numeros absolute top-1 right-0.5 grid min-w-[18px] place-items-center rounded-full bg-[var(--color-terracota)] px-1 text-[10px] leading-[18px] font-bold text-[var(--color-crema)]"
                aria-hidden="true"
              >
                {unidades}
              </span>
            )}
          </button>

          <a
            href={WA_CONSULTA}
            target="_blank"
            rel="noopener noreferrer"
            className={claseIcono}
            aria-label="Escríbenos por WhatsApp (se abre en otra pestaña)"
          >
            <IconoWhatsApp className="size-6" />
          </a>
        </div>
      </div>
    </header>
  )
}
