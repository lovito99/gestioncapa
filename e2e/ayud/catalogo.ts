import { irPorMenu } from './menu'
import { expect, test, type Page } from '@playwright/test'
import { cuentas } from './datos'
import { completarAcceso, entrar } from './sesion'
import { confirmarInscripcion, elegirCobro } from './cobroInscripcion'

export async function flujoCatalogo(page: Page, admin: Parameters<typeof entrar>[1], persistente: boolean) {
  await entrar(page, admin)
  const clave = `HU14 catálogo ${Date.now()}`
  const categoria = 'Educación'
  const fixtures = await page.evaluate(async ({ clave, categoria, luz }) => {
    const token = sessionStorage.getItem('gc.token')!
    const llamar = async (ruta: string, data?: object, credencial = token) => {
      const respuesta = await fetch(`/api${ruta}`, { method: data ? 'POST' : 'GET', headers: { Authorization: `Bearer ${credencial}`, 'Content-Type': 'application/json' }, ...(data ? { body: JSON.stringify(data) } : {}) })
      const cuerpo = await respuesta.json()
      if (!respuesta.ok) throw new Error(`${respuesta.status}: ${JSON.stringify(cuerpo)}`)
      return cuerpo
    }
    const instructores = await llamar('/cursos/instructores') as { id: string; nombre: string }[]
    const instructorId = instructores.find(i => i.nombre === 'Carlos Mendoza Ríos')!.id
    const cursos: { id: string; titulo: string }[] = []
    for (let i=0;i<9;i++) {
      const curso = await llamar('/cursos', { titulo: `${clave} Curso ${i}`, descripcion: 'Descripción para elegir esta capacitación.', instructorId,
        categoria, fechaInicio: '2031-02-01', fechaFin: '2031-02-28', horasLectivas: 8, modalidad: i%2 ? 'PRESENCIAL' : 'VIRTUAL', costo: 0, cupos: i===7 ? 1 : 2, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Módulo de ejemplo' }] })
      cursos.push(curso)
      if (i<8) await llamar(`/cursos/${curso.id}/publicar`, {})
    }
    const accesoLuz = await llamar('/auth/login', luz)
    await llamar(`/cursos/${cursos[7]!.id}/inscribirme`, {}, accesoLuz.token)
    return cursos
  }, { clave, categoria, luz: { email: cuentas.luz.email, password: cuentas.luz.password } })
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await completarAcceso(page, cuentas.part)
  await irPorMenu(page, 'Catálogo')
  const buscar = async (texto: string) => {
    await page.getByRole('searchbox', { name: 'Buscar curso' }).fill(texto)
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await expect(page).toHaveURL(url => url.searchParams.get('buscar') === texto.trim())
  }
  const lista = page.getByRole('list').filter({ has: page.getByRole('heading', { level: 2 }) })
  await buscar(clave.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase())
  await expect(page.getByRole('status')).toContainText('Mostrando 1–6 de 8 cursos')
  await expect(lista.getByRole('listitem')).toHaveCount(6)
  await expect(lista.getByText('8 horas lectivas', { exact: true }).first()).toBeVisible()
  await expect(lista.getByText('Gratuito', { exact: true }).first()).toBeVisible()
  await expect(lista.getByText('1 feb – 28 feb 2031', { exact: true }).first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Siguiente ›', exact: true }).click()
  await expect(page.getByText('Página 2 de 2')).toBeVisible()
  await expect(lista.getByRole('listitem')).toHaveCount(2)
  if (persistente) {
    await page.reload()
    await expect(page.getByText('Página 2 de 2')).toBeVisible()
    await expect(lista.getByRole('listitem')).toHaveCount(2)
  }
  await page.getByRole('combobox', { name: 'Modalidad' }).selectOption('VIRTUAL')
  await expect(page).toHaveURL(url => url.searchParams.get('modalidad') === 'VIRTUAL' && !url.searchParams.has('pagina'))
  await expect(page.getByRole('status')).toContainText('de 4 cursos')
  // Con el Figma 14/12 las categorías son botones; la pantalla anterior usa una lista
  const botones = page.getByRole('group', { name: 'Categoría o costo' })
  const conBotones = await botones.isVisible()
  const masFiltros = page.getByRole('button', { name: 'Más filtros' })
  if (conBotones) await botones.getByRole('button', { name: categoria, exact: true }).click()
  else {
    if (await masFiltros.isVisible()) await masFiltros.click()
    await page.getByRole('combobox', { name: 'Categoría' }).selectOption(categoria)
  }
  await expect(page).toHaveURL(url => url.searchParams.get('modalidad') === 'VIRTUAL' && url.searchParams.get('categoria') === categoria)
  await expect(page.getByRole('status')).toContainText('de 4 cursos')
  await expect(page.getByText('Página 1 de 1')).toBeVisible()
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(page).toHaveURL(url => !['buscar', 'modalidad', 'categoria', 'pagina'].some(campo => url.searchParams.has(campo)))
  await expect(page.getByRole('button', { name: 'Limpiar filtros' })).toHaveCount(0)
  await expect(page.getByRole('searchbox', { name: 'Buscar curso' })).toHaveValue('')
  await expect(page.getByRole('combobox', { name: 'Modalidad' })).toHaveValue('')
  if (conBotones) await expect(botones.getByRole('button', { name: 'Todos', exact: true })).toHaveAttribute('aria-pressed', 'true')
  else if (await masFiltros.isVisible()) await expect(page.getByRole('combobox', { name: 'Categoría' })).toHaveValue('')
  await buscar(fixtures[8]!.titulo)
  await expect(page.getByRole('status')).toContainText('No hay cursos que coincidan')
  await buscar(fixtures[7]!.titulo)
  await page.getByRole('link', { name: fixtures[7]!.titulo, exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sin cupos', exact: true })).toBeDisabled()
  const bloqueo = await page.evaluate(async id => {
    const respuesta = await fetch(`/api/cursos/${id}/inscribirme`, { method: 'POST', headers: { Authorization: `Bearer ${sessionStorage.getItem('gc.token')}` } })
    return { status: respuesta.status, cuerpo: await respuesta.json() }
  }, fixtures[7]!.id)
  expect(bloqueo).toMatchObject({ status: 409, cuerpo: { code: 'SIN_CUPOS' } })
  await irPorMenu(page, 'Catálogo')
  await buscar(fixtures[0]!.titulo)
  await page.getByRole('link', { name: fixtures[0]!.titulo, exact: true }).click()
  await confirmarInscripcion(page, false)
  await expect(page.getByText('Ya estás inscrito(a)', { exact: true })).toBeVisible()
  await expect(page.getByText('Inscripción confirmada. Ya puedes ver el curso.')).toBeVisible()
  // El aviso flotante tapa el menú en celular y se pausa si el puntero queda encima
  await page.getByRole('button', { name: 'Close toast' }).click()
  await irPorMenu(page, 'Mis cursos')
  const miCurso = page.getByRole('article').filter({ has: page.getByRole('heading', { name: fixtures[0]!.titulo, exact: true }) })
  await expect(miCurso.getByText('En curso', { exact: true })).toBeVisible()
  await irPorMenu(page, 'Historial')
  await expect(page.getByRole('heading', { name: fixtures[0]!.titulo, exact: true })).toBeVisible()
  await irPorMenu(page, 'Catálogo')
  await buscar('Demo · Didáctica y evaluación')
  await page.getByRole('link', { name: 'Demo · Didáctica y evaluación', exact: true }).click()
  // S3 4.1: la modalidad es una etiqueta y las sesiones se listan con su fecha, horario y lugar
  await expect(page.getByText('Presencial', { exact: true }).first()).toBeVisible()
  await expect(page.locator('dl > div').filter({ hasText: 'Certificado' })).toContainText('asistencia mínima 80 %')
  const sesiones = page.getByRole('region', { name: 'Sesiones', exact: true })
  await expect(sesiones.getByRole('listitem')).toHaveCount(persistente ? 2 : 4)
  await expect(sesiones.getByRole('listitem').first()).toContainText(persistente ? '8:00 a. m. – 9:00 a. m.' : '8:00 a. m. – 2:00 p. m.')
  await expect(sesiones.getByRole('listitem').first()).toContainText(persistente ? 'Sala demo de capacitación' : 'Auditorio principal, piso 2')
  const fechas = await sesiones.locator('time').evaluateAll(elementos => elementos.map(elemento => elemento.getAttribute('datetime')))
  expect(fechas.every(fecha => /^\d{4}-\d{2}-\d{2}$/.test(fecha ?? ''))).toBe(true)
  expect(fechas).toEqual([...fechas].sort())
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: test.info().outputPath('detalle-catalogo.png'), fullPage: true })
}
