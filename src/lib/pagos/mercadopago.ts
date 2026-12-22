import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { configMercadoPago } from '@/lib/env'
import { PASARELAS } from './pasarela'
import type {
  CobroCreado,
  EstadoPagoInterno,
  NotificacionEntrante,
  NotificacionVerificada,
  ProveedorPago,
  SolicitudCobro,
} from './tipos'

/**
 * Mercado Pago — Checkout Pro. Una implementación de ProveedorPago (./tipos.ts).
 *
 * Todo lo que es de Mercado Pago está acá: el formato de la preferencia, la
 * firma `x-signature`, la consulta del pago y sus estados. Nada de esto sabe
 * de stock, correos ni pedidos: eso es nuestro y vive fuera.
 *
 * Se habla con la API REST directamente en vez de usar el SDK: son dos
 * llamadas (crear preferencia y consultar pago) y así no agregamos una
 * dependencia más a la superficie de ataque (docs/06-seguridad.md §9).
 *
 * Contrastado con la documentación oficial vigente:
 *  · POST https://api.mercadopago.com/checkout/preferences
 *    https://www.mercadopago.cl/developers/es/reference/online-payments/checkout-pro/preferences/create-preference/post
 *  · Validación de la firma del webhook
 *    https://www.mercadopago.cl/developers/es/docs/checkout-pro/additional-content/notifications/webhooks
 */

const API = 'https://api.mercadopago.com'

/** Las credenciales, o un error que dice cuál falta. */
function credenciales() {
  const config = configMercadoPago()
  if (!config.ok) throw new Error(`Mercado Pago no está configurado: ${config.problemas.join(', ')}`)
  return config.valores
}

function faltaConfiguracion(): string[] {
  const config = configMercadoPago()
  return config.ok ? [] : config.problemas
}

// ── Crear cobro (preferencia) ────────────────────────────────────────────────

type ItemPreferencia = {
  id: string
  title: string
  quantity: number
  unit_price: number
}

async function crearPreferencia(opciones: SolicitudCobro): Promise<CobroCreado> {
  const { accessToken: MP_ACCESS_TOKEN } = credenciales()

  // El costo de despacho viaja como un ítem más. Es la forma más transparente:
  // la persona ve el desglose completo en la pantalla de Mercado Pago y el
  // total que cobra MP calza exactamente con el total del pedido.
  const items: ItemPreferencia[] = opciones.lineas.map((linea) => ({
    id: linea.id,
    title: linea.nombre,
    quantity: linea.cantidad,
    unit_price: linea.precioUnitario,
  }))
  if (opciones.costoEnvio > 0) {
    items.push({
      id: 'despacho',
      title: 'Despacho a domicilio',
      quantity: 1,
      unit_price: opciones.costoEnvio,
    })
  }

  // Red de seguridad: lo que va a cobrar MP tiene que ser el total del pedido.
  const suma = items.reduce((acc, item) => acc + item.quantity * Math.round(item.unit_price), 0)
  if (suma !== opciones.total) {
    throw new Error(`La preferencia sumaría ${suma} y el pedido es por ${opciones.total}`)
  }

  // El teléfono viene normalizado como +569XXXXXXXX.
  const soloDigitos = opciones.comprador.telefono.replace(/\D/g, '')

  const cuerpo = {
    items: items.map((item) => ({
      id: item.id,
      title: item.title,
      quantity: item.quantity,
      // CLP no tiene decimales: los precios van como enteros.
      unit_price: Math.round(item.unit_price),
      currency_id: 'CLP',
      category_id: 'toys',
    })),
    payer: {
      name: opciones.comprador.nombre.slice(0, 60),
      email: opciones.comprador.email,
      phone: {
        area_code: '56',
        number: soloDigitos.slice(2) || soloDigitos,
      },
    },
    back_urls: {
      success: opciones.urls.exito,
      pending: opciones.urls.pendiente,
      failure: opciones.urls.error,
    },
    auto_return: 'approved',
    notification_url: opciones.urls.notificacion,
    // Es como el webhook encuentra el pedido. Máximo 64 caracteres,
    // solo números, letras, guiones y guiones bajos: un UUID cabe justo.
    external_reference: opciones.pedidoId,
    statement_descriptor: 'CASAESTRATEGA',
    metadata: { numero_pedido: opciones.numeroPedido },
  }

  const respuesta = await fetch(`${API}/checkout/preferences`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
      // Evita que un reintento de red cree dos preferencias para el mismo pedido.
      'X-Idempotency-Key': opciones.pedidoId,
    },
    body: JSON.stringify(cuerpo),
    cache: 'no-store',
  })

  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '')
    throw new Error(
      `Mercado Pago rechazó la preferencia (HTTP ${respuesta.status}): ${detalle.slice(0, 400)}`,
    )
  }

  const datos: unknown = await respuesta.json()
  if (
    typeof datos !== 'object' ||
    datos === null ||
    typeof (datos as { id?: unknown }).id !== 'string' ||
    typeof (datos as { init_point?: unknown }).init_point !== 'string'
  ) {
    throw new Error('Mercado Pago respondió sin init_point')
  }

  // init_point sirve igual en prueba y producción: la documentación dice
  // explícitamente que no se use sandbox_init_point.
  return {
    cobroId: (datos as { id: string }).id,
    urlPago: (datos as { init_point: string }).init_point,
  }
}

