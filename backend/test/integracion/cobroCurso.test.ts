import { inyectarConLegal } from "../legalFixtures.js";
import { prepararPadron } from './padronPrueba.js';
import assert from 'node:assert/strict';
import { before, after, test, mock } from 'node:test';
import { buildApp } from '../../src/app.js';
import { pool } from '../../src/shared/database.js';
import { redis } from '../../src/shared/redis.js';
import { migrar } from '../../src/shared/migraciones.js';
import type { FastifyInstance } from 'fastify';
import { crearObligacion, obtenerPago } from '../../src/repositories/pagos/pagosRepository.js';
import { randomUUID, createHmac } from 'node:crypto';
import { env } from '../../src/config/env.js';
import { confirmarOperacion, iniciarOperacion } from '../../src/repositories/pagos/pagosRepository.js';
import { crearAsistenciaRepository } from '../../src/repositories/asistencia/asistenciaRepository.js';
import { inscribir } from '../../src/repositories/clases/clasesRepository.js';
import { liberarRetenidas } from '../../src/routes/certificados.routes.js';
import { recuperarOperaciones } from '../../src/routes/pagos.routes.js';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { iniciarProcesosCobro } from '../../src/jobs/procesosCobro.js';
import { vencerReservas } from '../../src/repositories/cursos/inscripcionesRepository.js';
const estaInscrito = (claseId: number, usuarioId: number) =>
  crearAsistenciaRepository(pool).enClaseBloqueada(claseId, (tx) => tx.estaInscrito(claseId, usuarioId));

let app: FastifyInstance;
const usuarios = new Map<string, { id: string; token: string }>();
const marca = `hu53-${Date.now()}`;
const llamar = (actor: string | null, method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, payload?: object) => inyectarConLegal(app, { method, url,
  headers: actor ? { authorization: `Bearer ${usuarios.get(actor)!.token}` } : {}, ...(payload ? { payload } : {}) });
const datos = (cambios: object = {}) => ({ titulo: 'HU53 cobro', instructorId: usuarios.get('docente')!.id,
  horasLectivas: 24, modalidad: 'PRESENCIAL', costo: 150.50, modalidadCobro: 'PREVIO', plazoPagoMinutos: 60,
  cupos: 1, tipoCertificado: 'PARTICIPACION', modulos: [{ titulo: 'Inicio' }], ...cambios });
async function crear(cambios: object = {}) {
  const respuesta = await llamar('admin', 'POST', '/api/cursos', datos(cambios));
  assert.equal(respuesta.statusCode, 201, respuesta.body);
  return respuesta.json();
}
let retirarPadron: (() => Promise<void>) | undefined;
before(async () => {
  await migrar(pool); app = await buildApp();
  for (const [nombre, role] of [['admin', 'admin'], ['docente', 'instructor'], ['ajeno', 'instructor'], ['alumno', 'agremiado'], ['otro', 'agremiado']]) {
    const persona = (await pool.query<{ id: string }>("insert into users(name,email,password_hash,role) values($1,$2,'sin-acceso',$3) returning id::text", [nombre, `${marca}-${nombre}@prueba.local`, role])).rows[0]!;
    usuarios.set(nombre!, { id: persona.id, token: app.jwt.sign({ sub: persona.id }) });
  }
  retirarPadron = await prepararPadron([...usuarios.values()].map(persona => persona.id));
});
after(async () => {
  await retirarPadron?.();
  try {
  if ((await pool.query('select to_regclass(\'"entregasConstancia"\') as tabla')).rows[0].tabla) await pool.query('delete from "entregasConstancia" where "cursoId" in (select id from cursos where creador_id=$1)',[usuarios.get('admin')?.id]);
  const reunionesPropias='select r.identificador from reuniones r join classes cl on cl.id=r."claseIdentificador" join cursos c on c.id=cl.curso_id where c.creador_id=$1';
  for (const tabla of ['notificacionesReunion','participantesReunion']) await pool.query(`delete from "${tabla}" where "reunionIdentificador" in (${reunionesPropias})`,[usuarios.get('admin')?.id]);
  await pool.query(`delete from reuniones where identificador in (${reunionesPropias})`,[usuarios.get('admin')?.id]);
  await pool.query('delete from classes where curso_id in (select id from cursos where creador_id=$1)',[usuarios.get('admin')?.id]);
  await pool.query('delete from "intentosInscripcion" where "cursoId" in (select id from cursos where creador_id=$1)',[usuarios.get('admin')?.id]);
  for (const tabla of ['incidenciasPago','auditoriaPagos','hechosPago','operacionesPago','obligacionesPago']) {
    const filtro = tabla === 'obligacionesPago' ? '"cursoId" in (select id from cursos where creador_id=$1)' : '"pagoId" in (select p.id from "obligacionesPago" p join cursos c on c.id=p."cursoId" where c.creador_id=$1)';
    await pool.query(`delete from "${tabla}" where ${filtro}`,[usuarios.get('admin')?.id]);
  }
  for (const tabla of ['cupones','paquetes']) await pool.query('delete from ' + tabla + ' where "creadorId"=$1', [usuarios.get('admin')?.id]);
  await pool.query('delete from cursos where creador_id=$1', [usuarios.get('admin')?.id]);
  await pool.query('delete from users where id=any($1::bigint[])', [[...usuarios.values()].map(p => p.id)]);
  } finally {
  await app?.close(); await pool.end(); redis.disconnect();
  }
});

test('HU53-06/08: consulta privada y registro de efectivo reales; pasarelas sin cuenta no cobran', async () => {
  const curso = await crear();
  const pago = await crearObligacion(pool,{ cursoId:curso.id,usuarioId:Number(usuarios.get('alumno')!.id),intentoId:randomUUID(),concepto:'CURSO',importeCentimos:15050,moneda:'PEN' });
  const ruta = `/api/pagos/${pago.id}`;
  assert.equal((await llamar(null,'GET',ruta)).statusCode,401);
  assert.equal((await llamar('otro','GET',ruta)).statusCode,403);
  const consulta=await llamar('alumno','GET',ruta);
  assert.equal(consulta.statusCode,200,consulta.body);
  assert.equal(consulta.json().importeCentimos,15050);
  assert.equal((await llamar('alumno','POST',`${ruta}/intentos`,{medio:'CULQI',clave:randomUUID(),token:'tkn_test_sinCuenta'})).statusCode,503);
  assert.equal((await llamar('alumno','POST',`${ruta}/efectivo`,{referencia:'CAJA-HTTP',importeCentimos:15050,fechaRecepcion:'2026-01-01'})).statusCode,403);
  assert.equal((await llamar('admin','POST',`${ruta}/efectivo`,{referencia:'CAJA-HTTP',importeCentimos:15050,fechaRecepcion:'2026-01-01'})).statusCode,200);
  assert.equal((await llamar('alumno','GET',ruta)).json().estado,'PAGADO');
});

test('HU53-01: crea las tres modalidades y recupera condiciones persistidas', async () => {
  for (const modalidadCobro of ['PREVIO', 'CERTIFICADO', 'GRATUITO']) {
    const costo = modalidadCobro === 'GRATUITO' ? 0 : 150.50;
    const plazoPagoMinutos = modalidadCobro === 'PREVIO' ? 60 : null;
    const curso = await crear({ modalidadCobro, costo, plazoPagoMinutos });
    const leido = (await llamar('admin', 'GET', `/api/cursos/${curso.id}`)).json();
    assert.equal(leido.modalidadCobro, modalidadCobro);
    assert.equal(leido.plazoPagoMinutos, plazoPagoMinutos);
    assert.equal(leido.costo, costo);
    assert.equal(leido.versionCobro, 1);
  }
});

test('HU53-01: validación real rechaza política incoherente y otros roles', async () => {
  for (const cambio of [{ modalidadCobro: 'GRATUITO' }, { plazoPagoMinutos: null }, { costo: 0 }, { plazoPagoMinutos: -1 }]) {
    assert.equal((await llamar('admin', 'POST', '/api/cursos', datos(cambio))).statusCode, 422);
  }
  assert.equal((await llamar('alumno', 'POST', '/api/cursos', datos())).statusCode, 403);
});

test('HU53-02: edición real de cobro controla permisos y versión', async () => {
  const curso = await crear();
  const ruta = `/api/cursos/${curso.id}/cobro`;
  const cambio = { modalidadCobro: 'CERTIFICADO', costo: 90, plazoPagoMinutos: null, versionCobro: curso.versionCobro };
  assert.equal((await llamar('alumno', 'PATCH', ruta, cambio)).statusCode, 403);
  const respuesta = await llamar('admin', 'PATCH', ruta, cambio);
  assert.equal(respuesta.statusCode, 200, respuesta.body);
  assert.equal(respuesta.json().modalidadCobro, 'CERTIFICADO');
  assert.equal(respuesta.json().versionCobro, 2);
  assert.equal(respuesta.json().titulo, curso.titulo);
  assert.equal((await llamar('admin', 'PATCH', ruta, cambio)).statusCode, 409);
  assert.equal((await llamar('admin', 'GET', `/api/cursos/${curso.id}`)).json().costo, 90);
  await pool.query("update cursos set estado='CERRADO' where id=$1", [curso.id]);
  assert.equal((await llamar('admin', 'PATCH', ruta, { ...cambio, versionCobro: 2 })).statusCode, 409);
});

