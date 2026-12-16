import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, nombreDe, sesionDe } from './comun'
import type { SinIntentos } from '@/servicios/intentos'

const porCurso = new Map<string, SinIntentos[]>()
const semilla = (): SinIntentos[] => [{
  evaluacionId: 'e-demo-salida', evaluacion: 'Cuestionario de salida', agremiado: { id: 'p-1', nombre: 'María Fernanda Quispe Ramos' },
  intentosUsados: 2, intentosRestantes: 0, mejorNota: 11, maximo: 2, aprobado: false, concedidos: [],
}, {
  evaluacionId: 'e-demo-salida', evaluacion: 'Cuestionario de salida', agremiado: { id: 'p-2', nombre: 'José Luis Condori Mamani' },
  intentosUsados: 1, intentosRestantes: 1, mejorNota: 16, maximo: 2, aprobado: true, concedidos: [],
}]
const filas = (cursoId: string) => porCurso.get(cursoId) ?? porCurso.set(cursoId, semilla()).get(cursoId)!
const entradaValida = z.object({ evaluacionId: z.string().min(1), agremiadoId: z.string().min(1), motivo: z.string().trim().min(1).max(500) }).strict()

export const handlersIntentos = [
  http.get(`${API}/cursos/:id/intentos-adicionales`, ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR']); if (auth.error) return auth.error
    return HttpResponse.json(filas(String(params.id)))
  }),
  http.post(`${API}/cursos/:id/intentos-adicionales`, async ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR']); if (auth.error) return auth.error
    const entrada = entradaValida.safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Indica el motivo.', { motivo: 'Indica el motivo del intento adicional' })
    const fila = filas(String(params.id)).find(f => f.evaluacionId === entrada.data.evaluacionId && f.agremiado.id === entrada.data.agremiadoId)
    if (!fila) return fallo(404, 'INTENTOS_NO_ENCONTRADOS', 'No encontramos a ese colegiado en la evaluación.')
    if (fila.intentosRestantes > 0) return fallo(409, 'TIENE_INTENTOS', 'Todavía le quedan intentos disponibles.')
    fila.intentosRestantes = 1
    fila.concedidos.push({ por: nombreDe(auth.usuario.id), en: new Date().toISOString(), motivo: entrada.data.motivo })
    return HttpResponse.json(fila, { status: 201 })
  }),
]
