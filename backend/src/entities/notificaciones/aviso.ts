export type TipoAvisoCurso = 'reserva' | 'inscripcion' | 'pago' | 'rechazo' | 'conciliacion'
  | 'certificado' | 'correccion' | 'anulacion';

export type Aviso = {
  id: string;
  tipo: TipoAvisoCurso | 'inscripcionClase' | 'sesionModificada' | 'sesionCancelada' | 'grabacion';
  nombre: string;
  cursoId: string | null;
  claseId: string | null;
  creadoEn: string;
  leidoEn: string | null;
};
