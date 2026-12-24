import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { obtenerEstadoProductos } from '@/lib/datos'
import { CATALOGO, PRODUCTOS, formatearPrecio, idPorSlug, rutaProducto } from '@/lib/catalogo'
import { alcanzaEnvioGratis } from '@/lib/precios'
import { ENVIO_GRATIS_DESDE, ZONA_ENVIO_GRATIS } from '@/lib/logistica'
import { NEGOCIO } from '@/lib/negocio'
import { SITIO_URL } from '@/lib/sitio'
import { CarritoProvider } from '@/components/CarritoProvider'
import { BarraAnuncio } from '@/components/BarraAnuncio'
import { Encabezado } from '@/components/Encabezado'
import { PanelCarrito } from '@/components/PanelCarrito'
import { PieDePagina } from '@/components/PieDePagina'
import { PantallaCompra } from '@/components/PantallaCompra'

/**
 * /comprar/[slug] — ficha de producto + compra (docs/12 §4 y docs/13 §2).
 *
 * El slug es legible (/comprar/pack-portatil); el id interno (`cm`) no sale en
 * la URL. Si llega el id viejo, next.config.ts redirige al slug con 301.
 *
 * Una por producto, pre-generadas en el build y revalidadas cada 60 segundos,
 * igual que la portada: el stock que se ve es el del último minuto. Igual
 * el servidor lo vuelve a verificar al crear el pago.
 *
 * Es el destino de los anuncios y de los links que Felipe manda por mensaje
 * directo, así que cada una tiene su propio <title>, descripción e imagen
 * para compartir (/og/[id]). Desde docs/13 se indexa: ya no es solo un paso
 * de compra, es la página de ese pack.
 */
export const revalidate = 60
export const dynamicParams = false

export function generateStaticParams() {
  return PRODUCTOS.map(({ slug }) => ({ slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const id = idPorSlug((await params).slug)
  if (!id) return {}
  const producto = CATALOGO[id]
  const precio = formatearPrecio(producto.precio)
  const titulo = `${producto.nombre} · ${precio}`
  const despacho =
    alcanzaEnvioGratis(producto.precio)
      ? `Despacho gratis en ${ZONA_ENVIO_GRATIS}.`
      : `Despacho gratis desde ${formatearPrecio(ENVIO_GRATIS_DESDE)} en ${ZONA_ENVIO_GRATIS}.`
  const descripcion = `${producto.trae}, ${precio}. ${producto.resumen} Entrega personal en Santiago. ${despacho}`
  const url = `${SITIO_URL}${rutaProducto(id)}`
  const imagen = { url: `/og/${id}`, width: 1200, height: 630, alt: producto.alt }

  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: rutaProducto(id) },
    openGraph: {
      type: 'website',
      locale: 'es_CL',
      url,
      siteName: NEGOCIO.nombre,
      title: `${titulo} — ${NEGOCIO.nombre}`,
      description: descripcion,
      images: [imagen],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${titulo} — ${NEGOCIO.nombre}`,
      description: descripcion,
      images: [imagen.url],
    },
  }
}

export default async function PaginaComprar({ params }: { params: Promise<{ slug: string }> }) {
  const id = idPorSlug((await params).slug)
  if (!id) notFound()

  const stock = await obtenerEstadoProductos()

  return (
    <CarritoProvider stock={stock}>
      <BarraAnuncio />
      <Encabezado
        enlaces={[
          { href: '/#packs', texto: 'Los packs' },
          { href: '/#beneficios', texto: 'Por qué ajedrez' },
        ]}
      />

      <main id="contenido">
        <PantallaCompra id={id} />
      </main>

      <PieDePagina />
      <PanelCarrito />
    </CarritoProvider>
  )
}
