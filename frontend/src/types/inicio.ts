import type { ModalidadCurso, ModalidadSesion } from '@/servicios/modalidadCurso'

export type BloqueInicio<Item> = { total: number; items: Item[] }
/** Los campos opcionales son del diseño nuevo; sin ellos la tarjeta se muestra sin ese dato. */
export type CursoInicio = {
  id: string; titulo: string; modalidad?: ModalidadCurso;
  avance?: { tipo: 'ACTIVIDADES' | 'SESIONES'; completadas: number; total: number };
}
export type SesionInicio = {
  id: string; nombre: string; cursoId: string | null; cursoTitulo: string | null;
  fecha: string; horaInicio: string; horaFin: string; lugar: string;
  modalidad?: ModalidadSesion; inscritos?: number; cupos?: number;
}
export type AsistenteInicio = { nombre: string; especialidad?: string; presente: boolean }
export type SesionInstructor = SesionInicio & { inscritos: number; participantes: string[]; asistentes?: AsistenteInicio[] }
export type PagoInicio = {
  id: string; cursoId: string; cursoTitulo: string; concepto: 'CURSO' | 'CONSTANCIA'; importeCentimos: number; venceEn?: string | null;
}
export type CertificadoInicio = { codigo: string; cursoTitulo: string; emitidoEn: string; tipo?: 'PARTICIPACION' | 'APROBACION' }
export type InscripcionesInicio = { cursoId: string; cursoTitulo: string; total: number }
export type GrabadoInicio = { cursoId: string; titulo: string; inscritos: number }

export type PanelInicio =
  | { rol: 'AGREMIADO'; cursos: BloqueInicio<CursoInicio>; sesiones: BloqueInicio<SesionInicio>;
      pagos: BloqueInicio<PagoInicio>; certificados: BloqueInicio<CertificadoInicio> }
  | { rol: 'INSTRUCTOR'; sesiones: BloqueInicio<SesionInstructor>; grabados?: GrabadoInicio[] }
  | { rol: 'ADMIN'; cursos: BloqueInicio<CursoInicio>; inscripcionesHoy: BloqueInicio<InscripcionesInicio>;
      pagos: BloqueInicio<PagoInicio>; sesiones: BloqueInicio<SesionInicio>; avisosCupo?: number;
      cursosSinCupoMinimo?: { cursoId: string; titulo: string; inscritos: number; minimo: number }[] }
