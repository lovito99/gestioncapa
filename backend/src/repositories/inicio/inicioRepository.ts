import type { PanelInicio } from "../../entities/inicio/panelInicio.js";
import { pool } from "../../shared/database.js";

const ahoraLima = "(now() at time zone 'America/Lima')";
const hoyLima = `${ahoraLima}::date`;
const convocatoriaVigente = `c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA')`;
const activas = `s.estado='PROGRAMADA' and (c.id is null or (c.estado='PUBLICADO' and ${convocatoriaVigente}))`;
const proximas = `${activas} and s.fecha + s.hora_fin > ${ahoraLima}`;
const columnasSesion = `s.id::text,s.nombre,c.id::text as "cursoId",c.titulo as "cursoTitulo",
  to_char(s.fecha,'YYYY-MM-DD') as fecha,to_char(s.hora_inicio,'HH24:MI') as "horaInicio",
  to_char(s.hora_fin,'HH24:MI') as "horaFin",s.lugar`;
const columnasPago = `p.id::text,c.id::text as "cursoId",coalesce((select 'Paquete · '||nombre from paquetes where id=p."paqueteId"),c.titulo) as "cursoTitulo",p.concepto,
  p."importeCentimos"::float8`;

/** Selección acotada, con total exacto y orden explícito. Las consultas son constantes del módulo. */
function bloque(consulta: string, orden: string, total = "count(*)") {
  return `(with filas as (${consulta}), seleccion as (
    select filas.*, row_number() over (order by ${orden}) as posicion from filas order by ${orden} limit 8
  )
  select jsonb_build_object('total', (select ${total} from filas),
    'items', coalesce((select jsonb_agg(to_jsonb(seleccion) - 'posicion' order by posicion) from seleccion), '[]'::jsonb)))`;
}

const consultaAgremiado = `select 'AGREMIADO' as rol,
  ${bloque(`select c.id::text,c.titulo from inscripciones_curso i join cursos c on c.id=i.curso_id
    where i.usuario_id=$1 and i.estado='EN_CURSO' and c.estado='PUBLICADO' and ${convocatoriaVigente}
      and "tieneAccesoCurso"(c.id,$1)`, "titulo,id")} as cursos,
  ${bloque(`select ${columnasSesion} from enrollments e join classes s on s.id=e.class_id
    left join cursos c on c.id=s.curso_id
    where e.user_id=$1 and ${proximas} and (c.id is null or "tieneAccesoCurso"(c.id,$1))`,
    'fecha,"horaInicio",id')} as sesiones,
  ${bloque(`select ${columnasPago} from "obligacionesPago" p join cursos c on c.id=p."cursoId"
    left join "intentosInscripcion" t on t.id=p."intentoId"
    left join inscripciones_curso i on i.curso_id=c.id and i.usuario_id=$1
    where p."usuarioId"=$1 and p.estado='PENDIENTE' and (
      (p.concepto='CURSO' and (p."paqueteId" is null or "paqueteVigente"(p.id,now())) and c.estado='PUBLICADO' and ${convocatoriaVigente} and i."intentoId"=t.id and t.estado='PENDIENTE_PAGO' and t."venceEn">now())
      or (p.concepto='CONSTANCIA' and exists (
        select 1 from "entregasConstancia" e where e."pagoId"=p.id and e.estado='RETENIDA'
      ))
    )`, 'id::bigint desc')} as pagos,
  ${bloque(`select cert.codigo,c.titulo as "cursoTitulo",cert.emitido_en as "emitidoEn"
    from certificados_curso cert join cursos c on c.id=cert.curso_id
    where cert.usuario_id=$1 and cert.estado='VALIDO' and cert.emitido_en between now()-interval '30 days' and now()`,
    '"emitidoEn" desc,codigo')} as certificados`;

const consultaInstructor = `select 'INSTRUCTOR' as rol,
  ${bloque(`select ${columnasSesion},
    (select count(*)::int from enrollments e where e.class_id=s.id) as inscritos,
    array(select u.name from enrollments e join users u on u.id=e.user_id
      where e.class_id=s.id order by u.name,u.id limit 10) as participantes
    from classes s left join cursos c on c.id=s.curso_id
    where s.instructor_id=$1 and s.fecha=${hoyLima} and ${activas}`, '"horaInicio",id')} as sesiones`;

const consultaAdmin = `select 'ADMIN' as rol,
  (select count(*)::int from cursos c where c.estado='PUBLICADO' and c."estadoConvocatoria"='PENDIENTE'
    and c."alertadaEn" is not null) as "avisosCupo",
  ${bloque(`select c.id::text,c.titulo from cursos c
    where c.estado='PUBLICADO' and ${convocatoriaVigente} and (c.fecha_fin is null or c.fecha_fin>=${hoyLima})`, 'titulo,id')} as cursos,
  ${bloque(`select c.id::text as "cursoId",c.titulo as "cursoTitulo",count(*)::int as total
    from inscripciones_curso i join cursos c on c.id=i.curso_id
    where i.inscrito_en >= (${hoyLima}::timestamp at time zone 'America/Lima')
      and i.inscrito_en < ((${hoyLima}+1)::timestamp at time zone 'America/Lima')
    group by c.id`, 'total desc,"cursoTitulo","cursoId"', 'coalesce(sum(total),0)')} as "inscripcionesHoy",
  ${bloque(`select ${columnasPago} from "obligacionesPago" p join cursos c on c.id=p."cursoId"
    where p.estado='PENDIENTE' and exists (
      select 1 from "operacionesPago" o join "transferenciasPago" t on t."operacionId"=o.id
      where o."pagoId"=p.id and o.entorno=$1 and o.estado='DECLARADO'
    )`, 'id::bigint')} as pagos,
  ${bloque(`select ${columnasSesion} from classes s left join cursos c on c.id=s.curso_id
    where ${proximas}`, 'fecha,"horaInicio",id')} as sesiones`;

export async function leerInicio(rol: PanelInicio["rol"], usuarioId: number, entorno: "sandbox" | "produccion") {
  const consulta = rol === "ADMIN" ? consultaAdmin : rol === "INSTRUCTOR" ? consultaInstructor : consultaAgremiado;
  const resultado = await pool.query<PanelInicio>(consulta, [rol === "ADMIN" ? entorno : usuarioId]);
  return resultado.rows[0]!;
}
