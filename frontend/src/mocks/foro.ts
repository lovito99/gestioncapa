import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, sesionDe } from './comun'
import { inscripcionesCursosDemo } from './cursos'
import type { Mensaje, Pregunta } from '@/servicios/foro'

const hilos = new Map<string, Pregunta[]>()
const hilo = (curso: unknown, sesion: unknown) => {
  const clave = `${curso}:${sesion}`
  return hilos.get(clave) ?? hilos.set(clave, []).get(clave)!
}
const entradaValida = z.object({ texto: z.string().trim().min(1).max(1000) }).strict()

/** Participan el instructor, el administrador y los agremiados inscritos. */
function participante(request: Request, cursoId: unknown) {
  const auth = sesionDe(request)
  if (auth.error) return auth
  if (auth.usuario.rol === 'AGREMIADO' && !inscripcionesCursosDemo.get(String(cursoId))?.has(auth.usuario.id))
    return { error: fallo(403, 'NO_INSCRITO', 'Solo quienes están inscritos en el curso pueden participar en el foro.') }
  return auth
}

async function mensaje(request: Request, autor: Mensaje['autor']): Promise<Mensaje | null> {
  const entrada = entradaValida.safeParse(await request.json())
  return entrada.success ? { id: crypto.randomUUID(), texto: entrada.data.texto, autor, creadoEn: new Date().toISOString() } : null
}
const vacio = () => fallo(422, 'VALIDACION', 'Escribe un mensaje de hasta 1000 caracteres.')
const ruta = `${API}/cursos/:id/sesiones/:sesionId/preguntas`

export const handlersForo = [
  http.get(ruta, ({ request, params }) => {
    const auth = participante(request, params.id); if (auth.error) return auth.error
    return HttpResponse.json(hilo(params.id, params.sesionId))
  }),
  http.post(ruta, async ({ request, params }) => {
    const auth = participante(request, params.id); if (auth.error) return auth.error
    const { id, nombre, rol } = auth.usuario
    const nuevo = await mensaje(request, { id, nombre, rol }); if (!nuevo) return vacio()
    const pregunta = { ...nuevo, respuestas: [] }
    hilo(params.id, params.sesionId).push(pregunta)
    return HttpResponse.json(pregunta, { status: 201 })
  }),
  http.post(`${ruta}/:preguntaId/respuestas`, async ({ request, params }) => {
    const auth = participante(request, params.id); if (auth.error) return auth.error
    const pregunta = hilo(params.id, params.sesionId).find(p => p.id === params.preguntaId)
    if (!pregunta) return fallo(404, 'PREGUNTA_NO_EXISTE', 'La pregunta ya no existe.')
    const { id, nombre, rol } = auth.usuario
    const respuesta = await mensaje(request, { id, nombre, rol }); if (!respuesta) return vacio()
    pregunta.respuestas.push(respuesta)
    return HttpResponse.json(respuesta, { status: 201 })
  }),
  http.delete(`${ruta}/:mensajeId`, ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const preguntas = hilo(params.id, params.sesionId)
    const indice = preguntas.findIndex(p => p.id === params.mensajeId)
    if (indice >= 0) preguntas.splice(indice, 1)
    else for (const p of preguntas) p.respuestas = p.respuestas.filter(r => r.id !== params.mensajeId)
    return new HttpResponse(null, { status: 204 })
  }),
]
