import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { entornoBackendReal } from '../../ayud/entornoReal'
import { confirmarInscripcion } from '../../ayud/cobroInscripcion'
import { expect, test } from '../../ayud/prueba'
import { cuentaReal, cuentas } from '../../ayud/datos'
import { apiReal } from '../../ayud/rutas'
import { entrar } from '../../ayud/sesion'

test('HU-44: el instructor configura requisitos y el colegiado ve qué falta', async ({ page, request, context }) => {
  test.setTimeout(60000)
  const acceso = await request.post(`${apiReal}/auth/login`, { data: cuentaReal })
  expect(acceso.ok()).toBeTruthy()
  const headers = { Authorization: `Bearer ${(await acceso.json()).token}` }
  const respuesta = await request.get(`${apiReal}/cursos/instructores`, { headers })
  const instructores = await respuesta.json() as { id: string; nombre: string }[]
  const instructor = instructores.find(persona => persona.nombre === 'Carlos Mendoza Ríos')!
  const ids: string[] = []
  const marca = Date.now()
  for (const titulo of [`Requisitos previos ${marca}`, `Curso siguiente ${marca}`]) {
    const alta = await request.post(`${apiReal}/cursos`, { headers, data: {
      titulo, descripcion: 'Prueba de requisitos.', instructorId: instructor.id, horasLectivas: 8,
      modalidad: 'PRESENCIAL', costo: 0, cupos: 20, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Material de prueba' }],
    } })
    expect(alta.status()).toBe(201)
    const curso = await alta.json() as { id: string }
    ids.push(curso.id)
    expect((await request.post(`${apiReal}/cursos/${curso.id}/publicar`, { headers })).ok()).toBeTruthy()
  }
  const [previo, siguiente] = ids as [string, string]
  await entrar(page, cuentas.instr)
  await page.goto(`/cursos/${previo}`)
  await page.getByRole('link', { name: 'Configurar requisitos', exact: true }).click()
  await expect(page.getByLabel(/Asistencia mínima/)).toHaveValue('80')
  await page.getByLabel(/Asistencia mínima/).fill('90')
  await page.getByLabel('Tiene examen con nota mínima').check()
  await page.getByLabel(/Nota mínima del examen/).fill('16')
  await page.getByLabel('Pide documentos obligatorios').check()
  await page.getByRole('button', { name: 'Guardar requisitos', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Requisitos guardados')
  await page.reload()
  await expect(page.getByLabel(/Asistencia mínima/)).toHaveValue('90')
  await expect(page.getByLabel(/Nota mínima del examen/)).toHaveValue('16')
  await page.goto(`/instructor/cursos/${siguiente}/requisitos`)
  await page.getByLabel('Curso previo').selectOption(previo)
  await page.getByRole('button', { name: 'Guardar requisitos', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Requisitos guardados')

  const accesoColegiado = await request.post(`${apiReal}/auth/login`, { data: cuentas.part })
  expect(accesoColegiado.ok()).toBeTruthy()
  const cabeceras = { Authorization: `Bearer ${(await accesoColegiado.json()).token}` }
  const denegada = await request.post(`${apiReal}/cursos/${siguiente}/inscribirme`, { headers: cabeceras, data: {} })
  expect(denegada.status()).toBe(409)
  expect((await denegada.json()).code).toBe('CURSO_PREVIO_PENDIENTE')
  expect((await request.post(`${apiReal}/cursos/${previo}/inscribirme`, { headers: cabeceras, data: {} })).status()).toBe(201)
  const colegiado = await context.newPage()
  await colegiado.setViewportSize({ width: 360, height: 800 })
  await entrar(colegiado, cuentas.part)
  await colegiado.goto(`/cursos/${previo}`)
  const progreso = colegiado.getByRole('region', { name: 'Requisitos de finalización' })
  await expect(progreso).toContainText('90 % de asistencia')
  await expect(progreso).toContainText('al menos 16 sobre 20')
  await expect(progreso).toContainText('documentos obligatorios')
  expect(await colegiado.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await colegiado.goto(`/cursos/${siguiente}`)
  await expect(colegiado.getByText('Curso previo pendiente', { exact: true })).toBeVisible()
});

test('HU-38: encadena cursos y habilita la inscripción tras acreditar el previo', async ({ page, request, context }) => {
  test.setTimeout(90000)
  const clavesRepetidas: string[] = []
  page.on('console', mensaje => {
    if (mensaje.type() === 'error' && mensaje.text().includes('same key')) clavesRepetidas.push(mensaje.text())
  })
  const { stdout } = await promisify(execFile)('node', ['--import', 'tsx', 'src/scripts/certificadoDemoE2e.ts'],
    { cwd: 'backend', env: { ...process.env, ...entornoBackendReal } })
  const { cursoId: previo, titulo } = JSON.parse(stdout) as { cursoId: string; titulo: string }
  const sesion = await request.post(apiReal + '/auth/login', { data: cuentaReal })
  const headers = { Authorization: 'Bearer ' + (await sesion.json()).token }
  const docentes = await (await request.get(apiReal + '/cursos/instructores', { headers })).json()
  const alta = await request.post(apiReal + '/cursos', { headers, data: {
    titulo: 'Especialización HU38 ' + Date.now(), instructorId: docentes[0].id, horasLectivas: 8,
    modalidad: 'PRESENCIAL', costo: 0, modalidadCobro: 'GRATUITO', cupos: 5,
    tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Ejercicios' }],
  } })
  expect(alta.status()).toBe(201)
  const siguiente = (await alta.json()).id as string
  const ruta = '/cursos/' + siguiente
  await page.setViewportSize({ width: 360, height: 800 })
  await entrar(page, cuentaReal)
  await page.goto(ruta)
  const selector = page.getByLabel('Curso previo requerido')
  const guardar = page.getByRole('button', { name: 'Guardar curso previo' })
  await selector.selectOption(previo)
  await guardar.click()
  await expect(page.getByText('Curso previo actualizado.')).toBeVisible()
  await page.reload()
  await expect(selector).toHaveValue(previo)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Publicar en catálogo' }).click()
  await expect(page.getByRole('button', { name: 'Publicar en catálogo' })).toHaveCount(0)
  await page.goto('/cursos/' + previo)
  await selector.selectOption(siguiente)
  await guardar.click()
  await expect(page.getByText(/no forme un ciclo/)).toBeVisible()
  expect(clavesRepetidas).toEqual([])

  const titular = await context.newPage()
  await titular.setViewportSize({ width: 360, height: 800 })
  await entrar(titular, cuentas.part)
  await titular.goto(ruta)
  const inscribirme = titular.getByRole('button', { name: 'Inscribirme', exact: true })
  await expect(titular.getByRole('link', { name: titulo })).toHaveAttribute('href', '/cursos/' + previo)
  await expect(inscribirme).toHaveCount(0)
  const cierre = await request.post(apiReal + '/cursos/' + previo + '/cerrar', { headers, data: { excepciones: [] } })
  expect(cierre.ok()).toBeTruthy()
  await titular.reload()
  await confirmarInscripcion(titular, false)
  await expect(titular.getByText('Ya estás inscrito(a)', { exact: true })).toBeVisible()
})
