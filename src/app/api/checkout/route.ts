import { NextResponse, type NextRequest } from 'next/server'
import { esquemaCheckout, MS_MINIMO_FORMULARIO } from '@/lib/validacion'
import { calcularTotales } from '@/lib/precios'
import { CATALOGO } from '@/lib/catalogo'
import { crearPedido, guardarCobro, verificarDisponibilidad } from '@/lib/datos'
import { contarComponente, type EvaluacionCarrito } from '@/lib/inventario'
import { pasarelaActiva } from '@/lib/pagos'
import { ipDe, verificarLimite } from '@/lib/limite'
import { SITIO_URL } from '@/lib/sitio'

/**
 * POST /api/checkout — crea el pedido y la preferencia de pago.
 *
 * El flujo exacto de docs/05-arquitectura.md §4:
 *   a. Validar el payload con Zod (comuna contra la lista blanca incluida).
 *   b. Rate limiting y honeypot.
 *   c. Recalcular precios desde el catálogo del servidor.
 *   d. Verificar stock del carrito completo, por componente (sin descontar).
 *   e. Crear el pedido en Supabase en estado `pendiente`.
 *   f. Crear el cobro en la pasarela activa (src/lib/pagos/).
 *   g. Devolver SOLO la URL de pago.
 *
 * Lo que este endpoint nunca hace: confiar en un precio que venga del cliente.
 * El esquema es `.strict()`, así que un `precio` o un `total` en el cuerpo no
 * se ignora silenciosamente: hace fallar la petición entera.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_INTENTOS = 5
const VENTANA_MS = 10 * 60 * 1000

function error(mensaje: string, estado: number, campos?: Record<string, string>) {
  return NextResponse.json({ mensaje, ...(campos ? { campos } : {}) }, { status: estado })
}

export async function POST(peticion: NextRequest) {
  // ── b. Rate limiting ──────────────────────────────────────────────────────
  const ip = ipDe(peticion.headers)
  const limite = verificarLimite(`checkout:${ip}`, MAX_INTENTOS, VENTANA_MS)

  if (!limite.permitido) {
    return NextResponse.json(
      {
        mensaje:
          'Recibimos varios intentos seguidos. Espera unos minutos y vuelve a probar, o escríbenos por WhatsApp.',
      },
      { status: 429, headers: { 'Retry-After': String(limite.reintentarEn) } },
    )
  }

  // ── a. Validación ─────────────────────────────────────────────────────────
  let crudo: unknown
  try {
    crudo = await peticion.json()
  } catch {
    return error('No pudimos leer el pedido. Recarga la página e inténtalo de nuevo.', 400)
  }

  const analisis = esquemaCheckout.safeParse(crudo)

  if (!analisis.success) {
    const campos: Record<string, string> = {}
    for (const problema of analisis.error.issues) {
      // El formulario nombra los campos sin el prefijo "cliente."/"consentimientos.".
      const ruta = problema.path
      const ultimo = ruta[ruta.length - 1]
      const nombre =
        ultimo === 'terminos'
          ? 'terminos'
          : typeof ultimo === 'string'
            ? ultimo
            : String(ruta.join('.'))
      if (!campos[nombre]) campos[nombre] = problema.message
    }

    return error('Revisa los datos marcados y vuelve a intentar.', 400, campos)
  }

  const datos = analisis.data

  // ── b. Honeypot y time trap ───────────────────────────────────────────────
  // Un bot llenó el campo invisible. Respondemos 200 con una URL falsa para no
  // enseñarle qué lo delató, pero no creamos ningún pedido.
  // Se avisa en el log: si la trampa atrapa a una persona real (pasó con el
  // autocompletado de Chrome), tiene que verse en Vercel. El correo va
  // enmascarado: la política de privacidad (§9) promete no dejar correos
  // completos en los registros.
  if (datos.referenciaControl.trim().length > 0) {
    console.warn(
      `[checkout] honeypot activado: pedido descartado. nombre="${datos.cliente.nombre.slice(0, 60)}" ` +
        `correo=${correoEnmascarado(datos.cliente.email)} ` +
        `largo_trampa=${datos.referenciaControl.length} ms_formulario=${datos.tiempoFormulario}`,
    )
    return NextResponse.json({ url: `${SITIO_URL}/pago/error` }, { status: 200 })
  }

  if (datos.tiempoFormulario > 0 && datos.tiempoFormulario < MS_MINIMO_FORMULARIO) {
    console.warn(
      `[checkout] envío demasiado rápido (${datos.tiempoFormulario} ms): ` +
        `correo=${correoEnmascarado(datos.cliente.email)}`,
    )
    return error(
      'Eso fue demasiado rápido. Revisa tus datos y vuelve a enviar el formulario.',
      400,
    )
  }

  // ── c. Recalcular precios en el servidor ──────────────────────────────────
  // Esta es la única aritmética que existe. Sale del catálogo del servidor.
  // El despacho sale de la comuna YA VALIDADA contra COMUNAS (esquema zod):
  // su tramo decide la tarifa. El cliente no manda ningún costo, y si lo
  // mandara el esquema estricto lo rechazaría.
  const totales = calcularTotales(datos.items, datos.cliente.comuna)

  if (totales.lineas.length === 0 || totales.total <= 0) {
    return error('Tu carrito está vacío.', 400)
  }

  // Con una comuna validada el costo siempre se conoce. Si no, es un error
  // nuestro (una comuna sin tramo): mejor no cobrar que cobrar mal.
  const costoEnvio = totales.costoEnvio
  if (costoEnvio === null) {
    console.error(`[checkout] comuna sin tarifa: ${datos.cliente.comuna}`)
    return error('No pudimos calcular el despacho a tu comuna. Escríbenos por WhatsApp.', 500)
  }

  // ── Pasarela lista para cobrar ────────────────────────────────────────────
  // Antes de tocar la base: sin credenciales no se crea un pedido que nadie
  // va a poder pagar. Se dice exactamente qué falta (nombres de variables,
  // nunca valores), en el log y en la respuesta.
  const pasarela = pasarelaActiva()
  const faltan = pasarela.faltaConfiguracion()
  if (faltan.length > 0) {
    console.error(`[checkout] ${pasarela.id} sin configurar: ${faltan.join(', ')}`)
    return error(
      `El pago todavía no está habilitado en el sitio (${pasarela.nombre}: ${faltan.join(', ')}). ` +
        'Escríbenos por WhatsApp y te ayudamos con tu compra.',
      503,
    )
  }

  // ── d. Verificar stock, sin descontar ─────────────────────────────────────
  // Sobre el carrito COMPLETO y por componente (docs/14): 1 Portátil + 1 Desafío piden
  // 2 juegos. Se valida exactamente lo que se va a guardar en pedido_items,
  // que es lo mismo que descontará el webhook.
  try {
    const disponibilidad = await verificarDisponibilidad(
      totales.lineas.map((linea) => ({ id: linea.id, cantidad: linea.cantidad })),
    )

    if (!disponibilidad.ok) {
      return error(mensajeSinStock(disponibilidad), 409)
    }
  } catch (fallo) {
    console.error('[checkout] no se pudo verificar el stock:', mensajeDe(fallo))
    return error(
      'No pudimos confirmar la disponibilidad en este momento. Inténtalo en unos minutos.',
      503,
    )
  }

  // ── e. Crear el pedido en estado pendiente ────────────────────────────────
  const cliente = datos.cliente
  let pedido: { id: string; numero: number }

  try {
    pedido = await crearPedido({
      nombre: cliente.nombre,
      email: cliente.email,
      telefono: cliente.telefono,
      comuna: cliente.comuna,
      direccion: cliente.direccion,
      depto: cliente.depto,
      referencia: cliente.referencia,
      horario_preferido: cliente.horarioPreferido,
      es_regalo: cliente.esRegalo,
      mensaje_regalo: cliente.esRegalo ? cliente.mensajeRegalo : null,
      subtotal: totales.subtotal,
      costo_envio: costoEnvio,
      total: totales.total,
      acepta_terminos: datos.consentimientos.terminos,
      acepta_marketing: datos.consentimientos.marketing,
      campana: datos.campana,
      items: totales.lineas.map((linea) => ({
        producto_id: linea.id,
        // Foto del nombre y del precio al momento de comprar.
        nombre: linea.nombre,
        precio_unit: linea.precioUnitario,
        cantidad: linea.cantidad,
      })),
    })
  } catch (fallo) {
    console.error('[checkout] no se pudo crear el pedido:', mensajeDe(fallo))
    return error(
      'No pudimos registrar tu pedido. Inténtalo de nuevo o escríbenos por WhatsApp.',
      503,
    )
  }

  // ── f. Crear el cobro en la pasarela ──────────────────────────────────────
  // Qué pasarela es da igual acá: recibe nuestros datos y devuelve una URL.
  try {
    const cobro = await pasarela.crearCobro({
      pedidoId: pedido.id,
      numeroPedido: pedido.numero,
      lineas: totales.lineas.map((linea) => ({
        id: linea.id,
        nombre: linea.nombre,
        cantidad: linea.cantidad,
        precioUnitario: linea.precioUnitario,
      })),
      costoEnvio,
      total: totales.total,
      comprador: {
        nombre: cliente.nombre,
        email: cliente.email,
        telefono: cliente.telefono,
      },
      urls: {
        exito: `${SITIO_URL}/pago/exito?pedido=${pedido.id}`,
        pendiente: `${SITIO_URL}/pago/pendiente?pedido=${pedido.id}`,
        error: `${SITIO_URL}/pago/error?pedido=${pedido.id}`,
        retorno: `${SITIO_URL}/pago/retorno/${pasarela.id}`,
        notificacion: `${SITIO_URL}/api/webhooks/${pasarela.id}`,
      },
    })

    await guardarCobro(pedido.id, pasarela.id, cobro.cobroId)

    // ── g. Solo la URL de pago sale de acá ──────────────────────────────────
    return NextResponse.json(
      { url: cobro.urlPago, pedido: pedido.numero },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (fallo) {
    // Se loguea el número del pedido, nunca los datos personales (docs/06 §8).
    console.error(
      `[checkout] pedido #${pedido.numero}: falló el cobro en ${pasarela.id}:`,
      mensajeDe(fallo),
    )
    return error(
      `No pudimos conectar con ${pasarela.nombre}. Tu pedido quedó guardado: escríbenos por WhatsApp y lo resolvemos.`,
      502,
    )
  }
}

/** "felipe@gmail.com" → "f***@gmail.com": se reconoce el caso sin guardar el correo. */
function correoEnmascarado(correo: string): string {
  const arroba = correo.lastIndexOf('@')
  if (arroba < 1) return '***'
  return `${correo[0]}***${correo.slice(arroba)}`
}

