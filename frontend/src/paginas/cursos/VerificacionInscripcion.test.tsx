import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { DetalleCursoPagina } from './DetalleCursoPagina'

const usuario = { id: '7', rol: 'AGREMIADO', nombre: 'Titular' }
vi.mock('@/auth/useAuth', () => ({ useAuth: () => ({ usuario }) }))

function detalle(datos: object, rol = 'AGREMIADO', previo: object | null = null) {
  usuario.rol = rol
  const cache = new QueryClient()
  cache.setQueryData(['curso', '4'], {
    id: '4', titulo: 'Curso', estado: 'PUBLICADO', modalidad: 'PRESENCIAL', modalidadCobro: 'PREVIO',
    costo: 40, cuposDisponibles: 1, sesiones: [], modulos: [], inscrito: false, ...datos,
  })
  cache.setQueryData(['requisitosCurso', '4', usuario.id], { previo, avance: null, siguientes: [] })
  cache.setQueryData(['verificaciones', '4'], {
    pages: [{ items: [{ nombre: 'Titular pendiente', id: '8', fecha: '2026-12-14T18:00:00Z' }], siguiente: null }],
    pageParams: [null],
  })
  return renderToStaticMarkup(<QueryClientProvider client={cache}>
    <MemoryRouter initialEntries={['/cursos/4']}><Routes>
      <Route path="/cursos/:id" element={<DetalleCursoPagina />} />
    </Routes></MemoryRouter>
  </QueryClientProvider>)
}

it('HU-33: la solicitud pendiente se distingue del pago y no ofrece acceso', () => {
  const html = detalle({ estadoRevision: 'PENDIENTE' })
  expect(html).toContain('Inscripción pendiente de verificación')
  expect(html).not.toMatch(/Inscribirme|Ir a pagar|Ya estás inscrito|Titular pendiente/)
})

it('HU-33: informa el rechazo de la revisión y permite solicitar verificación si falta la cotización', () => {
  expect(detalle({ estadoRevision: 'RECHAZADA' })).toContain('Acude al CPPP')
  const html = detalle({ impedimentoInscripcion: { codigo: 'PADRON_NO_DISPONIBLE', mensaje: 'Sin conexión' } })
  expect(html).toContain('Solicitar verificación')
  expect(html).not.toContain('Tu precio')
})

it('HU-33: solo el administrador ve la cola del curso', () => {
  expect(detalle({}, 'INSTRUCTOR')).not.toContain('Titular pendiente')
  expect(detalle({}, 'ADMIN')).toContain('Titular pendiente')
})

it('HU-38: identifica el previo pendiente y permite inscribirse al completarlo', () => {
  const previo = { id: '3', titulo: 'Fundamentos', completado: false }
  const pendiente = detalle({}, 'AGREMIADO', previo)
  expect(pendiente).toContain('Fundamentos')
  expect(pendiente).toContain('href="/cursos/3"')
  expect(pendiente).not.toContain('Inscribirme')
  expect(detalle({}, 'AGREMIADO', { ...previo, completado: true })).toContain('Inscribirme')
  const vigente = detalle({ inscrito: true, estadoInscripcion: 'EN_CURSO' }, 'AGREMIADO', previo)
  expect(vigente).toContain('Ya estás inscrito')
  expect(vigente).not.toContain('Curso previo pendiente')
})
