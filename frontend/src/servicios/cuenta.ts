import type { DatosAcademicos } from '@/lib/academico'
import { api } from '@/lib/api'

export type Perfil = { nombre: string; dni: string | null; email: string; celular: string | null; tieneContrasena: boolean } & Partial<DatosAcademicos>
type Confirmacion = { usuarioId: string }

export const cuenta = {
  async recuperar(email: string) { await api.post('/auth/recuperar', { email }) },
  async restablecer(token: string, password: string) {
    return (await api.post<Confirmacion>('/auth/recuperar/confirmar', { token, password })).data
  },
  async cambiarTemporal(password: string) { await api.post('/auth/contrasena-temporal', { password }) },
  async perfil(signal: AbortSignal) {
    return (await api.get<Perfil>('/perfil', { signal })).data
  },
  async editarTelefono(celular: string) {
    return (await api.patch<Perfil>('/perfil', { celular })).data
  },
  async editarAcademico(datos: DatosAcademicos) {
    return (await api.patch<Perfil>('/perfil/academico', datos)).data
  },
  async solicitarCorreo(email: string, password?: string) {
    await api.post('/perfil/correo', { email, password })
  },
  async confirmarCorreo(token: string) {
    return (await api.post<Confirmacion>('/perfil/correo/confirmar', { token })).data
  },
}
