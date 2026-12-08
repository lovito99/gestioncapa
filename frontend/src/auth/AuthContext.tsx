import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { esApiError } from '@/lib/api'
import { sesion } from '@/lib/sesion'
import { cerrarSesionEnServidor, useVerificarSesion } from '@/servicios/auth'
import type { LoginRespuesta, Usuario } from '@/types/api'
import { contextoAuth } from './contexto'
import { cancelarGoogle } from '@/servicios/authGoogle'
import { Cargando } from '@/components/ui/Estados'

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
  const verificacion = useVerificarSesion(usuario !== null)
  const usuarioActual = usuario ? verificacion.data ?? usuario : null

  const iniciar = useCallback(({ token, usuario }: LoginRespuesta) => {
    void cancelarGoogle()
    sesion.guardar(token, usuario)
    setUsuario(usuario)
  }, [])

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

  const valor = useMemo(() => ({ usuario: usuarioActual, iniciar, cerrar, expirar }), [usuarioActual, iniciar, cerrar, expirar])
  if (usuario && verificacion.isPending) return <Cargando texto="Verificando sesión…" />
  return <contextoAuth.Provider value={valor}>{children}</contextoAuth.Provider>
}
