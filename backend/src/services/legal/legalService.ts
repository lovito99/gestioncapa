import type { ConsentimientoLegal, EstadoLegal, LegalRepository } from "../../entities/legal/legal.js";
import { ErrorAplicacion } from "../../shared/errorAplicacion.js";

type ActorLegal = { id: number; role: string };

export function crearLegalService(repositorio: LegalRepository) {
  async function estado(usuario: ActorLegal): Promise<EstadoLegal> {
    const aplica = ["agremiado", "instructor"].includes(usuario.role);
    if (!aplica) return { aplica: false, requiereAceptacion: false, disponible: true,
      revisionVigente: null, revisionAceptada: null, aceptadaEnLima: null };
    const datos = await repositorio.estado(usuario.id);
    return { ...datos, aplica, disponible: datos.revisionVigente !== null,
      requiereAceptacion: !datos.revisionVigente || datos.revisionVigente !== datos.revisionAceptada };
  }
  return {
    estado,
    async vigente() {
      const paquete = await repositorio.vigente();
      if (!paquete) throw new ErrorAplicacion(503, "DOCUMENTO_LEGAL_NO_DISPONIBLE", "Los textos aún no están disponibles. Intenta más tarde o consulta al CPPP.");
      return paquete;
    },
    async version(revision: string) {
      const paquete = await repositorio.version(revision);
      if (!paquete) throw new ErrorAplicacion(404, "VERSION_LEGAL_NO_EXISTE", "No encontramos esa versión de los textos.");
      return paquete;
    },
    async exigir(usuario: ActorLegal) {
      const actual = await estado(usuario);
      if (!actual.disponible) throw new ErrorAplicacion(503, "DOCUMENTO_LEGAL_NO_DISPONIBLE", "Los textos aún no están disponibles. Puedes cerrar sesión o consultar al CPPP.");
      if (actual.requiereAceptacion) throw new ErrorAplicacion(403, "CONSENTIMIENTO_PENDIENTE", "Lee y acepta los textos vigentes para continuar.",
        { details: { revisionVigente: actual.revisionVigente } });
    },
    async aceptar(usuario: ActorLegal, entrada: ConsentimientoLegal) {
      if (!["agremiado", "instructor"].includes(usuario.role)) throw new ErrorAplicacion(403, "SIN_PERMISO", "La aceptación no corresponde a esta cuenta.");
      return repositorio.aceptar(usuario.id, entrada.revisionLegal);
    }
  };
}
export type LegalService = ReturnType<typeof crearLegalService>;
