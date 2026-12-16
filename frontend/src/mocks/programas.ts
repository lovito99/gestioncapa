import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, nombreDe, sesionDe } from './comun'
import { certificadoDe } from './certificados'
import { cursosSimulados, inscripcionesCursosDemo } from './cursos'
import { pdfTextoDemo } from './pdfTexto'
import type { ProgramaEntrada } from '@/servicios/programas'

type Guardado = Required<ProgramaEntrada> & { id: string }
const lista: Guardado[] = [
  { id: 'prog-1', nombre: 'Programa de especialización en evaluación formativa', horasMinimas: 40, criterio: 'TODOS', cursoIds: cursosSimulados.slice(0, 2).map(c => c.id) },
]
const entradaValida = z.object({ nombre: z.string().trim().min(1).max(160), horasMinimas: z.number().int().min(1).max(2000),
  cursoIds: z.array(z.string()).min(2).max(20), criterio: z.enum(['HORAS', 'TODOS']).default('TODOS') }).strict()

const inscritosEn = (cursoIds: string[]) => [...new Set(cursoIds.flatMap(id => [...inscripcionesCursosDemo.get(id) ?? []]))]

function avanceDe(programa: Guardado, agremiadoId: string | null) {
  const cursos = cursosSimulados.filter(c => programa.cursoIds.includes(c.id)).map(c => ({ id: c.id, titulo: c.titulo, horas: c.horasLectivas,
    aprobado: !!agremiadoId && certificadoDe(c.id, agremiadoId)?.estado === 'VALIDO' }))
  const horasAprobadas = cursos.filter(c => c.aprobado).reduce((total, c) => total + c.horas, 0)
  const completado = cursos.length > 0 && horasAprobadas >= programa.horasMinimas
    && (programa.criterio === 'HORAS' || cursos.every(c => c.aprobado))
  return { cursos, horasAprobadas, completado }
}

function vista(programa: Guardado, agremiadoId: string | null) {
  const { id, nombre, horasMinimas, criterio } = programa
  const { cursos, horasAprobadas, completado } = avanceDe(programa, agremiadoId)
  return {
    id, nombre, horasMinimas, criterio, cursos, horasAprobadas, certificadoDisponible: completado,
    certificadosEmitidos: inscritosEn(programa.cursoIds).filter(a => avanceDe(programa, a).completado).length,
    certificado: completado ? { codigo: `PROG-${id}-${agremiadoId}`, completadoEn: new Date().toISOString() } : null,
  }
}

async function guardar(request: Request, id?: string) {
  const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
  const entrada = entradaValida.safeParse(await request.json())
  if (!entrada.success) return fallo(422, 'VALIDACION', 'El programa necesita nombre, horas mínimas y al menos dos cursos.')
  const actual = lista.find(p => p.id === id)
  if (id && !actual) return fallo(404, 'PROGRAMA_NO_EXISTE', 'El programa no existe.')
  const programa = { id: actual?.id ?? crypto.randomUUID(), ...entrada.data }
  if (actual) Object.assign(actual, programa)
  else lista.push(programa)
  return HttpResponse.json(vista(programa, null), { status: actual ? 200 : 201 })
}

export const handlersProgramas = [
  http.get(`${API}/programas`, ({ request }) => {
    const auth = sesionDe(request, ['ADMIN', 'AGREMIADO']); if (auth.error) return auth.error
    return HttpResponse.json(lista.map(p => vista(p, auth.usuario.rol === 'AGREMIADO' ? auth.usuario.id : null)))
  }),
  http.post(`${API}/programas`, ({ request }) => guardar(request)),
  http.put(`${API}/programas/:id`, ({ request, params }) => guardar(request, String(params.id))),
  http.get(`${API}/programas/:id/avance`, ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const programa = lista.find(p => p.id === params.id)
    if (!programa) return fallo(404, 'PROGRAMA_NO_EXISTE', 'El programa no existe.')
    return HttpResponse.json(inscritosEn(programa.cursoIds).map(id => {
      const { horasAprobadas, completado } = avanceDe(programa, id)
      return { agremiado: { id, nombre: nombreDe(id) }, horasAprobadas, completado }
    }))
  }),
  http.get(`${API}/programas/:id/certificado`, ({ request, params }) => {
    const auth = sesionDe(request, ['AGREMIADO']); if (auth.error) return auth.error
    const programa = lista.find(p => p.id === params.id)
    if (!programa || !avanceDe(programa, auth.usuario.id).completado) return fallo(409, 'PROGRAMA_INCOMPLETO', 'Aún no completas el programa.')
    return new HttpResponse(pdfTextoDemo('Programa de especialización', [programa.nombre, nombreDe(auth.usuario.id)]), { headers: { 'Content-Type': 'application/pdf' } })
  }),
]
