import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { cuentaReal, cuentas } from '../../ayud/datos'
import { entornoBackendReal } from '../../ayud/entornoReal'
import { expect, test } from '../../ayud/prueba'
import { apiReal } from '../../ayud/rutas'
import { entrar } from '../../ayud/sesion'

test('HU-46: agrupar aprobaciones y descargar el certificado de especialización con QR', async ({ page, request, context }) => {
  test.setTimeout(90000)
  async function acceso({ email, password }: { email: string; password: string }) {
    const respuesta = await request.post(apiReal + '/auth/login', { data: { email, password } })
    expect(respuesta.ok()).toBeTruthy()
    return { Authorization: 'Bearer ' + (await respuesta.json()).token }
  }
  const admin = await acceso(cuentaReal)
  const instructor = await acceso(cuentas.instr)
  const titular = await acceso(cuentas.part)
  const titulos: string[] = []
  for (let numero = 0; numero < 2; numero++) {
    const { stdout } = await promisify(execFile)('node', ['--import', 'tsx', 'src/scripts/evaluacionDemoE2e.ts'],
      { cwd: 'backend', env: { ...process.env, ...entornoBackendReal } })
    const { cursoId, titulo } = JSON.parse(stdout)
    titulos.push(titulo)
    const curso = apiReal + '/cursos/' + cursoId
    const detalle = await (await request.get(curso, { headers: instructor })).json()
    const leccion = detalle.modulos[0].materiales[0].id
    const alta = await request.post(curso + '/evaluaciones/gestion', { headers: instructor, data: {
      titulo: 'Evaluación final', oficial: true, leccionesIds: [leccion],
      preguntas: [{ enunciado: '¿Cuántos meses tiene un año?', opciones: ['12', '10'], correcta: 0 }],
    } })
    expect(alta.status()).toBe(201)
    const evaluacion = curso + '/evaluaciones/' + (await alta.json()).id
    expect((await request.post(evaluacion + '/publicar', { headers: instructor })).ok()).toBeTruthy()
    expect((await request.post(curso + '/evaluaciones/lecciones/' + leccion + '/completar', { headers: titular })).ok()).toBeTruthy()
    const pregunta = (await (await request.get(evaluacion, { headers: titular })).json()).preguntas[0]
    const intento = await request.post(evaluacion + '/intentos', { headers: titular, data: {
      operacionId: randomUUID(), respuestas: [{ preguntaId: pregunta.id, opcionId: pregunta.opciones[0].id }],
    } })
    expect((await intento.json()).nota).toBe(20)
    const inscritos = await (await request.get(curso + '/certificados', { headers: admin })).json()
    const resultado = await request.post(curso + '/evaluar-inscripcion', { headers: admin, data: { agremiadoId: inscritos.filas[0].agremiado.id } })
    expect(resultado.ok()).toBeTruthy()
  }

  const nombre = 'Didáctica ' + Date.now()
  await entrar(page, cuentaReal)
  await page.goto('/admin/certificados')
  await page.getByText('Programas de especialización', { exact: true }).click()
  await page.getByLabel('Nombre del programa').fill(nombre)
  await page.getByLabel('Horas mínimas').fill('24')
  const crear = page.getByRole('button', { name: 'Crear programa' })
  await expect(crear).toBeDisabled()
  for (const titulo of titulos) await page.getByRole('checkbox', { name: new RegExp(titulo) }).check()
  await crear.click()
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible()

  const alumno = await context.newPage()
  await alumno.setViewportSize({ width: 360, height: 800 })
  await entrar(alumno, cuentas.part)
  await alumno.goto('/participante/certificados')
  await alumno.getByRole('article').filter({ hasText: nombre }).getByRole('link').click()
  for (const titulo of titulos) await expect(alumno.getByText(titulo, { exact: true })).toBeVisible()
  await expect(alumno.getByText('Nota promedio: 20/20')).toBeVisible()
  await expect(alumno.getByText('24 horas lectivas')).toBeVisible()
  expect(await alumno.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const descarga = alumno.waitForEvent('download')
  await alumno.getByRole('button', { name: 'Descargar PDF' }).click()
  await (await descarga).saveAs(test.info().outputPath('programa.pdf'))
  await alumno.getByRole('link', { name: /Verificar el certificado CPPP-P-/ }).click()
  const verificacion = alumno.getByRole('region', { name: 'Resultado de la verificación' })
  await expect(verificacion).toContainText('Válido')
  await expect(verificacion).toContainText(nombre)
  await expect(verificacion).not.toContainText('Nota')
})
