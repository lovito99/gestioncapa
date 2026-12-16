import { pool, type Consultor } from '../../shared/database.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { puedeAccederContenido } from './accesoCursoRepository.js';

export type ClienteForo = Consultor;

type Mensaje = {
  id: string; sesionId: string; autor: string; creadoEn: Date; texto: string;
  preguntaId: string | null; pregunta: string | null;
};

export const foroRepository = {
  transaccion<T>(operacion: (cliente: Consultor) => Promise<T>) {
    return conTransaccion(pool, operacion);
  },

  puedeAccederContenido,

  async sesion(cliente: Consultor, id: string) {
    return (await cliente.query<{ cursoId: string; abierta: boolean }>(`
      select c.id::text as "cursoId", s.estado='PROGRAMADA' and c.estado='PUBLICADO'
        and c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA') as abierta
      from classes s join cursos c on c.id=s.curso_id where s.id=$1 for share of c,s`, [id])).rows[0];
  },

  async listar(cliente: Consultor, id: string, limite: number, antesDe?: string) {
    return (await cliente.query<Mensaje>(`
      select m.id::text, m."sesionId"::text, u.name as autor, m."creadoEn", m.texto,
        m."preguntaId"::text, p.texto as pregunta
      from "mensajesForo" m join users u on u.id=m."autorId"
      left join "mensajesForo" p on p.id=m."preguntaId"
      where m."sesionId"=$1 and m.texto is not null and ($2::bigint is null or m.id<$2)
      order by m.id desc limit $3`, [id, antesDe, limite + 1])).rows;
  },

  async publicar(cliente: Consultor, id: string, autor: number, texto: string, preguntaId?: string) {
    if (preguntaId) {
      const pregunta = await cliente.query(`select id from "mensajesForo" where "sesionId"=$1 and id=$2
        and "preguntaId" is null and texto is not null for share`, [id, preguntaId]);
      if (!pregunta.rowCount) return null;
    }
    return (await cliente.query<{ id: string }>(`insert into "mensajesForo" ("sesionId","autorId",texto,"preguntaId")
      values ($1,$2,$3,$4) returning id::text`, [id, autor, texto, preguntaId])).rows[0];
  },

  async eliminar(id: string, mensajeId: string) {
    const resultado = await pool.query(`update "mensajesForo" set texto=null
      where "sesionId"=$1 and id=$2 and texto is not null`, [id, mensajeId]);
    return resultado.rowCount === 1;
  },
};
