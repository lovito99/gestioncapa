import { pool, type Consultor } from '../../shared/database.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { puedeAccederContenido } from './accesoCursoRepository.js';

type Curso = { curso: string; disponibles: boolean; disponiblesHasta: string | null; venceEn: Date | null };
type Fila = {
  sesionId: string; sesion: string; fecha: string; dictada: boolean; instructorId: string;
  url: string | null; duracionSegundos: number | null; verificada: boolean;
};
type Video = { url: string; youtubeId: string | null; segundos: number | null };

const vencimiento = `(("cerradoEn" at time zone 'America/Lima') + interval '3 months') at time zone 'America/Lima'`;

export const grabacionesRepository = {
  transaccion<T>(operacion: (db: Consultor) => Promise<T>) {
    return conTransaccion(pool, operacion);
  },
  async acceso(db: Consultor, cursoId: string, actor: { id: number; role: string }) {
    if (await puedeAccederContenido(cursoId, actor, db)) return true;
    if (actor.role !== 'instructor') return false;
    const asignada = await db.query(`select 1 from classes
      where curso_id=$1 and instructor_id=$2 and estado='PROGRAMADA' limit 1`, [cursoId, actor.id]);
    return asignada.rowCount === 1;
  },

  async curso(db: Consultor, id: string) {
    return (await db.query<Curso>(`
      select titulo as curso, limite as "venceEn", to_char(limite at time zone 'America/Lima','YYYY-MM-DD') as "disponiblesHasta",
        (estado <> 'CERRADO' or limite > statement_timestamp()) is true as disponibles
      from (select titulo, estado, case when estado='CERRADO' then ${vencimiento} end as limite
        from cursos where id=$1 and modalidad <> 'GRABADO' and estado in ('PUBLICADO','CERRADO')
        and "estadoConvocatoria" in ('PENDIENTE','CONFIRMADA') for share) c`, [id])).rows[0];
  },

  async sesiones(db: Consultor, cursoId: string, sesionId?: string) {
    return (await db.query<Fila>(`
      with ordenadas as (
        select id, instructor_id, nombre, fecha, hora_fin, row_number() over (order by fecha,hora_inicio,id) as numero
        from classes where curso_id=$1 and estado='PROGRAMADA'
      )
      select s.id::text as "sesionId", s.instructor_id::text as "instructorId",
        'Sesión ' || s.numero || ' · ' || s.nombre as sesion, to_char(s.fecha,'YYYY-MM-DD') as fecha,
        s.fecha+s.hora_fin <= (statement_timestamp() at time zone 'America/Lima') as dictada,
        g.url, g."youtubeId" is null or (g."verificadoEn" > statement_timestamp()-interval '30 days'
          and g."duracionSegundos" is not null) as verificada,
        g."duracionSegundos"
      from ordenadas s left join "grabacionesSesion" g on g."sesionId"=s.id
      where $2::bigint is null or s.id=$2 order by s.numero`, [cursoId, sesionId ?? null])).rows;
  },

  async bloquear(db: Consultor, cursoId: string, sesionId: string) {
    await db.query('select id from classes where curso_id=$1 and id=$2 for update', [cursoId, sesionId]);
  },

  async cambiar(db: Consultor, cursoId: string, sesionId: string, autor: number, anterior: string | null, video: Video | null) {
    if (video) {
      await db.query(`insert into "grabacionesSesion" ("sesionId",url,"youtubeId","duracionSegundos","verificadoEn")
        values ($1,$2,$3,$4,case when $3::varchar is not null then clock_timestamp() end)
        on conflict ("sesionId") do update set url=excluded.url,"youtubeId"=excluded."youtubeId",
          "duracionSegundos"=excluded."duracionSegundos","verificadoEn"=excluded."verificadoEn"`,
      [sesionId, video.url, video.youtubeId, video.segundos]);
    } else {
      await db.query('delete from "grabacionesSesion" where "sesionId"=$1', [sesionId]);
    }
    if (anterior === (video?.url ?? null)) return;
    const accion = !video ? 'QUITAR' : anterior ? 'REEMPLAZAR' : 'PUBLICAR';
    const evento = await db.query<{ id: string }>(`insert into "cambiosGrabacion" ("cursoId","sesionId","autorId",accion)
      values ($1,$2,$3,$4) returning id`, [cursoId, sesionId, autor, accion]);
    if (accion === 'PUBLICAR') {
      await db.query(`insert into "avisosUsuario" ("usuarioId","cursoId","claseId",tipo,"eventoId")
        select i.usuario_id,i.curso_id,$2,'grabacion',$3 from inscripciones_curso i
        where i.curso_id=$1 and "tieneAccesoCurso"(i.curso_id,i.usuario_id)`, [cursoId, sesionId, evento.rows[0]!.id]);
    }
  },
};
