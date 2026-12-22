import { NextResponse, type NextRequest } from 'next/server'
import { pasarelaPorId } from '@/lib/pagos'
import { ipDe, verificarLimite } from '@/lib/limite'
import { SITIO_URL } from '@/lib/sitio'

/**
 * /pago/retorno/<pasarela> — adonde la pasarela devuelve a la persona después
 * de pagar, cuando la devuelve a UNA sola URL con un token (hoy: Flow).
 *
 * La documentación de Flow no dice si el retorno llega por GET o POST ni
 * dónde viene el token (docs/15-flow.md). Por eso se aceptan los dos métodos y
 * el token se lee del cuerpo o del query string (lo hace la pasarela).
 *
 * Esta ruta NO toca el pedido. Consulta el estado a la API de la pasarela solo
 * para saber a qué página mandar a la persona, y redirige con 303 (el POST se
 * vuelve GET). Quien confirma el pago y descuenta stock es el webhook, que
 * puede haber llegado antes: no importa, porque /pago/exito, /pendiente y
 * /error muestran lo que diga nuestra base, y un pedido pagado se muestra
 * como pagado en cualquiera de las tres.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Cada visita consulta la API de la pasarela: se limita por IP. */
const MAX_LLAMADAS = 30
const VENTANA_MS = 60 * 1000

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Contexto = { params: Promise<{ pasarela: string }> }

/** Siempre hacia nuestro propio sitio, nunca hacia lo que diga la cabecera Host. */
function irA(pagina: 'exito' | 'pendiente' | 'error', pedidoId?: string) {
  const destino = new URL(`/pago/${pagina}`, SITIO_URL)
  if (pedidoId && UUID.test(pedidoId)) destino.searchParams.set('pedido', pedidoId)
  return NextResponse.redirect(destino, 303)
}

async function manejar(peticion: NextRequest, contexto: Contexto) {
  const pasarela = pasarelaPorId((await contexto.params).pasarela)
  if (!pasarela?.consultarRetorno) return new NextResponse(null, { status: 404 })

  const limite = verificarLimite(`retorno:${ipDe(peticion.headers)}`, MAX_LLAMADAS, VENTANA_MS)
  if (!limite.permitido) {
    return new NextResponse(null, {
      status: 429,
      headers: { 'Retry-After': String(limite.reintentarEn) },
    })
  }

  let pago
  try {
    pago = await pasarela.consultarRetorno({
      url: new URL(peticion.url),
      headers: peticion.headers,
      cuerpo: peticion.method === 'POST' ? await peticion.text().catch(() => '') : '',
    })
  } catch (fallo) {
    // No se pudo consultar (Flow caído, credenciales…). El pago puede haber
    // entrado igual: "pendiente" es lo honesto, y el correo llega con el webhook.
    console.error(
      `[retorno ${pasarela.id}] no se pudo consultar el pago:`,
      fallo instanceof Error ? fallo.message : String(fallo),
    )
    return irA('pendiente')
  }

  // Sin token no hay pago que mostrar.
  if (!pago) return irA('error')

  switch (pasarela.traducirEstado(pago.estadoPasarela)) {
    case 'pagado':
      return irA('exito', pago.pedidoId)
    case 'rechazado':
    case 'cancelado':
      return irA('error', pago.pedidoId)
    default:
      // pendiente u otro: la página consulta nuestra base y se actualiza sola.
      return irA('pendiente', pago.pedidoId)
  }
}

export const GET = manejar
export const POST = manejar
