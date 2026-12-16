import { HttpResponse } from 'msw'
import { participantes, usuarios } from './datos'
import type { Rol } from '@/types/api'

export const API = import.meta.env.VITE_API_URL ?? '/api'

/** Respuesta de error con el formato del backend: `{ code, message, fields? }`. */
export const fallo = (status: number, code: string, message: string, fields?: Record<string, string>) =>
  HttpResponse.json({ code, message, ...(fields && { fields }) }, { status })

export function sesionDe(request: Request, roles?: Rol[]) {
  const usuario = usuarios.find(u => u.activo !== false && request.headers.get('Authorization') === `Bearer demo-${u.id}`)
  if (!usuario) return { error: fallo(401, 'NO_AUTENTICADO', 'Tu sesión expiró. Vuelve a iniciar sesión.') }
  if (roles && !roles.includes(usuario.rol)) return { error: fallo(403, 'SIN_PERMISO', 'No tienes permiso para realizar esta acción.') }
  return { usuario }
}

export const nombreDe = (id: string) => usuarios.find(u => u.id === id)?.nombre ?? participantes.find(p => p.id === id)?.nombre ?? id
