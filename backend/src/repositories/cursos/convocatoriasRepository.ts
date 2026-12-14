import type { PoolClient } from 'pg';
import { pool } from '../../shared/database.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';
import { sincronizarSalaSesion } from '../reuniones/reunionesRepository.js';

type Estado = 'PENDIENTE' | 'CONFIRMADA' | 'POSTERGADA' | 'CANCELADA';
type Decision = Exclude<Estado, 'PENDIENTE'>;
type Configuracion = { cupoMinimo: number | null; fechaCorte: string | null; version: number };
type OpcionesPago = { opcion: 'DEVOLUCION'; destinoId?: never } | { opcion: 'TRASLADO'; destinoId: string };
type RespuestaPago = { estado: 'ATENDIDA' | 'RECHAZADA'; resolucion: string };
type Convocatoria = {
  id: string; titulo: string; estado: string; modalidad: string; cupos: number; cupoMinimo: number | null;
  fechaCorte: string | null; corteSugerido: string | null; corteEfectivo: string | null;
  estadoConvocatoria: Estado; versionConvocatoria: number; alerta: boolean; confirmados: number;
  motivo: string | null; primeraSesion: string | null; iniciada: boolean;
};

const error = (estado: number, codigo: string, mensaje: string) => new ErrorAplicacion(estado, codigo, mensaje);
const hoy = `(now() at time zone 'America/Lima')::date`;
const corte = `coalesce(c."fechaCorte",coalesce(s.primera,c.fecha_inicio)-3)`;
const confirmados = `(select count(*)::int from inscripciones_curso i
  where i.curso_id=c.id and "tieneAccesoCurso"(c.id,i.usuario_id))`;
const sesiones = `left join lateral (select min(fecha) as primera,min(fecha+hora_inicio) as "primerInicio"
  from classes where curso_id=c.id and estado='PROGRAMADA') s on true`;
const pagoConfirmado = `exists(select 1 from "obligacionesPago" p where p."cursoId"=c.id and p."usuarioId"=u.id and p.estado='PAGADO')`;
const destinatarios = `u.active and u.role='agremiado' and (exists(
  select 1 from inscripciones_curso i where i.curso_id=c.id and i.usuario_id=u.id and i.estado<>'CANCELADA'
) or ${pagoConfirmado})`;

async function leer(cliente: Pick<PoolClient, 'query'>, id: string) {
  return (await cliente.query<Convocatoria>(`select c.id::text,c.titulo,c.estado,c.modalidad,c.cupos,c."cupoMinimo",
    to_char(c."fechaCorte",'YYYY-MM-DD') as "fechaCorte",to_char(coalesce(s.primera,c.fecha_inicio)-3,'YYYY-MM-DD') as "corteSugerido",
    to_char(${corte},'YYYY-MM-DD') as "corteEfectivo",to_char(s.primera,'YYYY-MM-DD') as "primeraSesion",
    coalesce(s."primerInicio" <= (now() at time zone 'America/Lima'),false) as iniciada,
    c."estadoConvocatoria",c."versionConvocatoria",c."alertadaEn" is not null as alerta,${confirmados} as confirmados,
    (select motivo from "decisionesConvocatoria" d where d."cursoId"=c.id order by d."creadaEn" desc limit 1) as motivo
    from cursos c ${sesiones} where c.id=$1`, [id])).rows[0];
}

export async function obtenerConvocatoria(id: string) {
  const curso = await leer(pool, id);
  if (!curso) throw error(404, 'CURSO_NO_EXISTE', 'El curso no existe.');
  return curso;
}

async function bloquear(cliente: PoolClient, id: string, version: number) {
  await cliente.query('select id from cursos where id=$1 for update', [id]);
  const curso = await leer(cliente, id);
  if (!curso) throw error(404, 'CURSO_NO_EXISTE', 'El curso no existe.');
  if (curso.versionConvocatoria !== version) throw error(409, 'CONVOCATORIA_ACTUALIZADA', 'Otra persona actualizó la convocatoria. Vuelve a cargarla.');
  if (curso.estado === 'CERRADO' || curso.estadoConvocatoria === 'CANCELADA' || curso.modalidad === 'GRABADO') {
    throw error(409, 'CONVOCATORIA_NO_DISPONIBLE', 'La convocatoria de este curso está cerrada o no aplica a su modalidad.');
  }
  return curso;
}

