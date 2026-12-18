import { setupServer } from 'msw/node'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { analizarEnlace } from '@/servicios/grabaciones'
import { cierresDemo, cursosSimulados, inscripcionesCursosDemo } from './cursos'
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
    expect((await pedir('', 'POST', `${ruta}/credencial`, { nombre: 'Otra persona' })).status).toBe(404)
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

it('HU-65: solo permite justificar una vez las faltas anteriores de la inscripción tardía', async () => {
  const curso = didactica()
  const ruta = `/cursos/${curso.id}/inscripcion-tardia`
  const buscar = () => pedir(ADMIN, 'GET', ruta + '?dni=47890123')
  const datos = { agremiadoId: OTRO, motivo: 'Comisión de servicio' }
  try {
    expect((await pedir(ADMIN, 'POST', ruta, datos)).status).toBe(201)
    const persona = (await buscar()).datos
    expect(persona.inscrito).toBe(true)
    expect(persona.faltasAnteriores).toHaveLength(4)
    const falta = { ...datos, claseId: persona.faltasAnteriores[0].id }
    expect((await pedir(curso.instructorId, 'POST', ruta + '/justificaciones', falta)).status).toBe(409)
    expect((await pedir(ADMIN, 'POST', ruta + '/justificaciones', falta)).status).toBe(201)
    expect((await pedir(ADMIN, 'POST', ruta + '/justificaciones', falta)).status).toBe(409)
    expect((await buscar()).datos.faltasAnteriores).toHaveLength(3)
  } finally {
    inscripcionesCursosDemo.get(curso.id)?.delete(OTRO)
  }
})

describe('Grabaciones', () => {
  it('calcula los tres meses en Lima aunque el día UTC ya haya cambiado', async () => {
    const curso = didactica()
    const estado = curso.estado
    try {
      curso.estado = 'CERRADO'
      cierresDemo.set(curso.id, new Date('2024-02-29T23:30:00-05:00'))
      const { datos } = await pedir(ADMIN, 'GET', `/cursos/${curso.id}/grabaciones`)
      expect(datos).toMatchObject({ disponibles: false, disponiblesHasta: '2024-05-29',
        venceEn: '2024-05-30T04:30:00.000Z', grabaciones: [] })
    } finally {
      curso.estado = estado
      cierresDemo.delete(curso.id)
    }
  })
  it('las ven los inscritos y las gestiona el instructor con enlaces permitidos', async () => {
    const curso = didactica()
    const ruta = `/cursos/${curso.id}/grabaciones`, sesion = `/cursos/${curso.id}/sesiones/s-d-3/grabacion`
    expect((await pedir(OTRO, 'GET', ruta)).status).toBe(403)
    expect((await pedir(COLEGIADA, 'PUT', sesion, { url: 'https://youtu.be/aqz-KE-bpKQ' })).status).toBe(403)
    expect((await pedir(didactica().instructorId, 'PUT', sesion, { url: 'https://ejemplo.pe/video' })).status).toBe(422)
    expect((await pedir(didactica().instructorId, 'PUT', sesion, { url: 'https://youtu.be/aqz-KE-bpKQ' })).status).toBe(200)
    const publicadas = (await pedir(COLEGIADA, 'GET', ruta)).datos.grabaciones
    expect(publicadas[2]).toMatchObject({ sesion: 'Sesión 3', url: 'https://youtu.be/aqz-KE-bpKQ' })
    const avisos = (await pedir(COLEGIADA, 'GET', '/notificaciones')).datos.items
    expect(avisos).toContainEqual(expect.objectContaining({ tipo: 'grabacion', cursoId: curso.id, claseId: 's-d-3' }))
    expect((await pedir(didactica().instructorId, 'DELETE', sesion)).status).toBe(204)
    expect((await pedir(didactica().instructorId, 'GET', ruta)).datos.grabaciones).toHaveLength(4)
  })
  it('solo reconoce YouTube y Drive por https', () => {
    expect(analizarEnlace('https://www.youtube.com/watch?v=aqz-KE-bpKQ')).toEqual({ fuente: 'YOUTUBE', video: 'aqz-KE-bpKQ' })
    expect(analizarEnlace('https://drive.google.com/file/d/1/view')?.fuente).toBe('DRIVE')
    for (const url of ['https://drive.google.com/', 'https://drive.google.com/drive/folders/abc',
      'https://usuario@drive.google.com/file/d/demo/view', 'https://youtube.com/watch?v=aqz-KE-bpKQ&v=aqz-KE-bpKQ',
      'http://youtu.be/aqz-KE-bpKQ', 'https://youtube.com.ejemplo.pe/watch?v=aqz-KE-bpKQ', 'javascript:alert(1)', 'nada']) expect(analizarEnlace(url)).toBeNull()
  })
})
