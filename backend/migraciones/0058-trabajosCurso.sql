-- HU-45. Sin plazo ni nota mínima se conserva la política anterior.
alter table "requisitosCurso"
  add column "plazoTrabajo" timestamptz,
  add column "notaMinimaTrabajo" numeric(4,2) check ("notaMinimaTrabajo" between 0 and 20),
  add check (("plazoTrabajo" is null) = ("notaMinimaTrabajo" is null));

create table "trabajosCurso" (
  "cursoId" bigint not null,
  "usuarioId" bigint not null,
  archivo bytea not null check (octet_length(archivo) between 5 and 5242880),
  "entregadoEn" timestamptz not null default clock_timestamp(),
  nota numeric(4,2) check (nota between 0 and 20),
  comentario text check (length(trim(comentario)) between 1 and 2000),
  "calificadoEn" timestamptz,
  "instructorId" bigint references users(id),
  primary key ("cursoId","usuarioId"),
  foreign key ("cursoId","usuarioId") references inscripciones_curso(curso_id,usuario_id) on delete cascade,
  check (num_nonnulls(nota, comentario, "calificadoEn", "instructorId") in (0,4))
);
