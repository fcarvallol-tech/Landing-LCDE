import type { IdProducto } from './catalogo'

/**
 * Inventario por componentes (docs/14-inventario-por-componentes.md).
 *
 * Felipe no tiene packs armados: tiene juegos, bolsos y relojes sueltos y arma
 * cada pack al despachar. Cada producto es una receta sobre esos tres
 * componentes. Las recetas y el stock viven en Supabase; este módulo solo hace
 * la aritmética, sin acceso a datos, para poder usarla en el servidor (checkout)
 * y en el navegador (vista previa del panel) con la misma regla.
 */

export const IDS_COMPONENTE = ['juego', 'bolso', 'reloj'] as const
export type IdComponente = (typeof IDS_COMPONENTE)[number]

export function esIdComponente(valor: unknown): valor is IdComponente {
  return typeof valor === 'string' && (IDS_COMPONENTE as readonly string[]).includes(valor)
}

/** Cómo se nombra cada componente en un mensaje: [una unidad, varias]. */
export const NOMBRE_COMPONENTE: Record<IdComponente, { singular: string; plural: string }> = {
  juego: { singular: 'juego de ajedrez', plural: 'juegos de ajedrez' },
  bolso: { singular: 'bolso', plural: 'bolsos' },
  reloj: { singular: 'reloj', plural: 'relojes' },
}

/** Una fila de `producto_componentes`. */
export type FilaReceta = {
  producto_id: string
  componente_id: string
  cantidad: number
}

export type StockComponentes = Partial<Record<string, number>>

/**
 * Cuántas unidades de cada producto se pueden armar con el stock dado. Es la
 * misma cuenta que la vista `v_disponibilidad`: manda el componente más escaso.
 * Un producto sin receta da 0.
 */
export function disponibilidadDerivada(
  recetas: readonly FilaReceta[],
  stock: StockComponentes,
): Record<string, number> {
  const resultado: Record<string, number> = {}
  for (const fila of recetas) {
    const hay = Math.max(0, stock[fila.componente_id] ?? 0)
    const alcanza = fila.cantidad > 0 ? Math.floor(hay / fila.cantidad) : 0
    const previo = resultado[fila.producto_id]
    resultado[fila.producto_id] = previo === undefined ? alcanza : Math.min(previo, alcanza)
  }
  return resultado
}

export type FaltanteComponente = {
  id: string
  necesita: number
  hay: number
}

export type EvaluacionCarrito =
  | { ok: true }
  | {
      ok: false
      /** Componentes cuya demanda total supera el stock. */
      componentes: FaltanteComponente[]
      /** Productos que no se pueden vender: desactivados o sin receta. */
      noDisponibles: IdProducto[]
    }

/**
 * ¿Se puede armar el carrito COMPLETO con el stock de componentes?
 *
 * Esta es la regla 1 de docs/14: la demanda se agrega por componente sobre
 * todo el carrito y se compara una sola vez contra el stock. Un carrito con
 * 1 Pack Portátil + 1 Pack Desafío necesita 2 juegos, no "1 y 1". Validar línea por línea
 * deja pasar carritos imposibles.
 */
export function evaluarCarrito(
  items: readonly { id: IdProducto; cantidad: number }[],
  recetas: readonly FilaReceta[],
  stock: StockComponentes,
  activos: ReadonlySet<string>,
): EvaluacionCarrito {
  const recetaDe = new Map<string, FilaReceta[]>()
  for (const fila of recetas) {
    const lista = recetaDe.get(fila.producto_id) ?? []
    lista.push(fila)
    recetaDe.set(fila.producto_id, lista)
  }

  const demanda = new Map<string, number>()
  const noDisponibles: IdProducto[] = []

  for (const item of items) {
    if (item.cantidad <= 0) continue
    const receta = recetaDe.get(item.id)
    // Si no sabemos de qué está hecho, o Felipe lo apagó, no se vende.
    if (!activos.has(item.id) || !receta || receta.length === 0) {
      if (!noDisponibles.includes(item.id)) noDisponibles.push(item.id)
      continue
    }
    for (const fila of receta) {
      demanda.set(
        fila.componente_id,
        (demanda.get(fila.componente_id) ?? 0) + item.cantidad * fila.cantidad,
      )
    }
  }

  const componentes: FaltanteComponente[] = []
  for (const [id, necesita] of [...demanda].sort(([a], [b]) => a.localeCompare(b))) {
    const hay = Math.max(0, stock[id] ?? 0)
    if (hay < necesita) componentes.push({ id, necesita, hay })
  }

  return componentes.length === 0 && noDisponibles.length === 0
    ? { ok: true }
    : { ok: false, componentes, noDisponibles }
}

/** "2 juegos de ajedrez" / "1 bolso". */
export function contarComponente(id: string, n: number): string {
  const nombres = esIdComponente(id)
    ? NOMBRE_COMPONENTE[id]
    : { singular: id, plural: id }
  return `${n} ${n === 1 ? nombres.singular : nombres.plural}`
}
