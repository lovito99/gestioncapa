create table programas (
  id bigint generated always as identity primary key,
  nombre varchar(160) not null check (length(trim(nombre)) > 0),
  "horasMinimas" numeric not null check ("horasMinimas" > 0),
  "creadorId" bigint references users(id) on delete set null,
  "creadoEn" timestamptz not null default now()
);
create unique index "nombreProgramaUnico" on programas(lower(nombre));

create table "cursosPrograma" (
  "programaId" bigint not null references programas(id) on delete cascade,
  "cursoId" bigint not null references cursos(id) on delete restrict,
  primary key ("programaId","cursoId")
);
create index "programasPorCurso" on "cursosPrograma" ("cursoId");

-- Los documentos acumulativos se mantienen fuera del historial de horas por curso.
create table "certificadosPrograma" (
  codigo varchar(100) primary key,
  "programaId" bigint not null references programas(id) on delete cascade,
  "usuarioId" bigint not null references users(id) on delete cascade,
  "emitidoEn" timestamptz not null default clock_timestamp(),
  datos jsonb not null,
  estado text not null default 'VALIDO' check (estado in ('VALIDO','ANULADO','REEMPLAZADO')),
  "reemplazadoPor" varchar(100) references "certificadosPrograma"(codigo) deferrable initially deferred,
  check ((estado='REEMPLAZADO') = ("reemplazadoPor" is not null))
);
create unique index "programaVigentePorTitular" on "certificadosPrograma" ("usuarioId","programaId") where estado='VALIDO';
