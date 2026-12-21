import 'server-only'
import { supabase } from '@/lib/supabase'
import { IDS_PRODUCTO, esIdProducto, type IdProducto } from '@/lib/catalogo'
import {
  IDS_COMPONENTE,
  esIdComponente,
  evaluarCarrito,
  type EvaluacionCarrito,
  type FilaReceta,
} from '@/lib/inventario'
import type {
  EstadoPedido,
  FilaComponente,
  FilaPedido,
  FilaPedidoItem,
  FilaProducto,
  InventarioAdmin,
  PedidoConItems,
  ProductoPublico,
} from '@/lib/tipos'

/**
 * Acceso a datos. Todo pasa por acá; ningún componente habla con Supabase
 * directamente.
 */

/** Umbral bajo el cual se muestra "Últimas N unidades" (docs/02-catalogo.md §4). */
const UMBRAL_STOCK_BAJO = 5

/**
 * Estado de stock de los 5 productos, para pintar la landing.
 *
 * El número de cada producto sale de la vista `v_disponibilidad`, que lo
 * deriva del stock de componentes (docs/14): si se acaban los relojes, el IM,
 * el GM y el reloj suelto se agotan solos. Los umbrales de los badges no
 * cambian.
 *
 * Si Supabase no responde (o todavía no está configurado) devolvemos todos los
 * productos como disponibles sin badge: la página se ve bien igual y el
 * servidor volverá a validar el stock de verdad al momento del checkout.
 */
export async function obtenerEstadoProductos(): Promise<Record<IdProducto, ProductoPublico>> {
  const porDefecto = () =>
    Object.fromEntries(
      IDS_PRODUCTO.map((id) => [
        id,
        { id, stock: 99, activo: true, agotado: false, mostrarUltimas: false },
      ]),
    ) as Record<IdProducto, ProductoPublico>

  try {
    const [productos, disponibilidad] = await Promise.all([
      supabase().from('productos').select('id, activo'),
      supabase().from('v_disponibilidad').select('id, disponible'),
    ])

    if (productos.error || !productos.data) return porDefecto()
    if (disponibilidad.error || !disponibilidad.data) return porDefecto()

    const disponiblePorId = new Map<string, number>()
    for (const fila of disponibilidad.data as { id: string; disponible: number | null }[]) {
      disponiblePorId.set(fila.id, fila.disponible ?? 0)
    }

    const mapa = porDefecto()
    for (const fila of productos.data as Pick<FilaProducto, 'id' | 'activo'>[]) {
      if (!esIdProducto(fila.id)) continue
      // Un producto sin receta no aparece en la vista: no se puede armar.
      const stock = Math.max(0, disponiblePorId.get(fila.id) ?? 0)
      const activo = fila.activo !== false
      mapa[fila.id] = {
        id: fila.id,
        stock,
        activo,
        agotado: !activo || stock <= 0,
        mostrarUltimas: activo && stock > 0 && stock <= UMBRAL_STOCK_BAJO,
      }
    }
    return mapa
  } catch {
    return porDefecto()
  }
}

/**
 * Lo que necesita el panel: los 3 componentes (editables), los productos, las
 * recetas y la disponibilidad derivada de cada producto (solo lectura).
 */
export async function obtenerInventarioAdmin(): Promise<InventarioAdmin> {
  const [componentes, productos, recetas, disponibilidad] = await Promise.all([
    supabase().from('componentes').select('id, nombre, stock, actualizado_en'),
    supabase().from('productos').select('*').order('orden', { ascending: true }),
    supabase().from('producto_componentes').select('producto_id, componente_id, cantidad'),
    supabase().from('v_disponibilidad').select('id, disponible'),
  ])

  const error = componentes.error ?? productos.error ?? recetas.error ?? disponibilidad.error
  if (error) throw new Error(`No se pudo leer el inventario: ${error.message}`)

  const orden = new Map<string, number>(IDS_COMPONENTE.map((id, i) => [id, i]))
  const filasComponentes = ((componentes.data ?? []) as FilaComponente[])
    .filter((c) => esIdComponente(c.id))
    .sort((a, b) => (orden.get(a.id) ?? 0) - (orden.get(b.id) ?? 0))

  const disponibles: InventarioAdmin['disponibles'] = {}
  for (const fila of (disponibilidad.data ?? []) as { id: string; disponible: number }[]) {
    if (esIdProducto(fila.id)) disponibles[fila.id] = fila.disponible
  }

  return {
    componentes: filasComponentes,
    productos: (productos.data ?? []) as FilaProducto[],
    recetas: (recetas.data ?? []) as FilaReceta[],
    disponibles,
  }
}