test('HU53-09/12: reserva congela condiciones y el efectivo confirma el acceso sin segundo cupo', async () => {
  const curso=await crear();
  await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  const ruta=`/api/cursos/${curso.id}/inscribirme`;
  const alta=await llamar('alumno','POST',ruta,{versionCobro:1});
  assert.equal(alta.statusCode,201,alta.body);
  assert.equal(alta.json().estado,'PENDIENTE_PAGO');
  const detalle=(await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json();
  assert.equal(detalle.miInscripcion.importeCentimos,15050);
  assert.equal(new Date(detalle.miInscripcion.venceEn).getTime()-new Date(detalle.miInscripcion.inscritoEn).getTime(),60*60000);
  const repetida=await llamar('alumno','POST',ruta,{versionCobro:1});
  assert.equal(repetida.json().intentoId,alta.json().intentoId);
  await llamar('admin','PATCH',`/api/cursos/${curso.id}/cobro`,{modalidadCobro:'CERTIFICADO',costo:20,plazoPagoMinutos:null,versionCobro:1});
  const previo=(await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().miInscripcion;
  assert.equal(previo.modalidadCobro,'PREVIO'); assert.equal(previo.importeCentimos,15050);
  const pago=await llamar('admin','POST',`/api/pagos/${previo.pagoId}/efectivo`,{referencia:`CAJA-${curso.id}`,importeCentimos:15050,fechaRecepcion:'2026-01-01'});
  assert.equal(pago.statusCode,200,pago.body);
  const confirmado=(await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json();
  assert.equal(confirmado.estadoInscripcion,'EN_CURSO');
  assert.equal(confirmado.cuposDisponibles,0);
  const avisos=await pool.query(`select tipo from "notificacionesCorreo" where "eventoId"=$1`,[alta.json().intentoId]);
  assert.deepEqual(avisos.rows,[{tipo:'INSCRIPCION_CONFIRMADA'}]);
  const campana = await llamar('alumno', 'GET', '/api/notificaciones');
  assert.equal(campana.statusCode, 200, campana.body);
  const propios = campana.json().items.filter((item: { cursoId: string }) => item.cursoId === curso.id);
  assert.deepEqual(propios.map((item: { tipo: string }) => item.tipo), ['inscripcion', 'pago', 'reserva']);
  assert.ok(propios.every((item: { leidoEn: string | null }) => item.leidoEn === null));
});

test('HU53-11/13: vencimiento libera cupo y un pago tardío no reactiva la reserva', async () => {
  const curso=await crear(); await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  const ruta=`/api/cursos/${curso.id}/inscribirme`;
  const primera=(await llamar('alumno','POST',ruta,{versionCobro:1})).json();
  await pool.query('update "intentosInscripcion" set "venceEn"=clock_timestamp()-interval \'1 second\' where id=$1',[primera.intentoId]);
  const catalogo=await llamar('alumno','GET','/api/catalogo/cursos/pagina?buscar=HU53&tamanoPagina=12');
  assert.equal(catalogo.statusCode,200,catalogo.body);
  assert.equal(catalogo.json().items.find((item:{id:string})=>item.id===curso.id).inscrito,false);
  const segunda=await llamar('otro','POST',ruta,{versionCobro:1});
  assert.equal(segunda.statusCode,201,segunda.body);
  await llamar('admin','POST',`/api/pagos/${primera.pagoId}/efectivo`,{referencia:`TARDIO-${curso.id}`,importeCentimos:15050,fechaRecepcion:'2026-01-01'});
  assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().estadoInscripcion,'CANCELADA');
  assert.equal((await llamar('otro','GET',`/api/cursos/${curso.id}`)).json().estadoInscripcion,'PENDIENTE_PAGO');
  assert.equal((await llamar('alumno','GET',`/api/pagos/${primera.pagoId}`)).json().incidencias[0].motivo,'TARDIO');
  assert.equal((await pool.query('select 1 from "notificacionesCorreo" where "eventoId"=$1',[primera.intentoId])).rowCount,0);
});

test('HU53-14/17: certificado y gratuito confirman sin cobrar la inscripción', async () => {
  for (const modalidadCobro of ['CERTIFICADO','GRATUITO']) {
    const curso=await crear({modalidadCobro,costo:modalidadCobro==='GRATUITO'?0:30,plazoPagoMinutos:null});
    await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
    const respuesta=await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1});
    assert.equal(respuesta.statusCode,201,respuesta.body);
    assert.equal(respuesta.json().estado,'EN_CURSO');
    assert.equal(respuesta.json().pagoId,null);
  }
});

test('HU53-10: ni materiales ni asistencia se habilitan mediante una fila manual de clase', async () => {
  const curso=await crear(); await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1});
  const ruta=`/api/cursos/${curso.id}/modulos/${curso.modulos[0].id}/materiales`;
  const material=await llamar('docente','POST',ruta,{titulo:'Privado',tipo:'PDF',contenidoBase64:Buffer.from('%PDF-1.4\n%%EOF').toString('base64')});
  assert.equal(material.statusCode,201,material.body);
  const archivo=`${ruta}/${material.json().id}/archivo`;
  assert.equal((await llamar('alumno','GET',archivo)).statusCode,403);
  assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().modulos.length,0);
  // Sesión «ambas» (HU-36): admite sala virtual además del aula.
  const clase=(await pool.query<{id:string}>(`insert into classes(curso_id,nombre,instructor_id,fecha,hora_inicio,hora_fin,lugar,modalidad)
    values($1,'Sesión HU53',$2,current_date,'08:00','09:00','Sala','AMBAS') returning id::text`,[curso.id,usuarios.get('docente')!.id])).rows[0]!;
  assert.equal(await inscribir(Number(clase.id),usuarios.get('alumno')!.id),false);
  await pool.query('insert into enrollments(class_id,user_id) values($1,$2) on conflict do nothing',[clase.id,usuarios.get('alumno')!.id]);
  assert.equal(await estaInscrito(Number(clase.id),Number(usuarios.get('alumno')!.id)),false);
  const reunion=await llamar('admin','POST','/api/reuniones',{claseIdentificador:clase.id,titulo:'Reunión HU53',inicioProgramado:new Date().toISOString(),finProgramado:new Date(Date.now()+3600000).toISOString()});
  assert.equal(reunion.statusCode,201,reunion.body);
  const rutaReunion=`/api/reuniones/${reunion.json().identificador}`;
  assert.equal((await llamar('alumno','GET',rutaReunion)).statusCode,403);
  assert.equal((await llamar('alumno','POST',`${rutaReunion}/credencial`)).statusCode,403);
  assert.equal((await llamar('alumno','GET','/api/reuniones')).json().some((item:{identificador:string})=>item.identificador===reunion.json().identificador),false);
  const propio=(await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().miInscripcion;
  await llamar('admin','POST',`/api/pagos/${propio.pagoId}/efectivo`,{referencia:`ACCESO-${curso.id}`,importeCentimos:15050,fechaRecepcion:'2026-01-01'});
  assert.equal((await llamar('alumno','GET',archivo)).statusCode,200);
  assert.equal(await estaInscrito(Number(clase.id),Number(usuarios.get('alumno')!.id)),true);
  assert.equal((await llamar('alumno','GET',rutaReunion)).statusCode,200);
});

test('HU53-14/15/16: retiene constancia elegible y la entrega tras pago sin reabrir el curso', async () => {
  const curso=await crear({modalidadCobro:'CERTIFICADO',costo:30,plazoPagoMinutos:null});
  await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1});
  const clase=(await pool.query<{id:string}>(`insert into classes(curso_id,nombre,instructor_id,fecha,hora_inicio,hora_fin,lugar)
    values($1,'Elegibilidad HU53',$2,current_date-1,'08:00','09:00','Sala') returning id::text`,[curso.id,usuarios.get('docente')!.id])).rows[0]!;
  assert.equal(await inscribir(Number(clase.id),usuarios.get('alumno')!.id),true);
  await pool.query('insert into attendances(class_id,user_id,created_by) values($1,$2,$2)',[clase.id,usuarios.get('alumno')!.id]);
  const cierre=await llamar('admin','POST',`/api/cursos/${curso.id}/cerrar`,{excepciones:[]});
  assert.equal(cierre.statusCode,200,cierre.body);
  assert.equal(cierre.json().retenidos,1); assert.equal(cierre.json().emitidos,0);
  assert.equal((await pool.query('select 1 from certificados_curso where curso_id=$1',[curso.id])).rowCount,0);
  const detalle=(await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json();
  assert.equal(detalle.miInscripcion.estadoEntrega,'RETENIDA');
  const pagoId=detalle.miInscripcion.pagoId;
  const administracion=(await llamar('admin','GET',`/api/cursos/${curso.id}/certificados`)).json();
  assert.equal(administracion.filas[0].entrega.estado,'RETENIDA');
  assert.equal(administracion.filas[0].entrega.pagoId,pagoId);
  const historial=(await llamar('alumno','GET',`/api/colegiados/${usuarios.get('alumno')!.id}/historial`)).json();
  const fila=historial.cursos.find((c:{id:string})=>c.id===curso.id);
  assert.equal(fila.pagoPendiente,true);
  assert.equal(fila.estadoEntrega,'RETENIDA');
  assert.equal(fila.pagoId,pagoId);
  await pool.query('update classes set fecha=current_date-30 where id=$1',[clase.id]);
  await pool.query('update cursos set titulo=\'Título posterior\' where id=$1',[curso.id]);
  await llamar('admin','POST',`/api/pagos/${pagoId}/efectivo`,{referencia:`CONSTANCIA-${curso.id}`,importeCentimos:3000,fechaRecepcion:'2026-01-01'});
  await liberarRetenidas(); await liberarRetenidas();
  const documentos=await pool.query('select codigo,datos from certificados_curso where curso_id=$1',[curso.id]);
  assert.equal(documentos.rowCount,1);
  assert.equal(documentos.rows[0].datos.curso,curso.titulo);
  assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().miInscripcion.estadoEntrega,'EMITIDA');
  assert.equal((await llamar(null,'GET',`/api/certificados/${documentos.rows[0].codigo}`)).statusCode,200);
});

