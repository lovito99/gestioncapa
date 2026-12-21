import { pool } from '../../shared/database.js';
import { buscarConflicto, conInstructorBloqueado, esInstructorActivo, insertarClase, obtenerClase } from '../clases/clasesRepository.js';
import type { DatosClase } from '../../entities/clases/clase.js';
import type { SesionCurso } from '../../entities/cursos/curso.js';
import { recalcularModalidadCurso } from './modalidadCursoRepository.js';
import { sincronizarSalaSesion } from '../reuniones/reunionesRepository.js';


export async function listarSesiones(cursoId: string, usuarioId?: number) {
  // El acceso a la sala se decide una vez por curso: gestión, instructor asignado o acceso vigente al curso.
  return (await pool.query<SesionCurso>(`with acceso as (
    select exists(select 1 from cursos c join users v on v.id=$2 where c.id=$1 and v.active
      and (v.role='admin' or v.id=c.instructor_id or "tieneAccesoCurso"(c.id,v.id))) as permitido,
      exists(select 1 from users v where v.id=$2 and v.active and v.role='admin') as administra)
    select s.id::text,s.curso_id::text as "cursoId",s.nombre,
    to_char(s.fecha,'YYYY-MM-DD') as fecha,to_char(s.hora_inicio,'HH24:MI') as "horaInicio",
    to_char(s.hora_fin,'HH24:MI') as "horaFin",s.lugar,s.estado,s.modalidad,
    case when acceso.administra and s.modalidad <> 'VIRTUAL' then s."encargadoAsistenciaId"::text end as "encargadoId",
    case when acceso.permitido then s.modalidad <> 'VIRTUAL' and s."qrRotatorio" end as "qrRotatorio",
    case when acceso.permitido then (select jsonb_build_object('identificador',r.identificador,'estado',r.estado) from reuniones r
      where r."claseIdentificador"=s.id and r.estado in ('programada','iniciada') order by r."fechaCreacion" desc limit 1) end as reunion
    from classes s cross join acceso
    where s.curso_id=$1 order by s.fecha,s.hora_inicio,s.id`, [cursoId, usuarioId ?? null])).rows;
}

export async function programarSesion(cursoId: string, datos: DatosClase, actorId: number) {
  if (datos.encargadoId && !(await esInstructorActivo(Number(datos.encargadoId)))) {
    return { encargadoNoValido: true } as const;
  }
  return conInstructorBloqueado(datos.instructorId, async cliente => {
    const curso = await cliente.query<{ corteValido: boolean }>(`select c."fechaCorte" is null or c."fechaCorte" < $3::date as "corteValido"
      from cursos c join users u on u.id=c.instructor_id
      where c.id=$1 and c.estado<>'CERRADO' and c."estadoConvocatoria"<>'CANCELADA' and c.instructor_id=$2
      and u.active and u.role='instructor' for share of c`, [cursoId, datos.instructorId, datos.fecha]);
    if (!curso.rowCount) return { noDisponible: true } as const;
    if (!curso.rows[0]!.corteValido) return { corteInvalido: true } as const;
    const conflicto = await buscarConflicto(datos, cliente);
    if (conflicto) return { conflicto } as const;
    const id = await insertarClase(datos, cliente, cursoId);
    await cliente.query(`insert into enrollments(class_id,user_id) select $1,usuario_id from inscripciones_curso
      where curso_id=$2 and estado='EN_CURSO' and "tieneAccesoCurso"(curso_id,usuario_id) on conflict do nothing`,[id,cursoId]);
    // HU-36: el curso se reclasifica y la sesión virtual obtiene su sala (con los inscritos ya matriculados).
    await recalcularModalidadCurso(cliente, cursoId);
    await sincronizarSalaSesion(cliente, id, actorId);
    return { sesion: { ...await obtenerClase(Number(id), cliente), cursoId } } as const;
  });
}

/** Cuenta sesiones, no horas ni inscripciones. HU-20 debe comprobar además la nota. */
export async function asistenciaCurso(cursoId: string, usuarioId: number) {
  const fila = (await pool.query<{ totalSesiones: number; presentes: number; requisitoAsistencia: number }>(`select count(*)::int as "totalSesiones",
    coalesce((select porcentaje from "requisitosCurso" where "cursoId"=$1),80) as "requisitoAsistencia",
    count(a.id)::int as presentes from classes c
    left join "asistenciasEfectivas" a on a.class_id=c.id and a.user_id=$2
    where c.curso_id=$1 and c.estado='PROGRAMADA'
      and not exists(select 1 from "faltasExcluidas" f where f."claseId"=c.id and f."usuarioId"=$2)`, [cursoId, usuarioId])).rows[0]!;
  return { ...fila, porcentaje: fila.totalSesiones ? fila.presentes * 100 / fila.totalSesiones : 0,
    cumpleAsistencia: fila.totalSesiones > 0 && fila.presentes * 100 >= fila.totalSesiones * fila.requisitoAsistencia };
}
