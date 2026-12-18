import type { EstadoAsistencia } from "../../entities/asistencia/asistenciaSesion.js";
import { pool, type Consultor } from "../../shared/database.js";
import { conTransaccion } from "../../shared/transaccion.js";

type Cabecera = { curso: string; fecha: Date; descarga: string };
type Persona = { nombre: string; dni: string | null };
type Marca = { estado: EstadoAsistencia; corregida: boolean };
type Registro = Persona & Marca & {
  hora: string | null;
  origen: "QR" | "QR_PUERTA" | "DNI" | "VIRTUAL" | "MANUAL" | null;
};
type FilaCurso = Persona & { marcas: Marca[]; presentes: number; computables: number };

const fechaDescarga = `now() as fecha, to_char(now() at time zone 'America/Lima','DD/MM/YYYY HH24:MI:SS') as descarga`;
const horario = `to_char(s.fecha,'DD/MM/YYYY') || ' ' || to_char(s.hora_inicio,'HH24:MI')`;

async function leerSesion(db: Consultor, id: string, instructor: number | null) {
  const cabecera = (await db.query<Cabecera & { sesion: string }>(`
    select coalesce(c.titulo,'Sesión independiente') as curso, s.nombre || ' · ' || ${horario} as sesion, ${fechaDescarga}
    from classes s left join cursos c on c.id=s.curso_id
    where s.id=$1 and ($2::bigint is null or s.instructor_id=$2)`, [id, instructor])).rows[0];
  if (!cabecera) return null;

  // Una corrección de una marca automática conserva la hora y el medio de la evidencia.
  const filas = (await db.query<Registro>(`
    select u.name as nombre,u.dni,a.estado,a.corregida,
      to_char(coalesce(original.timestamp_lima,d.fecha at time zone 'America/Lima'),'HH24:MI:SS') as hora,
      coalesce(original.origen,case when d.id is not null then 'MANUAL' end) as origen
    from classes s join "estadoAsistencia" a on a."claseId"=s.id join users u on u.id=a."usuarioId"
    left join "cambiosAsistencia" d on d.id=a."cambioId"
    left join attendances original on original.class_id=s.id and original.user_id=u.id and s."modoAsistencia"='AUTOMATICA'
    where s.id=$1 and s.estado='PROGRAMADA' and (s.curso_id is null or "tieneAccesoCurso"(s.curso_id,u.id))
    order by u.name,u.id`, [id])).rows;
  return { tipo: "sesion" as const, ...cabecera, filas };
}

async function leerCurso(db: Consultor, id: string, instructor: number | null) {
  const cabecera = (await db.query<Cabecera>(`select titulo as curso, ${fechaDescarga}
    from cursos where id=$1 and ($2::bigint is null or instructor_id=$2)`, [id, instructor])).rows[0];
  if (!cabecera) return null;

  const sesiones = (await db.query<{ id: string; nombre: string; fecha: string }>(`
    select s.id, ${horario} || ' · ' || s.nombre as nombre, to_char(s.fecha,'DD/MM/YYYY') as fecha
    from classes s where s.curso_id=$1 and s.estado='PROGRAMADA' order by s.fecha,s.hora_inicio,s.id`, [id])).rows;
  // Cada inscrito ocupa una fila, incluso si su matrícula no está en todas las sesiones.
  const filas = sesiones.length ? (await db.query<FilaCurso>(`
    select u.name as nombre,u.dni,
      json_agg(json_build_object('estado',coalesce(a.estado,'AUSENTE'),'corregida',coalesce(a.corregida,false))
        order by s.orden) as marcas,
      count(*) filter (where a.estado='PRESENTE')::int as presentes,
      count(*) filter (where f."claseId" is null)::int as computables
    from inscripciones_curso i join users u on u.id=i.usuario_id
    cross join unnest($2::bigint[]) with ordinality s(id,orden)
    left join "estadoAsistencia" a on a."claseId"=s.id and a."usuarioId"=u.id
    left join "faltasExcluidas" f on f."claseId"=s.id and f."usuarioId"=u.id
    where i.curso_id=$1 and "tieneAccesoCurso"(i.curso_id,u.id)
    group by u.id order by u.name,u.id`, [id, sesiones.map(s => s.id)])).rows : [];
  return { tipo: "curso" as const, ...cabecera, sesiones, filas };
}

export const planillaAsistenciaRepository = {
  leer(id: string, porCurso: boolean, instructor: number | null) {
    return conTransaccion(pool, async db => {
      await db.query("set transaction isolation level repeatable read read only");
      return porCurso ? leerCurso(db, id, instructor) : leerSesion(db, id, instructor);
    });
  },
  async auditar(usuario: number, fecha: Date, archivo: string) {
    await pool.query('insert into "descargasAsistencia" ("usuarioId",fecha,archivo) values ($1,$2,$3)', [usuario, fecha, archivo]);
  }
};