export function configurarConvocatoria(id: string, entrada: Configuracion) {
  return conTransaccion(pool, async cliente => {
    const curso = await bloquear(cliente, id, entrada.version);
    if (entrada.cupoMinimo !== null && entrada.cupoMinimo > curso.cupos) throw error(422, 'CUPO_MINIMO_INVALIDO', 'El mínimo supera el total de cupos.');
    if (entrada.fechaCorte && curso.primeraSesion && entrada.fechaCorte >= curso.primeraSesion) {
      throw error(422, 'FECHA_CORTE_INVALIDA', 'El corte debe ser anterior a la primera sesión.');
    }
    await cliente.query(`update cursos set "cupoMinimo"=$2::int,"fechaCorte"=$3::date,
      "alertadaEn"=case when "cupoMinimo" is distinct from $2::int or "fechaCorte" is distinct from $3::date then null else "alertadaEn" end,
      "versionConvocatoria"="versionConvocatoria"+1 where id=$1`, [id, entrada.cupoMinimo, entrada.fechaCorte]);
    return (await leer(cliente, id))!;
  });
}

async function aviso(cliente: PoolClient, id: string, tipo: 'CUPO_MINIMO' | 'CURSO_POSTERGADO' | 'CURSO_CANCELADO' | 'CURSO_CONFIRMADO',
  evento: string, detalles: string[]) {
  await cliente.query(`insert into "notificacionesCorreo" (tipo,"eventoId","cursoId","usuarioId",destinatario,datos)
    select $2,$3,c.id,u.id,u.email,jsonb_build_object('nombre',u.name,'curso',c.titulo,'cursoId',c.id::text,'detalles',$4::jsonb)
    from cursos c cross join users u where c.id=$1 and ${tipo === 'CUPO_MINIMO' ? "u.active and u.role='admin'" : `(${destinatarios})`}
    on conflict (tipo,"eventoId","usuarioId") do nothing`, [id, tipo, evento, JSON.stringify(detalles)]);
}

export function revisarCuposMinimos() {
  return conTransaccion(pool, async cliente => {
    const listos = (await cliente.query<{ id: string; confirmados: number; cupoMinimo: number }>(`
      select c.id::text,c."cupoMinimo",${confirmados} as confirmados from cursos c ${sesiones}
      where c.estado='PUBLICADO' and c."estadoConvocatoria"='PENDIENTE' and c."cupoMinimo" is not null
        and c."alertadaEn" is null and ${corte} <= ${hoy} and ${confirmados} < c."cupoMinimo"
      order by ${corte},c.id limit 30 for update of c skip locked`)).rows;
    for (const fila of listos) {
      // Relee las inscripciones después de obtener el bloqueo de la convocatoria.
      const curso = (await leer(cliente, fila.id))!;
      if (curso.confirmados >= fila.cupoMinimo) continue;
      const marca = (await cliente.query<{ evento: string }>(`update cursos set "alertadaEn"=clock_timestamp() where id=$1
        returning id::text||':'||extract(epoch from "alertadaEn")::text as evento`, [fila.id])).rows[0]!;
      await aviso(cliente, fila.id, 'CUPO_MINIMO', marca.evento,
        [`Al corte hay ${curso.confirmados} inscripciones confirmadas de ${fila.cupoMinimo} requeridas. Revisa si confirmas, postergas o cancelas el curso.`]);
    }
    return listos.length;
  });
}

