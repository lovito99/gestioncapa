-- La categoría histórica permanece en el curso incluso si se retira del selector.
create table "categoriasCurso" (
  nombre varchar(80) primary key check (length(trim(nombre)) > 0),
  inicial boolean not null default false
);
create unique index "categoriaUnica" on "categoriasCurso" (lower(nombre));

insert into "categoriasCurso" (nombre, inicial) values
  ('Educación', true), ('General', true), ('Seguridad y salud', true), ('Tecnología', true),
  ('Evaluación', false), ('Didáctica', false), ('Gestión escolar', false), ('Tecnología educativa', false);
insert into "categoriasCurso" (nombre)
  select distinct categoria from cursos order by categoria on conflict do nothing;

create table "etiquetasCatalogo" (
  nombre varchar(80) primary key check (length(trim(nombre)) > 0 and lower(trim(nombre)) <> 'gratuito')
);
create unique index "etiquetaUnica" on "etiquetasCatalogo" (lower(nombre));
create table "etiquetasCurso" (
  "cursoId" bigint references cursos(id) on delete cascade,
  etiqueta varchar(80) references "etiquetasCatalogo"(nombre),
  primary key ("cursoId", etiqueta)
);
create index "cursosPorEtiqueta" on "etiquetasCurso" (etiqueta, "cursoId");
