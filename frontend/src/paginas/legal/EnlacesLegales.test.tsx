// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { PiePagina } from '@/components/layout/PiePagina'
import { DetalleCursoPagina } from '@/paginas/cursos/DetalleCursoPagina'
import { PaginaPublicaCursoPagina } from '@/paginas/cursos/PaginaPublicaCursoPagina'
import { TextoLegalPagina } from './TextoLegalPagina'

vi.mock('@/auth/useAuth', () => ({ useAuth: () => ({ usuario: { id: '12', rol: 'AGREMIADO' } }) }))

const revision = '57c54000-0000-4000-8000-000000000001'
const texto = { version: 'histórica', titulo: 'Documento de prueba', contenido: 'Texto de prueba' }

function mostrar(ruta: string) {
  const cache = new QueryClient()
  const curso = { id: '42', titulo: 'Prueba', estado: 'PUBLICADO', modalidad: 'VIRTUAL', categoria: 'General',
    modalidadCobro: 'GRATUITO', costo: 0, sesiones: [], modulos: [], cuposDisponibles: 3 }
  cache.setQueryData(['cursos', 'publico', 'detalle', curso.id], curso)
  cache.setQueryData(['curso', curso.id], curso)
  cache.setQueryData(['legal', revision], { revision, publicadaEn: '2026-12-14T10:00:00-05:00', terminos: texto, privacidad: texto })
  const contenedor = document.createElement('div')
  contenedor.innerHTML = renderToStaticMarkup(<QueryClientProvider client={cache}>
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/terminos" element={<TextoLegalPagina tipo="terminos" />} />
        <Route path="/privacidad" element={<TextoLegalPagina tipo="privacidad" />} />
        <Route path="/cursos/:id" element={<DetalleCursoPagina />} />
        <Route path="/capacitaciones/:id" element={<PaginaPublicaCursoPagina />} />
        <Route path="/" element={<PiePagina />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>)
  cache.clear()
  return contenedor
}

it.each(['/', '/capacitaciones/42', '/cursos/42'])('ofrece un enlace por documento en %s', ruta => {
  const pagina = mostrar(ruta)
  for (const documento of ['terminos', 'privacidad']) {
    expect(pagina.querySelectorAll(`a[href="/${documento}"]`)).toHaveLength(1)
  }
})

it.each(['terminos', 'privacidad'])('mantiene la revisión al cambiar de texto desde %s', origen => {
  const pagina = mostrar(`/${origen}?revision=${revision}`)
  expect(pagina.querySelector('article')?.textContent).toContain('Versión histórica')
  for (const documento of ['terminos', 'privacidad']) {
    expect(pagina.querySelector(`main nav a[href="/${documento}?revision=${revision}"]`)).not.toBeNull()
    expect(pagina.querySelector(`footer a[href="/${documento}"]`)).not.toBeNull()
  }
})

it.each(['', 'vigente', '..', `${revision}&revision=${revision}`])('descarta una revisión inválida o ambigua (%s)', valor => {
  const pagina = mostrar(`/terminos?revision=${valor}`)
  expect(pagina.querySelector('article')).toBeNull()
  expect(pagina.querySelector('main [role="alert"]')?.textContent).toContain('La revisión del enlace no es válida')
})
