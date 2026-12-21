import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { expect, test } from '../../ayud/prueba'
import { cuentaReal, cuentas } from '../../ayud/datos'
import { completarAcceso, entrar } from '../../ayud/sesion'
import { entornoBackendReal } from '../../ayud/entornoReal'
import { abrirMenu, irPorMenu } from '../../ayud/menu'

test.use({ viewport: { width: 360, height: 800 } })
test('HU-61: consulta pública por DNI y verificación de una constancia histórica por código', async ({ page }) => {
  await page.goto('/verificar')
  const formas = page.getByRole('navigation', { name: 'Forma de consulta' })
  await expect(formas.getByRole('link', { name: 'Por código' })).toBeVisible()
  await formas.getByRole('link', { name: 'Por DNI' }).click()
  await page.getByLabel('DNI').fill('00001234')
  const apellido = page.getByLabel('Primer apellido')
  await apellido.fill('Otro')
  const consultar = page.getByRole('button', { name: 'Consultar', exact: true })
  await consultar.click()
  await expect(page.getByText('No encontramos constancias con esos datos')).toBeVisible()
  await apellido.fill('QUISPE')
  await consultar.click()
  const resultados = page.getByRole('region', { name: 'Constancias encontradas' })
  await expect(resultados.getByRole('heading')).toHaveText('María Quispe · DNI ****1234')
  await expect(page).toHaveURL(/\/verificar\?por=dni$/)
  await resultados.getByRole('link', { name: /Ver la constancia DEMO-HU18-MARIA-SEGURIDAD/ }).click()
  await expect(page).toHaveURL(/\/verificar\/DEMO-HU18-MARIA-SEGURIDAD$/)
  await expect(page.getByRole('region', { name: 'Resultado de la verificación' })).toContainText('Válido')
})

test('HU-20: constancia real de demostración, PDF estable y verificación sin DNI', async ({ page, context }) => {
  test.setTimeout(90000)
  const { stdout } = await promisify(execFile)('node',['--import','tsx','src/scripts/certificadoDemoE2e.ts'],{cwd:'backend',env:{...process.env,...entornoBackendReal}})
  const { cursoId, titulo } = JSON.parse(stdout) as {cursoId:string;titulo:string}
  await entrar(page,cuentaReal)
  await page.goto(`/admin/cursos/${cursoId}/cerrar`)
  await expect(page.getByRole('row').filter({hasText:'María Quispe'})).toContainText('8 de 10 (80 %)')
  await expect(page.getByRole('row').filter({hasText:'Luz Apaza'})).toContainText('7 de 10 (70 %)')
  await page.getByRole('button',{name:'Emitir constancias',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Certificados del curso',exact:true})).toBeVisible()
  const fila=page.getByRole('row').filter({hasText:'María Quispe'})
  const codigo=(await fila.getByRole('link').first().textContent())!.trim()
  await expect(page.getByRole('row').filter({hasText:'Luz Apaza'})).toContainText('No emitido')
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click()
  await completarAcceso(page,cuentas.luz)
  await irPorMenu(page,'Mis cursos')
  await expect(page.getByRole('article').filter({has:page.getByRole('heading',{name:titulo,exact:true})})).toContainText('tu asistencia fue 70 %')
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click()
  await completarAcceso(page,cuentas.part)
  await expect(await abrirMenu(page)).toBeVisible()
  await page.goto(`/certificados/${codigo}`)
  await expect(page.getByText('DEMO / SIN VALIDEZ OFICIAL')).toBeVisible()
  const vista = page.getByTitle('PDF del certificado')
  await expect(vista).toHaveAttribute('src', /^blob:/)
  await expect(page.getByRole('link', { name: 'Abrir para imprimir' })).toHaveAttribute('href', (await vista.getAttribute('src'))!)
  await expect(page.getByText('Firma autorizada')).toHaveCount(0)
  const descargar = async () => {
    const espera=page.waitForEvent('download')
    await page.getByRole('button',{name:'Descargar PDF',exact:true}).click()
    const descarga=await espera
    expect(descarga.suggestedFilename()).toContain(codigo)
    return descarga
  }
  await (await descargar()).saveAs(test.info().outputPath('constancia.pdf'))
  await descargar()
  const qr=page.getByRole('link',{name:`Verificar el certificado ${codigo}`,exact:true})
  await expect(qr).toHaveAttribute('href',new RegExp(`/verificar/${codigo}$`))
  const verificado=page.waitForResponse(r => new URL(r.url()).pathname===`/api/certificados/${codigo}` && r.status()===200)
  await qr.click()
  await verificado
  await expect(page.getByRole('region',{name:'Resultado de la verificación'})).toContainText('Válido')
  const anonima=await context.browser()!.newContext()
  try {
    const publica=await anonima.newPage()
    await publica.goto(`${new URL(page.url()).origin}/verificar/${codigo}`)
    await expect(publica.getByRole('region',{name:'Resultado de la verificación'})).toContainText('Válido')
    await expect(publica.getByRole('region',{name:'Resultado de la verificación'})).not.toContainText('DNI')
    await publica.goto(`${new URL(page.url()).origin}/verificar`)
    await publica.getByLabel('Código del certificado').fill(codigo.toLowerCase())
    await publica.getByRole('button', { name: 'Verificar', exact: true }).click()
    await expect(publica.getByRole('region', { name: 'Resultado de la verificación' })).toContainText('Registro de demostración verificado.')
  } finally {await anonima.close()}
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click()
  await completarAcceso(page,cuentaReal)
  await expect(await abrirMenu(page)).toBeVisible()
  await page.goto(`/admin/cursos/${cursoId}/certificados`)
  const luz=page.getByRole('row').filter({hasText:'Luz Apaza'})
  await luz.getByRole('button',{name:'Emitir por excepción',exact:true}).click()
  const dialogo=page.getByRole('alertdialog')
  await dialogo.getByRole('button',{name:'Emitir constancia',exact:true}).click()
  await expect(dialogo).toContainText('Ingresa el motivo de la excepción.')
  await dialogo.getByLabel('Motivo de la excepción').fill('Justificación del administrador en prueba.')
  await dialogo.getByRole('button',{name:'Emitir constancia',exact:true}).click()
  await expect(luz).toContainText('Por excepción')
})
