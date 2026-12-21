import { aIsoLima } from '@/lib/plazoPago'
import { ETIQUETA_ESTADO, ETIQUETA_MEDIO } from '@/servicios/asistenciaSesion'
import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import type {
  CambioAsistencia, DetalleAsistenciaCurso, EntradaHistorial, EstadoSesion, MedioRegistro, ModoRegistro, RegistroSesion, SesionReporte,
} from '@/servicios/asistenciaSesion'
import { certificadoDe } from './certificados'
import { dniPorUsuario, metodoEnPuerta } from './asistenciaPuerta'
import { API, fallo, nombreDe, sesionDe } from './comun'
import { cursosSimulados, estadoInscripcionDemo, fechasInscripcionDemo, inscripcionesCursosDemo, presenteEnSesionDemo, sesionesDeCurso } from './cursos'
import { asistencias, clases, inscripciones, participantes } from './datos'
import { pdfTextoDemo } from './pdfTexto'

const HORAS_CORRECCION = 48
/** Solo en la demo: deja corregir la clase de ejemplo aunque su fecha ya haya pasado. */
export const ventanaAbiertaDemo = new Set(['c-1'])

type Sesion = { modo: ModoRegistro; registros: Map<string, RegistroSesion>; historial: Map<string, EntradaHistorial[]> }
const sesiones = new Map<string, Sesion>()
const sustentos = new Map<string, NonNullable<CambioAsistencia['sustento']>>()
/** Tope de «Justificaciones que no cuentan» por curso */
export const topesJustificacion = new Map<string, number>()

const nombreParticipante = (id: string) => participantes.find(p => p.id === id)?.nombre ?? nombreDe(id)

function registroInicial(claseId: string, id: string): RegistroSesion {
  const hora = asistencias[claseId]?.[id]
  const virtual = clases.find(c => c.id === claseId)?.modalidad === 'VIRTUAL'
  return {
    participante: { id, nombre: nombreParticipante(id) },
    estado: hora ? 'PRESENTE' : 'AUSENTE',
    corregida: false, registrado: false, tieneEvidencia: Boolean(hora), sinEvidencia: false,
    medio: hora ? (virtual ? 'SALA_VIRTUAL' : 'QR') : null,
    conexion: hora && virtual ? { entrada: hora, salida: null } : null,
  }
}

/** Estado de la sesión; incorpora a quien se inscribió o marcó después de crearlo. */
function sesionDeClase(claseId: string): Sesion {
  let sesion = sesiones.get(claseId)
  if (!sesion) sesiones.set(claseId, sesion = { modo: 'AUTOMATICA', registros: new Map(), historial: new Map() })
  for (const id of inscripciones[claseId] ?? []) {
    const actual = sesion.registros.get(id)
    if (actual?.registrado) continue
    const inicial = registroInicial(claseId, id)
    if (sesion.modo === 'MANUAL') {
      inicial.estado = 'AUSENTE'
      inicial.medio = null
    }
    sesion.registros.set(id, inicial)
  }
  return sesion
}

function vencida(claseId: string) {
  const clase = clases.find(c => c.id === claseId)!
  return !ventanaAbiertaDemo.has(claseId) && Date.now() >= Date.parse(aIsoLima(clase.fecha, clase.horaFin)) + HORAS_CORRECCION * 3600000
}

function motivoBloqueo(claseId: string, rol: string) {
  const clase = clases.find(c => c.id === claseId)!
  const cursoId = clase.curso?.id ?? clase.cursoId
  if (cursoId && (inscripciones[claseId] ?? []).some(id => certificadoDe(cursoId, id)))
    return 'El curso ya tiene constancias emitidas: la asistencia no se cambia.'
  return rol !== 'ADMIN' && vencida(claseId)
    ? 'Pasaron las 48 horas para corregir. Solo el administrador puede cambiar la asistencia.' : null
}

/** Sesión propia del instructor o cualquiera para el administrador. */
function acceso(request: Request, claseId: string) {
  const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR'])
  if (auth.error) return auth
  const clase = clases.find(c => c.id === claseId)
  if (!clase) return { error: fallo(404, 'CLASE_NO_EXISTE', 'La clase no existe.') }
  if (auth.usuario.rol === 'INSTRUCTOR' && clase.instructor.id !== auth.usuario.id)
    return { error: fallo(403, 'SIN_PERMISO', 'No tienes permiso para realizar esta acción.') }
  return { ...auth, clase }
}

