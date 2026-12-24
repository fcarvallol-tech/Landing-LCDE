/**
 * Contenido factual de la página (docs/07-copy-y-contenido.md).
 *
 * ⚠ REGLA DURA: acá no se inventa ni una cifra. Todo lo que está en este
 * archivo viene textualmente de docs/07-copy-y-contenido.md, con su fuente.
 * Si mañana alguien quiere afirmar algo que no está acá, primero tiene que
 * agregarlo a ese documento con la fuente. La credibilidad con papás y mamás
 * informados es el activo más frágil de esta página.
 */

import { TEXTO_COBERTURA, TRAMOS } from '@/lib/logistica'

/** Costos de despacho por tramo, en una frase. Sale de TRAMOS: nunca se desfasa. */
function respuestaCostoDespacho(): string {
  const pesos = (n: number) => '$' + n.toLocaleString('es-CL')
  const partes = TRAMOS.map((t) => {
    const gratis =
      t.envioGratisDesde === null ? '' : ', gratis en compras desde ' + pesos(t.envioGratisDesde)
    return t.zona + ': ' + pesos(t.costo) + gratis
  })
  return (
    'Depende de tu comuna. ' +
    partes.join('. ') +
    '. El costo exacto lo ves al elegir tu comuna, antes de pagar.'
  )
}

export type Beneficio = {
  titulo: string
  /** Titular corto, lo único visible junto con `linea` (docs/13 §1). */
  corto: string
  /**
   * Una línea que resume el hallazgo SIN agregar nada que no diga `texto`.
   * El párrafo completo y la fuente quedan detrás de "ver el estudio".
   */
  linea: string
  texto: string
  fuente: string
}

/** Los 5 bloques verificados de docs/07 §A. Redacción intacta. */
export const BENEFICIOS: Beneficio[] = [
  {
    titulo: 'Matemáticas y habilidades cognitivas',
    corto: 'Matemáticas',
    linea: 'Efectos pequeños pero reales.',
    texto:
      'Un metaanálisis de estudios sobre instrucción de ajedrez en escolares encontró efectos positivos —de magnitud pequeña a moderada— en habilidades matemáticas y cognitivas. Los propios autores advierten que el traspaso a otras áreas no es automático: el ajedrez ayuda, no hace magia.',
    fuente:
      'Sala & Gobet, "Do the benefits of chess instruction transfer to academic and cognitive skills?", Educational Research Review (2016).',
  },
  {
    titulo: 'Envejecimiento del cerebro',
    corto: 'Cerebro y vejez',
    linea: 'Asociado a menor riesgo de demencia.',
    texto:
      'Un estudio de seguimiento a largo plazo publicado en el New England Journal of Medicine asoció la participación frecuente en actividades de ocio cognitivo —entre ellas los juegos de tablero— con un menor riesgo de demencia en adultos mayores.',
    fuente: 'Verghese et al., NEJM (2003), Bronx Aging Study.',
  },
  {
    titulo: 'Atención y TDAH',
    corto: 'Atención y TDAH',
    linea: 'Un estudio piloto, pequeño y exploratorio.',
    texto:
      'Un estudio piloto español con niños diagnosticados con TDAH observó una mejora en la puntuación de síntomas tras un programa de entrenamiento en ajedrez. Es un estudio pequeño y exploratorio, no una terapia establecida.',
    fuente: 'Blasco-Fontecilla et al., Revista de Psiquiatría y Salud Mental (2016).',
  },
  {
    titulo: 'El cerebro del jugador experto',
    corto: 'Reconocer patrones',
    linea: 'Jugar entrena justo esa capacidad.',
    texto:
      'Investigación publicada en Nature mostró que los jugadores expertos y los aficionados activan regiones cerebrales distintas frente a la misma posición: el experto reconoce patrones almacenados, el aficionado calcula desde cero. Jugar entrena precisamente esa capacidad de reconocer patrones.',
    fuente: 'Amidzic et al., Nature (2001).',
  },
  {
    titulo: 'Comprensión lectora',
    corto: 'Comprensión lectora',
    linea: 'Un indicio, no una prueba.',
    texto:
      'Un informe sobre programas de ajedrez en escuelas públicas de Nueva York reportó mejoras en comprensión lectora en los alumnos participantes. Es un informe educativo, no un ensayo clínico: tómalo como indicio, no como prueba.',
    fuente: 'Margulies, "The Effect of Chess on Reading Scores" (1991).',
  },
]

/** Cierre honesto de la sección de beneficios. Texto obligatorio de docs/07. */
export const CIERRE_BENEFICIOS =
  'La evidencia dice que el ajedrez ayuda, no que hace milagros. Lo que sí es seguro: es una hora de concentración real, sin pantalla, sentado frente a alguien que quieres.'

export type Pregunta = { pregunta: string; respuesta: string }

/**
 * FAQ completa de docs/07 §E. Los hechos son intocables; la redacción es la de
 * ahí. La landing muestra solo un subconjunto (PREGUNTAS, abajo); /jugadores
 * toma las prácticas.
 */
