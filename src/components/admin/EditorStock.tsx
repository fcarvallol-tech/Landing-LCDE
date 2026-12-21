'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CATALOGO, esIdProducto } from '@/lib/catalogo'
import { COOKIE_CSRF } from '@/lib/sesion'
import {
  NOMBRE_COMPONENTE,
  disponibilidadDerivada,
  esIdComponente,
  type IdComponente,
} from '@/lib/inventario'
import type { FilaComponente, InventarioAdmin } from '@/lib/tipos'

/**
 * Editor de stock por componentes (docs/14 §Panel: requisito duro).
 *
 * Felipe no cuenta packs: cuenta juegos, bolsos y relojes. Escribe esos tres
 * números acá, sin tocar código y sin entrar nunca a Supabase. Debajo, una
 * tabla de solo lectura le muestra cuántos packs de cada uno salen con eso,
 * y cómo quedaría si guarda lo que acaba de escribir: sin esa tabla no es
 * obvio que bajar los bolsos a 2 deja el Completo en 2.
 */

const UMBRAL_STOCK_BAJO = 5

const AYUDA: Record<IdComponente, string> = {
  juego: 'Tablero + piezas. Va en el Esencial y en los packs Portátil, Desafío y Completo.',
  bolso: 'El mismo bolso para el Portátil y el Completo.',
  reloj: 'Va en el Desafío, en el Completo y se vende suelto.',
}

function etiquetaComponente(id: IdComponente): string {
  const plural = NOMBRE_COMPONENTE[id].plural
  return plural.charAt(0).toUpperCase() + plural.slice(1)
}

function enteroValido(valor: string): number | null {
  if (valor.trim() === '') return null
  const n = Number(valor)
  return Number.isInteger(n) && n >= 0 && n <= 100000 ? n : null
}

