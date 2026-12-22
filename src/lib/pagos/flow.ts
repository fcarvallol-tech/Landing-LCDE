import 'server-only'
import { configFlow, type EntornoFlow } from '@/lib/env'
import { conFirma, type ParametrosFlow } from './flow-firma'
import { PASARELAS } from './pasarela'
import type {
  CobroCreado,
  EstadoPagoInterno,
  NotificacionEntrante,
  NotificacionVerificada,
  PagoVerificado,
  ProveedorPago,
  SolicitudCobro,
} from './tipos'

/**
 * Flow (flow.cl). Una implementación de ProveedorPago (./tipos.ts).
 *
 * La fuente es docs/15-flow.md, verificado contra la documentación oficial.
 * Lo que ahí figura como NO verificado se programa a la defensiva y queda
 * en la lista de pruebas contra el sandbox (docs/09-verificacion.md):
 *
 *  · El método de payment/getStatus: se usa GET con query string y, si Flow
 *    responde 405, se repite como POST con formulario.
 *  · Cómo vuelve la persona a urlReturn: /pago/retorno/flow acepta GET y POST
 *    y lee el token del cuerpo o del query string (consultarRetorno).
 *
 * Flow no firma sus notificaciones: manda un `token` y nada más. La
 * autenticidad la da consultar ese token a payment/getStatus con NUESTRA
 * firma. Un token inventado no devuelve ningún pago.
 *
 * El token es el único secreto de la notificación: no se escribe en ningún log.
 */

const BASES: Record<EntornoFlow, string> = {
  sandbox: 'https://sandbox.flow.cl/api',
  produccion: 'https://www.flow.cl/api',
}

/** Si Flow no contesta en este plazo, se corta: el webhook responde 500 y Flow reintenta. */
const PLAZO_MS = 15_000

/** Más largo que cualquier token razonable; corta basura antes de llamar a Flow. */
const LARGO_MAXIMO_TOKEN = 512

function credenciales() {
  const config = configFlow()
  if (!config.ok) throw new Error(`Flow no está configurado: ${config.problemas.join(', ')}`)
  return config.valores
}

function faltaConfiguracion(): string[] {
  const config = configFlow()
  return config.ok ? [] : config.problemas
}

// ── Llamadas a la API ───────────────────────────────────────────────────────

class ErrorFlow extends Error {
  readonly status: number
  constructor(mensaje: string, status: number) {
    super(mensaje)
    this.status = status
  }
}

/**
 * Una llamada firmada. Todos los parámetros (más apiKey) entran en la firma.
 * Respuestas: 200 éxito, 400 error de la API, 401 error de negocio; un 401 en
 * todas las llamadas casi siempre es la firma mal calculada (docs/15).
 */
async function llamar(
  metodo: 'GET' | 'POST',
  ruta: string,
  parametros: ParametrosFlow,
  ocultar: string[] = [],
): Promise<Record<string, unknown>> {
  const { apiKey, secretKey, entorno } = credenciales()
  const firmados = new URLSearchParams(conFirma({ ...parametros, apiKey }, secretKey))

  const url = `${BASES[entorno]}/${ruta}`
  const respuesta = await fetch(metodo === 'GET' ? `${url}?${firmados}` : url, {
    method: metodo,
    headers:
      metodo === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : undefined,
    body: metodo === 'POST' ? firmados : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(PLAZO_MS),
  })

  const texto = await respuesta.text().catch(() => '')

  if (!respuesta.ok) {
    let detalle = texto.slice(0, 300)
    for (const secreto of ocultar) detalle = detalle.split(secreto).join('[oculto]')
    const pista = respuesta.status === 401 ? ' (si pasa en todas las llamadas, revisa la firma)' : ''
    throw new ErrorFlow(
      `Flow respondió HTTP ${respuesta.status} en ${ruta}${pista}: ${detalle}`,
      respuesta.status,
    )
  }

  try {
    const datos: unknown = JSON.parse(texto)
    if (datos && typeof datos === 'object') return datos as Record<string, unknown>
  } catch {
    // cae al error de abajo
  }
  throw new ErrorFlow(`Flow respondió algo que no es JSON en ${ruta}`, respuesta.status)
}

// ── Crear cobro: payment/create ─────────────────────────────────────────────