test('HU53-04/08: IPN Izipay firmado confirma y una firma falsa no altera la reserva', async () => {
  const anterior={izipayHabilitado:env.izipayHabilitado,izipayCodigoComercio:env.izipayCodigoComercio,izipayClaveHash:env.izipayClaveHash};
  const clave='clave-de-firma-solo-para-pruebas-32';
  Object.assign(env,{izipayHabilitado:true,izipayCodigoComercio:'PRUEBA',izipayClaveHash:clave});
  try {
    const curso=await crear(); await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
    const alta=(await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1})).json();
    const op=await iniciarOperacion(alta.pagoId,Number(usuarios.get('alumno')!.id),{medio:'IZIPAY',clave:randomUUID(),cargaHash:'a'.repeat(64)});
    const payloadHttp=JSON.stringify({code:'00',transactionId:op.id,response:{merchant:{merchantCode:'PRUEBA'},order:[{orderNumber:op.numero.padStart(10,'0'),amount:'150.50',currency:'PEN',uniqueId:`IPN${curso.id}`,codeAuth:'123456',stateMessage:'Autorizado'}]}});
    const firma=createHmac('sha256',clave).update(payloadHttp).digest('base64');
    const ruta='/api/pagos/notificaciones/izipay';
    assert.equal((await llamar(null,'POST',ruta,{payloadHttp,signature:'falsa'})).statusCode,422);
    assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().estadoInscripcion,'PENDIENTE_PAGO');
    assert.equal((await llamar(null,'POST',ruta,{payloadHttp,signature:firma})).statusCode,200);
    assert.equal((await llamar(null,'POST',ruta,{payloadHttp,signature:firma})).statusCode,200);
    assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().estadoInscripcion,'EN_CURSO');
  } finally { Object.assign(env,anterior); }
});

test('HU53-19: una oferta histórica de costo cero permite nuevas inscripciones gratuitas', async () => {
  const curso=await crear({costo:0,modalidadCobro:'GRATUITO',plazoPagoMinutos:null});
  await pool.query('update cursos set "modalidadCobro"=null where id=$1',[curso.id]);
  await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  const alta=await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`);
  assert.equal(alta.statusCode,201,alta.body);
  assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().miInscripcion.modalidadCobro,'GRATUITO');
});

test('HU29: el IPN firmado de un rechazo definitivo encola un solo aviso', async () => {
  const anterior={izipayHabilitado:env.izipayHabilitado,izipayCodigoComercio:env.izipayCodigoComercio,izipayClaveHash:env.izipayClaveHash};
  const clave='clave-de-firma-solo-para-pruebas-32';
  Object.assign(env,{izipayHabilitado:true,izipayCodigoComercio:'PRUEBA',izipayClaveHash:clave});
  try {
    const curso=await crear(); await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
    const alta=(await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1})).json();
    const op=await iniciarOperacion(alta.pagoId,Number(usuarios.get('alumno')!.id),{medio:'IZIPAY',clave:randomUUID(),cargaHash:'b'.repeat(64)});
    const response={merchant:{merchantCode:'PRUEBA'},order:[{orderNumber:op.numero.padStart(10,'0'),amount:'150.50',currency:'PEN',stateMessage:'Denegado'}]};
    const enviar = (code:string) => {
      const payloadHttp=JSON.stringify({code,transactionId:op.id,response});
      return llamar(null,'POST','/api/pagos/notificaciones/izipay',{payloadHttp,signature:createHmac('sha256',clave).update(payloadHttp).digest('base64')});
    };
    assert.equal((await enviar('21')).statusCode,409);
    const respuestas=await Promise.all([enviar('51'),enviar('51')]);
    for (const respuesta of respuestas) assert.deepEqual(respuesta.json(),{estado:'RECHAZADO'});
    assert.deepEqual((await pool.query('select tipo from "notificacionesPago" where "operacionId"=$1',[op.id])).rows,[{tipo:'RECHAZO'}]);
    assert.equal((await llamar('alumno','GET','/api/notificaciones')).json().items[0].tipo, 'rechazo');
    assert.equal((await obtenerPago(alta.pagoId))?.estado,'PENDIENTE');
    assert.equal((await pool.query('select 1 from "notificacionesCorreo" where "eventoId"=$1',[alta.intentoId])).rowCount,0);
  } finally { Object.assign(env,anterior); }
});

test('HU53-05/08: Culqi consulta el cargo y no confía en los datos del webhook', async () => {
  const anterior={culqiHabilitado:env.culqiHabilitado,culqiClaveSecreta:env.culqiClaveSecreta};
  Object.assign(env,{culqiHabilitado:true,culqiClaveSecreta:'sk_test_soloPruebasSinCuenta'});
  let consultaValida=false;
  let llamada:ReturnType<typeof mock.method>|undefined;
  try {
    const curso=await crear();await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
    const alta=(await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1})).json();
    const op=await iniciarOperacion(alta.pagoId,Number(usuarios.get('alumno')!.id),{medio:'CULQI',clave:randomUUID(),cargaHash:'a'.repeat(64)});
    const idCargo=`chr_test_C${curso.id}`;
    llamada=mock.method(globalThis,'fetch',async(url:unknown)=>{
      assert.equal(String(url),`https://api.culqi.com/v2/charges/${idCargo}`);
      return new Response(JSON.stringify({object:'charge',id:idCargo,amount:15050,currency_code:'PEN',response_code:consultaValida?'venta_exitosa':'venta_denegada',metadata:{operacionId:op.id,pagoId:alta.pagoId}}),{status:200});
    });
    const cuerpo={data:{id:idCargo,paid:true,amount:15050,response_code:'venta_exitosa'}};
    assert.notEqual((await llamar(null,'POST','/api/pagos/notificaciones/culqi',cuerpo)).statusCode,200);
    assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().estadoInscripcion,'PENDIENTE_PAGO');
    consultaValida=true;
    assert.equal((await llamar(null,'POST','/api/pagos/notificaciones/culqi',cuerpo)).statusCode,200);
    assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().estadoInscripcion,'EN_CURSO');
  } finally {llamada?.mock.restore();Object.assign(env,anterior);}
});

