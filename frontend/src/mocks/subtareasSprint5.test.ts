import { setupServer } from 'msw/node'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { handlers } from './handlers'
import { cursosSimulados, inscripcionesCursosDemo } from './cursos'
import { padronDemo } from './padron'

const servidor = setupServer(...handlers)
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }))
afterAll(() => servidor.close())

const ADMIN = 'u-coord-1', INSTRUCTOR = 'i-1', COLEGIADA = 'p-1', OTRO = 'p-7'
async function pedir(usuario: string, metodo: string, ruta: string, cuerpo?: object) {
  const respuesta = await fetch(`http://localhost/api${ruta}`, { method: metodo, body: cuerpo && JSON.stringify(cuerpo),
    headers: { Authorization: `Bearer demo-${usuario}`, 'Content-Type': 'application/json' } })
  const texto = await respuesta.text()
  return { status: respuesta.status, datos: texto.startsWith('{') || texto.startsWith('[') ? JSON.parse(texto) : texto }
}
const curso = () => cursosSimulados.find(c => c.titulo.includes('Didáctica'))!.id

describe('HU-27 y HU-30', () => {
  it('busca por DNI y solo el administrador', async () => {
    const { datos } = await pedir(ADMIN, 'GET', '/usuarios?buscar=45&pagina=1&tamanoPagina=20')
    expect(datos.total).toBeGreaterThan(0)
    expect((await pedir(COLEGIADA, 'GET', '/usuarios')).status).toBe(403)
  })
  it('concede un intento adicional con motivo y deja registro', async () => {
    const ruta = `/cursos/${curso()}/intentos-adicionales`
    const entrada = { evaluacionId: 'e-demo-salida', agremiadoId: COLEGIADA, motivo: 'Falla de conexión' }
    expect((await pedir(COLEGIADA, 'POST', ruta, entrada)).status).toBe(403)
    expect((await pedir(INSTRUCTOR, 'POST', ruta, { ...entrada, motivo: ' ' })).status).toBe(422)
    const concedido = await pedir(INSTRUCTOR, 'POST', ruta, entrada)
    expect(concedido.datos).toMatchObject({ intentosRestantes: 1, concedidos: [{ motivo: 'Falla de conexión', por: 'Carlos Mendoza Ríos' }] })
    expect((await pedir(INSTRUCTOR, 'POST', ruta, entrada)).status).toBe(409)
  })
})

describe('HU-25 y HU-45', () => {
  it('foro: solo participan los inscritos y el administrador elimina', async () => {
    const ruta = `/cursos/${curso()}/sesiones/s-d-1/preguntas`
    expect((await pedir(OTRO, 'POST', ruta, { texto: 'Hola' })).status).toBe(403)
    const pregunta = await pedir(COLEGIADA, 'POST', ruta, { texto: '¿Habrá grabación?' })
    expect(pregunta.status).toBe(201)
    expect((await pedir(INSTRUCTOR, 'POST', `${ruta}/${pregunta.datos.id}/respuestas`, { texto: 'Sí' })).status).toBe(201)
    expect((await pedir(INSTRUCTOR, 'DELETE', `${ruta}/${pregunta.datos.id}`)).status).toBe(403)
    expect((await pedir(ADMIN, 'DELETE', `${ruta}/${pregunta.datos.id}`)).status).toBe(204)
    expect((await pedir(COLEGIADA, 'GET', ruta)).datos).toEqual([])
  })
  it('trabajo: entrega en PDF, calificación y nota visible', async () => {
    const ruta = `/cursos/${curso()}/trabajo`
    await pedir(INSTRUCTOR, 'PUT', ruta, { descripcion: 'Informe final', obligatorio: true, limite: '2099-12-31' })
    expect((await pedir(COLEGIADA, 'POST', `${ruta}/entregas`, { archivo: 'a.docx', contenidoBase64: 'AA==' })).datos.code).toBe('FORMATO_NO_PERMITIDO')
    const entrega = await pedir(COLEGIADA, 'POST', `${ruta}/entregas`, { archivo: 'a.pdf', contenidoBase64: 'AA==' })
    expect(entrega.status).toBe(201)
    expect((await pedir(INSTRUCTOR, 'PUT', `${ruta}/entregas/${entrega.datos.id}/calificacion`, { nota: 21, comentario: '' })).status).toBe(422)
    await pedir(INSTRUCTOR, 'PUT', `${ruta}/entregas/${entrega.datos.id}/calificacion`, { nota: 17, comentario: 'Bien' })
    const propia = await pedir(COLEGIADA, 'GET', ruta)
    expect(propia.datos).toMatchObject({ miEntrega: { calificacion: { nota: 17 } }, entregas: [] })
  })
})

