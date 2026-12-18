import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import { crearProveedorYoutube } from '../../src/providers/lecciones/youtubeProvider.js';
import { pool } from '../../src/shared/database.js';
import { migrar } from '../../src/shared/migraciones.js';
import { crearPdfTexto } from '../../src/shared/pdf.js';
import { redis } from '../../src/shared/redis.js';
import { inyectarConLegal } from '../legalFixtures.js';

let app: FastifyInstance;
let admin: string;
let instructor: string;
let titular: string;
let otro: string;
const usuarios: string[] = [];
const videos = ['AbCdEfGhI01', 'AbCdEfGhI02', 'AbCdEfGhI03'];

async function cuenta(rol: string) {
  const { rows } = await pool.query<{ id: string }>(
    "insert into users(name,email,password_hash,role) values($1,$2,'sin-clave',$1) returning id::text",
    [rol, `${randomUUID()}@aula.test`]);
  usuarios.push(rows[0]!.id);
  return rows[0]!.id;
}

before(async () => {
  assert.equal(env.NODE_ENV, 'test');
  await migrar(pool);
  // Solo se sustituye la respuesta externa. El proveedor valida metadatos e identificadores.
  const consultarYoutube = crearProveedorYoutube('prueba', async () => Response.json({
    items: videos.map(id => ({ id, contentDetails: { duration: 'PT2M' },
      status: { privacyStatus: 'unlisted', uploadStatus: 'processed', embeddable: true },
      snippet: { liveBroadcastContent: 'none' } }))
  }));
  app = await buildApp({ consultarYoutube });
  admin = await cuenta('admin');
  instructor = await cuenta('instructor');
  titular = await cuenta('agremiado');
  otro = await cuenta('agremiado');
});

after(async () => {
  try {
    if (admin) await pool.query('delete from cursos where creador_id=$1', [admin]);
    await pool.query('delete from users where id=any($1::bigint[])', [usuarios]);
  } finally {
    await app?.close();
    await pool.end();
    redis.disconnect();
  }
});

async function pedir(actor: string, method: 'GET' | 'POST' | 'PUT', url: string, esperado: number, payload?: object) {
  const respuesta = await inyectarConLegal(app, { method, url,
    headers: { authorization: `Bearer ${app.jwt.sign({ sub: actor })}` }, ...(payload && { payload }) });
  assert.equal(respuesta.statusCode, esperado, `${method} ${url}: ${respuesta.statusCode}`);
  return respuesta;
}

async function crearCurso() {
  const curso = (await pool.query<{ id: string }>(
    `insert into cursos(creador_id,instructor_id,titulo,horas_lectivas,modalidad,costo,cupos,tipo_certificado,estado,"avanceMedido","modalidadCobro")
     values($1,$2,'Aula grabada',10,'GRABADO',0,5,'APROBACION','PUBLICADO',true,'GRATUITO') returning id::text`,
    [admin, instructor])).rows[0]!.id;
  await pool.query('insert into inscripciones_curso(curso_id,usuario_id) values($1,$2)', [curso, titular]);
  const modulos = (await pool.query<{ id: string }>(
    `insert into modulos_curso(curso_id,titulo,orden) values($1,'Inicio',1),($1,'Cierre',2) returning id::text`, [curso])).rows;
  return { curso, ruta: `/api/cursos/${curso}`, primero: modulos[0]!.id, segundo: modulos[1]!.id };
}

async function video(modulo: string, duracionMs = 10000) {
  return (await pool.query<{ id: string }>(
    `insert into materiales_curso(modulo_id,titulo,tipo,url,obligatorio,"duracionMs")
     values($1,'Video','VIDEO',$2,true,$3) returning id::text`,
    [modulo, `https://aula.test/${modulo}.mp4`, duracionMs])).rows[0]!.id;
}

async function reproducir(ruta: string) {
  const { sesionId } = (await pedir(titular, 'POST', ruta + '/reproducir', 200)).json<{ sesionId: string }>();
  // Simula tiempo transcurrido en el reloj de PostgreSQL sin dormir ni escribir avance.
  await pool.query(`update "sesionesAvance" set "iniciadaEn"=now()-interval '10 seconds',
    "observadaEn"=now()-interval '10 seconds' where id=$1`, [sesionId]);
  return async (secuencia: number, desdeMs: number, hastaMs: number, posicionMs = hastaMs) =>
    (await pedir(titular, 'POST', ruta + '/progreso', 200, { sesionId, secuencia, desdeMs, hastaMs, posicionMs })).json();
}

test('HU-17: persiste segundos únicos y posición al retroceder, y otro inscrito recibe 403', async () => {
  const { curso, ruta, primero } = await crearCurso();
  await pool.query('insert into inscripciones_curso(curso_id,usuario_id) values($1,$2)', [curso, otro]);
  const material = await video(primero);
  const reportar = await reproducir(`${ruta}/avance/materiales/${material}`);
  await reportar(1, 0, 5000);
  await reportar(2, 2000, 4000);
  const avance = (await pedir(titular, 'GET', `${ruta}/avance/${titular}`, 200)).json();
  assert.equal(avance.unidades[0].vistoMs, 5000);
  assert.equal(avance.unidades[0].posicionMs, 4000);
  assert.equal(avance.porcentaje, 50);
  assert.equal((await pedir(otro, 'GET', `${ruta}/avance/${otro}`, 200)).json().porcentaje, 0);
  const ajeno = await pedir(otro, 'GET', `${ruta}/avance/${titular}`, 403);
  assert.equal(ajeno.json().code, 'SIN_PERMISO');
  assert.equal(ajeno.json().unidades, undefined);
});

