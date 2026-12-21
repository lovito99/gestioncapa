import type { FiltrosReporte, IndicadoresReporte, PeriodoReporte, ReporteCurso } from "../../entities/reportes/reporte.js";
import { pool, type Consultor } from "../../shared/database.js";
import { conTransaccion } from "../../shared/transaccion.js";

const rangoYSesiones = `
  periodo as (
    select ($2::date::timestamp at time zone 'America/Lima') as inicio,
           (($3::date + 1)::timestamp at time zone 'America/Lima') as fin
  ),
  sesiones as (
    select id, hora_fin - hora_inicio as duracion
    from classes
    where ($1::bigint is null or curso_id = $1)
      and estado = 'PROGRAMADA' and fecha + hora_fin <= (now() at time zone 'America/Lima')
      and ($2::date is null or fecha >= $2) and ($3::date is null or fecha <= $3)
  ),
  marcas as (
    select e.user_id as persona, count(*)::int as oportunidades, count(a.id)::int as presentes
    from sesiones s join enrollments e on e.class_id = s.id
    left join "asistenciasEfectivas" a on a.class_id = e.class_id and a.user_id = e.user_id
    where not exists(select 1 from "faltasExcluidas" f where f."claseId"=s.id and f."usuarioId"=e.user_id)
    group by e.user_id
  )`;

export async function leerIndicadores(filtros: FiltrosReporte, lector: Consultor = pool) {
  const resultado = await lector.query<IndicadoresReporte>(`
    with ${rangoYSesiones},
    asistencia as (select coalesce(sum(oportunidades), 0) as oportunidades, coalesce(sum(presentes), 0) as presentes from marcas)
    select (select coalesce(round(extract(epoch from sum(duracion)) / 3600, 2), 0)::float8 from sesiones) as "horasDictadas",
      (select count(*)::int from certificados_curso c cross join periodo
        where ($1::bigint is null or c.curso_id = $1) and c.estado = 'VALIDO'
          and (inicio is null or c.emitido_en >= inicio) and (fin is null or c.emitido_en < fin)) as certificados,
      presentes::int, oportunidades::int,
      round(presentes * 100.0 / nullif(oportunidades, 0), 2)::float8 as "porcentajeAsistencia"
    from asistencia where $1::bigint is null or exists (select 1 from cursos where id = $1)`,
  [filtros.cursoId ?? null, filtros.desde ?? null, filtros.hasta ?? null]);
  return resultado.rows[0] ?? null;
}

