import { horaCorta } from '@/lib/formato'
import type { Usuario } from '@/types/api'
import type { BloqueInicio, PanelInicio, SesionInicio } from '@/types/inicio'
import { academicoPorUsuario } from './academico'
import { actividadesAulaDemo, avanceAulaDemo } from './aulaGrabada'
import { certificados } from './certificados'
import { cursosSimulados, estadoInscripcionDemo, fechasInscripcionDemo, inscripcionesCursosDemo } from './cursos'
import { asistencias, clases, inscripciones, participantes, usuarios } from './datos'
import { pagosPendientesDemo } from './pagos'
import { idCursoAulaDemo } from '@/lib/aulaGrabadaDemo'

const fechaLima = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' })
const bloque = <Item>(items: Item[], total = items.length): BloqueInicio<Item> => ({ total, items: items.slice(0, 8) })
const tituloOrdenado = (primero: { titulo: string }, segundo: { titulo: string }) => primero.titulo.localeCompare(segundo.titulo)
const cursoResumido = ({ id, titulo, modalidad }: typeof cursosSimulados[number]) => ({ id, titulo, modalidad })
const nombreDe = (id: string) => usuarios.find(persona => persona.id === id)?.nombre ?? participantes.find(persona => persona.id === id)?.nombre

function avanceDe(cursoId: string, usuarioId: string) {
  if (cursoId === idCursoAulaDemo) return { tipo: 'ACTIVIDADES' as const, completadas: avanceAulaDemo(usuarioId) ?? 0, total: actividadesAulaDemo.length }
  const propias = clases.filter(clase => (clase.curso?.id ?? clase.cursoId) === cursoId && clase.estado === 'PROGRAMADA' && inscripciones[clase.id]?.includes(usuarioId))
  return propias.length ? { tipo: 'SESIONES' as const, completadas: propias.filter(clase => asistencias[clase.id]?.[usuarioId]).length, total: propias.length } : undefined
}

export function panelInicioDemo(usuario: Usuario): PanelInicio {
  const ahora = new Date()
  const hoy = fechaLima.format(ahora)
  const momento = hoy + horaCorta(ahora.toISOString())
  const publicados = cursosSimulados.filter(curso => curso.estado === 'PUBLICADO')
  const porId = new Map(publicados.map(curso => [curso.id, curso]))
  const programadas = clases.filter(clase => {
    const cursoId = clase.curso?.id ?? clase.cursoId
    return clase.estado === 'PROGRAMADA' && (!cursoId || porId.has(cursoId))
  }).sort((primera, segunda) => (primera.fecha + primera.horaInicio).localeCompare(segunda.fecha + segunda.horaInicio))
  const resumirSesion = ({ id, nombre, curso, cursoId, fecha, horaInicio, horaFin, lugar, modalidad }: typeof clases[number]): SesionInicio => {
    const delCurso = porId.get(curso?.id ?? cursoId ?? '')
    return { id, nombre, fecha, horaInicio, horaFin, lugar, cursoId: curso?.id ?? cursoId ?? null,
      cursoTitulo: curso?.titulo ?? delCurso?.titulo ?? null, modalidad: modalidad ?? 'PRESENCIAL',
      inscritos: inscripciones[id]?.length ?? 0, cupos: delCurso?.cupos }
  }

  if (usuario.rol === 'INSTRUCTOR') {
    const asignadas = programadas.filter(clase => clase.fecha === hoy && clase.instructor.id === usuario.id)
    const grabados = publicados.filter(curso => curso.modalidad === 'GRABADO' && curso.instructorId === usuario.id)
      .map(curso => ({ cursoId: curso.id, titulo: curso.titulo, inscritos: inscripcionesCursosDemo.get(curso.id)?.size ?? 0 }))
    return { rol: 'INSTRUCTOR', grabados, sesiones: bloque(asignadas.map(clase => {
      const ids = inscripciones[clase.id] ?? []
      const asistentes = ids.flatMap(id => {
        const nombre = nombreDe(id)
        return nombre ? [{ nombre, especialidad: academicoPorUsuario.get(id)?.especialidad, presente: !!asistencias[clase.id]?.[id] }] : []
      }).sort((primero, segundo) => primero.nombre.localeCompare(segundo.nombre)).slice(0, 10)
      return { ...resumirSesion(clase), inscritos: ids.length, participantes: asistentes.map(persona => persona.nombre), asistentes }
    })) }
  }

  const proximas = programadas.filter(clase => clase.fecha + clase.horaFin > momento)
  const pagos = pagosPendientesDemo(usuario.rol === 'ADMIN' ? undefined : usuario.id)
    .filter(pago => usuario.rol === 'ADMIN' || pago.concepto === 'CONSTANCIA' || porId.has(pago.cursoId))
    .map(({ id, cursoId, cursoTitulo, concepto, importeCentimos, venceEn }) => ({ id, cursoId, cursoTitulo, concepto, importeCentimos, venceEn }))

  if (usuario.rol === 'ADMIN') {
    const porCurso = cursosSimulados.map(curso => ({ cursoId: curso.id, cursoTitulo: curso.titulo,
      total: [...(fechasInscripcionDemo.get(curso.id)?.values() ?? [])].filter(fecha => fechaLima.format(fecha) === hoy).length,
    })).filter(curso => curso.total > 0).sort((primero, segundo) => segundo.total - primero.total || primero.cursoTitulo.localeCompare(segundo.cursoTitulo))
    return {
      rol: 'ADMIN', pagos: bloque(pagos), sesiones: bloque(proximas.map(resumirSesion)),
      cursos: bloque(publicados.filter(curso => !curso.fechaFin || curso.fechaFin >= hoy).sort(tituloOrdenado).map(cursoResumido)),
      inscripcionesHoy: bloque(porCurso, porCurso.reduce((total, curso) => total + curso.total, 0)),
    }
  }

  const cursos = publicados.filter(curso => estadoInscripcionDemo(curso, usuario.id) === 'EN_CURSO').sort(tituloOrdenado)
  const sesiones = proximas.filter(clase => inscripciones[clase.id]?.includes(usuario.id)).filter(clase => {
    const cursoId = clase.curso?.id ?? clase.cursoId
    return !cursoId || cursos.some(curso => curso.id === cursoId)
  })
  const desde = ahora.getTime() - 30 * 86400000
  const nuevos = certificados.filter(certificado => certificado.agremiadoId === usuario.id && certificado.estado === 'VALIDO'
    && Date.parse(certificado.emitidoEn) >= desde && Date.parse(certificado.emitidoEn) <= ahora.getTime())
    .sort((primero, segundo) => Date.parse(segundo.emitidoEn) - Date.parse(primero.emitidoEn))
    .map(({ codigo, curso, emitidoEn, tipo }) => ({ codigo, cursoTitulo: curso, emitidoEn, tipo }))
  return { rol: 'AGREMIADO', cursos: bloque(cursos.map(curso => ({ ...cursoResumido(curso), avance: avanceDe(curso.id, usuario.id) }))), sesiones: bloque(sesiones.map(resumirSesion)), pagos: bloque(pagos.reverse()), certificados: bloque(nuevos) }
}
