import type { PoolClient } from 'pg';
import { pool } from '../../shared/database.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';
import { asignarEtiquetas, reservarCategoria } from './clasificacionRepository.js';
import type { CambioCobro, Curso, FiltroCatalogo, NuevoCurso, NuevoMaterial } from '../../entities/cursos/curso.js';
import { conPortada, type DatosPortada, type PortadaProcesada } from '../../entities/cursos/portada.js';
import { cancelarReservasVencidas } from './inscripcionesRepository.js';
import { listarSesiones } from './sesionesCursoRepository.js';
import { columnaPortada, guardarPortada } from './portadasRepository.js';

/** Omitir cupos edita el plazo abierto. Incluso cero cupos identifica una reapertura. */
export async function guardarPlazoPago(id: string, limite: string | null, cuposAdicionales?: number) {
  await transaccion(async cliente => {
    const curso = (await cliente.query<Pick<Curso, 'estado' | 'modalidad' | 'modalidadCobro' | 'cupos'> & { cerrado: boolean }>(`
      select estado, modalidad, "modalidadCobro", cupos, coalesce("limitePago"<=clock_timestamp(),false) as cerrado
      from cursos where id=$1 for update`, [id])).rows[0];
    if (!curso) throw new ErrorAplicacion(404, 'CURSO_NO_EXISTE', 'El curso no existe.');
    if (curso.estado === 'CERRADO') throw new ErrorAplicacion(409, 'CURSO_CERRADO', 'El curso ya está cerrado.');
    if (curso.modalidad === 'GRABADO') throw new ErrorAplicacion(409, 'CURSO_GRABADO', 'Los cursos grabados no tienen fecha límite.');
    if (curso.modalidadCobro !== 'PREVIO') throw new ErrorAplicacion(409, 'SIN_PAGO_PREVIO', 'El curso no requiere pago previo.');
    if (cuposAdicionales === undefined && curso.cerrado) throw new ErrorAplicacion(409, 'PAGO_CERRADO', 'Usa la opción Reabrir pago.');
    if (cuposAdicionales !== undefined && !curso.cerrado) throw new ErrorAplicacion(409, 'PAGO_NO_CERRADO', 'El pago aún está abierto.');
    const adicionales = cuposAdicionales ?? 0;
    if (curso.cupos + adicionales > 1000000) throw new ErrorAplicacion(422, 'VALIDACION', 'Revisa los cupos.',
      { fields: { cuposAdicionales: 'El total no puede exceder un millón de cupos.' } });

    await cancelarReservasVencidas(cliente, id);
    const cambio = await cliente.query(`update cursos set "limitePago"=$2, cupos=cupos+$3
      where id=$1 and ($2::timestamptz is null or $2>clock_timestamp())`, [id, limite, adicionales]);
    if (!cambio.rowCount) throw new ErrorAplicacion(422, 'VALIDACION', 'Revisa la fecha límite.',
      { fields: { limite: 'La fecha límite debe ser posterior a este momento.' } });
    if (cuposAdicionales !== undefined) return;

    // Los paquetes comparten una obligación. Serializar cambios de sus distintos cursos
    // antes de leer los límites y conservar el plazo individual congelado en cada intento.
    await cliente.query(`select id from "obligacionesPago" where id in (
      select "pagoId" from "intentosInscripcion" where "cursoId"=$1 and estado='PENDIENTE_PAGO'
    ) order by id for update`, [id]);
    await cliente.query(`with plazos as (
      select t."pagoId", min(least(t."inscritoEn"+make_interval(mins=>t."plazoPagoMinutos"),c."limitePago")) as vence
      from "intentosInscripcion" t join cursos c on c.id=t."cursoId"
      where t."pagoId" in (select "pagoId" from "intentosInscripcion" where "cursoId"=$1 and estado='PENDIENTE_PAGO')
      group by t."pagoId" having bool_and(t.estado='PENDIENTE_PAGO' and t."venceEn">statement_timestamp())
    ) update "intentosInscripcion" t set "venceEn"=p.vence from plazos p where t."pagoId"=p."pagoId"`, [id]);
  });
}

