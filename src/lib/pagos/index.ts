import 'server-only'
import { PASARELA_ACTIVA, esIdPasarela, type IdPasarela } from './pasarela'
import { flow } from './flow'
import { mercadoPago } from './mercadopago'
import type { ProveedorPago } from './tipos'

/**
 * Registro de pasarelas (solo servidor).
 *
 * Para agregar una: escribir su archivo (como ./flow.ts o ./mercadopago.ts),
 * sumarla a PASARELAS en ./pasarela.ts y registrarla acá. El checkout, el
 * webhook y la base de datos no cambian. Ver DECISIONES.md §"Flow como pasarela activa".
 *
 * Todas las registradas reciben notificaciones en /api/webhooks/<id>, aunque
 * no sean la activa: así un cambio de pasarela no deja huérfanos los pagos
 * que la anterior todavía tenga en curso.
 */
const REGISTRO: Record<IdPasarela, ProveedorPago> = {
  flow,
  mercadopago: mercadoPago,
}

/** La que crea los cobros nuevos. */
export function pasarelaActiva(): ProveedorPago {
  return REGISTRO[PASARELA_ACTIVA]
}

/** La que corresponde a una URL de notificación, o null si no existe. */
export function pasarelaPorId(id: string): ProveedorPago | null {
  return esIdPasarela(id) ? REGISTRO[id] : null
}

export type * from './tipos'
