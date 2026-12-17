import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { faltasAnterioresDemo, justificarAnteriorDemo } from './asistenciaSesion'
import { dniPorUsuario } from './asistenciaPuerta'
import { API, fallo, sesionDe } from './comun'
import { cursosSimulados, inscripcionesCursosDemo, inscripcionesCerradas, previoDelCurso, registrarAltaDemo } from './cursos'
import { usuarios } from './datos'
import { padronDemo } from './padron'
import { pagoCerrado } from './plazoPago'

/** El instructor solo inscribe en sus cursos; el administrador, en cualquiera. */
function acceso(request: Request, cursoId: string) {
  const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR'])
  if (auth.error) return auth
  const curso = cursosSimulados.find(c => c.id === cursoId)
  if (!curso) return { error: fallo(404, 'CURSO_NO_EXISTE', 'El curso no existe.') }
  if (auth.usuario.rol === 'INSTRUCTOR' && curso.instructorId !== auth.usuario.id)
    return { error: fallo(403, 'SIN_PERMISO', 'No tienes permiso para realizar esta acción.') }
  if (curso.estado !== 'PUBLICADO') return { error: fallo(409, 'CURSO_NO_PUBLICADO', 'El curso no está publicado.') }
  if (!inscripcionesCerradas(curso)) return { error: fallo(409, 'INSCRIPCIONES_ABIERTAS', 'El colegiado aún puede inscribirse directamente.') }
  return { ...auth, curso }
}

const dniDe = (id: string) => (dniPorUsuario as Record<string, string | undefined>)[id] ?? usuarios.find(u => u.id === id)?.dni
const habilitado = (id: string) => padronDemo.get(id) === 'NO_HABILITADO' ? false : padronDemo.get(id) === 'SIN_RESPUESTA' ? null : true

const alta = z.object({ agremiadoId: z.string(), motivo: z.string().trim().min(1).max(500) }).strict()
const justificacion = alta.extend({ claseId: z.string() })

export const handlersInscripcionTardia = [
  http.get(`${API}/cursos/:id/inscripcion-tardia`, ({ request, params }) => {
    const auth = acceso(request, String(params.id)); if (auth.error) return auth.error
    const dni = new URL(request.url).searchParams.get('dni') ?? ''
    if (!/^\d{8}$/.test(dni)) return fallo(422, 'VALIDACION', 'Ingresa los 8 dígitos del DNI.')
    const persona = usuarios.find(u => u.rol === 'AGREMIADO' && u.activo !== false && dniDe(u.id) === dni)
    if (!persona) return fallo(404, 'NO_ENCONTRADO', 'No encontramos un colegiado con ese DNI.')
    const inscrito = inscripcionesCursosDemo.get(auth.curso.id)?.has(persona.id) ?? false
    const faltasAnteriores = faltasAnterioresDemo(auth.curso.id, persona.id).map(({ id, nombre, fecha }) => ({ id, nombre, fecha }))
    return HttpResponse.json({ id: persona.id, inscrito, faltasAnteriores, nombre: persona.nombre,
      dniParcial: `****${dni.slice(-4)}`, habilitado: habilitado(persona.id) })
  }),
  http.post(`${API}/cursos/:id/inscripcion-tardia/justificaciones`, async ({ request, params }) => {
    const auth = acceso(request, String(params.id)); if (auth.error) return auth.error
    const entrada = justificacion.safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Escribe el motivo de la justificación.')
    const { agremiadoId, claseId, motivo } = entrada.data
    return justificarAnteriorDemo(auth.curso.id, agremiadoId, claseId, auth.usuario, motivo)
  }),
  http.post(`${API}/cursos/:id/inscripcion-tardia`, async ({ request, params }) => {
    const auth = acceso(request, String(params.id)); if (auth.error) return auth.error
    const entrada = alta.safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Escribe el motivo de la inscripción tardía.')
    const { agremiadoId } = entrada.data, curso = auth.curso
    const inscritos = inscripcionesCursosDemo.get(curso.id) ?? new Set<string>()
    if (inscritos.has(agremiadoId)) return fallo(409, 'YA_INSCRITO', 'El colegiado ya está inscrito en este curso.')
    if (!usuarios.some(u => u.id === agremiadoId && u.rol === 'AGREMIADO' && u.activo !== false && dniDe(u.id))) return fallo(404, 'NO_ENCONTRADO', 'No encontramos al colegiado.')
    if (pagoCerrado(curso.id)) return fallo(409, 'PAGO_CERRADO', 'El plazo de pago del curso terminó.')
    if (curso.estadoConvocatoria === 'POSTERGADA' || curso.estadoConvocatoria === 'CANCELADA')
      return fallo(409, 'CONVOCATORIA_SUSPENDIDA', 'La convocatoria está suspendida y no admite inscripciones.')
    const previo = previoDelCurso(curso.id, agremiadoId)
    if (previo && !previo.completado) return fallo(409, 'CURSO_PREVIO_PENDIENTE', `Completa «${previo.titulo}» antes de inscribirte.`)
    if (habilitado(agremiadoId) === null) return fallo(503, 'PADRON_NO_DISPONIBLE', 'El padrón no está disponible.')
    if (habilitado(agremiadoId) === false) return fallo(403, 'NO_HABILITADO', 'El colegiado no está habilitado en el padrón.')
    if (inscritos.size >= curso.cupos && auth.usuario.rol !== 'ADMIN') return fallo(409, 'SIN_CUPOS', 'El curso está sin cupos.')
    const estado = registrarAltaDemo(curso, agremiadoId)
    return HttpResponse.json({ estado }, { status: 201 })
  }),
]
