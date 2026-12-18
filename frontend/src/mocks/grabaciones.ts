import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { analizarEnlace } from '@/servicios/grabaciones'
import { aIsoLima } from '@/lib/plazoPago'
import { avisar } from './avisos'
import { API, fallo, sesionDe } from './comun'
import { cierresDemo, cursosSimulados, estadoInscripcionDemo, inscripcionesCursosDemo, sesionesDeCurso } from './cursos'

const didactica = cursosSimulados.find(c => c.titulo.includes('Didáctica'))!
/** `cursoId:sesionId` → grabación */
const grabacionesDemo = new Map<string, { url: string; duracionMinutos: number | null }>([
  [`${didactica.id}:s-d-1`, { url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', duracionMinutos: 112 }],
  [`${didactica.id}:s-d-2`, { url: 'https://drive.google.com/file/d/demo/view', duracionMinutos: null }],
])

const confirmada = (curso: typeof didactica, usuarioId: string) => {
  const estado = estadoInscripcionDemo(curso, usuarioId)
  return estado === 'EN_CURSO' || estado === 'TERMINADO'
}

function acceso(request: Request, cursoId: string) {
  const auth = sesionDe(request)
  if (auth.error) return auth
  const curso = cursosSimulados.find(c => c.id === cursoId)
  if (!curso || curso.modalidad === 'GRABADO' || curso.estado === 'BORRADOR' ||
    curso.estadoConvocatoria === 'CANCELADA' || curso.estadoConvocatoria === 'POSTERGADA')
    return { error: fallo(404, 'CURSO_NO_EXISTE', 'El curso no está disponible.') }
  const gestiona = auth.usuario.rol === 'ADMIN' || curso.instructorId === auth.usuario.id
  if (!gestiona && !confirmada(curso, auth.usuario.id))
    return { error: fallo(403, 'NO_INSCRITO', 'Confirma tu inscripción para ver las grabaciones.') }
  const cierre = cierresDemo.get(cursoId)
  const limite = cierre && vencimientoLima(cierre)
  const disponibles = curso.estado !== 'CERRADO' || Boolean(limite && limite.getTime() > Date.now())
  const sesiones = sesionesDeCurso(curso.id).filter(s => s.estado === 'PROGRAMADA').map((s, indice) => {
    const titulo = `Sesión ${indice + 1}`
    const dictada = Date.parse(aIsoLima(s.fecha, s.horaFin)) <= Date.now()
    const video = dictada && grabacionesDemo.get(`${curso.id}:${s.id}`)
    return { sesionId: s.id, sesion: s.nombre === titulo ? titulo : `${titulo} · ${s.nombre}`, fecha: s.fecha,
      puedeGestionar: gestiona && dictada, url: video ? video.url : null, duracionMinutos: video ? video.duracionMinutos : null }
  })
  return { error: undefined, curso, gestiona, sesiones, disponibles, limite }
}

function vencimientoLima(cierre: Date) {
  // Trabajar con el calendario de Lima (UTC−5) aunque el navegador use otra zona.
  const desfase = 5 * 3600000
  const fecha = new Date(cierre.getTime() - desfase)
  const dia = fecha.getUTCDate()
  fecha.setUTCMonth(fecha.getUTCMonth() + 4, 0)
  fecha.setUTCDate(Math.min(dia, fecha.getUTCDate()))
  return new Date(fecha.getTime() + desfase)
}

function editar(request: Request, cursoId: string, sesionId: string) {
  const auth = acceso(request, cursoId)
  if (auth.error) return auth
  if (!auth.gestiona) return { error: fallo(403, 'SIN_PERMISO', 'No tienes permiso para realizar esta acción.') }
  const sesion = auth.sesiones.find(s => s.sesionId === sesionId)
  if (!sesion) return { error: fallo(404, 'SESION_NO_EXISTE', 'La sesión no existe.') }
  if (!auth.disponibles || !sesion.puedeGestionar) return { error: fallo(409, 'SESION_NO_DISPONIBLE', 'Esta sesión no admite cambios.') }
  return { error: undefined, curso: auth.curso, sesion, clave: `${cursoId}:${sesionId}` }
}

export const handlersGrabaciones = [
  http.get(`${API}/cursos/:id/grabaciones`, ({ request, params }) => {
    const auth = acceso(request, String(params.id)); if (auth.error) return auth.error
    const { curso, gestiona, disponibles, limite, sesiones } = auth
    return HttpResponse.json({ curso: curso.titulo, puedeGestionar: gestiona, disponibles, venceEn: limite?.toISOString(),
      disponiblesHasta: limite?.toLocaleDateString('en-CA', { timeZone: 'America/Lima' }), grabaciones: disponibles ? sesiones : [] })
  }),
  http.put(`${API}/cursos/:id/sesiones/:sesionId/grabacion`, async ({ request, params }) => {
    const auth = editar(request, String(params.id), String(params.sesionId)); if (auth.error) return auth.error
    const entrada = z.object({ url: z.string().trim().max(500) }).strict().safeParse(await request.json())
    const enlace = entrada.success && analizarEnlace(entrada.data.url)
    if (!entrada.success || !enlace) return fallo(422, 'ENLACE_NO_VALIDO', 'Pega un enlace de YouTube o de Google Drive.')
    const { curso, sesion, clave } = auth
    if (!grabacionesDemo.has(clave)) {
      for (const persona of inscripcionesCursosDemo.get(curso.id) ?? []) {
        if (confirmada(curso, persona)) avisar(persona, 'grabacion', sesion.sesion, curso.id, sesion.sesionId)
      }
    }
    const video = { url: entrada.data.url, duracionMinutos: enlace.video === 'aqz-KE-bpKQ' ? 112 : null }
    grabacionesDemo.set(clave, video)
    return HttpResponse.json({ ...sesion, ...video })
  }),
  http.delete(`${API}/cursos/:id/sesiones/:sesionId/grabacion`, ({ request, params }) => {
    const auth = editar(request, String(params.id), String(params.sesionId)); if (auth.error) return auth.error
    grabacionesDemo.delete(auth.clave)
    return new HttpResponse(null, { status: 204 })
  }),
]
