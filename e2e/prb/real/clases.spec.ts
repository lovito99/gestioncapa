import { expect, test } from '../../ayud/prueba'
import { completarClase } from '../../ayud/clase'
import { claseNueva, cuentas } from '../../ayud/datos'
import { apiReal, rutas } from '../../ayud/rutas'
import { entrar } from '../../ayud/sesion'

// gestioncapa_e2e reinicia sus clases y carga datos demo en cada ejecución.
test('PRG-10: la coordinadora crea, edita y cancela una clase con el backend real', async ({ page }) => {
  await entrar(page, cuentas.coord); await page.goto('/admin/clases')
  await page.getByRole('link', { name: 'Nueva clase' }).click()
  await completarClase(page)
  await page.getByRole('button', { name: 'Guardar clase' }).click()
  await expect(page).toHaveURL(rutas.clases)
  const fila = page.getByRole('row').filter({ hasText: claseNueva.nombre })
  await expect(fila).toContainText(claseNueva.lugar)
  await expect(fila).toContainText(claseNueva.instructor)

  // La clase persiste: sigue en la lista tras recargar.
  await page.reload()
  await fila.getByRole('link', { name: `Editar ${claseNueva.nombre}`, exact: true }).click()
  await page.getByLabel('Lugar').fill('Sala actualizada')
  await page.getByRole('button', { name: 'Guardar clase' }).click()
  await expect(fila).toContainText('Sala actualizada')

  // El servidor detecta el cruce con la clase recién creada.
  await page.getByRole('link', { name: 'Nueva clase' }).click()
  await completarClase(page, { ...claseNueva, nombre: 'Cruce E2E', inicio: '10:30', fin: '11:30' })
  await page.getByRole('button', { name: 'Guardar clase' }).click()
  await expect(page.getByRole('alert')).toContainText('Conflicto de horario')
  await expect(page.getByRole('alert')).toContainText(claseNueva.nombre)
  await expect(page).toHaveURL(rutas.nueva)

  await page.goto(rutas.clases)
  await fila.getByRole('button', { name: `Cancelar ${claseNueva.nombre}`, exact: true }).click()
  const dialogo = page.getByRole('alertdialog')
  await page.getByLabel('Motivo de cancelación').fill('Cambio de sede')
  await dialogo.getByRole('button', { name: 'Sí, cancelar clase' }).click()
  await expect(dialogo).toHaveCount(0)
  await expect(fila).toContainText('Cancelada')
  await page.reload()
  await expect(fila).toContainText('Cancelada')
  await expect(fila.getByRole('link', { name: `Editar ${claseNueva.nombre}`, exact: true })).toHaveCount(0)
})

test('HU-24: el instructor reprograma y cancela con motivo, incluso el enlace guardado al QR queda bloqueado', async ({ page }, intento) => {
  // La BD conserva las clases si un intento falla antes de cancelarlas.
  const indice = intento.repeatEachIndex * (intento.project.retries + 1) + intento.retry
  const nombre = `Taller HU-24 (${indice})`
  const fecha = (dia: number) => new Date(Date.UTC(2036, 3, dia + 2 * indice)).toISOString().slice(0, 10)
  const nuevaFecha = fecha(11)
  await entrar(page, cuentas.coord)
  await page.goto(rutas.nueva)
  await completarClase(page, { ...claseNueva, nombre, fecha: fecha(10) })
  await page.getByRole('checkbox', { name: 'Permitir también el QR rotatorio' }).check()
  await page.getByRole('button', { name: 'Guardar clase' }).click()
  await expect(page).toHaveURL(rutas.clases)
  // El aviso de creación puede cubrir el botón mientras el puntero está encima.
  await page.getByRole('button', { name: 'Cerrar sesión' }).press('Enter')
  await expect(page).toHaveURL(rutas.login)
  await entrar(page, cuentas.instr)
  await page.goto(rutas.instructor)
  const fila = page.getByRole('row').filter({ hasText: nombre })
  const qr = await fila.getByRole('link', { name: 'Mostrar QR' }).getAttribute('href')
  await fila.getByRole('button', { name: 'Reprogramar' }).click()
  const dialogo = page.getByRole('alertdialog')
  const guardar = dialogo.getByRole('button', { name: 'Guardar horario' })
  await expect(guardar).toBeDisabled()
  await dialogo.getByLabel('Nueva fecha').fill(nuevaFecha)
  await guardar.click()
  await expect(dialogo).toHaveCount(0)
  await page.reload()
  await fila.getByRole('button', { name: 'Reprogramar' }).click()
  await expect(dialogo.getByLabel('Nueva fecha')).toHaveValue(nuevaFecha)
  await dialogo.getByRole('button', { name: 'Volver' }).click()
  await fila.getByRole('button', { name: 'Cancelar sesión' }).click()
  const confirmar = dialogo.getByRole('button', { name: 'Sí, cancelar sesión' })
  await expect(confirmar).toBeDisabled()
  await dialogo.getByLabel('Motivo de cancelación').fill('Cierre de la sede')
  await confirmar.click()
  await expect(fila).toHaveCount(0)
  await page.goto(qr!)
  await expect(page.getByText('La clase está cancelada.')).toBeVisible()
})

test('HU-24: cancelar una sesión virtual desde el curso impide abrir el enlace de la sala', async ({ page, request }) => {
  const login = await request.post(apiReal + '/auth/login', { data: cuentas.coord })
  const headers = { Authorization: 'Bearer ' + (await login.json()).token }
  const instructores = await (await request.get(apiReal + '/cursos/instructores', { headers })).json()
  const alta = await request.post(apiReal + '/cursos', { headers, data: {
    titulo: 'Curso virtual HU-24', instructorId: instructores[0].id, horasLectivas: 2, modalidad: 'VIRTUAL',
    costo: 0, cupos: 10, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Taller' }],
  } })
  expect(alta.status()).toBe(201)
  const curso = '/cursos/' + (await alta.json()).id
  const sesion = await request.post(apiReal + curso + '/sesiones', { headers, data: {
    nombre: 'Taller en línea', fecha: '2036-08-10', horaInicio: '09:00', horaFin: '11:00', modalidad: 'VIRTUAL',
  } })
  expect(sesion.status()).toBe(201)
  const detalle = await (await request.get(apiReal + curso, { headers })).json()
  const sala = detalle.sesiones[0].reunion.identificador
  await entrar(page, cuentas.coord)
  await page.goto('/admin' + curso + '/sesiones')
  await page.getByRole('button', { name: 'Cancelar sesión' }).click()
  await page.getByLabel('Motivo de cancelación').fill('Falla de conectividad')
  await page.getByRole('button', { name: 'Sí, cancelar sesión' }).click()
  await expect(page.getByText(/Aún no hay sesiones/)).toBeVisible()
  await page.goto('/reuniones/' + sala)
  await expect(page.getByRole('heading', { name: 'La sala virtual está cancelada' })).toBeVisible()
})
