import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { CATALOGO, IDS_PRODUCTO, esIdProducto, formatearPrecio } from '@/lib/catalogo'
import { FOTOS_PRODUCTO } from '@/lib/fotos-generadas'

/**
 * Imagen para compartir de cada ficha (/og/cm, /og/im, …), 1200×630.
 *
 * La ficha de producto es el destino de los anuncios y de los links que
 * Felipe manda por mensaje directo (docs/13 §2): al pegar el link en WhatsApp
 * tiene que verse ESE pack, con su nombre y su precio, no la imagen general.
 *
 * Usa la primera foto del producto sobre carbón con el brillo terracota, el
 * mismo tratamiento del hero. Sin foto, solo el texto. Se genera en el build
 * (una por producto) y el precio sale del catálogo, así que nunca miente.
 */

export const runtime = 'nodejs'
export const dynamicParams = false

export function generateStaticParams() {
  return IDS_PRODUCTO.map((id) => ({ id }))
}

const TAMANO = { width: 1200, height: 630 }

export async function GET(_peticion: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!esIdProducto(id)) return new Response('No existe', { status: 404 })

  const producto = CATALOGO[id]
  const foto = FOTOS_PRODUCTO[id][0]
  let fotoDatos: string | null = null
  if (foto) {
    try {
      const archivo = await readFile(join(process.cwd(), 'public', foto), 'base64')
      const tipo = foto.endsWith('.png') ? 'image/png' : 'image/jpeg'
      fotoDatos = `data:${tipo};base64,${archivo}`
    } catch {
      fotoDatos = null
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          backgroundColor: '#1E1A17',
          backgroundImage:
            'radial-gradient(circle at 74% 50%, rgba(168,69,44,0.45) 0%, rgba(168,69,44,0.12) 38%, rgba(30,26,23,0) 62%)',
          padding: '0 56px 0 72px',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', width: 520 }}>
          <div
            style={{
              display: 'flex',
              fontSize: 24,
              letterSpacing: 4,
              color: '#C08A2E',
              fontWeight: 700,
              textTransform: 'uppercase',
            }}
          >
            La Casa del Estratega
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 62,
              lineHeight: 1.04,
              fontWeight: 900,
              color: '#FAF3E8',
              marginTop: 22,
            }}
          >
            {producto.nombre}
          </div>
          <div style={{ display: 'flex', fontSize: 30, color: '#FAF3E8', opacity: 0.75, marginTop: 18 }}>
            {producto.trae}
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 56,
              fontWeight: 900,
              color: '#C08A2E',
              marginTop: 30,
            }}
          >
            {formatearPrecio(producto.precio)}
          </div>
          <div style={{ display: 'flex', fontSize: 24, color: '#FAF3E8', opacity: 0.6, marginTop: 14 }}>
            Entrega personal en Santiago oriente
          </div>
        </div>

        {fotoDatos && (
          <div style={{ display: 'flex', flex: 1, justifyContent: 'center' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fotoDatos} width={560} height={560} alt="" />
          </div>
        )}
      </div>
    ),
    TAMANO,
  )
}
