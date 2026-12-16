-- El historial conserva el resultado original incluso al resolver la solicitud.
create table "verificacionesInscripcion" (
  id bigserial primary key,
  "cursoId" bigint not null references cursos(id) on delete cascade,
  "usuarioId" bigint not null references users(id) on delete cascade,
  "revisorId" bigint references users(id) on delete set null,
  fecha timestamptz not null default clock_timestamp(),
  resultado text not null check (resultado in
    ('HABILITADO','INHABILITADO','NO_ENCONTRADO','SIN_VINCULO','SIN_DNI','NO_DISPONIBLE')),
  "versionCobro" integer not null,
  "admiteExternos" boolean not null,
  "tipoPrecio" text check ("tipoPrecio" in ('GENERAL','COLEGIADO')),
  estado text check (estado in ('PENDIENTE','RECHAZADA','RECONFIRMAR','COMPLETADA')),
  check (estado is null or resultado='NO_DISPONIBLE')
);

create unique index "verificacionPendienteUnica" on "verificacionesInscripcion" ("cursoId","usuarioId")
  where estado='PENDIENTE';
create index "verificacionPorTitular" on "verificacionesInscripcion" ("cursoId","usuarioId",id desc);
