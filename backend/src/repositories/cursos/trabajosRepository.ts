import { pool, type Consultor } from '../../shared/database.js';
import { conTransaccion } from '../../shared/transaccion.js';

export type ClienteTrabajo = Consultor;

type CursoTrabajo = {
  instructorId: string; estado: string; convocatoria: string; acceso: boolean;
  plazo: Date | null; notaMinima: number | null; vencido: boolean; ahora: Date;
};

export const trabajosRepository = {
  transaccion<T>(operacion: (cliente: Consultor) => Promise<T>) {
    return conTransaccion(pool, operacion);
  },

  async curso(cliente: Consultor, id: string, actor: number, escritura: boolean) {
    // El cierre y la configuración bloquean primero el curso. Leer la política después del bloqueo.
    await cliente.query(`select id from cursos where id=$1 for ${escritura ? 'update' : 'share'}`, [id]);
    return (await cliente.query<CursoTrabajo>(`
      select c.instructor_id::text as "instructorId", c.estado, c."estadoConvocatoria" as convocatoria,
        c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA') and "tieneAccesoCurso"(c.id,$2) as acceso,
        r."plazoTrabajo" as plazo, statement_timestamp() as ahora,
        r."notaMinimaTrabajo"::float8 as "notaMinima", statement_timestamp()>r."plazoTrabajo" as vencido
      from cursos c left join "requisitosCurso" r on r."cursoId"=c.id where c.id=$1`, [id, actor])).rows[0];
  },

  async listar(cliente: Consultor, id: string, titular: number | null) {
    return (await cliente.query<{
      usuarioId: string; nombre: string; entregadoEn: Date; calificadoEn: Date | null;
      nota: number | null; comentario: string | null; estado: 'ENTREGADO' | 'CALIFICADO';
    }>(`select t."usuarioId"::text, u.name as nombre, t."entregadoEn", t."calificadoEn",
        t.nota::float8, t.comentario, case when t.nota is null then 'ENTREGADO' else 'CALIFICADO' end as estado
      from "trabajosCurso" t join users u on u.id=t."usuarioId"
      where t."cursoId"=$1 and ($2::bigint is null or t."usuarioId"=$2)
      order by t."calificadoEn" nulls first, t."entregadoEn",t."usuarioId"`, [id, titular])).rows;
  },

  async entregar(cliente: Consultor, id: string, usuario: number, archivo: Buffer, entregadoEn: Date) {
    return (await cliente.query<{ entregadoEn: Date }>(`insert into "trabajosCurso" ("cursoId","usuarioId",archivo,"entregadoEn")
      values ($1,$2,$3,$4) on conflict do nothing returning "entregadoEn"`, [id, usuario, archivo, entregadoEn])).rows[0];
  },

  async archivo(cliente: Consultor, id: string, usuario: string) {
    return (await cliente.query<{ archivo: Buffer }>('select archivo from "trabajosCurso" where "cursoId"=$1 and "usuarioId"=$2',
      [id, usuario])).rows[0]?.archivo;
  },

  async calificar(cliente: Consultor, id: string, usuario: string, instructor: number, nota: number, comentario: string) {
    return (await cliente.query<{ calificadoEn: Date }>(`update "trabajosCurso" set nota=$3, comentario=$4, "instructorId"=$5, "calificadoEn"=clock_timestamp()
      where "cursoId"=$1 and "usuarioId"=$2 and nota is null returning "calificadoEn"`,
    [id, usuario, nota, comentario, instructor])).rows[0];
  },
};