/** Felipe contó sus cajas: fija el stock de un componente. */
export async function actualizarStockComponente(id: string, stock: number): Promise<void> {
  if (!esIdComponente(id)) throw new Error('Componente desconocido')
  if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
    throw new Error('Stock inválido')
  }

  const { data, error } = await supabase()
    .from('componentes')
    .update({ stock })
    .eq('id', id)
    .select('id')

  if (error) throw new Error(`No se pudo actualizar el stock: ${error.message}`)
  if (!data || data.length === 0) throw new Error('El componente no existe en la base')
}

export async function actualizarActivo(id: string, activo: boolean): Promise<void> {
  if (!esIdProducto(id)) throw new Error('Producto desconocido')
  const { error } = await supabase().from('productos').update({ activo }).eq('id', id)
  if (error) throw new Error(`No se pudo actualizar el producto: ${error.message}`)
}

/**
 * Verifica que el carrito COMPLETO se pueda armar con el stock de componentes
 * (docs/14 §Reglas 1). La demanda se suma por componente sobre todas las
 * líneas y se compara una sola vez: 1 CM + 1 IM necesitan 2 juegos.
 *
 * Ojo: acá NO se descuenta nada. El descuento ocurre solo cuando el pago se
 * confirma, dentro de confirmar_pago() → descontar_pedido().
 */
export async function verificarDisponibilidad(
  items: readonly { id: IdProducto; cantidad: number }[],
): Promise<EvaluacionCarrito> {
  const ids = [...new Set(items.map((i) => i.id))]

  const [productos, recetas, componentes] = await Promise.all([
    supabase().from('productos').select('id, activo').in('id', ids),
    supabase()
      .from('producto_componentes')
      .select('producto_id, componente_id, cantidad')
      .in('producto_id', ids),
    supabase().from('componentes').select('id, stock'),
  ])

  const error = productos.error ?? recetas.error ?? componentes.error
  if (error) throw new Error(`No se pudo verificar el stock: ${error.message}`)

  // Si un producto no está en la base, no está activo: preferimos no vender
  // algo que no sabemos si existe.
  const activos = new Set(
    ((productos.data ?? []) as Pick<FilaProducto, 'id' | 'activo'>[])
      .filter((p) => p.activo !== false)
      .map((p) => p.id as string),
  )

  const stock: Record<string, number> = {}
  for (const fila of (componentes.data ?? []) as { id: string; stock: number }[]) {
    stock[fila.id] = fila.stock ?? 0
  }

  return evaluarCarrito(items, (recetas.data ?? []) as FilaReceta[], stock, activos)
}

export type NuevoPedido = {
  nombre: string
  email: string
  telefono: string
  comuna: string
  direccion: string
  depto: string | null
  referencia: string | null
  horario_preferido: string | null
  es_regalo: boolean
  mensaje_regalo: string | null
  subtotal: number
  costo_envio: number
  total: number
  acepta_terminos: boolean
  acepta_marketing: boolean
  /** Ángulo del anuncio (`?c=`). Null si la persona no llegó desde uno. */
  campana: string | null
  items: { producto_id: string; nombre: string; precio_unit: number; cantidad: number }[]
}

/** Crea el pedido en estado `pendiente` y sus ítems. Devuelve id y número. */
export async function crearPedido(
  pedido: NuevoPedido,
): Promise<{ id: string; numero: number }> {
  const { items, ...cabecera } = pedido

  let { data, error } = await supabase()
    .from('pedidos')
    .insert({ ...cabecera, estado: 'pendiente' })
    .select('id, numero')
    .single()

  // Red de seguridad: si todavía no se corrió la migración 004, la columna
  // `campana` no existe y el insert falla. Perder el dato de la campaña es
  // aceptable; perder la venta, no. Se reintenta sin ella y se deja aviso.
  if (error && esColumnaCampanaFaltante(error)) {
    console.warn('[pedidos] falta la columna "campana": corre supabase/migrations/004_campana.sql')
    const { campana: _omitida, ...sinCampana } = cabecera
    void _omitida
    ;({ data, error } = await supabase()
      .from('pedidos')
      .insert({ ...sinCampana, estado: 'pendiente' })
      .select('id, numero')
      .single())
  }

  if (error || !data) {
    throw new Error(`No se pudo crear el pedido: ${error?.message ?? 'sin datos'}`)
  }

  const pedidoId = data.id as string

  const { error: errorItems } = await supabase()
    .from('pedido_items')
    .insert(items.map((i) => ({ ...i, pedido_id: pedidoId })))

  if (errorItems) {
    // Si los ítems fallan, el pedido sin líneas no sirve para nada: lo borramos
    // para no dejar basura en la base.
    await supabase().from('pedidos').delete().eq('id', pedidoId)
    throw new Error(`No se pudo guardar el detalle del pedido: ${errorItems.message}`)
  }

  return { id: pedidoId, numero: data.numero as number }
}

