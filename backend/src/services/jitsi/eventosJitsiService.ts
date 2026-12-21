import { createHash, timingSafeEqual } from "node:crypto";
import type { EventoOcupanteDto } from "../../dto/jitsi/eventoOcupanteDto.js";
import type { ConexionesRepository } from "../../repositories/jitsi/conexionesRepository.js";
import type { ReunionesRepository } from "../../repositories/reuniones/reunionesRepository.js";
import { errorDeEstado } from "../../shared/errorAplicacion.js";

/** Prosody ya verificó la firma y la sala. La autorización puede cambiar durante los cinco minutos del JWT. */
export function crearControlIngreso(repositorio: ReunionesRepository) {
  return ({ sala, id, conexion }: { sala: string; id: string; conexion: string }) => repositorio.enTransaccion(async tx => {
    const reunion = await tx.salaIniciada(sala);
    if (!reunion) throw errorDeEstado(403);
    if (id.startsWith("invitado-")) {
      if (!await tx.vincularInvitado(reunion.identificador, id.slice("invitado-".length), conexion)) throw errorDeEstado(403);
      return { espera: true };
    }
    const acceso = await tx.comprobarAcceso(reunion, id);
    if (!acceso?.activa || acceso.retirado) throw errorDeEstado(403);
    if (acceso.gestion || acceso.instructor) return { espera: false };
    if (!acceso.inscrito || (reunion.grabacionPrevista && !await tx.avisoGrabacionAceptado(reunion.identificador, id))) throw errorDeEstado(403);
    return { espera: reunion.salaEspera === "TODOS" };
  });
}

export type EventosJitsiServiceDeps = {
  repositorio: ConexionesRepository;
  /** Se lee en cada solicitud: la configuración puede cambiar sin reiniciar (pruebas). */
  configuracion: { jitsiEventosSecreto?: string | undefined };
};

export function crearEventosJitsiService({ repositorio, configuracion }: EventosJitsiServiceDeps) {
  return {
    configurado() {
      return Boolean(configuracion.jitsiEventosSecreto);
    },

    /** Compara resúmenes de igual longitud en tiempo constante: no revela cuántos caracteres coinciden. */
    autorizado(cabecera: string | undefined) {
      const resumen = (valor: string) => createHash("sha256").update(valor).digest();
      return timingSafeEqual(resumen(cabecera ?? ""), resumen(`Bearer ${configuracion.jitsiEventosSecreto}`));
    },

    async ocupanteEntro({ room_name: nombreSala, occupant: ocupante }: EventoOcupanteDto) {
      // Solo las identidades de cuenta pueden aportar tiempo de asistencia.
      if (!ocupante.id || ocupante.id.startsWith("invitado-")) return;
      await repositorio.registrarEntrada(nombreSala, ocupante.id, ocupante.occupant_jid, ocupante.joined_at);
    },

    async ocupanteSalio({ room_name: nombreSala, occupant: ocupante }: EventoOcupanteDto) {
      if (!ocupante.id || ocupante.id.startsWith("invitado-") || !ocupante.left_at) return;
      await repositorio.registrarSalida(nombreSala, ocupante.id, ocupante.occupant_jid, ocupante.joined_at, ocupante.left_at);
    }
  };
}

export type EventosJitsiService = ReturnType<typeof crearEventosJitsiService>;
