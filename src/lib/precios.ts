import { CATALOGO, type IdProducto } from '@/lib/catalogo'
import { ENVIO_GRATIS_DESDE, tramoDe, type Comuna } from '@/lib/logistica'

/**
 * Cálculo de totales (docs/06-seguridad.md §2).
 *
 * Esta función solo recibe `id` y `cantidad`. No existe forma de pasarle un
 * precio: los precios salen exclusivamente de CATALOGO. El servidor llama a
 * esto y el resultado es el único total que se cobra y se guarda.
 *
 * Se usa también en el cliente para pintar el carrito, pero el número que
 * manda es siempre el que recalcula el servidor.
 *
 * El despacho depende de la comuna (tramos de src/lib/logistica.ts). En el
 * servidor la comuna siempre viene validada contra COMUNAS, así que el costo
 * siempre se conoce. En el navegador, antes de que la persona elija comuna,
 * el costo es `null`: no se inventa uno, la pantalla dice "desde $3.990".
 */

export type LineaCarrito = { id: IdProducto; cantidad: number }

export type LineaCalculada = {
  id: IdProducto
  nombre: string
  precioUnitario: number
  cantidad: number
  total: number
}

export type Totales = {
  lineas: LineaCalculada[]
  /** Suma de productos, antes del despacho. */
  subtotal: number
  /** Costo del despacho. null si todavía no hay comuna: no se inventa. */
  costoEnvio: number | null
  /** Subtotal + despacho. Sin comuna, solo el subtotal (ver `costoEnvio`). */
  total: number
  /**
   * Cuánto falta para el despacho gratis. null si no aplica: sin comuna
   * elegida, o una comuna cuyo tramo no tiene despacho gratis. 0 si ya se
   * alcanzó.
   */
  faltaParaEnvioGratis: number | null
  envioEsGratis: boolean
  /** Cantidad total de unidades. */
  unidades: number
}

/** Costo de despacho a una comuna para un subtotal. null si no hay comuna. */
export function calcularEnvio(subtotal: number, comuna: Comuna | null): number | null {
  if (comuna === null) return null
  const tramo = tramoDe(comuna)
  if (tramo.envioGratisDesde !== null && subtotal >= tramo.envioGratisDesde) return 0
  return tramo.costo
}

/** true si este subtotal alcanza el despacho gratis del tramo que lo tiene. */
export function alcanzaEnvioGratis(subtotal: number): boolean {
  return subtotal >= ENVIO_GRATIS_DESDE
}

export function calcularTotales(
  items: readonly LineaCarrito[],
  comuna: Comuna | null,
): Totales {
  const lineas: LineaCalculada[] = items
    .filter((item) => item.cantidad > 0)
    .map((item) => {
      const producto = CATALOGO[item.id]
      const cantidad = Math.trunc(item.cantidad)
      return {
        id: producto.id,
        nombre: producto.nombre,
        precioUnitario: producto.precio,
        cantidad,
        total: producto.precio * cantidad,
      }
    })

  const subtotal = lineas.reduce((acc, l) => acc + l.total, 0)
  const costoEnvio = lineas.length === 0 ? 0 : calcularEnvio(subtotal, comuna)
  const unidades = lineas.reduce((acc, l) => acc + l.cantidad, 0)
  const umbral = comuna === null ? null : tramoDe(comuna).envioGratisDesde

  return {
    lineas,
    subtotal,
    costoEnvio,
    total: subtotal + (costoEnvio ?? 0),
    faltaParaEnvioGratis: umbral === null ? null : Math.max(0, umbral - subtotal),
    envioEsGratis: lineas.length > 0 && costoEnvio === 0,
    unidades,
  }
}
