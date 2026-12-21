export type PeriodoReporte = { desde?: string | undefined; hasta?: string | undefined };
export type FiltrosReporte = PeriodoReporte & { cursoId?: string | undefined };

export type IndicadoresReporte = {
  horasDictadas: number;
  certificados: number;
  presentes: number;
  oportunidades: number;
  porcentajeAsistencia: number | null;
};

export type FilaReporte = {
  usuarioId: string;
  nombre: string;
  gradoAcademico: string | null;
  especialidad: string | null;
  dniEnmascarado: string | null;
  inscritoEn: string | null;
  estado: string;
  presentes: number;
  sesiones: number;
  nota: number | null;
  aprobado: boolean | null;
  pagos: number;
  pendientes: number;
  importePagadoCentimos: number;
  certificados: number;
};

export type TotalesReporte = {
  filas: number;
  inscripciones: number;
  aprobados: number;
  pagos: number;
  pendientes: number;
  importePagadoCentimos: number;
  certificados: number;
};

export type ReporteCurso = {
  curso: { id: string; titulo: string };
  totales: TotalesReporte;
  items: FilaReporte[];
};
