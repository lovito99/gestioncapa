import { pool, type Consultor } from "../../shared/database.js";
import { conTransaccion } from "../../shared/transaccion.js";
import type { Auditoria, ContextoSesion, DecisionAsistencia, ModoAsistencia, RegistroSesion, Sustento } from "../../entities/asistencia/asistenciaSesion.js";

const vencimiento = `(curso."cerradoEn" is not null and
  (curso."cerradoEn" at time zone 'America/Lima') + interval '3 months' <= (now() at time zone 'America/Lima'))`;

export async function purgarSustentos() {
  const resultado = await pool.query(`delete from "sustentosAsistencia" f using classes c, cursos curso
    where f."claseId"=c.id and c.curso_id=curso.id and ${vencimiento}`);
  return resultado.rowCount ?? 0;
}

const matriculado = `(c.curso_id is null or "tieneAccesoCurso"(c.curso_id,a."usuarioId"))`;

function operaciones(db: Consultor, id: string) {
  return {
    async contexto() {
      return (await db.query<ContextoSesion>(`select c.instructor_id::text as instructor,c."modoAsistencia" as modo,
        "plazoAsistenciaVencido"(c.fecha,c.hora_fin) as vencida, ${vencimiento} as "sustentoVencido",
        (c.estado='CANCELADA' or coalesce(curso."estadoConvocatoria" in ('CANCELADA','POSTERGADA'),false)) as cancelada,
        exists(select 1 from certificados_curso cert where cert.curso_id=c.curso_id) as emitida
        from classes c left join cursos curso on curso.id=c.curso_id where c.id=$1`, [id])).rows[0];
    },
    async registros() {
      return (await db.query<RegistroSesion>(`select json_build_object('id',u.id::text,'nombre',u.name) as participante,
        a.estado,a.corregida,a."sinEvidencia",a."cambioId" is not null as registrado,
        case when a.estado='JUSTIFICADA' then a."tipoJustificacion"
          when a."cambioId" is not null then 'MANUAL' when a.estado='AUSENTE' then null
          when a.origen='VIRTUAL' then 'SALA_VIRTUAL' when a.origen='DNI' then 'MANUAL' else 'QR' end as medio,
        (sala.entrada is not null or coalesce(a.evidencia in ('QR','QR_PUERTA','VIRTUAL'),false)) as "tieneEvidencia",
        case when sala.entrada is not null then json_build_object('entrada',sala.entrada,'salida',sala.salida) end as conexion
        from "estadoAsistencia" a join users u on u.id=a."usuarioId" join classes c on c.id=a."claseId"
        left join (
          select x."usuarioIdentificador",min(x."entradaEn") as entrada,
            case when bool_and(x."salidaEn" is not null) then max(x."salidaEn") end as salida
          from reuniones r join "conexionesReunion" x on x."reunionIdentificador"=r.identificador
          where r."claseIdentificador"=$1 group by x."usuarioIdentificador"
        ) sala on sala."usuarioIdentificador"=u.id
        where a."claseId"=$1 and ${matriculado} order by u.name,u.id`, [id])).rows;
    },
    async cambiarModo(anterior: ModoAsistencia, nuevo: ModoAsistencia, datos: Auditoria) {
      await db.query(`insert into "cambiosModoAsistencia" ("claseId","autorId",ip,anterior,nuevo,motivo)
        values($1,$2,$3,$4,$5,$6)`, [id,datos.autor,datos.ip,anterior,nuevo,datos.motivo]);
      await db.query('update classes set "modoAsistencia"=$2 where id=$1', [id,nuevo]);
    },
    async mismaJustificacion(persona: string, motivo: string | undefined, sustento: Sustento | null) {
      const resultado = await db.query(`select 1 from "estadoAsistencia" a
        left join "sustentosAsistencia" f on f."cambioId"=a."cambioId"
        where a."claseId"=$1 and a."usuarioId"=$2 and ($3::text is null or a.motivo=$3)
          and ($4::bytea is null or f.contenido=$4)`, [id,persona,motivo,sustento?.contenido]);
      return resultado.rowCount === 1;
    },
    async guardar(d: DecisionAsistencia) {
      const cambio = (await db.query<{ id: string }>(`insert into "cambiosAsistencia"
        ("claseId","usuarioId","autorId",ip,anterior,nuevo,motivo,"tipoJustificacion",corregida,"sinEvidencia")
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [id,d.participanteId,d.autor,d.ip,d.anterior,d.nuevo,d.motivo,d.tipo,d.corregida,d.sinEvidencia])).rows[0]!;
      if (d.sustento) await db.query(`insert into "sustentosAsistencia" ("cambioId","claseId",tipo,contenido)
        values ($1,$2,$3,$4)`, [cambio.id,id,d.sustento.tipo,d.sustento.contenido]);
    },
    async historial(persona: string) {
      return (await db.query(`select d.fecha,coalesce(u.name,'Usuario retirado') as autor,d.anterior,d.nuevo,
        d.motivo,host(d.ip) as ip,d."tipoJustificacion",d."sinEvidencia",f."cambioId"::text as "sustentoId"
        from "cambiosAsistencia" d left join users u on u.id=d."autorId"
        join classes c on c.id=d."claseId" left join cursos curso on curso.id=c.curso_id
        left join "sustentosAsistencia" f on f."cambioId"=d.id and not ${vencimiento}
        where d."claseId"=$1 and d."usuarioId"=$2 order by d.id desc`, [id,persona])).rows;
    },
    async sustento(persona: string, cambio: string) {
      return (await db.query<Sustento>(`select f.tipo,f.contenido from "cambiosAsistencia" d
        join "sustentosAsistencia" f on f."cambioId"=d.id join classes c on c.id=d."claseId"
        left join cursos curso on curso.id=c.curso_id
        where d."claseId"=$1 and d."usuarioId"=$2 and d.id=$3 and not ${vencimiento}`, [id,persona,cambio])).rows[0];
    }
  };
}

export type OperacionesSesion = ReturnType<typeof operaciones>;

export const asistenciaSesionRepository = {
  enSesion<T>(id: string, escritura: boolean, trabajo: (tx: OperacionesSesion) => Promise<T>) {
    return conTransaccion(pool, async db => {
      if (escritura) {
        // Mismo orden que la emisión de constancias. Releer el estado después del bloqueo.
        await db.query("select curso.id from cursos curso join classes c on c.curso_id=curso.id where c.id=$1 for update of curso", [id]);
        await db.query("select id from classes where id=$1 for update", [id]);
      } else await db.query("set transaction isolation level repeatable read read only");
      return trabajo(operaciones(db,id));
    });
  },
  async reporte(filtro: string) {
    return (await pool.query(`select c.id::text as "claseId",coalesce(curso.titulo,'Sesión independiente') as curso,
      c.nombre as sesion,c."modoAsistencia" as modo,count(a."usuarioId")::int as inscritos,
      count(*) filter(where a.corregida)::int as corregidos,
      count(*) filter(where a."sinEvidencia")::int as "presentesSinEvidencia"
      from classes c left join cursos curso on curso.id=c.curso_id
      left join "estadoAsistencia" a on a."claseId"=c.id and ${matriculado}
      where c.estado='PROGRAMADA' and ($1<>'MANUAL' or c."modoAsistencia"='MANUAL')
      group by c.id,curso.titulo having $1<>'CORREGIDAS' or bool_or(a.corregida)
      order by c.fecha desc,c.hora_inicio desc,c.id desc`, [filtro])).rows;
  },
  async detalle(id: string, usuario: number) {
    return (await pool.query(`select curso.titulo as curso,coalesce(r."justificacionesMaximas",1) as "topeJustificaciones",
      coalesce(round(100.0 * count(*) filter(where a.estado='PRESENTE') /
        nullif(count(c.id) filter(where f."claseId" is null),0),2),0)::float8 as porcentaje,
      coalesce(json_agg(json_build_object('id',c.id::text,'nombre',c.nombre,'fecha',to_char(c.fecha,'YYYY-MM-DD'),
        'estado',coalesce(a.estado,'AUSENTE'),'corregida',coalesce(a.corregida,false),'motivo',a.motivo,
        'justificacion',a."tipoJustificacion") order by c.fecha,c.hora_inicio,c.id) filter(where c.id is not null),'[]') as sesiones
      from cursos curso left join "requisitosCurso" r on r."cursoId"=curso.id
      left join classes c on c.curso_id=curso.id and c.estado='PROGRAMADA'
        and c.fecha+c.hora_inicio <= (now() at time zone 'America/Lima')
      left join "estadoAsistencia" a on a."claseId"=c.id and a."usuarioId"=$2
      left join "faltasExcluidas" f on f."claseId"=c.id and f."usuarioId"=$2
      where curso.id=$1 and "tieneAccesoCurso"(curso.id,$2)
      group by curso.id,r."justificacionesMaximas"`, [id,usuario])).rows[0];
  },
  async planilla(id: string, porCurso: boolean, instructor: number | null) {
    return conTransaccion(pool, async db => {
      await db.query("set transaction isolation level repeatable read read only");
      const origen = porCurso ? "cursos" : "classes";
      const permiso = await db.query(`select 1 from ${origen} where id=$1 and ($2::bigint is null or instructor_id=$2)`, [id,instructor]);
      if (!permiso.rowCount) return null;
      return (await db.query<{ sesion: string; fecha: string; nombre: string; dni: string | null; estado: string; corregida: boolean }>(
        `select c.nombre as sesion,to_char(c.fecha,'DD/MM/YYYY') as fecha,u.name as nombre,u.dni,a.estado,a.corregida
         from classes c join "estadoAsistencia" a on a."claseId"=c.id join users u on u.id=a."usuarioId"
         where ${porCurso ? "c.curso_id" : "c.id"}=$1 and c.estado='PROGRAMADA' and ${matriculado}
         order by c.fecha,c.hora_inicio,c.id,u.name,u.id`, [id])).rows;
    });
  }
};
