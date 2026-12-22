import 'server-only'
import { z } from 'zod'

/**
 * Contrato del entorno (docs/05-arquitectura.md, docs/06-seguridad.md §1).
 *
 * Este módulo es EXCLUSIVAMENTE de servidor: el import de `server-only` hace
 * que el build falle si alguien intenta importarlo desde un componente cliente,
 * que es justo la protección que queremos para los secretos.
 *
 * Reglas:
 *  - Si falta una variable obligatoria, se falla ruidosamente con un mensaje
 *    que dice exactamente qué falta y dónde conseguirlo.
 *  - Si falta una variable opcional, la funcionalidad asociada se apaga sola
 *    y la página sigue funcionando.
 *  - Las credenciales de las pasarelas de pago son opcionales en este esquema
 *    y se validan aparte (configFlow, configMercadoPago): que falte la de una
 *    pasarela no puede tumbar la base de datos, el panel ni la portada. Solo
 *    falla el cobro, con un mensaje que dice qué falta.
 */

const noVacio = (nombre: string) =>
  z.string().trim().min(1, `Falta ${nombre}. Ver PUESTA-EN-MARCHA.md`)

const esquema = z.object({
  // ── Obligatorias para vender ──────────────────────────────────────────────
  NEXT_PUBLIC_SUPABASE_URL: noVacio('NEXT_PUBLIC_SUPABASE_URL').pipe(
    z.url('NEXT_PUBLIC_SUPABASE_URL debe ser una URL completa (https://...)'),
  ),
  SUPABASE_SERVICE_ROLE_KEY: noVacio('SUPABASE_SERVICE_ROLE_KEY'),

  // ── Obligatorias para el panel ────────────────────────────────────────────
  ADMIN_PASSWORD: z
    .string()
    .min(12, 'ADMIN_PASSWORD debe tener al menos 12 caracteres'),
  ADMIN_SESSION_SECRET: z
    .string()
    .min(32, 'ADMIN_SESSION_SECRET debe tener al menos 32 caracteres'),

  // ── Sitio ─────────────────────────────────────────────────────────────────
  NEXT_PUBLIC_SITE_URL: z
    .url('NEXT_PUBLIC_SITE_URL debe ser una URL completa (https://...)')
    .default('http://localhost:3000'),

  // ── Pasarelas de pago: se validan en configFlow() / configMercadoPago() ──
  FLOW_API_KEY: z.string().optional(),
  FLOW_SECRET_KEY: z.string().optional(),
  FLOW_ENTORNO: z.string().optional(),
  // Mercado Pago ya no es la activa, pero sigue registrada para confirmar los
  // pagos que tenga en curso: mientras queden, conviene dejarlas puestas.
  MP_ACCESS_TOKEN: z.string().optional(),
  MP_WEBHOOK_SECRET: z.string().optional(),

  // ── Opcionales: si faltan, la funcionalidad se apaga ──────────────────────
  RESEND_API_KEY: z.string().trim().optional(),
  MAIL_FROM: z
    .string()
    .trim()
    .default('La Casa del Estratega <pedidos@lacasadelestratega.cl>'),
  MAIL_ADMIN: z.string().trim().default('fcarvallo@lacasadelestratega.cl'),
  NEXT_PUBLIC_MP_PUBLIC_KEY: z.string().trim().optional(),
  NEXT_PUBLIC_META_PIXEL_ID: z.string().trim().optional(),
  NEXT_PUBLIC_GA_MEASUREMENT_ID: z.string().trim().optional(),
  CSP_MODO: z.enum(['report-only', 'bloqueante']).default('report-only'),
})

export type Entorno = z.infer<typeof esquema>

/**
 * Durante `next build` no hay credenciales cargadas (Vercel las inyecta en
 * runtime para las funciones, pero el build de las páginas estáticas corre sin
 * ellas en local). Para que el build no reviente, la validación es perezosa:
 * se ejecuta la primera vez que alguien lee de verdad una variable.
 */
let cache: Entorno | null = null

function limpiar(valor: string | undefined): string | undefined {
  if (valor === undefined) return undefined
  const v = valor.trim()
  return v.length === 0 ? undefined : v
}

