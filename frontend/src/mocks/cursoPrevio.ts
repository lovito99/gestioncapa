import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, sesionDe } from './comun'
import { certificadoDe } from './certificados'
import type { DetalleCurso } from '@/servicios/cursos'

/** curso → curso que exige antes */
const previos = new Map<string, string>()

export function cursoPrevioDemo(cursoId: string, usuarioId: string | undefined, lista: DetalleCurso[]) {
  const previo = lista.find(c => c.id === previos.get(cursoId))
  if (!previo) return null
  return { id: previo.id, titulo: previo.titulo, cumplido: !!usuarioId && certificadoDe(previo.id, usuarioId)?.estado === 'VALIDO' }
}

const creaCiclo = (cursoId: string, previoId: string) => {
  for (let actual: string | undefined = previoId; actual; actual = previos.get(actual)) if (actual === cursoId) return true
  return false
}

export const handlersCursoPrevio = [
  http.put(`${API}/cursos/:id/curso-previo`, async ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const entrada = z.object({ cursoPrevioId: z.string().min(1).nullable() }).strict().safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Elige un curso.')
    const { cursoPrevioId } = entrada.data
    const cursoId = String(params.id)
    if (!cursoPrevioId) previos.delete(cursoId)
    else if (creaCiclo(cursoId, cursoPrevioId)) return fallo(409, 'CADENA_CIRCULAR', 'Esos cursos quedarían exigiéndose entre sí. Elige otro.')
    else previos.set(cursoId, cursoPrevioId)
    return new HttpResponse(null, { status: 204 })
  }),
]
