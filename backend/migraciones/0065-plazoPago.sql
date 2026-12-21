-- HU-60. El cierre general es opcional y nunca se aplica a grabados ni a constancias.
alter table cursos add column "limitePago" timestamptz,
  add constraint "limiteSoloPagoPrevio" check ("limitePago" is null or
    (modalidad <> 'GRABADO' and "modalidadCobro" is not distinct from 'PREVIO'));

-- La evidencia del plazo es la recepción por el servidor, no la fecha declarada por el docente.
create function "transferenciaEnPlazo"(pago bigint, vence timestamptz, situacion text)
returns boolean language sql stable as $$
  select exists(select 1 from "operacionesPago" o where o."pagoId"=pago
    and o.medio='TRANSFERENCIA' and o.estado=situacion and o."creadoEn"<vence)
$$;

-- Se conserva la fecha real de aprobación, incluso si la revisión termina después del cierre.
create or replace function "aplicarPagoReserva"() returns trigger language plpgsql as $$
declare intento "intentosInscripcion"%rowtype; operacion uuid; referenciaPago text;
begin
  if new.estado<>'PAGADO' or old.estado='PAGADO' or new.concepto<>'CURSO' then return new; end if;
  select * into intento from "intentosInscripcion" where id=new."intentoId" for update;
  if not found then return new; end if;
  if intento.estado='PENDIENTE_PAGO' and (new."pagadoEn"<intento."venceEn"
    or (new.medio='TRANSFERENCIA' and "transferenciaEnPlazo"(new.id,intento."venceEn",'CONFIRMADO')))
    and exists(select 1 from cursos where id=intento."cursoId" and estado='PUBLICADO')
    and exists(select 1 from inscripciones_curso where curso_id=intento."cursoId" and usuario_id=intento."usuarioId" and "intentoId"=intento.id)
  then
    update "intentosInscripcion" set estado='EN_CURSO' where id=intento.id;
    update inscripciones_curso set estado='EN_CURSO' where "intentoId"=intento.id;
    insert into enrollments(class_id,user_id) select id,intento."usuarioId" from classes
      where curso_id=intento."cursoId" and estado='PROGRAMADA' on conflict do nothing;
  else
    if intento.estado='PENDIENTE_PAGO' and intento."venceEn"<=new."pagadoEn" then
      update "intentosInscripcion" set estado='CANCELADA',"canceladoEn"=clock_timestamp() where id=intento.id;
      update inscripciones_curso set estado='CANCELADA' where "intentoId"=intento.id;
    end if;
    select "operacionId",referencia into operacion,referenciaPago from "hechosPago" where "pagoId"=new.id order by id limit 1;
    update "hechosPago" set "requiereConciliacion"=true where "pagoId"=new.id;
    if operacion is not null then
      insert into "incidenciasPago"("pagoId","operacionId",motivo,referencia,"importeCentimos",moneda)
        values(new.id,operacion,'TARDIO',referenciaPago,new."importeCentimos",new.moneda) on conflict do nothing;
    end if;
  end if;
  return new;
end $$;

create or replace function "tieneAccesoCurso"(curso bigint,persona bigint) returns boolean language sql stable as $$
  select exists(select 1 from inscripciones_curso i left join "intentosInscripcion" t on t.id=i."intentoId"
    where i.curso_id=curso and i.usuario_id=persona and i.estado in ('EN_CURSO','TERMINADO')
    and (i."intentoId" is null or (t.estado in ('EN_CURSO','TERMINADO') and (t."modalidadCobro"<>'PREVIO'
      or exists(select 1 from "obligacionesPago" p where p.id=t."pagoId" and p.estado='PAGADO' and
        (p."pagadoEn"<t."venceEn" or (p.medio='TRANSFERENCIA' and "transferenciaEnPlazo"(p.id,t."venceEn",'CONFIRMADO'))))))));
$$;

create or replace function "paqueteVigente"(pago bigint, instante timestamptz) returns boolean language sql stable as $$
  select count(*)>=2 and count(i."intentoId")=count(*)
  from "obligacionesPago" p join "cursosPaquete" cp on cp."paqueteId"=p."paqueteId"
  join cursos c on c.id=cp."cursoId"
  left join "intentosInscripcion" t on t."pagoId"=p.id and t."cursoId"=c.id and t."usuarioId"=p."usuarioId"
  left join inscripciones_curso i on i."intentoId"=t.id and i.estado='PENDIENTE_PAGO'
    and t.estado='PENDIENTE_PAGO' and (t."venceEn">instante
      or (p.medio='TRANSFERENCIA' and "transferenciaEnPlazo"(p.id,t."venceEn",'CONFIRMADO')))
    and c.estado='PUBLICADO' and c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA')
  where p.id=pago
$$;