test('HU53-02/19: cambiar una oferta gratuita a certificado conserva el derecho histórico gratuito', async () => {
  const curso=await crear({costo:0,modalidadCobro:'GRATUITO',plazoPagoMinutos:null,cupos:2});
  await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  await pool.query("insert into inscripciones_curso(curso_id,usuario_id,estado) values($1,$2,'EN_CURSO')",[curso.id,usuarios.get('alumno')!.id]);
  const cambio=await llamar('admin','PATCH',`/api/cursos/${curso.id}/cobro`,{modalidadCobro:'CERTIFICADO',costo:30,plazoPagoMinutos:null,versionCobro:1});
  assert.equal(cambio.statusCode,200,cambio.body);
  assert.equal((await llamar('otro','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:2})).statusCode,201);
  const clase=(await pool.query<{id:string}>(`insert into classes(curso_id,nombre,instructor_id,fecha,hora_inicio,hora_fin,lugar)
    values($1,'Legado gratuito HU53',$2,current_date-1,'08:00','09:00','Sala') returning id::text`,[curso.id,usuarios.get('docente')!.id])).rows[0]!;
  for (const nombre of ['alumno','otro']) {
    await inscribir(Number(clase.id),usuarios.get(nombre)!.id);
    await pool.query('insert into attendances(class_id,user_id,created_by) values($1,$2,$2)',[clase.id,usuarios.get(nombre)!.id]);
  }
  const cierre=await llamar('admin','POST',`/api/cursos/${curso.id}/cerrar`,{excepciones:[]});
  assert.equal(cierre.statusCode,200,cierre.body);
  assert.equal(cierre.json().emitidos,1);assert.equal(cierre.json().retenidos,1);
  assert.equal((await pool.query('select 1 from "obligacionesPago" where "cursoId"=$1 and "usuarioId"=$2',[curso.id,usuarios.get('alumno')!.id])).rowCount,0);
});

test('HU53-19: cambiar una oferta pagada a gratuita no inventa condiciones del inscrito histórico', async () => {
  const curso=await crear();await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  await pool.query("insert into inscripciones_curso(curso_id,usuario_id,estado) values($1,$2,'EN_CURSO')",[curso.id,usuarios.get('alumno')!.id]);
  await llamar('admin','PATCH',`/api/cursos/${curso.id}/cobro`,{modalidadCobro:'GRATUITO',costo:0,plazoPagoMinutos:null,versionCobro:1});
  const clase=(await pool.query<{id:string}>(`insert into classes(curso_id,nombre,instructor_id,fecha,hora_inicio,hora_fin,lugar)
    values($1,'Histórico desconocido',$2,current_date-1,'08:00','09:00','Sala') returning id::text`,[curso.id,usuarios.get('docente')!.id])).rows[0]!;
  await inscribir(Number(clase.id),usuarios.get('alumno')!.id);
  await pool.query('insert into attendances(class_id,user_id,created_by) values($1,$2,$2)',[clase.id,usuarios.get('alumno')!.id]);
  const cierre=await llamar('admin','POST',`/api/cursos/${curso.id}/cerrar`,{excepciones:[]});
  assert.equal(cierre.statusCode,409,cierre.body);
  await llamar('admin','PATCH',`/api/cursos/${curso.id}/cobro`,{modalidadCobro:'CERTIFICADO',costo:30,plazoPagoMinutos:null,versionCobro:2});
  assert.equal((await pool.query('select "constanciaGratuitaLegada" as gratuita from inscripciones_curso where curso_id=$1',[curso.id])).rows[0].gratuita,false);
  assert.equal((await pool.query('select 1 from certificados_curso where curso_id=$1',[curso.id])).rowCount,0);
});

test('HU53-07: conserva referencia Culqi si falla la consulta y concilia sin cobrar otra vez', async () => {
  const anterior={culqiHabilitado:env.culqiHabilitado,culqiClaveSecreta:env.culqiClaveSecreta};
  Object.assign(env,{culqiHabilitado:true,culqiClaveSecreta:'sk_test_soloPruebasSinCuenta'});
  let restaurar:(()=>void)|undefined;
  try {
    const curso=await crear();await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
    const alta=(await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1})).json();
    const referencia=`chr_test_R${curso.id}`;
    const op = await iniciarOperacion(alta.pagoId, Number(usuarios.get('alumno')!.id), {
      medio: 'CULQI', clave: randomUUID(), cargaHash: 'a'.repeat(64),
    });
    await pool.query(`update "operacionesPago" set "referenciaExterna"=$2,estado='INCIERTO' where id=$1`, [op.id, referencia]);
    let permitirConsulta = false;
    const llamada = mock.method(globalThis, 'fetch', async (url: unknown, opciones?: RequestInit) => {
      assert.notEqual(opciones?.method, 'POST');
      assert.equal(String(url), `https://api.culqi.com/v2/charges/${referencia}`);
      if (!permitirConsulta) throw new Error('interrupción simulada');
      return Response.json({ object: 'charge', id: referencia, amount: 15050, currency_code: 'PEN',
        response_code: 'venta_exitosa', metadata: { operacionId: op.id, pagoId: alta.pagoId } });
    });
    restaurar = () => llamada.mock.restore();
    const ruta = `/api/pagos/${alta.pagoId}`;
    assert.equal((await llamar('alumno', 'POST', `${ruta}/intentos`, { medio: 'CULQI', clave: randomUUID() })).statusCode, 503);
    assert.equal((await llamar('admin', 'POST', `${ruta}/conciliar`, { operacionId: op.id })).statusCode, 503);
    const [operacion] = (await llamar('alumno', 'GET', ruta)).json().operaciones;
    assert.equal(operacion.referenciaExterna, referencia);
    assert.equal(operacion.estado, 'INCIERTO');
    permitirConsulta = true;
    assert.equal((await llamar('admin', 'POST', `${ruta}/conciliar`, { operacionId: op.id })).statusCode, 200);
    assert.equal(llamada.mock.callCount(), 2);
    assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().estadoInscripcion,'EN_CURSO');
  } finally {restaurar?.();Object.assign(env,anterior);}
});

test('HU53-07: operaciones sin referencia no bloquean la recuperación automática de otros pagos', async () => {
  const anterior={culqiHabilitado:env.culqiHabilitado,culqiClaveSecreta:env.culqiClaveSecreta};
  Object.assign(env,{culqiHabilitado:true,culqiClaveSecreta:'sk_test_soloPruebasSinCuenta'});
  let restaurar:(()=>void)|undefined;
  try {
    const curso=await crear();
    const recuperables=new Map<string,{operacionId:string;pagoId:string}>();
    for (let numero=0;numero<5;numero++) {
      const pago=await crearObligacion(pool,{cursoId:curso.id,usuarioId:Number(usuarios.get('alumno')!.id),intentoId:randomUUID(),concepto:'CURSO',importeCentimos:15050,moneda:'PEN'});
      const op=await iniciarOperacion(pago.id,Number(usuarios.get('alumno')!.id),{medio:'CULQI',clave:randomUUID(),cargaHash:'a'.repeat(64)});
      const referencia=numero<2?null:`chr_test_Recuperar${op.numero}`;
      await pool.query('update "operacionesPago" set "creadoEn"=clock_timestamp()-interval \'1 minute\',"actualizadoEn"=clock_timestamp()-interval \'1 minute\',"referenciaExterna"=$2 where id=$1',[op.id,referencia]);
      if (referencia) recuperables.set(referencia,{operacionId:op.id,pagoId:pago.id});
    }
    const llamada=mock.method(globalThis,'fetch',async(url:unknown)=>{
      const referencia=String(url).split('/').at(-1)!;
      const metadata=recuperables.get(referencia);assert.ok(metadata);
      return new Response(JSON.stringify({object:'charge',id:referencia,amount:15050,currency_code:'PEN',response_code:'venta_exitosa',metadata}),{status:200});
    });restaurar=()=>llamada.mock.restore();
    const resultado=await recuperarOperaciones();
    assert.equal(resultado.confirmadas,3);
    assert.equal(resultado.pendientes,2);
  } finally {restaurar?.();Object.assign(env,anterior);}
});

test('HU54: conserva la comisión aceptada y aplica una sola vez una aprobación de Yape', async () => {
  const anterior = { ...env, izipayComisionYape: env.izipayComisionYape };
  const clave = 'clave-de-firma-solo-para-pruebas-32';
  Object.assign(env, { izipayHabilitado: true, izipayConciliacionHabilitada: true, izipayComisionYape: 350,
    izipayCodigoComercio: 'PRUEBA', izipayClaveHash: clave, izipayClavePublica: 'clave-publica-pruebas',
    izipayRsaPublica: 'rsa-publica-solo-pruebas', pagosUrlPublica: 'https://comercio.example' });
  const generar = mock.method(globalThis, 'fetch', async (url: unknown, opciones?: RequestInit) => {
    assert.match(String(url), /sandbox-api-pw\.izipay\.pe\/security/);
    assert.equal(JSON.parse(String(opciones?.body)).amount, '155.77');
    return Response.json({ code: '00', response: { token: 'token-efimero-prueba' } });
  });
  try {
    const curso = await crear();
    await llamar('admin', 'POST', `/api/cursos/${curso.id}/publicar`);
    const alta = (await llamar('alumno', 'POST', `/api/cursos/${curso.id}/inscribirme`, { versionCobro: 1 })).json();
    const ruta = `/api/pagos/${alta.pagoId}`;
    const detalle = (await llamar('alumno', 'GET', ruta)).json();
    assert.equal(detalle.opcionesEnLinea?.length, 1);
    const [opcion] = detalle.opcionesEnLinea;
    assert.deepEqual([opcion.instrumento, opcion.baseCentimos, opcion.comisionCentimos, opcion.totalCentimos], ['YAPE', 15050, 527, 15577]);
    const entrada = { medio: 'IZIPAY', instrumento: 'YAPE', cotizacion: opcion.cotizacion, clave: randomUUID() };
    assert.equal((await llamar('otro', 'POST', `${ruta}/intentos`, entrada)).statusCode, 403);
    assert.equal((await llamar('alumno', 'POST', `${ruta}/intentos`, { ...entrada, cotizacion: '1.' + '0'.repeat(64) })).statusCode, 409);
    const futuro = Date.now() + 360000;
    const reloj = mock.method(Date, 'now', () => futuro);
    try {
      const vencida = await llamar('alumno', 'POST', `${ruta}/intentos`, entrada);
      assert.equal(vencida.json().code, 'COTIZACION_CAMBIO');
    } finally { reloj.mock.restore(); }
    const entradas = [entrada, { ...entrada, clave: randomUUID() }];
    const inicios = await Promise.all(entradas.map(solicitud => llamar('alumno', 'POST', `${ruta}/intentos`, solicitud)));
    assert.deepEqual(inicios.map(respuesta => respuesta.statusCode).sort(), [200, 409]);
    const ganador = inicios.findIndex(respuesta => respuesta.statusCode === 200);
    const inicio = inicios[ganador]!;
    const sesion = inicio.json().izipay;
    assert.equal(sesion.importe, '155.77');
    Object.assign(env, { izipayComisionYape: 990 });
    assert.equal((await llamar('alumno', 'POST', `${ruta}/intentos`, entradas[ganador])).json().izipay.importe, '155.77');
    assert.equal(generar.mock.callCount(), 1);
    Object.assign(env, { izipayHabilitado: false });
    assert.deepEqual((await llamar('alumno', 'GET', ruta)).json().opcionesEnLinea, []);
    const notificar = (metodo: string) => {
      const payloadHttp = JSON.stringify({ code: '00', response: { merchant: { merchantCode: 'PRUEBA' }, order: [{
        orderNumber: sesion.orden, payMethodAuthorization: metodo, amount: '155.77', currency: 'PEN',
        uniqueId: `YAPE${curso.id}`, codeAuth: '123456', stateMessage: 'Autorizado',
      }] } });
      return llamar(null, 'POST', '/api/pagos/notificaciones/izipay', {
        transactionId: sesion.transaccionId, payloadHttp,
        signature: createHmac('sha256', clave).update(payloadHttp).digest('base64'),
      });
    };
    assert.equal((await notificar('CARD')).statusCode, 422);
    const respuestas = await Promise.all([notificar('YAPE_CODE'), notificar('YAPE_CODE')]);
    for (const respuesta of respuestas) assert.deepEqual(respuesta.json(), { estado: 'CONFIRMADO' });
    const pago = (await llamar('alumno', 'GET', ruta)).json();
    assert.equal(pago.estado, 'PAGADO');
    assert.equal(pago.importeCentimos, 15050);
    assert.equal(pago.comprobante.totalCentimos, 15577);
    const cola = await pool.query('select texto from "notificacionesPago" where "operacionId"=$1 and tipo=\'COMPROBANTE\'', [inicio.json().operacionId]);
    assert.equal(cola.rowCount, 1);
    assert.match(cola.rows[0].texto, /155\.77/);
    assert.equal((await llamar('otro', 'GET', `${ruta}/comprobante`)).statusCode, 403);
    const pdf = await llamar('alumno', 'GET', `${ruta}/comprobante`);
    assert.equal(pdf.statusCode, 200, pdf.body);
    assert.match(pdf.headers['content-type']!, /application\/pdf/);
  } finally {
    generar.mock.restore();
    Object.assign(env, anterior);
  }
});

