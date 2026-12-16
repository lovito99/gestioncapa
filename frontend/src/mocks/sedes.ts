import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, sesionDe } from './comun'
import { clases } from './datos'
import { SEDES } from '@/paginas/cursos/sesiones/reglasSesion'
import type { Sede, SesionDeSede } from '@/servicios/sedes'

export const sedesSimuladas: Omit<Sede, 'sesionesFuturas'>[] = SEDES.map((nombre, i) =>
  ({ id: `sede-${i + 1}`, nombre, provincia: 'Cusco', direccion: nombre.split(' · ')[1] ?? '', referencia: '', activa: true }))
const entradaValida = z.object({
  nombre: z.string().trim().min(1).max(120), provincia: z.string().trim().min(1).max(60), activa: z.boolean(),
  direccion: z.string().trim().max(160).default(''), referencia: z.string().trim().max(160).default(''),
}).strict()

const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
const sesionesFuturas = (nombre: string): SesionDeSede[] => clases
  .filter(c => c.estado === 'PROGRAMADA' && c.lugar.endsWith(nombre) && c.fecha >= hoy())
  .map(c => ({ claseId: c.id, cursoId: c.curso?.id ?? c.cursoId ?? null, curso: c.curso?.titulo ?? c.nombre, sesion: c.nombre, fecha: c.fecha, horaInicio: c.horaInicio }))
const vista = (sede: (typeof sedesSimuladas)[number]): Sede => ({ ...sede, sesionesFuturas: sesionesFuturas(sede.nombre).length })

async function guardar(request: Request, id?: string) {
  const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
  const entrada = entradaValida.safeParse(await request.json())
  if (!entrada.success) return fallo(422, 'VALIDACION', 'Completa el nombre y la provincia.')
  const actual = sedesSimuladas.find(s => s.id === id)
  if (id && !actual) return fallo(404, 'SEDE_NO_EXISTE', 'La sede no existe.')
  if (sedesSimuladas.some(s => s.id !== id && s.nombre.toLocaleLowerCase('es') === entrada.data.nombre.toLocaleLowerCase('es')))
    return fallo(409, 'SEDE_DUPLICADA', 'Ya existe una sede con ese nombre.')
  if (actual?.activa && !entrada.data.activa && sesionesFuturas(actual.nombre).length)
    return fallo(409, 'SEDE_CON_SESIONES', 'La sede tiene sesiones futuras. Reasígnalas antes de desactivarla.')
  const sede = actual ?? { id: crypto.randomUUID(), ...entrada.data }
  Object.assign(sede, entrada.data)
  if (!actual) sedesSimuladas.push(sede)
  return HttpResponse.json(vista(sede), { status: actual ? 200 : 201 })
}

export const handlersSedes = [
  http.get(`${API}/sedes`, ({ request }) => {
    const auth = sesionDe(request); if (auth.error) return auth.error
    return HttpResponse.json(sedesSimuladas.map(vista))
  }),
  http.get(`${API}/sedes/:id/sesiones-futuras`, ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const sede = sedesSimuladas.find(s => s.id === params.id)
    return sede ? HttpResponse.json(sesionesFuturas(sede.nombre)) : fallo(404, 'SEDE_NO_EXISTE', 'La sede no existe.')
  }),
  http.post(`${API}/sedes`, ({ request }) => guardar(request)),
  http.put(`${API}/sedes/:id`, ({ request, params }) => guardar(request, String(params.id))),
]