export async function actualizarCobro(id: string, datos: CambioCobro) {
  return transaccion(async cliente => {
    await cliente.query('select id from cursos where id=$1 for update', [id]);
    if (datos.modalidadCobro === 'PREVIO' &&
        (await cliente.query('select 1 from "leccionesYoutube" where "cursoId"=$1 limit 1', [id])).rowCount) {
      throw new ErrorAplicacion(409, 'YOUTUBE_REQUIERE_ACCESO_GRATUITO', 'El curso tiene lecciones de YouTube y debe mantener video de acceso gratuito.');
    }
    return (await cliente.query(`update cursos set "limitePago"=case when $2::varchar='PREVIO' then "limitePago" end,
      "modalidadCobro"=$2::varchar,costo=$3,"plazoPagoMinutos"=$4,"versionCobro"="versionCobro"+1,
      "precioGeneral"=case when $2::varchar='GRATUITO' then 0 else coalesce($6, nullif("precioGeneral",0)) end
      where id=$1 and estado<>'CERRADO' and "versionCobro"=$5`,
    [id, datos.modalidadCobro, datos.costo, datos.plazoPagoMinutos, datos.versionCobro, datos.precioGeneral ?? null])).rowCount;
  });
}

type FilaCurso = Curso & { portadaDatos: DatosPortada };
const cursoPublicado = `c.estado='PUBLICADO' and c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA')`;
const fechaVigente = `(c.fecha_fin is null or c.fecha_fin >= (now() at time zone 'America/Lima')::date)`;
const columnas = `c.id::text, c.instructor_id::text as "instructorId",
  case when c."limitePago" is not null then json_build_object('limite',c."limitePago",
    'cerrado',c."limitePago"<=clock_timestamp(),'cupoLiberado',false) end as "plazoPago",
  c."modalidadCobro",c."plazoPagoMinutos",c."versionCobro",c."precioGeneral"::float8,
  u.name as "instructorNombre", c.titulo, c.descripcion, c.horas_lectivas as "horasLectivas",
  c.modalidad, c.costo::float8, c.cupos, c.tipo_certificado as "tipoCertificado", c.nota_minima as "notaMinima", c.estado,
  c."estadoConvocatoria",c."cupoMinimo",to_char(c."fechaCorte",'YYYY-MM-DD') as "fechaCorte",
  exists(select 1 from "requisitosCurso" r where r."cursoId"=c.id) as "requisitosConfigurados",
  coalesce((select r.porcentaje from "requisitosCurso" r where r."cursoId"=c.id),80) as "requisitoAsistencia",
  array(select etiqueta from "etiquetasCurso" where "cursoId"=c.id order by etiqueta) as etiquetas,
  c.categoria,to_char(c.fecha_inicio,'YYYY-MM-DD') as "fechaInicio",to_char(c.fecha_fin,'YYYY-MM-DD') as "fechaFin",
  greatest(c.cupos-(select count(*) from inscripciones_curso ins left join "intentosInscripcion" t on t.id=ins."intentoId"
    where ins.curso_id=c.id and ins.estado<>'CANCELADA' and (ins.estado<>'PENDIENTE_PAGO' or ins."intentoId" is null or t."venceEn">clock_timestamp() or "transferenciaEnPlazo"(t."pagoId",t."venceEn",'DECLARADO'))),0)::int as "cuposDisponibles",
  ${columnaPortada}`;