function mensajeDe(fallo: unknown): string {
  return fallo instanceof Error ? fallo.message : String(fallo)
}

/**
 * "No nos alcanza el stock para tu carrito: lleva 2 juegos de ajedrez y nos
 * queda 1." Habla de componentes porque es lo que de verdad falta: con 1 juego,
 * el Portátil y el Desafío dicen "Última unidad" cada uno, pero no se pueden llevar los dos.
 */
function mensajeSinStock(evaluacion: Exclude<EvaluacionCarrito, { ok: true }>): string {
  const partes: string[] = []

  if (evaluacion.noDisponibles.length > 0) {
    const nombres = evaluacion.noDisponibles.map((id) => CATALOGO[id].nombre).join(', ')
    partes.push(
      `${nombres} ya no ${evaluacion.noDisponibles.length === 1 ? 'está disponible' : 'están disponibles'}`,
    )
  }

  for (const f of evaluacion.componentes) {
    const quedan =
      f.hay === 0 ? 'no nos queda ninguno' : f.hay === 1 ? 'nos queda 1' : `nos quedan ${f.hay}`
    partes.push(`lleva ${contarComponente(f.id, f.necesita)} y ${quedan}`)
  }

  return `No nos alcanza el stock para tu carrito: ${partes.join('; ')}. Ajusta tu carrito e inténtalo de nuevo.`
}