function respuesta(claseId: string, rol: string) {
  const sesion = sesionDeClase(claseId), bloqueo = motivoBloqueo(claseId, rol)
  return HttpResponse.json({
    modo: sesion.modo, requiereMotivo: rol === 'ADMIN' && vencida(claseId), puedeEditar: !bloqueo, motivoBloqueo: bloqueo,
    registros: (inscripciones[claseId] ?? []).map(id => sesion.registros.get(id)!),
  })
}

/** Mantiene de acuerdo la asistencia que leen las demás pantallas de la demo. */
function sincronizar(claseId: string, id: string, estado: EstadoSesion) {
  const marcas = (asistencias[claseId] ??= {})
  if (estado === 'PRESENTE') marcas[id] ??= new Date().toISOString()
  else delete marcas[id]
}

function anotar(sesion: Sesion, id: string, entrada: Omit<EntradaHistorial, 'fecha' | 'ip'>) {
  const previas = sesion.historial.get(id) ?? []
  sesion.historial.set(id, [...previas, { ...entrada, fecha: new Date().toISOString(), ip: '127.0.0.1' }])
}

function aplicar(claseId: string, id: string, estado: EstadoSesion, autor: string, motivo: string | null, medio: MedioRegistro | null, sustento?: CambioAsistencia['sustento']) {
  const sesion = sesionDeClase(claseId), registro = sesion.registros.get(id)!
  if (!sesion.historial.has(id))
    sesion.historial.set(id, [{ fecha: asistencias[claseId]?.[id] ?? new Date().toISOString(), autor: 'Sistema', anterior: null, nuevo: registro.estado, motivo: null, ip: null }])
  const sustentoId = sustento ? String(sustentos.size + 1) : null
  if (sustentoId && sustento) sustentos.set(sustentoId, sustento)
  anotar(sesion, id, { autor, anterior: registro.estado, nuevo: estado, motivo, sustentoId })
  sesion.registros.set(id, { ...registro, estado, medio, corregida: registro.registrado || sesion.modo === 'AUTOMATICA',
    registrado: true, sinEvidencia: estado === 'PRESENTE' && !registro.tieneEvidencia })
  sincronizar(claseId, id, estado)
}

const estados = z.enum(['PRESENTE', 'AUSENTE', 'JUSTIFICADA'])
const motivoValido = z.string().trim().min(1).max(500)
const cambio = z.object({
  estado: estados,
  motivo: motivoValido,
  confirmarSinEvidencia: z.boolean().optional(),
  tipoJustificacion: z.enum(['PERMISO_PREVIO', 'JUSTIFICACION_POSTERIOR']).optional(),
  sustento: z.object({ archivo: z.string().min(1).max(255), contenidoBase64: z.base64().min(4).max(6_990_508) }).strict().optional(),
}).strict()
function justificacionValida(c: Pick<CambioAsistencia, 'estado' | 'tipoJustificacion' | 'sustento'>) {
  return c.estado === 'JUSTIFICADA' ? Boolean(c.tipoJustificacion) : !c.tipoJustificacion && !c.sustento
}
const esquemaCambio = cambio.refine(justificacionValida)
const marca = cambio.extend({ participanteId: z.string(), motivo: motivoValido.optional() }).refine(justificacionValida)
const esquemaManual = z.object({
  registros: z.array(marca).min(1).refine(filas => new Set(filas.map(f => f.participanteId)).size === filas.length),
}).strict()

function sinConfirmar(registro: RegistroSesion, entrada: Pick<CambioAsistencia, 'estado' | 'confirmarSinEvidencia'>) {
  return entrada.estado === 'PRESENTE' && !registro.tieneEvidencia && !entrada.confirmarSinEvidencia
}
const faltaConfirmacion = () => fallo(409, 'CONFIRMACION_REQUERIDA', 'Confirma la presencia sin QR ni conexión.')

const dni = (id: string) => /^\d{8}$/.test(dniPorUsuario[id] ?? '') ? `****${dniPorUsuario[id]!.slice(-4)}` : 'Sin DNI'
const marcaCambio = (r: Pick<RegistroSesion, 'estado' | 'corregida'>) => r.corregida || r.estado === 'JUSTIFICADA' ? '*' : ''
const sinRegistros = () => fallo(409, 'SIN_REGISTROS', 'No hay datos de asistencia para descargar.')

