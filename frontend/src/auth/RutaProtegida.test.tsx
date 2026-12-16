// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { sesion } from '@/lib/sesion'
import { contextoAuth, type ValorAuth } from './contexto'
import { RutaProtegida } from './RutaProtegida'

function Renovacion() {
  const { state, search } = useLocation()
  return <p data-destino={state.desde}>Renovar{search}</p>
}

it.each(['nueva revisión', 'error de sesión'])('HU-57: conserva el formulario al revalidar y lo bloquea ante %s', async causa => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const vigencia = vi.spyOn(sesion, 'expirada').mockReturnValue(false)
  const contenedor = document.createElement('div')
  const raiz = createRoot(contenedor)
  const destino = '/perfil?editar=nombre#datos'
  const auth: ValorAuth = {
    usuario: { id: '12', rol: 'AGREMIADO', nombre: 'Prueba', email: 'cuenta@prueba.local', cargo: 'Agremiado' },
    iniciar: vi.fn(), cerrar: vi.fn(), expirar: vi.fn(), actualizarSesion: vi.fn(),
    verificandoSesion: false, errorSesion: false,
    consentimiento: { aplica: true, disponible: true, requiereAceptacion: false,
      revisionAceptada: 'A', revisionVigente: 'A', aceptadaEnLima: '2026-12-14T10:00:00-05:00' },
  }
  const mostrar = (cambios: Partial<ValorAuth>) => act(() => raiz.render(
    <contextoAuth.Provider value={{ ...auth, ...cambios }}>
      <MemoryRouter initialEntries={[destino]}>
        <Routes>
          <Route element={<RutaProtegida />}>
            <Route path="/perfil" element={<input name="nombre" />} />
          </Route>
          <Route path="/aceptar-condiciones" element={<Renovacion />} />
        </Routes>
      </MemoryRouter>
    </contextoAuth.Provider>
  ))
  try {
    await mostrar({ verificandoSesion: true, consentimiento: null })
    expect(contenedor.querySelector('input')).toBeNull()
    await mostrar({})
    contenedor.querySelector('input')!.value = 'Sin guardar'
    await mostrar({ verificandoSesion: true })
    await mostrar({})
    expect(contenedor.querySelector('input')?.value).toBe('Sin guardar')
    await mostrar(causa === 'error de sesión'
      ? { errorSesion: true }
      : { consentimiento: { ...auth.consentimiento!, revisionVigente: 'B', requiereAceptacion: true } })
    expect(contenedor.querySelector('input')).toBeNull()
    expect(contenedor.textContent).toBe('Renovar')
    expect(contenedor.querySelector('p')?.dataset.destino).toBe(destino)
  } finally {
    await act(() => raiz.unmount())
    vigencia.mockRestore()
    vi.unstubAllGlobals()
  }
})
