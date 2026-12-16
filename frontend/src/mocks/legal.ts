import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { usuarios } from './datos'
import type { EstadoLegal, PaqueteLegal } from '@/types/legal'

const API = import.meta.env.VITE_API_URL ?? '/api'
const revisionInicial = '57c54000-0000-4000-8000-000000000001'
const contenido = 'Texto sintético de demostración. No es un documento aprobado por el CPPP.'
const inicial: PaqueteLegal = { revision: revisionInicial, publicadaEn: '2026-12-14T10:00:00-05:00',
  terminos: { version: 'demo-1', titulo: 'Términos de demostración', contenido, huella: '' },
  privacidad: { version: 'demo-1', titulo: 'Datos personales: demostración', contenido, huella: '' } }
const versiones = new Map([[inicial.revision, inicial]])
let vigente = inicial
type Aceptacion = { revisionLegal: string; aceptadaEnLima: string }
const cuentasIniciales = usuarios.map(usuario => usuario.id)
const aceptaciones = new Map<string, Map<string, Aceptacion>>()
const claveEstado = 'gc.demo.legal'
const textoGuardado = z.object({ version: z.string(), titulo: z.string(), contenido: z.string().max(200_000), huella: z.string() })
const paqueteGuardado = z.object({ revision: z.uuidv4(), publicadaEn: z.string(), terminos: textoGuardado, privacidad: textoGuardado })
const estadoGuardado = z.object({ vigente: z.uuidv4(), versiones: z.array(paqueteGuardado),
  aceptaciones: z.array(z.tuple([z.string(), z.array(z.object({ revisionLegal: z.uuidv4(), aceptadaEnLima: z.string() }))])) })
function guardarDemo() {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(claveEstado, JSON.stringify({ vigente: vigente.revision, versiones: [...versiones.values()],
    aceptaciones: [...aceptaciones].map(([id, historial]) => [id, [...historial.values()]]) }))
}
function cargarDemo() {
  if (typeof localStorage === 'undefined') return false
  let valor: unknown
  try { valor = JSON.parse(localStorage.getItem(claveEstado) ?? 'null') } catch { return false }
  const validacion = estadoGuardado.safeParse(valor)
  if (!validacion.success) return false
  const datos = validacion.data
  const actual = datos.versiones.find(paquete => paquete.revision === datos.vigente)
  if (!actual) return false
  vigente = actual; versiones.clear(); aceptaciones.clear()
  for (const paquete of datos.versiones) versiones.set(paquete.revision, paquete)
  for (const [id, historial] of datos.aceptaciones) aceptaciones.set(id, new Map(historial.map(a => [a.revisionLegal, a])))
  return true
}

/** Fixture de demo con historial sintético; nunca se ejecuta contra cuentas de PostgreSQL. */
export function reiniciarLegalDemo() {
  vigente = inicial; versiones.clear(); versiones.set(inicial.revision, inicial); aceptaciones.clear()
  for (const id of cuentasIniciales) aceptaciones.set(id, new Map([[inicial.revision, { revisionLegal: inicial.revision, aceptadaEnLima: inicial.publicadaEn }]]))
  guardarDemo()
}
if (!cargarDemo()) reiniciarLegalDemo()

