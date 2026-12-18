import { cuentas } from '../../ayud/datos'
import { expect, test } from '../../ayud/prueba'
import { entrar } from '../../ayud/sesion'

test('HU-66: las sesiones enlazan a YouTube integrado o a Drive en otra pestaña', async ({ page }) => {
  test.setTimeout(60000)
  await page.route('https://www.youtube-nocookie.com/**', ruta => ruta.fulfill({ contentType: 'text/html', body: 'Reproductor de prueba' }))
  await entrar(page, cuentas.part)
  await page.goto('/cursos/7')
  await page.getByRole('link', { name: 'Grabaciones', exact: true }).click()
  await expect(page.getByText('Aún no disponible')).toHaveCount(2)
  await expect(page.getByText(/1 h 52 min/)).toBeVisible()
  await page.getByRole('button', { name: 'Sesiones', exact: true }).click()
  const drive = page.getByRole('link', { name: /Ver grabación \(abre en otra pestaña/ })
  await expect(drive).toHaveAttribute('target', '_blank')
  await page.getByRole('link', { name: 'Ver grabación', exact: true }).click()
  await expect(page.locator('iframe[title^="Grabación"]')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ')
  await expect(page.getByText(/no cuenta como asistencia/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
