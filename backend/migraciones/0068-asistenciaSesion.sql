-- HU-62. Las marcas de puerta, QR y reunión permanecen en attendances.
alter table classes add column "modoAsistencia" text not null default 'AUTOMATICA'
  check ("modoAsistencia" in ('AUTOMATICA','MANUAL'));

create function "plazoAsistenciaVencido"(date,time) returns boolean language sql stable as $$
  select statement_timestamp() >= (($1+$2) at time zone 'America/Lima') + interval '48 hours'
$$;

-- Identificadores históricos sin borrado en cascada, incluso al retirar la matrícula.
create table "cambiosAsistencia" (
  id bigserial primary key,
  "claseId" bigint not null,
  "usuarioId" bigint not null,
  "autorId" bigint not null,
  anterior text not null check (anterior in ('PRESENTE','AUSENTE','JUSTIFICADA')),
  nuevo text not null check (nuevo in ('PRESENTE','AUSENTE','JUSTIFICADA')),
  motivo text not null check (length(btrim(motivo)) between 1 and 500),
  fecha timestamptz not null default clock_timestamp(),
  ip inet not null,
  corregida boolean not null,
  "sinEvidencia" boolean not null default false,
  "tipoJustificacion" text check ("tipoJustificacion" in ('PERMISO_PREVIO','JUSTIFICACION_POSTERIOR')),
  check ((nuevo='JUSTIFICADA') = ("tipoJustificacion" is not null))
);
create index "ultimoCambioAsistencia" on "cambiosAsistencia" ("claseId","usuarioId",id desc);

create table "cambiosModoAsistencia" (
  id bigserial primary key, "claseId" bigint not null, "autorId" bigint not null,
  anterior text not null, nuevo text not null, motivo text not null,
  fecha timestamptz not null default clock_timestamp(), ip inet not null
);

create function "impedirEdicionAsistencia"() returns trigger language plpgsql as $$
begin
  raise exception 'El historial de asistencia es inmutable';
end $$;
create trigger "protegerCambios" before update or delete or truncate on "cambiosAsistencia"
  for each statement execute function "impedirEdicionAsistencia"();
create trigger "protegerModos" before update or delete or truncate on "cambiosModoAsistencia"
  for each statement execute function "impedirEdicionAsistencia"();

create table "sustentosAsistencia" (
  "cambioId" bigint primary key references "cambiosAsistencia"(id),
  "claseId" bigint not null references classes(id) on delete cascade,
  tipo text not null check (tipo in ('application/pdf','image/png','image/jpeg')),
  contenido bytea not null check (octet_length(contenido) between 1 and 5242880)
);

-- HU-65 conserva su contrato y registra las justificaciones en la misma secuencia de decisiones.
insert into "cambiosAsistencia" ("claseId","usuarioId","autorId",anterior,nuevo,motivo,fecha,ip,corregida,"tipoJustificacion")
  select j."claseId",i.usuario_id,j."autorId",'AUSENTE','JUSTIFICADA',j.motivo,j.fecha,j.ip,true,'JUSTIFICACION_POSTERIOR'
  from "justificacionesTardias" j join inscripciones_curso i on i."intentoId"=j."intentoId"
  where not exists (select 1 from attendances a where a.class_id=j."claseId" and a.user_id=i.usuario_id);

create function "auditarJustificacionTardia"() returns trigger language plpgsql as $$
begin
  insert into "cambiosAsistencia" ("claseId","usuarioId","autorId",anterior,nuevo,motivo,fecha,ip,corregida,"tipoJustificacion")
    select new."claseId",i.usuario_id,new."autorId",'AUSENTE','JUSTIFICADA',new.motivo,new.fecha,new.ip,true,'JUSTIFICACION_POSTERIOR'
    from inscripciones_curso i where i."intentoId"=new."intentoId";
  return new;
end $$;
create trigger "registrarJustificacionTardia" after insert on "justificacionesTardias"
  for each row execute function "auditarJustificacionTardia"();

create view "estadoAsistencia" as
select e.class_id as "claseId",e.user_id as "usuarioId",d.id as "cambioId",a.origen as evidencia,
  coalesce(d.nuevo,case when c."modoAsistencia"='AUTOMATICA' and a.id is not null then 'PRESENTE' else 'AUSENTE' end) as estado,
  coalesce(d.corregida,false) as corregida,d.motivo,d."tipoJustificacion",coalesce(d."sinEvidencia",false) as "sinEvidencia",
  case when d.nuevo='PRESENTE' then d.fecha at time zone 'America/Lima'
       when d.id is null and c."modoAsistencia"='AUTOMATICA' then a.timestamp_lima end as timestamp_lima,
  coalesce(-d.id,a.id) as id, coalesce(d."autorId",a.created_by) as created_by,
  case when d.id is not null then 'MANUAL' else a.origen end as origen
from enrollments e join classes c on c.id=e.class_id
left join attendances a on a.class_id=e.class_id and a.user_id=e.user_id
left join lateral (
  select * from "cambiosAsistencia" x where x."claseId"=e.class_id and x."usuarioId"=e.user_id
  order by x.id desc limit 1
) d on true;

create view "asistenciasEfectivas" as
  select id,"claseId" as class_id,"usuarioId" as user_id,timestamp_lima,created_by,origen
  from "estadoAsistencia" where estado='PRESENTE';

create or replace view "faltasExcluidas" as
  select "claseId","usuarioId" from (
    select a."claseId",a."usuarioId",coalesce(r."justificacionesMaximas",1) as tope,
      row_number() over(partition by s.curso_id,a."usuarioId" order by s.fecha,s.hora_inicio,s.id) as orden
    from "estadoAsistencia" a join classes s on s.id=a."claseId" and s.estado='PROGRAMADA'
    left join "requisitosCurso" r on r."cursoId"=s.curso_id
    where a.estado='JUSTIFICADA' and s.curso_id is not null
  ) justificadas where orden<=tope;
