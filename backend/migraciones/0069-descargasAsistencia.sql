-- HU-63. El nombre identifica el recurso y formato, sin copiar los datos de los inscritos.
create table "descargasAsistencia" (
  id bigserial primary key,
  "usuarioId" bigint not null,
  fecha timestamptz not null,
  archivo text not null check (archivo ~ '^(asistencia|planilla)-[0-9]+[.](pdf|xlsx)$')
);
