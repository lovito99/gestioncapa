import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { inicioPorRol } from '@/auth/inicioPorRol'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Boton } from '@/components/ui/Boton'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { Alerta } from '@/components/ui/Alerta'
import { CasillasLegales } from '@/components/legal/CasillasLegales'
import { aceptarCondiciones, useTextosLegales } from '@/servicios/legal'
import { destinoLegalSeguro } from '@/lib/legal'
import { esApiError, mensajeDeError } from '@/lib/api'

export function AceptarCondicionesPagina() {
  const { usuario, consentimiento, verificandoSesion, errorSesion, actualizarSesion, cerrar } = useAuth()
  const ubicacion = useLocation()
  const navegar = useNavigate()
  const textos = useTextosLegales()
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  if (!usuario) return <Navigate to="/login" replace />
  const destino = destinoLegalSeguro(ubicacion.state?.desde, inicioPorRol(usuario))
  if (!verificandoSesion && !errorSesion && consentimiento && !consentimiento.requiereAceptacion) return <Navigate to={destino} replace />

  async function aceptar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    if (!textos.data || datos.get('aceptaTerminos') !== 'on' || datos.get('aceptaPrivacidad') !== 'on') {
      setError('Marca ambas decisiones después de leer los textos para continuar.')
      return
    }
    setError(''); setOcupado(true)
    try {
      await aceptarCondiciones({ revisionLegal: textos.data.revision, aceptaTerminos: true, aceptaPrivacidad: true })
      await actualizarSesion()
    } catch (fallo) {
      if (esApiError(fallo, 'VERSION_LEGAL_CAMBIO')) await textos.refetch()
      setError(mensajeDeError(fallo, 'No se pudo confirmar la aceptación. Reintenta.'))
    } finally { setOcupado(false) }
  }

  return <PaginaPublica><main className="mx-auto w-full max-w-180 space-y-5 px-4 py-8">
    <h1 className="font-serif text-2xl font-bold text-ink">Revisa los textos para continuar</h1>
    <p>Se requiere tu aceptación de la versión vigente antes de usar las funciones privadas. Puedes leer los textos o cerrar sesión sin aceptarlos.</p>
    {verificandoSesion && <Cargando texto="Comprobando tu aceptación…" />}
    {errorSesion && <ErrorCarga mensaje="No pudimos comprobar tu estado. Reintenta antes de continuar." onReintentar={() => { void actualizarSesion() }} />}
    {textos.isPending ? <Cargando /> : textos.isError
      ? <ErrorCarga mensaje={mensajeDeError(textos.error, 'Los textos no están disponibles.')} onReintentar={() => { void textos.refetch() }} />
      : <form key={textos.data.revision} onSubmit={aceptar} className="space-y-5 rounded-xl border border-line bg-white p-5">
        <CasillasLegales paquete={textos.data} terminos={{ name: 'aceptaTerminos' }} privacidad={{ name: 'aceptaPrivacidad' }} />
        {error && <Alerta tipo="error">{error}</Alerta>}
        <Boton type="submit" cargando={ocupado}>Aceptar y continuar</Boton>
      </form>}
    <Boton variante="secundario" onClick={() => { void cerrar().then(() => navegar('/login', { replace: true })) }}>Cerrar sesión</Boton>
  </main></PaginaPublica>
}