test('HU53-07: recupera la sesión original Izipay sin generar otro token', async () => {
  const anterior={...env,izipayComisionTarjeta:env.izipayComisionTarjeta};let restaurar:(()=>void)|undefined;
  Object.assign(env,{izipayHabilitado:true,izipayComisionTarjeta:0,izipayCodigoComercio:'PRUEBA',izipayClavePublica:'clave-publica-prueba',izipayRsaPublica:'rsa-publica-solo-prueba',pagosUrlPublica:'https://comercio.example'});
  try {
    const curso=await crear();await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
    const alta=(await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1})).json();
    let tokens=0;
    const llamada=mock.method(globalThis,'fetch',async()=>{tokens++;return new Response(JSON.stringify({code:'00',response:{token:'token-efimero-solo-para-pruebas'}}),{status:200})});
    restaurar=()=>llamada.mock.restore();
    const [opcion]=(await llamar('alumno','GET',`/api/pagos/${alta.pagoId}`)).json().opcionesEnLinea;
    const entrada={medio:'IZIPAY',clave:randomUUID(),instrumento:'TARJETA',cotizacion:opcion.cotizacion};
    const primero=await llamar('alumno','POST',`/api/pagos/${alta.pagoId}/intentos`,entrada);
    assert.equal(primero.statusCode,200,primero.body);
    const segundo=await llamar('alumno','POST',`/api/pagos/${alta.pagoId}/intentos`,entrada);
    assert.deepEqual(segundo.json().izipay,primero.json().izipay);
    assert.equal(tokens,1);
    const sesionRecuperada = await llamar('alumno','POST',`/api/pagos/${alta.pagoId}/intentos/${primero.json().operacionId}/sesion`);
    assert.deepEqual(sesionRecuperada.json().sesion, primero.json().sesion);
    const sesion=(await pool.query('select "sesionCifrada" from "operacionesPago" where id=$1',[primero.json().operacionId])).rows[0].sesionCifrada;
    assert.ok(sesion);assert.equal(sesion.includes('token-efimero-solo-para-pruebas'),false);
    await pool.query('update "intentosInscripcion" set "venceEn"=clock_timestamp()-interval \'1 second\' where id=$1',[alta.intentoId]);
    const vencida=await llamar('alumno','POST',`/api/pagos/${alta.pagoId}/intentos`,entrada);
    assert.equal(vencida.json().izipay,undefined);
    assert.equal(tokens,1);
  } finally {restaurar?.();Object.assign(env,anterior);}
});

test('HU53-07: una respuesta Izipay múltiple se conserva para revisión sin habilitar acceso', async () => {
  const anterior={...env};const clave='clave-de-firma-solo-para-pruebas-32';
  Object.assign(env,{izipayHabilitado:true,izipayCodigoComercio:'PRUEBA',izipayClaveHash:clave});
  try {
    const curso=await crear();await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
    const alta=(await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1})).json();
    const op=await iniciarOperacion(alta.pagoId,Number(usuarios.get('alumno')!.id),{medio:'IZIPAY',clave:randomUUID(),cargaHash:'a'.repeat(64)});
    const orden={orderNumber:op.numero.padStart(10,'0'),amount:'150.50',currency:'PEN',codeAuth:'123456',stateMessage:'Autorizado'};
    const payloadHttp=JSON.stringify({code:'00',transactionId:op.id,response:{merchant:{merchantCode:'PRUEBA'},order:[{...orden,uniqueId:`MULTIA${curso.id}`},{...orden,uniqueId:`MULTIB${curso.id}`}]}});
    const respuesta=await llamar(null,'POST','/api/pagos/notificaciones/izipay',{payloadHttp,signature:createHmac('sha256',clave).update(payloadHttp).digest('base64')});
    assert.equal(respuesta.statusCode,200,respuesta.body);
    assert.equal((await llamar('alumno','GET',`/api/pagos/${alta.pagoId}`)).json().estado,'PENDIENTE');
    assert.equal((await pool.query('select 1 from "incidenciasPago" where "pagoId"=$1',[alta.pagoId])).rowCount,2);
  } finally {Object.assign(env,anterior);}
});

test('HU53-18: tras reinscribirse conserva consulta de condiciones y pago del intento anterior',async()=>{
  const curso=await crear();await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  const ruta=`/api/cursos/${curso.id}/inscribirme`;
  const anterior=(await llamar('alumno','POST',ruta,{versionCobro:1})).json();
  await pool.query('update "intentosInscripcion" set "venceEn"=clock_timestamp()-interval \'1 second\' where id=$1',[anterior.intentoId]);
  const nueva=await llamar('alumno','POST',ruta,{versionCobro:1});assert.equal(nueva.statusCode,201,nueva.body);
  await llamar('admin','POST',`/api/pagos/${anterior.pagoId}/efectivo`,{referencia:`HISTORIAL-${curso.id}`,importeCentimos:15050,fechaRecepcion:'2026-01-01'});
  const historial=(await llamar('alumno','GET',`/api/colegiados/${usuarios.get('alumno')!.id}/historial`)).json();
  const fila=historial.cursos.find((item:{id:string})=>item.id===curso.id);
  assert.equal(fila.pagoId,nueva.json().pagoId);
  assert.equal(fila.intentosAnteriores.length,1);
  assert.equal(fila.intentosAnteriores[0].intentoId,anterior.intentoId);
  assert.equal(fila.intentosAnteriores[0].importeCentimos,15050);
  assert.equal(fila.intentosAnteriores[0].estado,'CANCELADA');
  assert.equal(fila.intentosAnteriores[0].estadoFinanciero,'PAGADO');
  assert.equal(fila.intentosAnteriores[0].pagoId,anterior.pagoId);
});

test('HU53-07: termina el proceso durante la consulta Culqi y recupera sin crear otro cargo',async()=>{
  const curso=await crear();await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  const alta=(await llamar('alumno','POST',`/api/cursos/${curso.id}/inscribirme`,{versionCobro:1})).json();
  const referencia=`chr_test_Caida${curso.id}`;
  const op = await iniciarOperacion(alta.pagoId, Number(usuarios.get('alumno')!.id), {
    medio: 'CULQI', clave: randomUUID(), cargaHash: 'a'.repeat(64),
  });
  await pool.query('update "operacionesPago" set "referenciaExterna"=$2 where id=$1', [op.id, referencia]);
  const codigo=String.raw`
    import { env } from './backend/src/config/env.js';
    import { buscarOperacion } from './backend/src/repositories/pagos/pagosRepository.js';
    import { conciliarOperacion } from './backend/src/routes/pagos.routes.js';
    Object.assign(env,{culqiHabilitado:true,culqiClaveSecreta:'sk_test_soloPruebas'});
    setInterval(()=>{},1000);
    globalThis.fetch=async()=>{
      process.stdout.write('consulta-iniciada\n');
      return new Promise(()=>{});
    };
    await conciliarOperacion(await buscarOperacion(process.argv[1]));
  `;
  const hijo=spawn(process.execPath,['--import',import.meta.resolve('tsx'),'--input-type=module','-e',codigo,op.id],{cwd:new URL('../../../',import.meta.url),stdio:['ignore','pipe','pipe']});
  try {
    await new Promise<void>((resolver,rechazar)=>{
      const limite=setTimeout(()=>rechazar(new Error('El proceso no alcanzó la consulta de prueba.')),10000);
      hijo.once('error',rechazar);
      hijo.stdout.once('data',()=>{clearTimeout(limite);resolver()});
      hijo.once('exit',()=>{clearTimeout(limite);rechazar(new Error('El proceso terminó antes de la consulta.'))});
    });
    const salida=once(hijo,'exit');hijo.kill('SIGKILL');
    assert.equal((await salida)[1],'SIGKILL');
    const operacion=(await pool.query('select id,"referenciaExterna" from "operacionesPago" where "pagoId"=$1',[alta.pagoId])).rows[0];
    assert.equal(operacion.referenciaExterna,referencia);
    assert.equal((await pool.query('select 1 from "hechosPago" where "pagoId"=$1',[alta.pagoId])).rowCount,0);
    const anterior={...env};Object.assign(env,{culqiHabilitado:true,culqiClaveSecreta:'sk_test_soloPruebas'});
    const llamada=mock.method(globalThis,'fetch',async(url:unknown,opciones?:RequestInit)=>{
      assert.notEqual(opciones?.method,'POST');assert.equal(String(url),`https://api.culqi.com/v2/charges/${referencia}`);
      return new Response(JSON.stringify({object:'charge',id:referencia,amount:15050,currency_code:'PEN',response_code:'venta_exitosa',metadata:{operacionId:operacion.id,pagoId:alta.pagoId}}),{status:200});
    });
    try {
      const resultado=await llamar('admin','POST',`/api/pagos/${alta.pagoId}/conciliar`,{operacionId:operacion.id});
      assert.equal(resultado.statusCode,200,resultado.body);
      assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().estadoInscripcion,'EN_CURSO');
      assert.equal((await pool.query('select 1 from "hechosPago" where "pagoId"=$1',[alta.pagoId])).rowCount,1);
    } finally {llamada.mock.restore();Object.assign(env,anterior);}
  } finally { if(hijo.exitCode===null && hijo.signalCode===null) hijo.kill('SIGKILL'); }
});

