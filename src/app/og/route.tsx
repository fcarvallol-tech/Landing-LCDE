import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { FOTO_OG } from '@/lib/fotos-generadas'
import { imagenDeMarca } from '@/lib/icono-marca'
import { PRODUCTOS, formatearPrecio } from '@/lib/catalogo'
import { COMUNAS, ENVIO_GRATIS_DESDE, ZONA_ENVIO_GRATIS } from '@/lib/logistica'

/**
 * Imagen que se ve al compartir el link (1200×630), sobre todo por WhatsApp.
 *
 * Antes, si existía `public/og.jpg`, esta ruta redirigía a esa foto tal cual:
 * el link se compartía con un tablero y nada más, sin nombre, sin precio y
 * sin zona (docs/17). Ahora la foto es solo el FONDO —su mitad izquierda es
 * oscura y vacía a propósito— y encima va siempre el texto: logo, nombre de
 * la tienda, precio desde y zona de entrega.
 *
 * El precio desde sale del catálogo y la cantidad de comunas de logistica.ts,
 * así que la imagen nunca contradice a la página. Sin foto, el mismo texto
 * sobre el fondo carbón con el brillo terracota del hero.
 */

// Node y no edge: hay que leer la foto y el logo desde el disco.
export const runtime = 'nodejs'
export const contentType = 'image/png'
export const size = { width: 1200, height: 630 }

async function fondo(): Promise<string | null> {
  if (!FOTO_OG) return null
  try {
    const datos = await readFile(join(process.cwd(), 'public', FOTO_OG), 'base64')
    const tipo = FOTO_OG.endsWith('.png') ? 'image/png' : 'image/jpeg'
    return `data:${tipo};base64,${datos}`
  } catch {
    return null
  }
}

export async function GET() {
  const [foto, logo] = await Promise.all([fondo(), imagenDeMarca()])
  const desde = Math.min(...PRODUCTOS.map((p) => p.precio))

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          backgroundColor: '#1E1A17',
          // Satori falla con una propiedad en undefined: el brillo va solo si no hay foto.
          ...(foto
            ? {}
            : {
                backgroundImage:
                  'radial-gradient(circle at 74% 50%, rgba(168,69,44,0.45) 0%, rgba(168,69,44,0.12) 38%, rgba(30,26,23,0) 62%)',
              }),
          fontFamily: 'sans-serif',
        }}
      >
        {foto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={foto}
            width={1200}
            height={630}
            alt=""
            style={{ position: 'absolute', top: 0, left: 0 }}
          />
        )}

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            width: 580,
            height: '100%',
            padding: '56px 0 52px 64px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} width={88} height={88} alt="" />
            <div
              style={{
                display: 'flex',
                fontSize: 30,
                letterSpacing: 3,
                color: '#FAF3E8',
                fontWeight: 700,
                textTransform: 'uppercase',
              }}
            >
              La Casa del Estratega
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div
              style={{
                display: 'flex',
                fontSize: 54,
                lineHeight: 1.08,
                fontWeight: 900,
                color: '#FAF3E8',
              }}
            >
              Packs de ajedrez para regalar
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                gap: 16,
                marginTop: 22,
                color: '#C08A2E',
              }}
            >
              <span style={{ fontSize: 34, fontWeight: 700 }}>desde</span>
              <span style={{ fontSize: 72, fontWeight: 900 }}>{formatearPrecio(desde)}</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 26, color: '#FAF3E8' }}>
              {`Entrega en persona en ${COMUNAS.length} comunas de Santiago`}
            </div>
            <div style={{ display: 'flex', fontSize: 22, color: '#FAF3E8', opacity: 0.7, marginTop: 6 }}>
              {`Despacho gratis desde ${formatearPrecio(ENVIO_GRATIS_DESDE)} en ${ZONA_ENVIO_GRATIS}`}
            </div>
            <div style={{ display: 'flex', fontSize: 22, color: '#C08A2E', marginTop: 6 }}>
              lacasadelestratega.cl
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  )
}