/** Curso publicado por ID, aunque haya vencido; el catálogo público solo lista los vigentes. */
export async function obtenerCursoPublicado(id: string) {
  const { rows: [curso] } = await pool.query<FilaCurso & { vigente: boolean }>(`
    select ${columnas},${fechaVigente} as vigente
    from cursos c join users u on u.id=c.instructor_id where c.id=$1 and ${cursoPublicado}`, [id]);
  return curso ? conPortada(curso) : null;
}
export async function listarCursos(instructorId?: number, catalogo = false) {
  return (await pool.query<FilaCurso>(`select ${columnas} from cursos c join users u on u.id=c.instructor_id
    where ($1::bigint is null or c.instructor_id=$1)
    and (not $2::boolean or (c.estado='PUBLICADO' and c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA'))) order by c.id desc`, [instructorId ?? null, catalogo])).rows.map(conPortada);
}
export async function buscarColegiado(cursoId: string, dni: string, instructorId: number | null) {
  return (await pool.query<{ id: string; nombre: string; inscrito: boolean }>(`select u.id::text,u.name as nombre,
      exists(select 1 from inscripciones_curso i left join "intentosInscripcion" t on t.id=i."intentoId"
        where i.curso_id=c.id and i.usuario_id=u.id and i.estado<>'CANCELADA'
          and (i.estado<>'PENDIENTE_PAGO' or t."venceEn">statement_timestamp()
            or "transferenciaEnPlazo"(t."pagoId",t."venceEn",'DECLARADO'))) as inscrito
    from users u join cursos c on c.id=$1
    where ($3::bigint is null or c.instructor_id=$3) and c.estado='PUBLICADO'
      and "cierreDeInscripciones"(c.id,c."cierreInscripciones")<=statement_timestamp()
      and u.active and u.role='agremiado' and u.dni=$2`, [cursoId, dni, instructorId])).rows[0];
}

export async function guardarCierre(id: string, cierre: string | null) {
  const resultado = await pool.query(`update cursos set "cierreInscripciones"=$2 where id=$1 and estado<>'CERRADO'`, [id, cierre]);
  if (!resultado.rowCount) throw new ErrorAplicacion(409, 'CURSO_CERRADO', 'El curso ya está cerrado.');
}

export async function obtenerCurso(id: string, usuarioId?: number, ocultarFuentesDeLecciones = false) {
  const curso = (await pool.query<FilaCurso>(`select ${columnas},
    c."cierreInscripciones" as "cierreConfigurado", plazo.cierre as "cierreInscripciones",
    coalesce(plazo.cierre<=statement_timestamp(),false) as "inscripcionesCerradas",
    case when $2::bigint is not null and plazo.cierre<=statement_timestamp()
      then json_build_object('correo',u.email,'celular',u.celular) end as "instructorContacto",
    ins.usuario_id is not null as inscrito, ins.estado as "estadoInscripcion"
    from cursos c join users u on u.id=c.instructor_id
    cross join lateral (select "cierreDeInscripciones"(c.id,c."cierreInscripciones") as cierre) plazo
    left join inscripciones_curso ins on ins.curso_id=c.id and ins.usuario_id=$2 where c.id=$1`, [id, usuarioId ?? null])).rows[0];
  if (!curso) return null;
  if (!curso.instructorContacto) delete curso.instructorContacto;
  const modulos = (await pool.query<{ id: string; titulo: string; orden: number }>('select id::text,titulo,orden from modulos_curso where curso_id=$1 order by orden', [id])).rows;
  const materiales = (await pool.query<{ id: string; moduloId: string; titulo: string; tipo: string; url: string | null }>(`
    select a.id::text,a.modulo_id::text as "moduloId",a.titulo,a.tipo,
      case when $2 and c.modalidad='GRABADO' and c."avanceMedido"
        and a.tipo='VIDEO' and a.obligatorio and a."duracionMs" is not null then null else a.url end as url
    from materiales_curso a join modulos_curso m on m.id=a.modulo_id join cursos c on c.id=m.curso_id
    where m.curso_id=$1
    and not exists(select 1 from "leccionesYoutube" l where l."materialVideoId"=a.id or l."materialPdfId"=a.id)
    order by a.id`, [id, ocultarFuentesDeLecciones])).rows;
  const miInscripcion=usuarioId===undefined ? null : await obtenerMiInscripcion(id,usuarioId);
  const estadoInscripcion=miInscripcion?.estado ?? curso.estadoInscripcion;
  if (curso.plazoPago?.cerrado && estadoInscripcion === 'CANCELADA' && miInscripcion?.estadoFinanciero === 'VENCIDO'
      && miInscripcion.venceEn && miInscripcion.venceEn <= new Date(curso.plazoPago.limite)) {
    curso.plazoPago.cupoLiberado = true;
  }
  return { ...conPortada(curso),estadoInscripcion,tuvoInscripcion:!!curso.inscrito,inscrito:!!curso.inscrito && estadoInscripcion!=='CANCELADA',miInscripcion,
    sesiones: await listarSesiones(id, usuarioId), modulos: modulos.map(modulo => ({ ...modulo, materiales: materiales.filter(a => a.moduloId === modulo.id) })) };
}
type InscritoCurso = {
  id: string; nombre: string; gradoAcademico: string | null; especialidad: string | null;
  pago: 'CONFIRMADO' | 'PENDIENTE' | 'EN_REVISION' | 'NO_REQUIERE';
};

