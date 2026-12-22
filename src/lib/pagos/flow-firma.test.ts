/**
 * Test de la firma de Flow. Se corre con `npm test` (node --test, sin
 * dependencias: Node quita los tipos solo).
 *
 * El caso conocido es el ejemplo de la documentación oficial de Flow
 * (docs/15-flow.md): con amount, apiKey y currency, la cadena a firmar es
 * "amount5000apiKeyXXXX-XXXX-XXXXcurrencyCLP".
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { cadenaAFirmar, conFirma, firmar } from './flow-firma.ts'

const EJEMPLO = { amount: '5000', apiKey: 'XXXX-XXXX-XXXX', currency: 'CLP' }
const CADENA_DOCUMENTADA = 'amount5000apiKeyXXXX-XXXX-XXXXcurrencyCLP'

test('el ejemplo de la documentación produce la cadena documentada', () => {
  assert.equal(cadenaAFirmar(EJEMPLO), CADENA_DOCUMENTADA)
})

test('el orden es por nombre del parámetro, no por el orden en que se escriben', () => {
  const desordenado = { currency: 'CLP', apiKey: 'XXXX-XXXX-XXXX', amount: '5000' }
  assert.equal(cadenaAFirmar(desordenado), CADENA_DOCUMENTADA)
})

test('`s` nunca entra en la cadena', () => {
  assert.equal(cadenaAFirmar({ ...EJEMPLO, s: 'firma-vieja' }), CADENA_DOCUMENTADA)
})

test('la firma es HMAC-SHA256 en hexadecimal de esa cadena, con la secret key', () => {
  const secreto = 'clave-de-prueba'
  const esperada = createHmac('sha256', secreto).update(CADENA_DOCUMENTADA).digest('hex')
  assert.equal(firmar(EJEMPLO, secreto), esperada)
  assert.match(firmar(EJEMPLO, secreto), /^[0-9a-f]{64}$/)
})

test('conFirma agrega `s` sin tocar el resto', () => {
  const firmados = conFirma(EJEMPLO, 'clave-de-prueba')
  assert.deepEqual({ ...firmados, s: undefined }, { ...EJEMPLO, s: undefined })
  assert.equal(firmados.s, firmar(EJEMPLO, 'clave-de-prueba'))
})

test('mayúsculas: el orden es por código de carácter, igual en cualquier servidor', () => {
  // "Z" (90) va antes que "a" (97). localeCompare las ordenaría al revés.
  assert.equal(cadenaAFirmar({ a: '1', Z: '2' }), 'Z2a1')
})

test('los valores se firman sin codificar para URL', () => {
  const urlReturn = 'https://lacasadelestratega.cl/pago/retorno/flow'
  assert.equal(cadenaAFirmar({ urlReturn }), `urlReturn${urlReturn}`)
})
