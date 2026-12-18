-- HU-66. La grabación no forma parte de los materiales ni del registro de asistencia.
create table "grabacionesSesion" (
  "sesionId" bigint primary key references classes(id) on delete cascade,
  url text not null,
  "youtubeId" varchar(11),
  "duracionSegundos" integer check ("duracionSegundos" > 0),
  "verificadoEn" timestamptz,
  check ("duracionSegundos" is null or ("youtubeId" is not null and "verificadoEn" is not null))
);
create index "grabacionesPorVerificar" on "grabacionesSesion" ("verificadoEn") where "youtubeId" is not null;

-- La bitácora conserva referencias históricas, sin copiar enlaces ni claves de Drive.
create table "cambiosGrabacion" (
  id bigint generated always as identity primary key,
  "cursoId" bigint not null,
  "sesionId" bigint not null,
  "autorId" bigint not null,
  fecha timestamptz not null default clock_timestamp(),
  accion text not null check (accion in ('PUBLICAR','REEMPLAZAR','QUITAR'))
);