/** Una sola lectura verifica la asignación y obtiene solo los datos de la lista. */
export async function inscritosCurso(id: string, instructorId: number | null) {
  return (await pool.query<{ id: string; titulo: string; inscritos: InscritoCurso[] | null }>(`
    select c.id::text, c.titulo, case when $2::bigint is null or c.instructor_id=$2 then (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', u.id::text, 'nombre', u.name, 'gradoAcademico', u."gradoAcademico", 'especialidad', u.especialidad,
        'pago', case
          when p.estado='PAGADO' then 'CONFIRMADO'
          when exists (select 1 from "operacionesPago" o where o."pagoId"=p.id and o.estado='DECLARADO') then 'EN_REVISION'
          when p.estado='PENDIENTE' or i.estado='PENDIENTE_PAGO' then 'PENDIENTE'
          else 'NO_REQUIERE' end
      ) order by u.name, u.id), '[]'::jsonb)
      from inscripciones_curso i join users u on u.id=i.usuario_id
      left join "intentosInscripcion" t on t.id=i."intentoId"
      left join "obligacionesPago" p on p.id=t."pagoId"
      where i.curso_id=c.id and i.estado<>'CANCELADA'
        and (i.estado<>'PENDIENTE_PAGO' or i."intentoId" is null or t."venceEn">now() or "transferenciaEnPlazo"(t."pagoId",t."venceEn",'DECLARADO'))
    ) end as inscritos
    from cursos c where c.id=$1`, [id, instructorId])).rows[0];
}

