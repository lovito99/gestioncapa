import { expect, test } from '../../ayud/prueba'
import { cuentaReal, cuentas } from '../../ayud/datos'
import { publicarCursosConPortada } from '../../ayud/portadas'
import { entrar } from '../../ayud/sesion'

test('HU-58: el agremiado y el administrador comparten la misma ficha pública', async ({ page, context }) => {
  test.setTimeout(90000)
  const { cursos } = await publicarCursosConPortada(page, cuentaReal)
  const { id, titulo } = cursos.conImagen
  const url = new URL(`/c/${id}`, page.url()).href
  // Interceptar antes de la primera navegación de la pestaña. No contactar con Facebook.
  await context.route('https://www.facebook.com/**', ruta => ruta.fulfill({ contentType: 'text/html', body: '' }))

  await page.setViewportSize({ width: 320, height: 760 })
  await entrar(page, cuentas.part)
  await page.goto(`/cursos/${id}`)
  const compartir = page.getByRole('button', { name: `Compartir ${titulo}`, exact: true })
  await compartir.press('Enter')
  const dialogo = page.getByRole('dialog', { name: 'Compartir curso' })
  await expect(dialogo.getByRole('img', { name: titulo })).toBeVisible()
  await dialogo.screenshot({ path: test.info().outputPath('compartirMovil.png') })
  const facebook = dialogo.getByRole('link', { name: /Facebook/ })
  await expect(facebook).toHaveAttribute('href', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`)
  const nueva = page.waitForEvent('popup')
  await facebook.click()
  const publicacion = await nueva
  expect(new URL(publicacion.url()).searchParams.get('u')).toBe(url)
  await publicacion.close()

  const correo = dialogo.getByRole('link', { name: /Correo/ })
  const destino = await correo.getAttribute('href')
  expect(destino).toMatch(/^mailto:\?/)
  const borrador = new URL(destino!)
  expect(borrador.searchParams.get('subject')).toBe(titulo)
  expect(borrador.searchParams.get('body')).toContain(titulo)
  expect(borrador.searchParams.get('body')).toContain(url)
  await expect(correo).not.toHaveAttribute('target', '_blank')
  expect(await dialogo.evaluate(elemento => elemento.scrollWidth <= elemento.clientWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(compartir).toBeFocused()
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()

  await page.setViewportSize({ width: 1280, height: 800 })
  await entrar(page, cuentaReal)
  await page.goto(`/admin/cursos/${id}/editar`)
  await compartir.click()
  await expect(correo).toHaveAttribute('href', destino!)
  await expect(facebook).toHaveAttribute('href', publicacion.url())
  await dialogo.screenshot({ path: test.info().outputPath('compartirAdmin.png') })
  await expect(dialogo.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', /wa\.me\//)
})
