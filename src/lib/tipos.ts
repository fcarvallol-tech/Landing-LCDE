import type { IdProducto } from '@/lib/catalogo'
import type { Comuna, HorarioPreferido } from '@/lib/logistica'
import type { FilaReceta, IdComponente } from '@/lib/inventario'

/** Estados posibles de un pedido. Coincide con el CHECK de la migración 001. */
export const ESTADOS_PEDIDO = [
  'pendiente',
  'pagado',
  'pagado_sin_stock',
  'revisar',
  'entregado',
  'cancelado',
  'rechazado',
] as const

export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number]

export const ETIQUETA_ESTADO: Record<EstadoPedido, string> = {
  pendiente: 'Pendiente de pago',
  pagado: 'Pagado',
  pagado_sin_stock: 'Pagado SIN STOCK',
  revisar: 'Revisar',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  rechazado: 'Rechazado',
}

/** Fila de `productos`. Desde la migración 006 ya no tiene stock propio. */
export type FilaProducto = {
  id: IdProducto
  nombre: string
  precio: number
  activo: boolean
  orden: number
  actualizado_en: string
}

/** Fila de `componentes`: lo que Felipe tiene físicamente (docs/14). */
export type FilaComponente = {
  id: IdComponente
  nombre: string
  stock: number
  actualizado_en: string
}

/** Todo lo que el panel necesita para editar el inventario. */
export type InventarioAdmin = {
  componentes: FilaComponente[]
  productos: FilaProducto[]
  recetas: FilaReceta[]
  /** Unidades armables por producto, leídas de `v_disponibilidad`. */
  disponibles: Partial<Record<IdProducto, number>>
}

export type FilaPedidoItem = {
  id: string
  pedido_id: string
  producto_id: string
  nombre: string
  precio_unit: number
  cantidad: number
}

export type FilaPedido = {
  id: string
  numero: number
  estado: EstadoPedido
  nombre: string
  email: string
  telefono: string
  comuna: Comuna
  direccion: string
  depto: string | null
  referencia: string | null
  horario_preferido: HorarioPreferido | null
  es_regalo: boolean
  mensaje_regalo: string | null
  subtotal: number
  costo_envio: number
  total: number
  /** Pasarela que procesó el pago ('mercadopago', …). Migración 007. */
  pasarela: string | null
  /** Id del cobro en la pasarela (en Flow, el token; en Mercado Pago, la preferencia). */
  cobro_id: string | null
  /** Id del pago en la pasarela. Único junto con `pasarela`. */
  pago_id: string | null
  acepta_terminos: boolean
  acepta_marketing: boolean
  /** Ángulo del anuncio con que llegó (docs/12 §6). Migración 004. */
  campana: string | null
  creado_en: string
  pagado_en: string | null
  entregado_en: string | null
  notas_internas: string | null
}

export type PedidoConItems = FilaPedido & { items: FilaPedidoItem[] }

/** Vista pública de un producto: lo que la landing necesita saber. */
export type ProductoPublico = {
  id: IdProducto
  /**
   * Unidades que se pueden vender. No es una pila propia del producto: sale de
   * `v_disponibilidad`, derivada del stock de componentes (docs/14).
   */
  stock: number
  activo: boolean
  /** true si stock === 0 o el producto está desactivado. */
  agotado: boolean
  /** Se muestra "Últimas N unidades" solo entre 1 y 5. */
  mostrarUltimas: boolean
}