const TODAS_LAS_PREGUNTAS: Pregunta[] = [
  {
    pregunta: '¿A qué comunas llegan?',
    respuesta:
      TEXTO_COBERTURA +
      ' La entrega la hacemos nosotros mismos. La lista completa está al elegir tu comuna en el formulario de compra y en los términos y condiciones.',
  },
  {
    pregunta: '¿Cuánto cuesta el despacho?',
    respuesta: respuestaCostoDespacho(),
  },
  {
    pregunta: '¿Cuándo me llega?',
    respuesta:
      'Te escribimos por WhatsApp dentro de 24 horas hábiles para coordinar día y hora. La mayoría de los pedidos se entrega entre 1 y 3 días hábiles.',
  },
  {
    pregunta: '¿Cómo puedo pagar?',
    respuesta:
      'Con tarjeta de débito o crédito. Al pagar vas a ver también los otros medios disponibles, como transferencia. Nunca vemos ni guardamos los datos de tu tarjeta: el pago ocurre en una plataforma de pago segura, fuera de este sitio.',
  },
  {
    pregunta: 'Mi hijo nunca ha jugado. ¿Sirve igual?',
    respuesta:
      'Sí. El ajedrez se aprende jugando y las reglas básicas se explican en una tarde. El Pack Esencial está pensado exactamente para eso.',
  },
  {
    pregunta: 'Yo tampoco sé jugar. ¿Es un problema?',
    respuesta: 'No. Aprender juntos es probablemente la mejor parte.',
  },
  {
    pregunta: '¿Desde qué edad?',
    respuesta:
      'Desde los 5 años para el Pack Esencial. Los packs con reloj funcionan mejor desde los 8.',
  },
  {
    pregunta: '¿Puedo comprar el reloj por separado?',
    respuesta: 'Sí. Viene en su cajita, a $24.990.',
  },
  {
    pregunta: '¿Hacen boleta?',
    respuesta:
      'Sí. El comprobante de pago de tu compra con tarjeta vale como boleta electrónica ante el SII, así que no necesitas nada más. Si igual quieres una boleta aparte, escríbenos por WhatsApp o al correo y te la emitimos.',
  },
  {
    pregunta: '¿Y si no estoy en esas comunas?',
    respuesta: 'Escríbenos por WhatsApp y vemos qué podemos hacer.',
  },
  {
    pregunta: '¿Puedo pedirlo para regalo?',
    respuesta:
      'Sí. Marca la opción "es un regalo" al comprar y puedes dejarnos un mensaje para la tarjeta.',
  },
]

/**
 * Las 6 de la landing (docs/13 §1). Se van las que ya responde la sección de
 * cobertura (comunas, costo, plazo, fuera de cobertura) y la del reloj por
 * separado, que ya está a la vista como tarjeta con su precio (DECISIONES.md).
 */
const EN_LA_LANDING = [
  '¿Cómo puedo pagar?',
  'Mi hijo nunca ha jugado. ¿Sirve igual?',
  'Yo tampoco sé jugar. ¿Es un problema?',
  '¿Desde qué edad?',
  '¿Hacen boleta?',
  '¿Puedo pedirlo para regalo?',
]

export const PREGUNTAS: Pregunta[] = EN_LA_LANDING.map((texto) => {
  const encontrada = TODAS_LAS_PREGUNTAS.find((p) => p.pregunta === texto)
  if (!encontrada) throw new Error(`Falta la pregunta "${texto}" en contenido.ts`)
  return encontrada
})

// ── /jugadores (docs/12-rediseno.md §7) ─────────────────────────────────────

/**
 * Las medidas del juego, literales de docs/12 §7. Son el argumento central de
 * /jugadores: la prueba de que no es un juguete. No agregar ninguna que no
 * esté en ese documento.
 */
export const MEDIDAS = [
  { valor: '50 × 50 cm', detalle: 'El tablero, con casillas de 5,8 cm' },
  { valor: '9,6 cm', detalle: 'El alto del rey' },
  { valor: 'Goma', detalle: 'Superficie tipo mousepad; piezas de plástico' },
  { valor: 'Se enrolla', detalle: 'Y cabe en una mochila' },
] as const

/**
 * FAQ de /jugadores: las preguntas prácticas de docs/07 §E, sin las que hablan
 * de niños o de aprender a jugar, más una sobre las medidas.
 */
const PRACTICAS = new Set([
  '¿A qué comunas llegan?',
  '¿Cuánto cuesta el despacho?',
  '¿Cuándo me llega?',
  '¿Cómo puedo pagar?',
  '¿Puedo comprar el reloj por separado?',
  '¿Hacen boleta?',
  '¿Y si no estoy en esas comunas?',
])

export const PREGUNTAS_JUGADORES: Pregunta[] = [
  {
    pregunta: '¿Qué medidas tiene?',
    respuesta:
      'El tablero mide 50 × 50 cm, con casillas de 5,8 cm, y el rey mide 9,6 cm. La superficie es de goma tipo mousepad y las piezas son de plástico. El tablero se enrolla.',
  },
  ...TODAS_LAS_PREGUNTAS.filter((p) => PRACTICAS.has(p.pregunta)),
]
