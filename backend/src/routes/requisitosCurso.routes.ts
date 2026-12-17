import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { idCurso } from '../dto/cursos/cursoDto.js';
import { avanceRequisitos, configuracionRequisitos, guardarRequisitos } from '../repositories/cursos/requisitosCursoRepository.js';
import { asignarPrevio, consultarPrevio } from '../repositories/cursos/previosCursoRepository.js';

const entradaPrevio = z.strictObject({ previoId: idCurso.nullable() });
const trabajo = z.strictObject({ plazo: z.iso.datetime({ offset: true }), notaMinima: z.number().min(0).max(20).multipleOf(0.01) });
const entrada = z.strictObject({ justificacionesMaximas: z.int().min(0).max(20).optional(), trabajo: trabajo.nullable().optional(), porcentaje: z.int().min(1).max(90), notaMinima: z.number().min(0).max(20).nullable(),
  documentos: z.boolean(), previoId: idCurso.nullable() });

export const registrarRequisitosCurso: FastifyPluginAsync = async app => {
  type Curso = { Params: { id: string } };
  app.addHook('onRequest', async (_request, reply) => { reply.header('Cache-Control', 'private, no-store'); });
  app.get<Curso>('/api/admin/cursos/:id/previo', solicitud => consultarPrevio(idCurso.parse(solicitud.params.id)));
  app.put<Curso>('/api/admin/cursos/:id/previo', { bodyLimit: 2048 }, solicitud =>
    asignarPrevio(idCurso.parse(solicitud.params.id), entradaPrevio.parse(solicitud.body).previoId));
  app.get<Curso>('/api/cursos/:id/requisitos/configuracion', solicitud =>
    configuracionRequisitos(idCurso.parse(solicitud.params.id), solicitud.usuario!.id));
  app.put<Curso>('/api/cursos/:id/requisitos/configuracion', { bodyLimit: 2048 }, solicitud =>
    guardarRequisitos(idCurso.parse(solicitud.params.id), solicitud.usuario!.id, entrada.parse(solicitud.body)));
  app.get<Curso>('/api/cursos/:id/requisitos', solicitud =>
    avanceRequisitos(idCurso.parse(solicitud.params.id), solicitud.usuario!.id));
};
