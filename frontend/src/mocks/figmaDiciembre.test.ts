import { setupServer } from 'msw/node'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { analizarEnlace } from '@/servicios/grabaciones'
import { cursosSimulados, inscripcionesCursosDemo } from './cursos'
import { handlers } from './handlers'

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
const didactica = () => cursosSimulados.find(c => c.titulo.includes('Didáctica'))!

describe('Invitados a la sala', () => {
  it('solo el anfitrión genera enlaces y el invitado pide ingreso con su nombre', async () => {
    expect((await pedir(COLEGIADA, 'POST', '/reuniones/demo-1/invitaciones')).status).toBe(403)
    const { datos } = await pedir(INSTRUCTOR, 'POST', '/reuniones/demo-1/invitaciones')
    const ruta = `/publico/invitaciones/${datos.codigo}`
    expect((await pedir('', 'GET', ruta)).status).toBe(200)
    expect((await pedir('', 'POST', `${ruta}/credencial`, { nombre: ' ' })).status).toBe(422)
    expect((await pedir('', 'POST', `${ruta}/credencial`, { nombre: 'Rosa Salas' })).datos.identificador).toMatch(/^invitado-/)
    expect((await pedir('', 'GET', '/publico/invitaciones/nadie')).status).toBe(404)
  })
})

describe('Inscripción tardía', () => {
  it('busca por DNI e inscribe una sola vez con motivo', async () => {
    const curso = didactica()
    const ruta = `/cursos/${curso.id}/inscripcion-tardia`
    inscripcionesCursosDemo.get(curso.id)!.delete(COLEGIADA)
    expect((await pedir(COLEGIADA, 'GET', `${ruta}?dni=12345678`)).status).toBe(403)
    expect((await pedir(didactica().instructorId, 'GET', `${ruta}?dni=123`)).status).toBe(422)
    expect((await pedir(didactica().instructorId, 'GET', `${ruta}?dni=00000000`)).status).toBe(404)
    expect((await pedir(didactica().instructorId, 'POST', ruta, { agremiadoId: COLEGIADA, motivo: ' ' })).status).toBe(422)
    expect((await pedir(didactica().instructorId, 'POST', ruta, { agremiadoId: COLEGIADA, motivo: 'Comisión de servicios' })).status).toBe(201)
    expect((await pedir(didactica().instructorId, 'POST', ruta, { agremiadoId: COLEGIADA, motivo: 'Comisión' })).status).toBe(409)
  })
})

describe('Cierre de inscripciones', () => {
  it('rechaza la inscripción vencida y da el contacto del instructor', async () => {
    const curso = didactica()
    curso.cierreInscripciones = '2020-01-01T00:00:00-05:00'
    const respuesta = await pedir(OTRO, 'POST', `/cursos/${curso.id}/inscribirme`, {})
    expect(respuesta).toMatchObject({ status: 409, datos: { code: 'INSCRIPCIONES_CERRADAS' } })
    expect((await pedir(ADMIN, 'GET', `/cursos/${curso.id}`)).datos.instructorContacto.correo).toContain('@')
    curso.cierreInscripciones = null
  })
})

describe('Grabaciones', () => {
  it('las ven los inscritos y las gestiona el instructor con enlaces permitidos', async () => {
    const curso = didactica()
    const ruta = `/cursos/${curso.id}/grabaciones`, sesion = `/cursos/${curso.id}/sesiones/s-d-3/grabacion`
    expect((await pedir(OTRO, 'GET', ruta)).status).toBe(403)
    expect((await pedir(COLEGIADA, 'PUT', sesion, { url: 'https://youtu.be/aqz-KE-bpKQ' })).status).toBe(403)
    expect((await pedir(didactica().instructorId, 'PUT', sesion, { url: 'https://ejemplo.pe/video' })).status).toBe(422)
    expect((await pedir(didactica().instructorId, 'PUT', sesion, { url: 'https://youtu.be/aqz-KE-bpKQ' })).status).toBe(200)
    expect((await pedir(didactica().instructorId, 'DELETE', sesion)).status).toBe(204)
    expect((await pedir(didactica().instructorId, 'GET', ruta)).datos.grabaciones).toHaveLength(4)
  })
  it('solo reconoce YouTube y Drive por https', () => {
    expect(analizarEnlace('https://www.youtube.com/watch?v=aqz-KE-bpKQ')).toEqual({ fuente: 'YOUTUBE', video: 'aqz-KE-bpKQ' })
    expect(analizarEnlace('https://drive.google.com/file/d/1/view')?.fuente).toBe('DRIVE')
    for (const url of ['http://youtu.be/aqz-KE-bpKQ', 'https://youtube.com.ejemplo.pe/watch?v=aqz-KE-bpKQ', 'javascript:alert(1)', 'nada']) expect(analizarEnlace(url)).toBeNull()
  })
})

