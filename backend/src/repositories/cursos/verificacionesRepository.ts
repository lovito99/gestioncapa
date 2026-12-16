import { pool, type Consultor } from "../../shared/database.js";
import type { EstadoRevision, ResultadoPadron, SolicitudVerificacion } from "../../entities/cursos/curso.js";

export function verificaciones(conexion: Consultor) {
  return {
    async estado(cursoId: string, usuarioId: number) {
      return (await conexion.query<{ estado: EstadoRevision }>(`select estado from "verificacionesInscripcion"
        where "cursoId"=$1 and "usuarioId"=$2 and estado is not null order by id desc limit 1`,
      [cursoId, usuarioId])).rows[0]?.estado;
    },

    async registrar(datos: SolicitudVerificacion, resultado: ResultadoPadron, revisorId?: number) {
      const pendiente = resultado === "NO_DISPONIBLE" && revisorId === undefined;
      await conexion.query(`insert into "verificacionesInscripcion"
        ("cursoId","usuarioId","versionCobro","tipoPrecio",resultado,"revisorId",estado,"admiteExternos")
        values ($1,$2,$3,$4,$5,$6,$7,$8)`, [datos.cursoId, datos.usuarioId, datos.versionCobro, datos.tipoPrecio,
        resultado, revisorId, pendiente ? "PENDIENTE" : null, datos.admiteExternos]);
    },

    async bloquear(cursoId: string, id: string) {
      return (await conexion.query<SolicitudVerificacion>(`select "cursoId"::text, "usuarioId"::float8, "versionCobro", "tipoPrecio", "admiteExternos"
        from "verificacionesInscripcion" where "cursoId"=$1 and id=$2 and estado='PENDIENTE' for update`, [cursoId, id])).rows[0];
    },

    async resolver(id: string, estado: Exclude<EstadoRevision, "PENDIENTE">) {
      await conexion.query('update "verificacionesInscripcion" set estado=$2 where id=$1', [id, estado]);
    }
  };
}

export async function pendientesDeCurso(cursoId: string, desde: string) {
  return (await pool.query<{ id: string; nombre: string; fecha: Date }>(`
    select v.id::text, u.name as nombre, v.fecha from "verificacionesInscripcion" v join users u on u.id=v."usuarioId"
    where v."cursoId"=$1 and v.estado='PENDIENTE' and v.id>$2 order by v.id limit 21`, [cursoId, desde])).rows;
}