// ── Consultar un pago ───────────────────────────────────────────────────────

type PagoMP = {
  id: number
  status: string
  status_detail: string | null
  /** El id de nuestro pedido. */
  external_reference: string | null
  /** Monto realmente aprobado. Es el que se compara con el total del pedido. */
  transaction_amount: number | null
  currency_id: string | null
  live_mode: boolean
}

/**
 * Consulta el estado REAL de un pago (docs/06-seguridad.md §3).
 *
 * El cuerpo de la notificación del webhook nunca se usa como fuente de verdad:
 * solo dice "mira el pago X". Quién dice si está aprobado es esta consulta.
 */
async function obtenerPago(paymentId: string): Promise<PagoMP | null> {
  const { accessToken: MP_ACCESS_TOKEN } = credenciales()

  const respuesta = await fetch(
    `${API}/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
      cache: 'no-store',
    },
  )

  if (respuesta.status === 404) return null
  if (!respuesta.ok) {
    const detalle = await respuesta.text().catch(() => '')
    throw new Error(
      `No se pudo consultar el pago en Mercado Pago (HTTP ${respuesta.status}): ${detalle.slice(0, 300)}`,
    )
  }

  const datos = (await respuesta.json()) as Record<string, unknown>

  return {
    id: Number(datos.id),
    status: String(datos.status ?? ''),
    status_detail: datos.status_detail ? String(datos.status_detail) : null,
    external_reference: datos.external_reference ? String(datos.external_reference) : null,
    transaction_amount:
      typeof datos.transaction_amount === 'number' ? datos.transaction_amount : null,
    currency_id: datos.currency_id ? String(datos.currency_id) : null,
    live_mode: Boolean(datos.live_mode),
  }
}

// ── Validación de la firma del webhook ──────────────────────────────────────

/**
 * Valida la cabecera `x-signature` (docs/06-seguridad.md §3).
 *
 * Procedimiento oficial, tal como lo publica Mercado Pago:
 *
 *  1. La cabecera viene como `ts=1704908010,v1=618c8534...`. Se parte por coma
 *     y se saca `ts` (timestamp en milisegundos) y `v1` (la firma).
 *  2. Se arma el manifiesto con esta plantilla exacta:
 *         id:[data.id_url];request-id:[x-request-id_header];ts:[ts_header];
 *     - `data.id` sale del query param de la URL, no del cuerpo.
 *     - Si `data.id` viene con mayúsculas, se pasa a minúsculas antes de usarlo.
 *     - Si falta `data.id` o `x-request-id`, ese trozo se OMITE del manifiesto
 *       completo (incluyendo su etiqueta), no se deja vacío.
 *  3. HMAC-SHA256 en hexadecimal, con la clave secreta como llave.
 *  4. Se compara con `v1`, en tiempo constante.
 *
 * Devuelve false ante cualquier duda. Firma inválida → 401 sin procesar nada.
 */
function validarFirmaWebhook(opciones: {
  xSignature: string | null
  xRequestId: string | null
  dataId: string | null
  /** Tolerancia de antigüedad de la notificación, en milisegundos. */
  toleranciaMs?: number
}): { valida: boolean; motivo?: string } {
  const { webhookSecret: MP_WEBHOOK_SECRET } = credenciales()
  const { xSignature, xRequestId, dataId } = opciones

  if (!xSignature) return { valida: false, motivo: 'sin cabecera x-signature' }

  // 1. Desarmar la cabecera.
  let ts: string | null = null
  let v1: string | null = null

  for (const parte of xSignature.split(',')) {
    const separador = parte.indexOf('=')
    if (separador < 0) continue
    const clave = parte.slice(0, separador).trim()
    const valor = parte.slice(separador + 1).trim()
    if (clave === 'ts') ts = valor
    else if (clave === 'v1') v1 = valor
  }

  if (!ts || !v1) return { valida: false, motivo: 'x-signature mal formada' }

  // 2. Armar el manifiesto. Los trozos ausentes se omiten enteros.
  const trozos: string[] = []
  if (dataId) trozos.push(`id:${dataId.toLowerCase()};`)
  if (xRequestId) trozos.push(`request-id:${xRequestId};`)
  trozos.push(`ts:${ts};`)
  const manifiesto = trozos.join('')

  // 3. Calcular la contrafirma.
  const calculada = createHmac('sha256', MP_WEBHOOK_SECRET)
    .update(manifiesto)
    .digest('hex')

  // 4. Comparar en tiempo constante.
  const esperado = Buffer.from(calculada, 'utf8')
  const recibido = Buffer.from(v1, 'utf8')

  if (esperado.length !== recibido.length) {
    return { valida: false, motivo: 'firma no coincide' }
  }
  if (!timingSafeEqual(esperado, recibido)) {
    return { valida: false, motivo: 'firma no coincide' }
  }

  // Extra: rechazar notificaciones muy viejas para cortar reenvíos maliciosos.
  const tolerancia = opciones.toleranciaMs ?? 15 * 60 * 1000
  const marca = Number(ts)
  if (Number.isFinite(marca) && tolerancia > 0) {
    // El timestamp viene en milisegundos, pero se ha visto en segundos:
    // se normaliza mirando la magnitud.
    const enMs = marca > 1e12 ? marca : marca * 1000
    if (Math.abs(Date.now() - enMs) > tolerancia) {
      return { valida: false, motivo: 'notificación fuera de plazo' }
    }
  }

  return { valida: true }
}

// ── Notificación entrante ───────────────────────────────────────────────────

/**
 * Firma primero; recién con la firma válida se consulta el pago a la API.
 * El cuerpo de la notificación solo se usa para saber el tipo de evento y,
 * como respaldo, el id: nunca el estado.
 */
async function verificarNotificacion(
  notificacion: NotificacionEntrante,
): Promise<NotificacionVerificada> {
  const { url, headers } = notificacion

  let cuerpo: Record<string, unknown> = {}
  try {
    const leido: unknown = JSON.parse(notificacion.cuerpo || '{}')
    if (leido && typeof leido === 'object') cuerpo = leido as Record<string, unknown>
  } catch {
    cuerpo = {}
  }

  // `data.id` para el manifiesto de la firma sale del query string, según la
  // documentación oficial de Mercado Pago.
  const dataIdUrl = url.searchParams.get('data.id') ?? url.searchParams.get('id')

  // 1. Firma.
  let firma: { valida: boolean; motivo?: string }
  try {
    firma = validarFirmaWebhook({
      xSignature: headers.get('x-signature'),
      xRequestId: headers.get('x-request-id'),
      dataId: dataIdUrl,
    })
  } catch (fallo) {
    // Falta MP_WEBHOOK_SECRET: no podemos validar, así que no se procesa.
    return {
      tipo: 'invalida',
      motivo: `no se pudo validar la firma: ${fallo instanceof Error ? fallo.message : String(fallo)}`,
    }
  }
  if (!firma.valida) return { tipo: 'invalida', motivo: firma.motivo ?? 'firma inválida' }

  // 2. Solo interesan los pagos. El resto se acusa recibo y se ignora, para
  //    que Mercado Pago no reintente eternamente.
  const tipo =
    (typeof cuerpo.type === 'string' ? cuerpo.type : null) ??
    url.searchParams.get('type') ??
    url.searchParams.get('topic')
  if (tipo !== 'payment') return { tipo: 'ignorar', motivo: `evento ${tipo ?? 'sin tipo'}` }

  const datos = cuerpo.data as { id?: unknown } | undefined
  const paymentId = dataIdUrl ?? (datos && datos.id !== undefined ? String(datos.id) : null)
  if (!paymentId) return { tipo: 'ignorar', motivo: 'notificación sin id de pago' }

  // 3. Estado real, desde la API. Si la consulta falla, se lanza: el webhook
  //    responde 500 y Mercado Pago reintenta.
  const pago = await obtenerPago(paymentId)
  if (!pago) return { tipo: 'ignorar', motivo: 'Mercado Pago no conoce ese pago' }
  if (!pago.external_reference) return { tipo: 'ignorar', motivo: 'el pago no trae external_reference' }

  return {
    tipo: 'pago',
    pago: {
      pedidoId: pago.external_reference,
      pagoId: String(pago.id),
      estadoPasarela: pago.status,
      monto: pago.transaction_amount,
      moneda: pago.currency_id,
    },
  }
}

// ── Estados ─────────────────────────────────────────────────────────────────

/**
 * https://www.mercadopago.cl/developers/es/reference/payments/_payments_id/get
 * `refunded`, `charged_back` e `in_mediation` quedan como `otro`: no cambian
 * el pedido solos, Felipe los ve en Mercado Pago.
 */
function traducirEstado(estado: string): EstadoPagoInterno {
  switch (estado) {
    case 'approved':
      return 'pagado'
    case 'pending':
    case 'in_process':
    case 'authorized':
      return 'pendiente'
    case 'rejected':
      return 'rechazado'
    case 'cancelled':
      return 'cancelado'
    default:
      return 'otro'
  }
}

export const mercadoPago: ProveedorPago = {
  id: 'mercadopago',
  nombre: PASARELAS.mercadopago.nombre,
  crearCobro: crearPreferencia,
  verificarNotificacion,
  traducirEstado,
  faltaConfiguracion,
}
