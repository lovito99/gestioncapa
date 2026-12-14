import { describe, expect, it } from 'vitest'
import { retornoConsentimiento, rutaConsentimiento } from './consentimiento'

describe('retorno después del consentimiento', () => {
  it('conserva el curso, parámetros y fragmento', () => {
    const destino = '/cursos/14?origen=panel#sesiones'
    const entrada = new URL(rutaConsentimiento(destino), 'https://app.example').searchParams.get('desde')
    expect(retornoConsentimiento(entrada)).toBe(destino)
  })

  it.each(['https://otro.example', '//otro.example', '/\\otro.example', '/\n/otro.example', '/ruta/..//otro.example', '/consentimiento/'])('descarta %s', destino => {
    expect(retornoConsentimiento(destino)).toBe('/inicio')
  })
})