test('HU-17 y HU-55: el 90 % de cada lección habilita la siguiente y al final el cuestionario', async () => {
  const { ruta, primero, segundo } = await crearCurso();
  const materiales = ruta + '/avance/materiales/';
  const inicial = await video(primero);
  const final = await video(segundo, 5000);
  const preguntas = [1, 2, 3].map(numero => ({
    enunciado: `Pregunta ${numero}`, opciones: ['A', 'B'], correcta: 0
  }));
  const borrador = await pedir(instructor, 'POST', ruta + '/evaluaciones/gestion', 201,
    { titulo: 'Salida', oficial: true, preguntas, leccionesIds: [inicial, final] });
  const salida = `${ruta}/evaluaciones/${borrador.json().id}`;
  await pedir(instructor, 'POST', salida + '/publicar', 200);

  for (const [id, limite] of [[inicial, 9000], [final, 4500]] as const) {
    const reportar = await reproducir(materiales + id);
    const antes = await reportar(1, 0, limite - 1);
    assert.equal(antes.vistoMs, limite - 1);
    assert.equal(antes.completadaEn, null);
    if (id === inicial) {
      const bloqueo = await pedir(titular, 'GET', materiales + final, 403);
      assert.equal(bloqueo.json().code, 'LECCION_BLOQUEADA');
      assert.equal(bloqueo.json().details.leccionId, inicial);
      assert.equal(bloqueo.json().url, undefined);
      await pedir(titular, 'POST', materiales + final + '/reproducir', 403);
    }
    const pendiente = await pedir(titular, 'GET', salida, 409);
    assert.equal(pendiente.json().code, 'LECCIONES_PENDIENTES');
    assert.equal(pendiente.json().preguntas, undefined);
    const intento = await pedir(titular, 'POST', salida + '/intentos', 409, {
      operacionId: randomUUID(), respuestas: [{ preguntaId: randomUUID(), opcionId: randomUUID() }]
    });
    assert.equal(intento.json().code, 'LECCIONES_PENDIENTES');
    const umbral = await reportar(2, limite - 1, limite);
    assert.equal(umbral.vistoMs, limite);
    assert.ok(umbral.completadaEn);
    if (id === inicial) await pedir(titular, 'GET', materiales + final, 200);
  }
  assert.equal((await pedir(titular, 'GET', salida, 200)).json().preguntas.length, 3);
});

test('HU-37: valida enlaces de YouTube y conserva el orden entre módulos para ambos roles', async () => {
  const { ruta, primero, segundo } = await crearCurso();
  const lista = ruta + '/lecciones';
  const agregar = (url: string, moduloId: string, estado: number) =>
    pedir(instructor, 'POST', lista, estado, { titulo: 'Lección', operacionId: randomUUID(), moduloId, url });
  for (const url of [`http://youtu.be/${videos[0]}`, `https://youtube.com.test/watch?v=${videos[0]}`,
    `https://youtube.com/watch?v=${videos[0]}&v=${videos[1]}`, 'https://youtu.be/corto']) {
    const invalida = await agregar(url, primero, 422);
    assert.equal(invalida.json().code, 'VALIDACION');
    assert.ok(invalida.json().fields.url);
  }
  const ausente = await agregar('https://youtu.be/AbCdEfGhI04', primero, 422);
  assert.equal(ausente.json().code, 'VIDEO_YOUTUBE_INVALIDO');
  const ids: string[] = [];
  for (const [indice, id] of videos.entries()) {
    const url = indice ? `https://youtu.be/${id}` : `https://www.youtube.com/watch?v=${id}`;
    const creada = (await agregar(url, indice ? segundo : primero, 201)).json();
    assert.equal(creada.youtubeId, id);
    ids.push(creada.id);
  }
  const { revision } = (await pedir(instructor, 'GET', lista, 200)).json();
  const orden = ids.toReversed();
  await pedir(instructor, 'PUT', lista + '/orden', 200, { revision, ids: orden });
  const obsoleta = await pedir(instructor, 'PUT', lista + '/orden', 409, { revision, ids });
  assert.equal(obsoleta.json().code, 'ORDEN_MODIFICADO');
  for (const actor of [titular, instructor]) {
    const { lecciones } = (await pedir(actor, 'GET', lista, 200)).json<{ lecciones: { id: string }[] }>();
    assert.deepEqual(lecciones.map(leccion => leccion.id), orden);
  }
});

test('HU-37: el PDF se descarga con inscripción vigente y se deniega sin ella o tras cancelarla', async () => {
  const { curso, ruta, primero } = await crearCurso();
  const leccion = await pedir(instructor, 'POST', ruta + '/lecciones', 201,
    { titulo: 'Lección', operacionId: randomUUID(), moduloId: primero, url: `https://youtu.be/${videos[0]}` });
  const url = `${ruta}/lecciones/${leccion.json().id}/pdf`;
  const pdf = crearPdfTexto('Guía', ['Material privado']);
  await pedir(instructor, 'PUT', url, 200, { contenidoBase64: pdf.toString('base64') });
  const descarga = await pedir(titular, 'GET', url, 200);
  assert.equal(descarga.headers['content-type'], 'application/pdf');
  assert.deepEqual(descarga.rawPayload, pdf);
  await pedir(otro, 'GET', url, 403);
  await pool.query("update inscripciones_curso set estado='CANCELADA' where curso_id=$1 and usuario_id=$2", [curso, titular]);
  await pedir(titular, 'GET', url, 403);
});
