import { pool } from '../../shared/database.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';
import { requisitosFijos } from './requisitosCursoRepository.js';

// La fecha de referencia es la del alta, aunque la confirmación del pago sea posterior.
const faltas = `from inscripciones_curso i join "inscripcionesTardias" t on t."intentoId"=i."intentoId"
  join classes s on s.curso_id=i.curso_id and s.estado='PROGRAMADA'
  where i.curso_id=$1 and i.usuario_id=$2 and i.estado='EN_CURSO'
    and (s.fecha+s.hora_inicio) at time zone 'America/Lima' < t.fecha
    and exists(select 1 from "estadoAsistencia" a where a."claseId"=s.id and a."usuarioId"=i.usuario_id
      and a.estado='AUSENTE' and a."cambioId" is null)
    and not exists(select 1 from "justificacionesTardias" j where j."intentoId"=i."intentoId" and j."claseId"=s.id)`;

export async function faltasAnteriores(cursoId: string, persona: string) {
  return (await pool.query<{ id: string; nombre: string; fecha: string }>(`
    select s.id::text,s.nombre,to_char(s.fecha,'YYYY-MM-DD') as fecha ${faltas}
    order by s.fecha,s.hora_inicio`, [cursoId, persona])).rows;
}

export async function justificar(cursoId: string, autor: { id: number; role: string }, ip: string,
  datos: { agremiadoId: string; claseId: string; motivo: string }) {
  return conTransaccion(pool, async cliente => {
    const curso = (await cliente.query(`select instructor_id::text as instructor from cursos where id=$1 for update`, [cursoId])).rows[0];
    if (!curso || (autor.role !== 'admin' && curso.instructor !== String(autor.id))) {
      throw new ErrorAplicacion(403, 'SIN_PERMISO', 'Solo el instructor asignado o el administrador puede justificar la falta.');
    }
    if (await requisitosFijos(cliente, cursoId)) throw new ErrorAplicacion(409, 'ASISTENCIA_BLOQUEADA', 'El curso ya fue evaluado.');
    const falta = (await cliente.query(`select i."intentoId",s.instructor_id::text as docente,
      "plazoAsistenciaVencido"(s.fecha,s.hora_fin) as vencida
      ${faltas} and s.id=$3 for update of s,i`, [cursoId, datos.agremiadoId, datos.claseId])).rows[0];
    if (!falta) throw new ErrorAplicacion(409, 'SIN_FALTA', 'No hay una falta anterior pendiente de justificar.');
    if (autor.role !== 'admin' && falta.docente !== String(autor.id)) {
      throw new ErrorAplicacion(403, 'SIN_PERMISO', 'Esta sesión no está asignada a ti.');
    }
    if (autor.role !== 'admin' && falta.vencida) throw new ErrorAplicacion(409, 'ASISTENCIA_BLOQUEADA', 'Pasaron 48 horas. Solo el administrador puede justificar esta falta.');
    await cliente.query(`insert into "justificacionesTardias"("intentoId","claseId","autorId",ip,motivo)
      values($1,$2,$3,$4,$5)`, [falta.intentoId, datos.claseId, autor.id, ip, datos.motivo]);
    return { estado: 'JUSTIFICADA' };
  });
}