test('HU53-11: dos procesadores recuperan vencidos al arrancar y cancelan en el ciclo real',async()=>{
  const curso=await crear();await llamar('admin','POST',`/api/cursos/${curso.id}/publicar`);
  const ruta=`/api/cursos/${curso.id}/inscribirme`;
  const expirar=async(intentoId:string)=>pool.query('update "intentosInscripcion" set "venceEn"=clock_timestamp()-interval \'1 second\' where id=$1',[intentoId]);
  const esperarCancelacion=async(intentoId:string)=>{
    const limite=Date.now()+35000;
    let fila;
    do {
      fila=(await pool.query('select estado,"canceladoEn"::text from "intentosInscripcion" where id=$1',[intentoId])).rows[0];
      if (fila.estado==='CANCELADA') return fila;
      await new Promise(resolver=>setTimeout(resolver,100));
    } while (Date.now()<limite);
    assert.equal(fila.estado,'CANCELADA');return fila;
  };
  const primera=(await llamar('alumno','POST',ruta,{versionCobro:1})).json();await expirar(primera.intentoId);
  const procesos=await buildApp();
  try {
    iniciarProcesosCobro(procesos);iniciarProcesosCobro(procesos);await procesos.ready();
    await esperarCancelacion(primera.intentoId);
    const segunda=(await llamar('alumno','POST',ruta,{versionCobro:1})).json();await expirar(segunda.intentoId);
    const final=await esperarCancelacion(segunda.intentoId);
    await Promise.all([vencerReservas(),vencerReservas()]);
    assert.equal((await pool.query('select "canceladoEn"::text from "intentosInscripcion" where id=$1',[segunda.intentoId])).rows[0].canceladoEn,final.canceladoEn);
    assert.equal((await llamar('alumno','GET',`/api/cursos/${curso.id}`)).json().cuposDisponibles,1);
  } finally {await procesos.close();}
});

const cupones = '/api/admin/cupones';
const paquetes = '/api/paquetes';
const crearCupon = (codigo: string, usos = 1) => llamar('admin', 'POST', cupones,
  { codigo, usos, descuentoCentimos: 1050, vence: '2099-12-31' });
async function cursoPromocion(cambios: object = {}) {
  const curso = await crear(cambios);
  assert.equal((await llamar('admin', 'POST', '/api/cursos/' + curso.id + '/publicar')).statusCode, 200);
  return curso.id as string;
}

test('HU-48: último uso atómico, vigencia, permisos, reintento y pago por el importe descontado', async () => {
  const id = await cursoPromocion();
  const otroCurso = await cursoPromocion();
  const codigo = 'AHORRA' + id;
  assert.equal((await llamar('alumno', 'POST', cupones, {})).statusCode, 403);
  assert.equal((await llamar('docente', 'GET', cupones)).statusCode, 403);
  assert.equal((await crearCupon(codigo)).statusCode, 201);
  assert.equal((await crearCupon(codigo.toLowerCase())).statusCode, 409);
  const actores = ['alumno', 'otro'];
  const pagos = await Promise.all(actores.map(async (actor, indice) => {
    const curso = indice === 0 ? id : otroCurso;
    const reserva = await llamar(actor, 'POST', '/api/cursos/' + curso + '/inscribirme', { versionCobro: 1 });
    return reserva.json().pagoId;
  }));
  const aplicar = (indice: number, valor = codigo) => llamar(actores[indice]!, 'POST', '/api/pagos/' + pagos[indice] + '/cupon', { codigo: valor });
  assert.equal((await llamar('otro', 'POST', '/api/pagos/' + pagos[0] + '/cupon', { codigo })).statusCode, 403);
  assert.equal((await crearCupon('FIN' + id)).statusCode, 201);
  await pool.query("update cupones set vence='2000-01-01' where codigo=$1", ['FIN' + id]);
  assert.equal((await aplicar(0, 'FIN' + id)).json().code, 'CUPON_VENCIDO');
  const carreras = await Promise.all([aplicar(0), aplicar(1)]);
  const ganador = carreras.findIndex(r => r.statusCode === 200);
  assert.notEqual(ganador, -1, carreras[0]!.body);
  assert.equal(carreras[1 - ganador]!.json().code, 'CUPON_AGOTADO');
  assert.equal((await aplicar(ganador, ' ' + codigo.toLowerCase())).statusCode, 200);
  const lista = (await llamar('admin', 'GET', cupones)).json();
  assert.equal(lista.find((c: { codigo: string }) => c.codigo === codigo).disponibles, 0);
  const ruta = '/api/pagos/' + pagos[ganador];
  const pago = (await llamar(actores[ganador]!, 'GET', ruta)).json();
  assert.equal(pago.importeCentimos, 14000);
  assert.equal(pago.descuentoCentimos, 1050);
  const efectivo = { referencia: codigo, importeCentimos: 14000, fechaRecepcion: '2026-01-01' };
  assert.equal((await llamar('admin', 'POST', ruta + '/efectivo', efectivo)).statusCode, 200);
  assert.equal((await obtenerPago(pagos[1 - ganador]))?.importeCentimos, 15050);
});

async function ofrecerPaquete(cursos: string[]) {
  const entrada = { nombre: 'Didáctica ' + cursos[0], precioCentimos: 20001, cursos };
  assert.equal((await llamar('alumno', 'POST', '/api/admin/paquetes', entrada)).statusCode, 403);
  const alta = await llamar('admin', 'POST', '/api/admin/paquetes', entrada);
  assert.equal(alta.statusCode, 201, alta.body);
  const id = alta.json().id;
  assert.ok((await llamar('alumno', 'GET', paquetes)).json().some((p: { id: string }) => p.id === id));
  return paquetes + '/' + id + '/comprar';
}

test('HU-48: una orden de paquete, dos reservas y acceso conjunto únicamente al pagar', async () => {
  const cursos = [await cursoPromocion(), await cursoPromocion({ plazoPagoMinutos: 15 })];
  const ruta = await ofrecerPaquete([...cursos].reverse());
  const comprar = () => llamar('alumno', 'POST', ruta, {});
  const [primera, segunda] = await Promise.all([comprar(), comprar()]);
  assert.equal(primera.statusCode, 200, primera.body);
  assert.deepEqual(primera.json(), segunda.json());
  const { pagoId } = primera.json();
  const pago = '/api/pagos/' + pagoId;
  const detalle = (await llamar('alumno', 'GET', pago)).json();
  assert.equal(detalle.importeCentimos, 20001);
  assert.equal(detalle.paquete.cursos.length, 2);
  const inscripciones = () => Promise.all(cursos.map(async id => (await llamar('alumno', 'GET', '/api/cursos/' + id)).json().miInscripcion));
  const reservas = await inscripciones();
  assert.equal(reservas[0].venceEn, reservas[1].venceEn);
  assert.ok(reservas.every(t => t.pagoId === pagoId && t.estado === 'PENDIENTE_PAGO'));
  const efectivo = { referencia: 'PACK' + pagoId, importeCentimos: 20001, fechaRecepcion: '2026-01-01' };
  assert.equal((await llamar('admin', 'POST', pago + '/efectivo', { ...efectivo, importeCentimos: 15050 })).statusCode, 409);
  assert.equal((await llamar('admin', 'POST', pago + '/efectivo', efectivo)).statusCode, 200);
  assert.ok((await inscripciones()).every(t => t.estado === 'EN_CURSO' && t.estadoFinanciero === 'PAGADO'));
  const acceso = await pool.query('select "tieneAccesoCurso"(id,$2) as activo from cursos where id=any($1)', [cursos, usuarios.get('alumno')!.id]);
  assert.ok(acceso.rows.every(fila => fila.activo));
});

test('HU-48: si falta el segundo cupo no quedan reservas ni obligaciones parciales', async () => {
  const cursos = [await cursoPromocion(), await cursoPromocion()];
  const ruta = await ofrecerPaquete(cursos);
  await llamar('otro', 'POST', '/api/cursos/' + cursos[1] + '/inscribirme', { versionCobro: 1 });
  const rechazo = await llamar('alumno', 'POST', ruta, {});
  assert.equal(rechazo.statusCode, 409, rechazo.body);
  assert.equal((await pool.query('select 1 from "intentosInscripcion" where "cursoId"=$1', [cursos[0]])).rowCount, 0);
  assert.equal((await pool.query('select 1 from "obligacionesPago" where "cursoId"=$1', [cursos[0]])).rowCount, 0);
});

