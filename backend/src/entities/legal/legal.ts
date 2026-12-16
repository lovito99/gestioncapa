export type TextoLegal = { version: string; titulo: string; contenido: string; huella: string };
export type PaqueteLegal = { revision: string; publicadaEn: string; terminos: TextoLegal; privacidad: TextoLegal };
export type PublicacionLegal = Omit<PaqueteLegal, "publicadaEn"> & { referenciaAprobacion: string };
export type ConsentimientoLegal = { revisionLegal: string; aceptaTerminos: true; aceptaPrivacidad: true };
export type AceptacionLegal = { revisionLegal: string; aceptadaEnLima: string };
export type EstadoBaseLegal = { revisionVigente: string | null; revisionAceptada: string | null; aceptadaEnLima: string | null };
export type EstadoLegal = EstadoBaseLegal & { aplica: boolean; requiereAceptacion: boolean; disponible: boolean };
export type LegalRepository = {
  vigente(): Promise<PaqueteLegal | null>;
  version(revision: string): Promise<PaqueteLegal | null>;
  estado(usuarioId: number): Promise<EstadoBaseLegal>;
  aceptar(usuarioId: number, revision: string): Promise<AceptacionLegal>;
};
