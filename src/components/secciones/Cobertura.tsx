import { formatearPrecio } from '@/lib/catalogo'
import { COMUNAS, TEXTO_COBERTURA, TEXTO_PLAZO, TRAMOS, nombreVisibleComuna } from '@/lib/logistica'
import { WA_FUERA_DE_COBERTURA } from '@/lib/negocio'
import { Torre } from '@/components/Piezas'

/**
 * Cobertura y despacho (docs/04-logistica.md, docs/13 §1).
 *
 * Es uno de los DOS únicos lugares de la página donde se habla de despacho
 * (el otro es la barra de anuncio). Acá va todo junto: las comunas, agrupadas
 * por tramo con su tarifa, y el plazo. Todo sale de TRAMOS (logistica.ts).
 *
 * Arriba, una marquesina lenta con las comunas (docs/13 §4b): decora e
 * informa. Es solo decorativa para lectores de pantalla (aria-hidden): la
 * lista accesible y estática es la de abajo, que se lee entera sin esperar a
 * que nada se mueva. Se pausa al pasar el mouse y queda quieta con
 * prefers-reduced-motion.
 */
export function Cobertura() {
  return (
    <section id="despacho" aria-labelledby="despacho-titulo">
      <Marquesina />

      <div className="contenedor seccion">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
          <div className="revelar">
            <p className="eyebrow mb-3">Cobertura</p>
            <h2 id="despacho-titulo" className="mb-6 text-[length:var(--text-h2)]">
              {COMUNAS.length} comunas de Santiago, en tres tramos.
            </h2>
            <p className="medida mb-6 leading-relaxed">{TEXTO_COBERTURA}</p>
            <div className="flex flex-col gap-5">
              {TRAMOS.map((tramo) => (
                <div key={tramo.id}>
                  <h3 className="mb-2 text-base font-semibold text-[var(--color-carbon)]">
                    {tramo.zona}
                  </h3>
                  <ul className="flex flex-wrap gap-2">
                    {[...tramo.comunas]
                      .sort((a, b) => a.localeCompare(b, 'es'))
                      .map((comuna) => (
                        <li
                          key={comuna}
                          className="rounded-lg border border-[var(--color-carbon)] bg-[var(--color-beige)] px-3 py-1.5 text-sm font-semibold text-[var(--color-carbon)]"
                        >
                          {nombreVisibleComuna(comuna)}
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>

            <p className="mt-5 text-sm">
              <a
                href={WA_FUERA_DE_COBERTURA}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--color-terracota)] underline underline-offset-2"
              >
                ¿Estás en otra comuna? Escríbenos.
              </a>
            </p>
          </div>

          <div className="revelar">
            <dl className="rounded-xl border-2 border-[var(--color-carbon)] bg-white p-6 text-[0.9375rem] sombra-block">
              {TRAMOS.map((tramo) => (
                <div
                  key={tramo.id}
                  className="flex items-baseline justify-between gap-4 border-b border-[var(--color-beige-borde)] py-3 first:pt-0"
                >
                  <dt>
                    {tramo.zona}
                    {tramo.envioGratisDesde !== null && (
                      <span className="block text-sm text-[var(--color-exito)]">
                        Gratis desde {formatearPrecio(tramo.envioGratisDesde)}
                      </span>
                    )}
                  </dt>
                  <dd className="precio font-bold text-[var(--color-carbon)]">
                    {formatearPrecio(tramo.costo)}
                  </dd>
                </div>
              ))}
              <div className="pt-3">
                <dt className="font-semibold text-[var(--color-carbon)]">Cuándo llega</dt>
                <dd className="mt-1 leading-relaxed">{TEXTO_PLAZO}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  )
}

/**
 * Las comunas en una cinta que avanza lenta. El contenido va dos veces para
 * que el bucle no tenga salto: la animación mueve la cinta exactamente la
 * mitad de su ancho (ver .marquesina en globals.css).
 */
function Marquesina() {
  const vuelta = COMUNAS.map((comuna) => (
    <span key={comuna} className="flex items-center gap-6 pr-6">
      <span>{comuna}</span>
      <Torre className="h-4 w-auto text-[var(--color-crema)]/60" />
    </span>
  ))

  return (
    <div
      className="marquesina overflow-hidden border-y-2 border-[var(--color-carbon)] bg-[var(--color-terracota)] py-3 font-[family-name:var(--font-display)] text-[1.0625rem] tracking-wide whitespace-nowrap text-[var(--color-crema)] sm:text-lg"
      aria-hidden="true"
    >
      <div className="marquesina-cinta flex w-max">
        <div className="flex">{vuelta}</div>
        <div className="flex">{vuelta}</div>
      </div>
    </div>
  )
}
