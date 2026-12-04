import { MEDIDAS } from '@/lib/contenido'

/**
 * Las medidas del juego, en una grilla de cuatro celdas con el número grande
 * (docs/12 §7). La usan el hero de /jugadores y la ficha de cada pack
 * (docs/13 §2). Las medidas salen de MEDIDAS: no se agrega ninguna acá.
 */
export function FichaMedidas({ className = '' }: { className?: string }) {
  return (
    <dl
      className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border-2 border-[var(--color-carbon)] bg-[var(--color-carbon)] sm:grid-cols-4 ${className}`}
    >
      {MEDIDAS.map((m) => (
        <div key={m.valor} className="flex flex-col bg-[var(--color-crema)] px-3 py-2.5">
          <dt className="order-2 text-xs leading-snug text-[var(--color-gris)]">{m.detalle}</dt>
          <dd className="numeros font-[family-name:var(--font-display)] text-[1.0625rem] leading-tight text-[var(--color-carbon)]">
            {m.valor}
          </dd>
        </div>
      ))}
    </dl>
  )
}
