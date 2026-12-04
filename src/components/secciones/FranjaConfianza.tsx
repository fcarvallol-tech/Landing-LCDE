/**
 * Franja de confianza (docs/07 §C.2, recortada en docs/13 §5).
 *
 * Cuatro hechos operativos, sin repetir el precio del despacho: ese vive en
 * la barra de anuncio y en la sección de cobertura, y en ningún otro lugar.
 */

const PUNTOS = [
  { titulo: 'Entrega en persona', detalle: 'No un courier.' },
  { titulo: 'Pago con Mercado Pago', detalle: 'No vemos tu tarjeta.' },
  { titulo: 'Coordinamos por WhatsApp', detalle: 'Dentro de 24 horas.' },
  { titulo: 'Boleta por correo', detalle: 'Con la confirmación.' },
]

export function FranjaConfianza() {
  return (
    <section
      aria-label="Lo que incluye tu compra"
      className="border-y-2 border-[var(--color-carbon)] bg-[var(--color-beige)]"
    >
      <div className="contenedor">
        <ul className="grid grid-cols-2 lg:grid-cols-4">
          {PUNTOS.map((punto, i) => (
            <li
              key={punto.titulo}
              className={`flex flex-col gap-0.5 py-4 pr-3 sm:px-5 ${
                i % 2 === 1 ? 'border-l border-[var(--color-beige-borde)] pl-3' : ''
              } ${i > 1 ? 'border-t border-[var(--color-beige-borde)] lg:border-t-0' : ''} ${
                i === 2 ? 'lg:border-l' : ''
              }`}
            >
              <p className="text-sm leading-snug font-semibold text-[var(--color-carbon)]">
                {punto.titulo}
              </p>
              <p className="text-[0.8125rem] leading-snug text-[var(--color-gris)]">
                {punto.detalle}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
