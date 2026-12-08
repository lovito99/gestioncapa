import { expect, test } from '../../ayud/prueba'
import { cuentaReal, cuentas } from '../../ayud/datos'
import { apiReal } from '../../ayud/rutas'
import { entrar } from '../../ayud/sesion'

test('HU-42: el aviso permite cancelar y el titular de un pago solicita la devolución', async ({ page, request, browser }) => {
  test.setTimeout(100000)
  const admin = await request.post(`${apiReal}/auth/login`, { data: cuentaReal })
  const headers = { Authorization: `Bearer ${(await admin.json()).token}` }
  const instructores = await (await request.get(`${apiReal}/cursos/instructores`, { headers })).json() as { id: string }[]
  const fecha = (dia: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(Date.now() + dia * 86400000)
  const titulo = `Convocatoria E2E ${Date.now()}`
  const alta = await request.post(`${apiReal}/cursos`, { headers, data: {
    titulo, descripcion: 'Convocatoria de prueba', instructorId: instructores[0]!.id, modalidad: 'PRESENCIAL',
    fechaInicio: fecha(7), fechaFin: fecha(9), horasLectivas: 8, cupos: 6, cupoMinimo: 4, fechaCorte: fecha(0),
    costo: 40, modalidadCobro: 'PREVIO', plazoPagoMinutos: 180, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Material' }],
  } })
  expect(alta.status()).toBe(201)
  const { id } = await alta.json() as { id: string }
  expect((await request.post(`${apiReal}/cursos/${id}/publicar`, { headers })).ok()).toBeTruthy()
  const acceso = await request.post(`${apiReal}/auth/login`, { data: cuentas.part })
  const inscrito = await request.post(`${apiReal}/cursos/${id}/inscribirme`, {
    headers: { Authorization: `Bearer ${(await acceso.json()).token}` }, data: { versionCobro: 1 },
  })
  expect(inscrito.status()).toBe(201)
  const { pagoId } = await inscrito.json() as { pagoId: string }
  const efectivo = await request.post(`${apiReal}/pagos/${pagoId}/efectivo`, { headers, data: {
    referencia: `HU42-${Date.now()}`, importeCentimos: 4000, fechaRecepcion: fecha(0),
  } })
  expect(efectivo.ok(), await efectivo.text()).toBeTruthy()

  await entrar(page, cuentaReal)
  await page.goto('/admin/cursos/nuevo')
  const minimo = page.getByRole('spinbutton', { name: /Cupo mínimo/ })
  await expect(minimo).toHaveValue('1')
  await expect(minimo).toHaveAttribute('required', '')
  await page.getByLabel(/Fecha de inicio/).fill(fecha(7))
  await expect(page.getByLabel('Fecha de corte')).toHaveAccessibleDescription(`Sugerida: ${fecha(4)}. Déjala vacía para usarla.`)
  await page.getByLabel('Tipo de curso').selectOption('GRABADO')
  await expect(minimo).toHaveCount(0)
  await expect.poll(async () => {
    const respuesta = await request.get(`${apiReal}/admin/cursos/${id}/convocatoria`, { headers })
    return (await respuesta.json()).alerta
  }, { timeout: 45000 }).toBe(true)
  await page.goto('/inicio')
  await page.getByRole('link', { name: /no llegó|no llegaron al cupo mínimo/ }).click()
  await page.getByRole('region', { name: 'Avisos de cupo mínimo' })
    .getByRole('link', { name: titulo, exact: true }).click()
  await expect(page.getByText('Bajo el mínimo', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar curso', exact: true }).click()
  const decision = page.getByRole('alertdialog')
  await decision.getByLabel(/Motivo/).fill('Disponibilidad insuficiente del local.')
  await decision.getByRole('button', { name: 'Cancelar curso', exact: true }).click()
  await expect(page.getByText('Cancelada', { exact: true })).toBeVisible()

  const colegiado = await browser.newPage({ viewport: { width: 360, height: 800 } })
  try {
    await entrar(colegiado, cuentas.part)
    await colegiado.goto(`/cursos/${id}`)
    await expect(colegiado.getByText('El curso fue cancelado', { exact: true })).toBeVisible()
    await expect(colegiado.getByText('Motivo: Disponibilidad insuficiente del local.', { exact: true })).toBeVisible()
    await colegiado.getByRole('radio', { name: 'Solicitar devolución' }).check()
    await colegiado.getByRole('button', { name: 'Enviar elección' }).click()
    await expect(colegiado.getByText('Devolución · Pendiente de atención', { exact: true })).toBeVisible()
    expect(await colegiado.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  } finally {
    await colegiado.close()
  }
  await page.goto('/admin/convocatorias')
  await expect(page.getByRole('region', { name: 'Solicitudes de pagos cancelados' })).toContainText(titulo)
});
