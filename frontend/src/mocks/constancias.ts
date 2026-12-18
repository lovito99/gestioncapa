import { delay, http, HttpResponse } from 'msw'
import { z } from 'zod'
import type { ResultadoConstancias } from '@/servicios/constancias'
import { dniPorUsuario } from './asistenciaPuerta'
import { certificados } from './certificados'

/** HU-61 · Contrato simulado de `POST /publico/constancias/consulta`. */
const API = import.meta.env.VITE_API_URL ?? '/api'

const esquema = z.strictObject({ dni: z.string().regex(/^\d{8}$/), primerApellido: z.string().trim().min(1).max(60) })
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase()

/** Constancias de una persona: la del Figma (DNI 45871234, Ccahuana) o las de un usuario de la demo. */
function buscar(dni: string) {
  if (dni === '45871234') return { apellido: 'Ccahuana', lista: certificados.filter((c) => c.nombre.startsWith('Rosa Elena Ccahuana')) }
  const usuarioId = Object.entries(dniPorUsuario).find(([, valor]) => valor === dni)?.[0]
  const lista = certificados.filter((c) => usuarioId && c.agremiadoId === usuarioId)
  // En los nombres de la demo el primer apellido es la penúltima palabra
  return { apellido: lista[0]?.nombre.split(' ').at(-2) ?? '', lista }
}

export function crearConsultaConstancias() {
  let finVentana = 0
  let consultas = 0
  return http.post(`${API}/publico/constancias/consulta`, async ({ request }) => {
    await delay(250)
    const ahora = Date.now()
    if (ahora >= finVentana) {
      finVentana = ahora + 60000
      consultas = 0
    }
    if (++consultas > 5) {
      return HttpResponse.json({ code: 'DEMASIADAS_CONSULTAS', message: 'Espera un momento e inténtalo de nuevo.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((finVentana - ahora) / 1000)) } })
    }
    const datos = esquema.safeParse(await request.json())
    if (!datos.success) {
      return HttpResponse.json({ code: 'VALIDACION', message: 'Revisa los datos.',
        fields: Object.fromEntries(datos.error.issues.map((i) => [String(i.path[0] ?? 'dni'), 'Revisa este dato.'])) }, { status: 422 })
    }
    const { apellido, lista } = buscar(datos.data.dni)
    // La misma respuesta si el DNI no existe o el apellido no coincide: no revela quién está registrado
    if (!lista.length || normalizar(apellido) !== normalizar(datos.data.primerApellido)) {
      return HttpResponse.json({ code: 'CONSTANCIAS_NO_ENCONTRADAS', message: 'No encontramos constancias con esos datos.' }, { status: 404 })
    }
    return HttpResponse.json<ResultadoConstancias>({
      nombre: lista[0]!.nombre,
      dniEnmascarado: `****${datos.data.dni.slice(-4)}`,
      constancias: lista.map(({ codigo, curso, horasLectivas, emitidoEn, estado }) => ({ codigo, curso, horasLectivas, emitidoEn, estado })),
    })
  })
}

export const handlersConstancias = [crearConsultaConstancias()]
