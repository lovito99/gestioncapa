import { expect, type Page } from '@playwright/test'
import { cuentas } from './datos'
import { completarAcceso, entrar } from './sesion'
import { confirmarInscripcion, elegirCobro } from './cobroInscripcion'

export async function flujoInscripcionCurso(page: Page, admin: Parameters<typeof entrar>[1]) {
  await entrar(page, admin)
  const titulo = `HU16 · Curso con costo ${Date.now()}`
  const id = await page.evaluate(async titulo => {
    const cabeceras = { Authorization: `Bearer ${sessionStorage.getItem('gc.token')}`, 'Content-Type': 'application/json' }
    const instructores = await (await fetch('/api/cursos/instructores', { headers: cabeceras })).json()
    const respuesta = await fetch('/api/cursos', { method: 'POST', headers: cabeceras, body: JSON.stringify({
      titulo, descripcion: 'Reserva de vacante pendiente de pago.', instructorId: instructores[0].id,
      horasLectivas: 8, modalidad: 'VIRTUAL', costo: 45, modalidadCobro:'PREVIO',plazoPagoMinutos:60,cupos: 1, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Introducción' }],
    }) })
    if (respuesta.status !== 201) throw new Error(await respuesta.text())
    const curso = await respuesta.json()
    const publicado = await fetch(`/api/cursos/${curso.id}/publicar`, { method: 'POST', headers: cabeceras, body: '{}' })
    if (!publicado.ok) throw new Error(await publicado.text())
    return curso.id as string
  }, titulo)
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
  await completarAcceso(page, cuentas.part)
  await page.getByRole('link', { name: 'Catálogo', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Buscar curso' }).fill(titulo)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await page.getByRole('link', { name: titulo, exact: true }).click()
  const respuesta = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(`/cursos/${id}/inscribirme`))
  await confirmarInscripcion(page, true)
  expect((await respuesta).status()).toBe(201)
  // S3 7.1: tras confirmar se elige la forma de pago; la reserva queda pendiente
  await expect(page).toHaveURL(`/cursos/${id}/pagar`)
  await expect(page.getByText('Pendiente de pago', { exact: true }).first()).toBeVisible()
  await page.getByRole('link', { name: 'Inicio', exact: true }).click()
  const pendientes = page.getByRole('region', { name: 'Pagos pendientes', exact: true })
  await expect(pendientes.getByRole('link', { name: titulo, exact: true })).toHaveAttribute('href', `/cursos/${id}/pagar`)
  const enCurso = page.getByRole('region', { name: 'Cursos en curso', exact: true })
  await expect(enCurso.getByRole('link', { name: titulo, exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Mis cursos', exact: true }).click()
  const tarjeta = page.getByRole('article').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) })
  await expect(tarjeta.getByText('Pendiente de pago', { exact: true })).toBeVisible()
  await expect(tarjeta.getByText('En curso', { exact: true })).toHaveCount(0)
  await tarjeta.getByRole('link', { name: titulo, exact: true }).click()
  await expect(page.getByText('Inscripción pendiente de pago', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ir a pagar', exact: true })).toHaveAttribute('href', `/cursos/${id}/pagar`)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}
