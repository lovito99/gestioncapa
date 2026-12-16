import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { idCurso } from '../../dto/cursos/cursoDto.js';
import { aplicarCupon, compraPaquete, nuevoCupon, nuevoPaquete } from '../../dto/pagos/promocionesDto.js';
import type { PromocionesService } from '../../services/pagos/promocionesService.js';

type ConId = FastifyRequest<{ Params: { id: string } }>;

export function promocionesController(servicio: PromocionesService): FastifyPluginAsync {
  return async app => {
    app.addHook('onRequest', async (request, reply) => { reply.header('Cache-Control', 'private, no-store'); });
    app.get('/api/admin/cupones', async () => servicio.listarCupones());
    app.post('/api/admin/cupones', async (request, reply) =>
      reply.code(201).send(await servicio.crearCupon(nuevoCupon.parse(request.body), request.usuario!.id)));
    app.post('/api/pagos/:id/cupon', async (request: ConId) =>
      servicio.aplicarCupon(idCurso.parse(request.params.id), request.usuario!.id, aplicarCupon.parse(request.body).codigo));
    app.get('/api/paquetes', async () => servicio.listarPaquetes());
    app.post('/api/admin/paquetes', async (request, reply) =>
      reply.code(201).send(await servicio.crearPaquete(nuevoPaquete.parse(request.body), request.usuario!.id)));
    app.post('/api/paquetes/:id/comprar', async (request: ConId) => {
      compraPaquete.parse(request.body ?? {});
      return servicio.comprar(idCurso.parse(request.params.id), request.usuario!.id);
    });
  };
}
