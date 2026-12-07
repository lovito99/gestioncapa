import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { useEnlaceCuenta } from '@/auth/useEnlaceCuenta'
import { PaginaPublica } from '@/components/layout/Pagina'
import { Boton } from '@/components/ui/Boton'
import { Cargando, ErrorCarga } from '@/components/ui/Estados'
import { mensajeDeError } from '@/lib/api'
import { capacidades } from '@/lib/capacidades'
import { cuenta } from '@/servicios/cuenta'
import { FormularioPerfil } from './FormularioPerfil'

export function PerfilPagina() {
  const { usuario } = useAuth()
  const cache = useQueryClient()
  const key = ['perfil', usuario?.id]
  const consulta = useQuery({ queryKey: key, queryFn: ({ signal }) => cuenta.perfil(signal), gcTime: 0, retry: false })

  if (consulta.isPending) return <Cargando texto="Consultando tu perfil…" />
  if (consulta.isError) return <ErrorCarga mensaje={mensajeDeError(consulta.error, 'No pudimos consultar tu perfil.')} onReintentar={consulta.refetch} />

  return <div className="mx-auto w-full max-w-204 space-y-6 px-4 py-8 wrap-anywhere sm:px-10 sm:py-10">
    <div>
      <h1 className="font-serif text-2xl font-bold text-ink">Mi perfil</h1>
      <p className="mt-1 text-sm text-muted">Mantén tus datos al día.</p>
    </div>
    <FormularioPerfil perfil={consulta.data} academico={capacidades.datosAcademicos && usuario?.rol === 'AGREMIADO'}
      alGuardar={actualizado => cache.setQueryData(key, actualizado)} />
  </div>
}

export function ConfirmarCorreoPagina() {
  const { usuario, cerrar } = useAuth()
  const [token, quitarToken] = useEnlaceCuenta()
  const [confirmado, setConfirmado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  async function confirmar() {
    if (!token) return
    setOcupado(true)
    setError('')
    try {
      const { usuarioId } = await cuenta.confirmarCorreo(token)
      quitarToken()
      setConfirmado(true)
      if (usuarioId === usuario?.id) await cerrar()
    } catch (fallo) {
      setError(mensajeDeError(fallo, 'No pudimos confirmar el correo.'))
    } finally {
      setOcupado(false)
    }
  }

  return <PaginaPublica><main className="mx-auto w-full max-w-140 space-y-4 px-4 py-8">
    <h1 className="text-2xl font-semibold">Confirmar nuevo correo</h1>
    {confirmado ? <>
      <p role="status">Tu correo se actualizó. Inicia sesión con la nueva dirección.</p>
      <Link to="/login" className="font-semibold text-brand underline">Iniciar sesión</Link>
    </> : token ? <>
      <p>Confirma el cambio de correo de tu cuenta de GestionCapa.</p>
      <Boton cargando={ocupado} onClick={() => void confirmar()}>Confirmar correo</Boton>
    </> : <p>Abre el enlace de confirmación de tu correo para continuar.</p>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
  </main></PaginaPublica>
}