test('HU-48: el cupón no altera una operación iniciada y el paquete vencido pasa completo a conciliación', async () => {
  const cursos = [await cursoPromocion(), await cursoPromocion()];
  const compra = await llamar('alumno', 'POST', await ofrecerPaquete(cursos), {});
  const { pagoId } = compra.json();
  const codigo = 'PLAZO' + pagoId;
  await crearCupon(codigo);
  const usuario = Number(usuarios.get('alumno')!.id);
  await iniciarOperacion(pagoId, usuario, { medio: 'IZIPAY', clave: randomUUID(), cargaHash: 'prueba' });
  const ruta = '/api/pagos/' + pagoId;
  assert.equal((await llamar('alumno', 'POST', ruta + '/cupon', { codigo })).statusCode, 409);
  assert.equal((await obtenerPago(pagoId))?.importeCentimos, 20001);
  assert.equal((await pool.query('select disponibles from cupones where codigo=$1', [codigo])).rows[0].disponibles, 1);
  await pool.query(`update "intentosInscripcion" set "venceEn"=now()-interval '1 minute' where "pagoId"=$1 and "cursoId"=$2`, [pagoId, cursos[1]]);
  assert.equal((await llamar('alumno', 'GET', ruta)).json().exigible, false);
  const op = (await pool.query('select id from "operacionesPago" where "pagoId"=$1', [pagoId])).rows[0];
  await confirmarOperacion(op.id, { referencia: codigo, importeCentimos: 20001, moneda: 'PEN' });
  const pago = (await llamar('alumno', 'GET', ruta)).json();
  assert.equal(pago.incidencias[0].motivo, 'TARDIO');
  assert.equal((await pool.query(`select 1 from "intentosInscripcion" where "pagoId"=$1 and estado='CANCELADA'`, [pagoId])).rowCount, 2);
});

test('HU-48: el vencimiento incluye hoy en Lima y una orden no acumula descuentos', async () => {
  const id = await cursoPromocion();
  const alta = await llamar('alumno', 'POST', '/api/cursos/' + id + '/inscribirme', { versionCobro: 1 });
  const ruta = '/api/pagos/' + alta.json().pagoId + '/cupon';
  const hoy = (await pool.query(`select (now() at time zone 'America/Lima')::date::text as fecha`)).rows[0].fecha;
  const codigo = 'HOY-' + id;
  const otro = 'OTRO-' + id;
  const alto = 'ALTO-' + id;
  for (const valor of [codigo, otro, alto]) {
    const respuesta = await llamar('admin', 'POST', cupones, { codigo: valor, usos: 2, vence: hoy,
      descuentoCentimos: valor === alto ? 15050 : 1000 });
    assert.equal(respuesta.statusCode, 201, respuesta.body);
  }
  assert.equal((await llamar('alumno', 'POST', ruta, { codigo, importeCentimos: 1 })).statusCode, 422);
  assert.equal((await llamar('alumno', 'POST', ruta, { codigo: alto })).statusCode, 422);
  const repetidas = await Promise.all([1, 2].map(() => llamar('alumno', 'POST', ruta, { codigo })));
  assert.ok(repetidas.every(r => r.statusCode === 200 && r.json().importeCentimos === 14050));
  assert.equal((await llamar('alumno', 'POST', ruta, { codigo: otro })).statusCode, 409);
  const filas = await pool.query('select codigo,disponibles from cupones where codigo=any($1)', [[codigo, otro, alto]]);
  for (const fila of filas.rows) assert.equal(fila.disponibles, fila.codigo === codigo ? 1 : 2);
});

test('HU-60: cierre, liberación y reapertura concurrente sin reutilizar una orden vencida', async () => {
  const limite = new Date(Date.now() + 900000).toISOString();
  const curso = await crear({ limitePago: limite });
  const ruta = `/api/cursos/${curso.id}`;
  assert.equal(Date.parse(curso.plazoPago.limite), Date.parse(limite));
  await llamar('admin', 'POST', ruta + '/publicar');
  const reservar = () => llamar('alumno', 'POST', ruta + '/inscribirme', { versionCobro: 1 });
  const primera = (await reservar()).json();
  assert.equal(primera.venceEn, limite);
  const reabrir = () => llamar('admin', 'POST', ruta + '/reabrir-pago', { limite, cuposAdicionales: 2 });
  assert.equal((await reabrir()).json().code, 'PAGO_NO_CERRADO');
  const editar = (valor: string | null) => llamar('admin', 'PUT', ruta + '/plazo-pago', { limite: valor });
  assert.equal((await editar(null)).json().plazoPago, null);
  const detalle = async () => (await llamar('alumno', 'GET', ruta)).json();
  const sinLimite = (await detalle()).miInscripcion;
  assert.equal(Date.parse(sinLimite.venceEn) - Date.parse(sinLimite.inscritoEn), 3600000);
  const corto = new Date(Date.now() + 600000).toISOString();
  assert.equal((await editar(corto)).statusCode, 200);
  assert.equal((await detalle()).miInscripcion.venceEn, corto);
  // El cierre y el vencimiento de la orden corresponden al mismo instante.
  await pool.query(`with cierre as (
    update cursos set "limitePago"=now()-interval '1 second' where id=$1 returning "limitePago"
  ) update "intentosInscripcion" set "venceEn"=cierre."limitePago" from cierre where id=$2`, [curso.id, primera.intentoId]);
  const cerrado = await detalle();
  assert.equal(cerrado.plazoPago.cerrado, true);
  assert.equal(cerrado.plazoPago.cupoLiberado, true);
  assert.equal(cerrado.cuposDisponibles, 1);
  assert.equal((await llamar('otro','GET',ruta)).json().plazoPago.cupoLiberado, false);
  assert.equal((await editar(null)).json().code, 'PAGO_CERRADO');
  assert.equal((await reservar()).json().code, 'PAGO_CERRADO');
  const cambios = await Promise.all([reabrir(), reabrir()]);
  assert.deepEqual(cambios.map(c => c.statusCode).sort(), [200, 409]);
  assert.equal((await detalle()).cupos, 3);
  const nueva = await reservar();
  assert.equal(nueva.statusCode, 201, nueva.body);
  assert.notEqual(nueva.json().pagoId, primera.pagoId);
  assert.equal(nueva.json().venceEn, limite);
  assert.equal((await llamar('alumno','GET',`/api/pagos/${nueva.json().pagoId}`)).json().exigible, true);
  assert.equal((await llamar('alumno','GET',`/api/pagos/${primera.pagoId}`)).json().exigible, false);
});

test('HU-60: solo ADMIN, fecha futura con zona y límites solo para pago previo con sesiones', async () => {
  const limite = '2099-05-02T12:00:00-05:00';
  const curso = await crear();
  const ruta = `/api/cursos/${curso.id}`;
  for (const actor of ['docente', 'alumno']) {
    assert.equal((await llamar(actor, 'PUT', ruta + '/plazo-pago', { limite })).statusCode, 403);
    assert.equal((await llamar(actor, 'POST', ruta + '/reabrir-pago', { limite, cuposAdicionales: 1 })).statusCode, 403);
  }
  for (const fecha of ['2000-01-01T00:00:00Z', '2099-05-02T12:00:00']) {
    const respuesta = await llamar('admin','PUT',ruta + '/plazo-pago',{ limite: fecha });
    assert.equal(respuesta.statusCode,422);
    assert.ok(respuesta.json().fields.limite);
  }
  for (const cantidad of [-1, 1.5, 1001]) {
    const respuesta = await llamar('admin','POST',ruta + '/reabrir-pago',{ limite, cuposAdicionales: cantidad });
    assert.equal(respuesta.statusCode,422);
    assert.ok(respuesta.json().fields.cuposAdicionales);
  }
  assert.equal((await llamar('admin','PUT',ruta + '/plazo-pago',{ limite })).statusCode,200);
  await llamar('admin','POST',ruta + '/publicar');
  const reserva = (await llamar('alumno','POST',ruta + '/inscribirme',{ versionCobro: 1 })).json();
  assert.ok(Date.parse(reserva.venceEn) < Date.now() + 3601000);
  for (const cambios of [{ modalidad: 'GRABADO' }, { modalidadCobro: 'CERTIFICADO', plazoPagoMinutos: null },
    { modalidadCobro: 'GRATUITO', costo: 0, plazoPagoMinutos: null }]) {
    assert.equal((await llamar('admin','POST','/api/cursos',datos({ ...cambios, limitePago: limite }))).statusCode,422);
    const otro = await crear(cambios);
    assert.equal(otro.plazoPago, null);
    const rechazo = await llamar('admin','PUT',`/api/cursos/${otro.id}/plazo-pago`,{ limite });
    assert.equal(rechazo.json().code, cambios.modalidad ? 'CURSO_GRABADO' : 'SIN_PAGO_PREVIO');
  }
});

test('HU-60: el paquete comparte el primer vencimiento y respeta el plazo original al quitar límites', async () => {
  const corto = new Date(Date.now() + 300000).toISOString();
  const largo = new Date(Date.now() + 600000).toISOString();
  const cursos = [await cursoPromocion({ limitePago: corto }), await cursoPromocion({ limitePago: largo })];
  const compra = await llamar('alumno', 'POST', await ofrecerPaquete(cursos), {});
  assert.equal(compra.statusCode, 200, compra.body);
  const vencimientos = () => Promise.all(cursos.map(async id =>
    (await llamar('alumno', 'GET', '/api/cursos/' + id)).json().miInscripcion.venceEn));
  assert.deepEqual(await vencimientos(), [corto, corto]);
  for (const id of cursos) {
    const cambio = await llamar('admin', 'PUT', '/api/cursos/' + id + '/plazo-pago', { limite: null });
    assert.equal(cambio.statusCode, 200, cambio.body);
    const fechas = await vencimientos();
    assert.equal(fechas[0], fechas[1]);
    if (id === cursos[0]) assert.equal(fechas[0], largo);
    else assert.ok(Date.parse(fechas[0]) > Date.parse(largo));
  }
});

