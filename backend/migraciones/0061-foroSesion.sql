create table "mensajesForo" (
  id bigserial primary key,
  "sesionId" bigint not null references classes(id) on delete cascade,
  "autorId" bigint not null references users(id),
  "creadoEn" timestamptz not null default clock_timestamp(),
  "preguntaId" bigint,
  -- Moderar borra el texto y conserva el vínculo de las respuestas.
  texto text check (length(btrim(texto)) between 1 and 2000),
  unique ("sesionId", id),
  foreign key ("sesionId", "preguntaId") references "mensajesForo" ("sesionId", id)
);
