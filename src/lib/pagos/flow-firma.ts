import { createHmac } from 'node:crypto'

/**
 * La firma `s` de Flow (docs/15-flow.md §"Autenticación: la firma s").
 *
 * Vive en su propio archivo, sin importar nada del proyecto, para que el test
 * (flow-firma.test.ts) la pueda ejecutar con `node --test` sin Next ni
 * variables de entorno.
 *
 * Algoritmo, tal como lo publica Flow:
 *   1. Todos los parámetros excepto `s`.
 *   2. Ordenados por NOMBRE, alfabéticamente ascendente.
 *   3. nombre + valor, pegados, sin separadores de ningún tipo.
 *   4. HMAC-SHA256 de esa cadena con la secret key.
 *   5. El digest en hexadecimal es `s`.
 *
 * Los valores se firman tal cual, SIN codificar para URL: la codificación es
 * del transporte (formulario o query string), no de la firma.
 */

export type ParametrosFlow = Record<string, string>

/** Pasos 1 a 3: la cadena que se firma. */
export function cadenaAFirmar(parametros: ParametrosFlow): string {
  return Object.keys(parametros)
    .filter((nombre) => nombre !== 's')
    // Comparación por código de carácter, no localeCompare: el orden no puede
    // depender del idioma del servidor.
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((nombre) => `${nombre}${parametros[nombre]}`)
    .join('')
}

/** Pasos 4 y 5: la firma en hexadecimal. */
export function firmar(parametros: ParametrosFlow, secretKey: string): string {
  return createHmac('sha256', secretKey).update(cadenaAFirmar(parametros), 'utf8').digest('hex')
}

/** Los parámetros con `s` agregado, listos para mandar. */
export function conFirma(parametros: ParametrosFlow, secretKey: string): ParametrosFlow {
  return { ...parametros, s: firmar(parametros, secretKey) }
}
