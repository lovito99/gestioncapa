import type { PoolClient } from 'pg';
import type { Aviso, TipoAvisoCurso } from '../../entities/notificaciones/aviso.js';
import { pool } from '../../shared/database.js';

/** La transacción del evento es también la del aviso. No se copian datos personales ni de pago. */
export async function registrarAviso(cliente: PoolClient, evento: {
  usuarioId: number | string; cursoId: string; tipo: TipoAvisoCurso; eventoId: string;
}) {
  await cliente.query(`insert into "avisosUsuario" ("usuarioId","cursoId",tipo,"eventoId")
    values ($1,$2,$3,$4) on conflict ("usuarioId",tipo,"eventoId") do nothing`,
  [evento.usuarioId, evento.cursoId, evento.tipo, evento.eventoId]);
}

export const avisosRepository = {
  async listar(usuarioId: number, antesDe: string | undefined, limite: number) {
    // El contador y la página se leen en la misma consulta, incluso si el cursor ya no tiene filas.
    const resultado = await pool.query<{ items: Aviso[]; noLeidas: number }>(`
      with pagina as (
        select a.id::text, a.tipo, coalesce(s.nombre,c.titulo) as nombre, a."cursoId"::text,
          a."claseId"::text, a."creadoEn", a."leidoEn"
        from "avisosUsuario" a
        left join cursos c on c.id=a."cursoId" left join classes s on s.id=a."claseId"
        where a."usuarioId"=$1 and ($2::bigint is null or a.id<$2)
        order by a.id desc limit $3
      )
      select coalesce((select json_agg(p order by p.id::bigint desc) from pagina p),'[]') as items,
        (select count(*)::int from "avisosUsuario" where "usuarioId"=$1 and "leidoEn" is null) as "noLeidas"`,
    [usuarioId, antesDe ?? null, limite]);
    return resultado.rows[0]!;
  },

  async leer(usuarioId: number, id: string) {
    const resultado = await pool.query<{ leidoEn: string }>(`update "avisosUsuario"
      set "leidoEn"=coalesce("leidoEn", clock_timestamp())
      where "usuarioId"=$1 and id=$2 returning to_json("leidoEn") as "leidoEn"`, [usuarioId, id]);
    return resultado.rows[0];
  },
};
