import { contenidoPdf } from '../../dto/cursos/cursoDto.js';
import type { UsuarioAutenticado } from '../../plugins/autorizacion.js';
import type { ClienteTrabajo, trabajosRepository } from '../../repositories/cursos/trabajosRepository.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';

type Actor = Pick<UsuarioAutenticado, 'id' | 'role'>;
const denegar = () => new ErrorAplicacion(403, 'SIN_PERMISO', 'No tienes acceso a este trabajo.');

function decodificarPdf(base64: string) {
  if (base64.length > 6990508 || Buffer.byteLength(base64, 'base64') > 5242880) {
    throw new ErrorAplicacion(413, 'TRABAJO_MUY_GRANDE', 'El PDF no puede superar 5 MB.');
  }
  if (!contenidoPdf.safeParse(base64).success) throw pdfInvalido();
  return Buffer.from(base64, 'base64');
}

const pdfInvalido = () => new ErrorAplicacion(422, 'TRABAJO_INVALIDO', 'Selecciona un PDF válido, con páginas y sin contraseña.');

export function crearTrabajosService(repo: typeof trabajosRepository, esPdfLegible: (archivo: Buffer) => Promise<boolean>) {
  async function verificar(cliente: ClienteTrabajo, id: string, actor: Actor, escritura = false) {
    const curso = await repo.curso(cliente, id, actor.id, escritura);
    if (!curso) throw new ErrorAplicacion(404, 'CURSO_NO_EXISTE', 'El curso no existe.');
    const asignado = actor.role === 'instructor' && curso.instructorId === String(actor.id);
    const inscrito = actor.role === 'agremiado' && curso.acceso;
    if (!asignado && !inscrito) throw denegar();
    if (escritura && (!curso.plazo || curso.estado !== 'PUBLICADO' || ['POSTERGADA', 'CANCELADA'].includes(curso.convocatoria))) {
      throw new ErrorAplicacion(409, 'TRABAJO_NO_DISPONIBLE', 'El curso no admite cambios en el trabajo final.');
    }
    return curso;
  }

  return {
    consultar: (id: string, actor: Actor) => repo.transaccion(async cliente => {
      const curso = await verificar(cliente, id, actor);
      if (!curso.plazo) return { trabajo: null, entregas: [] };
      const entregas = await repo.listar(cliente, id, actor.role === 'instructor' ? null : actor.id);
      return { trabajo: { plazo: curso.plazo, notaMinima: curso.notaMinima, vencido: curso.vencido }, entregas };
    }),

    async entregar(id: string, actor: Actor, base64: string) {
      if (actor.role !== 'agremiado') throw denegar();
      const archivo = decodificarPdf(base64);
      if (!await esPdfLegible(archivo)) throw pdfInvalido();
      return repo.transaccion(async cliente => {
        const curso = await verificar(cliente, id, actor, true);
        if (curso.vencido) throw new ErrorAplicacion(409, 'PLAZO_VENCIDO', 'El plazo para entregar el trabajo final venció.');
        const entrega = await repo.entregar(cliente, id, actor.id, archivo, curso.ahora);
        if (!entrega) throw new ErrorAplicacion(409, 'YA_ENTREGADO', 'Ya entregaste el trabajo final.');
        return { estado: 'ENTREGADO', entregadoEn: entrega.entregadoEn };
      });
    },

    descargar: (id: string, usuario: string, actor: Actor) => repo.transaccion(async cliente => {
      await verificar(cliente, id, actor);
      if (actor.role !== 'instructor' && usuario !== String(actor.id)) throw denegar();
      const archivo = await repo.archivo(cliente, id, usuario);
      if (!archivo) throw new ErrorAplicacion(404, 'TRABAJO_NO_EXISTE', 'No se encontró el trabajo final.');
      return archivo;
    }),

    calificar: (id: string, usuario: string, actor: Actor, datos: { nota: number; comentario: string }) => repo.transaccion(async cliente => {
      if (actor.role !== 'instructor') throw denegar();
      await verificar(cliente, id, actor, true);
      const resultado = await repo.calificar(cliente, id, usuario, actor.id, datos.nota, datos.comentario);
      if (!resultado) throw new ErrorAplicacion(409, 'TRABAJO_NO_PENDIENTE', 'No hay una entrega pendiente de calificación.');
      return { estado: 'CALIFICADO', calificadoEn: resultado.calificadoEn };
    }),
  };
}

export type TrabajosService = ReturnType<typeof crearTrabajosService>;