describe('HU-31, HU-21 y HU-15', () => {
  it('avisos: cuenta los no leídos y los marca', async () => {
    const antes = (await pedir(COLEGIADA, 'GET', '/avisos')).datos
    await pedir(COLEGIADA, 'POST', `/avisos/${antes.items[0].id}/leer`)
    expect((await pedir(COLEGIADA, 'GET', '/avisos')).datos.sinLeer).toBe(antes.sinLeer - 1)
  })
  it('sedes: no admite duplicados y solo el administrador crea', async () => {
    const sede = { nombre: 'Sede Sicuani', provincia: 'Canchis', activa: true }
    expect((await pedir(INSTRUCTOR, 'POST', '/sedes', sede)).status).toBe(403)
    expect((await pedir(ADMIN, 'POST', '/sedes', sede)).status).toBe(201)
    expect((await pedir(ADMIN, 'POST', '/sedes', sede)).status).toBe(409)
  })
  it('categorías: no elimina una con cursos activos', async () => {
    const lista = (await pedir(ADMIN, 'GET', '/categorias')).datos as { id: string; cursos: number }[]
    const enUso = lista.find(c => c.cursos > 0)!
    expect((await pedir(ADMIN, 'DELETE', `/categorias/${enUso.id}`)).datos.code).toBe('CATEGORIA_EN_USO')
  })
})

describe('HU-38, HU-33, HU-48 y HU-46', () => {
  it('curso previo: impide ciclos e inscripción sin haberlo terminado', async () => {
    const exigente = cursosSimulados.find(c => c.titulo.includes('cupos agotados'))!
    const previo = cursosSimulados.find(c => c.titulo.includes('Herramientas'))!
    expect((await pedir(ADMIN, 'PUT', `/cursos/${exigente.id}/curso-previo`, { cursoPrevioId: previo.id })).status).toBe(204)
    expect((await pedir(ADMIN, 'PUT', `/cursos/${previo.id}/curso-previo`, { cursoPrevioId: exigente.id })).datos.code).toBe('CADENA_CIRCULAR')
    expect((await pedir(COLEGIADA, 'POST', `/cursos/${exigente.id}/inscribirme`)).datos.code).toBe('CURSO_PREVIO_PENDIENTE')
    await pedir(ADMIN, 'PUT', `/cursos/${exigente.id}/curso-previo`, { cursoPrevioId: null })
  })
  it('padrón: rechaza sin decir el motivo', async () => {
    const libre = cursosSimulados.find(c => c.estado === 'PUBLICADO' && !inscripcionesCursosDemo.get(c.id)?.has(OTRO)
      && (inscripcionesCursosDemo.get(c.id)?.size ?? 0) < c.cupos)!
    padronDemo.set(OTRO, 'NO_HABILITADO')
    const rechazo = await pedir(OTRO, 'POST', `/cursos/${libre.id}/inscribirme`)
    expect(rechazo).toMatchObject({ status: 403, datos: { code: 'NO_HABILITADO' } })
    padronDemo.delete(OTRO)
  })
  it('cupones: descuenta una vez y rechaza los vencidos', async () => {
    expect((await pedir(COLEGIADA, 'POST', '/pagos/orden-1/cupon', { codigo: 'PASADO10' })).datos.code).toBe('CUPON_VENCIDO')
    expect((await pedir(COLEGIADA, 'POST', '/pagos/orden-1/cupon', { codigo: 'docente20' })).datos.totalCentimos).toBe(8000)
    expect((await pedir(COLEGIADA, 'POST', '/pagos/orden-1/cupon', { codigo: 'DOCENTE20' })).status).toBe(409)
  })
  it('paquetes: inscribe en todos sus cursos', async () => {
    const cursoIds = cursosSimulados.slice(0, 2).map(c => c.id)
    const paquete = await pedir(ADMIN, 'POST', '/paquetes', { nombre: 'Dos cursos', precio: 90, cursoIds })
    await pedir(OTRO, 'POST', `/paquetes/${paquete.datos.id}/comprar`, {})
    expect(cursoIds.every(id => inscripcionesCursosDemo.get(id)?.has(OTRO))).toBe(true)
  })
  it('programas: sin todos los cursos aprobados no hay certificado', async () => {
    const { datos } = await pedir(OTRO, 'GET', '/programas')
    expect(datos[0].certificadoDisponible).toBe(false)
    expect((await pedir(OTRO, 'GET', `/programas/${datos[0].id}/certificado`)).status).toBe(409)
  })
})

describe('HU-15 y HU-45 · filtro y descarga', () => {
  it('el catálogo filtra por etiqueta', async () => {
    await pedir(ADMIN, 'PUT', `/cursos/${curso()}/etiquetas`, { etiquetaIds: ['eti-1'] })
    const { datos } = await pedir(COLEGIADA, 'GET', '/catalogo/cursos/pagina?etiqueta=eti-1')
    expect(datos.items.map((c: { id: string }) => c.id)).toEqual([curso()])
  })
  it('descarga el trabajo entregado quien califica o su autor', async () => {
    const ruta = `/cursos/${curso()}/trabajo`
    await pedir(INSTRUCTOR, 'PUT', ruta, { descripcion: 'Informe', obligatorio: false, limite: '2099-12-31' })
    inscripcionesCursosDemo.set(curso(), new Set([COLEGIADA, OTRO]))
    const { datos } = await pedir(OTRO, 'POST', `${ruta}/entregas`, { archivo: 'informe.pdf', contenidoBase64: btoa('%PDF-demo') })
    const archivo = `${ruta}/entregas/${datos.id}/archivo`
    expect((await pedir(INSTRUCTOR, 'GET', archivo)).datos).toBe('%PDF-demo')
    expect((await pedir(COLEGIADA, 'GET', archivo)).status).toBe(404)
  })
})