async function crearCobro(cobro: SolicitudCobro): Promise<CobroCreado> {
  // Red de seguridad, igual que en Mercado Pago: lo que se cobra tiene que ser
  // la suma de las líneas más el despacho, en pesos enteros.
  const suma =
    cobro.lineas.reduce((acc, linea) => acc + linea.cantidad * linea.precioUnitario, 0) +
    cobro.costoEnvio
  if (!Number.isInteger(cobro.total) || cobro.total <= 0 || suma !== cobro.total) {
    throw new Error(`El cobro sería por ${cobro.total} y el pedido suma ${suma}`)
  }

  const datos = await llamar('POST', 'payment/create', {
    // Único por pedido: cada intento de compra crea un pedido nuevo, así que
    // nunca se reenvía el mismo commerceOrder. Es la llave con que el webhook
    // encuentra el pedido (getStatus lo devuelve tal cual).
    commerceOrder: cobro.pedidoId,
    // Solo ASCII: así la cadena firmada no depende de cómo se codifiquen
    // tildes o rayas en el formulario.
    subject: `Pedido ${cobro.numeroPedido} - La Casa del Estratega`,
    currency: 'CLP',
    amount: String(cobro.total),
    email: cobro.comprador.email,
    urlConfirmation: cobro.urls.notificacion,
    urlReturn: cobro.urls.retorno,
    // Sin paymentMethod a propósito: así Flow muestra todos los medios activos
    // en la cuenta (Webpay, transferencia, billeteras…). Con él, salta directo
    // a uno solo.
  })

  const { url, token } = datos
  if (typeof url !== 'string' || !url.startsWith('https://') || typeof token !== 'string' || !token) {
    throw new Error('Flow respondió a payment/create sin url o sin token')
  }

  return {
    cobroId: token,
    // La redirección es url + "?token=" + token. La url sola no sirve.
    urlPago: `${url}?token=${encodeURIComponent(token)}`,
  }
}

// ── Consultar un pago: payment/getStatus ────────────────────────────────────

/** El método de getStatus no está verificado (docs/15). Se recuerda el que funcionó. */
let metodoGetStatus: 'GET' | 'POST' = 'GET'

async function consultarEstado(token: string): Promise<Record<string, unknown>> {
  try {
    return await llamar(metodoGetStatus, 'payment/getStatus', { token }, [token])
  } catch (fallo) {
    if (fallo instanceof ErrorFlow && fallo.status === 405 && metodoGetStatus === 'GET') {
      console.warn('[flow] payment/getStatus no acepta GET: se usa POST (anotar en docs/15)')
      metodoGetStatus = 'POST'
      return llamar('POST', 'payment/getStatus', { token }, [token])
    }
    throw fallo
  }
}

/** El token viene en el cuerpo (formulario) o en el query string. */
function leerToken(peticion: NotificacionEntrante): string | null {
  let token: string | null = null
  try {
    token = new URLSearchParams(peticion.cuerpo).get('token')
  } catch {
    token = null
  }
  token = (token ?? peticion.url.searchParams.get('token') ?? '').trim()
  if (!token || token.length > LARGO_MAXIMO_TOKEN) return null
  return token
}

function numero(valor: unknown): number | null {
  const n = typeof valor === 'number' ? valor : typeof valor === 'string' ? Number(valor) : NaN
  return Number.isFinite(n) ? n : null
}

/** El estado de Flow pasado a nuestro formato, o null si no trae a qué pedido pertenece. */
async function pagoDelToken(token: string): Promise<PagoVerificado | null> {
  const estado = await consultarEstado(token)

  const commerceOrder = typeof estado.commerceOrder === 'string' ? estado.commerceOrder : null
  const flowOrder = numero(estado.flowOrder)
  if (!commerceOrder || flowOrder === null) return null

  return {
    pedidoId: commerceOrder,
    // Llave de idempotencia junto con la pasarela (pedidos.pago_id).
    pagoId: String(flowOrder),
    estadoPasarela: String(estado.status ?? ''),
    monto: numero(estado.amount),
    moneda: typeof estado.currency === 'string' ? estado.currency : null,
  }
}

// ── Notificación (urlConfirmation) y retorno (urlReturn) ────────────────────

/**
 * Flow hace POST form-urlencoded con un solo parámetro, `token` (verificado).
 * Sin token no hay nada que consultar: 401. Si la consulta falla, o si faltan
 * las credenciales, se lanza: el webhook responde 500 y Flow reintenta, así
 * que un pago que llega antes de cargar las claves no se pierde.
 */
async function verificarNotificacion(
  notificacion: NotificacionEntrante,
): Promise<NotificacionVerificada> {
  const token = leerToken(notificacion)
  if (!token) return { tipo: 'invalida', motivo: 'notificación sin token' }

  const pago = await pagoDelToken(token)
  if (!pago) return { tipo: 'ignorar', motivo: 'Flow no informó commerceOrder o flowOrder' }

  return { tipo: 'pago', pago }
}

async function consultarRetorno(retorno: NotificacionEntrante): Promise<PagoVerificado | null> {
  const token = leerToken(retorno)
  return token ? pagoDelToken(token) : null
}

// ── Estados ─────────────────────────────────────────────────────────────────

/** 1 pendiente, 2 pagada, 3 rechazada, 4 anulada (docs/15). El resto queda en el log. */
function traducirEstado(estado: string): EstadoPagoInterno {
  switch (estado) {
    case '1':
      return 'pendiente'
    case '2':
      return 'pagado'
    case '3':
      return 'rechazado'
    case '4':
      return 'cancelado'
    default:
      return 'otro'
  }
}

export const flow: ProveedorPago = {
  id: 'flow',
  nombre: PASARELAS.flow.nombre,
  crearCobro,
  verificarNotificacion,
  traducirEstado,
  faltaConfiguracion,
  consultarRetorno,
}
