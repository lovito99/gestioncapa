import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { dniPorUsuario } from './asistenciaPuerta'
import { API, fallo, sesionDe } from './comun'
import { cursosSimulados, estadosInscripcionDemo, inscripcionesCursosDemo } from './cursos'
import { usuarios } from './datos'
import { padronDemo } from './padron'
import { crearPago } from './pagos'

/** El instructor solo inscribe en sus cursos; el administrador, en cualquiera. */
function acceso(request: Request, cursoId: string) {
  const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR'])
  if (auth.error) return auth
  const curso = cursosSimulados.find(c => c.id === cursoId)
  if (!curso) return { error: fallo(404, 'CURSO_NO_EXISTE', 'El curso no existe.') }
  if (auth.usuario.rol === 'INSTRUCTOR' && curso.instructorId !== auth.usuario.id)
    return { error: fallo(403, 'SIN_PERMISO', 'No tienes permiso para realizar esta acción.') }
  return { ...auth, curso }
}

const dniDe = (id: string) => (dniPorUsuario as Record<string, string | undefined>)[id] ?? usuarios.find(u => u.id === id)?.dni
const habilitado = (id: string) => padronDemo.get(id) === 'NO_HABILITADO' ? false : padronDemo.get(id) === 'SIN_RESPUESTA' ? null : true

export const handlersInscripcionTardia = [
  http.get(`${API}/cursos/:id/inscripcion-tardia`, ({ request, params }) => {
    const auth = acceso(request, String(params.id)); if (auth.error) return auth.error
    const dni = new URL(request.url).searchParams.get('dni') ?? ''
    if (!/^\d{8}$/.test(dni)) return fallo(422, 'VALIDACION', 'Ingresa los 8 dígitos del DNI.')
    const persona = usuarios.find(u => u.rol === 'AGREMIADO' && u.activo !== false && dniDe(u.id) === dni)
    if (!persona) return fallo(404, 'NO_ENCONTRADO', 'No encontramos un colegiado con ese DNI.')
    return HttpResponse.json({ id: persona.id, nombre: persona.nombre, dniParcial: `****${dni.slice(-4)}`, habilitado: habilitado(persona.id) })
  }),
  http.post(`${API}/cursos/:id/inscripcion-tardia`, async ({ request, params }) => {
    const auth = acceso(request, String(params.id)); if (auth.error) return auth.error
    const entrada = z.object({ agremiadoId: z.string(), motivo: z.string().trim().min(1).max(500) }).strict().safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Escribe el motivo de la inscripción tardía.')
    const { agremiadoId } = entrada.data, curso = auth.curso
    const inscritos = inscripcionesCursosDemo.get(curso.id) ?? new Set<string>()
    if (curso.estado !== 'PUBLICADO') return fallo(409, 'CURSO_NO_PUBLICADO', 'El curso no está publicado.')
    if (inscritos.has(agremiadoId)) return fallo(409, 'YA_INSCRITO', 'El colegiado ya está inscrito en este curso.')
    if (habilitado(agremiadoId) === false) return fallo(403, 'NO_HABILITADO', 'El colegiado no está habilitado en el padrón.')
    if (inscritos.size >= curso.cupos) return fallo(409, 'SIN_CUPOS', 'El curso está sin cupos.')
    inscripcionesCursosDemo.set(curso.id, inscritos.add(agremiadoId))
    const pagado = curso.modalidadCobro ? curso.modalidadCobro === 'PREVIO' : curso.costo > 0
    const estado = pagado ? 'PENDIENTE_PAGO' : 'EN_CURSO'
    estadosInscripcionDemo.set(`${curso.id}:${agremiadoId}`, estado)
    if (pagado) crearPago({ cursoId: curso.id, cursoTitulo: curso.titulo, usuarioId: agremiadoId, importeCentimos: Math.round(curso.costo * 100), plazoMinutos: curso.plazoPagoMinutos ?? 4320 })
    return HttpResponse.json({ estado }, { status: 201 })
  }),
]
