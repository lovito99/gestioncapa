import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { idCurso } from '../dto/cursos/cursoDto.js';
import * as convocatorias from '../repositories/cursos/convocatoriasRepository.js';

const version = z.int().nonnegative();
const texto = z.string().trim().min(1).max(1000);
const configuracion = z.strictObject({ cupoMinimo: z.int().min(1).max(1000000).nullable(), fechaCorte: z.iso.date().nullable(), version })
  .refine(datos => datos.cupoMinimo !== null || datos.fechaCorte === null, { path: ['fechaCorte'], message: 'Indica un cupo mínimo para fijar el corte.' });
const decision = z.discriminatedUnion('decision', [
  z.strictObject({ decision: z.literal('CONFIRMADA'), version }),
  z.strictObject({ decision: z.enum(['POSTERGADA', 'CANCELADA']), motivo: texto, version }),
]);
const opcion = z.discriminatedUnion('opcion', [
  z.strictObject({ opcion: z.literal('DEVOLUCION') }),
  z.strictObject({ opcion: z.literal('TRASLADO'), destinoId: idCurso }),
]);
const resolucion = z.strictObject({ estado: z.enum(['ATENDIDA', 'RECHAZADA']), resolucion: texto });

export const registrarConvocatorias: FastifyPluginAsync = async app => {
  type ConId = { Params: { id: string } };
  app.addHook('onRequest', async (_solicitud, respuesta) => { respuesta.header('Cache-Control', 'private, no-store'); });
  app.get<ConId>('/api/admin/cursos/:id/convocatoria', solicitud => convocatorias.obtenerConvocatoria(idCurso.parse(solicitud.params.id)));
  app.put<ConId>('/api/admin/cursos/:id/convocatoria', { bodyLimit: 4096 }, solicitud =>
    convocatorias.configurarConvocatoria(idCurso.parse(solicitud.params.id), configuracion.parse(solicitud.body)));
  app.post<ConId>('/api/admin/cursos/:id/convocatoria/decidir', { bodyLimit: 4096 }, solicitud => {
    const datos = decision.parse(solicitud.body);
    return convocatorias.decidirConvocatoria(idCurso.parse(solicitud.params.id), solicitud.usuario!.id, datos.version,
      datos.decision, 'motivo' in datos ? datos.motivo : null);
  });
  app.get('/api/admin/convocatorias', () => convocatorias.bandejaConvocatorias());
  app.get<ConId>('/api/cursos/:id/mi-convocatoria', solicitud =>
    convocatorias.opcionesDeCurso(idCurso.parse(solicitud.params.id), solicitud.usuario!.id));
  app.post<ConId>('/api/pagos/:id/opcion-cancelacion', { bodyLimit: 4096 }, solicitud =>
    convocatorias.registrarOpcionPago(idCurso.parse(solicitud.params.id), solicitud.usuario!.id, opcion.parse(solicitud.body)));
  app.patch<ConId>('/api/admin/pagos/:id/opcion-cancelacion', { bodyLimit: 4096 }, solicitud =>
    convocatorias.resolverOpcionPago(idCurso.parse(solicitud.params.id), solicitud.usuario!.id, resolucion.parse(solicitud.body)));
};
