-- Una autorización por agotamiento. El intento previo identifica también el curso.
create table "intentosAdicionales" (
  "evaluacionId" bigint not null,
  "usuarioId" bigint not null,
  "despuesDe" integer not null,
  "autorizadoPor" bigint not null references users(id),
  "autorizadoEn" timestamptz not null default clock_timestamp(),
  motivo varchar(500) not null check (length(trim(motivo)) > 0),
  primary key ("evaluacionId","usuarioId","despuesDe"),
  foreign key ("evaluacionId","usuarioId","despuesDe")
    references "intentosEvaluacion" ("evaluacionId","usuarioId",numero) on delete cascade
);
