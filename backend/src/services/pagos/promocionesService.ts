import { randomUUID } from 'node:crypto';
import type * as Promociones from '../../repositories/pagos/promocionesRepository.js';
import type { InscripcionService } from '../cursos/inscripcionService.js';
import { ErrorPago } from '../../shared/errorPago.js';

export function crearPromocionesService(repo: typeof Promociones, reservar: InscripcionService['reservarEnPaquete']) {
  return {
    listarCupones: repo.listarCupones,
    crearCupon: repo.crearCupon,
    aplicarCupon: repo.aplicarCupon,
    listarPaquetes: repo.listarPaquetes,
    crearPaquete: repo.crearPaquete,

    comprar(id: string, usuarioId: number) {
      return repo.enTransaccion(async cliente => {
        const cursos = await repo.bloquearCursos(cliente, id);
        const anterior = await repo.reservaAnterior(cliente, id, usuarioId);
        if (anterior) return anterior;
        const tx = repo.transaccionInscripcion(cliente);
        const plazo = Math.min(...cursos.map(c => c.plazo));
        const precio = cursos[0]!.precio;
        const intentos: string[] = [];
        for (const curso of cursos) {
          const intentoId = randomUUID();
          const resultado = await reservar(tx, curso.id, usuarioId, curso.versionCobro, { intentoId, plazo, precio });
          if (typeof resultado === 'object') throw new ErrorPago(resultado.estado, resultado.codigo, resultado.mensaje);
          if (resultado === 'SIN_CUPOS') throw new ErrorPago(409, resultado, 'Uno de los cursos del paquete ya no tiene cupos.');
          if (resultado === 'PENDIENTE_VERIFICACION') throw new ErrorPago(409, resultado, 'No pudimos verificar tu habilitación. Intenta más tarde.');
          if (resultado !== 'INSCRITO_PENDIENTE') throw new ErrorPago(409, 'PAQUETE_NO_DISPONIBLE',
            'Verifica tu habilitación y que no tengas inscripciones o reservas en estos cursos.');
          intentos.push(intentoId);
        }
        const cursoId = cursos[0]!.id;
        const pagoId = await tx.crearObligacionPago({ cursoId, usuarioId, intentoId: intentos[0]!, importeCentimos: precio });
        await repo.vincularReservas(cliente, id, pagoId, intentos);
        return { cursoId, pagoId };
      });
    }
  };
}

export type PromocionesService = ReturnType<typeof crearPromocionesService>;
