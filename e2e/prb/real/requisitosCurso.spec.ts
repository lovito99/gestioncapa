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
  await expect(page.getByLabel(/Porcentaje mínimo de asistencia/)).toHaveValue('80')
  await page.getByLabel(/Porcentaje mínimo de asistencia/).fill('90')
  await page.getByLabel('Exigir un examen oficial').check()
  await page.getByLabel(/Nota mínima sobre 20/).fill('16')
  await page.getByLabel('Exigir la revisión de los PDF obligatorios').check()
  await page.getByRole('button', { name: 'Guardar requisitos', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Requisitos guardados')
  await page.reload()
  await expect(page.getByLabel(/Porcentaje mínimo de asistencia/)).toHaveValue('90')
  await expect(page.getByLabel(/Nota mínima sobre 20/)).toHaveValue('16')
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