function evidenciaDescarga(claseId: string, sesion: Sesion, registro: RegistroSesion) {
  const persona = registro.participante.id
  const cambios = sesion.historial.get(persona)
  if (sesion.modo === 'AUTOMATICA' && registro.tieneEvidencia) {
    const fecha = cambios?.[0]?.fecha ?? asistencias[claseId]?.[persona]
    if (fecha) {
      const puerta = metodoEnPuerta(claseId, persona, fecha)
      const medio = puerta ? `${puerta} en la puerta` : registro.conexion ? ETIQUETA_MEDIO.SALA_VIRTUAL : ETIQUETA_MEDIO.QR
      return { fecha, medio }
    }
  }
  return { fecha: cambios?.at(-1)?.fecha, medio: registro.registrado ? ETIQUETA_MEDIO.MANUAL : '-' }
}

function archivo(formato: string, titulo: string, encabezado: string[], lineas: string[]) {
  if (!lineas.length) return sinRegistros()
  if (formato !== 'pdf') return fallo(503, 'NO_DISPONIBLE_EN_DEMO', 'La descarga en Excel está disponible al usar el servidor real.')
  const fecha = new Date().toLocaleDateString('es-PE', { timeZone: 'America/Lima' })
  const pdf = pdfTextoDemo(titulo, [`Descarga: ${fecha}`, ...encabezado, ...lineas, '', '* Corregida o justificada'])
  return new HttpResponse(pdf, { headers: { 'Content-Type': 'application/pdf' } })
}

/** Porcentaje del curso sin contar las justificaciones que entran en el tope. */
export function porcentajeConJustificaciones(lista: EstadoSesion[], tope: number) {
  const exentas = Math.min(tope, lista.filter(e => e === 'JUSTIFICADA').length)
  const cuentan = lista.length - exentas
  return cuentan ? Math.round(lista.filter(e => e === 'PRESENTE').length / cuentan * 100) : 0
}

export function decisionHistorialDemo(claseId: string, usuarioId: string) {
  const sesion = sesiones.get(claseId)
  const registro = sesion?.registros.get(usuarioId)
  if (!registro?.registrado) return
  return { estado: registro.estado, corregida: registro.corregida, motivo: sesion?.historial.get(usuarioId)?.at(-1)?.motivo }
}

function detalleCurso(cursoId: string, usuarioId: string, destino: 'historial' | 'planilla' = 'historial'): DetalleAsistenciaCurso | null {
  const curso = cursosSimulados.find(c => c.id === cursoId)
  if (!curso || !inscripcionesCursosDemo.get(cursoId)?.has(usuarioId)) return null
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
  const programadas = sesionesDeCurso(cursoId).filter(s => s.estado === 'PROGRAMADA' && (destino === 'planilla' || s.fecha <= hoy))
  const tope = topesJustificacion.get(cursoId) ?? 1
  const filas = programadas.map(s => {
    const registro = sesiones.get(s.id)?.registros.get(usuarioId)
    const marcado = Boolean(asistencias[s.id]?.[usuarioId]) || presenteEnSesionDemo(cursoId, s.id, usuarioId)
    const estado = registro?.estado ?? (marcado ? 'PRESENTE' : 'AUSENTE')
    return {
      id: s.id, nombre: s.nombre, fecha: s.fecha, estado, corregida: registro?.corregida ?? false,
      motivo: sesiones.get(s.id)?.historial.get(usuarioId)?.at(-1)?.motivo ?? null,
      justificacion: estado !== 'JUSTIFICADA' ? null
        : registro?.medio === 'PERMISO_PREVIO' ? 'PERMISO_PREVIO' as const : 'JUSTIFICACION_POSTERIOR' as const,
    }
  })
  return { curso: curso.titulo, topeJustificaciones: tope, porcentaje: porcentajeConJustificaciones(filas.map(f => f.estado), tope), sesiones: filas }
}

