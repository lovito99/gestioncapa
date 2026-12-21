// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { api, ApiError } from '@/lib/api'
import { FormularioCrearCuenta } from '../RegistroPagina'

vi.mock('@/auth/useAuth', () => ({ useAuth: () => ({ usuario: null }) }))

const anterior = '57c54000-0000-4000-8000-000000000001'
const nueva = '57c54000-0000-4000-8000-000000000002'
const texto = { version: '1', titulo: 'Documento', contenido: 'Texto de prueba' }
const paquete = { revision: anterior, terminos: texto, privacidad: texto }

it.each(['clásico', 'Google'])('registro %s exige aceptar de nuevo tras un cambio sin perder el perfil', async modo => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const cache = new QueryClient()
  const contenedor = document.createElement('div')
  document.body.append(contenedor)
  const raiz = createRoot(contenedor)
  const leer = vi.spyOn(api, 'get').mockResolvedValueOnce({ data: paquete })
    .mockResolvedValue({ data: { ...paquete, revision: nueva, privacidad: { ...texto, version: '2' } } })
  const crear = vi.fn().mockRejectedValueOnce(new ApiError(409, { code: 'VERSION_LEGAL_CAMBIO', message: 'Cambió la versión.' }))
  const email = 'cuenta@prueba.local'
  const acceso = modo === 'Google' ? {} : { email, password: 'abcdefgh' }
  const campo = (nombre: string) => contenedor.querySelector<HTMLInputElement>(`input[name="${nombre}"]`)!
  const enviar = () => act(async () => { contenedor.querySelector('form')!.requestSubmit() })
  try {
    await act(async () => raiz.render(<QueryClientProvider client={cache}><MemoryRouter>
      <FormularioCrearCuenta curso={null} correoGoogle={modo === 'Google' ? email : undefined} crear={crear} />
    </MemoryRouter></QueryClientProvider>))
    await vi.waitFor(() => act(() => expect(campo('revisionLegal').value).toBe(anterior)))
    await act(async () => {
      for (const [nombre, valor] of Object.entries({ dni: '00005701', nombres: 'Ana', apellidos: 'Prueba', celular: '987654321', especialidad: 'Historia', ...acceso })) {
        const entrada = campo(nombre)
        // El setter nativo permite a React detectar la edición al recibir el evento.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(entrada, valor)
        entrada.dispatchEvent(new Event('input', { bubbles: true }))
      }
      const grado = contenedor.querySelector<HTMLSelectElement>('select[name="gradoAcademico"]')!
      grado.value = 'MAESTRIA'
      grado.dispatchEvent(new Event('change', { bubbles: true }))
      campo('aceptaTerminos').click()
    })
    await enviar()
    expect(crear).not.toHaveBeenCalled()
    expect(campo('aceptaPrivacidad').getAttribute('aria-invalid')).toBe('true')
    expect(contenedor.textContent).toContain('Debes aceptar el tratamiento de datos personales.')
    await act(async () => campo('aceptaPrivacidad').click())
    await enviar()
    expect(crear).toHaveBeenCalledWith(expect.objectContaining({ revisionLegal: anterior }))
    await vi.waitFor(() => act(() => expect(campo('revisionLegal').value).toBe(nueva)))
    expect(campo('aceptaTerminos').checked).toBe(false)
    expect(campo('aceptaPrivacidad').checked).toBe(false)
    expect(campo('nombres').value).toBe('Ana')
    await enviar()
    expect(crear).toHaveBeenCalledTimes(1)
    await act(async () => { campo('aceptaTerminos').click(); campo('aceptaPrivacidad').click() })
    await enviar()
    expect(crear).toHaveBeenLastCalledWith(expect.objectContaining({
      revisionLegal: nueva, aceptaTerminos: true, aceptaPrivacidad: true,
      gradoAcademico: 'MAESTRIA', especialidad: 'Historia', tieneTitulo: false,
    }))
  } finally {
    await act(() => raiz.unmount())
    contenedor.remove()
    cache.clear()
    leer.mockRestore()
    vi.unstubAllGlobals()
  }
})
