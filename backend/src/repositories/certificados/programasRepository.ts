import type { PoolClient } from 'pg';
import type { DocumentoPrograma, ProgramaEntrada } from '../../entities/certificados/certificado.js';
import { pool } from '../../shared/database.js';

export async function listar() {
  return (await pool.query(`
    select p.id::text, p.nombre, p."horasMinimas"::float8,
      json_agg(c.titulo order by c.titulo,c.id) as cursos
    from programas p join "cursosPrograma" cp on cp."programaId"=p.id join cursos c on c.id=cp."cursoId"
    group by p.id order by p.id desc`)).rows;
}

export async function validarCursos(cliente: PoolClient, entrada: ProgramaEntrada) {
  // Impide que una emisión concurrente termine entre el alta y la evaluación del historial.
  const resultado = await cliente.query<{ cantidad: number; suficientes: boolean }>(`
    select count(*)::int as cantidad, sum(horas_lectivas::numeric) >= $2 as suficientes
    from (select horas_lectivas from cursos where id=any($1::bigint[]) and tipo_certificado='APROBACION'
          order by id for share) seleccion`, [entrada.cursos, entrada.horasMinimas]);
  return resultado.rows[0]!;
}

export async function insertar(cliente: PoolClient, entrada: ProgramaEntrada, actorId: number) {
  const programa = (await cliente.query<{ id: string }>(`
    insert into programas(nombre,"horasMinimas","creadorId") values($1,$2,$3)
    on conflict do nothing returning id::text`, [entrada.nombre, entrada.horasMinimas, actorId])).rows[0];
  if (programa) await cliente.query(`insert into "cursosPrograma"("programaId","cursoId")
    select $1,unnest($2::bigint[])`, [programa.id, entrada.cursos]);
  return programa;
}

export async function bloquearProgramas(cliente: PoolClient, cursoId: string) {
  // Tras esperar por otro curso del programa, la siguiente consulta verá su aprobación.
  return (await cliente.query<{ id: string }>(`
    select p.id::text from programas p join "cursosPrograma" cp on cp."programaId"=p.id
    where cp."cursoId"=$1 order by p.id for no key update of p`, [cursoId])).rows;
}

/** Una aprobación vigente por curso y titular, garantizada por certificadoActualPorColegiado.
 * Para el nombre se toma la emisión más reciente. Para el plazo rige la fecha original.
 * El cálculo es decimal y por fechas civiles, también al cruzar un 29 de febrero. */
export async function emitirElegibles(cliente: PoolClient, programaId: string, usuarioId?: string) {
  await cliente.query(`
    with obligatorios as (
      select c.id,c.fecha_inicio from "cursosPrograma" cp join cursos c on c.id=cp."cursoId"
      where cp."programaId"=$1
    ), aprobaciones as (
      select cert.usuario_id, c.id, cert.datos, cert.emitido_en,
        coalesce((cert.datos->>'fechaInicio')::date,c.fecha_inicio,(i.inscrito_en at time zone 'America/Lima')::date) as inicio,
        (select (min(original.emitido_en) at time zone 'America/Lima')::date from certificados_curso original
         where original.curso_id=c.id and original.usuario_id=cert.usuario_id and original.tipo='APROBACION') as fin,
        (cert.datos->>'horasLectivas')::numeric as horas, (cert.datos->>'nota')::numeric as nota
      from obligatorios c join certificados_curso cert on cert.curso_id=c.id
      join inscripciones_curso i on i.curso_id=c.id and i.usuario_id=cert.usuario_id
      where cert.estado='VALIDO' and cert.tipo='APROBACION' and ($2::bigint is null or cert.usuario_id=$2)
        and jsonb_typeof(cert.datos->'nombre')='string' and jsonb_typeof(cert.datos->'curso')='string'
        and jsonb_typeof(cert.datos->'nota')='number' and jsonb_typeof(cert.datos->'horasLectivas')='number'
    )
    insert into "certificadosPrograma"("programaId","usuarioId",codigo,datos)
    select p.id,a.usuario_id,'CPPP-P-'||upper(replace(gen_random_uuid()::text,'-','')),
      jsonb_build_object('tipo','PROGRAMA','demo',true,'curso',p.nombre,
        'nombre',(array_agg(a.datos->>'nombre' order by a.emitido_en desc,a.id desc))[1],
        'horasLectivas',sum(a.horas),'nota',round(avg(a.nota),2),
        'fechaInicio',min(a.inicio),'fechaFin',max(a.fin),
        'cursos',jsonb_agg(jsonb_build_object('titulo',a.datos->>'curso','horasLectivas',a.horas) order by a.inicio,a.id))
    from aprobaciones a join programas p on p.id=$1
    group by p.id,a.usuario_id
    having count(*)=(select count(*) from obligatorios) and sum(a.horas)>=p."horasMinimas"
      and bool_and(a.inicio<=a.fin and a.nota between 0 and 20 and a.horas>0)
      and max(a.fin)<=min(a.inicio)+interval '12 months'
    on conflict ("usuarioId","programaId") where estado='VALIDO' do nothing`, [programaId, usuarioId]);
}

export async function actualizarVigencia(cliente: PoolClient, programaId: string, usuarioId: string, nombre?: string) {
  await cliente.query(`
    with anterior as (
      update "certificadosPrograma" set estado=case when $3::text is null then 'ANULADO' else 'REEMPLAZADO' end,
        "reemplazadoPor"=case when $3::text is not null then 'CPPP-P-'||upper(replace(gen_random_uuid()::text,'-','')) end
      where "programaId"=$1 and "usuarioId"=$2 and estado='VALIDO'
      returning "reemplazadoPor",datos
    )
    insert into "certificadosPrograma"("programaId","usuarioId",codigo,datos)
    select $1,$2,"reemplazadoPor",jsonb_set(datos,'{nombre}',to_jsonb($3::text)) from anterior
    where "reemplazadoPor" is not null`, [programaId, usuarioId, nombre ?? null]);
}

export async function propios(usuarioId: number) {
  return (await pool.query(`select codigo,datos->>'curso' as nombre,(datos->>'horasLectivas')::float8 as "horasLectivas",
    (datos->>'nota')::float8 as nota from "certificadosPrograma"
    where "usuarioId"=$1 and estado='VALIDO' order by "emitidoEn" desc`, [usuarioId])).rows;
}

export async function buscar(codigo: string) {
  return (await pool.query<{ codigo: string; estado: string; usuarioId: string; reemplazadoPor: string | null;
    emitidoEn: string; datos: DocumentoPrograma }>(`
    select codigo,estado,"usuarioId"::text,"reemplazadoPor",to_json("emitidoEn") as "emitidoEn",datos
    from "certificadosPrograma" where codigo=$1`, [codigo])).rows[0];
}
