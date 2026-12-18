export type EstadoAsistencia = "PRESENTE" | "AUSENTE" | "JUSTIFICADA";
export type ModoAsistencia = "AUTOMATICA" | "MANUAL";
export type TipoJustificacion = "PERMISO_PREVIO" | "JUSTIFICACION_POSTERIOR";

export type ContextoSesion = {
  instructor: string;
  modo: ModoAsistencia;
  vencida: boolean;
  emitida: boolean;
  cancelada: boolean;
  sustentoVencido: boolean;
};

export type RegistroSesion = {
  participante: { id: string; nombre: string };
  estado: EstadoAsistencia;
  registrado: boolean;
  corregida: boolean;
  medio: "SALA_VIRTUAL" | "QR" | "MANUAL" | TipoJustificacion | null;
  conexion: { entrada: string; salida: string | null } | null;
  tieneEvidencia: boolean;
  sinEvidencia: boolean;
};

export type Sustento = { tipo: string; contenido: Buffer };
export type Auditoria = { autor: number; ip: string; motivo: string };
export type DecisionAsistencia = Auditoria & {
  participanteId: string;
  anterior: EstadoAsistencia;
  nuevo: EstadoAsistencia;
  corregida: boolean;
  sinEvidencia: boolean;
  tipo: TipoJustificacion | null;
  sustento: Sustento | null;
};
