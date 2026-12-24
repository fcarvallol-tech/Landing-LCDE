'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { CATALOGO, formatearPrecio, type IdProducto } from '@/lib/catalogo'
import { calcularTotales } from '@/lib/precios'
import { sugerenciaParaEnvioGratis } from '@/lib/sugerencia'
import { agregarAlCarrito } from '@/lib/eventos'
import { useCarrito, type Lineas } from '@/components/CarritoProvider'
import { BarraEnvioGratis } from '@/components/BarraEnvioGratis'
import { FormularioEntrega } from '@/components/FormularioEntrega'
import { FotoProducto } from '@/components/FotoProducto'
import { GaleriaProducto } from '@/components/GaleriaProducto'
import { FichaMedidas } from '@/components/FichaMedidas'
import { alcanzaEnvioGratis } from '@/lib/precios'
import { TRAMOS, ZONA_ENVIO_GRATIS } from '@/lib/logistica'
import { ValorDespacho, etiquetaTotal } from '@/components/ValorDespacho'

/**
 * Ficha de producto + compra (docs/12-rediseno.md §4 y docs/13 §2).
 *
 * Se llega desde el botón "Lo quiero" de una tarjeta, o directo desde un
 * anuncio. Un solo scroll, de arriba abajo:
 *   1. Galería con todas las fotos del pack.
 *   2. Nombre, precio y qué trae, en lista.
 *   3. Ficha de medidas (la misma de /jugadores). El reloj solo no la lleva.
 *   4. "¿Es para regalo?", a la vista y no escondido dentro del formulario.
 *   5. Lo que llevas, la barra hacia el despacho gratis y "súmale el reloj".
 *   6. El formulario de entrega y pago, con su lógica intacta.
 *
 * Es independiente del carrito: lo que se elige acá no se mezcla con lo que
 * la persona haya ido juntando en el carrito, ni lo borra.
 *
 * Los montos de esta pantalla son solo para mostrar. El servidor recibe ids y
 * cantidades, y recalcula todo desde su propio catálogo.
 */
