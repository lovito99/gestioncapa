import { abrirMenu, irPorMenu } from './menu'
import { expect, type Page, type TestInfo } from '@playwright/test'
import { completarClase } from './clase'
import { claseNueva, cuentas } from './datos'

/** Recorre las pantallas conectadas como administrador con MSW o API real. */
export async function recorrerGestionAdmin(page: Page, intentoReal?: TestInfo) {
  const menu = await abrirMenu(page)
  await expect(menu.getByRole('link', { name: 'Inicio', exact: true })).toHaveAttribute('aria-current', 'page')
  await irPorMenu(page, 'Estado del sistema')
  await page.getByRole('link', { name: 'Gestionar clases' }).click()
  await expect(page).toHaveURL('/admin/clases')
  await page.getByRole('link', { name: 'Nueva clase' }).click()
  // Si el recorrido se interrumpe, la clase sigue ocupando el horario en la API real.
  const indice = intentoReal ? intentoReal.repeatEachIndex * (intentoReal.project.retries + 1) + intentoReal.retry : 0
  const nombre = `Capacitación desde administración E2E (${indice})`
  const fecha = new Date(Date.UTC(2033, 5, 21 + indice)).toISOString().slice(0, 10)
  await completarClase(page, { ...claseNueva, nombre, fecha })
  const qrRotatorio = page.getByRole('checkbox', { name: 'Permitir también el QR rotatorio' })
  await expect(qrRotatorio).not.toBeChecked()
  await page.getByRole('button', { name: 'Guardar clase' }).click()
  await expect(page).toHaveURL('/admin/clases')
  const fila = page.getByRole('row').filter({ hasText: nombre })
  await fila.getByRole('link', { name: `Editar ${nombre}`, exact: true }).click()
  await page.getByLabel('Lugar').fill('Sala de administración')
  await expect(qrRotatorio).not.toBeChecked()
  await qrRotatorio.check()
  await page.getByRole('button', { name: 'Guardar clase' }).click()
  await expect(fila).toContainText('Sala de administración')
  await fila.getByRole('link', { name: `Ver detalle de ${nombre}`, exact: true }).click()
  const detalle = page.url()
  await page.getByRole('link', { name: 'Ver asistencia', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Esta clase aún no tiene agremiados inscritos' })).toBeVisible()
  await page.getByRole('link', { name: 'Ir a inscribir agremiados' }).click()
  await expect(page).toHaveURL(detalle)
  await page.getByLabel('Correo del agremiado').fill(cuentas.luz.email)
  await page.getByRole('button', { name: 'Inscribir', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Inscritos (1)', exact: true })).toBeVisible()
  // La demo y la API real usan nombres distintos para el mismo correo.
  const inscrita = page.getByRole('row').filter({ has: page.getByText(cuentas.luz.email, { exact: true }) })
  const nombreInscrita = await inscrita.getByRole('cell').first().innerText()
  await page.getByRole('link', { name: 'Ver asistencia', exact: true }).click()
  await expect(page.getByRole('heading', { name: /^Asistencia( de la sesión)?$/ })).toBeVisible()
  const asistencia = page.getByRole('row').filter({ has: page.getByText(nombreInscrita, { exact: true }) })
  await expect(asistencia.getByText('Ausente', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Volver al detalle de la clase' }).click()
  await expect(page).toHaveURL(detalle)
  await page.getByRole('link', { name: 'Mostrar QR', exact: true }).click()
  await expect(page.getByRole('heading', { name: nombre, exact: true })).toBeVisible()
  await expect(page.locator('svg').filter({ has: page.locator('title', { hasText: 'Código QR de asistencia' }) })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  // La API real conserva las clases; la simulación en memoria se reinicia al recargar.
  if (intentoReal) {
    await page.reload()
    await expect(page.getByRole('heading', { name: nombre, exact: true })).toBeVisible()
  }
  await page.getByRole('link', { name: 'Volver a clases' }).click()
  await expect(page).toHaveURL('/admin/clases')
  await fila.getByRole('button', { name: `Cancelar ${nombre}`, exact: true }).click()
  await page.getByLabel('Motivo de cancelación').fill('Cambio de sede')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sí, cancelar clase' }).click()
  await expect(fila).toContainText('Cancelada')
  await fila.getByRole('link', { name: `Ver detalle de ${nombre}`, exact: true }).click()
  await expect(page.getByRole('link', { name: 'Mostrar QR', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Inscribir', exact: true })).toHaveCount(0)
  await irPorMenu(page, 'Estado del sistema')
  await expect(page).toHaveURL('/admin')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Estado del sistema', exact: true })).toBeVisible()
}
