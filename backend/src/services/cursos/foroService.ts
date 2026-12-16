import type { ConsultaForo, NuevoMensaje } from '../../dto/cursos/foroDto.js';
import type { UsuarioAutenticado } from '../../plugins/autorizacion.js';
import type { ClienteForo, foroRepository } from '../../repositories/cursos/foroRepository.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';

type Actor = Pick<UsuarioAutenticado, 'id' | 'role'>;
const denegar = () => new ErrorAplicacion(403, 'SIN_PERMISO', 'No tienes acceso a esta acción del foro.');
const ausente = () => new ErrorAplicacion(404, 'MENSAJE_NO_EXISTE', 'Este mensaje ya no está disponible.');

export function crearForoService(repo: typeof foroRepository) {
  async function verificar(cliente: ClienteForo, id: string, actor: Actor) {
    const sesion = await repo.sesion(cliente, id);
    if (!sesion) throw new ErrorAplicacion(404, 'SESION_NO_EXISTE', 'La sesión no existe.');
    if (!await repo.puedeAccederContenido(sesion.cursoId, actor, cliente)) throw denegar();
    return sesion;
  }

  return {
    consultar: (id: string, actor: Actor, consulta: ConsultaForo) => repo.transaccion(async cliente => {
      const sesion = await verificar(cliente, id, actor);
      const mensajes = await repo.listar(cliente, id, consulta.limite, consulta.antesDe);
      const items = mensajes.slice(0, consulta.limite);
      return {
        items, siguiente: mensajes.length > consulta.limite ? items.at(-1)!.id : null,
        puedePublicar: sesion.abierta && actor.role !== 'admin', puedeEliminar: actor.role === 'admin',
      };
    }),

    publicar: (id: string, actor: Actor, datos: NuevoMensaje) => repo.transaccion(async cliente => {
      if (actor.role !== 'agremiado' && actor.role !== 'instructor') throw denegar();
      const sesion = await verificar(cliente, id, actor);
      if (!sesion.abierta) throw new ErrorAplicacion(409, 'FORO_CERRADO', 'La sesión ya no admite mensajes.');
      const mensaje = await repo.publicar(cliente, id, actor.id, datos.texto, datos.preguntaId);
      if (!mensaje) throw ausente();
      return mensaje;
    }),

    async eliminar(id: string, actor: Actor, mensajeId: string) {
      if (actor.role !== 'admin') throw denegar();
      if (!await repo.eliminar(id, mensajeId)) throw ausente();
    },
  };
}

export type ForoService = ReturnType<typeof crearForoService>;
