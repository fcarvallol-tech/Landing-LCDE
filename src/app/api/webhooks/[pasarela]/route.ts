import { NextResponse, type NextRequest } from 'next/server'
import { pasarelaPorId } from '@/lib/pagos'
import {
  confirmarPago,
  marcarEstado,
  obtenerPedido,
  type ResultadoConfirmacion,
} from '@/lib/datos'
import { correoAlAdmin, correoAlComprador } from '@/lib/correo'
import { ipDe, verificarLimite } from '@/lib/limite'

/**
 * POST /api/webhooks/<pasarela>   (/api/webhooks/flow, y /api/webhooks/mercadopago
 *                                  para los pagos de MP que sigan en curso)
 *
 * Cadena de confianza (docs/05 §6 y docs/06 §3):
 *
 *   1. La pasarela verifica que la notificación sea auténtica y consulta el
 *      estado REAL del pago en su API (src/lib/pagos/<pasarela>.ts). Inválida
 *      → 401 y no se procesa nada. El cuerpo nunca es fuente de verdad.
 *   2. La pasarela traduce su estado a uno nuestro.
 *   3. Desde acá todo es nuestro y no depende de la pasarela: la confirmación
 *      ocurre dentro de una transacción de Postgres que es idempotente,
 *      compara el monto y descuenta el stock de forma atómica.
 *   4. Se responde 200 rápido. Los correos no bloquean la respuesta.
 *
 * Las pasarelas reintentan si no reciben el 200 a tiempo (Mercado Pago espera
 * 22 segundos y reintenta cada 15 minutos). Por eso lo lento va al final.
 *
 * Este endpoint queda fuera del proxy de autenticación (tiene que poder
 * llamarlo la pasarela), pero sí tiene rate limiting.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Holgado: las pasarelas reintentan legítimamente, no hay que bloquearlas. */
const MAX_LLAMADAS = 120
const VENTANA_MS = 60 * 1000

type Contexto = { params: Promise<{ pasarela: string }> }

