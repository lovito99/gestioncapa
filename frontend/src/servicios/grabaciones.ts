import { api } from '@/lib/api'

/** Figma 14/12 · Grabaciones de las sesiones (enlaces de YouTube o Google Drive). */
export type Grabacion = {
  puedeGestionar?: boolean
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
  venceEn?: string | null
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
  if (url.length > 500 || !/^https:\/\//i.test(url) || /[\s\\]/.test(url) || enlace.username || enlace.password || enlace.port) return null
  if (enlace.hostname === 'drive.google.com') {
    const ids = enlace.searchParams.getAll('id')
    const archivo = /^\/file\/d\/[\w-]+(?:\/(?:view|preview))?\/?$/.test(enlace.pathname)
    const abrir = enlace.pathname === '/open' && ids.length === 1 && /^[\w-]+$/.test(ids[0]!)
    return archivo || abrir ? { fuente: 'DRIVE', video: null } : null
  }
  const ids = enlace.searchParams.getAll('v')
  const id = enlace.hostname === 'youtu.be' ? enlace.pathname.slice(1)
    : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(enlace.hostname)
      && enlace.pathname === '/watch' && ids.length === 1 ? ids[0] : null
  return id && /^[\w-]{11}$/.test(id) ? { fuente: 'YOUTUBE', video: id } : null
}
