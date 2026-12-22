import type { IdPasarela } from './pasarela'

/**
 * Contrato de una pasarela de pago.
 *
 * Es lo MÍNIMO que el resto de la aplicación necesita de quien cobra:
 *
 *   1. crearCobro           crear el cobro y devolver la URL a la que se manda
 *                           a la persona.
 *   2. verificarNotificacion decir si una notificación entrante es auténtica y,
 *                           si lo es, cuál es el estado REAL del pago, sacado
 *                           de la API de la pasarela y no del cuerpo recibido.
 *   3. traducirEstado       pasar el estado propio de la pasarela a uno de los
 *                           nuestros.
 *   4. faltaConfiguracion   qué credenciales faltan, para que el checkout falle
 *                           ANTES de crear el pedido y diga qué falta.
 *
 * Y, solo si la pasarela devuelve a la persona con un token en vez de a
 * nuestras URLs de éxito/pendiente/error (Flow), `consultarRetorno`: lo usa
 * /pago/retorno/<id> para saber adónde mandarla.
 *
 * Lo que NO es de la pasarela, porque es nuestro y no cambia al cambiarla,
 * vive fuera de esta carpeta: el registro del pedido (src/lib/datos.ts), la
 * idempotencia, el control del monto y el descuento atómico del stock
 * (confirmar_pago() en Postgres), los correos y el manejo de pagado_sin_stock
 * (src/app/api/webhooks/[pasarela]/route.ts).
 */
export interface ProveedorPago {
  readonly id: IdPasarela
  /** Nombre para mostrar y para los mensajes de error. */
  readonly nombre: string

  crearCobro(cobro: SolicitudCobro): Promise<CobroCreado>

  verificarNotificacion(notificacion: NotificacionEntrante): Promise<NotificacionVerificada>

  traducirEstado(estadoPasarela: string): EstadoPagoInterno

  /** Vacío si está lista para cobrar; si no, qué falta (p. ej. "falta FLOW_API_KEY"). */
  faltaConfiguracion(): string[]

  /**
   * Opcional. La petición con que la pasarela devuelve a la persona, tal como
   * llegó. Devuelve el pago consultado a la API (nunca leído de la petición),
   * o null si la petición no trae nada con que consultar. Lanza si la
   * consulta falla.
   */
  consultarRetorno?(retorno: NotificacionEntrante): Promise<PagoVerificado | null>
}

/** Lo que nuestro checkout sabe del cobro. Montos en CLP, enteros. */
export type SolicitudCobro = {
  /** Nuestro id de pedido. La pasarela lo tiene que devolver en cada pago. */
  pedidoId: string
  numeroPedido: number
  lineas: { id: string; nombre: string; cantidad: number; precioUnitario: number }[]
  costoEnvio: number
  /** Total a cobrar: suma de las líneas + despacho, ya calculado por el servidor. */
  total: number
  comprador: { nombre: string; email: string; telefono: string }
  /** Nuestras URLs. La pasarela no conoce las rutas del sitio. */
  urls: {
    exito: string
    pendiente: string
    error: string
    /**
     * Para las pasarelas que devuelven a la persona a UNA sola URL con un token
     * (Flow): /pago/retorno/<id>, que consulta el estado y redirige a una de
     * las tres de arriba. Las demás la ignoran.
     */
    retorno: string
    /** Adónde la pasarela debe mandar sus notificaciones. */
    notificacion: string
  }
}

export type CobroCreado = {
  /** Id del cobro en la pasarela (preferencia, orden, token…). Se guarda en pedidos.cobro_id. */
  cobroId: string
  /** URL a la que se redirige a la persona para pagar. */
  urlPago: string
}

/** La petición tal como llegó, sin interpretar: cada pasarela la lee a su manera. */
export type NotificacionEntrante = {
  url: URL
  headers: Headers
  /** Cuerpo crudo (JSON, formulario, lo que sea que mande la pasarela). */
  cuerpo: string
}

export type NotificacionVerificada =
  /** No es auténtica: firma inválida, vencida o sin secreto para validar. → 401 */
  | { tipo: 'invalida'; motivo: string }
  /** Auténtica, pero no hay nada que hacer (otro tipo de evento, pago desconocido). → 200 */
  | { tipo: 'ignorar'; motivo: string }
  /** Un pago, con su estado consultado directamente a la pasarela. */
  | { tipo: 'pago'; pago: PagoVerificado }

export type PagoVerificado = {
  /** Nuestro id de pedido, tal como lo devolvió la pasarela. */
  pedidoId: string
  /** Id del pago en la pasarela. Es la llave de idempotencia (pedidos.pago_id). */
  pagoId: string
  /** Estado crudo de la pasarela; se traduce con traducirEstado(). */
  estadoPasarela: string
  /** Monto realmente pagado, en CLP. Se compara con el total del pedido. */
  monto: number | null
  /** Código ISO de la moneda, si la pasarela lo informa. */
  moneda: string | null
}

/**
 * Nuestros estados para un pago. Solo `pagado`, `rechazado` y `cancelado`
 * cambian el pedido; `pendiente` espera la siguiente notificación y `otro`
 * (devoluciones, contracargos…) queda en el log para revisión manual.
 */
export type EstadoPagoInterno = 'pagado' | 'pendiente' | 'rechazado' | 'cancelado' | 'otro'
