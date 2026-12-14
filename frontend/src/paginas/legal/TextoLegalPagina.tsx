import { useSearchParams } from 'react-router-dom'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { EnlacesLegales } from '@/components/legal/EnlacesLegales'
import { useTextosLegales } from '@/servicios/legal'
import { mensajeDeError } from '@/lib/api'

export function TextoLegalPagina({ tipo }: { tipo: 'terminos' | 'privacidad' }) {
  const [consulta] = useSearchParams()
  const textos = useTextosLegales(consulta.get('revision'))
  const texto = textos.data?.[tipo]
  return <PaginaPublica><main className="mx-auto w-full max-w-240 px-4 py-8 sm:px-8">
    <EnlacesLegales />
    <h1 className="mt-6 font-serif text-2xl font-bold text-ink">{tipo === 'terminos' ? 'Términos y condiciones' : 'Información de datos personales'}</h1>
    {textos.isPending ? <Cargando texto="Cargando texto…" /> : textos.isError
      ? <ErrorCarga mensaje={mensajeDeError(textos.error, 'No pudimos cargar los textos.')} onReintentar={() => { void textos.refetch() }} />
      : texto && <article className="mt-5 space-y-4 text-ink">
        <h2 className="text-xl font-semibold">{texto.titulo}</h2>
        <p className="text-sm text-muted">Versión {texto.version} · Publicada el {new Intl.DateTimeFormat('es-PE', {
          timeZone: 'America/Lima', dateStyle: 'long', timeStyle: 'short',
        }).format(new Date(textos.data.publicadaEn))} (Lima)</p>
        {texto.contenido.split(/\n\s*\n/).map((parrafo, indice) => <p key={indice} className="whitespace-pre-wrap leading-7 wrap-anywhere">{parrafo}</p>)}
      </article>}
  </main></PaginaPublica>
}
