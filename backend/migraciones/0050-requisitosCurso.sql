create table "requisitosCurso" (
  "cursoId" bigint primary key references cursos(id) on delete cascade,
  porcentaje smallint not null default 80 check (porcentaje between 1 and 90),
  "notaMinima" numeric check ("notaMinima" between 0 and 20),
  documentos boolean not null default false,
  "previoId" bigint references cursos(id) on delete restrict,
  check ("previoId" is distinct from "cursoId")
);

create index "cursosPorPrevio" on "requisitosCurso"("previoId") where "previoId" is not null;
