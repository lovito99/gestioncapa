import { api } from '@/lib/api'

/** Figma 14/12 · Grabaciones de las sesiones (enlaces de YouTube o Google Drive). */
export type Grabacion = {
  sesionId: string
  sesion: string
  fecha: string
  url: string | null
  duracionMinutos: number | null
}
export type GrabacionesCurso = {
  curso: string
  puedeGestionar: boolean
  /** `false` cuando pasaron 3 meses desde el cierre del curso */
  disponibles: boolean
  /** Fecha límite (AAAA-MM-DD) de un curso cerrado */
  disponiblesHasta?: string | null
  grabaciones: Grabacion[]
}

const ruta = (cursoId: string) => `/cursos/${encodeURIComponent(cursoId)}`
const rutaSesion = (cursoId: string, sesionId: string) => `${ruta(cursoId)}/sesiones/${encodeURIComponent(sesionId)}/grabacion`

export const grabaciones = {
  listar: async (cursoId: string) => (await api.get<GrabacionesCurso>(`${ruta(cursoId)}/grabaciones`)).data,
  guardar: async (cursoId: string, sesionId: string, url: string) => (await api.put<Grabacion>(rutaSesion(cursoId, sesionId), { url })).data,
  quitar: async (cursoId: string, sesionId: string) => { await api.delete(rutaSesion(cursoId, sesionId)) },
}

export type FuenteGrabacion = 'YOUTUBE' | 'DRIVE'

/** Solo se aceptan enlaces https de YouTube o Google Drive. */
export function analizarEnlace(url: string): { fuente: FuenteGrabacion; video: string | null } | null {
  let enlace: URL
  try { enlace = new URL(url) } catch { return null }
  if (enlace.protocol !== 'https:') return null
  if (enlace.hostname === 'drive.google.com') return { fuente: 'DRIVE', video: null }
  const id = enlace.hostname === 'youtu.be' ? enlace.pathname.slice(1)
    : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(enlace.hostname) ? enlace.searchParams.get('v') : null
  return id && /^[\w-]{11}$/.test(id) ? { fuente: 'YOUTUBE', video: id } : null
}