function esColumnaCampanaFaltante(error: { code?: string; message?: string }): boolean {
  // PGRST204: PostgREST no encuentra la columna en su caché del esquema.
  // 42703: Postgres no encuentra la columna.
  return (
    (error.code === 'PGRST204' || error.code === '42703') &&
    (error.message ?? '').includes('campana')
  )
}

export async function guardarPreferencia(
  pedidoId: string,
  preferenceId: string,
): Promise<void> {
  const { error } = await supabase()
    .from('pedidos')
    .update({ mp_preference_id: preferenceId })
    .eq('id', pedidoId)

  if (error) throw new Error(`No se pudo guardar la preferencia: ${error.message}`)
}

export async function obtenerPedido(id: string): Promise<PedidoConItems | null> {
  const { data, error } = await supabase()
    .from('pedidos')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error || !data) return null

  const { data: items } = await supabase()
    .from('pedido_items')
    .select('*')
    .eq('pedido_id', id)

  return { ...(data as FilaPedido), items: (items ?? []) as FilaPedidoItem[] }
}

export async function obtenerPedidoPorPaymentId(
  paymentId: string,
): Promise<FilaPedido | null> {
  const { data } = await supabase()
    .from('pedidos')
    .select('*')
    .eq('mp_payment_id', paymentId)
    .maybeSingle()

  return (data as FilaPedido) ?? null
}

/**
 * Confirma el pago llamando a la función de Postgres. Todo el trabajo delicado
 * (idempotencia, comparación de montos, descuento atómico de los componentes) ocurre
 * dentro de una única transacción en la base.
 */
export type ResultadoConfirmacion =
  | 'ya_procesado'
  | 'pagado'
  | 'pagado_sin_stock'
  | 'monto_no_coincide'
  | 'pedido_no_encontrado'
  | 'pago_de_otro_pedido'

export async function confirmarPago(
  pedidoId: string,
  paymentId: string,
  monto: number,
): Promise<ResultadoConfirmacion> {
  const { data, error } = await supabase().rpc('confirmar_pago', {
    p_pedido_id: pedidoId,
    p_payment_id: paymentId,
    p_monto: monto,
  })

  if (error) throw new Error(`Falló la confirmación del pago: ${error.message}`)
  return data as ResultadoConfirmacion
}

/** Marca un pedido como rechazado o cancelado (pago que no prosperó). */
export async function marcarEstado(
  pedidoId: string,
  estado: EstadoPedido,
  paymentId?: string,
): Promise<void> {
  const parche: Record<string, unknown> = { estado }
  if (paymentId) parche.mp_payment_id = paymentId

  const { error } = await supabase()
    .from('pedidos')
    .update(parche)
    .eq('id', pedidoId)
    .eq('estado', 'pendiente') // nunca degradar un pedido ya pagado

  if (error) throw new Error(`No se pudo actualizar el pedido: ${error.message}`)
}

// ── Panel ──────────────────────────────────────────────────────────────────

export async function listarPedidos(filtro?: {
  estado?: EstadoPedido | 'todos'
}): Promise<PedidoConItems[]> {
  let consulta = supabase()
    .from('pedidos')
    .select('*')
    .order('creado_en', { ascending: false })
    .limit(500)

  if (filtro?.estado && filtro.estado !== 'todos') {
    consulta = consulta.eq('estado', filtro.estado)
  }

  const { data, error } = await consulta
  if (error) throw new Error(`No se pudo leer los pedidos: ${error.message}`)

  const pedidos = (data ?? []) as FilaPedido[]
  if (pedidos.length === 0) return []

  const { data: items } = await supabase()
    .from('pedido_items')
    .select('*')
    .in(
      'pedido_id',
      pedidos.map((p) => p.id),
    )

  const porPedido = new Map<string, FilaPedidoItem[]>()
  for (const item of (items ?? []) as FilaPedidoItem[]) {
    const lista = porPedido.get(item.pedido_id) ?? []
    lista.push(item)
    porPedido.set(item.pedido_id, lista)
  }

  return pedidos.map((p) => ({ ...p, items: porPedido.get(p.id) ?? [] }))
}

export async function marcarEntregado(pedidoId: string): Promise<void> {
  const { error } = await supabase()
    .from('pedidos')
    .update({ estado: 'entregado', entregado_en: new Date().toISOString() })
    .eq('id', pedidoId)

  if (error) throw new Error(`No se pudo marcar como entregado: ${error.message}`)
}

export async function desmarcarEntregado(pedidoId: string): Promise<void> {
  const { error } = await supabase()
    .from('pedidos')
    .update({ estado: 'pagado', entregado_en: null })
    .eq('id', pedidoId)
    .eq('estado', 'entregado')

  if (error) throw new Error(`No se pudo revertir la entrega: ${error.message}`)
}
