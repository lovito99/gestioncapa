import { api } from '@/lib/api'
import type { SolicitudEspera } from './salaJitsi'
import type { CredencialReunion, PoliticasReunion } from './reuniones'

/** Figma 14/12 · Invitados a la sala virtual: entran con un enlace de un solo uso y sala de espera. */
export type ModoEspera = 'INVITADOS' | 'TODOS'
export type Invitacion = { titulo: string; sesion: string; inicioProgramado: string; grabacionPrevista?: boolean }
export type CredencialInvitado = CredencialReunion & { identificador: string; politicas: PoliticasReunion }

/** El backend identifica así a quien entra con enlace; la sala de espera lo marca como invitado. */
export const esInvitado = (usuarioIdentificador?: string) => Boolean(usuarioIdentificador?.startsWith('invitado-'))
export const enlaceInvitado = (codigo: string) => `${window.location.origin}/sala/i/${encodeURIComponent(codigo)}`

/** La identidad firmada distingue las visitas de los inscritos, incluso si comparten nombre. */
export function solicitudesVisibles(modo: ModoEspera, solicitudes: SolicitudEspera[]) {
  return modo === 'TODOS' ? solicitudes : solicitudes.filter(solicitud => esInvitado(solicitud.usuarioIdentificador))
}

export const invitados = {
  generar: async (reunionId: string) => (await api.post<{ codigo: string }>(`/reuniones/${reunionId}/invitaciones`)).data,
  cambiarEspera: async (reunionId: string, modo: ModoEspera) =>
    (await api.put<{ modo: ModoEspera }>(`/reuniones/${reunionId}/sala-espera`, { modo })).data,
  consultar: async (codigo: string) => (await api.get<Invitacion>(`/publico/invitaciones/${encodeURIComponent(codigo)}`)).data,
  credencial: async (codigo: string, nombre: string, aceptaGrabacion?: boolean) =>
    (await api.post<CredencialInvitado>(`/publico/invitaciones/${encodeURIComponent(codigo)}/credencial`, { nombre, aceptaGrabacion })).data,
}
