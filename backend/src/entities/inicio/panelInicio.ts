export type RolInicio = "AGREMIADO" | "INSTRUCTOR" | "ADMIN";

export type BloqueInicio<T> = { total: number; items: T[] };
export type CursoInicio = { id: string; titulo: string };
export type SesionInicio = {
  id: string; nombre: string; cursoId: string | null; cursoTitulo: string | null;
  fecha: string; horaInicio: string; horaFin: string; lugar: string;
};
export type SesionInstructor = SesionInicio & { inscritos: number; participantes: string[] };
export type PagoInicio = {
  id: string; cursoId: string; cursoTitulo: string; concepto: "CURSO" | "CONSTANCIA"; importeCentimos: number;
};
export type CertificadoInicio = { codigo: string; cursoTitulo: string; emitidoEn: string };
export type InscripcionesInicio = { cursoId: string; cursoTitulo: string; total: number };

export type PanelInicio =
  | { rol: "AGREMIADO"; cursos: BloqueInicio<CursoInicio>; sesiones: BloqueInicio<SesionInicio>;
      pagos: BloqueInicio<PagoInicio>; certificados: BloqueInicio<CertificadoInicio> }
  | { rol: "INSTRUCTOR"; sesiones: BloqueInicio<SesionInstructor> }
  | { rol: "ADMIN"; cursos: BloqueInicio<CursoInicio>; inscripcionesHoy: BloqueInicio<InscripcionesInicio>;
      pagos: BloqueInicio<PagoInicio>; sesiones: BloqueInicio<SesionInicio>; avisosCupo?: number };