describe('Sprint 5 según el Figma', () => {
  it('reasigna los cursos antes de eliminar una categoría en uso', async () => {
    const lista = (await pedir(ADMIN, 'GET', '/categorias')).datos as { id: string; nombre: string; tipo: string; cursos: number }[]
    const usada = lista.find(c => c.tipo === 'CATEGORIA' && c.cursos > 0)!
    const destino = lista.find(c => c.tipo === 'CATEGORIA' && c.id !== usada.id)!
    expect((await pedir(ADMIN, 'DELETE', `/categorias/${usada.id}?reemplazo=${destino.id}`)).status).toBe(204)
    expect(cursosSimulados.some(c => c.categoria === usada.nombre && c.estado !== 'CERRADO')).toBe(false)
  })
  it('descuenta un monto en soles y conserva los usos gastados al editar', async () => {
    const alta = { codigo: 'MONTO15', tipo: 'MONTO', valor: 15, usos: 3, venceEl: '2099-12-31' }
    const { datos } = await pedir(ADMIN, 'POST', '/cupones', alta)
    expect((await pedir(COLEGIADA, 'POST', '/pagos/orden-monto/cupon', { codigo: 'MONTO15' })).datos)
      .toMatchObject({ precioCentimos: 10000, descuentoCentimos: 1500, totalCentimos: 8500 })
    expect((await pedir(ADMIN, 'PUT', `/cupones/${datos.id}`, { ...alta, usos: 10 })).datos).toMatchObject({ usosTotales: 10, usosDisponibles: 9 })
  })
  it('oculta al agremiado un paquete inactivo', async () => {
    const cursoIds = cursosSimulados.slice(0, 2).map(c => c.id)
    const { datos } = await pedir(ADMIN, 'POST', '/paquetes', { nombre: 'Par', precio: 50, cursoIds })
    await pedir(ADMIN, 'PUT', `/paquetes/${datos.id}`, { nombre: 'Par', precio: 50, cursoIds, activo: false })
    const visibles = (await pedir(COLEGIADA, 'GET', '/paquetes')).datos as { id: string }[]
    expect(visibles.some(p => p.id === datos.id)).toBe(false)
  })
  it('edita un programa y muestra el avance solo al administrador', async () => {
    const [programa] = (await pedir(ADMIN, 'GET', '/programas')).datos
    const entrada = { nombre: programa.nombre, horasMinimas: 20, criterio: 'HORAS', cursoIds: programa.cursos.map((c: { id: string }) => c.id) }
    expect((await pedir(ADMIN, 'PUT', `/programas/${programa.id}`, entrada)).datos).toMatchObject({ horasMinimas: 20, criterio: 'HORAS' })
    expect((await pedir(COLEGIADA, 'GET', `/programas/${programa.id}/avance`)).status).toBe(403)
    expect((await pedir(ADMIN, 'GET', `/programas/${programa.id}/avance`)).datos.length).toBeGreaterThan(0)
  })
  it('guarda el motivo al cancelar una sesión de ejemplo', async () => {
    const curso = didactica()
    expect((await pedir(ADMIN, 'POST', '/clases/s-d-4/cancelar', { motivo: 'Sin instructor' })).status).toBe(204)
    const { datos } = await pedir(ADMIN, 'GET', `/cursos/${curso.id}`)
    expect(datos.sesiones.find((s: { id: string }) => s.id === 's-d-4')).toMatchObject({ estado: 'CANCELADA', motivoCancelacion: 'Sin instructor' })
  })
})
