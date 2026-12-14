alter table users add column "versionSesion" integer not null default 0 check ("versionSesion" >= 0);
alter table users add column "administradorInicial" boolean not null default false;
create unique index "unAdministradorInicial" on users ("administradorInicial") where "administradorInicial";

create table "enlacesCuenta" (
  "usuarioId" bigint not null references users(id) on delete cascade,
  uso varchar(16) not null check (uso in ('RECUPERACION', 'CORREO')),
  huella char(64) not null unique check (huella ~ '^[0-9a-f]{64}$'),
  "venceEn" timestamptz not null,
  "versionSesion" integer not null,
  "correoActual" varchar(180) not null,
  "correoDestino" varchar(180),
  primary key ("usuarioId", uso),
  check ((uso = 'CORREO') = ("correoDestino" is not null))
);

-- El valor de ADMIN_EMAIL identifica el alta, no la cuenta después de un cambio de correo.
create function "asegurarAdministradorInicial"(nombreInicial text, correoConfigurado text, hashInicial text)
returns text language plpgsql as $$
declare correoVigente text;
begin
  perform pg_advisory_xact_lock(351427);
  select email into correoVigente from users where "administradorInicial";
  if found then return correoVigente; end if;

  update users set "administradorInicial" = true
    where lower(email) = correoConfigurado and role = 'admin'
    returning email into correoVigente;
  if found then return correoVigente; end if;

  insert into users(name, email, password_hash, role, "administradorInicial")
    values(nombreInicial, correoConfigurado, hashInicial, 'admin', true)
    on conflict do nothing;
  return correoConfigurado;
end;
$$;
