import { BENEFICIOS, CIERRE_BENEFICIOS } from '@/lib/contenido'
import { Dama } from '@/components/Piezas'
import { Logo } from '@/components/Logo'

/**
 * Por qué el ajedrez — sección oscura, colapsada (docs/13 §1).
 *
 * Cada beneficio muestra solo un titular corto y una línea. El párrafo
 * completo y la fuente quedan detrás de "ver el estudio", con <details>
 * nativo: accesible y navegable con teclado sin una línea de JavaScript.
 * La fuente sigue ahí, a un toque: es lo que diferencia a esta marca.
 *
 * El cierre honesto queda siempre visible.
 */
export function Beneficios() {
  return (
    <section
      id="beneficios"
      className="grano relative overflow-hidden bg-[var(--color-carbon)] text-[var(--color-crema)]"
    >
      <div
        className="tablero-marca-agua absolute inset-0 text-[var(--color-crema)]"
        aria-hidden="true"
      />

      <div className="contenedor seccion relative z-10">
        <div className="revelar max-w-3xl">
          <p className="eyebrow eyebrow-claro mb-3 flex items-center gap-2.5">
            <Logo fondo="oscuro" tamano={32} className="size-8" />
            Por qué el ajedrez
          </p>
          <h2 className="text-[length:var(--text-h2)] text-[var(--color-crema)]">
            Lo que dice la evidencia. Y lo que no.
          </h2>
        </div>

        <ul className="mt-8 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFICIOS.map((beneficio, i) => (
            <li
              key={beneficio.titulo}
              className="revelar rounded-xl border border-[var(--color-borde-oscuro)] bg-white/[0.04]"
              style={{ transitionDelay: `${Math.min(i, 4) * 60}ms` }}
            >
              <details className="group p-5">
                <summary className="cursor-pointer list-none marker:hidden [&::-webkit-details-marker]:hidden">
                  <h3 className="text-[1.0625rem] leading-tight text-[var(--color-dorado)]">
                    {beneficio.corto}
                  </h3>
                  <span className="mt-1.5 block text-[0.9375rem] leading-snug text-[var(--color-crema)]/85">
                    {beneficio.linea}
                  </span>
                  <span className="mt-3 flex min-h-[32px] w-fit items-center gap-1.5 text-sm font-semibold text-[var(--color-crema)]/70 underline decoration-[var(--color-borde-oscuro)] underline-offset-4 group-hover:text-[var(--color-crema)]">
                    <span className="group-open:hidden">Ver el estudio</span>
                    <span className="hidden group-open:inline">Ocultar el estudio</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-200 group-open:rotate-180"
                    >
                      ↓
                    </span>
                  </span>
                </summary>
                <p className="medida mt-3 text-[0.9375rem] leading-relaxed text-[var(--color-crema)]/85">
                  {beneficio.texto}
                </p>
                <p className="mt-3 border-t border-[var(--color-borde-oscuro)] pt-3 text-xs leading-relaxed text-[var(--color-crema)]/55">
                  Fuente: {beneficio.fuente}
                </p>
              </details>
            </li>
          ))}

          {/* El cierre honesto: es el que convierte, no las cifras. */}
          <li className="revelar flex items-start gap-4 rounded-xl border-l-4 border-[var(--color-dorado)] bg-white/[0.04] p-5 sm:col-span-2 lg:col-span-1">
            <Dama className="hidden h-12 w-auto shrink-0 text-[var(--color-dorado)] sm:block" />
            <p className="leading-relaxed text-balance text-[var(--color-crema)]">
              {CIERRE_BENEFICIOS}
            </p>
          </li>
        </ul>
      </div>
    </section>
  )
}
