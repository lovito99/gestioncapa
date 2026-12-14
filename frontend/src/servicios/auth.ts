import { useMutation, useQuery } from '@tanstack/react-query'
import { esApiError, api } from '@/lib/api'
import type { LoginRespuesta, RegistroEntrada, Usuario } from '@/types/api'
import type { EstadoLegal } from '@/types/legal'

export interface Credenciales {
  email: string
  password: string
}

export function useLogin() {
  return useMutation({
    mutationFn: async (credenciales: Credenciales) => {
      const { data } = await api.post<LoginRespuesta>('/auth/login', credenciales)
      return data
    },
  })
}

/** Crea la cuenta del agremiado y devuelve su sesión iniciada. */
export function useRegistro() {
  return useMutation({
    mutationFn: async (entrada: RegistroEntrada) => {
      const { data } = await api.post<LoginRespuesta>('/auth/registro', entrada)
      return data
    },
  })
}

export async function cerrarSesionEnServidor() {
  try {
    await api.post('/auth/logout')
    return true
  } catch (error) {
    // Un 401 ya impide usar esa credencial. En red o 503 solo consta el cierre local.
    return esApiError(error) && error.status === 401
  }
}

/**
 * Confirma con el servidor que la sesión sigue vigente (token aceptado y usuario
 * activo). Si responde 401, el interceptor de la API lleva al login.
 */
export function useVerificarSesion(usuarioId: string | null) {
  return useQuery({
    queryKey: ['auth', 'me', usuarioId],
    queryFn: async () => (await api.get<{ usuario: Usuario; consentimiento: EstadoLegal }>('/auth/me')).data,
    enabled: usuarioId !== null,
    staleTime: 0,
    refetchOnWindowFocus: 'always',
    retry: false,
  })
}
