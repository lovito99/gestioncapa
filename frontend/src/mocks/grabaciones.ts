import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { analizarEnlace } from '@/servicios/grabaciones'
import { API, fallo, sesionDe } from './comun'
import { cursosSimulados, inscripcionesCursosDemo, sesionesDeCurso } from './cursos'

const didactica = cursosSimulados.find(c => c.titulo.includes('Didáctica'))!
/** `cursoId:sesionId` → grabación */
const grabacionesDemo = new Map<string, { url: string; duracionMinutos: number | null }>([
  [`${didactica.id}:s-d-1`, { url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', duracionMinutos: 112 }],
  [`${didactica.id}:s-d-2`, { url: 'https://drive.google.com/file/d/demo/view', duracionMinutos: 107 }],
])

function acceso(request: Request, cursoId: string) {
  const auth = sesionDe(request)
  if (auth.error) return auth
  const curso = cursosSimulados.find(c => c.id === cursoId)
  if (!curso) return { error: fallo(404, 'CURSO_NO_EXISTE', 'El curso no existe.') }
  const gestiona = auth.usuario.rol === 'ADMIN' || curso.instructorId === auth.usuario.id
  if (!gestiona && !inscripcionesCursosDemo.get(cursoId)?.has(auth.usuario.id))
    return { error: fallo(403, 'NO_INSCRITO', 'Las grabaciones son solo para los inscritos.') }
  return { error: undefined, curso, gestiona }
}

/** Disponibles hasta 3 meses después del fin de un curso cerrado. */
function limiteDe(estado: string, fechaFin: string | null) {
  if (estado !== 'CERRADO' || !fechaFin) return null
  const limite = new Date(`${fechaFin}T00:00:00Z`)
  limite.setUTCMonth(limite.getUTCMonth() + 3)
  return limite.toISOString().slice(0, 10)
}

export const handlersGrabaciones = [
  http.get(`${API}/cursos/:id/grabaciones`, ({ request, params }) => {
    const auth = acceso(request, String(params.id)); if (auth.error) return auth.error
    const { curso, gestiona } = auth
    const disponiblesHasta = limiteDe(curso.estado, curso.fechaFin)
    const disponibles = !disponiblesHasta || new Date().toISOString().slice(0, 10) <= disponiblesHasta
    const lista = sesionesDeCurso(curso.id).filter(s => s.estado === 'PROGRAMADA').map(s => {
      const grabacion = grabacionesDemo.get(`${curso.id}:${s.id}`)
      return { sesionId: s.id, sesion: s.nombre, fecha: s.fecha, url: grabacion?.url ?? null, duracionMinutos: grabacion?.duracionMinutos ?? null }
    })
    return HttpResponse.json({ curso: curso.titulo, puedeGestionar: gestiona, disponibles, disponiblesHasta, grabaciones: disponibles ? lista : [] })
  }),
  http.put(`${API}/cursos/:id/sesiones/:sesionId/grabacion`, async ({ request, params }) => {
    const auth = acceso(request, String(params.id)); if (auth.error) return auth.error
    if (!auth.gestiona) return fallo(403, 'SIN_PERMISO', 'No tienes permiso para realizar esta acción.')
    const entrada = z.object({ url: z.string().max(500) }).strict().safeParse(await request.json())
    if (!entrada.success || !analizarEnlace(entrada.data.url)) return fallo(422, 'ENLACE_NO_VALIDO', 'Pega un enlace de YouTube o de Google Drive.')
    const sesion = sesionesDeCurso(auth.curso.id).find(s => s.id === params.sesionId)
    if (!sesion) return fallo(404, 'SESION_NO_EXISTE', 'La sesión no existe.')
    grabacionesDemo.set(`${auth.curso.id}:${sesion.id}`, { url: entrada.data.url, duracionMinutos: null })
    return HttpResponse.json({ sesionId: sesion.id, sesion: sesion.nombre, fecha: sesion.fecha, url: entrada.data.url, duracionMinutos: null })
  }),
  http.delete(`${API}/cursos/:id/sesiones/:sesionId/grabacion`, ({ request, params }) => {
    const auth = acceso(request, String(params.id)); if (auth.error) return auth.error
    if (!auth.gestiona) return fallo(403, 'SIN_PERMISO', 'No tienes permiso para realizar esta acción.')
    grabacionesDemo.delete(`${auth.curso.id}:${String(params.sesionId)}`)
    return new HttpResponse(null, { status: 204 })
  }),
]
