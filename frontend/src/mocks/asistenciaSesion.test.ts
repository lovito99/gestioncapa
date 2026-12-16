import { setupServer } from 'msw/node'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { porcentajeConJustificaciones, reiniciarAsistenciaSesion } from './asistenciaSesion'
import { cursosSimulados } from './cursos'
import { handlers } from './handlers'

const servidor = setupServer(...handlers)
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }))
beforeEach(reiniciarAsistenciaSesion)
afterAll(() => servidor.close())

const ADMIN = 'u-coord-1', INSTRUCTOR = 'i-1', COLEGIADA = 'p-1'
async function pedir(usuario: string, metodo: string, ruta: string, cuerpo?: object) {
  const respuesta = await fetch(`http://localhost/api${ruta}`, { method: metodo, body: cuerpo && JSON.stringify(cuerpo),
    headers: { Authorization: `Bearer demo-${usuario}`, 'Content-Type': 'application/json' } })
  const texto = await respuesta.text()
  return { status: respuesta.status, datos: texto.startsWith('{') || texto.startsWith('[') ? JSON.parse(texto) : texto }
}
type Fila = { participante: { id: string }; estado: string; corregida: boolean; medio: string | null }
const fila = (datos: { registros: Fila[] }, id: string) => datos.registros.find(r => r.participante.id === id)!

describe('Asistencia de la sesión', () => {
  it('solo la ven el administrador y el instructor de la clase', async () => {
    expect((await pedir(COLEGIADA, 'GET', '/clases/c-1/asistencia/sesion')).status).toBe(403)
    expect((await pedir(INSTRUCTOR, 'GET', '/clases/c-2/asistencia/sesion')).status).toBe(403)
    expect((await pedir(INSTRUCTOR, 'GET', '/clases/c-1/asistencia/sesion')).datos.registros).toHaveLength(6)
  })
  it('exige motivo, deja la marca de corregida y guarda el historial', async () => {
    const ruta = '/clases/c-1/asistencia/registros/p-3'
    expect((await pedir(INSTRUCTOR, 'PATCH', ruta, { estado: 'PRESENTE', motivo: ' ' })).status).toBe(422)
    expect((await pedir(INSTRUCTOR, 'PATCH', ruta, { estado: 'JUSTIFICADA', motivo: 'Salud' })).status).toBe(422)
    const { datos } = await pedir(INSTRUCTOR, 'PATCH', ruta, { estado: 'JUSTIFICADA', tipoJustificacion: 'PERMISO_PREVIO', motivo: 'Comisión' })
    expect(fila(datos, 'p-3')).toMatchObject({ estado: 'JUSTIFICADA', corregida: true, medio: 'PERMISO_PREVIO' })
    const historial = (await pedir(INSTRUCTOR, 'GET', `${ruta}/historial`)).datos
    expect(historial).toHaveLength(2)
    expect(historial[1]).toMatchObject({ anterior: 'AUSENTE', nuevo: 'JUSTIFICADA', motivo: 'Comisión', autor: 'Carlos Mendoza Ríos' })
  })
  it('pasadas 48 horas solo corrige el administrador', async () => {
    const ruta = '/clases/c-3/asistencia/registros/p-1', cambio = { estado: 'PRESENTE', motivo: 'Estaba en el aula' }
    expect((await pedir(INSTRUCTOR, 'PATCH', ruta, cambio)).status).toBe(409)
    expect((await pedir(ADMIN, 'PATCH', ruta, cambio)).status).toBe(200)
  })
  it('el registro manual se guarda solo en ese modo y aparece en el reporte', async () => {
    const marcas = { registros: [{ participanteId: 'p-6', estado: 'PRESENTE' }] }
    expect((await pedir(INSTRUCTOR, 'PUT', '/clases/c-1/asistencia/manual', marcas)).status).toBe(409)
    await pedir(INSTRUCTOR, 'PUT', '/clases/c-1/asistencia/modo', { modo: 'MANUAL' })
    const { datos } = await pedir(INSTRUCTOR, 'PUT', '/clases/c-1/asistencia/manual', marcas)
    expect(fila(datos, 'p-6')).toMatchObject({ estado: 'PRESENTE', medio: 'MANUAL', corregida: false })
    const reporte = (await pedir(ADMIN, 'GET', '/admin/reportes/asistencia-sesiones?filtro=MANUAL')).datos
    expect(reporte).toMatchObject([{ claseId: 'c-1', modo: 'MANUAL' }])
  })
  it('descarga en PDF y avisa que Excel necesita el servidor real', async () => {
    expect((await pedir(INSTRUCTOR, 'GET', '/clases/c-1/asistencia/exportar/pdf')).datos).toContain('%PDF')
    expect((await pedir(INSTRUCTOR, 'GET', '/clases/c-1/asistencia/exportar/xlsx')).status).toBe(503)
  })
  it('el agremiado ve su asistencia a las sesiones de ejemplo', async () => {
    const curso = cursosSimulados.find(c => c.titulo.includes('Didáctica'))!.id
    const { datos } = await pedir(COLEGIADA, 'GET', `/cursos/${curso}/mi-asistencia/detalle`)
    expect(datos.porcentaje).toBe(100)
  })
  it('las justificaciones dentro del tope no cuentan', () => {
    expect(porcentajeConJustificaciones(['PRESENTE', 'JUSTIFICADA', 'PRESENTE', 'PRESENTE'], 1)).toBe(100)
    expect(porcentajeConJustificaciones(['PRESENTE', 'JUSTIFICADA', 'JUSTIFICADA', 'AUSENTE'], 1)).toBe(33)
  })
})