const pasado = '2020-01-01T00:00:00-05:00';
const futuro = '2099-01-01T00:00:00-05:00';
const alumnoId = () => usuarios.get('alumno')!.id;
const gratuita = { costo: 0, modalidadCobro: 'GRATUITO', plazoPagoMinutos: null };

test('HU-65: cierre automático en Lima, contacto privado y edición sin congelar la primera sesión', async () => {
  const id = await cursoPromocion(gratuita);
  const ruta = '/api/cursos/' + id;
  const detalle = async () => (await llamar('alumno', 'GET', ruta)).json();
  const editar = (cierreInscripciones: string | null) => llamar('admin', 'PUT', ruta, { cierreInscripciones });
  assert.equal((await detalle()).cierreInscripciones, null);
  await pool.query(`insert into classes(curso_id,nombre,instructor_id,fecha,hora_inicio,hora_fin,lugar,estado)
    select id,'Primera',instructor_id,'2020-01-03','08:30','10:00','Local','PROGRAMADA' from cursos where id=$1
    union all select id,'Cancelada',instructor_id,date '2019-01-01',time '08:30',time '10:00','Local','CANCELADA' from cursos where id=$1`, [id]);
  const cerrado = await detalle();
  assert.equal(cerrado.cierreInscripciones, '2020-01-03T13:30:00.000Z');
  assert.equal(cerrado.cierreConfigurado, null);
  assert.equal(cerrado.instructorContacto.correo, marca + '-docente@prueba.local');
  assert.equal((await llamar('alumno','POST',ruta+'/inscribirme')).json().code, 'INSCRIPCIONES_CERRADAS');
  assert.equal((await llamar('docente','PUT',ruta,{ cierreInscripciones: futuro })).statusCode, 403);
  assert.equal((await editar('2028-01-01')).statusCode, 422);
  assert.equal((await editar(futuro)).statusCode, 200);
  assert.equal((await detalle()).instructorContacto, undefined);
  assert.equal((await llamar('alumno','POST',ruta+'/inscribirme')).statusCode, 201);
  assert.equal((await editar(null)).json().cierreInscripciones, cerrado.cierreInscripciones);
  assert.equal((await llamar('alumno','POST',ruta+'/inscribirme')).statusCode, 200);
});

test('HU-65: DNI, autorización, motivo, duplicados, aforo y confirmación de inscripción tardía', async () => {
  const id = await cursoPromocion({ ...gratuita, cierreInscripciones: pasado });
  const ruta = '/api/cursos/' + id + '/inscripcion-tardia';
  const buscar = ruta + '?dni=' + alumnoId().padStart(8,'0');
  const entrada = { agremiadoId: alumnoId(), motivo: ' Comisión de servicio ' };
  for (const actor of ['ajeno','alumno']) {
    assert.equal((await llamar(actor,'GET',buscar)).statusCode, 403);
    assert.equal((await llamar(actor,'POST',ruta,entrada)).statusCode, 403);
  }
  const persona = await llamar('docente','GET',buscar);
  assert.equal(persona.statusCode, 200, persona.body);
  assert.equal(persona.json().id, alumnoId());
  assert.equal(persona.json().habilitado, true);
  assert.equal(persona.json().dni, undefined);
  assert.match(persona.headers['cache-control'] as string, /no-store/);
  assert.equal((await llamar('admin','GET',ruta+'?dni=123')).statusCode, 422);
  assert.equal((await llamar('admin','GET',ruta+'?dni=99999999')).statusCode, 404);
  assert.equal((await llamar('docente','POST',ruta,{...entrada,motivo:' '})).statusCode, 422);
  const altas = await Promise.all([1,2].map(() => llamar('docente','POST',ruta,entrada)));
  assert.deepEqual(altas.map(r=>r.statusCode).sort(),[201,409]);
  assert.equal(altas.find(r=>r.statusCode===409)!.json().code,'YA_INSCRITO');
  const segundo = { ...entrada, agremiadoId: usuarios.get('otro')!.id };
  assert.equal((await llamar('docente','POST',ruta,segundo)).json().code,'SIN_CUPOS');
  assert.equal((await llamar('admin','POST',ruta,segundo)).json().estado,'EN_CURSO');
  const filas = await pool.query(`select a.*,n.id as aviso from "inscripcionesTardias" a
    join "intentosInscripcion" t on t.id=a."intentoId" join "notificacionesCorreo" n
    on n."eventoId"=t.id::text and n.tipo='INSCRIPCION_CONFIRMADA' where t."cursoId"=$1 order by a.sobrecupo`,[id]);
  assert.equal(filas.rowCount,2);
  assert.deepEqual(filas.rows.map(f=>f.autorId),[usuarios.get('docente')!.id,usuarios.get('admin')!.id]);
  assert.ok(filas.rows.every(f=>f.fecha && f.motivo==='Comisión de servicio'));
  assert.deepEqual(filas.rows.map(f=>f.sobrecupo),[false,true]);
});

test('HU-65: el pago previo respeta el plazo y pertenece al colegiado, incluso con tarifa externa activada', async () => {
  const id = await cursoPromocion({ cierreInscripciones: futuro });
  const ruta = '/api/cursos/' + id;
  const alta = () => llamar('docente','POST',ruta+'/inscripcion-tardia',{agremiadoId:alumnoId(),motivo:'Viaje'});
  assert.equal((await alta()).json().code,'INSCRIPCIONES_ABIERTAS');
  await llamar('admin','PUT',ruta,{cierreInscripciones:pasado});
  const limite = new Date(Date.now()+600000).toISOString();
  await llamar('admin','PUT',ruta+'/plazo-pago',{limite});
  const anterior = env.inscripcionExternaHabilitada;
  try {
    env.inscripcionExternaHabilitada = true;
    const respuesta = await alta();
    assert.equal(respuesta.statusCode,201,respuesta.body);
    assert.deepEqual(respuesta.json(),{estado:'PENDIENTE_PAGO'});
    const detalle = (await llamar('alumno','GET',ruta)).json();
    assert.equal(detalle.miInscripcion.venceEn,limite);
    assert.equal(detalle.accesoContenido,false);
    const pago = await llamar('alumno','GET','/api/pagos/'+detalle.miInscripcion.pagoId);
    assert.equal(pago.json().importeCentimos,15050);
    const confirmaciones = async () => (await pool.query(`select tipo from "notificacionesCorreo"
      where "eventoId"=$1 and tipo='INSCRIPCION_CONFIRMADA'`, [detalle.miInscripcion.intentoId])).rowCount;
    assert.equal(await confirmaciones(),0);
    const recibo = { referencia:'HU65-'+id, importeCentimos:15050, fechaRecepcion:'2026-01-01' };
    const cobro = await llamar('admin','POST','/api/pagos/'+detalle.miInscripcion.pagoId+'/efectivo',recibo);
    assert.equal(cobro.statusCode,200,cobro.body);
    assert.equal((await llamar('alumno','GET',ruta)).json().estadoInscripcion,'EN_CURSO');
    assert.equal(await confirmaciones(),1);
  } finally { env.inscripcionExternaHabilitada = anterior; }
});

test('HU-65: las faltas anteriores afectan el porcentaje y se justifican con motivo y tope de HU-62', async () => {
  const id = await cursoPromocion(gratuita);
  const ruta = '/api/cursos/' + id;
  const tardia = ruta + '/inscripcion-tardia';
  const agremiadoId = alumnoId();
  const clases = await pool.query(`insert into classes(curso_id,nombre,instructor_id,fecha,hora_inicio,hora_fin,lugar)
    select c.id,'Clase '||dia,c.instructor_id,date '2020-04-01'+dia,'08:00','10:00','Local'
    from cursos c cross join generate_series(1,3) dia where c.id=$1 returning id`, [id]);
  assert.equal((await llamar('docente','POST',tardia,{agremiadoId,motivo:'Comisión'})).statusCode,201);
  const asistencia = async () => (await llamar('alumno','GET',ruta+'/mi-asistencia')).json();
  assert.equal((await asistencia()).totalSesiones,3);
  assert.equal((await asistencia()).presentes,0);
  const buscar = async () => (await llamar('admin','GET',tardia+'?dni='+agremiadoId.padStart(8,'0'))).json();
  assert.equal((await buscar()).faltasAnteriores.length,3);
  const justificar = (actor: string, indice: number) => llamar(actor,'POST',tardia+'/justificaciones',
    { agremiadoId, claseId: clases.rows[indice].id, motivo:'Licencia acreditada' });
  assert.equal((await justificar('ajeno',0)).statusCode,403);
  assert.equal((await justificar('docente',0)).json().code,'ASISTENCIA_BLOQUEADA');
  assert.equal((await justificar('admin',0)).statusCode,201);
  assert.equal((await justificar('admin',0)).statusCode,409);
  assert.equal((await justificar('admin',1)).statusCode,201);
  assert.equal((await buscar()).faltasAnteriores.length,1);
  assert.equal((await asistencia()).totalSesiones,2);
  assert.equal((await asistencia()).presentes,0);
  const requisitos = { porcentaje:80, notaMinima:null, documentos:false, previoId:null, justificacionesMaximas:2 };
  assert.equal((await llamar('docente','PUT',ruta+'/requisitos/configuracion',requisitos)).statusCode,200);
  assert.equal((await asistencia()).totalSesiones,1);
});