export function EditorStock({ inventario }: { inventario: InventarioAdmin }) {
  const { componentes, productos, recetas, disponibles } = inventario

  const [valores, setValores] = useState<Partial<Record<IdComponente, string>>>(() =>
    Object.fromEntries(componentes.map((c) => [c.id, String(c.stock)])),
  )

  const guardado = useMemo(
    () => Object.fromEntries(componentes.map((c) => [c.id, c.stock])) as Record<string, number>,
    [componentes],
  )

  // Lo escrito, con lo guardado como respaldo si el campo no es un número.
  const escrito = useMemo(() => {
    const resultado: Record<string, number> = { ...guardado }
    for (const c of componentes) {
      const n = enteroValido(valores[c.id] ?? '')
      if (n !== null) resultado[c.id] = n
    }
    return resultado
  }, [componentes, guardado, valores])

  const hayCambios = componentes.some((c) => escrito[c.id] !== c.stock)
  const vistaPrevia = useMemo(() => disponibilidadDerivada(recetas, escrito), [recetas, escrito])

  return (
    <div className="rounded-xl border border-[var(--color-beige-borde)] bg-white p-4">
      <h2 className="text-lg">Stock</h2>
      <p className="mt-1 text-sm text-[var(--color-gris)]">
        Cuenta las piezas sueltas que tienes y escribe el número. Los packs se arman con
        ellas: no hay que contarlos aparte. Se guarda al instante y la página pública se
        actualiza dentro del minuto.
      </p>

      <ul className="mt-4 flex flex-col divide-y divide-[var(--color-beige-borde)]">
        {componentes.map((componente) => (
          <li key={componente.id}>
            <FilaStock
              componente={componente}
              valor={valores[componente.id] ?? ''}
              onCambio={(v) => setValores((previos) => ({ ...previos, [componente.id]: v }))}
            />
          </li>
        ))}
      </ul>

      <h3 className="mt-6 text-base">Cuántos packs salen</h3>
      <p className="mt-1 text-sm text-[var(--color-gris)]">
        Solo lectura. Cada pack queda limitado por la pieza que menos tienes.
        {hayCambios && ' La flecha muestra cómo quedaría si guardas lo que escribiste.'}
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-[var(--color-gris)]">
            <tr className="border-b border-[var(--color-beige-borde)]">
              <th scope="col" className="py-2 pr-3 font-medium">
                Producto
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                Lleva
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Disponibles
              </th>
              <th scope="col" className="py-2 font-medium">
                En la página
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-beige-borde)]">
            {productos.map((producto) => {
              const id = producto.id
              const nombre = esIdProducto(id) ? CATALOGO[id].nombre : producto.nombre
              const lleva = recetas
                .filter((r) => r.producto_id === id)
                .map((r) =>
                  esIdComponente(r.componente_id)
                    ? NOMBRE_COMPONENTE[r.componente_id].singular
                    : r.componente_id,
                )
                .join(' + ')
              const ahora = disponibles[id] ?? 0
              const despues = vistaPrevia[id] ?? 0
              const cifra = hayCambios && despues !== ahora ? despues : ahora

              return (
                <tr key={id}>
                  <td className="py-2 pr-3 font-medium text-[var(--color-carbon)]">{nombre}</td>
                  <td className="py-2 pr-3 text-[var(--color-gris)]">{lleva || '—'}</td>
                  <td className="numeros py-2 pr-3 text-right">
                    {hayCambios && despues !== ahora ? (
                      <>
                        <span className="text-[var(--color-gris)]">{ahora}</span>
                        <span aria-hidden="true"> → </span>
                        <span className="sr-only"> pasaría a </span>
                        <strong>{despues}</strong>
                      </>
                    ) : (
                      ahora
                    )}
                  </td>
                  <td className="py-2">{enLaPagina(producto.activo, cifra)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-4 rounded-lg bg-[var(--color-beige)] p-3 text-xs leading-relaxed text-[var(--color-marron)]">
        Con 0 disponibles el producto aparece en gris y no se puede comprar. Entre 1 y 5 se
        muestra “Últimas N unidades”. Sobre 5 no se muestra ningún número. Si te quedas sin
        relojes, el Desafío, el Completo y el reloj suelto se agotan solos; el Esencial y el Portátil
        siguen a la venta.
      </p>
    </div>
  )
}

function enLaPagina(activo: boolean, disponibles: number): string {
  if (!activo) return 'Desactivado'
  if (disponibles <= 0) return 'Agotado'
  if (disponibles === 1) return 'Última unidad'
  if (disponibles <= UMBRAL_STOCK_BAJO) return `Últimas ${disponibles} unidades`
  return 'A la venta'
}

function FilaStock({
  componente,
  valor,
  onCambio,
}: {
  componente: FilaComponente
  valor: string
  onCambio: (valor: string) => void
}) {
  const router = useRouter()
  const [estado, setEstado] = useState<'quieto' | 'guardando' | 'listo' | 'error'>(
    'quieto',
  )
  const [mensaje, setMensaje] = useState<string | null>(null)

  const cambiado = String(componente.stock) !== valor

  async function guardar() {
    const numero = enteroValido(valor)
    if (numero === null) {
      setEstado('error')
      setMensaje('Escribe un número entero, 0 o más.')
      return
    }

    setEstado('guardando')
    setMensaje(null)

    const csrf =
      document.cookie
        .split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith(`${COOKIE_CSRF}=`))
        ?.slice(COOKIE_CSRF.length + 1) ?? ''

    try {
      const respuesta = await fetch('/api/admin/acciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accion: 'stock',
          componenteId: componente.id,
          stock: numero,
          csrf: decodeURIComponent(csrf),
        }),
      })

      if (!respuesta.ok) {
        const cuerpo = (await respuesta.json().catch(() => null)) as {
          mensaje?: string
        } | null
        setEstado('error')
        setMensaje(cuerpo?.mensaje ?? 'No se pudo guardar.')
        return
      }

      setEstado('listo')
      setMensaje('Guardado')
      router.refresh()
      setTimeout(() => setEstado('quieto'), 2000)
    } catch {
      setEstado('error')
      setMensaje('Se cortó la conexión.')
    }
  }

  const idCampo = `stock-${componente.id}`
  const idAyuda = `${idCampo}-ayuda`

  return (
    <div className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <label htmlFor={idCampo} className="block font-medium text-[var(--color-carbon)]">
          {etiquetaComponente(componente.id)}
        </label>
        <p id={idAyuda} className="text-sm text-[var(--color-gris)]">
          {AYUDA[componente.id]}
        </p>
      </div>

      <input
        id={idCampo}
        aria-describedby={idAyuda}
        type="number"
        inputMode="numeric"
        min={0}
        max={100000}
        step={1}
        value={valor}
        onChange={(e) => {
          onCambio(e.target.value)
          setEstado('quieto')
          setMensaje(null)
        }}
        className="campo numeros w-24 text-center"
      />

      <button
        type="button"
        onClick={guardar}
        disabled={!cambiado || estado === 'guardando'}
        className="btn btn-primario min-h-[44px] px-4 text-sm"
      >
        {estado === 'guardando' ? 'Guardando…' : 'Guardar'}
      </button>

      <p
        aria-live="polite"
        className={`w-full text-sm sm:w-auto ${
          estado === 'error'
            ? 'font-semibold text-[var(--color-error)]'
            : 'text-[var(--color-exito)]'
        }`}
      >
        {mensaje}
      </p>
    </div>
  )
}