/** Agrega por persona antes de unir fuentes. El total y la página comparten una consulta. */
export async function leerReporteCurso(id: string, periodo: PeriodoReporte, limite: number, desplazamiento: number, lector: Consultor = pool) {
  const resultado = await lector.query<ReporteCurso>(`
    with ${rangoYSesiones},
    inscripciones as (
      select i.usuario_id as persona, i.inscrito_en,
        (p.inicio is null or i.inscrito_en >= p.inicio) and (p.fin is null or i.inscrito_en < p.fin) as alta,
        case when i.estado = 'PENDIENTE_PAGO' and t."venceEn" <= now()
          and not "transferenciaEnPlazo"(t."pagoId",t."venceEn",'DECLARADO') then 'CANCELADA' else i.estado end as estado
      from inscripciones_curso i cross join periodo p
      left join "intentosInscripcion" t on t.id = i."intentoId"
      where i.curso_id = $1
    ),
    resultados as (
      select i."usuarioId" as persona, max(i.nota) as nota, bool_or(i.nota >= e."notaMinima") as aprobado
      from "intentosEvaluacion" i join evaluaciones e on e.id = i."evaluacionId" cross join periodo p
      where i."cursoId" = $1 and e.oficial and e."publicadaEn" is not null
        and (p.inicio is null or i."enviadoEn" >= p.inicio) and (p.fin is null or i."enviadoEn" < p.fin)
      group by i."usuarioId"
    ),
    pagos as (
      select p."usuarioId" as persona, count(*) filter (where p.estado = 'PAGADO')::int as confirmados,
        count(*) filter (where p.estado = 'PENDIENTE')::int as pendientes,
        coalesce(sum(p."importeCentimos") filter (where p.estado = 'PAGADO'), 0) as importe
      from "obligacionesPago" p cross join periodo r
      left join "intentosInscripcion" t on t.id = p."intentoId"
      where p."cursoId" = $1 and (
        (p.estado = 'PAGADO' and (r.inicio is null or p."pagadoEn" >= r.inicio) and (r.fin is null or p."pagadoEn" < r.fin))
        or (p.estado = 'PENDIENTE' and t.estado <> 'CANCELADA' and (t."venceEn" is null or t."venceEn" > now() or "transferenciaEnPlazo"(t."pagoId",t."venceEn",'DECLARADO'))
          and (r.inicio is null or p."creadoEn" >= r.inicio) and (r.fin is null or p."creadoEn" < r.fin))
      )
      group by p."usuarioId"
    ),
    certificados as (
      select c.usuario_id as persona, count(*)::int as cantidad
      from certificados_curso c cross join periodo p
      where c.curso_id = $1 and c.estado = 'VALIDO'
        and (p.inicio is null or c.emitido_en >= p.inicio) and (p.fin is null or c.emitido_en < p.fin)
      group by c.usuario_id
    ),
    participantes as (
      select persona from inscripciones where alta
      union select persona from marcas
      union select persona from resultados
      union select persona from pagos
      union select persona from certificados
    ),
    filas as (
      select u.id::text as "usuarioId", u.name as nombre, u."gradoAcademico", u.especialidad,
        case when u.dni ~ '^[0-9]{8}$' then '****' || right(u.dni, 4) end as "dniEnmascarado",
        to_char(i.inscrito_en at time zone 'America/Lima', 'YYYY-MM-DD') as "inscritoEn",
        coalesce(i.estado, 'SIN_INSCRIPCION') as estado,
        coalesce(m.presentes, 0) as presentes, coalesce(m.oportunidades, 0) as sesiones,
        r.nota, r.aprobado, coalesce(p.confirmados, 0) as pagos, coalesce(p.pendientes, 0) as pendientes,
        coalesce(p.importe, 0) as "importePagadoCentimos", coalesce(c.cantidad, 0) as certificados,
        coalesce(i.alta, false) as alta
      from participantes a join users u on u.id = a.persona
      left join inscripciones i using (persona) left join marcas m using (persona)
      left join resultados r using (persona) left join pagos p using (persona)
      left join certificados c using (persona)
    ),
    totales as (
      select count(*)::int as filas, count(*) filter (where alta)::int as inscripciones,
        count(*) filter (where aprobado)::int as aprobados, coalesce(sum(pagos), 0) as pagos,
        coalesce(sum(pendientes), 0) as pendientes, coalesce(sum("importePagadoCentimos"), 0) as "importePagadoCentimos",
        coalesce(sum(certificados), 0) as certificados
      from filas
    ),
    pagina as (
      select * from filas order by nombre, "usuarioId"::bigint limit $4 offset $5
    )
    select jsonb_build_object('id', c.id::text, 'titulo', c.titulo) as curso,
      to_jsonb(t) as totales,
      coalesce((select jsonb_agg(to_jsonb(p) - 'alta' order by p.nombre, p."usuarioId"::bigint) from pagina p), '[]') as items
    from cursos c cross join totales t where c.id = $1`, [id, periodo.desde ?? null, periodo.hasta ?? null, limite, desplazamiento]);
  return resultado.rows[0] ?? null;
}

export function prepararExportacion(filtros: FiltrosReporte, limite: number) {
  return conTransaccion(pool, async cliente => {
    await cliente.query("set transaction isolation level repeatable read read only");
    const reporte = filtros.cursoId ? await leerReporteCurso(filtros.cursoId, filtros, limite, 0, cliente) : null;
    return { reporte, indicadores: await leerIndicadores(filtros, cliente) };
  });
}
