type Participante = { nombre: string; dni: string };

export type PlanillaAsistencia = { curso: string; descarga: string; detalle: string } & (
  | { tipo: "sesion"; filas: (Participante & { estado: string; hora: string; medio: string })[] }
  | { tipo: "curso"; sesiones: string[]; filas: (Participante & { marcas: string[]; porcentaje: number })[] }
);
