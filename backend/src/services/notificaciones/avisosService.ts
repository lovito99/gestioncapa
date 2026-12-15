import type { ConsultaAvisos } from '../../dto/notificaciones/avisoDto.js';
import type { avisosRepository } from '../../repositories/notificaciones/avisosRepository.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';

export function crearAvisosService(repositorio: typeof avisosRepository) {
  return {
    async listar(usuarioId: number, { antesDe, limite }: ConsultaAvisos) {
      const { items, noLeidas } = await repositorio.listar(usuarioId, antesDe, limite + 1);
      const siguiente = items.length > limite ? items[limite - 1]!.id : null;
      return { items: items.slice(0, limite), noLeidas, siguiente };
    },

    async leer(usuarioId: number, id: string) {
      const lectura = await repositorio.leer(usuarioId, id);
      if (!lectura) throw new ErrorAplicacion(404, 'AVISO_NO_EXISTE', 'El aviso no está disponible.');
      return lectura;
    },
  };
}

export type AvisosService = ReturnType<typeof crearAvisosService>;
