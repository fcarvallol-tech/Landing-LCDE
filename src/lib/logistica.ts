/**
 * Cobertura y despacho (docs/04-logistica.md).
 *
 * La entrega la hace Felipe en persona, en tres tramos de comunas con tarifas
 * distintas. TRAMOS es la ÚNICA definición: COMUNAS, la validación del
 * servidor, el desplegable del formulario, los términos y los totales salen
 * de acá. Para sumar una comuna o cambiar una tarifa, se cambia solo esto.
 */

export const TRAMOS = [
  {
    id: 1,
    zona: 'Oriente y centro',
    costo: 3990,
    /** Umbral sobre el SUBTOTAL de productos (antes del envío). null: nunca es gratis. */
    envioGratisDesde: 39990,
    comunas: [
      'Peñalolén',
      'La Reina',
      'Las Condes',
      'Ñuñoa',
      'Santiago Centro',
      'Providencia',
      'Vitacura',
      'Lo Barnechea',
      'Huechuraba',
    ],
  },
  {
    id: 2,
    zona: 'Norte, poniente y sur',
    costo: 5990,
    envioGratisDesde: null,
    comunas: [
      'Recoleta',
      'Independencia',
      'Conchalí',
      'Quilicura',
      'Renca',
      'Estación Central',
      'Quinta Normal',
      'Pudahuel',
      'Cerrillos',
      'Maipú',
      'San Miguel',
      'San Joaquín',
      'Pedro Aguirre Cerda',
      'La Cisterna',
      'Macul',
      'La Florida',
      'Puente Alto',
    ],
  },
  {
    id: 3,
    zona: 'Colina y Chicureo',
    costo: 7990,
    envioGratisDesde: null,
    comunas: ['Colina'],
  },
] as const

export type Tramo = (typeof TRAMOS)[number]

/** Todas las comunas con despacho, derivadas de TRAMOS (no hay otra lista). */
export const COMUNAS = [
  ...TRAMOS[0].comunas,
  ...TRAMOS[1].comunas,
  ...TRAMOS[2].comunas,
] as const

export type Comuna = (typeof COMUNAS)[number]

export function esComunaValida(valor: unknown): valor is Comuna {
  return typeof valor === 'string' && (COMUNAS as readonly string[]).includes(valor)
}

/** El tramo de una comuna. Toda comuna válida tiene exactamente uno. */
export function tramoDe(comuna: Comuna): Tramo {
  const tramo = TRAMOS.find((t) => (t.comunas as readonly string[]).includes(comuna))
  if (!tramo) throw new Error(`Comuna sin tramo: ${comuna}`)
  return tramo
}

/** Cómo se muestra una comuna en el desplegable y en los términos. */
export function nombreVisibleComuna(comuna: Comuna): string {
  return comuna === 'Colina' ? 'Colina (incluye Chicureo)' : comuna
}

/**
 * Umbral de despacho gratis del tramo 1, el único que lo tiene. Se exporta
 * aparte porque los textos de venta lo citan ("gratis desde $39.990 en
 * oriente y centro").
 */
export const ENVIO_GRATIS_DESDE: number = TRAMOS[0].envioGratisDesde

/** Zona donde aplica el despacho gratis, para los textos de venta. */
export const ZONA_ENVIO_GRATIS = 'oriente y centro'

/** Tarifa más baja: lo que se muestra ("desde $3.990") antes de elegir comuna. */
export const COSTO_ENVIO_DESDE = Math.min(...TRAMOS.map((t) => t.costo))

/** Límites anti-abuso del carrito (docs/06-seguridad.md §2). */
export const MAX_CANTIDAD_POR_SKU = 10
export const MAX_ITEMS_POR_PEDIDO = 20

export const HORARIOS_PREFERIDOS = ['mañana', 'tarde', 'indiferente'] as const
export type HorarioPreferido = (typeof HORARIOS_PREFERIDOS)[number]

export const ETIQUETA_HORARIO: Record<HorarioPreferido, string> = {
  'mañana': 'En la mañana',
  tarde: 'En la tarde',
  indiferente: 'Me da lo mismo',
}

/** Redacción autorizada de plazos (docs/04-logistica.md). No prometer más que esto. */
export const TEXTO_PLAZO =
  'Te escribimos por WhatsApp dentro de 24 horas para coordinar día y hora de entrega. La mayoría de los pedidos llega en 1 a 3 días hábiles.'

/**
 * Cobertura en una frase, por zonas (enumerar 27 comunas no se lee). El
 * detalle comuna por comuna vive en el desplegable del formulario y en
 * /terminos.
 */
export const TEXTO_COBERTURA = `Entregamos personalmente en ${COMUNAS.length} comunas de Santiago: el oriente y el centro, buena parte del norte, el poniente y el sur, y Colina, incluido Chicureo.`
