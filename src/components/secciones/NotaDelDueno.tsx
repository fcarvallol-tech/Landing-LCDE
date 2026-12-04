import { Logo } from '@/components/Logo'
import { NEGOCIO, WA_CONSULTA } from '@/lib/negocio'

/**
 * Nota del dueño + Instagram real (docs/13 §4).
 *
 * Reemplaza a la sección de testimonios, que NO existe: no hay testimonios
 * reales todavía y una reseña inventada en una tienda que cobra con tarjeta
 * es fraude, no un marcador de posición. Acá solo va lo que es verdad y se
 * puede verificar: quién arma y entrega los packs, y la cuenta real de
 * Instagram, enlazada y con su handle visible.
 *
 * Cuando existan testimonios reales, se agrega esa sección aparte.
 */
export function NotaDelDueno() {
  return (
    <section aria-labelledby="nota-titulo" className="contenedor py-12 sm:py-16">
      <div className="revelar mx-auto flex max-w-2xl flex-col gap-5 sm:flex-row sm:items-start sm:gap-7">
        <Logo fondo="claro" tamano={64} className="size-14 shrink-0 sm:size-16" />

        <div>
          <h2 id="nota-titulo" className="solo-lectores">
            Quién está detrás
          </h2>
          <blockquote className="font-[family-name:var(--font-display)] text-[1.25rem] leading-snug text-[var(--color-carbon)] sm:text-[1.375rem]">
            <p>
              “Soy Felipe. Armo cada pack y la entrega la hago yo, en persona. Si algo no te
              queda claro antes de comprar,{' '}
              <a
                href={WA_CONSULTA}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--color-terracota)] underline decoration-2 underline-offset-4"
              >
                escríbeme
              </a>
              .”
            </p>
          </blockquote>
          <p className="mt-3 text-sm text-[var(--color-gris)]">
            — Felipe, {NEGOCIO.nombre}
          </p>

          <a
            href={NEGOCIO.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex min-h-[44px] items-center gap-2.5 rounded-lg border-2 border-[var(--color-carbon)] px-4 text-sm font-semibold text-[var(--color-carbon)] hover:bg-[var(--color-carbon)] hover:text-[var(--color-crema)]"
          >
            <IconoInstagram />
            Síguenos en {NEGOCIO.instagramUsuario}
          </a>
        </div>
      </div>
    </section>
  )
}

function IconoInstagram() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}
