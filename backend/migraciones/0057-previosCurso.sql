-- HU-38. Exigir un previo no debe activar la política de evaluación de HU-44.
lock table "requisitosCurso" in access exclusive mode;

create table "previosCurso" (
  "cursoId" bigint primary key references cursos(id) on delete cascade,
  "previoId" bigint not null references cursos(id) on delete restrict,
  administrado boolean not null default false,
  check ("cursoId" <> "previoId")
);

-- La migración se ejecuta en una transacción. Se conserva cada vínculo del instructor.
insert into "previosCurso" ("cursoId","previoId")
select "cursoId","previoId" from "requisitosCurso" where "previoId" is not null;

alter table "requisitosCurso" drop column "previoId";
create index "cursosPorPrevio" on "previosCurso" ("previoId");
