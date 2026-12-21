import { enlaceGrabacion } from '../../dto/cursos/grabacionesDto.js';
import type { UsuarioAutenticado } from '../../plugins/autorizacion.js';
import type { ConsultarYoutube } from '../../providers/lecciones/youtubeProvider.js';
import type { grabacionesRepository } from '../../repositories/cursos/grabacionesRepository.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';

type Actor = Pick<UsuarioAutenticado, 'id' | 'role'>;
type Repositorio = typeof grabacionesRepository;
type Cliente = Parameters<Repositorio['curso']>[0];
type Sesion = Awaited<ReturnType<Repositorio['sesiones']>>[number];
const denegar = () => new ErrorAplicacion(403, 'SIN_PERMISO', 'No puedes gestionar las grabaciones de esta sesión.');

function presentar(fila: Sesion, gestion: boolean) {
  const { sesionId, sesion, fecha, dictada, url, duracionSegundos, verificada } = fila;
  const visible = dictada && (verificada || gestion);
  return { sesionId, sesion, fecha, puedeGestionar: gestion && dictada,
    url: visible ? url : null, duracionMinutos: visible && verificada && duracionSegundos ? Math.ceil(duracionSegundos / 60) : null };
}

export function crearGrabacionesService(repo: Repositorio, consultar: ConsultarYoutube) {
  async function cursoAutorizado(db: Cliente, id: string, actor: Actor) {
    if (!await repo.acceso(db, id, actor)) {
      if (actor.role === 'agremiado') throw new ErrorAplicacion(403, 'NO_INSCRITO', 'Confirma tu inscripción para ver las grabaciones.');
      throw denegar();
    }
    const curso = await repo.curso(db, id);
    if (!curso) throw new ErrorAplicacion(404, 'CURSO_NO_EXISTE', 'Este curso no tiene grabaciones disponibles.');
    return curso;
  }

  async function editable(db: Cliente, id: string, sesionId: string, actor: Actor, bloquear: boolean) {
    const curso = await cursoAutorizado(db, id, actor);
    if (!curso.disponibles) throw new ErrorAplicacion(409, 'PLAZO_VENCIDO', 'Venció el plazo de las grabaciones del curso.');
    if (bloquear) await repo.bloquear(db, id, sesionId);
    const [fila] = await repo.sesiones(db, id, sesionId);
    if (!fila) throw new ErrorAplicacion(404, 'SESION_NO_EXISTE', 'La sesión no está disponible en este curso.');
    if (actor.role !== 'admin' && (actor.role !== 'instructor' || fila.instructorId !== String(actor.id))) throw denegar();
    if (!fila.dictada) throw new ErrorAplicacion(409, 'SESION_NO_DICTADA', 'Espera a que termine la sesión para publicar su grabación.');
    return fila;
  }

  return {
    listar: (id: string, actor: Actor) => repo.transaccion(async db => {
      const curso = await cursoAutorizado(db, id, actor);
      const puedeGestionar = actor.role === 'admin' || actor.role === 'instructor';
      const filas = curso.disponibles ? await repo.sesiones(db, id) : [];
      const grabaciones = filas.filter(f => actor.role !== 'instructor' || f.instructorId === String(actor.id))
        .map(f => presentar(f, puedeGestionar));
      return { ...curso, puedeGestionar, grabaciones };
    }),

    async guardar(id: string, sesionId: string, actor: Actor, cuerpo: unknown) {
      const entrada = enlaceGrabacion.safeParse(cuerpo);
      if (!entrada.success) throw new ErrorAplicacion(422, 'ENLACE_NO_VALIDO', 'Pega un enlace HTTPS de un video de YouTube o de un archivo de Google Drive.');
      const { url, youtubeId } = entrada.data;
      let segundos = null;
      if (youtubeId) {
        // Evitar tanto consultas sin permiso como bloqueos de fila durante la llamada externa.
        await repo.transaccion(db => editable(db, id, sesionId, actor, false));
        segundos = (await consultar([youtubeId], 'grabacion')).get(youtubeId) ?? null;
        if (!segundos) throw new ErrorAplicacion(422, 'ENLACE_NO_VALIDO', 'El video de YouTube no existe o no permite la reproducción integrada.');
      }
      return repo.transaccion(async db => {
        const fila = await editable(db, id, sesionId, actor, true);
        await repo.cambiar(db, id, sesionId, actor.id, fila.url, { url, youtubeId, segundos });
        return presentar({ ...fila, url, verificada: true, duracionSegundos: segundos }, true);
      });
    },

    quitar: (id: string, sesionId: string, actor: Actor) => repo.transaccion(async db => {
      const fila = await editable(db, id, sesionId, actor, true);
      if (fila.url) await repo.cambiar(db, id, sesionId, actor.id, fila.url, null);
    }),
  };
}

export type GrabacionesService = ReturnType<typeof crearGrabacionesService>;
