import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { esApiError } from '@/lib/api'
import { sesion } from '@/lib/sesion'
import { cerrarSesionEnServidor, useVerificarSesion } from '@/servicios/auth'
import type { LoginRespuesta, Usuario } from '@/types/api'
import { contextoAuth } from './contexto'
import { cancelarGoogle } from '@/servicios/authGoogle'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [usuario, setUsuario] = useState<Usuario | null>(() => {
    const guardado = sesion.obtenerUsuario()
    if (guardado && sesion.expirada()) {
      sesion.expirar()
      return null
    }
    return guardado
  })
  const verificacion = useVerificarSesion(usuario?.id ?? null)
  const usuarioActual = usuario ? verificacion.data?.usuario ?? usuario : null
  const [legalInvalidado, setLegalInvalidado] = useState(false)
  const { refetch } = verificacion
  const actualizarSesion = useCallback(async () => {
    const resultado = await refetch()
    setLegalInvalidado(!resultado.isSuccess)
  }, [refetch])
  useEffect(() => {
    const actualizar = () => {
      if (!usuario) return
      setLegalInvalidado(true)
      void actualizarSesion()
    }
    window.addEventListener('gc:consentimiento', actualizar)
    return () => window.removeEventListener('gc:consentimiento', actualizar)
  }, [usuario, actualizarSesion])

  const iniciar = useCallback(({ token, usuario }: LoginRespuesta) => {
    void cancelarGoogle()
    queryClient.clear()
    sesion.guardar(token, usuario)
    setUsuario(usuario)
    setLegalInvalidado(false)
  }, [queryClient])

  const cerrar = useCallback(async () => {
    void cancelarGoogle()
    const confirmada = await cerrarSesionEnServidor()
    sesion.cerrar()
    queryClient.clear()
    setUsuario(null)
    toast.dismiss()
    if (!confirmada) toast.error('Cerraste la sesión en este dispositivo. El servidor no confirmó la revocación.')
  }, [queryClient])

  const expirar = useCallback(() => {
    void cancelarGoogle()
    sesion.expirar()
    queryClient.clear()
    setUsuario(null)
  }, [queryClient])

  useEffect(() => {
    if (usuario && esApiError(verificacion.error) && verificacion.error.status === 401) expirar()
  }, [usuario, verificacion.error, expirar])

  const consentimiento = !legalInvalidado && !verificacion.isError ? verificacion.data?.consentimiento ?? null : null
  const valor = useMemo(() => ({ usuario: usuarioActual, iniciar, cerrar, expirar, consentimiento,
    verificandoSesion: verificacion.isFetching, errorSesion: verificacion.isError || legalInvalidado, actualizarSesion }),
  [usuarioActual, iniciar, cerrar, expirar, consentimiento, verificacion.isFetching, verificacion.isError, legalInvalidado, actualizarSesion])
  return <contextoAuth.Provider value={valor}>{children}</contextoAuth.Provider>
}
