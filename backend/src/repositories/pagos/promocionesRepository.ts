import type { PoolClient } from 'pg';
import { pool } from '../../shared/database.js';
import { conTransaccion } from '../../shared/transaccion.js';
import { ErrorPago } from '../../shared/errorPago.js';
import { transaccionInscripcion } from '../cursos/inscripcionesRepository.js';
import { conPago } from './pagosRepository.js';

export const enTransaccion = <T>(trabajo: (cliente: PoolClient) => Promise<T>) => conTransaccion(pool, trabajo);
export { transaccionInscripcion };

export async function listarCupones() {
  return (await pool.query(`select codigo,"descuentoCentimos"::float8,disponibles,vence::text
    from cupones order by vence desc,codigo`)).rows;
}

export async function crearCupon(datos: { codigo: string; descuentoCentimos: number; usos: number; vence: string }, actor: number) {
  const creado = await pool.query(`insert into cupones(codigo,"descuentoCentimos",disponibles,vence,"creadorId")
    select $1,$2,$3,$4::date,$5 where $4::date >= (clock_timestamp() at time zone 'America/Lima')::date
    on conflict do nothing returning codigo`, [datos.codigo, datos.descuentoCentimos, datos.usos, datos.vence, actor]);
  if (!creado.rowCount) throw new ErrorPago(409, 'CUPON_INVALIDO', 'Revisa que el código sea único y la fecha siga vigente.');
  return creado.rows[0];
}

export function aplicarCupon(id: string, usuario: number, codigo: string) {
  return conPago(id, async (cliente, pago) => {
    if (pago.usuarioId !== String(usuario)) throw new ErrorPago(403, 'SIN_PERMISO', 'Solo el titular puede aplicar el cupón.');
    const orden = (await cliente.query<{ cupon: string | null; disponible: boolean }>(`
      select p.cupon,p.estado='PENDIENTE' and
        not exists(select 1 from "operacionesPago" where "pagoId"=p.id) and
        case when p."paqueteId" is not null then "paqueteVigente"(p.id,clock_timestamp())
          when p.concepto='CONSTANCIA' then exists(select 1 from "entregasConstancia" where "pagoId"=p.id and estado='RETENIDA')
          else exists(select 1 from "intentosInscripcion" t join inscripciones_curso i on i."intentoId"=t.id
            join cursos c on c.id=t."cursoId" where t.id=p."intentoId" and t.estado='PENDIENTE_PAGO'
            and t."venceEn">clock_timestamp() and c.estado='PUBLICADO' and c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA'))
        end as disponible from "obligacionesPago" p where p.id=$1`, [id])).rows[0]!;
    if (orden.cupon === codigo) return { importeCentimos: pago.importeCentimos };
    if (orden.cupon || !orden.disponible) throw new ErrorPago(409, 'PAGO_NO_DISPONIBLE', 'Esta orden ya tiene un cupón o no admite cambios.');
    const cupon = (await cliente.query<{ descuento: number; vigente: boolean; disponibles: number }>(`
      select "descuentoCentimos"::float8 as descuento,vence >= (clock_timestamp() at time zone 'America/Lima')::date as vigente,
        disponibles from cupones where codigo=$1 for update`, [codigo])).rows[0];
    if (!cupon) throw new ErrorPago(404, 'CUPON_NO_EXISTE', 'El cupón no existe. Revisa el código.');
    if (!cupon.vigente) throw new ErrorPago(409, 'CUPON_VENCIDO', 'El cupón ha vencido.');
    if (!cupon.disponibles) throw new ErrorPago(409, 'CUPON_AGOTADO', 'El cupón ya no tiene usos disponibles.');
    const importeCentimos = pago.importeCentimos - cupon.descuento;
    if (importeCentimos <= 0) throw new ErrorPago(422, 'DESCUENTO_INVALIDO', 'El descuento debe ser menor que el importe pendiente.');
    await cliente.query('update cupones set disponibles=disponibles-1 where codigo=$1', [codigo]);
    await cliente.query('update "obligacionesPago" set cupon=$2,"importeCentimos"=$3 where id=$1', [id, codigo, importeCentimos]);
    await cliente.query(`insert into "auditoriaPagos"("pagoId","actorId",accion) values($1,$2,'APLICAR_CUPON')`, [id, usuario]);
    return { importeCentimos };
  });
}

const disponible = `(c."limitePago" is null or c."limitePago">clock_timestamp()) and c.estado='PUBLICADO' and c."modalidadCobro"='PREVIO' and c."estadoConvocatoria" in ('PENDIENTE','CONFIRMADA')`;

export async function listarPaquetes() {
  return (await pool.query(`select p.id::text,p.nombre,p."precioCentimos"::float8,json_agg(c.titulo order by c.id) as cursos
    from paquetes p join "cursosPaquete" cp on cp."paqueteId"=p.id join cursos c on c.id=cp."cursoId"
    group by p.id having bool_and(${disponible}) order by p.id desc`)).rows;
}

export async function crearPaquete(datos: { nombre: string; precioCentimos: number; cursos: string[] }, actor: number) {
  return enTransaccion(async cliente => {
    const cursos = await cliente.query(`select id from cursos c where id=any($1::bigint[]) and ${disponible} order by id for share`, [datos.cursos]);
    if (cursos.rowCount !== datos.cursos.length) throw new ErrorPago(422, 'CURSOS_INVALIDOS', 'Selecciona cursos publicados y activos de pago previo.');
    const paquete = (await cliente.query<{ id: string }>(`insert into paquetes(nombre,"precioCentimos","creadorId")
      values($1,$2,$3) returning id::text`, [datos.nombre, datos.precioCentimos, actor])).rows[0]!;
    await cliente.query('insert into "cursosPaquete"("paqueteId","cursoId") select $1,unnest($2::bigint[])', [paquete.id, datos.cursos]);
    return paquete;
  });
}

export async function bloquearCursos(cliente: PoolClient, id: string) {
  const cursos = (await cliente.query<{ id: string; versionCobro: number; precio: number; plazo: number; disponible: boolean }>(`
    select c.id::text,c."versionCobro",p."precioCentimos"::float8 as precio,c."plazoPagoMinutos" as plazo,
      (${disponible}) as disponible from paquetes p join "cursosPaquete" cp on cp."paqueteId"=p.id
    join cursos c on c.id=cp."cursoId" where p.id=$1 order by c.id for update of c`, [id])).rows;
  if (!cursos.length) throw new ErrorPago(404, 'PAQUETE_NO_EXISTE', 'El paquete no existe.');
  if (cursos.some(c => !c.disponible)) throw new ErrorPago(409, 'PAQUETE_NO_DISPONIBLE', 'Algún curso del paquete ya no está disponible.');
  return cursos;
}

export async function reservaAnterior(cliente: PoolClient, id: string, usuario: number) {
  return (await cliente.query<{ pagoId: string; cursoId: string }>(`select id::text as "pagoId","cursoId"::text
    from "obligacionesPago" where "paqueteId"=$1 and "usuarioId"=$2 and estado='PENDIENTE'
    and "paqueteVigente"(id,clock_timestamp()) limit 1`, [id, usuario])).rows[0];
}

export async function vincularReservas(cliente: PoolClient, paquete: string, pago: string, intentos: string[]) {
  await cliente.query('update "obligacionesPago" set "paqueteId"=$2 where id=$1', [pago, paquete]);
  await cliente.query(`update "intentosInscripcion" set "pagoId"=$1,
    "venceEn"=(select min("venceEn") from "intentosInscripcion" where id=any($2::uuid[]))
    where id=any($2::uuid[])`, [pago, intentos]);
}