export function faltasAnterioresDemo(cursoId: string, persona: string) {
  const alta = fechasInscripcionDemo.get(cursoId)?.get(persona)
  const curso = cursosSimulados.find(c => c.id === cursoId)
  if (!alta || !curso || estadoInscripcionDemo(curso, persona) !== 'EN_CURSO') return []
  const faltas = detalleCurso(cursoId, persona)?.sesiones.filter(s => s.estado === 'AUSENTE') ?? []
  return sesionesDeCurso(cursoId).filter(s => faltas.some(f => f.id === s.id)
    && Date.parse(aIsoLima(s.fecha, s.horaInicio)) < alta.getTime())
}

export function justificarAnteriorDemo(cursoId: string, persona: string, claseId: string,
  autor: { rol: string; nombre: string }, motivo: string) {
  const clase = faltasAnterioresDemo(cursoId, persona).find(s => s.id === claseId)
  if (!clase) return fallo(409, 'SIN_FALTA', 'No hay una falta anterior pendiente de justificar.')
  const fin = Date.parse(aIsoLima(clase.fecha, clase.horaFin))
  if (autor.rol !== 'ADMIN' && Date.now() > fin + HORAS_CORRECCION * 3600000)
    return fallo(409, 'ASISTENCIA_BLOQUEADA', 'Pasaron 48 horas. Solo el administrador puede justificar esta falta.')
  const registros = sesionDeClase(claseId).registros
  if (!registros.has(persona)) registros.set(persona, registroInicial(claseId, persona))
  aplicar(claseId, persona, 'JUSTIFICADA', autor.nombre, motivo, 'JUSTIFICACION_POSTERIOR')
  return HttpResponse.json({ estado: 'JUSTIFICADA' }, { status: 201 })
}

