import { bloquearCadena, guardarPrevio } from './previosCursoRepository.js';
import { pool, type Consultor } from '../../shared/database.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';
import { evaluarRequisitos, type EvidenciaRequisitos, type RequisitosCurso } from '../../entities/cursos/requisitosCurso.js';
import { consultarResultadosOficiales } from '../evaluaciones/evaluacionesRepository.js';

const error = (estado: number, codigo: string, mensaje: string) => new ErrorAplicacion(estado, codigo, mensaje);

export const politicaRequisitos = (alias: string) => `(select jsonb_build_object('porcentaje', r.porcentaje, 'notaMinima', r."notaMinima",
  'documentos', r.documentos, 'previoId', p."previoId"::text)
  || case when r."justificacionesMaximas" is null then '{}'::jsonb else jsonb_build_object('justificacionesMaximas',r."justificacionesMaximas") end
  || case when r."plazoTrabajo" is null then '{}'::jsonb else jsonb_build_object('trabajo',
    jsonb_build_object('plazo',r."plazoTrabajo",'notaMinima',r."notaMinimaTrabajo")) end
  from "requisitosCurso" r
  left join "previosCurso" p on p."cursoId"=r."cursoId" where r."cursoId"=${alias}.id)`;

// Los cursos históricos acreditan el requisito con una constancia emitida o retenida.
export const cursoCompletado = (curso: string, titular: string) => `(exists (
  select 1 from inscripciones_curso inscripcion
  where inscripcion.curso_id=${curso} and inscripcion.usuario_id=${titular} and inscripcion.estado='TERMINADO'
    and exists (select 1 from "requisitosCurso" politica where politica."cursoId"=inscripcion.curso_id)
) or exists (select 1 from certificados_curso certificado
  where certificado.curso_id=${curso} and certificado.usuario_id=${titular} and certificado.estado='VALIDO')
  or exists (select 1 from "entregasConstancia" entrega
    where entrega."cursoId"=${curso} and entrega."usuarioId"=${titular} and entrega.estado='RETENIDA'))`;

async function cursoDeInstructor(cliente: Consultor, id: string, instructor: number, escritura = false) {
  const curso = (await cliente.query<{ instructorId: string; previoId: string | null; previoAdministrado: boolean; estado: string; modalidad: string; requisitos: RequisitosCurso | null }>(`
    select c.instructor_id::text as "instructorId",c.estado,c.modalidad,${politicaRequisitos('c')} as requisitos,
      p."previoId"::text,coalesce(p.administrado,false) as "previoAdministrado"
    from cursos c left join "previosCurso" p on p."cursoId"=c.id where c.id=$1 ${escritura ? 'for update of c' : ''}`, [id])).rows[0];
  if (!curso) throw error(404, 'CURSO_NO_EXISTE', 'El curso no existe.');
  if (curso.instructorId !== String(instructor)) throw error(403, 'SIN_PERMISO', 'Solo el instructor asignado configura los requisitos.');
  return curso;
}

export async function requisitosFijos(cliente: Consultor, id: string) {
  return Boolean((await cliente.query(`select 1 from cursos c where c.id=$1 and (
    c.estado='CERRADO' or exists (select 1 from certificados_curso f where f.curso_id=c.id)
    or exists (select 1 from "entregasConstancia" e where e."cursoId"=c.id))`, [id])).rowCount);
}

export async function configuracionRequisitos(id: string, instructor: number) {
  return conTransaccion(pool, async cliente => {
    const curso = await cursoDeInstructor(cliente, id, instructor);
    const disponibles = (await cliente.query<{ id: string; titulo: string }>(`select id::text,titulo from cursos
      where (instructor_id=$1 or id=$3) and id<>$2 and estado in ('PUBLICADO','CERRADO') order by titulo,id`, [instructor, id, curso.previoId])).rows;
    const documentos = (await cliente.query<{ id: string; titulo: string }>(`select a.id::text,a.titulo from materiales_curso a
      join modulos_curso m on m.id=a.modulo_id where m.curso_id=$1 and a.tipo='PDF' and a.obligatorio
        and not exists(select 1 from "leccionesYoutube" l where l."materialPdfId"=a.id) order by m.orden,a.id`, [id])).rows;
    const examen = (await cliente.query<{ notaMinima: number }>(`select e."notaMinima"::float8 from evaluaciones e
      where e."cursoId"=$1 and e.oficial and e."publicadaEn" is not null`, [id])).rows[0] ?? null;
    const trabajoFijo = Boolean((await cliente.query('select 1 from "trabajosCurso" where "cursoId"=$1 limit 1', [id])).rowCount);
    return { trabajoFijo, requisitos: curso.requisitos, previoId: curso.previoId, previoAdministrado: curso.previoAdministrado, modalidad: curso.modalidad, disponibles, documentos, examen, fija: await requisitosFijos(cliente, id) };
  });
}

