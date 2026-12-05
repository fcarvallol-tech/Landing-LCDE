import { obtenerEstadoProductos } from '@/lib/datos'
import { TITULARES, type CampanaPortada } from '@/lib/campanas'
import { CarritoProvider } from '@/components/CarritoProvider'
import { BarraAnuncio } from '@/components/BarraAnuncio'
import { Encabezado } from '@/components/Encabezado'
import { PanelCarrito } from '@/components/PanelCarrito'
import { BarraCompraMovil } from '@/components/BarraCompraMovil'
import { PieDePagina } from '@/components/PieDePagina'
import { DatosEstructurados } from '@/components/DatosEstructurados'
import { Hero } from '@/components/secciones/Hero'
import { FranjaConfianza } from '@/components/secciones/FranjaConfianza'
import { Beneficios } from '@/components/secciones/Beneficios'
import { Packs } from '@/components/secciones/Packs'
import { ComoFunciona } from '@/components/secciones/ComoFunciona'
import { NotaDelDueno } from '@/components/secciones/NotaDelDueno'
import { NoNecesitasSaber } from '@/components/secciones/NoNecesitasSaber'
import { Cobertura } from '@/components/secciones/Cobertura'
import { Preguntas } from '@/components/secciones/Preguntas'
import { Cierre } from '@/components/secciones/Cierre'

/**
 * La portada completa. La usan `/` y las variantes por campaña
 * (`/?c=juntos`, que el proxy sirve desde /campana/juntos): lo único que
 * cambia entre ellas es el titular.
 *
 * El stock se lee en el servidor y baja al cliente ya calculado. El navegador
 * nunca habla con Supabase.
 *
 * Orden (docs/13 §5): los packs van inmediatamente después del hero, para
 * que asomen en la primera pantalla. Fondos alternados entre crema y carbón
 * para dar ritmo: el hero, "Por qué el ajedrez", "Cómo funciona", la
 * marquesina de cobertura y el cierre van oscuros.
 */
export async function Portada({ campana }: { campana: CampanaPortada }) {
  const stock = await obtenerEstadoProductos()

  return (
    <CarritoProvider stock={stock}>
      <DatosEstructurados stock={stock} />

      <BarraAnuncio integrada />
      <Encabezado
        sobreOscuro
        inicio="#inicio"
        enlaces={[
          { href: '#packs', texto: 'Los packs' },
          { href: '#beneficios', texto: 'Por qué ajedrez' },
        ]}
      />

      <main id="contenido">
        <Hero titular={TITULARES[campana]} />
        <Packs />
        <FranjaConfianza />
        <NotaDelDueno />
        <Beneficios />
        <NoNecesitasSaber />
        <ComoFunciona />
        <Cobertura />
        <Preguntas />
        <Cierre />
      </main>

      <PieDePagina />

      {/* Deja aire al final para que la barra fija no tape el pie en mobile. */}
      <div className="espacio-barra-movil bg-[var(--color-carbon)]" aria-hidden="true" />

      <PanelCarrito />
      <BarraCompraMovil />
    </CarritoProvider>
  )
}
