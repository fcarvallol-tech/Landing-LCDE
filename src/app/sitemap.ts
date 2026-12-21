import type { MetadataRoute } from 'next'
import { SITIO_URL } from '@/lib/sitio'
import { IDS_PRODUCTO, rutaProducto } from '@/lib/catalogo'

/** Sitemap: la landing, /jugadores, las fichas de producto y los dos textos legales. */
export default function sitemap(): MetadataRoute.Sitemap {
  const ahora = new Date()

  return [
    { url: SITIO_URL, lastModified: ahora, changeFrequency: 'weekly', priority: 1 },
    {
      url: `${SITIO_URL}/jugadores`,
      lastModified: ahora,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    ...IDS_PRODUCTO.map((id) => ({
      url: `${SITIO_URL}${rutaProducto(id)}`,
      lastModified: ahora,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
    {
      url: `${SITIO_URL}/terminos`,
      lastModified: ahora,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${SITIO_URL}/privacidad`,
      lastModified: ahora,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ]
}
