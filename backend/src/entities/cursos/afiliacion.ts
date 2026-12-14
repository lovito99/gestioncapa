import type { Afiliacion, ResultadoPadron } from "./curso.js";

/** El estado de la cuenta es independiente de la habilitación del titular. */
export function resultadoPadron(tieneDni: boolean, afiliacion: Afiliacion | null | undefined): ResultadoPadron {
  if (!tieneDni) return "SIN_DNI";
  if (!afiliacion) return "NO_DISPONIBLE";
  if (afiliacion.habilitado === null) return "NO_ENCONTRADO";
  if (!afiliacion.habilitado) return "INHABILITADO";
  return afiliacion.vinculado ? "HABILITADO" : "SIN_VINCULO";
}
