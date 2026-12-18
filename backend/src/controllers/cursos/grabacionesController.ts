import type { FastifyPluginAsync } from 'fastify';
import { idCurso } from '../../dto/cursos/cursoDto.js';
import { sesionGrabacion } from '../../dto/cursos/grabacionesDto.js';
import type { GrabacionesService } from '../../services/cursos/grabacionesService.js';

export function grabacionesController(servicio: GrabacionesService): FastifyPluginAsync {
  return async app => {
    const ruta = '/api/cursos/:id/sesiones/:sesionId/grabacion';
    app.addHook('onRequest', async (solicitud, reply) => {
      reply.header('Cache-Control', 'private, no-store');
    });
    app.get<{ Params: { id: string } }>('/api/cursos/:id/grabaciones', solicitud =>
      servicio.listar(idCurso.parse(solicitud.params.id), solicitud.usuario!));
    app.put(ruta, { bodyLimit: 4096 }, solicitud => {
      const { id, sesionId } = sesionGrabacion.parse(solicitud.params);
      return servicio.guardar(id, sesionId, solicitud.usuario!, solicitud.body);
    });
    app.delete(ruta, async (solicitud, reply) => {
      const { id, sesionId } = sesionGrabacion.parse(solicitud.params);
      await servicio.quitar(id, sesionId, solicitud.usuario!);
      return reply.code(204).send();
    });
  };
}
