import { continuarAlPago } from './pagoCurso'
import { irPorMenu } from './menu'
import { expect, type Page } from '@playwright/test'
import { cuentas } from './datos'
import { completarAcceso, entrar } from './sesion'
import { confirmarInscripcion, elegirCobro } from './cobroInscripcion'

export async function flujoInscripcionPublica(page: Page, administrador: Parameters<typeof entrar>[1], persistente: boolean) {
  const errores: string[] = []
  page.on('pageerror', error => errores.push(error.message))
  await entrar(page, administrador)
  const cursos: { id: string; titulo: string; costo: number }[] = []
  // El cierre espera la API y luego navega a /login: sin esperarlo, un clic posterior puede ser reemplazado.
  const cerrarSesion = async () => {
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
    await expect(page).toHaveURL(/\/login(\?.*)?$/)
  }
  for (const costo of [0, 25]) {
    const titulo = `HU22 elección ${costo} ${Date.now()}`
    await irPorMenu(page, 'Cursos')
    await page.getByRole('link', { name: 'Nuevo curso', exact: true }).click()
    await page.getByLabel('Nombre del curso').fill(titulo)
    await page.getByRole('textbox', { name: 'Descripción', exact: true }).fill('Curso público para elegir e inscribirse.')
    await page.getByLabel('Categoría').selectOption('Educación')
    await page.getByLabel('Instructor asignado').selectOption({ label: 'Carlos Mendoza Ríos' })
    await page.getByLabel('Fecha de inicio').fill('2031-02-01')
    await page.getByLabel('Fecha de fin').fill('2031-02-28')
    await page.getByLabel('Horas lectivas').fill('8')
    await elegirCobro(page, costo === 0 ? 'GRATUITO' : 'PREVIO', costo)
    await page.getByLabel('Cupos').fill('1')
    await page.getByRole('button', { name: '+ Agregar módulo', exact: true }).click()
    await page.getByLabel('Nombre del módulo 1').fill('Contenido de prueba')
    await page.getByRole('button', { name: 'Listo', exact: true }).click()
    const alta = page.waitForResponse(respuesta => respuesta.request().method() === 'POST' && respuesta.url().endsWith('/api/cursos'))
    await page.getByRole('button', { name: 'Guardar borrador', exact: true }).click()
    const respuesta = await alta
    expect(respuesta.status()).toBe(201)
    const curso = await respuesta.json() as { id: string; titulo: string }
    await expect(page.getByRole('heading', { name: 'Editar curso', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Volver a cursos', exact: true }).click()
    await page.getByRole('link', { name: curso.titulo, exact: true }).click()
    await page.getByRole('button', { name: 'Publicar en catálogo', exact: true }).click()
    await expect(page.getByText('Publicado', { exact: true })).toBeVisible()
    cursos.push({ ...curso, costo })
  }
  await cerrarSesion()
  await page.setViewportSize({ width: 360, height: 800 })
  const solicitudes: string[] = []
  page.on('request', solicitud => { if (solicitud.method() === 'POST' && solicitud.url().includes('/inscribirme')) solicitudes.push(solicitud.url()) })
  const buscar = async (titulo: string) => {
    // Sobre un aviso emergente el puntero lo mantiene abierto y tapa el logo
    await page.mouse.move(0, 700)
    await page.getByRole('banner').getByRole('link', { name: 'Colegio Profesional de Profesores del Perú – Región Cusco', exact: true }).click()
    // El logo lleva a la portada; desde ahí se abre el catálogo
    await page.getByRole('link', { name: 'Ver cursos', exact: true }).click()
    await page.getByRole('searchbox', { name: 'Buscar curso', exact: true }).fill(titulo)
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  }
  for (const curso of cursos) {
    await buscar(curso.titulo)
    const tarjeta = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: curso.titulo, exact: true }) })
    await expect(tarjeta).toContainText('8 horas lectivas')
    await expect(tarjeta).toContainText(curso.costo ? 'S/ 25.00' : 'Gratuito')
    // SCRUM-187: la tarjeta abre la página pública y desde ahí «Inscribirme» pide el acceso
    await tarjeta.getByRole('link', { name: curso.titulo, exact: true }).click()
    await expect(page).toHaveURL(`/capacitaciones/${curso.id}`)
    await expect(page.getByRole('heading', { level: 1, name: curso.titulo, exact: true })).toBeVisible()
    await page.getByRole('region', { name: 'Inscripción', exact: true }).getByRole('button', { name: 'Inscribirme', exact: true }).click()
    await expect(page).toHaveURL(`/login?curso=${curso.id}`)
    solicitudes.length = 0
    await completarAcceso(page, cuentas.part)
    await expect(page).toHaveURL(`/cursos/${curso.id}`)
    await expect(page.getByRole('heading', { name: curso.titulo, exact: true })).toBeVisible()
    expect(solicitudes).toEqual([])
    const inscripcion = page.waitForResponse(respuesta => respuesta.request().method() === 'POST' && respuesta.url().endsWith(`/cursos/${curso.id}/inscribirme`))
    await confirmarInscripcion(page, curso.costo > 0)
    const resultado = await inscripcion
    expect(resultado.status()).toBe(201)
    expect((await resultado.json()).estado).toBe(curso.costo ? 'PENDIENTE_PAGO' : 'EN_CURSO')
    // S3 7.1: con pago previo se pasa a «¿Cómo quieres pagar?»; gratis, el curso queda confirmado
    if (curso.costo) {
      await expect(page).toHaveURL(`/cursos/${curso.id}/pagar`)
      await continuarAlPago(page)
      await expect(page.getByRole('heading', { name: '¿Cómo quieres pagar?', exact: true })).toBeVisible()
      // Sin recargar: en la demo, recargar reinicia los datos simulados
      await page.getByRole('link', { name: 'Volver a mis cursos', exact: true }).click()
      await page.getByRole('article').filter({ has: page.getByRole('heading', { name: curso.titulo, exact: true }) }).getByRole('link', { name: curso.titulo, exact: true }).click()
    }
    const estado = curso.costo ? 'Inscripción pendiente de pago' : 'Ya estás inscrito(a)'
    await expect(page.getByText(estado, { exact: true })).toBeVisible()
    if (persistente) await page.reload()
    await expect(page.getByText(estado, { exact: true })).toBeVisible()
    expect(solicitudes).toHaveLength(1)
    await cerrarSesion()
  }
  const lleno = cursos[1]!
  await buscar(lleno.titulo)
  const tarjeta = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: lleno.titulo, exact: true }) })
  await expect(tarjeta).toContainText('Sin cupos')
  await expect(tarjeta.getByRole('link', { name: /Inscribirme/ })).toHaveCount(0)
  expect(errores).toEqual([])
}