export function env(): Entorno {
  if (cache) return cache

  const resultado = esquema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: limpiar(process.env.NEXT_PUBLIC_SUPABASE_URL),
    SUPABASE_SERVICE_ROLE_KEY: limpiar(process.env.SUPABASE_SERVICE_ROLE_KEY),
    ADMIN_PASSWORD: limpiar(process.env.ADMIN_PASSWORD),
    ADMIN_SESSION_SECRET: limpiar(process.env.ADMIN_SESSION_SECRET),
    FLOW_API_KEY: limpiar(process.env.FLOW_API_KEY),
    FLOW_SECRET_KEY: limpiar(process.env.FLOW_SECRET_KEY),
    FLOW_ENTORNO: limpiar(process.env.FLOW_ENTORNO),
    MP_ACCESS_TOKEN: limpiar(process.env.MP_ACCESS_TOKEN),
    MP_WEBHOOK_SECRET: limpiar(process.env.MP_WEBHOOK_SECRET),
    NEXT_PUBLIC_SITE_URL: limpiar(process.env.NEXT_PUBLIC_SITE_URL),
    RESEND_API_KEY: limpiar(process.env.RESEND_API_KEY),
    MAIL_FROM: limpiar(process.env.MAIL_FROM),
    MAIL_ADMIN: limpiar(process.env.MAIL_ADMIN),
    NEXT_PUBLIC_MP_PUBLIC_KEY: limpiar(process.env.NEXT_PUBLIC_MP_PUBLIC_KEY),
    NEXT_PUBLIC_META_PIXEL_ID: limpiar(process.env.NEXT_PUBLIC_META_PIXEL_ID),
    NEXT_PUBLIC_GA_MEASUREMENT_ID: limpiar(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID),
    CSP_MODO: limpiar(process.env.CSP_MODO),
  })

  if (!resultado.success) {
    const problemas = resultado.error.issues
      .map((i) => `  · ${i.path.join('.') || '(raíz)'}: ${i.message}`)
      .join('\n')
    throw new Error(
      'Falta configuración del entorno.\n\n' +
        problemas +
        '\n\nRevisa tu archivo .env.local (o las variables de entorno en Vercel).\n' +
        'La guía paso a paso está en PUESTA-EN-MARCHA.md\n',
    )
  }

  cache = resultado.data
  return cache
}

// ── Credenciales de las pasarelas ───────────────────────────────────────────

/**
 * Resultado de validar las credenciales de una pasarela. Si falta algo,
 * `problemas` dice qué, con el nombre exacto de la variable: es lo que se
 * loguea y lo que ve quien intenta pagar.
 */
export type ConfigPasarela<T> = { ok: true; valores: T } | { ok: false; problemas: string[] }

export const ENTORNOS_FLOW = ['sandbox', 'produccion'] as const
export type EntornoFlow = (typeof ENTORNOS_FLOW)[number]

/**
 * Flow: FLOW_API_KEY, FLOW_SECRET_KEY y FLOW_ENTORNO (sandbox | produccion).
 * Se cargan con scripts/configurar-flow.sh. FLOW_ENTORNO no tiene valor por
 * defecto a propósito: cobrar de verdad o de prueba tiene que ser explícito.
 */
export function configFlow(): ConfigPasarela<{
  apiKey: string
  secretKey: string
  entorno: EntornoFlow
}> {
  const apiKey = limpiar(process.env.FLOW_API_KEY)
  const secretKey = limpiar(process.env.FLOW_SECRET_KEY)
  const entorno = limpiar(process.env.FLOW_ENTORNO)

  const problemas: string[] = []
  if (!apiKey) problemas.push('falta FLOW_API_KEY')
  if (!secretKey) problemas.push('falta FLOW_SECRET_KEY')
  if (!entorno) problemas.push('falta FLOW_ENTORNO (sandbox o produccion)')
  else if (!(ENTORNOS_FLOW as readonly string[]).includes(entorno)) {
    problemas.push(`FLOW_ENTORNO debe ser "sandbox" o "produccion" (vale "${entorno}")`)
  }

  if (problemas.length > 0 || !apiKey || !secretKey) return { ok: false, problemas }
  return { ok: true, valores: { apiKey, secretKey, entorno: entorno as EntornoFlow } }
}

/** Mercado Pago: MP_ACCESS_TOKEN para consultar pagos, MP_WEBHOOK_SECRET para validar avisos. */
export function configMercadoPago(): ConfigPasarela<{ accessToken: string; webhookSecret: string }> {
  const accessToken = limpiar(process.env.MP_ACCESS_TOKEN)
  const webhookSecret = limpiar(process.env.MP_WEBHOOK_SECRET)

  const problemas: string[] = []
  if (!accessToken) problemas.push('falta MP_ACCESS_TOKEN')
  if (!webhookSecret) problemas.push('falta MP_WEBHOOK_SECRET')

  if (!accessToken || !webhookSecret) return { ok: false, problemas }
  return { ok: true, valores: { accessToken, webhookSecret } }
}

/** El correo es opcional: si no hay API key, no se envía nada y no se rompe nada. */
export function correoActivo(): boolean {
  const clave = limpiar(process.env.RESEND_API_KEY)
  return Boolean(clave)
}
