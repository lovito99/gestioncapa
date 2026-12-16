<<<<<<< HEAD
import { inyectarConLegal } from "../legalFixtures.js";
=======
import { prepararPadron } from './padronPrueba.js';
>>>>>>> main
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { buildApp } from '../../src/app.js';
import { revisarCuposMinimos } from '../../src/repositories/cursos/convocatoriasRepository.js';
import { registrarEfectivo } from '../../src/repositories/pagos/pagosRepository.js';
import { pool } from '../../src/shared/database.js';
import { migrar } from '../../src/shared/migraciones.js';
import { redis } from '../../src/shared/redis.js';

let app: Awaited<ReturnType<typeof buildApp>>;
const usuarios: string[] = [];
const cursos: string[] = [];
const marca = randomUUID();
let hoy: string;
let inicio: string;
let fin: string;
let sugerida: string;

const pedir = (actor: number, method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: object) =>
  inyectarConLegal(app, { method, url, headers: { authorization: `Bearer ${app.jwt.sign({ sub: usuarios[actor] })}` }, ...(payload && { payload }) });

async function crear(titulo: string, opciones: Record<string, unknown>) {
  const respuesta = await pedir(0, 'POST', '/api/cursos', { titulo: `${titulo} ${marca}`, descripcion: 'Curso de prueba',
    modalidad: 'PRESENCIAL', fechaInicio: inicio, fechaFin: fin, horasLectivas: 8, instructorId: usuarios[1],
    cupos: 8, costo: 0, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Material' }], ...opciones });
  assert.equal(respuesta.statusCode, 201, respuesta.body);
  const { id } = respuesta.json() as { id: string };
  cursos.push(id);
  assert.equal((await pedir(0, 'POST', `/api/cursos/${id}/publicar`)).statusCode, 200);
  return id;
}

let retirarPadron: (() => Promise<void>) | undefined;
before(async () => {
  await migrar(pool);
  app = await buildApp();
  const fechas = (await pool.query(`select to_char(dia,'YYYY-MM-DD') as hoy,to_char(dia+7,'YYYY-MM-DD') as inicio,
    to_char(dia+9,'YYYY-MM-DD') as fin,to_char(dia+4,'YYYY-MM-DD') as sugerida from (select (now() at time zone 'America/Lima')::date as dia) d`)).rows[0];
  ({ hoy, inicio, fin, sugerida } = fechas);
  for (const [indice, rol] of ['admin', 'instructor', 'agremiado', 'agremiado', 'agremiado'].entries()) {
    usuarios.push((await pool.query<{ id: string }>(`insert into users(name,email,password_hash,role)
      values($1,$2,'prueba',$3) returning id::text`, [`Persona ${indice}`, `${marca}-${indice}@prueba.local`, rol])).rows[0]!.id);
  }
  retirarPadron = await prepararPadron(usuarios);
});

after(async () => {
  await retirarPadron?.();
  try {
    await pool.query(`delete from "solicitudesPagoCancelado" where "pagoId" in (select id from "obligacionesPago" where "cursoId"=any($1::bigint[]))`, [cursos]);
    await pool.query(`delete from "hechosPago" where "pagoId" in (select id from "obligacionesPago" where "cursoId"=any($1::bigint[]))`, [cursos]);
    await pool.query(`delete from "recepcionesEfectivo" where "operacionId" in (select o.id from "operacionesPago" o join "obligacionesPago" p on p.id=o."pagoId" where p."cursoId"=any($1::bigint[]))`, [cursos]);
    await pool.query(`delete from "auditoriaPagos" where "pagoId" in (select id from "obligacionesPago" where "cursoId"=any($1::bigint[]))`, [cursos]);
    await pool.query(`delete from "operacionesPago" where "pagoId" in (select id from "obligacionesPago" where "cursoId"=any($1::bigint[]))`, [cursos]);
    await pool.query(`update "intentosInscripcion" set "pagoId"=null where "cursoId"=any($1::bigint[])`, [cursos]);
    await pool.query(`delete from "obligacionesPago" where "cursoId"=any($1::bigint[])`, [cursos]);
    await pool.query('delete from classes where curso_id=any($1::bigint[])', [cursos]);
    await pool.query('delete from cursos where id=any($1::bigint[])', [cursos]);
    await pool.query('delete from users where id=any($1::bigint[])', [usuarios]);
  } finally {
    await app?.close();
    await pool.end();
    redis.disconnect();
  }
});

test('HU-42: sugiere el corte tres días antes y exime al curso grabado', async () => {
  const curso = await crear('Curso con cupo', { cupoMinimo: 2 });
  const respuesta = await pedir(0, 'GET', `/api/admin/cursos/${curso}/convocatoria`);
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  assert.equal(respuesta.json().corteEfectivo, sugerida);
  const sesion = await pedir(0, 'POST', `/api/cursos/${curso}/sesiones`, {
    nombre: 'Primera sesión', fecha: fin, horaInicio: '08:00', horaFin: '09:00', lugar: 'Aula de prueba',
  });
  assert.equal(sesion.statusCode, 201, sesion.body);
  const corteReal = (await pool.query<{ fecha: string }>(`select to_char($1::date-3,'YYYY-MM-DD') as fecha`, [fin])).rows[0]!.fecha;
  assert.equal((await pedir(0, 'GET', `/api/admin/cursos/${curso}/convocatoria`)).json().corteEfectivo, corteReal);
  const grabado = await crear('Grabado', { modalidad: 'GRABADO' });
  const estado = (await pedir(0, 'GET', `/api/admin/cursos/${grabado}/convocatoria`)).json();
  assert.equal(estado.cupoMinimo, null);
  assert.equal((await pedir(0, 'PUT', `/api/admin/cursos/${grabado}/convocatoria`, { cupoMinimo: 2, fechaCorte: hoy, version: 0 })).statusCode, 409);
});

test('HU-42: alerta una sola vez, conserva inscripciones tras postergar y registra las opciones de pagos cancelados', async () => {
  const curso = await crear('Cupo insuficiente', { cupoMinimo: 4, fechaCorte: hoy, costo: 40, modalidadCobro: 'PREVIO', plazoPagoMinutos: 240 });
  const destino = await crear('Curso alternativo', { costo: 40, modalidadCobro: 'PREVIO', plazoPagoMinutos: 240 });
  const ruta = `/api/admin/cursos/${curso}/convocatoria`;
  let pagoId = '';
  for (const actor of [2, 3, 4]) {
    const alta = await pedir(actor, 'POST', `/api/cursos/${curso}/inscribirme`, { versionCobro: 1 });
    assert.equal(alta.statusCode, 201, alta.body);
    if (actor === 4) continue;
    pagoId = alta.json().pagoId;
    await registrarEfectivo(pagoId, Number(usuarios[0]), `${marca}-${actor}`);
  }
  await Promise.all([revisarCuposMinimos(), revisarCuposMinimos()]);
  const avisos = (await pool.query(`select tipo,"usuarioId"::text from "notificacionesCorreo" where "cursoId"=$1 and tipo='CUPO_MINIMO'`, [curso])).rows;
  assert.equal(avisos.filter(aviso => aviso.usuarioId === usuarios[0]).length, 1);
  const estado = (await pedir(0, 'GET', ruta)).json();
  assert.equal(estado.alerta, true);
  assert.equal(estado.confirmados, 2);
  assert.equal((await pedir(2, 'POST', `${ruta}/decidir`, { decision: 'POSTERGADA', version: 0, motivo: 'Cupo bajo' })).statusCode, 403);
  assert.equal((await pedir(0, 'POST', `${ruta}/decidir`, { decision: 'POSTERGADA', version: 0 })).statusCode, 422);
  const postergada = await pedir(0, 'POST', `${ruta}/decidir`, { decision: 'POSTERGADA', version: 0, motivo: 'Cupo bajo' });
  assert.equal(postergada.statusCode, 200, postergada.body);
  assert.equal(postergada.json().confirmados, 2);
  assert.equal((await inyectarConLegal(app, { url: `/api/publico/cursos/${curso}` })).statusCode, 404);
  const programa = await pedir(0, 'POST', `/api/cursos/${curso}/sesiones`, {
    nombre: 'Nueva sesión', fecha: inicio, horaInicio: '08:00', horaFin: '09:00', lugar: 'Aula de prueba',
  });
  assert.equal(programa.statusCode, 201, programa.body);
  const confirma = await pedir(0, 'POST', `${ruta}/decidir`, { decision: 'CONFIRMADA', version: 1 });
  assert.equal(confirma.statusCode, 200, confirma.body);
  const cancelacion = { decision: 'CANCELADA', version: 2, motivo: 'El local dejó de estar disponible.' };
  const decisiones = await Promise.all([
    pedir(0, 'POST', `${ruta}/decidir`, cancelacion),
    pedir(0, 'POST', `${ruta}/decidir`, cancelacion),
  ]);
  assert.deepEqual(decisiones.map(respuesta => respuesta.statusCode).sort(), [200, 409], decisiones.map(respuesta => respuesta.body).join('\n'));
  const sesiones = (await pool.query('select estado from classes where curso_id=$1', [curso])).rows;
  assert.deepEqual(sesiones, [{ estado: 'CANCELADA' }]);
  const correos = (await pool.query(`select tipo,count(*)::int as total from "notificacionesCorreo" where "cursoId"=$1
    and tipo in ('CURSO_POSTERGADO','CURSO_CANCELADO') group by tipo order by tipo`, [curso])).rows;
  assert.deepEqual(correos, [{ tipo: 'CURSO_CANCELADO', total: 3 }, { tipo: 'CURSO_POSTERGADO', total: 3 }]);
  const datos = (await pedir(3, 'GET', `/api/cursos/${curso}/mi-convocatoria`)).json();
  assert.equal(datos.pagos[0].id, pagoId);
  assert.equal((await pedir(4, 'POST', `/api/pagos/${pagoId}/opcion-cancelacion`, { opcion: 'DEVOLUCION' })).statusCode, 404);
  const traslado = { opcion: 'TRASLADO', destinoId: destino };
  assert.equal((await pedir(3, 'POST', `/api/pagos/${pagoId}/opcion-cancelacion`, traslado)).json().estado, 'PENDIENTE');
  assert.equal((await pedir(3, 'POST', `/api/pagos/${pagoId}/opcion-cancelacion`, traslado)).statusCode, 200);
  assert.equal((await pedir(3, 'POST', `/api/pagos/${pagoId}/opcion-cancelacion`, { opcion: 'DEVOLUCION' })).statusCode, 409);
  const otro = (await pedir(2, 'GET', `/api/cursos/${curso}/mi-convocatoria`)).json().pagos[0].id;
  assert.equal((await pedir(2, 'POST', `/api/pagos/${otro}/opcion-cancelacion`, { opcion: 'DEVOLUCION' })).statusCode, 200);
  assert.equal((await pedir(0, 'PATCH', `/api/admin/pagos/${pagoId}/opcion-cancelacion`, { estado: 'ATENDIDA', resolucion: 'Registro de caja de prueba' })).statusCode, 200);
  const final = (await pedir(3, 'GET', `/api/cursos/${curso}/mi-convocatoria`)).json();
  assert.equal(final.pagos[0].solicitud.estado, 'ATENDIDA');
});
