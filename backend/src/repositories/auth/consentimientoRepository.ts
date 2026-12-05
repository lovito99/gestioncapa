import type { PoolClient } from 'pg';
import { pool } from '../../shared/database.js';
import { ErrorAplicacion } from '../../shared/errorAplicacion.js';
import { conTransaccion } from '../../shared/transaccion.js';

export const avisoAnterior = 'https://www.cpppregion-cusco.com/privacidad.html';

export async function leerDocumentoConsentimiento(version: string | null) {
  return (await pool.query<{ version: string; terminos: string; privacidad: string }>(`
    select version,terminos,privacidad from "documentosConsentimiento"
    where ($1::text is null and vigente) or version=$1`, [version])).rows[0] ?? null;
}

export async function comprobarVersionConsentimiento(cliente: PoolClient, recibida?: string) {
  // La activación espera al alta o aceptación en curso, incluida la primera publicación.
  await cliente.query('lock table "documentosConsentimiento" in share mode');
  const { rows } = await cliente.query<{ version: string }>('select version from "documentosConsentimiento" where vigente');
  const vigente = rows[0]?.version;
  if (vigente !== recibida) {
    throw new ErrorAplicacion(409, 'CONSENTIMIENTO_DESACTUALIZADO', 'Lee y acepta el documento vigente para continuar.');
  }
  return vigente;
}

export async function guardarConsentimiento(cliente: PoolClient, usuarioId: number, version: string | undefined,
  accion: 'REGISTRO_DOCENTE' | 'ACEPTACION_TERMINOS') {
  await cliente.query(`insert into "auditoriaRegistro"("usuarioId",accion,fecha,"aceptaPrivacidad","versionAviso","versionTerminos")
    values($1,$2,clock_timestamp(),true,$3,$4) on conflict ("usuarioId","versionTerminos") do nothing`, [usuarioId, accion, version ?? avisoAnterior, version ?? null]);
}

export function aceptarConsentimiento(usuarioId: number, version: string) {
  return conTransaccion(pool, async cliente => {
    await comprobarVersionConsentimiento(cliente, version);
    await guardarConsentimiento(cliente, usuarioId, version, 'ACEPTACION_TERMINOS');
  });
}
