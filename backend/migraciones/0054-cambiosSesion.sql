-- Las cancelaciones históricas pueden carecer de motivo.
alter table classes add column "motivoCancelacion" text
  check ("motivoCancelacion" is null or
    (estado='CANCELADA' and length(btrim("motivoCancelacion")) between 1 and 500));

-- Las clases independientes también tienen inscritos.
alter table "notificacionesCorreo" alter column "cursoId" drop not null,
  add column "claseId" bigint references classes(id) on delete cascade,
  add constraint "cursoObligatorioSalvoSesion" check ("cursoId" is not null or (tipo='CAMBIO_SESION' and "claseId" is not null));

create index "avisosDeClase" on "notificacionesCorreo" ("claseId") where "claseId" is not null;

-- También impedir el acceso por enlaces antiguos a salas de clases ya canceladas.
update reuniones r set estado='cancelada' from classes c
  where r."claseIdentificador"=c.id and c.estado='CANCELADA' and r.estado in ('programada','iniciada');