export async function guardarRequisitos(id: string, instructor: number, politica: RequisitosCurso) {
  return conTransaccion(pool, async cliente => {
    await bloquearCadena(cliente);
    const curso = await cursoDeInstructor(cliente, id, instructor, true);
    if (await requisitosFijos(cliente, id)) throw error(409, 'REQUISITOS_FIJOS', 'Los requisitos quedan fijos después de evaluar el curso.');
    if (curso.previoAdministrado) {
      if (politica.previoId !== curso.previoId) throw error(409, 'PREVIO_ADMINISTRADO', 'El administrador gestiona el curso previo. Recarga la página.');
    } else {
      await guardarPrevio(cliente, id, politica.previoId, instructor);
    }
    if (politica.notaMinima !== null) {
      const publicada = (await cliente.query<{ nota: number }>(`select "notaMinima"::float8 as nota from evaluaciones
        where "cursoId"=$1 and oficial and "publicadaEn" is not null`, [id])).rows[0];
      if (publicada && publicada.nota !== politica.notaMinima) {
        throw error(422, 'NOTA_EXAMEN_PUBLICADO', 'Usa la nota mínima del examen oficial que ya está publicado.');
      }
    }
    if (curso.modalidad === 'GRABADO' && curso.requisitos && politica.porcentaje > curso.requisitos.porcentaje &&
      (await cliente.query('select 1 from "avanceContenido" where "cursoId"=$1 and "completadaEn" is not null limit 1', [id])).rowCount) {
      throw error(409, 'UMBRAL_EN_USO', 'El porcentaje no puede subir después de acreditar la finalización de un video.');
    }
    const anterior = curso.requisitos?.trabajo;
    const trabajo = politica.trabajo === undefined ? anterior : politica.trabajo;
    const plazoAnterior = anterior ? Date.parse(anterior.plazo) : null;
    const nuevoPlazo = trabajo ? Date.parse(trabajo.plazo) : null;
    if (anterior?.notaMinima !== trabajo?.notaMinima || plazoAnterior !== nuevoPlazo) {
      if ((await cliente.query('select 1 from "trabajosCurso" where "cursoId"=$1 limit 1', [id])).rowCount) {
        throw error(409, 'TRABAJO_EN_USO', 'El trabajo ya tiene entregas. Conserva su plazo y nota mínima.');
      }
      if (nuevoPlazo !== null && nuevoPlazo <= Date.now()) throw error(422, 'PLAZO_INVALIDO', 'Elige un plazo de entrega futuro.');
    }
    await cliente.query(`insert into "requisitosCurso"("cursoId",porcentaje,"notaMinima",documentos,"plazoTrabajo","notaMinimaTrabajo","justificacionesMaximas")
      values($1,$2,$3,$4,$5,$6,$7) on conflict("cursoId") do update set porcentaje=excluded.porcentaje,
      "notaMinima"=excluded."notaMinima",documentos=excluded.documentos,
      "justificacionesMaximas"=coalesce(excluded."justificacionesMaximas","requisitosCurso"."justificacionesMaximas"),
      "plazoTrabajo"=excluded."plazoTrabajo","notaMinimaTrabajo"=excluded."notaMinimaTrabajo"`,
    [id, politica.porcentaje, politica.notaMinima, politica.documentos, trabajo?.plazo, trabajo?.notaMinima, politica.justificacionesMaximas]);
    await cliente.query(`update cursos set tipo_certificado=$2,nota_minima=coalesce($3,nota_minima) where id=$1`,
      [id, politica.notaMinima === null ? 'PARTICIPACION' : 'APROBACION', politica.notaMinima]);
    return trabajo ? { ...politica, trabajo } : politica;
  });
}

