/**
 * Catálogo — ÚNICA fuente de verdad de precios (docs/02-catalogo.md).
 *
 * Este archivo se importa desde el servidor para calcular totales. El cliente
 * jamás envía un precio: envía `id` y `cantidad`, y el servidor recalcula.
 * Los datos de este módulo son públicos (nombres, precios) y por eso también
 * se pueden renderizar en el cliente, pero el CÁLCULO del total ocurre solo
 * en el servidor (ver src/lib/precios.ts).
 */

export const IDS_PRODUCTO = ['tradicional', 'cm', 'im', 'gm', 'reloj'] as const
export type IdProducto = (typeof IDS_PRODUCTO)[number]

export type Producto = {
  /** Clave interna: base, recetas, pedidos y nombres de las fotos. No cambia nunca. */
  id: IdProducto
  /**
   * Nombre visible: dice qué permite hacer el pack. Sin títulos de ajedrez
   * (maestro, etc.): quien compra es un papá o una mamá, no un jugador
   * (DECISIONES.md, "Nombres de los packs").
   */
  nombre: string
  /** Lo que va en la URL de la ficha: /comprar/<slug>. */
  slug: string
  /** Bajada corta, para los lugares donde cabe una frase. */
  resumen: string
  /** Qué trae, en una línea corta. Es lo único que dice la card (docs/12 §5). */
  trae: string
  /** Lo que viene dentro, en viñetas. */
  contenido: string[]
  /** Precio final en CLP, IVA incluido, sin decimales. */
  precio: number
  edadMin: number
  /** Orden de aparición en la página. */
  orden: number
  /** Etiqueta destacada, si corresponde. */
  etiqueta?: 'mas-elegido' | 'tope-de-gama'
  /** Texto alternativo de la foto, para accesibilidad. */
  alt: string
}

export const CATALOGO: Record<IdProducto, Producto> = {
  tradicional: {
    id: 'tradicional',
    nombre: 'Pack Esencial',
    slug: 'pack-esencial',
    resumen: 'Todo lo que hace falta para empezar a jugar. Si es su primer ajedrez, parte por acá.',
    trae: 'Tablero y piezas',
    contenido: ['Tablero de ajedrez', 'Juego completo de piezas'],
    precio: 15990,
    edadMin: 5,
    orden: 1,
    alt: 'Pack Esencial: tablero de ajedrez con su juego completo de piezas',
  },
  cm: {
    id: 'cm',
    nombre: 'Pack Portátil',
    slug: 'pack-portatil',
    resumen: 'El juego completo con su bolso, para jugar en la casa, donde los abuelos o de vacaciones.',
    trae: 'Tablero, piezas y bolso',
    contenido: ['Tablero de ajedrez', 'Juego completo de piezas', 'Bolso para transportarlo'],
    precio: 29990,
    edadMin: 6,
    orden: 2,
    etiqueta: 'mas-elegido',
    alt: 'Pack Portátil: juego de ajedrez completo junto a su bolso de transporte',
  },
  im: {
    id: 'im',
    nombre: 'Pack Desafío',
    slug: 'pack-desafio',
    resumen: 'Con reloj, los dos juegan contra el tiempo: el mismo ajedrez, un desafío nuevo. Ideal si ya conoce las reglas.',
    trae: 'Tablero, piezas y reloj',
    contenido: ['Tablero de ajedrez', 'Juego completo de piezas', 'Reloj de ajedrez'],
    precio: 39990,
    edadMin: 8,
    orden: 3,
    alt: 'Pack Desafío: juego de ajedrez completo junto a un reloj de ajedrez',
  },
  gm: {
    id: 'gm',
    nombre: 'Pack Completo',
    slug: 'pack-completo',
    resumen: 'No le falta nada: reloj para ponerle tiempo a la partida y bolso para llevarla donde quieran.',
    trae: 'Tablero, piezas, reloj y bolso',
    contenido: [
      'Tablero de ajedrez',
      'Juego completo de piezas',
      'Reloj de ajedrez',
      'Bolso para transportarlo',
    ],
    precio: 49990,
    edadMin: 8,
    orden: 4,
    etiqueta: 'tope-de-gama',
    alt: 'Pack Completo: juego de ajedrez completo con reloj y bolso de transporte',
  },
  reloj: {
    id: 'reloj',
    nombre: 'Reloj de ajedrez',
    slug: 'reloj-de-ajedrez',
    resumen: 'El mismo reloj del Pack Desafío y el Pack Completo. Buen regalo si en la casa ya hay tablero.',
    trae: 'Reloj de ajedrez en su cajita',
    contenido: ['Reloj de ajedrez', 'Cajita original'],
    precio: 24990,
    edadMin: 8,
    orden: 5,
    alt: 'Reloj de ajedrez presentado en su cajita',
  },
}

/** Lista ordenada, la forma en que se muestra en la página. */
export const PRODUCTOS: Producto[] = IDS_PRODUCTO.map((id) => CATALOGO[id]).sort(
  (a, b) => a.orden - b.orden,
)

export function esIdProducto(valor: unknown): valor is IdProducto {
  return typeof valor === 'string' && (IDS_PRODUCTO as readonly string[]).includes(valor)
}

/** La ficha de un producto. Todo enlace a /comprar sale de acá. */
export function rutaProducto(id: IdProducto): string {
  return `/comprar/${CATALOGO[id].slug}`
}

/** De la URL al id interno. `null` si el slug no es de ningún producto. */
export function idPorSlug(slug: string): IdProducto | null {
  return IDS_PRODUCTO.find((id) => CATALOGO[id].slug === slug) ?? null
}

/** Formato chileno: $29.990. Sin decimales, punto como separador de miles. */
export function formatearPrecio(clp: number): string {
  return '$' + Math.round(clp).toLocaleString('es-CL', { maximumFractionDigits: 0 })
}