export function PantallaCompra({ id }: { id: IdProducto }) {
  const { stock, comuna } = useCarrito()
  const [lineas, setLineas] = useState<Lineas>({ [id]: 1 })
  const [esRegalo, setEsRegalo] = useState(false)
  const [mensajeRegalo, setMensajeRegalo] = useState('')

  const items = (Object.entries(lineas) as [IdProducto, number][])
    .filter(([, n]) => n > 0)
    .map(([idLinea, cantidad]) => ({ id: idLinea, cantidad }))
  const totales = calcularTotales(items, comuna)

  const agotados = useMemo(
    () =>
      new Set(
        (Object.keys(stock) as IdProducto[]).filter((idProducto) => stock[idProducto]?.agotado),
      ),
    [stock],
  )

  const principal = CATALOGO[id]
  const sugerencia = sugerenciaParaEnvioGratis(lineas, agotados)

  if (agotados.has(id)) {
    return (
      <div className="contenedor py-14">
        <div className="mx-auto max-w-lg rounded-2xl border-2 border-[var(--color-carbon)] bg-white p-6 text-center sombra-block">
          <h1 className="text-[length:var(--text-h3)]">{principal.nombre} se agotó</h1>
          <p className="mt-3">
            Se vendió la última unidad. Mira los otros packs o escríbenos por WhatsApp.
          </p>
          <Link href="/#packs" className="btn btn-primario mt-6">
            Ver los packs
          </Link>
        </div>
      </div>
    )
  }

  function sumar(idSumar: IdProducto) {
    setLineas((previas) => ({ ...previas, [idSumar]: 1 }))
    agregarAlCarrito(idSumar, CATALOGO[idSumar].nombre, CATALOGO[idSumar].precio)
  }

  function quitar(idQuitar: IdProducto) {
    setLineas((previas) => {
      const siguientes = { ...previas }
      delete siguientes[idQuitar]
      return siguientes
    })
  }

  const textoEtiqueta =
    principal.etiqueta === 'mas-elegido'
      ? 'Más elegido'
      : principal.etiqueta === 'tope-de-gama'
        ? 'El regalo grande'
        : null
  // El despacho gratis existe solo en el tramo 1. Sin comuna todavía, se dice
  // dónde aplica; con una comuna de otro tramo, no se promete.
  const textoDespachoGratis = !alcanzaEnvioGratis(principal.precio)
    ? null
    : comuna === null
      ? `Despacho gratis en ${ZONA_ENVIO_GRATIS}`
      : totales.envioEsGratis
        ? 'Despacho gratis incluido'
        : null
  const traeTablero = id !== 'reloj'

  return (
    <div className="contenedor pt-4 pb-14 lg:pt-8">
      <Link
        href="/#packs"
        className="inline-block py-2 text-sm text-[var(--color-gris)] underline underline-offset-4 hover:text-[var(--color-terracota)]"
      >
        ← Ver los otros packs
      </Link>

      {/* ── 1 a 4: la ficha ───────────────────────────────────────────── */}
      <div className="mt-2 grid items-start gap-8 lg:mt-3 lg:grid-cols-2 lg:gap-12">
        <div className="lg:sticky lg:top-24">
          <GaleriaProducto producto={principal} />
        </div>

        <div>
          {textoEtiqueta && (
            <p className="mb-2">
              <span
                className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wider uppercase ${
                  principal.etiqueta === 'tope-de-gama'
                    ? 'bg-[var(--color-dorado)] text-[var(--color-carbon)]'
                    : 'bg-[var(--color-terracota)] text-[var(--color-crema)]'
                }`}
              >
                {textoEtiqueta}
              </span>
            </p>
          )}
          <h1 className="text-[length:var(--text-h2)]">{principal.nombre}</h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="precio text-[2rem] leading-none font-extrabold text-[var(--color-carbon)]">
              {formatearPrecio(principal.precio)}
            </p>
            {textoDespachoGratis ? (
              <span className="rounded-md border border-[var(--color-exito)] px-2 py-0.5 text-[11px] font-bold tracking-wider text-[var(--color-exito)] uppercase">
                {textoDespachoGratis}
              </span>
            ) : (
              <span className="text-sm text-[var(--color-gris)]">IVA incluido</span>
            )}
          </div>

          <p className="medida mt-4 text-lg leading-relaxed">{principal.resumen}</p>

          <h2 className="mt-7 text-[1.0625rem]">Qué trae</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {principal.contenido.map((cosa) => (
              <li key={cosa} className="flex items-center gap-2.5">
                <span
                  className="grid size-5 shrink-0 place-items-center rounded-full bg-[var(--color-carbon)] text-[11px] text-[var(--color-crema)]"
                  aria-hidden="true"
                >
                  ✓
                </span>
                {cosa}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-[var(--color-gris)]">
            Recomendado desde los {principal.edadMin} años.
          </p>

          {traeTablero && (
            <>
              <h2 className="mt-7 text-[1.0625rem]">Medidas</h2>
              <FichaMedidas className="mt-3" />
            </>
          )}

          {/* ── ¿Es para regalo? ─ a la vista, no dentro del formulario. */}
          <div className="mt-7 rounded-xl border-2 border-dashed border-[var(--color-terracota)] bg-[var(--color-beige)] p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={esRegalo}
                onChange={(e) => setEsRegalo(e.target.checked)}
                className="mt-1 size-5 shrink-0 accent-[var(--color-terracota)]"
              />
              <span>
                <span className="block font-[family-name:var(--font-display)] text-[1.0625rem] text-[var(--color-carbon)]">
                  ¿Es para regalo?
                </span>
                <span className="block text-sm text-[var(--color-marron)]">
                  Márcalo y escribe el mensaje para la tarjeta.
                </span>
              </span>
            </label>

            {esRegalo && (
              <div className="mt-3">
                <label className="etiqueta" htmlFor="mensaje-regalo">
                  Mensaje para la tarjeta{' '}
                  <span className="font-normal text-[var(--color-gris)]">(opcional)</span>
                </label>
                <textarea
                  id="mensaje-regalo"
                  value={mensajeRegalo}
                  onChange={(e) => setMensajeRegalo(e.target.value)}
                  className="campo min-h-[80px] resize-y"
                  maxLength={200}
                  placeholder="Escribe aquí lo que quieres que diga la tarjeta."
                />
              </div>
            )}
          </div>

          <a href="#pedido" className="btn btn-primario mt-6 w-full text-base sm:w-auto">
            Continuar con la compra
          </a>
        </div>
      </div>

      {/* ── 5 y 6: lo que llevas y dónde te lo llevamos ────────────────── */}
      <div
        id="pedido"
        className="mt-12 grid items-start gap-8 border-t-2 border-[var(--color-carbon)] pt-10 lg:mt-16 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-12"
      >
        {/* ── Lo que llevas ──────────────────────────────────────────────── */}
        <section aria-labelledby="titulo-pedido" className="lg:sticky lg:top-24">
          <h2 id="titulo-pedido" className="text-[length:var(--text-h3)]">
            Tu pedido
          </h2>

          <ul className="mt-4 flex flex-col gap-3">
            {totales.lineas.map((linea) => {
              const producto = CATALOGO[linea.id]
              const esPrincipal = linea.id === id
              return (
                <li
                  key={linea.id}
                  className="flex items-center gap-3 rounded-xl border-2 border-[var(--color-carbon)] bg-white p-3 sombra-block-sm"
                >
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-[var(--color-beige)] sm:size-20">
                    <FotoProducto producto={producto} sizes="80px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="leading-snug font-semibold text-[var(--color-carbon)]">
                      {producto.nombre}
                    </p>
                    <p className="text-sm text-[var(--color-gris)]">{producto.trae}</p>
                    {!esPrincipal && (
                      <button
                        type="button"
                        onClick={() => quitar(linea.id)}
                        className="min-h-[32px] text-xs font-semibold text-[var(--color-gris)] underline underline-offset-2 hover:text-[var(--color-error)]"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                  <p className="precio shrink-0 self-start text-lg font-bold text-[var(--color-carbon)]">
                    {formatearPrecio(linea.total)}
                  </p>
                </li>
              )
            })}
          </ul>

          <div className="mt-4">
            <BarraEnvioGratis totales={totales} comuna={comuna} />
          </div>

          {/* El empujón: sumar sin salir de la pantalla. */}
          {sugerencia && (
            <div className="mt-4 rounded-xl border-2 border-dashed border-[var(--color-terracota)] bg-[var(--color-crema)] p-4">
              <p className="font-[family-name:var(--font-display)] text-[0.9375rem] leading-snug text-[var(--color-carbon)]">
                {textoSugerencia(
                  sugerencia.id,
                  sugerencia.daEnvioGratis,
                  totales.faltaParaEnvioGratis,
                )}
              </p>
              <div className="mt-3 flex items-center gap-3">
                <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-[var(--color-beige)]">
                  <FotoProducto producto={CATALOGO[sugerencia.id]} sizes="48px" />
                </div>
                <p className="min-w-0 flex-1 text-sm leading-snug">
                  {CATALOGO[sugerencia.id].trae}
                  <span className="precio block font-semibold text-[var(--color-carbon)]">
                    + {formatearPrecio(CATALOGO[sugerencia.id].precio)}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => sumar(sugerencia.id)}
                  className="btn btn-secundario shrink-0 px-4 py-2 text-sm"
                >
                  Agregar
                </button>
              </div>
            </div>
          )}

          <dl className="mt-4 flex flex-col gap-1 border-t border-[var(--color-beige-borde)] pt-3 text-sm">
            <div className="flex justify-between">
              <dt>Productos</dt>
              <dd className="precio font-semibold">{formatearPrecio(totales.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Despacho</dt>
              <dd className="precio font-semibold">
                <ValorDespacho totales={totales} />
              </dd>
            </div>
            <div className="mt-1 flex justify-between border-t border-[var(--color-beige-borde)] pt-2 text-base">
              <dt className="font-semibold text-[var(--color-carbon)]">{etiquetaTotal(totales)}</dt>
              <dd className="precio text-lg font-bold text-[var(--color-carbon)]">
                {formatearPrecio(totales.total)}
              </dd>
            </div>
          </dl>
        </section>

        {/* ── Dónde te lo llevamos ───────────────────────────────────────── */}
        <section
          aria-labelledby="titulo-entrega"
          className="rounded-2xl border-2 border-[var(--color-carbon)] bg-[var(--color-crema)] p-4 sombra-block sm:p-6"
        >
          <h2 id="titulo-entrega" className="text-[length:var(--text-h3)]">
            Dónde te lo llevamos
          </h2>
          <p className="mt-1 mb-5 text-sm text-[var(--color-gris)]">
            Te escribimos por WhatsApp dentro de 24 horas para coordinar día y hora.
          </p>
          <FormularioEntrega
            lineas={lineas}
            totales={totales}
            mostrarTotal
            regalo={{ esRegalo, mensaje: mensajeRegalo }}
          />
          {esRegalo && (
            <p className="mt-3 text-center text-xs text-[var(--color-gris)]">
              Va marcado como regalo.{' '}
              <a href="#mensaje-regalo" className="underline underline-offset-2">
                Cambiar
              </a>
            </p>
          )}
        </section>
      </div>
    </div>
  )
}

/**
 * Texto de la sugerencia (docs/17-revision-conversion.md §2).
 *
 * Se lidera con el producto, no con el ahorro. El despacho gratis se menciona
 * solo como remate y solo cuando lo que falta para alcanzarlo no supera el
 * costo del despacho: pedir $24.990 para ahorrar $3.990 no es un argumento.
 * Qué producto se sugiere lo sigue decidiendo src/lib/sugerencia.ts.
 */
function textoSugerencia(id: IdProducto, daEnvioGratis: boolean, falta: number | null): string {
  const argumento =
    id === 'reloj'
      ? 'Súmale el reloj: con reloj, los dos juegan contra el tiempo.'
      : `Súmale un ${CATALOGO[id].nombre}: un segundo tablero, para tener uno en casa y otro para regalar.`
  // falta es null fuera del tramo 1 o sin comuna: ahí no hay despacho gratis que ofrecer.
  const mencionarDespacho = daEnvioGratis && falta !== null && falta <= TRAMOS[0].costo
  return mencionarDespacho ? `${argumento} Y el despacho te queda gratis.` : argumento
}