export async function obtenerMiInscripcion(cursoId:string,usuarioId:number) {
  return (await pool.query(`select t.id as "intentoId",t."modalidadCobro",coalesce(p."importeCentimos",t."importeCentimos")::float8 as "importeCentimos",t.moneda,t."versionCobro",t."plazoPagoMinutos",t."tipoPrecio",
    t."inscritoEn",t."venceEn",t."pagoId"::text,e.estado as "estadoEntrega", revision."transferenciaEnRevision",
    case when i.estado='PENDIENTE_PAGO' and t."venceEn"<=statement_timestamp() and not revision."transferenciaEnRevision" then 'CANCELADA' else i.estado end as estado,
    case when p.estado='PAGADO' then 'PAGADO' when i.estado='CANCELADA' or (i.estado='PENDIENTE_PAGO' and t."venceEn"<=statement_timestamp() and not revision."transferenciaEnRevision") then 'VENCIDO' when t."modalidadCobro"='GRATUITO' then 'EXENTO'
      when t."modalidadCobro"='CERTIFICADO' and t."pagoId" is null then 'NOEXIGIBLE' else 'PENDIENTE' end as "estadoFinanciero"
    from inscripciones_curso i join "intentosInscripcion" t on t.id=i."intentoId" left join "obligacionesPago" p on p.id=t."pagoId"
    cross join lateral (select "transferenciaEnPlazo"(t."pagoId",t."venceEn",'DECLARADO') as "transferenciaEnRevision") revision
    left join "entregasConstancia" e on e."intentoId"=t.id
    where i.curso_id=$1 and i.usuario_id=$2`,[cursoId,usuarioId])).rows[0] ?? null;
}
/** Transacción compartida con certificados. */
export const transaccion = <T>(operacion: (cliente: PoolClient) => Promise<T>) => conTransaccion(pool, operacion);
export async function crearCurso(datos: NuevoCurso, usuarioId: number, portada?: PortadaProcesada) {
  return transaccion(async cliente => {
    // Mantiene al instructor activo mientras se crea el curso.
    const instructor = await cliente.query(`select id from users where id=$1 and role='instructor' and active for share`, [datos.instructorId]);
    if (!instructor.rowCount) return null;
    const categoria = await reservarCategoria(cliente, datos.categoria, datos.etiquetas === undefined);
    const id = (await cliente.query<{ id: string }>(`insert into cursos
      (creador_id,instructor_id,titulo,descripcion,horas_lectivas,modalidad,costo,cupos,tipo_certificado,nota_minima,categoria,fecha_inicio,fecha_fin,"modalidadCobro","plazoPagoMinutos","precioGeneral","cupoMinimo","fechaCorte","limitePago","cierreInscripciones")
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) returning id::text`,
    [usuarioId, datos.instructorId, datos.titulo, datos.descripcion, datos.horasLectivas, datos.modalidad, datos.costo, datos.cupos, datos.tipoCertificado, datos.notaMinima, categoria, datos.fechaInicio, datos.fechaFin,
      datos.modalidadCobro ?? (datos.costo === 0 ? 'GRATUITO' : null), datos.plazoPagoMinutos, datos.precioGeneral ?? (datos.costo === 0 ? 0 : null),
      datos.cupoMinimo ?? null, datos.fechaCorte ?? null, datos.limitePago ?? null, datos.cierreInscripciones ?? null])).rows[0]!.id;
    for (const [indice, modulo] of datos.modulos.entries()) await cliente.query('insert into modulos_curso(curso_id,titulo,orden) values($1,$2,$3)', [id, modulo.titulo, indice + 1]);
    await asignarEtiquetas(cliente, id, datos.etiquetas ?? []);
    if (portada) await guardarPortada(id, portada, cliente);
    return id;
  });
}
export async function guardarMaterial(cursoId: string, moduloId: string, instructorId: number, datos: NuevoMaterial) {
  // La autorización por objeto está también en la escritura: nunca basta el id del módulo.
  return (await pool.query<{ id: string }>(`insert into materiales_curso(modulo_id,titulo,tipo,url,archivo)
    select m.id,$4,$5,$6,$7 from modulos_curso m join cursos c on c.id=m.curso_id
    join users u on u.id=c.instructor_id
    where c.id=$1 and m.id=$2 and c.instructor_id=$3 and u.active and u.role='instructor'
    returning id::text`, [cursoId, moduloId, instructorId, datos.titulo, datos.tipo,
    datos.tipo === 'PDF' ? null : datos.url, datos.tipo === 'PDF' ? Buffer.from(datos.contenidoBase64, 'base64') : null])).rows[0];
}
export async function publicarCurso(id: string) {
  return (await pool.query(`update cursos set estado='PUBLICADO',publicado_en=coalesce(publicado_en,now())
    where id=$1 and estado<>'CERRADO' and horas_lectivas > 0 and
    exists(select 1 from modulos_curso where curso_id=cursos.id) returning id`, [id])).rowCount;
}
export async function obtenerArchivo(cursoId: string, moduloId: string, materialId: string) {
  return (await pool.query<{ archivo: Buffer }>(`select a.archivo from materiales_curso a join modulos_curso m on m.id=a.modulo_id
    where m.curso_id=$1 and m.id=$2 and a.id=$3 and a.tipo='PDF'
      and not exists(select 1 from "leccionesYoutube" l where l."materialPdfId"=a.id)`, [cursoId, moduloId, materialId])).rows[0]?.archivo;
}

