import type { PoolClient } from 'pg';
import { pool } from '../../shared/database.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';
import { conTransaccion } from '../../shared/transaccion.js';

export async function opciones() {
  const { rows } = await pool.query<{ categorias: string[]; etiquetas: string[] }>(`
    select array(select nombre from "categoriasCurso" order by nombre) as categorias,
           array(select nombre from "etiquetasCatalogo" order by nombre) as etiquetas`);
  return rows[0]!;
}

export async function crear(tipo: 'categorias' | 'etiquetas', nombre: string) {
  const tabla = tipo === 'categorias' ? '"categoriasCurso"' : '"etiquetasCatalogo"';
  return (await pool.query(`insert into ${tabla} (nombre) values ($1) on conflict do nothing`, [nombre])).rowCount;
}

export async function eliminarCategoria(nombre: string) {
  return conTransaccion(pool, async cliente => {
    // La segunda consulta ve las asignaciones que terminaron mientras esperábamos el bloqueo.
    const categoria = await cliente.query('select 1 from "categoriasCurso" where nombre=$1 for update', [nombre]);
    if (!categoria.rowCount) return 'inexistente';
    const activos = await cliente.query("select 1 from cursos where lower(categoria)=lower($1) and estado<>'CERRADO' limit 1", [nombre]);
    if (activos.rowCount) return 'ocupada';
    await cliente.query('delete from "categoriasCurso" where nombre=$1', [nombre]);
    return 'eliminada';
  });
}

export async function reservarCategoria(cliente: PoolClient, nombre: string, permitirNueva = false) {
  // El alta anterior a HU-15 admitía texto libre.
  if (permitirNueva) await cliente.query('insert into "categoriasCurso" (nombre) values ($1) on conflict do nothing', [nombre]);
  const { rows } = await cliente.query<{ nombre: string }>(
    'select nombre from "categoriasCurso" where lower(nombre)=lower($1) for share', [nombre]);
  if (!rows[0]) throw new ErrorAplicacion(422, 'CATEGORIA_INVALIDA', 'Selecciona una categoría disponible.');
  return rows[0].nombre;
}

export async function asignarEtiquetas(cliente: PoolClient, cursoId: string, etiquetas: string[]) {
  if (!etiquetas.length) return;
  const resultado = await cliente.query(`insert into "etiquetasCurso" ("cursoId", etiqueta)
    select $1, nombre from "etiquetasCatalogo" where nombre=any($2::text[])`, [cursoId, etiquetas]);
  if (resultado.rowCount !== etiquetas.length) throw new ErrorAplicacion(422, 'ETIQUETA_INVALIDA', 'Selecciona etiquetas disponibles.');
}

export async function actualizar(id: string, datos: { categoria: string; etiquetas: string[] }) {
  return conTransaccion(pool, async cliente => {
    const categoria = await reservarCategoria(cliente, datos.categoria);
    const curso = await cliente.query("update cursos set categoria=$2 where id=$1 and estado<>'CERRADO'", [id, categoria]);
    if (!curso.rowCount) return false;
    await cliente.query('delete from "etiquetasCurso" where "cursoId"=$1', [id]);
    await asignarEtiquetas(cliente, id, datos.etiquetas);
    return true;
  });
}