export function decidirConvocatoria(id: string, actor: number, version: number, decision: Decision, motivo: string | null) {
  return conTransaccion(pool, async cliente => {
    const curso = await bloquear(cliente, id, version);
    if (curso.estado !== 'PUBLICADO' || curso.iniciada) throw error(409, 'CONVOCATORIA_NO_DISPONIBLE', 'Decide la convocatoria publicada antes de que empiece el curso.');
    if (curso.estadoConvocatoria === decision) return curso;
    if (decision === 'CONFIRMADA' && !curso.primeraSesion) throw error(409, 'FALTAN_SESIONES', 'Programa la primera sesión antes de confirmar.');
    const registro = (await cliente.query<{ id: string }>(`insert into "decisionesConvocatoria"("cursoId","actorId",estado,motivo)
      values($1,$2,$3,$4) returning id::text`, [id, actor, decision, motivo])).rows[0]!;
    if (decision !== 'CONFIRMADA') {
      const salas = await cliente.query<{ estado: string }>(`select r.estado from reuniones r join classes s on s.id=r."claseIdentificador"
        where s.curso_id=$1 and s.estado='PROGRAMADA' and r.estado in ('programada','iniciada') order by r.identificador for update of r`, [id]);
      if (salas.rows.some(sala => sala.estado === 'iniciada')) throw error(409, 'SESION_INICIADA', 'Finaliza la sesión iniciada antes de decidir la convocatoria.');
      const anuladas = (await cliente.query<{ id: string }>(`update classes set estado='CANCELADA',updated_at=now()
        where curso_id=$1 and estado='PROGRAMADA' returning id::text`, [id])).rows;
      for (const sesion of anuladas) await sincronizarSalaSesion(cliente, sesion.id, actor);
    }
    const reinicia = decision === 'CONFIRMADA' && curso.estadoConvocatoria === 'POSTERGADA';
    await cliente.query(`update cursos set "estadoConvocatoria"=$2::varchar,"versionConvocatoria"="versionConvocatoria"+1,
      "alertadaEn"=null,"fechaCorte"=case when $2::varchar='POSTERGADA' then null else "fechaCorte" end,
      fecha_inicio=case when $2::varchar='POSTERGADA' then null when $3::boolean then $4::date else fecha_inicio end,
      fecha_fin=case when $2::varchar='POSTERGADA' then null when $3::boolean then (select max(fecha) from classes where curso_id=$1 and estado='PROGRAMADA') else fecha_fin end
      where id=$1`, [id, decision, reinicia, curso.primeraSesion]);
    if (decision === 'POSTERGADA') await aviso(cliente, id, 'CURSO_POSTERGADO', registro.id, [`Motivo: ${motivo}`, 'Las fechas anteriores quedan suspendidas. Te avisaremos al confirmar el nuevo horario.']);
    if (reinicia) await aviso(cliente, id, 'CURSO_CONFIRMADO', registro.id, ['La convocatoria está confirmada. Consulta las nuevas sesiones en el curso.']);
    if (decision === 'CANCELADA') {
      await aviso(cliente, id, 'CURSO_CANCELADO', registro.id, [`Motivo: ${motivo}`, 'Si tienes un pago confirmado, abre el curso para solicitar su traslado o devolución.']);
      await cliente.query(`update "intentosInscripcion" set estado='CANCELADA',"canceladoEn"=now()
        where "cursoId"=$1 and estado in ('EN_CURSO','PENDIENTE_PAGO')`, [id]);
      await cliente.query(`update inscripciones_curso set estado='CANCELADA' where curso_id=$1 and estado in ('EN_CURSO','PENDIENTE_PAGO')`, [id]);
    }
    return (await leer(cliente, id))!;
  });
}

const destinoDisponible = `c.id<>$1 and c.estado='PUBLICADO' and c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA')
  and c.costo>0 and (c.fecha_fin is null or c.fecha_fin>=${hoy})`;

