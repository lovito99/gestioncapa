<<<<<<< HEAD
import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { retornoConsentimiento } from '@/lib/consentimiento'

export function TerminosPagina() {
  const { version } = useParams()
  return <Navigate to={version ? `/terminos?${new URLSearchParams({ revision: version })}` : '/terminos'} replace />
}

export function ConsentimientoPagina() {
  const [consulta] = useSearchParams()
  return <Navigate to="/aceptar-condiciones" state={{ desde: retornoConsentimiento(consulta.get('desde')) }} replace />
=======
import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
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
  const tarjeta = 'rounded-xl border border-line bg-white p-5 sm:p-6'
  const titulo = 'mb-3 font-serif text-xl font-bold text-ink'
  return <div className="space-y-4">
    <p className="text-sm text-muted">Versión {documento.version}</p>
    <section aria-labelledby="tituloTerminos" className={tarjeta}>
      <h2 id="tituloTerminos" className={titulo}>Términos de uso</h2>
      <p className="whitespace-pre-wrap wrap-anywhere text-ink">{documento.terminos}</p>
    </section>
    <section aria-labelledby="tituloPrivacidad" className={tarjeta}>
      <h2 id="tituloPrivacidad" className={titulo}>Tratamiento de datos personales</h2>
      <p className="whitespace-pre-wrap wrap-anywhere text-ink">{documento.privacidad}</p>
    </section>
  </div>
}

export function TerminosPagina() {
  const { version } = useParams()
  const consulta = useDocumentoConsentimiento(version)
  const navegar = useNavigate()
  const ubicacion = useLocation()
  return <PaginaPublica>
    <main className="mx-auto w-full max-w-180 space-y-5 px-4 py-8">
      <button type="button" className="rounded text-sm font-semibold text-brand hover:underline"
        onClick={() => ubicacion.key === 'default' ? navegar('/') : navegar(-1)}>← Volver</button>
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
    <main className="mx-auto w-full max-w-120 px-4 py-8 sm:py-12">
      <div className="space-y-4 rounded-xl border border-line bg-white p-5">
        <h1 className="font-serif text-xl font-bold text-ink">Actualizamos los términos</h1>
        {consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorCarga onReintentar={consulta.refetch}
          mensaje={mensajeDeError(consulta.error, 'No pudimos cargar los términos.')} /> : consulta.data ? <>
          <p className="text-sm text-muted">Para continuar, lee y acepta la versión {consulta.data.version} de los términos y condiciones.</p>
          <a href={`/terminos/${encodeURIComponent(consulta.data.version)}`} target="_blank" rel="noreferrer"
            className="inline-block text-sm font-semibold text-brand underline">Leer términos y condiciones ↗</a>
          <form onSubmit={enviar} className="space-y-3">
            <label className="flex items-center gap-2.5 text-sm font-medium text-ink">
              <input type="checkbox" required checked={aceptada} onChange={evento => marcar(evento.target.checked ? version : undefined)}
                className="size-4 accent-brand" />
              Acepto la nueva versión
            </label>
            {guardar.isError && <Alerta tipo="error">{mensajeDeError(guardar.error, 'No pudimos guardar tu aceptación.')}</Alerta>}
            <Boton type="submit" className="w-full" disabled={!aceptada || consulta.isFetching} cargando={guardar.isPending}>Continuar</Boton>
          </form>
        </> : <Boton variante="secundario" onClick={() => void cache.invalidateQueries({ queryKey: ['auth', 'me'] })}>Actualizar mi sesión</Boton>}
        <button type="button" className="block w-full rounded py-2 text-center text-sm font-semibold text-brand hover:underline" onClick={() => void cerrar()}>Cerrar sesión</button>
      </div>
    </main>
  </PaginaPublica>
>>>>>>> main
}
