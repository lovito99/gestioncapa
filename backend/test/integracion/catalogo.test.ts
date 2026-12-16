import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { pool } from '../../src/shared/database.js';
import { redis } from '../../src/shared/redis.js';
import { migrar } from '../../src/shared/migraciones.js';
import { env } from '../../src/config/env.js';
import { inyectarConLegal } from '../legalFixtures.js';
import { prepararPadron } from './padronPrueba.js';

let app: FastifyInstance;
const org = String(Date.now()); const otra = String(Number(org)+1);
const personas = new Map<string, { id: string; token: string }>();
let borrador: string;
let totalInicial: number;
const pedir = (persona: string | null, method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, payload?: object) =>
  inyectarConLegal(app, {
    method, url,
    headers: persona ? { authorization: `Bearer ${personas.get(persona)!.token}` } : {},
    ...(payload ? { payload } : {})
  });
async function crear(datos: object = {}, publicar = true, admin = 'admin', docente = 'docente') {
  const gratis=(datos as {costo?:number}).costo===0;
  const r = await pedir(admin,'POST','/api/cursos',{ titulo: 'Curso para inscripción', instructorId: personas.get(docente)!.id, descripcion: 'Descripción del curso', horasLectivas: 16, modalidad: 'VIRTUAL', costo: 25, cupos: 5, tipoCertificado: 'PARTICIPACION', categoria: 'Educación', fechaInicio: '2030-01-01', fechaFin: '2030-01-31', modulos: [{ titulo: 'Introducción' }], modalidadCobro:gratis?'GRATUITO':'PREVIO',plazoPagoMinutos:gratis?null:60, ...datos });
  assert.equal(r.statusCode,201,r.body);
  const curso = r.json(); if (publicar) assert.equal((await pedir(admin,'POST',`/api/cursos/${curso.id}/publicar`)).statusCode,200);
  return curso;
}
const catalogo = (consulta = '', persona = 'a') => pedir(persona,'GET',`/api/catalogo/cursos/pagina${consulta ? '?'+consulta : ''}`);
let retirarPadron: (() => Promise<void>) | undefined;
before(async () => {
  await migrar(pool); app = await buildApp();

  for (const [nombre,rol,organizacion] of [['admin','admin',org],['docente','instructor',org],['a','agremiado',org],['b','agremiado',org],['c','agremiado',org],['adminAjeno','admin',otra],['docenteAjeno','instructor',otra],['ajeno','agremiado',otra]]) {
    const id = (await pool.query<{ id: string }>("insert into users(name,email,password_hash,role) values($1,$2,'sin-clave',$3) returning id::text", [nombre, `hu14-${org}-${nombre}@prueba.local`, rol])).rows[0]!.id;
    personas.set(nombre!,{ id,token: app.jwt.sign({ sub: id }) });
  }
  const catalogoInicial = await catalogo();
  assert.equal(catalogoInicial.statusCode,200,catalogoInicial.body);
  totalInicial = catalogoInicial.json().total;
  for (let i=0;i<8;i++) await crear({ titulo: `HU14 · Capacitación ${i}`, modalidad: i%2 ? 'PRESENCIAL' : 'VIRTUAL', categoria: i%2 ? 'Educación' : 'Tecnología' });
  borrador = (await crear({ titulo: 'HU14 · Capacitación borrador',categoria: 'Solo borrador ' + org },false)).id;
  await crear({ titulo: 'HU14 · Curso ajeno',categoria: 'Educación' },true,'adminAjeno','docenteAjeno');
  retirarPadron = await prepararPadron([...personas.values()].map(persona => persona.id));
});
after(async () => {
  await retirarPadron?.();
  await pool.query('delete from classes where instructor_id=any($1::bigint[])', [[...personas.values()].map(p => p.id)]);
  const ids=[...personas.values()].map(p=>p.id);
  await pool.query('delete from "intentosInscripcion" where "usuarioId"=any($1::bigint[])',[ids]);
  for (const tabla of ['incidenciasPago','auditoriaPagos','hechosPago','operacionesPago','obligacionesPago']) {
    await pool.query(`delete from "${tabla}" where ${tabla==='obligacionesPago'?'"usuarioId"=any($1::bigint[])':'"pagoId" in (select id from "obligacionesPago" where "usuarioId"=any($1::bigint[]))'}`,[ids]);
  }
  await pool.query('delete from cursos where creador_id=any($1::bigint[])', [[...personas.values()].map(p => p.id)]);
  await pool.query('delete from "etiquetasCatalogo" where nombre=any($1::text[])', [['Taller ' + org, 'Dibujo ' + org]]);
  await pool.query('delete from "categoriasCurso" where nombre=any($1::text[])', [['Arte ' + org, 'Concurrente ' + org, 'Solo borrador ' + org]]);
  await pool.query('delete from users where id=any($1::bigint[])', [[...personas.values()].map(p => p.id)]);

  await app?.close(); await pool.end(); redis.disconnect();
});
test('HU-14: búsqueda por nombre sin distinguir tildes y páginas ordenadas sin duplicados', async () => {
  const paginas = [];
  for (let pagina=1;pagina<=3;pagina++) {
    const respuesta = await catalogo(`buscar=CAPACITACION&tamanoPagina=3&pagina=${pagina}`);
    assert.equal(respuesta.statusCode,200,respuesta.body);
    const datos = respuesta.json(); assert.equal(datos.total,8); assert.equal(datos.totalPaginas,3); assert.equal(datos.pagina,pagina);
    assert.equal(datos.items.length,pagina===3 ? 2 : 3); paginas.push(...datos.items);
    assert.equal(respuesta.headers['cache-control'],'private, no-store');
  }
  assert.equal(new Set(paginas.map(c => c.id)).size,8);
  const primero = paginas[0];
  assert.equal(primero.descripcion,'Descripción del curso'); assert.equal(primero.instructorNombre,'docente');
  assert.equal(primero.fechaInicio,'2030-01-01'); assert.equal(primero.fechaFin,'2030-01-31');
  assert.equal(primero.horasLectivas,16); assert.equal(primero.costo,25); assert.equal(primero.cuposDisponibles,5);
  assert.deepEqual((await catalogo('buscar=hu14&pagina=999')).json().items,[]);
});
test('HU-14: filtros combinados y catálogo único del CPPP', async () => {
  const respuesta = await catalogo('buscar=hu14&modalidad=VIRTUAL&categoria=Tecnolog%C3%ADa');
  assert.equal(respuesta.json().total,4);
  assert.ok(respuesta.json().items.every((c: { modalidad: string; categoria: string }) => c.modalidad==='VIRTUAL' && c.categoria==='Tecnología'));
  // El seed de CI también aporta cursos al catálogo único del CPPP.
  const todos = (await catalogo()).json(); assert.equal(todos.total,totalInicial+9);
  const propios = (await catalogo('buscar=hu14&tamanoPagina=50')).json();
  assert.equal(propios.total,9); assert.equal(propios.items.length,9);
  assert.ok(!propios.items.some((c: { id: string }) => c.id===borrador));
  for (const nombre of ['Educación','General','Seguridad y salud','Tecnología']) assert.ok(todos.categorias.includes(nombre));
  assert.ok(!todos.categorias.includes('Solo borrador ' + org));
  assert.equal((await catalogo('','ajeno')).json().total,todos.total);
  assert.equal((await pedir('a','GET',`/api/cursos/${borrador}`)).statusCode,403);
  assert.equal((await pedir(null,'GET','/api/catalogo/cursos/pagina')).statusCode,401);
});
test('HU-14: búsqueda literal y validación de filtros', async () => {
  await crear({ titulo: 'Literal 100%_válido' });
  assert.equal((await catalogo('buscar=100%25_')).json().total,1);
  assert.equal((await catalogo('buscar=%27%20OR%201%3D1')).json().total,0);
  for (const consulta of ['pagina=0','pagina=-1','pagina=1.5','tamanoPagina=51','modalidad=OTRA','categoria=','buscar='+ 'a'.repeat(161)]) assert.equal((await catalogo(consulta)).statusCode,422,consulta);
});
test('HU-14: sin cupos impide inscripción en servidor, repetición idempotente e historial actualizado', async () => {
  const curso = await crear({ titulo: 'Última plaza',cupos: 1, costo: 0 });
  const clase = (await pool.query<{ id: string }>("insert into classes(nombre,instructor_id,fecha,hora_inicio,hora_fin,lugar,curso_id) values('Sesión inscrita',$1,'2030-01-01','08:00','09:00','Virtual',$2) returning id::text", [personas.get('docente')!.id, curso.id])).rows[0]!;
  const ruta = `/api/cursos/${curso.id}/inscribirme`;
  assert.equal((await pedir('a','POST',ruta)).statusCode,201);
  assert.equal((await pedir('a','POST',ruta)).statusCode,200);
  const sinCupo = await pedir('b','POST',ruta); assert.equal(sinCupo.statusCode,409); assert.equal(sinCupo.json().code,'SIN_CUPOS');
  const detalle = (await pedir('b','GET',`/api/cursos/${curso.id}`)).json(); assert.equal(detalle.cuposDisponibles,0); assert.equal(detalle.inscrito,false);
  assert.equal((await pedir('a','GET',`/api/cursos/${curso.id}`)).json().inscrito,true);
  assert.equal((await pool.query('select count(*)::int as total from inscripciones_curso where curso_id=$1',[curso.id])).rows[0].total,1);
  assert.equal((await pool.query('select count(*)::int as total from enrollments where class_id=$1 and user_id=$2',[clase.id,personas.get('a')!.id])).rows[0].total,1);
  const h = (await pedir('a','GET',`/api/colegiados/${personas.get('a')!.id}/historial`)).json(); assert.ok(h.cursos.some((c: { id: string }) => c.id===curso.id));
  await pool.query("update inscripciones_curso set estado='TERMINADO',terminado_en=now() where curso_id=$1 and usuario_id=$2",[curso.id,personas.get('a')!.id]);
  const repetida = await pedir('a','POST',ruta); assert.equal(repetida.statusCode,200); assert.equal(repetida.json().estado,'TERMINADO');
  assert.equal((await pedir('admin','POST',ruta)).statusCode,403);
  assert.equal((await pedir('ajeno','POST',ruta)).statusCode,409);
  assert.equal((await pedir('b','POST',`/api/cursos/${borrador}/inscribirme`)).statusCode,409);
});
test('HU-14: solicitudes concurrentes no sobrepasan la última plaza', async () => {
  const curso = await crear({ titulo: 'Plaza concurrente',cupos: 1 });
  const respuestas = await Promise.all(['a','b','c'].map(p => pedir(p,'POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:curso.versionCobro})));
  assert.deepEqual(respuestas.map(r => r.statusCode).sort(),[201,409,409]);
  assert.equal((await pool.query('select count(*)::int as total from inscripciones_curso where curso_id=$1',[curso.id])).rows[0].total,1);
});
test('HU-14: metadatos opcionales compatibles y fechas inválidas rechazadas', async () => {
  const curso = await crear({ categoria: undefined,fechaInicio: undefined,fechaFin: undefined });
  assert.equal(curso.categoria,'General'); assert.equal(curso.fechaInicio,null); assert.equal(curso.fechaFin,null);
  for (const fechas of [{ fechaInicio: '0000-01-01',fechaFin: '0000-01-02' },{ fechaInicio: '2030-02-30',fechaFin: '2030-03-10' },{ fechaInicio: '2030-02-01',fechaFin: null },{ fechaInicio: '2030-03-10',fechaFin: '2030-03-01' }]) {
    const r = await pedir('admin','POST','/api/cursos',{ titulo: 'Inválido',instructorId: personas.get('docente')!.id,horasLectivas: 1,modalidad: 'VIRTUAL',costo: 0,cupos: 1,tipoCertificado: 'PARTICIPACION',modulos: [{ titulo: 'Módulo' }],...fechas });
    assert.equal(r.statusCode,422,r.body);
  }
});

test('HU-14: detalle publicado incluye solo sus sesiones, ordenadas y sin datos de participantes', async () => {
  const curso = await crear({ modalidad: 'PRESENCIAL' });
  const ajeno = await crear({ modalidad: 'PRESENCIAL' }, true, 'adminAjeno', 'docenteAjeno');
  for (const [id, organizacion, docente, fecha, inicio, fin, estado] of [
    [curso.id, org, 'docente', '2031-04-12', '10:00', '11:00', 'PROGRAMADA'],
    [curso.id, org, 'docente', '2031-04-11', '11:00', '12:00', 'CANCELADA'],
    [curso.id, org, 'docente', '2031-04-11', '08:00', '09:00', 'PROGRAMADA'],
    [ajeno.id, otra, 'docenteAjeno', '2031-04-10', '08:00', '09:00', 'PROGRAMADA'],
  ]) await pool.query("insert into classes(curso_id,instructor_id,nombre,fecha,hora_inicio,hora_fin,lugar,estado)\n    values($1,$2,'Sesión HU14',$3,$4,$5,'Auditorio CPPP',$6)", [id, personas.get(docente!)!.id, fecha, inicio, fin, estado]);
  const respuesta = await pedir('a','GET',`/api/cursos/${curso.id}`);
  assert.equal(respuesta.statusCode,200,respuesta.body);
  const detalle = respuesta.json();
  assert.equal(detalle.modalidad,'PRESENCIAL');
  assert.deepEqual(detalle.sesiones.map((s: { fecha: string; horaInicio: string; lugar: string; estado: string }) => [s.fecha,s.horaInicio,s.lugar,s.estado]), [
    ['2031-04-11','08:00','Auditorio CPPP','PROGRAMADA'],
    ['2031-04-11','11:00','Auditorio CPPP','CANCELADA'],
    ['2031-04-12','10:00','Auditorio CPPP','PROGRAMADA'],
  ]);
  assert.ok(detalle.sesiones.every((s: object) => !('inscritos' in s) && !('participantes' in s)));
  assert.equal((await pedir('ajeno','GET',`/api/cursos/${curso.id}`)).statusCode,200);
  const sinSesiones = await crear();
  assert.deepEqual((await pedir('a','GET',`/api/cursos/${sinSesiones.id}`)).json().sesiones,[]);
});

test('RF-07: catálogo público vigente, paginado y sin datos internos', async () => {
  {
    const vencido = await crear({ titulo: 'Curso público vencido', fechaInicio: '2020-01-01', fechaFin: '2020-01-02' });
    const respuesta = await pedir(null, 'GET', '/api/publico/cursos?tamanoPagina=50');
    assert.equal(respuesta.statusCode, 200, respuesta.body);
    assert.equal(respuesta.headers['cache-control'], 'no-store');
    const datos = respuesta.json();
    assert.ok(datos.total > 0);
    assert.ok(!datos.items.some((curso: { id: string }) => [borrador, vencido.id].includes(curso.id)));
    for (const curso of datos.items) {
      assert.ok(curso.titulo);
      assert.deepEqual(Object.keys(curso).sort(), ['id', 'titulo', 'descripcion', 'instructorNombre', 'horasLectivas', 'modalidad', 'costo', 'precioGeneral', 'cupos', 'cuposDisponibles', 'categoria', 'fechaInicio', 'fechaFin','modalidadCobro','plazoPagoMinutos','versionCobro','portadaUrl'].sort());
    }
    const filtro = await pedir(null, 'GET', '/api/publico/cursos?buscar=CAPACITACION&modalidad=VIRTUAL&tamanoPagina=2');
    assert.equal(filtro.json().total, 4); assert.equal(filtro.json().items.length, 2);
    assert.equal((await pedir(null, 'GET', '/api/publico/cursos?tamanoPagina=51')).statusCode, 422);
  }
});


test('HU-40/HU-51: ficha pública por ID con campos públicos, vigencia, sesiones y portada', async () => {
  const curso = await crear({ titulo: 'HU-40 · Didáctica & evaluación', costo: 0 });
  const vencido = await crear({ fechaInicio: '2020-01-01', fechaFin: '2020-01-02', costo: 0 });
  await pool.query(`insert into classes(nombre,instructor_id,fecha,hora_inicio,hora_fin,lugar,curso_id)
    values('Sesión pública',$1,'2030-01-05','08:00','10:00','Aula 1',$2)`, [personas.get('docente')!.id, curso.id]);
  const ruta = `/api/publico/cursos/${curso.id}`;
  const respuesta = await pedir(null, 'GET', ruta);
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  assert.equal(respuesta.headers['cache-control'], 'no-store');
  const ficha = respuesta.json();
  assert.deepEqual(Object.keys(ficha).filter(clave => clave !== 'admiteExternos').sort(), [
    'id', 'titulo', 'descripcion', 'instructorNombre', 'horasLectivas', 'modalidad', 'costo', 'precioGeneral', 'cupos',
    'cuposDisponibles', 'categoria', 'fechaInicio', 'fechaFin', 'modalidadCobro', 'plazoPagoMinutos', 'versionCobro',
    'portadaUrl', 'tipoCertificado', 'notaMinima', 'requisitoAsistencia', 'sesiones', 'vigente',
  ].sort());
  assert.equal(ficha.titulo, curso.titulo);
  assert.equal(ficha.vigente, true);
  assert.equal(ficha.portadaUrl, null);
  assert.deepEqual(ficha.sesiones.map((sesion: object) => Object.keys(sesion).sort()), [['fecha', 'horaFin', 'horaInicio', 'id', 'lugar', 'modalidad', 'nombre']]);
  const caducado = await pedir(null, 'GET', `/api/publico/cursos/${vencido.id}`);
  assert.equal(caducado.statusCode, 200);
  assert.equal(caducado.json().vigente, false);
});

test('HU-40: enlace estable para compartir desde el origen configurado', async () => {
  const curso = await crear({ titulo: 'HU-40 · Enlace <compartido>', costo: 0 });
  const respuesta = await pedir(null, 'GET', `/api/publico/cursos/${curso.id}/compartir`);
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  const origen = new URL(env.catalogoOrigenPublico ?? env.FRONTEND_URL);
  const url = new URL(`/c/${curso.id}`, origen).href;
  assert.deepEqual(respuesta.json(), {
    url, enlaceCorto: `${origen.host}/c/${curso.id}`,
    vistaPrevia: { titulo: curso.titulo, descripcion: 'Descripción del curso', categoria: 'Educación', imagen: null },
  });
  const hostil = await inyectarConLegal(app, { method: 'GET', url: `/api/publico/cursos/${curso.id}/compartir`, headers: { host: 'atacante.example', 'x-forwarded-host': 'atacante.example' } });
  assert.equal(hostil.json().url, url);
});

test('HU-40: los ID inválidos, inexistentes, borradores y cerrados devuelven el mismo 404 en ficha y enlace', async () => {
  const cerrado = await crear({ costo: 0 });
  await pool.query("update cursos set estado='CERRADO' where id=$1", [cerrado.id]);
  for (const id of ['01', '1000000000000000', 'texto', '999999999999999', borrador, cerrado.id]) {
    for (const ruta of [`/api/publico/cursos/${id}`, `/api/publico/cursos/${id}/compartir`]) {
      const respuesta = await pedir(null, 'GET', ruta);
      assert.equal(respuesta.statusCode, 404, ruta);
      assert.equal(respuesta.headers['cache-control'], 'no-store');
      assert.deepEqual(respuesta.json(), { code: 'CURSO_NO_EXISTE', message: 'El curso no existe.' });
    }
  }
});

test('HU-56: devuelve solo tarjetas públicas vigentes y vuelve a evaluar el estado en cada consulta', async () => {
  const ruta = '/api/publico/cursos/vigentes';
  const dias = (await pool.query<{ hoy: string; ayer: string }>(`select
    to_char(dia,'YYYY-MM-DD') as hoy,to_char(dia-1,'YYYY-MM-DD') as ayer
    from (select (now() at time zone 'America/Lima')::date as dia) fechas`)).rows[0]!;
  const vigente = await crear({ titulo: 'HU-56 · Vigente', fechaInicio: dias.ayer, fechaFin: dias.hoy });
  const sinFecha = await crear({ titulo: 'HU-56 · Grabado', modalidad: 'GRABADO', fechaInicio: undefined, fechaFin: undefined, costo: 0 });
  const leer = () => app.inject({ url: `${ruta}?tamanoPagina=50`, headers: { host: 'otro.example.org' } });
  const consulta = await leer();
  assert.equal(consulta.statusCode, 200, consulta.body);
  assert.equal(consulta.headers['cache-control'], 'no-store');
  const origen = env.catalogoOrigenPublico ?? env.FRONTEND_URL;
  const publicados = consulta.json().items as { id: string }[];
  assert.deepEqual(publicados.find(curso => curso.id === vigente.id), {
    id: vigente.id, titulo: vigente.titulo, fechaInicio: dias.ayer, fechaFin: dias.hoy, modalidad: 'VIRTUAL', costo: 25,
    modalidadCobro: 'PREVIO', portadaUrl: new URL('/portadas/vino.jpg', origen).href,
    url: new URL(`/capacitaciones/${vigente.id}`, origen).href,
  });
  assert.ok(publicados.some(curso => curso.id === sinFecha.id));
  assert.ok(!publicados.some(curso => curso.id === borrador));
  for (const parametro of ['pagina=0', 'tamanoPagina=51', 'datos=inscritos']) {
    assert.equal((await pedir(null, 'GET', `${ruta}?${parametro}`)).statusCode, 422, parametro);
  }
  const paginada = (await pedir(null, 'GET', `${ruta}?tamanoPagina=1&pagina=2`)).json();
  assert.equal(paginada.pagina, 2);
  assert.equal(paginada.tamanoPagina, 1);
  assert.equal(paginada.items.length, 1);
  assert.equal(paginada.totalPaginas, paginada.total);
  await pool.query('update cursos set fecha_fin=$2 where id=$1', [vigente.id, dias.ayer]);
  await pool.query("update cursos set estado='BORRADOR' where id=$1", [sinFecha.id]);
  const recarga = (await leer()).json().items as { id: string }[];
  assert.ok(!recarga.some(curso => [vigente.id, sinFecha.id].includes(curso.id)));
});

test('HU-16: curso con costo reserva vacante pendiente, sin confirmar ni duplicar', async () => {
  const curso = await crear({ titulo: 'HU16 · Reserva con costo', costo: 45, cupos: 1 });
  const sesion = (await pool.query<{ id: string }>("insert into classes(nombre,instructor_id,fecha,hora_inicio,hora_fin,lugar,curso_id)\n    values('Sesión pendiente',$1,'2031-04-01','08:00','09:00','Sala',$2) returning id::text", [personas.get('docente')!.id, curso.id])).rows[0]!;
  const ruta = `/api/cursos/${curso.id}/inscribirme`;
  assert.equal((await pedir('a','POST',ruta,{estado:'EN_CURSO'})).statusCode,422,'El cliente no puede establecer su estado');
  const primera = await pedir('a', 'POST', ruta, { versionCobro:curso.versionCobro });
  assert.equal(primera.statusCode, 201, primera.body);
  assert.equal(primera.json().estado, 'PENDIENTE_PAGO');
  const repetida = await pedir('a', 'POST', ruta);
  assert.equal(repetida.statusCode, 200); assert.equal(repetida.json().estado, 'PENDIENTE_PAGO');
  assert.equal(repetida.json().yaInscrito, true);
  assert.equal((await pedir('b', 'POST', ruta)).statusCode, 409);
  const detalle = (await pedir('a', 'GET', `/api/cursos/${curso.id}`)).json();
  assert.equal(detalle.estadoInscripcion, 'PENDIENTE_PAGO'); assert.equal(detalle.cuposDisponibles, 0);
  const historial = (await pedir('a', 'GET', `/api/colegiados/${personas.get('a')!.id}/historial`)).json();
  const inscrito = historial.cursos.find((fila: { id: string }) => fila.id === curso.id);
  assert.equal(inscrito.estado, 'PENDIENTE_PAGO'); assert.equal(inscrito.pagoPendiente, true);
  const pdf = await pedir('a', 'GET', `/api/colegiados/${personas.get('a')!.id}/historial/pdf`);
  assert.equal(pdf.statusCode, 200);
  assert.ok(pdf.rawPayload.toString('ascii').includes(Buffer.from('Pendiente de pago', 'latin1').toString('hex')));
  await pool.query('update cursos set costo=0,"modalidadCobro"=\'GRATUITO\',"plazoPagoMinutos"=null,"versionCobro"="versionCobro"+1 where id=$1', [curso.id]);
  assert.equal((await pedir('a', 'POST', ruta)).json().estado, 'PENDIENTE_PAGO', 'Reintentar no modifica una reserva por el precio actual');
  assert.equal((await pool.query('select count(*)::int as total from enrollments where class_id=$1', [sesion.id])).rows[0].total, 0);
  assert.equal((await pool.query('select count(*)::int as total from inscripciones_curso where curso_id=$1', [curso.id])).rows[0].total, 1);
});

test('HU-15: solo ADMIN gestiona la clasificación y Gratuito está reservado', async () => {
  const base = '/api/admin/catalogo';
  for (const persona of ['docente', 'a']) {
    assert.equal((await pedir(persona, 'GET', base)).statusCode, 403);
    assert.equal((await pedir(persona, 'POST', base + '/categorias', { nombre: 'Arte' })).statusCode, 403);
    assert.equal((await pedir(persona, 'POST', base + '/etiquetas', { nombre: 'Arte' })).statusCode, 403);
    assert.equal((await pedir(persona, 'DELETE', base + '/categorias?nombre=General')).statusCode, 403);
    assert.equal((await pedir(persona, 'PUT', '/api/admin/cursos/' + borrador + '/clasificacion', {})).statusCode, 403);
  }
  for (const nombre of [' gratuito ', '', 'a'.repeat(81)]) {
    assert.equal((await pedir('admin', 'POST', base + '/etiquetas', { nombre })).statusCode, 422);
  }
});

test('HU-15: asignación, filtros, bloqueo y reasignación sin perder el historial', async () => {
  const base = '/api/admin/catalogo';
  const categoria = 'Arte ' + org;
  const etiqueta = 'Taller ' + org;
  const quitar = () => pedir('admin', 'DELETE', base + '/categorias?nombre=' + encodeURIComponent(categoria));
  for (const [ruta, nombre] of [['categorias', categoria], ['etiquetas', etiqueta]] as const) {
    assert.equal((await pedir('admin', 'POST', base + '/' + ruta, { nombre })).statusCode, 201);
    assert.equal((await pedir('admin', 'POST', base + '/' + ruta, { nombre: ' ' + nombre.toUpperCase() })).statusCode, 409);
    assert.ok((await pedir('admin', 'GET', base)).json()[ruta].includes(nombre));
  }
  const segunda = 'Dibujo ' + org;
  assert.equal((await pedir('admin', 'POST', base + '/etiquetas', { nombre: segunda })).statusCode, 201);
  const curso = await crear({ categoria, etiquetas: [etiqueta, segunda] }, false);
  const ruta = '/api/admin/cursos/' + curso.id + '/clasificacion';
  assert.equal((await quitar()).statusCode, 409);
  const antes = (await catalogo()).json();
  assert.ok(!antes.categorias.includes(categoria) && !antes.etiquetas.includes(etiqueta));
  assert.equal((await pedir('admin', 'POST', '/api/cursos/' + curso.id + '/publicar')).statusCode, 200);
  assert.equal((await quitar()).statusCode, 409);
  const filtros = new URLSearchParams({ categoria, etiqueta, modalidad: 'VIRTUAL', cobro: 'PREVIO' }).toString();
  for (const respuesta of [await catalogo(filtros), await pedir(null, 'GET', '/api/publico/cursos?' + filtros)]) {
    assert.equal(respuesta.statusCode, 200, respuesta.body);
    const datos = respuesta.json();
    assert.ok(datos.categorias.includes(categoria) && datos.etiquetas.includes(etiqueta));
    assert.equal(datos.total, 1);
    assert.equal(datos.items[0].id, curso.id);
    assert.deepEqual(datos.items[0].etiquetas, [segunda, etiqueta]);
  }
  for (const etiquetas of [['desconocida'], ['Gratuito'], [etiqueta, etiqueta]]) {
    assert.equal((await pedir('admin', 'PUT', ruta, { categoria: 'General', etiquetas })).statusCode, 422);
  }
  assert.equal((await quitar()).statusCode, 409);
  const cerrado = await crear({ categoria });
  await pool.query("update cursos set estado='CERRADO' where id=$1", [cerrado.id]);
  assert.equal((await pedir('admin', 'PUT', '/api/admin/cursos/' + cerrado.id + '/clasificacion',
    { categoria: 'General', etiquetas: [] })).statusCode, 409);
  const reasignado = await pedir('admin', 'PUT', ruta, { categoria: 'General', etiquetas: [segunda] });
  assert.equal(reasignado.statusCode, 200);
  assert.deepEqual(reasignado.json().etiquetas, [segunda]);
  assert.equal((await catalogo('etiqueta=' + encodeURIComponent(segunda))).json().total, 1);
  assert.equal((await catalogo('etiqueta=' + encodeURIComponent(etiqueta))).json().total, 0);
  assert.equal((await quitar()).statusCode, 204);
  assert.equal((await catalogo(filtros)).json().total, 0);
  assert.equal((await pedir('admin', 'GET', '/api/cursos/' + cerrado.id)).json().categoria, categoria);
  assert.equal((await pedir('admin', 'PUT', ruta, { categoria, etiquetas: [] })).statusCode, 422);
});

test('HU-15 NR-15: Gratuito sigue al costo en ambos catálogos al cambiar el cobro', async () => {
  const titulo = 'HU15-' + org;
  const curso = await crear({ titulo, costo: 0 });
  await crear({ titulo });
  const filtros = 'buscar=' + titulo + '&etiqueta=Gratuito';
  for (const respuesta of [await catalogo(filtros), await pedir(null, 'GET', '/api/publico/cursos?' + filtros), await catalogo('buscar=' + titulo + '&cobro=GRATUITO')]) {
    assert.equal(respuesta.statusCode, 200, respuesta.body);
    assert.equal(respuesta.json().total, 1);
    assert.equal(respuesta.json().items[0].id, curso.id);
    assert.ok(respuesta.json().etiquetas.includes('Gratuito'));
  }
  const cambio = await pedir('admin', 'PATCH', '/api/cursos/' + curso.id + '/cobro',
    { modalidadCobro: 'PREVIO', costo: 10, precioGeneral: 10, plazoPagoMinutos: 60, versionCobro: curso.versionCobro });
  assert.equal(cambio.statusCode, 200, cambio.body);
  assert.equal((await catalogo(filtros)).json().total, 0);
});

test('HU-15: asignar y eliminar a la vez nunca deja un curso sin categoría disponible', async () => {
  const categoria = 'Concurrente ' + org;
  const curso = await crear();
  assert.equal((await pedir('admin', 'POST', '/api/admin/catalogo/categorias', { nombre: categoria })).statusCode, 201);
  const [asignar, eliminar] = await Promise.all([
    pedir('admin', 'PUT', '/api/admin/cursos/' + curso.id + '/clasificacion', { categoria, etiquetas: [] }),
    pedir('admin', 'DELETE', '/api/admin/catalogo/categorias?nombre=' + encodeURIComponent(categoria)),
  ]);
  const disponible = (await pedir('admin', 'GET', '/api/admin/catalogo')).json().categorias.includes(categoria);
  assert.deepEqual([asignar.statusCode, eliminar.statusCode], disponible ? [200, 409] : [422, 204]);
  assert.equal((await pedir('admin', 'GET', '/api/cursos/' + curso.id)).json().categoria, disponible ? categoria : 'Educación');
});
