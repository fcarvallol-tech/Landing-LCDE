import { formatearPrecio } from '@/lib/catalogo'
import { COSTO_ENVIO_DESDE } from '@/lib/logistica'
import type { Totales } from '@/lib/precios'

/**
 * El valor del despacho en los resúmenes de compra (carrito, pantalla de
 * compra y formulario). Un solo lugar para las tres situaciones:
 *  - gratis;
 *  - el costo exacto, cuando ya hay comuna;
 *  - "desde $3.990" cuando todavía no hay comuna: no se inventa un costo.
 */
export function ValorDespacho({ totales }: { totales: Totales }) {
  if (totales.envioEsGratis) {
    return <span className="text-[var(--color-exito)]">Gratis</span>
  }
  if (totales.costoEnvio === null) {
    return (
      <span className="font-normal text-[var(--color-gris)]">
        desde {formatearPrecio(COSTO_ENVIO_DESDE)}
      </span>
    )
  }
  return <>{formatearPrecio(totales.costoEnvio)}</>
}

/** Etiqueta del total: sin comuna, el total todavía no incluye el despacho. */
export function etiquetaTotal(totales: Totales): string {
  return totales.costoEnvio === null ? 'Total sin despacho' : 'Total'
}
