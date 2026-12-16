import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { API, fallo, sesionDe } from './comun'
import { cursosSimulados, etiquetasPorCursoDemo as etiquetasPorCurso } from './cursos'
import { CATEGORIAS_CURSO } from '@/servicios/cursos'
import type { Clasificacion } from '@/servicios/categorias'

const lista: Omit<Clasificacion, 'cursos'>[] = [
  ...CATEGORIAS_CURSO.map((nombre, i) => ({ id: `cat-${i + 1}`, nombre, tipo: 'CATEGORIA' as const })),
  { id: 'eti-1', nombre: 'Aula inclusiva', tipo: 'ETIQUETA' },
]
const enUso = (c: Omit<Clasificacion, 'cursos'>) => c.tipo === 'CATEGORIA'
  ? cursosSimulados.filter(curso => curso.categoria === c.nombre && curso.estado !== 'CERRADO').length
  : [...etiquetasPorCurso.values()].filter(ids => ids.includes(c.id)).length
const entradaValida = z.object({ nombre: z.string().trim().min(1).max(80), tipo: z.enum(['CATEGORIA', 'ETIQUETA']) }).strict()

export const handlersCategorias = [
  http.get(`${API}/categorias`, ({ request }) => {
    const auth = sesionDe(request); if (auth.error) return auth.error
    return HttpResponse.json(lista.map(c => ({ ...c, cursos: enUso(c) })))
  }),
  http.post(`${API}/categorias`, async ({ request }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const entrada = entradaValida.safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Escribe un nombre de hasta 80 caracteres.')
    if (lista.some(c => c.tipo === entrada.data.tipo && c.nombre.toLocaleLowerCase('es') === entrada.data.nombre.toLocaleLowerCase('es')))
      return fallo(409, 'CATEGORIA_DUPLICADA', 'Ya existe con ese nombre.')
    const nueva = { id: crypto.randomUUID(), ...entrada.data }
    lista.push(nueva)
    return HttpResponse.json({ ...nueva, cursos: 0 }, { status: 201 })
  }),
  http.put(`${API}/categorias/:id`, async ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const entrada = z.object({ nombre: z.string().trim().min(1).max(80) }).strict().safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Escribe un nombre de hasta 80 caracteres.')
    const actual = lista.find(c => c.id === params.id)
    if (!actual) return fallo(404, 'CATEGORIA_NO_EXISTE', 'Ya no existe.')
    const { nombre } = entrada.data
    if (lista.some(c => c.id !== actual.id && c.tipo === actual.tipo && c.nombre.toLocaleLowerCase('es') === nombre.toLocaleLowerCase('es')))
      return fallo(409, 'CATEGORIA_DUPLICADA', 'Ya existe con ese nombre.')
    if (actual.tipo === 'CATEGORIA') for (const curso of cursosSimulados) if (curso.categoria === actual.nombre) curso.categoria = nombre
    actual.nombre = nombre
    return HttpResponse.json({ ...actual, cursos: enUso(actual) })
  }),
  http.delete(`${API}/categorias/:id`, ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const indice = lista.findIndex(c => c.id === params.id)
    if (indice < 0) return fallo(404, 'CATEGORIA_NO_EXISTE', 'Ya no existe.')
    const elegida = lista[indice]!
    const reemplazo = lista.find(c => c.id === new URL(request.url).searchParams.get('reemplazo') && c.tipo === elegida.tipo && c.id !== elegida.id)
    if (elegida.tipo === 'CATEGORIA' && enUso(elegida)) {
      if (!reemplazo) return fallo(409, 'CATEGORIA_EN_USO', 'Tiene cursos activos. Reasígnalos antes de eliminarla.')
      for (const curso of cursosSimulados) if (curso.categoria === elegida.nombre) curso.categoria = reemplazo.nombre
    }
    lista.splice(indice, 1)
    return new HttpResponse(null, { status: 204 })
  }),
  http.get(`${API}/cursos/:id/etiquetas`, ({ request, params }) => {
    const auth = sesionDe(request); if (auth.error) return auth.error
    return HttpResponse.json({ etiquetaIds: etiquetasPorCurso.get(String(params.id)) ?? [] })
  }),
  http.put(`${API}/cursos/:id/etiquetas`, async ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const entrada = z.object({ etiquetaIds: z.array(z.string()).max(20) }).strict().safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Revisa las etiquetas.')
    etiquetasPorCurso.set(String(params.id), entrada.data.etiquetaIds)
    return new HttpResponse(null, { status: 204 })
  }),
]
