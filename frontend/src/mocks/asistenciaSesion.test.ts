import { setupServer } from 'msw/node'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { porcentajeConJustificaciones, reiniciarAsistenciaSesion } from './asistenciaSesion'
import { asistencias, clases } from './datos'
import { cursosSimulados, sesionesDeCurso } from './cursos'
import { handlers } from './handlers'

const servidor = setupServer(...handlers)
beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }))
const originales = structuredClone(asistencias)
beforeEach(() => {
  reiniciarAsistenciaSesion()
  for (const clave of Object.keys(asistencias)) delete asistencias[clave]
  Object.assign(asistencias, structuredClone(originales))
})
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
// El PDF de la simulación guarda el texto en cadenas hexadecimales.
const hex = (texto: string) => Array.from(texto, letra => letra.charCodeAt(0).toString(16)).join('')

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
    const ruta = '/clases/c-3/asistencia/registros/p-1', cambio = { estado: 'PRESENTE', motivo: 'Estaba en el aula', confirmarSinEvidencia: true }
    expect((await pedir(INSTRUCTOR, 'PATCH', ruta, cambio)).status).toBe(409)
    expect((await pedir(ADMIN, 'PATCH', ruta, cambio)).status).toBe(200)
  })
  it('el registro manual se guarda solo en ese modo y aparece en el reporte', async () => {
    const marcas = { registros: [{ participanteId: 'p-6', estado: 'PRESENTE' }] }
    expect((await pedir(INSTRUCTOR, 'PUT', '/clases/c-1/asistencia/manual', marcas)).status).toBe(409)
    await pedir(INSTRUCTOR, 'PUT', '/clases/c-1/asistencia/modo', { modo: 'MANUAL' })
    expect((await pedir(INSTRUCTOR, 'PUT', '/clases/c-1/asistencia/manual', marcas)).status).toBe(409)
    const { datos } = await pedir(INSTRUCTOR, 'PUT', '/clases/c-1/asistencia/manual', {
      registros: [{ ...marcas.registros[0], confirmarSinEvidencia: true }],
    })
    expect(fila(datos, 'p-6')).toMatchObject({ estado: 'PRESENTE', medio: 'MANUAL', corregida: false })
    const reporte = (await pedir(ADMIN, 'GET', '/admin/reportes/asistencia-sesiones?filtro=MANUAL')).datos
    expect(reporte).toMatchObject([{ claseId: 'c-1', modo: 'MANUAL', presentesSinEvidencia: 1 }])
  })
  it('exige confirmación al corregir sin QR ni sala y motivo para cambios tardíos', async () => {
    const ruta = '/clases/c-3/asistencia'
    expect((await pedir(ADMIN, 'GET', ruta + '/sesion')).datos.requiereMotivo).toBe(true)
    expect((await pedir(ADMIN, 'PATCH', ruta + '/registros/p-4', { estado: 'PRESENTE', motivo: 'En el aula' })).status).toBe(409)
    expect((await pedir(ADMIN, 'PUT', ruta + '/modo', { modo: 'MANUAL' })).status).toBe(422)
    await pedir(ADMIN, 'PUT', ruta + '/modo', { modo: 'MANUAL', motivo: 'Sala externa' })
    const registros = [{ participanteId: 'p-4', estado: 'AUSENTE' }]
    expect((await pedir(ADMIN, 'PUT', ruta + '/manual', { registros })).status).toBe(422)
  })
  it('conserva la evidencia original y permite justificar con sustento en modo manual', async () => {
    const ruta = '/clases/c-1/asistencia'
    const inicial = await pedir(INSTRUCTOR, 'PUT', ruta + '/modo', { modo: 'MANUAL' })
    expect(fila(inicial.datos, 'p-1')).toMatchObject({ tieneEvidencia: true, registrado: false, estado: 'AUSENTE' })
    const registro = { participanteId: 'p-1', estado: 'JUSTIFICADA', motivo: 'Viaje' }
    expect((await pedir(INSTRUCTOR, 'PUT', ruta + '/manual', { registros: [registro] })).status).toBe(422)
    const lista = { registros: [{
      ...registro, tipoJustificacion: 'PERMISO_PREVIO', sustento: { archivo: 'viaje.pdf', contenidoBase64: btoa('%PDF-1.7\n1 0 obj\n%%EOF') },
    }] }
    await pedir(INSTRUCTOR, 'PUT', ruta + '/manual', lista)
    const { datos } = await pedir(INSTRUCTOR, 'PUT', ruta + '/manual', lista)
    expect(fila(datos, 'p-1')).toMatchObject({ estado: 'JUSTIFICADA', registrado: true, corregida: false, medio: 'PERMISO_PREVIO' })
    const historial = (await pedir(INSTRUCTOR, 'GET', ruta + '/registros/p-1/historial')).datos
    const archivo = ruta + '/registros/p-1/sustentos/' + historial.at(-1).sustentoId
    expect((await pedir(COLEGIADA, 'GET', archivo)).status).toBe(403)
    expect((await pedir('i-2', 'GET', archivo)).status).toBe(403)
    expect((await pedir(ADMIN, 'GET', archivo)).datos).toBe('%PDF-1.7\n1 0 obj\n%%EOF')
    const datosHistorial = (await pedir(COLEGIADA, 'GET', '/colegiados/p-1/historial')).datos
    expect(datosHistorial.sesionesIndependientes).toContainEqual(expect.objectContaining({ id: 'c-1', motivo: 'Viaje', estado: 'JUSTIFICADA' }))
  })
  it('HU-63 descarga el PDF con DNI enmascarado, hora, medio y marcas y reserva Excel al servidor real', async () => {
    await pedir(INSTRUCTOR, 'PATCH', '/clases/c-1/asistencia/registros/p-1', { estado: 'AUSENTE', motivo: 'Salió temprano' })
    await pedir(INSTRUCTOR, 'PATCH', '/clases/c-1/asistencia/registros/p-3', {
      estado: 'JUSTIFICADA', motivo: 'Viaje', tipoJustificacion: 'PERMISO_PREVIO',
    })
    const { datos } = await pedir(INSTRUCTOR, 'GET', '/clases/c-1/asistencia/exportar/pdf')
    expect(datos).toContain('%PDF')
    for (const campo of ['****4567 | Ausente* | 10:02:00 | QR en el aula', 'Justificada*', 'Manual', 'Descarga']) expect(datos).toContain(hex(campo))
    expect(datos).not.toContain(hex('41234567'))
    expect((await pedir(INSTRUCTOR, 'GET', '/clases/c-1/asistencia/exportar/xlsx')).status).toBe(503)
  })
  it('HU-63 incluye sesiones futuras en la planilla sin cambiar el historial del colegiado', async () => {
    const curso = cursosSimulados.find(c => c.titulo.includes('Didáctica'))!
    clases.push({ ...clases[0]!, id: 'futura', cursoId: curso.id, nombre: 'Próxima clase', fecha: '2099-01-01' })
    try {
      const { datos } = await pedir(ADMIN, 'GET', `/cursos/${curso.id}/asistencia/planilla/pdf`)
      expect(datos).toContain(hex('S5: Próxima clase'))
      expect(datos).toContain(hex('****4567 | P | P | P | P | A | 80%'))
      const historial = await pedir(COLEGIADA, 'GET', `/cursos/${curso.id}/mi-asistencia/detalle`)
      expect(historial.datos.porcentaje).toBe(100)
    } finally {
      clases.pop()
    }
  })
  it('HU-63 rechaza ambos formatos sin inscritos y restringe la planilla al docente asignado y al administrador', async () => {
    const vacio = cursosSimulados.find(c => c.modalidad !== 'GRABADO' && !sesionesDeCurso(c.id).length)!
    for (const formato of ['pdf', 'xlsx']) {
      expect(await pedir(ADMIN, 'GET', `/clases/c-2/asistencia/exportar/${formato}`))
        .toMatchObject({ status: 409, datos: { code: 'SIN_REGISTROS' } })
      expect(await pedir(ADMIN, 'GET', `/cursos/${vacio.id}/asistencia/planilla/${formato}`))
        .toMatchObject({ status: 409, datos: { code: 'SIN_REGISTROS' } })
    }
    const curso = cursosSimulados.find(c => c.titulo.includes('Didáctica'))!
    const ruta = `/cursos/${curso.id}/asistencia/planilla/pdf`
    expect((await pedir(ADMIN, 'GET', ruta)).datos).toContain('%PDF')
    expect((await pedir(curso.instructorId, 'GET', ruta)).datos).toContain('%PDF')
    expect((await pedir(curso.instructorId === 'i-1' ? 'i-2' : 'i-1', 'GET', ruta)).status).toBe(403)
    expect((await pedir(COLEGIADA, 'GET', ruta)).status).toBe(403)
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
