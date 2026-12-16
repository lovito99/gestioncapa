import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setupServer } from 'msw/node'
import { idCursoAulaDemo } from '@/lib/aulaGrabadaDemo'
import { handlersCursos } from './cursos'

const servidor = setupServer(...handlersCursos)
beforeAll(() => servidor.listen())
afterAll(() => servidor.close())
async function consultar(ruta: string, usuario = 'p-1') {
  return fetch(`http://localhost/api${ruta}`, { headers: { Authorization: `Bearer demo-${usuario}` } })
}

describe('Cursos de demostración', () => {
  it('el colegiado ve los seis cursos publicados, incluido el aula grabada, y no el borrador', async () => {
    const respuesta = await consultar('/catalogo/cursos')
    const catalogo = await respuesta.json()
    expect(respuesta.status).toBe(200)
    expect(catalogo).toHaveLength(6)
    expect(catalogo).toContainEqual(expect.objectContaining({ id: idCursoAulaDemo, modalidad: 'GRABADO', costo: 0 }))
    expect(catalogo.every((c: { estado: string }) => c.estado === 'PUBLICADO')).toBe(true)
    expect(catalogo.some((c: { costo: number }) => c.costo === 0)).toBe(true)
    const borrador = (await (await consultar('/cursos', 'u-admin-1')).json()).find((c: { estado: string }) => c.estado === 'BORRADOR')
    expect((await consultar(`/cursos/${borrador.id}`)).status).toBe(403)
  })
  it('cada instructor ve sus cursos con módulos y materiales', async () => {
    const carlos = await (await consultar('/cursos', 'i-1')).json()
    const lucia = await (await consultar('/cursos', 'i-2')).json()
    expect(carlos).toHaveLength(5); expect(lucia).toHaveLength(2)
    expect(carlos).toContainEqual(expect.objectContaining({ id: idCursoAulaDemo }))
    const curso = await (await consultar(`/cursos/${carlos[0].id}`, 'i-1')).json()
    expect(curso.modulos.map((m: { orden: number }) => m.orden)).toEqual([1, 2])
    expect(curso.modulos.flatMap((m: { materiales: { tipo: string }[] }) => m.materiales.map(a => a.tipo))).toEqual(['PDF', 'ENLACE', 'VIDEO'])
  })
  it('el PDF de un curso publicado se puede descargar con sesión', async () => {
    const curso = (await (await consultar('/catalogo/cursos')).json())[0]
    const detalle = await (await consultar(`/cursos/${curso.id}`)).json()
    const modulo = detalle.modulos[0]
    const pdf = modulo.materiales.find((m: { tipo: string }) => m.tipo === 'PDF')
    const descarga = await consultar(`/cursos/${curso.id}/modulos/${modulo.id}/materiales/${pdf.id}/archivo`)
    expect(descarga.status).toBe(200)
    expect(descarga.headers.get('Content-Type')).toBe('application/pdf')
    const texto = await descarga.text()
    expect(texto).toMatch(/^%PDF-1\.4/)
    expect(texto).toContain('startxref')
  })
})

it('HU-14: las categorías iniciales y publicadas permanecen disponibles sin resultados', async () => {
  const pagina = await (await consultar('/catalogo/cursos/pagina?buscar=curso-inexistente-hu14')).json()
  expect(pagina.items).toEqual([])
  expect(pagina.categorias).toEqual(['Educación', 'Evaluación', 'General', 'Seguridad y salud', 'Tecnología', 'Tecnología educativa'])
})

it('HU-14: el detalle demo tiene modalidad y sesiones con fecha, horario y lugar', async () => {
  const catalogo = await (await consultar('/catalogo/cursos')).json()
  const curso = catalogo.find((c: { modalidad: string }) => c.modalidad === 'PRESENCIAL')
  const detalle = await (await consultar(`/cursos/${curso.id}`)).json()
  expect(detalle.modalidad).toBe('PRESENCIAL')
  expect(detalle.sesiones).toHaveLength(4)
  expect(detalle.sesiones[0]).toMatchObject({ horaInicio: '08:00', horaFin: '14:00', lugar: 'Auditorio principal, piso 2', estado: 'PROGRAMADA' })
  expect(detalle.sesiones.map((s: { fecha: string }) => s.fecha)).toEqual([...detalle.sesiones.map((s: { fecha: string }) => s.fecha)].sort())
  expect(detalle.sesiones.every((s: object) => !('participantes' in s) && !('inscritos' in s))).toBe(true)
})


