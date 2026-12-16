import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, sesionDe } from './comun'
import { cursosSimulados, estadosInscripcionDemo, inscripcionesCursosDemo } from './cursos'
import type { Verificacion } from '@/servicios/verificaciones'

const pendientes: Verificacion[] = [{ id: 'ver-1', agremiado: { id: 'p-7', nombre: 'Luz Marina Apaza Choque', dniEnmascarado: '****5678' },
  curso: { id: cursosSimulados[0]!.id, titulo: cursosSimulados[0]!.titulo }, verificadoEn: new Date().toISOString() }]

export const handlersVerificaciones = [
  http.get(`${API}/verificaciones`, ({ request }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    return HttpResponse.json(pendientes)
  }),
  // La demo no consulta el padrón: el reintento vuelve a quedar sin respuesta
  http.post(`${API}/verificaciones/:id/reintentar`, ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const pendiente = pendientes.find(v => v.id === params.id)
    if (!pendiente) return fallo(404, 'VERIFICACION_NO_EXISTE', 'Esa verificación ya fue resuelta.')
    pendiente.verificadoEn = new Date().toISOString()
    return HttpResponse.json({ resuelta: false })
  }),
  http.post(`${API}/verificaciones/:id/resolver`, async ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const entrada = z.object({ resultado: z.enum(['HABILITADO', 'NO_HABILITADO']) }).strict().safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Indica el resultado.')
    const indice = pendientes.findIndex(v => v.id === params.id)
    if (indice < 0) return fallo(404, 'VERIFICACION_NO_EXISTE', 'Esa verificación ya fue resuelta.')
    const [{ curso, agremiado }] = pendientes.splice(indice, 1) as [Verificacion]
    if (entrada.data.resultado === 'HABILITADO') estadosInscripcionDemo.set(`${curso.id}:${agremiado.id}`, 'EN_CURSO')
    else inscripcionesCursosDemo.get(curso.id)?.delete(agremiado.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
