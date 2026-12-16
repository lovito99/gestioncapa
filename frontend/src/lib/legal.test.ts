import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { destinoLegalSeguro } from './legal'
import { esquemaRegistro } from './registro'
import { CasillasLegales } from '@/components/legal/CasillasLegales'

describe('HU-57: decisiones y navegación', () => {
  it('rechaza retornos externos, auth, barras invertidas y rutas ajenas', () => {
    for (const valor of ['//otro.invalid', '//[', 'https://otro.invalid', '/\\otro.invalid', '/login', '/aceptar-condiciones', '/desconocido', '/asistencia/otra', '/perfil/otro', '/\t/[', null]) {
      expect(destinoLegalSeguro(valor, '/catalogo')).toBe('/catalogo')
    }
    expect(destinoLegalSeguro('/participante/clases/3?token=prueba', '/catalogo')).toBe('/participante/clases/3?token=prueba')
  })
  it.each(['/asistencia/marcar?token=prueba', '/perfil#datos', '/inicio'])('regresa a %s tras renovar', destino => {
    expect(destinoLegalSeguro(destino, '/catalogo')).toBe(destino)
  })
  it('no admite una sola aceptación ni una versión no identificada en el alta', () => {
    const datos = { dni: '00000071', nombres: 'Prueba', apellidos: 'Local', email: 'prueba@prueba.local', celular: '987654321',
      password: 'abcdefgh', aceptaPrivacidad: true, aceptaTerminos: true, revisionLegal: '57c54000-0000-4000-8000-000000000001' }
    expect(esquemaRegistro.safeParse(datos).success).toBe(true)
    for (const cambio of [{ aceptaTerminos: false }, { aceptaPrivacidad: false }, { revisionLegal: '' }]) {
      expect(esquemaRegistro.safeParse({ ...datos, ...cambio }).success).toBe(false)
    }
  })
  it('presenta casillas sin premarcar y enlaces de lectura independientes', () => {
    const texto = { titulo: 'Sintético', version: 'demo', contenido: 'Prueba', huella: '0'.repeat(64) }
    const html = renderToStaticMarkup(createElement(CasillasLegales, {
      paquete: { revision: '57c54000-0000-4000-8000-000000000001', publicadaEn: '2026-12-14T10:00:00-05:00', terminos: texto, privacidad: texto }
    }))
    expect(html.match(/type="checkbox"/g)).toHaveLength(2)
    expect(html).not.toContain('checked=""')
    expect(html).toContain('/terminos?revision=')
    expect(html).toContain('/privacidad?revision=')
    for (const etiqueta of html.match(/<label[^>]*>[\s\S]*?<\/label>/g) ?? []) expect(etiqueta).not.toContain('<a')
  })
})
