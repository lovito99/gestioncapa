import { pool, type Consultor } from '../../shared/database.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';

export async function consultarPrevio(id: string) {
  const { rows } = await pool.query<{ previoId: string | null; disponibles: { id: string; titulo: string }[] }>(`
    select p."previoId"::text, array(
      select json_build_object('id',a.id::text,'titulo',a.titulo)
      from cursos a where a.id<>c.id and a.estado in ('PUBLICADO','CERRADO') order by a.titulo,a.id
    ) as disponibles
    from cursos c left join "previosCurso" p on p."cursoId"=c.id where c.id=$1`, [id]);
  if (!rows[0]) throw new ErrorAplicacion(404, 'CURSO_NO_EXISTE', 'El curso no existe.');
  return rows[0];
}

// Ambas vías de edición toman el mismo bloqueo antes del curso y de recorrer la cadena.
export async function bloquearCadena(cliente: Consultor) {
  await cliente.query('select pg_advisory_xact_lock(44, 155)');
}

export async function guardarPrevio(cliente: Consultor, id: string, previoId: string | null, instructor?: number) {
  if (!previoId) {
    await cliente.query('delete from "previosCurso" where "cursoId"=$1', [id]);
    return;
  }
  const valido = await cliente.query(`with recursive anteriores(id) as (
    select $2::bigint union select p."previoId" from "previosCurso" p join anteriores a on a.id=p."cursoId"
  ) select 1 from cursos where id=$2 and estado in ('PUBLICADO','CERRADO')
    and ($3::bigint is null or instructor_id=$3) and not exists(select 1 from anteriores where id=$1)`,
  [id, previoId, instructor ?? null]);
  if (!valido.rowCount) throw new ErrorAplicacion(422, 'CURSO_PREVIO_INVALIDO',
    'Selecciona un curso previo disponible que no forme un ciclo.');
  await cliente.query(`insert into "previosCurso" ("cursoId","previoId",administrado) values ($1,$2,$3)
    on conflict ("cursoId") do update set "previoId"=excluded."previoId",administrado=excluded.administrado`,
  [id, previoId, instructor === undefined]);
}

export function asignarPrevio(id: string, previoId: string | null) {
  return conTransaccion(pool, async cliente => {
    await bloquearCadena(cliente);
    const { rows } = await cliente.query<{ estado: string }>('select estado from cursos where id=$1 for update', [id]);
    if (!rows[0]) throw new ErrorAplicacion(404, 'CURSO_NO_EXISTE', 'El curso no existe.');
    if (rows[0].estado === 'CERRADO') throw new ErrorAplicacion(409, 'CURSO_CERRADO', 'El curso está cerrado y conserva su curso previo.');
    await guardarPrevio(cliente, id, previoId);
    return { previoId };
  });
}
