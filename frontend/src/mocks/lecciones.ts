import { http, HttpResponse } from 'msw'
import type { LeccionYoutube, NuevaLeccion, OrdenLecciones } from '@/servicios/lecciones'
import { cursosSimulados } from './cursos'
import { API, fallo } from './comun'

const listas = new Map<string, { revision: number; lecciones: LeccionYoutube[] }>()
const listaDe = (cursoId: string) => {
  let lista = listas.get(cursoId)
  if (!lista) listas.set(cursoId, lista = { revision: 1, lecciones: [] })
  return lista
}

export const leccionesHandlers = [
  http.get(`${API}/cursos/:id/lecciones`, ({ params }) => HttpResponse.json({ ...listaDe(String(params.id)), puedeGestionar: true })),
  http.post(`${API}/cursos/:id/lecciones`, async ({ params, request }) => {
    const datos = await request.json() as NuevaLeccion
    const cursoId = String(params.id)
    const modulo = cursosSimulados.find(c => c.id === cursoId)?.modulos.find(m => m.id === datos.moduloId)
    const youtubeId = /(?:v=|youtu\.be\/)([\w-]{11})/.exec(datos.url)?.[1]
    if (!modulo) return fallo(404, 'MODULO_NO_EXISTE', 'El módulo no existe.')
    if (!youtubeId) return fallo(422, 'VALIDACION', 'El enlace de YouTube no es válido.')
    const lista = listaDe(cursoId)
    const leccion: LeccionYoutube = { id: `l-${cursoId}-${lista.lecciones.length + 1}`, moduloId: modulo.id, modulo: modulo.titulo,
      titulo: datos.titulo, orden: lista.lecciones.length + 1, youtubeId, duracionSegundos: 600, tienePdf: false, estado: 'PENDIENTE', completadaEn: null }
    lista.lecciones.push(leccion)
    lista.revision++
    return HttpResponse.json(leccion, { status: 201 })
  }),
  http.put(`${API}/cursos/:id/lecciones/orden`, async ({ params, request }) => {
    const orden = await request.json() as OrdenLecciones
    const lista = listaDe(String(params.id))
    if (orden.revision !== lista.revision) return fallo(409, 'ORDEN_DESACTUALIZADO', 'Las lecciones cambiaron. Recarga el orden.')
    lista.lecciones = orden.ids.flatMap(id => lista.lecciones.filter(l => l.id === id))
    lista.revision++
    return HttpResponse.json(lista)
  }),
  http.put(`${API}/cursos/:id/lecciones/:leccion/pdf`, ({ params }) => {
    const leccion = listaDe(String(params.id)).lecciones.find(l => l.id === params.leccion)
    if (!leccion) return fallo(404, 'LECCION_NO_EXISTE', 'La lección no existe.')
    leccion.tienePdf = true
    return new HttpResponse(null, { status: 204 })
  }),
]
