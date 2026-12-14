alter table cursos
  add column "cupoMinimo" integer check ("cupoMinimo" between 1 and cupos),
  add column "fechaCorte" date,
  add column "estadoConvocatoria" varchar(12) not null default 'PENDIENTE'
    check ("estadoConvocatoria" in ('PENDIENTE','CONFIRMADA','POSTERGADA','CANCELADA')),
  add column "versionConvocatoria" integer not null default 0,
  add column "alertadaEn" timestamptz,
  add constraint "configuracionConvocatoriaValida" check (
    ("cupoMinimo" is not null or "fechaCorte" is null) and
    (modalidad <> 'GRABADO' or ("cupoMinimo" is null and "estadoConvocatoria"='PENDIENTE'))
  );

create index "convocatoriasPorRevisar" on cursos(id)
  where estado='PUBLICADO' and "estadoConvocatoria"='PENDIENTE' and "cupoMinimo" is not null and "alertadaEn" is null;

create table "decisionesConvocatoria" (
  id uuid primary key default gen_random_uuid(),
  "cursoId" bigint not null references cursos(id) on delete cascade,
  "actorId" bigint not null references users(id),
  estado varchar(12) not null check (estado in ('CONFIRMADA','POSTERGADA','CANCELADA')),
  motivo text,
  "creadaEn" timestamptz not null default clock_timestamp(),
  check (estado='CONFIRMADA' or (motivo is not null and length(trim(motivo)) between 1 and 1000))
);
create index "decisionesPorCurso" on "decisionesConvocatoria"("cursoId","creadaEn" desc);

create table "solicitudesPagoCancelado" (
  "pagoId" bigint primary key references "obligacionesPago"(id),
  opcion varchar(12) not null check (opcion in ('TRASLADO','DEVOLUCION')),
  "destinoId" bigint references cursos(id),
  estado varchar(12) not null default 'PENDIENTE' check (estado in ('PENDIENTE','ATENDIDA','RECHAZADA')),
  "creadaEn" timestamptz not null default clock_timestamp(),
  "resueltaEn" timestamptz,
  "resueltaPor" bigint references users(id),
  resolucion text,
  check ((opcion='TRASLADO') = ("destinoId" is not null)),
  check ((estado='PENDIENTE' and "resueltaEn" is null and "resueltaPor" is null and resolucion is null)
    or (estado<>'PENDIENTE' and "resueltaEn" is not null and "resueltaPor" is not null and resolucion is not null))
);

alter table "notificacionesCorreo" drop constraint "notificacionesCorreo_tipo_check";
alter table "notificacionesCorreo" add constraint "notificacionesCorreo_tipo_check"
  check (tipo in ('INSCRIPCION_CONFIRMADA','CAMBIO_SESION','CONSTANCIA_EMITIDA','CUPO_MINIMO','CURSO_POSTERGADO','CURSO_CANCELADO','CURSO_CONFIRMADO'));
