import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Alerta } from '@/components/ui/Alerta'
import { Boton } from '@/components/ui/Boton'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { esApiError, mensajeDeError } from '@/lib/api'
import { retornoConsentimiento } from '@/lib/consentimiento'
import { CPPP } from '@/lib/cppp'
import { aceptarDocumento, useDocumentoConsentimiento, type DocumentoConsentimiento } from '@/servicios/consentimiento'

function TextoConsentimiento({ documento }: { documento: DocumentoConsentimiento }) {
  return <div className="space-y-4 rounded-xl border border-line bg-white p-5 sm:p-6">
    <p className="text-sm text-muted">Versión {documento.version}</p>
    <section aria-labelledby="tituloTerminos">
      <h2 id="tituloTerminos" className="mb-2 text-lg font-semibold">Términos de uso</h2>
      <p className="whitespace-pre-wrap wrap-anywhere text-ink">{documento.terminos}</p>
    </section>
    <section aria-labelledby="tituloPrivacidad">
      <h2 id="tituloPrivacidad" className="mb-2 text-lg font-semibold">Tratamiento de datos personales</h2>
      <p className="whitespace-pre-wrap wrap-anywhere text-ink">{documento.privacidad}</p>
    </section>
  </div>
}

export function TerminosPagina() {
  const { version } = useParams()
  const consulta = useDocumentoConsentimiento(version)
  return <PaginaPublica>
    <main className="mx-auto w-full max-w-180 space-y-5 px-4 py-8">
      <h1 className="font-serif text-2xl font-bold text-ink">Términos y condiciones</h1>
      {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga onReintentar={consulta.refetch}
        mensaje={mensajeDeError(consulta.error, 'No pudimos cargar los términos.')} /> : consulta.data ?
        <TextoConsentimiento documento={consulta.data} /> : <p className="text-muted">
          El CPPP tiene pendiente publicar los términos de capacitaciones. Consulta el{' '}
          <a href={CPPP.avisoPrivacidad} className="font-semibold text-brand underline">aviso de privacidad institucional</a>.
        </p>}
    </main>
  </PaginaPublica>
}

export function ConsentimientoPagina() {
  const { usuario, cerrar } = useAuth()
  const [consultaUrl] = useSearchParams()
  const destino = retornoConsentimiento(consultaUrl.get('desde'))
  if (!usuario) return <Navigate to="/login" replace />
  if (!usuario.consentimientoPendiente) return <Navigate to={destino} replace />
  return <FormularioConsentimiento cerrar={cerrar} />
}

function FormularioConsentimiento({ cerrar }: { cerrar: () => Promise<void> }) {
  const consulta = useDocumentoConsentimiento()
  const [versionMarcada, marcar] = useState<string>()
  const cache = useQueryClient()
  const version = consulta.data?.version
  const aceptada = Boolean(version && versionMarcada === version)
  const guardar = useMutation({ mutationFn: aceptarDocumento,
    onSuccess: () => cache.invalidateQueries({ queryKey: ['auth', 'me'] }),
    onError: async error => {
      if (!esApiError(error, 'CONSENTIMIENTO_DESACTUALIZADO')) return
      marcar(undefined)
      await consulta.refetch()
      await cache.invalidateQueries({ queryKey: ['auth', 'me'] })
    },
  })
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (aceptada && version) guardar.mutate(version)
  }

  return <PaginaPublica>
    <main className="mx-auto w-full max-w-180 space-y-5 px-4 py-8">
      <h1 className="font-serif text-2xl font-bold text-ink">Revisa los términos vigentes</h1>
      {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga onReintentar={consulta.refetch}
        mensaje={mensajeDeError(consulta.error, 'No pudimos cargar los términos.')} /> : consulta.data ? <>
        <TextoConsentimiento documento={consulta.data} />
        <form onSubmit={enviar} className="space-y-4">
          <label className="flex items-start gap-2 font-medium text-ink">
            <input type="checkbox" required checked={aceptada} onChange={evento => marcar(evento.target.checked ? version : undefined)}
              className="mt-1 size-4 accent-brand" />
            He leído y acepto los términos y condiciones y el tratamiento de mis datos personales.
          </label>
          {guardar.isError && <Alerta tipo="error">{mensajeDeError(guardar.error, 'No pudimos guardar tu aceptación.')}</Alerta>}
          <Boton type="submit" disabled={!aceptada || consulta.isFetching} cargando={guardar.isPending}>Aceptar y continuar</Boton>
        </form>
      </> : <Boton variante="secundario" onClick={() => void cache.invalidateQueries({ queryKey: ['auth', 'me'] })}>Actualizar mi sesión</Boton>}
      <Boton variante="secundario" onClick={() => void cerrar()}>Cerrar sesión</Boton>
    </main>
  </PaginaPublica>
}
