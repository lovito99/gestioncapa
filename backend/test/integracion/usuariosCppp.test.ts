import { inyectarConLegal } from "../legalFixtures.js";
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { migrar } from '../../src/shared/migraciones.js';
import { pool } from '../../src/shared/database.js';
import { redis } from '../../src/shared/redis.js';
const usuarios = new Map<string,{ id:number; token:string }>();
const creados: number[] = [];
let app: FastifyInstance;
const pedir = (actor:string,method:'GET'|'POST'|'PUT',url:string,payload?:object) => inyectarConLegal(app, {method,url,headers:{authorization:`Bearer ${usuarios.get(actor)!.token}`},...(payload?{payload}:{})});
before(async () => {
  await migrar(pool);app=await buildApp();
  for(const rol of ['admin','instructor','agremiado']) {
    const id=(await pool.query<{id:number}>("insert into users(name,email,password_hash,role) values($1,$2,'sin-clave',$1) returning id",[rol,`${randomUUID()}@prueba.local`])).rows[0]!.id;
    creados.push(id);usuarios.set(rol,{id,token:app.jwt.sign({sub:String(id)})});
  }
});
after(async () => {try {await pool.query('delete from users where id=any($1::bigint[])',[creados]);} finally {await app?.close();await pool.end();redis.disconnect();}});
test('HU-35: solo el administrador puede listar, crear y editar usuarios',async () => {
  for(const actor of ['instructor','agremiado']) for(const [method,url] of [['GET','/api/usuarios'],['POST','/api/usuarios'],['PUT',`/api/usuarios/${usuarios.get('agremiado')!.id}`]] as const) assert.equal((await pedir(actor,method,url,method==='GET'?undefined:{})).statusCode,403);
  assert.equal((await pedir('admin','GET','/api/usuarios?tamanoPagina=51')).statusCode,422);
});
test('HU-35: alta con bcrypt, edición y desactivación auditadas; sesión antigua revocada por estado',async () => {
  const datos={nombre:'Docente de prueba',email:`${randomUUID()}@prueba.local`,rol:'agremiado',activo:true,password:'abcdefgh',motivo:'Alta para capacitación'};
  const respuesta=await pedir('admin','POST','/api/usuarios',datos);assert.equal(respuesta.statusCode,201,respuesta.body);
  const id=Number(respuesta.json().id);creados.push(id);
  const fila=(await pool.query('select password_hash from users where id=$1',[id])).rows[0]!;
  assert.equal(await bcrypt.compare(datos.password,fila.password_hash),true);
  assert.ok(!respuesta.body.includes('password'));
  const {password,...cambio}=datos;
  const actualizada=await pedir('admin','PUT',`/api/usuarios/${id}`,{...cambio,rol:'instructor',activo:false,motivo:'Cambio de funciones'});assert.equal(actualizada.statusCode,200,actualizada.body);
  assert.equal(actualizada.json().rol,'instructor');assert.equal(actualizada.json().activo,false);
  assert.equal((await inyectarConLegal(app, {method:'GET',url:'/api/auth/me',headers:{authorization:`Bearer ${app.jwt.sign({sub:String(id)})}`}})).statusCode,401);
  const auditoria=(await pool.query('select "actorId",motivo,fecha from "auditoriaRoles" where "usuarioId"=$1 order by id',[id])).rows;
  assert.equal(auditoria.length,2);assert.equal(Number(auditoria[1]!.actorId),Number(usuarios.get('admin')!.id));assert.equal(auditoria[1]!.motivo,'Cambio de funciones');assert.ok(auditoria[1]!.fecha instanceof Date);
  assert.equal((await pedir('admin','POST','/api/usuarios',datos)).statusCode,409);
  assert.equal((await pedir('admin','PUT',`/api/usuarios/${usuarios.get('admin')!.id}`,{...cambio,rol:'agremiado'})).statusCode,409);
  assert.equal((await pedir('admin','POST','/api/usuarios',{...datos,email:`${randomUUID()}@prueba.local`,rol:'coordinador'})).statusCode,422);
});
test('T-26: el administrador no puede retirarse su propio rol aunque su correo no cambie',async () => {
  const admin=usuarios.get('admin')!;
  const {email}=(await pool.query<{email:string}>('select email from users where id=$1',[admin.id])).rows[0]!;
  const respuesta=await pedir('admin','PUT',`/api/usuarios/${admin.id}`,{nombre:'admin',email,rol:'agremiado',activo:true,motivo:'Autodegradación'});
  assert.equal(respuesta.statusCode,409,respuesta.body);
  assert.equal(respuesta.json().code,'CUENTA_PROPIA');
  assert.equal((await pool.query('select role from users where id=$1',[admin.id])).rows[0]!.role,'admin');
});

