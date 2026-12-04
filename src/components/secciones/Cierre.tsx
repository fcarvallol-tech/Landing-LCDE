import { Rey } from '@/components/Piezas'
import { WA_CONSULTA } from '@/lib/negocio'

/**
 * Cierre (docs/07-copy-y-contenido.md §C.10).
 *
 * Último empujón. Los tres canales de contacto (Instagram, correo, WhatsApp)
 * están en el pie de página, justo debajo, y el Instagram también en la nota
 * del dueño: acá no se repiten (docs/13 §1).
 */
export function Cierre() {
  return (
    <section className="grano relative overflow-hidden bg-[var(--color-carbon)] text-[var(--color-crema)]">
      <div
        className="tablero-marca-agua absolute inset-0 text-[var(--color-crema)]"
        aria-hidden="true"
      />

      <div className="contenedor seccion relative z-10">
        <div className="revelar mx-auto flex max-w-3xl flex-col items-center text-center">
          <Rey className="h-20 w-auto text-[var(--color-dorado)]" />

          <h2 className="mt-6 text-[length:var(--text-h2)] text-[var(--color-crema)]">
            El regalo que va a querer abrir dos veces.
          </h2>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-[var(--color-crema)]/80">
            La primera por la caja. La segunda porque ya aprendió a ganarte.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a href="#packs" className="btn btn-sobre-oscuro text-base">
              Ver los packs
            </a>
            <a
              href={WA_CONSULTA}
              target="_blank"
              rel="noopener noreferrer"
              className="btn min-h-[44px] border-2 border-[var(--color-crema)] text-[var(--color-crema)] hover:bg-[var(--color-crema)] hover:text-[var(--color-carbon)]"
            >
              Escríbenos por WhatsApp 💬
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
