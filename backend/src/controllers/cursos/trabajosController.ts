import type { FastifyPluginAsync } from 'fastify';
import { idCurso } from '../../dto/cursos/cursoDto.js';
import { calificacion, entrega } from '../../dto/cursos/trabajoDto.js';
import type { TrabajosService } from '../../services/cursos/trabajosService.js';

export function trabajosController(servicio: TrabajosService): FastifyPluginAsync {
  return async app => {
    type Curso = { Params: { id: string } };
    type Trabajo = { Params: { id: string; usuarioId: string } };
    app.addHook('onRequest', async (solicitud, reply) => {
      reply.header('Cache-Control', 'private, no-store');
    });
    app.get<Curso>('/api/cursos/:id/trabajos', solicitud =>
      servicio.consultar(idCurso.parse(solicitud.params.id), solicitud.usuario!));
    app.post<Curso>('/api/cursos/:id/trabajos', { bodyLimit: 8 * 1024 * 1024 }, async (solicitud, reply) => {
      const datos = entrega.parse(solicitud.body);
      const resultado = await servicio.entregar(idCurso.parse(solicitud.params.id), solicitud.usuario!, datos.contenidoBase64);
      return reply.code(201).send(resultado);
    });
    app.get<Trabajo>('/api/cursos/:id/trabajos/:usuarioId/pdf', async (solicitud, reply) => {
      const { id, usuarioId } = solicitud.params;
      const archivo = await servicio.descargar(idCurso.parse(id), idCurso.parse(usuarioId), solicitud.usuario!);
      return reply.header('Content-Disposition', 'attachment; filename="trabajo.pdf"')
        .header('X-Content-Type-Options', 'nosniff').type('application/pdf').send(archivo);
    });
    app.put<Trabajo>('/api/cursos/:id/trabajos/:usuarioId/calificacion', { bodyLimit: 16384 }, solicitud => {
      const { id, usuarioId } = solicitud.params;
      return servicio.calificar(idCurso.parse(id), idCurso.parse(usuarioId), solicitud.usuario!, calificacion.parse(solicitud.body));
    });
  };
}
