import assert from "node:assert/strict";
import { setTimeout as esperar } from "node:timers/promises";
import { env } from "../../src/config/env.js";
import { pool } from "../../src/shared/database.js";

/** Comprobar antes de migrar, sembrar o escribir fixtures. El destino debe ser desechable. */
export function exigirEntornoAsistencia() {
  assert.equal(env.NODE_ENV, "test", "Asistencia requiere NODE_ENV=test y PostgreSQL/Redis de pruebas aislados.");
}

export async function marcasDeAsistencia(claseId: string) {
  return (await pool.query<{ id: string; usuarioId: string; actorId: string; origen: string; hora: string }>(
    `select id::text, user_id::text as "usuarioId", created_by::text as "actorId", origen,
      to_char(timestamp_lima,'YYYY-MM-DD"T"HH24:MI:SS"-05:00"') as hora
     from attendances where class_id=$1 order by user_id`, [claseId])).rows;
}

/** Solo cuenta solicitudes bloqueadas por nuestra conexión, no actividad ajena. */
export async function esperarBloqueadas(bloqueadorId: number, cantidad = 1) {
  const limite = Date.now() + 5_000;
  while (Date.now() < limite) {
    const resultado = await pool.query<{ cantidad: number }>(
      `select count(*)::int as cantidad from pg_stat_activity
       where datname=current_database() and $1=any(pg_blocking_pids(pid))`, [bloqueadorId]
    );
    if (resultado.rows[0]!.cantidad >= cantidad) return;
    await esperar(20);
  }
  assert.fail(`No llegaron ${cantidad} solicitudes al bloqueo controlado de asistencia.`);
}

/** Arranca cada inject y comprueba el solapamiento real antes de liberar la sesión. */
export async function carreraDeAsistencia<T>(claseId: string, solicitudes: () => PromiseLike<T>[]) {
  const cliente = await pool.connect();
  let pendientes: Promise<T>[] = [];
  try {
    await cliente.query("begin");
    const bloqueo = await cliente.query<{ pid: number }>("select pg_backend_pid() as pid");
    await cliente.query("select id from classes where id=$1 for update", [claseId]);
    pendientes = solicitudes().map(solicitud => Promise.resolve(solicitud));
    // Adjuntar handlers desde el inicio evita rechazos sin gestionar si falla la espera.
    const resueltas = Promise.allSettled(pendientes);
    await esperarBloqueadas(bloqueo.rows[0]!.pid, pendientes.length);
    await cliente.query("commit");
    await resueltas;
    return await Promise.all(pendientes);
  } finally {
    try {
      await cliente.query("rollback");
    } finally {
      cliente.release();
      await Promise.allSettled(pendientes);
    }
  }
}
