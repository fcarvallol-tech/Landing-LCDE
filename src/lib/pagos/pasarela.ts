/**
 * Qué pasarela de pago está activa y cómo se llama (datos públicos).
 *
 * Este archivo NO trae credenciales ni lógica: se puede importar desde el
 * navegador, por ejemplo para el texto "Procesado por …" bajo el botón de
 * pago. La implementación de cada pasarela vive en su propio archivo de esta
 * carpeta y se registra en `index.ts` (solo servidor).
 */

export const PASARELAS = {
  flow: { nombre: 'Flow' },
  mercadopago: { nombre: 'Mercado Pago' },
} as const

export type IdPasarela = keyof typeof PASARELAS

/**
 * La pasarela con la que se crean los cobros nuevos. Las demás de PASARELAS
 * siguen recibiendo sus notificaciones en /api/webhooks/<id>: Mercado Pago
 * queda registrada para confirmar los pagos que tenga en curso.
 */
export const PASARELA_ACTIVA: IdPasarela = 'flow'

export const NOMBRE_PASARELA_ACTIVA: string = PASARELAS[PASARELA_ACTIVA].nombre

export function esIdPasarela(valor: unknown): valor is IdPasarela {
  return typeof valor === 'string' && Object.hasOwn(PASARELAS, valor)
}
