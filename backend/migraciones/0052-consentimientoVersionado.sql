create table "documentosConsentimiento" (
  version varchar(40) primary key check (version ~ '^[a-zA-Z0-9][a-zA-Z0-9.-]{0,39}$'),
  terminos text not null check (length(trim(terminos)) between 1 and 40000),
  privacidad text not null check (length(trim(privacidad)) between 1 and 40000),
  vigente boolean not null default false
);

create unique index "documentoConsentimientoVigente" on "documentosConsentimiento"(vigente) where vigente;

create function "conservarTextoConsentimiento"() returns trigger language plpgsql as $$
begin
  if (new.version,new.terminos,new.privacidad) is distinct from (old.version,old.terminos,old.privacidad) then
    raise exception 'El texto de consentimiento publicado requiere una nueva versión' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger "textoConsentimientoInmutable" before update on "documentosConsentimiento"
  for each row execute function "conservarTextoConsentimiento"();

alter table "auditoriaRegistro" add column "versionTerminos" varchar(40) references "documentosConsentimiento"(version);
alter table "auditoriaRegistro" drop constraint "auditoriaRegistro_accion_check";
alter table "auditoriaRegistro" add constraint "accionConsentimientoValida" check (
  accion='REGISTRO_DOCENTE' or (accion='ACEPTACION_TERMINOS' and "versionTerminos" is not null)
);
alter table "auditoriaRegistro" add constraint "aceptacionPorVersion" unique ("usuarioId", "versionTerminos");
