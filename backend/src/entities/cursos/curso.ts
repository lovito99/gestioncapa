import type { ModalidadCurso, ModalidadSesion } from "./modalidad.js";

export const modalidadesCobro = ["PREVIO", "CERTIFICADO", "GRATUITO"] as const;
export type ModalidadCobro = (typeof modalidadesCobro)[number];
export const tiposPrecio = ["COLEGIADO", "GENERAL"] as const;
export type TipoPrecio = (typeof tiposPrecio)[number];

export type PlazoPago = { limite: string; cerrado: boolean; cupoLiberado: boolean };

export type Curso = {
  cierreInscripciones?: Date | null;
  cierreConfigurado?: Date | null;
  inscripcionesCerradas?: boolean;
  instructorContacto?: { correo: string; celular: string | null };
  plazoPago?: PlazoPago | null;
  modalidadCobro: ModalidadCobro | null; plazoPagoMinutos: number | null; versionCobro: number;
  precioGeneral: number | null;
  id: string; instructorId: string; instructorNombre: string;
  titulo: string; descripcion: string; horasLectivas: number; modalidad: string; costo: number;
  categoria: string; etiquetas?: string[]; fechaInicio: string | null; fechaFin: string | null; cuposDisponibles: number; inscrito?: boolean;
  estadoInscripcion?: "EN_CURSO" | "TERMINADO" | "PENDIENTE_PAGO" | "CANCELADA" | null;
  cupos: number; tipoCertificado: string; notaMinima: number; estado: "BORRADOR" | "PUBLICADO" | "CERRADO";
  portadaUrl?: string | null; portadaFuentes?: { url: string; ancho: number }[];
  requisitosConfigurados?: boolean; requisitoAsistencia?: number;
  estadoConvocatoria?: 'PENDIENTE' | 'CONFIRMADA' | 'POSTERGADA' | 'CANCELADA';
  cupoMinimo?: number | null; fechaCorte?: string | null;
};

/** Condiciones del curso que decide una inscripción, leídas con el curso bloqueado. */
export type OfertaCurso = Pick<Curso, "estado" | "cupos" | "costo" | "precioGeneral" | "modalidadCobro" | "plazoPagoMinutos" | "versionCobro" | "estadoConvocatoria"> & { pagoCerrado?: boolean; instructorId?: string; inscripcionesCerradas?: boolean; previoPendiente?: string | null };

export type NuevoCurso = {
  cierreInscripciones?: string | null | undefined;
  limitePago?: string | null | undefined;
  titulo: string; descripcion: string; instructorId: string; categoria: string; etiquetas?: string[] | undefined;
  fechaInicio: string | null; fechaFin: string | null; horasLectivas: number; modalidad: ModalidadCurso;
  costo: number; cupos: number; tipoCertificado: "PARTICIPACION" | "APROBACION"; notaMinima: number;
  modulos: { titulo: string }[]; modalidadCobro: ModalidadCobro | null; precioGeneral?: number | undefined; plazoPagoMinutos: number | null;
  cupoMinimo?: number | null; fechaCorte?: string | null;
};

export type NuevoMaterial =
  | { titulo: string; tipo: "PDF"; contenidoBase64: string }
  | { titulo: string; tipo: "ENLACE" | "VIDEO"; url: string };

export type FiltroCatalogo = { buscar: string; modalidad?: ModalidadCurso | undefined; categoria?: string | undefined; etiqueta?: string | undefined; cobro?: ModalidadCobro | undefined; pagina: number; tamanoPagina: number };

export type CambioCobro = { modalidadCobro: ModalidadCobro; costo: number; precioGeneral?: number | undefined; plazoPagoMinutos: number | null; versionCobro: number };

export type SesionCurso = {
  id: string; cursoId: string; nombre: string; fecha: string; horaInicio: string;
  horaFin: string; lugar: string; estado: "PROGRAMADA" | "CANCELADA"; modalidad: ModalidadSesion;
  encargadoId?: string | null;
  qrRotatorio?: boolean | null;
  /** Sala de HU-26; solo para quien gestiona el curso o tiene acceso a él. */
  reunion: { identificador: string; estado: string } | null;
};

/** Motivo por el que el padrón del CPPP impide inscribirse. */
export type Impedimento = { codigo: string; estado: number; mensaje: string };

export type ResultadoInscripcion =
  | "NO_EXISTE" | "SIN_PERMISO" | "NO_PUBLICADO" | "YA_TERMINADO" | "YA_PENDIENTE" | "YA_INSCRITO"
  | "COBRO_NO_CONFIGURADO" | "COBRO_MODIFICADO" | "SIN_CUPOS" | "PENDIENTE_VERIFICACION" | "INSCRITO_PENDIENTE" | "INSCRITO" | Impedimento;

/** Afiliación de un DNI en el padrón vigente; `habilitado` es null si no figura. */
export type Afiliacion = { habilitado: boolean | null; vinculado: boolean | null };

export type ResultadoPadron = "HABILITADO" | "INHABILITADO" | "NO_ENCONTRADO" | "SIN_VINCULO" | "SIN_DNI" | "NO_DISPONIBLE";
export type EstadoRevision = "PENDIENTE" | "RECHAZADA" | "RECONFIRMAR" | "COMPLETADA";
export type SolicitudVerificacion = {
  cursoId: string; usuarioId: number; versionCobro: number; admiteExternos: boolean; tipoPrecio: TipoPrecio | null;
};
