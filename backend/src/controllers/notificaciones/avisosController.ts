import type { FastifyPluginAsync } from 'fastify';
import { consultaAvisos, parametrosAviso } from '../../dto/notificaciones/avisoDto.js';
import type { AvisosService } from '../../services/notificaciones/avisosService.js';

export function avisosController(servicio: AvisosService): FastifyPluginAsync {
  return async app => {
    app.get('/api/notificaciones', async (request, reply) => {
      reply.header('Cache-Control', 'private, no-store');
      return servicio.listar(request.usuario!.id, consultaAvisos.parse(request.query));
    });

    app.put('/api/notificaciones/:id/lectura', async (request, reply) => {
      reply.header('Cache-Control', 'private, no-store');
      return servicio.leer(request.usuario!.id, parametrosAviso.parse(request.params).id);
    });
  };
}
