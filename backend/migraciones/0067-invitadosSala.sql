-- HU-64. La columna histórica salaEsperaHabilitada sigue en desuso.
alter table reuniones add column "salaEspera" text not null default 'INVITADOS'
  check ("salaEspera" in ('INVITADOS', 'TODOS'));

-- La identidad de video es independiente del código y de las cuentas académicas.
create table "invitacionesSala" (
  identificador uuid primary key default gen_random_uuid(),
  "reunionIdentificador" uuid not null references reuniones(identificador) on delete cascade,
  huella text not null unique,
  "usadaEn" timestamptz,
  "avisoGrabacionAceptadoEn" timestamptz,
  conexion text,
  "retiradaEn" timestamptz
);
create index "invitacionesPorSala" on "invitacionesSala" ("reunionIdentificador");