export async function resultadosRequisitos(cliente: Consultor, curso: { id: string; modalidad: string }, politica: RequisitosCurso, titulares: string[]) {
  if (!titulares.length) return new Map<string, ReturnType<typeof evaluarRequisitos>>();
  const filas = (await cliente.query<Omit<EvidenciaRequisitos, 'nota'> & { titular: string }>(`
    with materiales as (select a.* from materiales_curso a join modulos_curso m on m.id=a.modulo_id
      where m.curso_id=$1 and a.obligatorio and not exists(select 1 from "leccionesYoutube" l where l."materialVideoId"=a.id or l."materialPdfId"=a.id))
    select persona.id::text as titular,c."avanceMedido" as medido,s.sesiones,s.presentes,m.videos,m.documentos,
      m."videosPendientes",m."documentosPendientes",
      t."entregadoEn" is not null as "trabajoEntregado",t.nota::float8 as "notaTrabajo"
    from cursos c cross join unnest($2::bigint[]) persona(id)
    left join "trabajosCurso" t on t."cursoId"=c.id and t."usuarioId"=persona.id
    cross join lateral (
      select count(*)::int as sesiones,count(a.id)::int as presentes from classes s
      left join "asistenciasEfectivas" a on a.class_id=s.id and a.user_id=persona.id where s.curso_id=c.id and s.estado='PROGRAMADA'
        and not exists(select 1 from "faltasExcluidas" f where f."claseId"=s.id and f."usuarioId"=persona.id)
    ) s cross join lateral (
      select count(*) filter(where a.tipo='VIDEO')::int as videos,count(*) filter(where a.tipo='PDF')::int as documentos,
        array(select v.titulo from materiales v left join "avanceContenido" avance on avance."cursoId"=c.id
          and avance."usuarioId"=persona.id and avance."materialId"=v.id and avance.version=v."versionContenido"
          where v.tipo='VIDEO' and (v."duracionMs" is null or coalesce(avance."vistoMs",0)::bigint * 100 < v."duracionMs"::bigint * $3)
          order by v.id) as "videosPendientes",
        array(select d.titulo from materiales d where d.tipo='PDF' and not exists(
          select 1 from "finalizacionesContenido" f where f."cursoId"=c.id and f."usuarioId"=persona.id and f."materialId"=d.id
        ) order by d.id) as "documentosPendientes" from materiales a
    ) m where c.id=$1`, [curso.id, titulares, politica.porcentaje])).rows;
  const notas = politica.notaMinima === null ? null : await consultarResultadosOficiales(cliente, curso.id, titulares);
  return new Map(filas.map(fila => [fila.titular, evaluarRequisitos(politica, curso.modalidad, { ...fila, nota: notas?.get(fila.titular)?.nota ?? null })]));
}

export async function avanceRequisitos(id: string, usuario: number) {
  return conTransaccion(pool, async cliente => {
    const curso = (await cliente.query<{ id: string; modalidad: string; requisitos: RequisitosCurso | null; acceso: boolean; completado: boolean }>(`
      select c.id::text,c.modalidad,${politicaRequisitos('c')} as requisitos,"tieneAccesoCurso"(c.id,$2) as acceso,
        ${cursoCompletado('c.id', '$2')} as completado from cursos c where c.id=$1 and c.estado<>'BORRADOR' for share`, [id, usuario])).rows[0];
    if (!curso) throw error(404, 'CURSO_NO_EXISTE', 'El curso no está disponible.');
    const previo = (await cliente.query<{ id: string; titulo: string; completado: boolean }>(`
      select p.id::text,p.titulo,${cursoCompletado('p.id', '$2')} as completado from "previosCurso" r
      join cursos p on p.id=r."previoId" where r."cursoId"=$1 and p.estado<>'BORRADOR'`,
    [id, usuario])).rows[0] ?? null;
    const evaluado = curso.acceso && curso.requisitos ? (await resultadosRequisitos(cliente, curso, curso.requisitos, [String(usuario)])).get(String(usuario)) : null;
    const siguientes = curso.completado ? (await cliente.query<{ id: string; titulo: string }>(`select c.id::text,c.titulo from "previosCurso" r
      join cursos c on c.id=r."cursoId" where r."previoId"=$1 and c.estado='PUBLICADO' order by c.titulo,c.id`, [id])).rows : [];
    return { previo, avance: evaluado ? { ...evaluado, completado: curso.completado } : null, siguientes };
  });
}
