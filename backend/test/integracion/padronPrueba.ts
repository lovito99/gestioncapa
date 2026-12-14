import { env } from '../../src/config/env.js';
import { pool } from '../../src/shared/database.js';
import { conTransaccion } from '../../src/shared/transaccion.js';

// Solo los agremiados creados por esta suite, en la base aislada de integración.
export async function prepararPadron(ids: (string | number)[]) {
  if (env.NODE_ENV !== 'test') throw new Error('El padrón de pruebas requiere NODE_ENV=test.');
  await conTransaccion(pool, async cliente => {
    await cliente.query(`insert into "controlPadronCppp"(id,"validadoEn","vigenteHasta")
      values(1,now(),now()+interval '1 hour')`);
    await cliente.query(`with personas as (
      update users set dni=lpad(id::text,8,'0') where id=any($1::bigint[]) and role='agremiado' returning id,dni
    ) insert into "padronCppp"(dni,habilitado,"usuarioIdVerificado") select dni,true,id from personas`, [ids]);
  });
  return async () => {
    await pool.query('delete from "padronCppp" where "usuarioIdVerificado"=any($1::bigint[])', [ids]);
    await pool.query('delete from "controlPadronCppp" where id=1');
  };
}
