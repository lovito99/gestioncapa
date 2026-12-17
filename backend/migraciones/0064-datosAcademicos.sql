-- HU-59. Las cuentas anteriores conservan el bloque vacío hasta que lo complete su titular.
alter table users
  add column "gradoAcademico" varchar(20),
  add column especialidad varchar(100),
  add column "tieneTitulo" boolean,
  add column "numeroTitulo" varchar(30),
  add constraint "formacionCompleta" check (
    ("gradoAcademico" is null and especialidad is null and "tieneTitulo" is null and "numeroTitulo" is null)
    or (
      "gradoAcademico" is not null and "gradoAcademico" in ('BACHILLER','LICENCIATURA','MAESTRIA','DOCTORADO')
      and especialidad is not null and btrim(especialidad) <> ''
      and (("tieneTitulo" is false and "numeroTitulo" is null)
        or ("tieneTitulo" is true and "numeroTitulo" is not null and btrim("numeroTitulo") <> ''))
    )
  );
