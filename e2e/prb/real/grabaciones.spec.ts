import { claseNueva, cuentas } from '../../ayud/datos'
import { expect, test } from '../../ayud/prueba'
import { entrar } from '../../ayud/sesion'

test('HU-66: el instructor publica en Drive, el inscrito recibe el aviso y abre la grabación en móvil', async ({ page, browser }) => {
  test.setTimeout(90000)
  const drive = 'https://drive.google.com/file/d/ejemploHu66/view'
  await entrar(page, cuentas.instr)
  await page.goto('/cursos')
  await page.getByRole('link', { name: claseNueva.curso, exact: true }).click()
  await page.getByRole('link', { name: 'Grabaciones', exact: true }).click()
  await expect(page).toHaveURL(/\/cursos\/\d+\/grabaciones$/)
  const destino = page.url()
  await page.goto('/instructor/clases')
  const clase = page.getByRole('row').filter({ hasText: 'Demo · Sesión 1 de Seguridad' })
  await clase.getByRole('link', { name: 'Grabaciones', exact: true }).click()
  await expect(page).toHaveURL(destino)
  const fila = page.getByRole('listitem').filter({ hasText: 'Demo · Sesión 1 de Seguridad' })
  await fila.getByRole('button', { name: /Agregar la grabación/ }).click()
  const dialogo = page.getByRole('alertdialog')
  const campo = dialogo.getByLabel('Enlace de YouTube o Google Drive')
  await campo.fill('https://drive.google.com/drive/folders/carpeta')
  await expect(dialogo.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  await campo.fill(drive)
  await expect(dialogo).toContainText('Restringe el permiso')
  await dialogo.getByRole('button', { name: 'Guardar' }).click()
  await expect(fila.getByRole('button', { name: /Reemplazar/ })).toBeVisible()

  const alumno = await browser.newPage({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })
  try {
    await alumno.context().route('https://drive.google.com/**', ruta => ruta.fulfill({ contentType: 'text/html', body: 'Archivo de prueba' }))
    await entrar(alumno, cuentas.part)
    await alumno.getByRole('button', { name: /^Notificaciones/ }).click()
    await alumno.getByRole('button', { name: /Grabación disponible.*Demo · Sesión 1/ }).first().click()
    await expect(alumno).toHaveURL(/\/cursos\/\d+\/grabaciones$/)
    await expect(alumno.getByText('Aún no disponible').first()).toBeVisible()
    const ver = alumno.getByRole('link', { name: /Ver \(abre en otra pestaña/ })
    await expect(ver).toHaveAttribute('href', drive)
    const abierta = alumno.waitForEvent('popup')
    await ver.click()
    const archivo = await abierta
    await expect(archivo).toHaveURL(drive)
    await archivo.close()
    await alumno.getByRole('link', { name: 'Volver al curso' }).click()
    await expect(alumno.getByRole('link', { name: /Ver grabación/ })).toHaveAttribute('href', drive)
    expect(await alumno.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  } finally {
    await alumno.close()
    await fila.getByRole('button', { name: /Quitar la grabación/ }).click()
    await expect(fila.getByRole('button', { name: /Agregar la grabación/ })).toBeVisible()
  }
})