export function publicarLegalDemo(paquete: PaqueteLegal) {
  cargarDemo()
  if (versiones.has(paquete.revision)) throw new Error('Una versión demo publicada no se cambia ni reactiva.')
  vigente = structuredClone(paquete); versiones.set(vigente.revision, vigente)
  guardarDemo()
}
export function estadoLegalDemo(id: string, rol: string): EstadoLegal {
  cargarDemo()
  const aplica = ['AGREMIADO', 'INSTRUCTOR'].includes(rol)
  const historial = aceptaciones.get(id)
  const anterior = historial?.get(vigente.revision) ?? [...(historial?.values() ?? [])].at(-1)
  return { aplica, requiereAceptacion: aplica && anterior?.revisionLegal !== vigente.revision, disponible: true,
    revisionVigente: aplica ? vigente.revision : null, revisionAceptada: aplica ? anterior?.revisionLegal ?? null : null,
    aceptadaEnLima: aplica ? anterior?.aceptadaEnLima ?? null : null }
}
export function rechazoLegalDemo(usuario: { id: string; rol: string }) {
  return estadoLegalDemo(usuario.id, usuario.rol).requiereAceptacion
    ? HttpResponse.json({ code: 'CONSENTIMIENTO_PENDIENTE', message: 'Lee y acepta los textos vigentes para continuar.',
      details: { revisionVigente: vigente.revision } }, { status: 403 }) : null
}
export function revisionLegalDemo() { cargarDemo(); return vigente.revision }
export function registrarAceptacionDemo(id: string, revision: string) {
  cargarDemo()
  if (revision !== vigente.revision) return null
  const historial = aceptaciones.get(id) ?? new Map<string, Aceptacion>()
  const anterior = historial.get(revision)
  if (anterior) return anterior
  const ahora = new Date()
  const aceptacion = { revisionLegal: revision,
    aceptadaEnLima: new Date(ahora.getTime() - 5 * 3_600_000).toISOString().replace('Z', '-05:00') }
  historial.set(revision, aceptacion); aceptaciones.set(id, historial)
  guardarDemo()
  return aceptacion
}
const esquema = z.strictObject({ revisionLegal: z.uuidv4(), aceptaTerminos: z.literal(true), aceptaPrivacidad: z.literal(true) })
async function conHuellas(paquete: PaqueteLegal) {
  const copia = structuredClone(paquete)
  for (const texto of [copia.terminos, copia.privacidad]) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto.contenido))
    texto.huella = [...new Uint8Array(bytes)].map(valor => valor.toString(16).padStart(2, '0')).join('')
  }
  return copia
}
export const handlersLegales = [
  http.get(`${API}/legal/vigente`, async () => {
    cargarDemo()
    return HttpResponse.json(await conHuellas(vigente), { headers: { 'Cache-Control': 'no-store' } })
  }),
  http.get(`${API}/legal/versiones/:revision`, async ({ params }) => {
    cargarDemo()
    if (!z.uuidv4().safeParse(params.revision).success) return HttpResponse.json({ code: 'VALIDACION', message: 'Revisión inválida.' }, { status: 422 })
    const paquete = versiones.get(String(params.revision))
    return paquete ? HttpResponse.json(await conHuellas(paquete))
      : HttpResponse.json({ code: 'VERSION_LEGAL_NO_EXISTE', message: 'No encontramos esa versión.' }, { status: 404 })
  }),
  http.post(`${API}/auth/consentimientos`, async ({ request }) => {
    const usuario = usuarios.find(u => u.activo !== false && request.headers.get('Authorization') === `Bearer demo-${u.id}`)
    if (!usuario) return HttpResponse.json({ code: 'NO_AUTENTICADO', message: 'Inicia sesión.' }, { status: 401 })
    if (!['AGREMIADO', 'INSTRUCTOR'].includes(usuario.rol)) return HttpResponse.json({ code: 'SIN_PERMISO', message: 'No corresponde a esta cuenta.' }, { status: 403 })
    const entrada = esquema.safeParse(await request.json())
    if (!entrada.success) return HttpResponse.json({ code: 'VALIDACION', message: 'Acepta ambas decisiones y la revisión válida.' }, { status: 422 })
    const aceptacion = registrarAceptacionDemo(usuario.id, entrada.data.revisionLegal)
    return aceptacion ? HttpResponse.json(aceptacion, { headers: { 'Cache-Control': 'private, no-store' } })
      : HttpResponse.json({ code: 'VERSION_LEGAL_CAMBIO', message: 'Los textos cambiaron. Revisa la nueva versión.' }, { status: 409 })
  }),
]
