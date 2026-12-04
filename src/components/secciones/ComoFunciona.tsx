/**
 * Cómo funciona (docs/07 §C.5, recortado en docs/13 §1): una línea por paso.
 *
 * Acá los números 01/02/03 sí significan algo: es una secuencia real y el orden
 * es información que la persona necesita. No son decoración.
 *
 * Va sobre carbón para alternar el ritmo de fondos (docs/13 §4b).
 */

const PASOS = [
  { numero: '01', titulo: 'Eliges tu pack', texto: 'Cinco opciones, nada más.' },
  {
    numero: '02',
    titulo: 'Pagas con Mercado Pago',
    texto: 'Débito o crédito. Tu tarjeta nunca pasa por nosotros.',
  },
  {
    numero: '03',
    titulo: 'Te lo llevamos',
    texto: 'Coordinamos por WhatsApp y lo entregamos en persona.',
  },
]

export function ComoFunciona() {
  return (
    <section className="bg-[var(--color-carbon)] text-[var(--color-crema)]">
      <div className="contenedor py-12 sm:py-16">
        <h2 className="revelar text-[length:var(--text-h3)] text-[var(--color-crema)]">
          Cómo funciona
        </h2>

        <ol className="mt-6 grid gap-5 md:grid-cols-3 md:gap-8">
          {PASOS.map((paso, i) => (
            <li
              key={paso.numero}
              className="revelar flex items-baseline gap-4 border-t border-[var(--color-borde-oscuro)] pt-4"
              style={{ transitionDelay: `${i * 80}ms` }}
            >
              <span
                className="font-[family-name:var(--font-display)] text-3xl leading-none text-[var(--color-dorado)]"
                aria-hidden="true"
              >
                {paso.numero}
              </span>
              <p className="text-[0.9375rem] leading-snug text-[var(--color-crema)]/80">
                <strong className="block font-[family-name:var(--font-display)] text-base font-normal text-[var(--color-crema)]">
                  {paso.titulo}
                </strong>
                {paso.texto}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
