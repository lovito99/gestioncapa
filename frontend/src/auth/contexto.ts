import { createContext } from 'react'
import type { LoginRespuesta, Usuario } from '@/types/api'
import type { EstadoLegal } from '@/types/legal'

export interface ValorAuth {
  usuario: Usuario | null
  iniciar: (respuesta: LoginRespuesta) => void
  cerrar: () => Promise<void>
  /** Cierra la sesión local y conserva el aviso para el login. */
  expirar: () => void
  consentimiento: EstadoLegal | null
  verificandoSesion: boolean
  errorSesion: boolean
  actualizarSesion: () => Promise<void>
}

export const contextoAuth = createContext<ValorAuth | null>(null)
