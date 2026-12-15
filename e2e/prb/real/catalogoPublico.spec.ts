import { expect, test } from '../../ayud/prueba'
import { completarAcceso,entrar } from '../../ayud/sesion'
import { cuentas,cuentaReal } from '../../ayud/datos'
import { flujoInscripcionPublica } from '../../ayud/catalogoInscripcion'
import { flujoConstanciasPublicas } from '../../ayud/catalogoConstancias'

test('HU22-P4: consultar constancias funciona sin sesión con el verificador real',async({page})=>{
  await flujoConstanciasPublicas(page)
})

test('HU22-P3: visitante retoma curso y confirma inscripción o reserva con API y BD reales',async({page})=>{
  test.setTimeout(90000)
  await flujoInscripcionPublica(page,cuentaReal,true)
})

test('HU22-P1: un 401 conserva el curso tras recargar y volver a iniciar sesión', async ({ page, request }) => {
  test.setTimeout(60000)
  const datos = await (await request.get('/api/publico/cursos')).json()
  const curso = datos.items.find((item: { cuposDisponibles: number }) => item.cuposDisponibles > 0) as { id: string; titulo: string }
  const detalle = `/cursos/${curso.id}`
  const login = `/login?curso=${curso.id}`
  const titulo = page.getByRole('heading', { name: curso.titulo, exact: true })
  const aviso = page.getByRole('alert')
  const falso = ['{"alg":"HS256","typ":"JWT"}', JSON.stringify({ sub: '1', exp: Date.now() / 1000 + 3600 })]
    .map(parte => Buffer.from(parte).toString('base64url')).concat('firma-invalida').join('.')

  await entrar(page, cuentas.part)
  await page.goto(detalle)
  await expect(titulo).toBeVisible()

  for (const ruta of [detalle, login, `/registro?curso=${curso.id}`]) {
    // Cambiar el token solo al iniciar el documento nuevo, sin afectar peticiones del anterior.
    const inyeccion = await page.addInitScript(token => {
      if (window === window.top && sessionStorage.getItem('gc.token')) sessionStorage.setItem('gc.token', token)
    }, falso)
    // El 401 puede redirigir al login antes del evento load de la página de origen.
    const [verificacion] = await Promise.all([
      page.waitForResponse('/api/auth/me'),
      ruta === detalle ? page.reload({ waitUntil: 'commit' }) : page.goto(ruta, { waitUntil: 'commit' }),
    ])
    await inyeccion.dispose()
    expect(verificacion.status()).toBe(401)
    await expect(page).toHaveURL(login)
    await expect(aviso).toContainText('Tu sesión expiró')

    if (ruta === detalle) {
      await page.reload()
      await expect(page).toHaveURL(login)
      await expect(aviso).toContainText('Tu sesión expiró')
    }
    await completarAcceso(page, cuentas.part)
    await expect(page).toHaveURL(detalle)
    await expect(titulo).toBeVisible()
  }
})

test('RF-07: catálogo anónimo conectado al servidor real', async ({ page, request }) => {
  const respuesta = await request.get('/api/publico/cursos?tamanoPagina=50')
  expect(respuesta.status()).toBe(200)
  const datos = await respuesta.json()
  expect(datos.items.length).toBeGreaterThan(0)
  await page.goto('/capacitaciones')
  await expect(page.getByRole('heading', { name: 'Cursos vigentes del CPPP' })).toBeVisible()
  await expect(page.getByRole('heading', { name: datos.items[0].titulo })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Iniciar sesión', exact: true })).toBeVisible()
  expect((await request.get('/api/catalogo/cursos/pagina')).status()).toBe(401)
  expect((await request.get(`/api/cursos/${datos.items[0].id}`)).status()).toBe(401)
})