export async function opcionesDeCurso(id: string, usuario: number) {
  const curso = (await pool.query<{ estadoConvocatoria: Estado; motivo: string | null }>(`select c."estadoConvocatoria",
    (select motivo from "decisionesConvocatoria" d where d."cursoId"=c.id order by d."creadaEn" desc limit 1) as motivo
    from cursos c join users u on u.id=$2 where c.id=$1 and u.active and u.role='agremiado' and (
      exists(select 1 from inscripciones_curso i where i.curso_id=c.id and i.usuario_id=u.id) or ${pagoConfirmado}
    )`, [id, usuario])).rows[0];
  if (!curso) throw error(404, 'INSCRIPCION_NO_EXISTE', 'No encontramos esta inscripción.');
  if (curso.estadoConvocatoria !== 'CANCELADA') return { ...curso, pagos: [], destinos: [] };
  const pagos = (await pool.query(`select p.id::text,p.concepto,p."importeCentimos"::float8,
    case when s."pagoId" is null then null else jsonb_build_object('opcion',s.opcion,'estado',s.estado,'destino',c.titulo,'resolucion',s.resolucion) end as solicitud
    from "obligacionesPago" p left join "solicitudesPagoCancelado" s on s."pagoId"=p.id left join cursos c on c.id=s."destinoId"
    where p."cursoId"=$1 and p."usuarioId"=$2 and p.estado='PAGADO' order by p.id`, [id, usuario])).rows;
  const destinos = pagos.length ? (await pool.query(`select c.id::text,c.titulo from cursos c where ${destinoDisponible} order by c.titulo,c.id`, [id])).rows : [];
  return { ...curso, pagos, destinos };
}

export async function registrarOpcionPago(pagoId: string, usuario: number, datos: OpcionesPago) {
  return conTransaccion(pool, async cliente => {
    const pago = (await cliente.query<{ cursoId: string }>(`select p."cursoId"::text from "obligacionesPago" p join cursos c on c.id=p."cursoId"
      where p.id=$1 and p."usuarioId"=$2 and p.estado='PAGADO' and c."estadoConvocatoria"='CANCELADA' for update of p`, [pagoId, usuario])).rows[0];
    if (!pago) throw error(404, 'PAGO_NO_DISPONIBLE', 'El pago no está disponible para solicitar una opción.');
    const destinoId = datos.destinoId ?? null;
    const existente = (await cliente.query<{ opcion: string; destinoId: string | null; estado: string }>(`select opcion,"destinoId"::text,estado
      from "solicitudesPagoCancelado" where "pagoId"=$1 for update`, [pagoId])).rows[0];
    if (existente?.opcion === datos.opcion && existente.destinoId === destinoId) return { estado: existente.estado };
    if (existente) throw error(409, 'OPCION_YA_REGISTRADA', 'Ya elegiste una opción para este pago. Consulta el estado de la solicitud.');
    if (destinoId && !(await cliente.query(`select 1 from cursos c where ${destinoDisponible} and c.id=$2`, [pago.cursoId, destinoId])).rowCount) {
      throw error(422, 'DESTINO_NO_DISPONIBLE', 'Selecciona otro curso publicado que admita traslado.');
    }
    await cliente.query(`insert into "solicitudesPagoCancelado"("pagoId",opcion,"destinoId") values($1,$2,$3)`, [pagoId, datos.opcion, destinoId]);
    return { estado: 'PENDIENTE' };
  });
}

export async function bandejaConvocatorias() {
  const [avisos, solicitudes] = await Promise.all([
    pool.query(`select id::text,titulo,"cupoMinimo" from cursos where estado='PUBLICADO' and "estadoConvocatoria"='PENDIENTE'
      and "alertadaEn" is not null order by "alertadaEn" desc,id limit 100`),
    pool.query(`select s."pagoId"::text,s.opcion,s.estado,s.resolucion,u.name as agremiado,c.titulo as curso,d.titulo as destino,p."importeCentimos"::float8
      from "solicitudesPagoCancelado" s join "obligacionesPago" p on p.id=s."pagoId" join cursos c on c.id=p."cursoId"
      join users u on u.id=p."usuarioId" left join cursos d on d.id=s."destinoId"
      order by (s.estado='PENDIENTE') desc,s."creadaEn" desc limit 100`),
  ]);
  return { avisos: avisos.rows, solicitudes: solicitudes.rows };
}

export async function resolverOpcionPago(pagoId: string, actor: number, datos: RespuestaPago) {
  const resultado = await pool.query(`update "solicitudesPagoCancelado" set estado=$2,resolucion=$3,"resueltaPor"=$4,"resueltaEn"=now()
    where "pagoId"=$1 and estado='PENDIENTE' returning estado`, [pagoId, datos.estado, datos.resolucion, actor]);
  if (!resultado.rowCount) throw error(409, 'SOLICITUD_NO_PENDIENTE', 'La solicitud ya se atendió o no existe.');
  return resultado.rows[0];
}