test('HU-27: solo el administrador busca cuentas y consulta la habilitación sin recibir el DNI completo', async () => {
  const buscar = (texto: string, opciones = '') => '/api/usuarios?buscar=' + encodeURIComponent(texto) + opciones;
  for (const rol of ['instructor', 'agremiado']) {
    const respuesta = await pedir(rol, 'GET', buscar('00123456', '&rol=agremiado'));
    assert.equal(respuesta.statusCode, 403);
    assert.equal(respuesta.json().code, 'SIN_PERMISO');
  }
  const personas = (await pool.query<{ id: string; dni: string }>(`
    insert into users(name,email,password_hash,role,active,dni) values
      ('Nora HU27','nora.hu27@prueba.local','sin-clave','agremiado',false,'00123456'),
      ('Nora HU27','otra.hu27@prueba.local','sin-clave','agremiado',true,'00234567'),
      ('Nora HU27','docente.hu27@prueba.local','sin-clave','instructor',true,null)
    returning id::text,dni`)).rows;
  creados.push(...personas.map(p => Number(p.id)));
  const [primera, segunda] = personas;
  await pool.query(`insert into "controlPadronCppp"(id,"validadoEn","vigenteHasta")
    values(1,now()-interval '1 hour',now()+interval '1 hour')`);
  try {
    await pool.query(`insert into "padronCppp"(dni,habilitado,"usuarioIdVerificado") values ($1,true,$2),($3,false,$4)`,
      [primera!.dni, primera!.id, segunda!.dni, segunda!.id]);
    const pagina = await pedir('admin', 'GET', buscar('  nOra hU2  ', '&rol=agremiado&pagina=2&tamanoPagina=1'));
    assert.equal(pagina.statusCode, 200, pagina.body);
    assert.equal(pagina.headers['cache-control'], 'private, no-store');
    assert.deepEqual(pagina.json(), { pagina: 2, tamanoPagina: 1, total: 2, items: [{
      id: segunda!.id, nombre: 'Nora HU27', email: 'otra.hu27@prueba.local', rol: 'agremiado', activo: true,
      dniParcial: '•••• 4567', habilitacion: 'INHABILITADO',
    }] });
    for (const texto of [primera!.dni, 'NORA.HU27@PRUEBA', 'Nora.hu27@prueba.local']) {
      const respuesta = await pedir('admin', 'GET', buscar(texto));
      assert.equal(respuesta.json().total, 1);
      assert.doesNotMatch(respuesta.body, /00123456|"dni"|"password_hash"/);
      assert.deepEqual(respuesta.json().items[0], { id: primera!.id, nombre: 'Nora HU27', email: 'nora.hu27@prueba.local',
        rol: 'agremiado', activo: false, dniParcial: '•••• 3456', habilitacion: 'HABILITADO' });
    }
    assert.equal((await pedir('admin', 'GET', buscar('0012345', '&rol=agremiado'))).json().items.some(
      (persona: { id: string }) => persona.id === primera!.id), false);
    const sinDni = (await pedir('admin', 'GET', buscar('docente.hu27'))).json().items[0];
    assert.equal(sinDni.dniParcial, null);
    assert.equal(sinDni.habilitacion, 'SIN_DNI');
    assert.equal((await pedir('admin', 'GET', buscar('Nora HU27'))).json().total, 3);
    assert.deepEqual((await pedir('admin', 'GET', buscar('noexiste-hu27'))).json(), { items: [], total: 0, pagina: 1, tamanoPagina: 20 });
    assert.equal((await pedir('admin', 'GET', buscar('Nora', '&rol=invalido'))).statusCode, 422);
    const consultarEstado = async () => (await pedir('admin', 'GET', buscar(primera!.dni))).json().items[0].habilitacion;
    await pool.query('update "padronCppp" set "usuarioIdVerificado"=null where dni=$1', [primera!.dni]);
    assert.equal(await consultarEstado(), 'SIN_VINCULO');
    await pool.query('delete from "padronCppp" where dni=$1', [primera!.dni]);
    assert.equal(await consultarEstado(), 'NO_ENCONTRADO');
    await pool.query(`update "controlPadronCppp" set "vigenteHasta"=now()-interval '1 minute' where id=1`);
    assert.equal(await consultarEstado(), 'NO_DISPONIBLE');
  } finally {
    await pool.query('delete from "padronCppp" where dni=any($1::text[])', [[primera!.dni, segunda!.dni]]);
    await pool.query('delete from "controlPadronCppp" where id=1');
  }
});
