-- No publica textos ni convierte auditorías históricas en consentimientos nuevos.
create table "versionesLegales" (
  revision uuid primary key,
  terminos jsonb not null check (jsonb_typeof(terminos)='object'),
  privacidad jsonb not null check (jsonb_typeof(privacidad)='object'),
  "referenciaAprobacion" text not null check (length(trim("referenciaAprobacion"))>0),
  "publicadaEn" timestamptz not null default now()
);
create function "impedirCambioVersionLegal"() returns trigger language plpgsql as $$
begin
  raise exception 'Una versión legal publicada es inmutable';
end $$;
create trigger "versionLegalInmutable" before update or delete on "versionesLegales"
  for each row execute function "impedirCambioVersionLegal"();

create table "politicaLegal" (
  id boolean primary key default true check (id),
  revision uuid references "versionesLegales"(revision)
);
insert into "politicaLegal"(id) values(true);

create table "aceptacionesLegales" (
  id uuid primary key default gen_random_uuid(),
  "usuarioId" bigint references users(id) on delete set null,
  revision uuid not null references "versionesLegales"(revision),
  "aceptaTerminos" boolean not null check ("aceptaTerminos"),
  "aceptaPrivacidad" boolean not null check ("aceptaPrivacidad"),
  "aceptadaEn" timestamptz not null default now(),
  unique("usuarioId",revision)
);
