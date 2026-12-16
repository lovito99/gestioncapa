-- HU-31. Solo eventos nuevos. El estado de lectura es independiente del correo.
create table "avisosUsuario" (
  id bigint generated always as identity primary key,
  "usuarioId" bigint not null references users(id) on delete cascade,
  tipo text not null,
  "eventoId" text not null,
  "cursoId" bigint references cursos(id) on delete cascade,
  "claseId" bigint references classes(id) on delete cascade,
  "creadoEn" timestamptz not null default clock_timestamp(),
  "leidoEn" timestamptz,
  check ("cursoId" is not null or "claseId" is not null),
  unique ("usuarioId", tipo, "eventoId")
);
create index "avisosPorUsuario" on "avisosUsuario" ("usuarioId", id desc);
create index "avisosSinLeer" on "avisosUsuario" ("usuarioId") where "leidoEn" is null;
