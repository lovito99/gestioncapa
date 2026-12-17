-- HU-65. El cierre automático sigue las reprogramaciones y cancelaciones.
alter table cursos add column "cierreInscripciones" timestamptz;

create function "cierreDeInscripciones"(curso bigint, configurado timestamptz)
returns timestamptz language sql stable as $$
  select coalesce(configurado, (select (fecha + hora_inicio) at time zone 'America/Lima'
    from classes where curso_id=curso and estado='PROGRAMADA' order by fecha,hora_inicio limit 1))
$$;

-- El intento identifica de forma estable al curso y al colegiado, también si vence una reserva.
create table "inscripcionesTardias" (
  "intentoId" uuid primary key references "intentosInscripcion"(id) on delete cascade,
  "autorId" bigint not null references users(id),
  fecha timestamptz not null default clock_timestamp(),
  motivo text not null check (length(btrim(motivo)) between 1 and 500),
  sobrecupo boolean not null
);

alter table "requisitosCurso" add column "justificacionesMaximas" smallint
  check ("justificacionesMaximas" between 0 and 20);

create table "justificacionesTardias" (
  "intentoId" uuid not null references "inscripcionesTardias"("intentoId") on delete cascade,
  "claseId" bigint not null references classes(id) on delete cascade,
  "autorId" bigint not null references users(id),
  fecha timestamptz not null default clock_timestamp(),
  ip inet not null,
  motivo text not null check (length(btrim(motivo)) between 1 and 500),
  primary key ("intentoId","claseId")
);

-- HU-62. Solo las ausencias justificadas dentro del tope reducen el denominador.
create view "faltasExcluidas" as
  select "claseId","usuarioId" from (
    select j."claseId",i.usuario_id as "usuarioId",coalesce(r."justificacionesMaximas",1) as tope,
      row_number() over(partition by i."intentoId" order by s.fecha,s.hora_inicio,s.id) as orden
    from "justificacionesTardias" j join inscripciones_curso i on j."intentoId"=i."intentoId"
    join classes s on s.id=j."claseId" and s.curso_id=i.curso_id and s.estado='PROGRAMADA'
    left join "requisitosCurso" r on r."cursoId"=i.curso_id
    where not exists(select 1 from attendances a where a.class_id=s.id and a.user_id=i.usuario_id)
  ) justificadas where orden<=tope;