export async function paginaCatalogo(usuarioId: number, consulta: FiltroCatalogo, soloVigentes = false) {
  // Las opciones respetan la visibilidad del catálogo y no dependen de la página ni de los filtros.
  const datos = (await pool.query<{ items: FilaCurso[]; total: number; categorias: string[]; etiquetas: string[] }>(`with visibles as (
      select c.id,c.categoria from cursos c where ${cursoPublicado} and (not $7::boolean or ${fechaVigente})
    ), publicados as (
      select ${columnas},exists(select 1 from inscripciones_curso ins
        left join "intentosInscripcion" intento on intento.id=ins."intentoId"
        where ins.curso_id=c.id and ins.usuario_id=$6 and ins.estado<>'CANCELADA'
        and (ins.estado<>'PENDIENTE_PAGO' or intento."venceEn" is null or intento."venceEn">clock_timestamp() or "transferenciaEnPlazo"(intento."pagoId",intento."venceEn",'DECLARADO'))) as inscrito
      from visibles v join cursos c on c.id=v.id join users u on u.id=c.instructor_id
      where ($8::text is null or case when $8='Gratuito' then c.costo=0
        else exists(select 1 from "etiquetasCurso" e where e."cursoId"=c.id and e.etiqueta=$8) end)
      and ($9::text is null or coalesce(c."modalidadCobro",case when c.costo=0 then 'GRATUITO' else 'PREVIO' end)=$9)
    ), filtrados as (
      select * from publicados where
      strpos(translate(lower(titulo),'áéíóúüñ','aeiouun'),translate(lower($1),'áéíóúüñ','aeiouun')) > 0
      and ($2::text is null or modalidad=$2) and ($3::text is null or categoria=$3)
    ), pagina as (select * from filtrados order by id::bigint desc limit $4 offset $5)
    select coalesce((select jsonb_agg(to_jsonb(p) order by p.id::bigint desc) from pagina p),'[]'::jsonb) as items,
      array(select nombre from "categoriasCurso" where inicial union select categoria from visibles order by 1) as categorias,
      array(select 'Gratuito' union select e.etiqueta from "etiquetasCurso" e join visibles v on v.id=e."cursoId" order by 1) as etiquetas,
      (select count(*)::int from filtrados) as total`,
    [consulta.buscar, consulta.modalidad ?? null, consulta.categoria ?? null, consulta.tamanoPagina,
      (consulta.pagina - 1) * consulta.tamanoPagina, usuarioId, soloVigentes, consulta.etiqueta ?? null, consulta.cobro ?? null])).rows[0]!;
  return { ...datos, items: datos.items.map(conPortada), pagina: consulta.pagina, tamanoPagina: consulta.tamanoPagina, totalPaginas: Math.ceil(datos.total / consulta.tamanoPagina) };
}

type TarjetaCursoVigente = Pick<Curso, 'id' | 'titulo' | 'fechaInicio' | 'fechaFin' | 'modalidad' | 'costo' | 'modalidadCobro'>
  & { versionPortada: string | null };

export async function cursosVigentesParaWeb({ pagina, tamanoPagina }: Pick<FiltroCatalogo, 'pagina' | 'tamanoPagina'>) {
  const { items, total } = (await pool.query<{ items: TarjetaCursoVigente[]; total: number }>(`
    with vigentes as (
      select c.id from cursos c where ${cursoPublicado} and ${fechaVigente}
    ), pagina as (
      select c.id::text,c.titulo,to_char(c.fecha_inicio,'YYYY-MM-DD') as "fechaInicio",
        to_char(c.fecha_fin,'YYYY-MM-DD') as "fechaFin",c.modalidad,c.costo::float8,c."modalidadCobro",
        p.version as "versionPortada"
      from (select id from vigentes order by id desc limit $1 offset $2) seleccion
      join cursos c on c.id=seleccion.id left join "portadasCurso" p on p."cursoId"=c.id
    )
    select coalesce((select jsonb_agg(p order by p.id::bigint desc) from pagina p),'[]'::jsonb) as items,
      (select count(*)::int from vigentes) as total`, [tamanoPagina, (pagina - 1) * tamanoPagina])).rows[0]!;
  return { items, total, pagina, tamanoPagina, totalPaginas: Math.ceil(total / tamanoPagina) };
}
