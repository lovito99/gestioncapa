export type TextoLegal = { version: string; titulo: string; contenido: string; huella: string }
export type PaqueteLegal = { revision: string; publicadaEn: string; terminos: TextoLegal; privacidad: TextoLegal }
export type ConsentimientoLegal = { revisionLegal: string; aceptaTerminos: true; aceptaPrivacidad: true }
export type EstadoLegal = {
  aplica: boolean; requiereAceptacion: boolean; disponible: boolean
  revisionVigente: string | null; revisionAceptada: string | null; aceptadaEnLima: string | null
}