export const handlersAsistenciaSesion = [
  http.get(`${API}/clases/:id/asistencia/sesion`, ({ request, params }) => {
    const id = String(params.id), auth = acceso(request, id)
    return auth.error ?? respuesta(id, auth.usuario.rol)
  }),
  http.put(`${API}/clases/:id/asistencia/modo`, async ({ request, params }) => {
    const id = String(params.id), auth = acceso(request, id)
    if (auth.error) return auth.error
    const entrada = z.object({ modo: z.enum(['AUTOMATICA', 'MANUAL']), motivo: motivoValido.optional() }).strict().safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Elige el tipo de registro.')
    const bloqueo = motivoBloqueo(id, auth.usuario.rol)
    if (bloqueo) return fallo(409, 'ASISTENCIA_BLOQUEADA', bloqueo)
    if (vencida(id) && !entrada.data.motivo) return fallo(422, 'VALIDACION', 'Indica el motivo.')
    sesionDeClase(id).modo = entrada.data.modo
    return respuesta(id, auth.usuario.rol)
  }),
  http.patch(`${API}/clases/:id/asistencia/registros/:participanteId`, async ({ request, params }) => {
    const id = String(params.id), participanteId = String(params.participanteId), auth = acceso(request, id)
    if (auth.error) return auth.error
    const entrada = esquemaCambio.safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Indica el nuevo estado y el motivo.')
    const bloqueo = motivoBloqueo(id, auth.usuario.rol)
    if (bloqueo) return fallo(409, 'ASISTENCIA_BLOQUEADA', bloqueo)
    if (!sesionDeClase(id).registros.has(participanteId)) return fallo(404, 'NO_INSCRITO', 'El colegiado no está inscrito en esta sesión.')
    const { estado, motivo, tipoJustificacion, sustento } = entrada.data
    if (sinConfirmar(sesionDeClase(id).registros.get(participanteId)!, entrada.data)) return faltaConfirmacion()
    aplicar(id, participanteId, estado, auth.usuario.nombre, motivo,
      estado === 'JUSTIFICADA' ? tipoJustificacion! : estado === 'PRESENTE' ? 'MANUAL' : null, sustento)
    return respuesta(id, auth.usuario.rol)
  }),
  http.put(`${API}/clases/:id/asistencia/manual`, async ({ request, params }) => {
    const id = String(params.id), auth = acceso(request, id)
    if (auth.error) return auth.error
    const entrada = esquemaManual.safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'No hay asistencia para guardar.')
    const bloqueo = motivoBloqueo(id, auth.usuario.rol)
    if (bloqueo) return fallo(409, 'ASISTENCIA_BLOQUEADA', bloqueo)
    const sesion = sesionDeClase(id)
    if (sesion.modo !== 'MANUAL') return fallo(409, 'REGISTRO_AUTOMATICO', 'Cambia la sesión a registro manual.')
    if (entrada.data.registros.some(r => !sesion.registros.has(r.participanteId)))
      return fallo(404, 'NO_INSCRITO', 'El colegiado no está inscrito en esta sesión.')
    if (vencida(id) && entrada.data.registros.some(r => !r.motivo)) return fallo(422, 'VALIDACION', 'Indica el motivo.')
    if (entrada.data.registros.some(r => sinConfirmar(sesion.registros.get(r.participanteId)!, r))) return faltaConfirmacion()
    for (const r of entrada.data.registros) {
      const previo = sesion.registros.get(r.participanteId)!
      if (previo.registrado && previo.estado === r.estado) {
        if (r.estado !== 'JUSTIFICADA') continue
        const ultima = sesion.historial.get(r.participanteId)?.at(-1)
        const archivo = ultima?.sustentoId ? sustentos.get(ultima.sustentoId) : null
        if (r.tipoJustificacion === previo.medio && (!r.motivo || r.motivo === ultima?.motivo)
          && (!r.sustento || r.sustento.contenidoBase64 === archivo?.contenidoBase64)) continue
      }
      const motivo = r.motivo ?? (previo.registrado ? 'Corrección de lista manual' : 'Registro manual')
      aplicar(id, r.participanteId, r.estado, auth.usuario.nombre, motivo, r.tipoJustificacion ?? 'MANUAL', r.sustento)
    }
    return respuesta(id, auth.usuario.rol)
  }),
  http.get(`${API}/clases/:id/asistencia/registros/:participanteId/historial`, ({ request, params }) => {
    const id = String(params.id), auth = acceso(request, id)
    if (auth.error) return auth.error
    return HttpResponse.json(sesionDeClase(id).historial.get(String(params.participanteId)) ?? [])
  }),
  http.get(`${API}/clases/:id/asistencia/registros/:participanteId/sustentos/:cambioId`, ({ request, params }) => {
    const id = String(params.id), auth = acceso(request, id)
    if (auth.error) return auth.error
    const entrada = sesionDeClase(id).historial.get(String(params.participanteId))?.find(e => e.sustentoId === params.cambioId)
    const sustento = entrada?.sustentoId && sustentos.get(entrada.sustentoId)
    if (!sustento) return fallo(404, 'NO_DISPONIBLE', 'Sustento no disponible.')
    const tipo = /\.pdf$/i.test(sustento.archivo) ? 'application/pdf' : /\.png$/i.test(sustento.archivo) ? 'image/png' : 'image/jpeg'
    return new HttpResponse(Uint8Array.from(atob(sustento.contenidoBase64), letra => letra.charCodeAt(0)), { headers: { 'Content-Type': tipo, 'Cache-Control': 'no-store' } })
  }),
  http.get(`${API}/clases/:id/asistencia/exportar/:formato`, ({ request, params }) => {
    const id = String(params.id), auth = acceso(request, id)
    if (auth.error) return auth.error
    const sesion = sesionDeClase(id)
    const filas = (inscripciones[id] ?? []).map(persona => {
      const r = sesion.registros.get(persona)!
      const { fecha, medio } = evidenciaDescarga(id, sesion, r)
      const hora = fecha ? new Date(fecha).toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour12: false }) : '-'
      return [r.participante.nombre, dni(persona), ETIQUETA_ESTADO[r.estado] + marcaCambio(r), hora, medio].join(' | ')
    })
    return archivo(String(params.formato), 'Asistencia de la sesión', [
      auth.clase.curso?.titulo ?? 'Sesión independiente', `${auth.clase.nombre} - ${auth.clase.fecha}`,
      'Inscrito | DNI | Estado | Hora | Medio',
    ], filas)
  }),
  http.get(`${API}/cursos/:id/asistencia/planilla/:formato`, ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR']); if (auth.error) return auth.error
    const curso = cursosSimulados.find(c => c.id === params.id)
    if (!curso) return fallo(404, 'CURSO_NO_EXISTE', 'El curso no existe.')
    if (auth.usuario.rol === 'INSTRUCTOR' && curso.instructorId !== auth.usuario.id)
      return fallo(403, 'SIN_PERMISO', 'No tienes permiso para realizar esta acción.')
    const filas = [...(inscripcionesCursosDemo.get(curso.id) ?? [])].map(id => ({ id, detalle: detalleCurso(curso.id, id, 'planilla')! }))
    const sesiones = filas[0]?.detalle.sesiones
    if (!sesiones?.length) return sinRegistros()
    return archivo(String(params.formato), 'Planilla de asistencia', [
      curso.titulo, `Periodo: ${sesiones[0]!.fecha} al ${sesiones.at(-1)!.fecha}`,
      ...sesiones.map((s, i) => `S${i + 1}: ${s.nombre} - ${s.fecha}`),
      ['Inscrito', 'DNI', ...Array.from(sesiones.keys(), i => `S${i + 1}`), '%'].join(' | '),
    ], filas.map(({ id, detalle }) => {
      const marcas = detalle.sesiones.map(s => s.estado.charAt(0) + marcaCambio(s))
      return [nombreParticipante(id), dni(id), ...marcas, `${detalle.porcentaje}%`].join(' | ')
    }))
  }),
  http.get(`${API}/admin/reportes/asistencia-sesiones`, ({ request }) => {
    const auth = sesionDe(request, ['ADMIN']); if (auth.error) return auth.error
    const filtro = new URL(request.url).searchParams.get('filtro')
    const filas: SesionReporte[] = clases.filter(c => c.estado === 'PROGRAMADA' && inscripciones[c.id]?.length).map(c => {
      const sesion = sesionDeClase(c.id)
      return {
        claseId: c.id, curso: c.curso?.titulo ?? c.nombre, sesion: c.nombre, modo: sesion.modo,
        presentesSinEvidencia: [...sesion.registros.values()].filter(r => r.sinEvidencia).length,
        corregidos: [...sesion.registros.values()].filter(r => r.corregida).length, inscritos: inscripciones[c.id]!.length,
      }
    })
    return HttpResponse.json(filas.filter(f => filtro === 'MANUAL' ? f.modo === 'MANUAL' : filtro === 'CORREGIDAS' ? f.corregidos > 0 : true))
  }),
  http.get(`${API}/cursos/:id/mi-asistencia/detalle`, ({ request, params }) => {
    const auth = sesionDe(request, ['AGREMIADO']); if (auth.error) return auth.error
    const detalle = detalleCurso(String(params.id), auth.usuario.id)
    return detalle ? HttpResponse.json(detalle) : fallo(404, 'NO_INSCRITO', 'No estás inscrito en este curso.')
  }),
  http.get(`${API}/cursos/:id/requisitos/configuracion`, ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR']); if (auth.error) return auth.error
    const curso = cursosSimulados.find(c => c.id === params.id)
    if (!curso) return fallo(404, 'CURSO_NO_EXISTE', 'El curso no existe.')
    return HttpResponse.json({
      requisitos: { porcentaje: curso.requisitoAsistencia, notaMinima: null, documentos: false, previoId: null,
        justificacionesMaximas: topesJustificacion.get(curso.id) ?? 1 },
      modalidad: curso.modalidad, documentos: [], examen: null, fija: curso.estado === 'CERRADO',
      disponibles: cursosSimulados.filter(c => c.id !== curso.id).map(c => ({ id: c.id, titulo: c.titulo })),
    })
  }),
  http.put(`${API}/cursos/:id/requisitos/configuracion`, async ({ request, params }) => {
    const auth = sesionDe(request, ['ADMIN', 'INSTRUCTOR']); if (auth.error) return auth.error
    const curso = cursosSimulados.find(c => c.id === params.id)
    if (!curso) return fallo(404, 'CURSO_NO_EXISTE', 'El curso no existe.')
    const entrada = z.object({
      porcentaje: z.number().int().min(1).max(90), notaMinima: z.number().min(0).max(20).nullable(), documentos: z.boolean(),
      previoId: z.string().nullable(), justificacionesMaximas: z.number().int().min(0).max(20).optional(),
    }).strict().safeParse(await request.json())
    if (!entrada.success) return fallo(422, 'VALIDACION', 'Revisa los requisitos.')
    curso.requisitoAsistencia = entrada.data.porcentaje
    topesJustificacion.set(curso.id, entrada.data.justificacionesMaximas ?? 1)
    return HttpResponse.json(entrada.data)
  }),
]

/** Deja la demo como al inicio (pruebas). */
export function reiniciarAsistenciaSesion() {
  sesiones.clear()
  sustentos.clear()
  topesJustificacion.clear()
}
