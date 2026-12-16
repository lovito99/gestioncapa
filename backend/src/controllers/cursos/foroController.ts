import type { FastifyPluginAsync } from 'fastify';
import { idCurso } from '../../dto/cursos/cursoDto.js';
import { consultaForo, nuevoMensaje } from '../../dto/cursos/foroDto.js';
import type { ForoService } from '../../services/cursos/foroService.js';

export function foroController(servicio: ForoService): FastifyPluginAsync {
  return async app => {
    type Sesion = { Params: { id: string } };
    type Mensaje = { Params: { id: string; mensajeId: string } };
    app.addHook('onRequest', async (solicitud, reply) => {
      reply.header('Cache-Control', 'private, no-store');
    });
    app.get<Sesion>('/api/sesiones/:id/foro', solicitud =>
      servicio.consultar(idCurso.parse(solicitud.params.id), solicitud.usuario!, consultaForo.parse(solicitud.query)));
    app.post<Sesion>('/api/sesiones/:id/foro', { bodyLimit: 16384 }, async (solicitud, reply) => {
      const datos = nuevoMensaje.parse(solicitud.body);
      const mensaje = await servicio.publicar(idCurso.parse(solicitud.params.id), solicitud.usuario!, datos);
      return reply.code(201).send(mensaje);
    });
    app.delete<Mensaje>('/api/sesiones/:id/foro/:mensajeId', async (solicitud, reply) => {
      const { id, mensajeId } = solicitud.params;
      await servicio.eliminar(idCurso.parse(id), solicitud.usuario!, idCurso.parse(mensajeId));
      return reply.code(204).send();
    });
  };
}