export async function POST(peticion: NextRequest, contexto: Contexto) {
  const ip = ipDe(peticion.headers)
  const limite = verificarLimite(`webhook:${ip}`, MAX_LLAMADAS, VENTANA_MS)
  if (!limite.permitido) {
    return new NextResponse(null, {
      status: 429,
      headers: { 'Retry-After': String(limite.reintentarEn) },
    })
  }

  const pasarela = pasarelaPorId((await contexto.params).pasarela)
  if (!pasarela) return new NextResponse(null, { status: 404 })

  // ── 1. Autenticidad y estado real (código de la pasarela) ─────────────────
  let verificacion
  try {
    verificacion = await pasarela.verificarNotificacion({
      url: new URL(peticion.url),
      headers: peticion.headers,
      cuerpo: await peticion.text().catch(() => ''),
    })
  } catch (fallo) {
    // La consulta a la API de la pasarela falló. 500 para que reintente: el
    // problema es de este lado, no de la notificación.
    console.error(`[webhook ${pasarela.id}] falló la verificación:`, mensajeDe(fallo))
    return new NextResponse(null, { status: 500 })
  }

  if (verificacion.tipo === 'invalida') {
    console.warn(`[webhook ${pasarela.id}] rechazada: ${verificacion.motivo}`)
    return new NextResponse(null, { status: 401 })
  }

  if (verificacion.tipo === 'ignorar') {
    // Auténtica pero sin nada que hacer: 200 para cortar los reintentos.
    if (verificacion.motivo) console.info(`[webhook ${pasarela.id}] ignorada: ${verificacion.motivo}`)
    return NextResponse.json({ recibido: true }, { status: 200 })
  }

  const { pago } = verificacion
  const pedidoId = pago.pedidoId

  // ── 2. Traducir el estado ─────────────────────────────────────────────────
  const estado = pasarela.traducirEstado(pago.estadoPasarela)

  // ── 3. Aplicar el estado: desde acá todo es nuestro ───────────────────────
  if (estado !== 'pagado') {
    // Rechazado o cancelado: se marca el pedido y se cierra. Un pedido ya
    // pagado nunca se degrada (la consulta filtra por estado 'pendiente').
    if (estado === 'rechazado' || estado === 'cancelado') {
      try {
        await marcarEstado(pedidoId, estado)
      } catch (fallo) {
        console.error(`[webhook ${pasarela.id}] no se pudo marcar el pedido:`, mensajeDe(fallo))
      }
    } else if (estado === 'otro') {
      // Devoluciones, contracargos… no cambian el pedido solos.
      console.warn(
        `[webhook ${pasarela.id}] estado "${pago.estadoPasarela}" sin acción automática.`,
      )
    }
    // 'pendiente': no se hace nada, ya llegará el aviso final.
    return NextResponse.json({ recibido: true }, { status: 200 })
  }

  // La moneda tiene que ser CLP. Si no lo es, algo está muy mal: no se toca
  // el stock y se avisa.
  if (pago.moneda && pago.moneda !== 'CLP') {
    console.error(`[webhook ${pasarela.id}] moneda inesperada: ${pago.moneda}`)
    return NextResponse.json({ recibido: true }, { status: 200 })
  }

  const montoPagado = Math.round(pago.monto ?? 0)

  let resultado: ResultadoConfirmacion
  try {
    resultado = await confirmarPago(pedidoId, pasarela.id, pago.pagoId, montoPagado)
  } catch (fallo) {
    console.error(`[webhook ${pasarela.id}] falló la confirmación del pago:`, mensajeDe(fallo))
    return new NextResponse(null, { status: 500 })
  }

  // Webhook repetido: las pasarelas reintentan y esto es lo esperado.
  // El stock ya se descontó exactamente una vez.
  if (resultado === 'ya_procesado') {
    return NextResponse.json({ recibido: true, estado: resultado }, { status: 200 })
  }

  if (resultado === 'pedido_no_encontrado' || resultado === 'pago_de_otro_pedido') {
    console.error(`[webhook ${pasarela.id}] no se pudo asociar el pago: ${resultado}`)
    return NextResponse.json({ recibido: true, estado: resultado }, { status: 200 })
  }

  // ── 4. Correos: después de responder, sin bloquear ────────────────────────
  // `waitUntil` no está garantizado en todos los entornos, así que se dispara
  // la promesa y se responde igual. Un correo que falla no puede hacer que la
  // pasarela crea que el pago no se registró.
  void notificar(pedidoId, resultado).catch((fallo) => {
    console.error(`[webhook ${pasarela.id}] fallaron los correos:`, mensajeDe(fallo))
  })

  return NextResponse.json({ recibido: true, estado: resultado }, { status: 200 })
}

async function notificar(pedidoId: string, resultado: ResultadoConfirmacion) {
  const pedido = await obtenerPedido(pedidoId)
  if (!pedido) return

  if (resultado === 'pagado') {
    await Promise.allSettled([correoAlComprador(pedido), correoAlAdmin(pedido)])
    return
  }

  if (resultado === 'pagado_sin_stock') {
    // El pago entró pero no hay producto. Nunca se pierde en silencio:
    // le avisamos a Felipe para que contacte y devuelva (docs/02 §6).
    await correoAlAdmin(
      pedido,
      'PAGO RECIBIDO SIN STOCK. Hay que contactar al comprador y devolver el dinero o coordinar una alternativa.',
    )
    return
  }

  if (resultado === 'monto_no_coincide') {
    await correoAlAdmin(
      pedido,
      'EL MONTO PAGADO NO COINCIDE con el total del pedido. Quedó en estado "revisar" y NO se descontó stock. Revísalo antes de entregar.',
    )
  }
}

function mensajeDe(fallo: unknown): string {
  return fallo instanceof Error ? fallo.message : String(fallo)
}

/** Algunas pasarelas verifican la URL con un GET. Que no dé 404. */
export async function GET(_peticion: NextRequest, contexto: Contexto) {
  const pasarela = pasarelaPorId((await contexto.params).pasarela)
  return pasarela
    ? NextResponse.json({ ok: true }, { status: 200 })
    : new NextResponse(null, { status: 404 })
}