it('RF-07: el catálogo público no pide token ni publica materiales o identificadores internos', async () => {
  const respuesta = await fetch('http://localhost/api/publico/cursos?tamanoPagina=50')
  expect(respuesta.status).toBe(200)
  const pagina = await respuesta.json()
  expect(pagina.items.length).toBeGreaterThan(0)
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
  for (const curso of pagina.items) {
    expect(curso.fechaFin === null || curso.fechaFin >= hoy).toBe(true)
    expect(Object.keys(curso).sort()).toEqual(['id', 'titulo', 'descripcion', 'instructorNombre', 'horasLectivas', 'modalidad', 'costo', 'cupos', 'cuposDisponibles', 'categoria', 'fechaInicio', 'fechaFin', 'modalidadCobro', 'plazoPagoMinutos', 'versionCobro', 'precioGeneral', 'portadaUrl', 'admiteExternos'].sort())
  }
  expect((await fetch('http://localhost/api/publico/cursos?tamanoPagina=51')).status).toBe(422)
})

it('HU53: la demostración confirma la inscripción cuando solo se cobra la constancia',async()=>{
  const base=(await (await consultar('/cursos','u-admin-1')).json())[0]
  const creada=await fetch('http://localhost/api/cursos',{method:'POST',headers:{Authorization:'Bearer demo-u-admin-1','Content-Type':'application/json'},
    body:JSON.stringify({titulo:'HU53 certificado demo',descripcion:'Curso de prueba.',instructorId:base.instructorId,horasLectivas:24,modalidad:'PRESENCIAL',costo:30,
      cupos:20,tipoCertificado:'PARTICIPACION',modalidadCobro:'CERTIFICADO',plazoPagoMinutos:null,modulos:[{titulo:'Introducción'}]})})
  expect(creada.status).toBe(201)
  const curso=await creada.json()
  await fetch(`http://localhost/api/cursos/${curso.id}/publicar`,{method:'POST',headers:{Authorization:'Bearer demo-u-admin-1'}})
  const inscripcion=await fetch(`http://localhost/api/cursos/${curso.id}/inscribirme`,{method:'POST',headers:{Authorization:'Bearer demo-p-1'}})
  expect((await inscripcion.json()).estado).toBe('EN_CURSO')
})

it('HU-15: el catálogo demo filtra por clasificación y reserva Gratuito al costo cero', async () => {
  const gestionar = (ruta: string, method: string, entrada?: object) => fetch('http://localhost/api/admin/' + ruta, {
    method, headers: { Authorization: 'Bearer demo-u-admin-1', 'Content-Type': 'application/json' }, body: JSON.stringify(entrada),
  })
  expect((await gestionar('catalogo/categorias', 'POST', { nombre: 'Arte' })).status).toBe(201)
  expect((await gestionar('catalogo/etiquetas', 'POST', { nombre: 'Mural' })).status).toBe(201)
  expect((await gestionar('catalogo/etiquetas', 'POST', { nombre: 'Gratuito' })).status).toBe(422)
  const gratis = await (await consultar('/catalogo/cursos/pagina?etiqueta=Gratuito')).json()
  expect(gratis.items.length).toBeGreaterThan(0)
  expect(gratis.items.every((curso: { costo: number }) => curso.costo === 0)).toBe(true)
  const curso = gratis.items.find((item: { id: string }) => item.id !== idCursoAulaDemo)
  const ruta = 'cursos/' + curso.id + '/clasificacion'
  expect((await gestionar(ruta, 'PUT', { categoria: 'Arte', etiquetas: ['Mural'] })).status).toBe(200)
  const pagina = await (await consultar('/publico/cursos?categoria=Arte&etiqueta=Mural')).json()
  expect(pagina.items).toMatchObject([{ id: curso.id, etiquetas: ['Mural'] }])
  expect((await gestionar('catalogo/categorias?nombre=Arte', 'DELETE')).status).toBe(409)
  expect((await gestionar(ruta, 'PUT', { categoria: curso.categoria, etiquetas: [] })).status).toBe(200)
  expect((await gestionar('catalogo/categorias?nombre=Arte', 'DELETE')).status).toBe(204)
})
