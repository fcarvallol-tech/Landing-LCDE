/**
 * Franja de confianza (docs/07 §C.2, recortada en docs/13 §5).
 *
 * Cuatro hechos operativos, sin repetir el precio del despacho: ese vive en
 * la barra de anuncio y en la sección de cobertura, y en ningún otro lugar.
 *
 * El cuarto era "Boleta por correo". Ya no aplica: el comprobante de pago
 * vale como boleta y no se manda otro documento. Lo reemplaza el derecho a
 * retracto de 10 días desde la recepción, que es ley y está en /terminos §7.
 * Es real y le habla directo a quien regala.
 */

const PUNTOS = [
  { titulo: 'Entrega en persona', detalle: 'No un courier.' },
  { titulo: 'Pago con tarjeta', detalle: 'Nunca vemos sus datos.' },
  { titulo: 'Coordinamos por WhatsApp', detalle: 'Dentro de 24 horas.' },
  { titulo: '10 días para arrepentirte', detalle: 'Desde que lo recibes.' },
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
