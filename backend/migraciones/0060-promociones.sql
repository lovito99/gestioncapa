create table cupones (
  codigo varchar(40) primary key,
  "descuentoCentimos" bigint not null check ("descuentoCentimos" between 1 and 999999999999),
  vence date not null,
  disponibles integer not null check (disponibles >= 0),
  "creadorId" bigint references users(id) on delete set null
);
create table paquetes (
  id bigint generated always as identity primary key,
  nombre varchar(160) not null check (length(trim(nombre)) > 0),
  "precioCentimos" bigint not null check ("precioCentimos" between 1 and 999999999999),
  "creadorId" bigint references users(id) on delete set null
);
create table "cursosPaquete" (
  "paqueteId" bigint references paquetes(id) on delete cascade,
  "cursoId" bigint references cursos(id) on delete restrict,
  primary key ("paqueteId","cursoId")
);
alter table "obligacionesPago"
  add column "paqueteId" bigint references paquetes(id),
  add column cupon varchar(40) references cupones(codigo);
create index "intentosPorPago" on "intentosInscripcion" ("pagoId") where "pagoId" is not null;

-- Para cobrar o confirmar, cada curso debe conservar su reserva original.
create function "paqueteVigente"(pago bigint, instante timestamptz) returns boolean language sql stable as $$
  select count(*)>=2 and count(i."intentoId")=count(*)
  from "obligacionesPago" p join "cursosPaquete" cp on cp."paqueteId"=p."paqueteId"
  join cursos c on c.id=cp."cursoId"
  left join "intentosInscripcion" t on t."pagoId"=p.id and t."cursoId"=c.id and t."usuarioId"=p."usuarioId"
  left join inscripciones_curso i on i."intentoId"=t.id and i.estado='PENDIENTE_PAGO'
    and t.estado='PENDIENTE_PAGO' and t."venceEn">instante
    and c.estado='PUBLICADO' and c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA')
  where p.id=pago
$$;

-- Conservar la confirmación individual de HU-53 y separar la orden conjunta.
drop trigger "pagoConfirmaReserva" on "obligacionesPago";
create trigger "pagoConfirmaReserva" after update of estado on "obligacionesPago"
  for each row when (new."paqueteId" is null) execute function "aplicarPagoReserva"();

create function "aplicarPagoPaquete"() returns trigger language plpgsql as $$
begin
  if "paqueteVigente"(new.id,new."pagadoEn") then
    update "intentosInscripcion" set estado='EN_CURSO' where "pagoId"=new.id;
    update inscripciones_curso i set estado='EN_CURSO' from "intentosInscripcion" t
      where i."intentoId"=t.id and t."pagoId"=new.id;
    insert into enrollments(class_id,user_id)
      select s.id,t."usuarioId" from classes s join "intentosInscripcion" t on t."cursoId"=s.curso_id
      where t."pagoId"=new.id and s.estado='PROGRAMADA' on conflict do nothing;
  else
    with vencidos as (
      update "intentosInscripcion" set estado='CANCELADA',"canceladoEn"=clock_timestamp()
      where "pagoId"=new.id and estado='PENDIENTE_PAGO' returning id
    ) update inscripciones_curso set estado='CANCELADA' where "intentoId" in (select id from vencidos);
    update "hechosPago" set "requiereConciliacion"=true where "pagoId"=new.id;
    insert into "incidenciasPago"("pagoId","operacionId",motivo,referencia,"importeCentimos",moneda)
      select new.id,"operacionId",'TARDIO',referencia,"importeCentimos",moneda from "hechosPago"
      where "pagoId"=new.id on conflict do nothing;
  end if;
  return new;
end $$;
create trigger "pagoConfirmaPaquete" after update of estado on "obligacionesPago"
  for each row when (new."paqueteId" is not null and old.estado='PENDIENTE' and new.estado='PAGADO')
  execute function "aplicarPagoPaquete"();
