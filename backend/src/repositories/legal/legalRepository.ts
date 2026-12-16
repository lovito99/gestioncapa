import type { PoolClient } from "pg";
import type { AceptacionLegal, EstadoBaseLegal, LegalRepository, PaqueteLegal, PublicacionLegal } from "../../entities/legal/legal.js";
import { pool } from "../../shared/database.js";
import { conTransaccion } from "../../shared/transaccion.js";
import { ErrorAplicacion } from "../../shared/errorAplicacion.js";

const camposPaquete = `v.revision::text, v.terminos, v.privacidad,
  to_char(v."publicadaEn" at time zone 'America/Lima','YYYY-MM-DD"T"HH24:MI:SS.MS"-05:00"') as "publicadaEn"`;
const horaAceptada = `to_char("aceptadaEn" at time zone 'America/Lima','YYYY-MM-DD"T"HH24:MI:SS.MS"-05:00"')`;

/** Este bloqueo se mantiene hasta el commit de cuenta/vínculo/aceptación. */
export async function comprobarRevisionLegal(cliente: PoolClient, revision: string) {
  const actual = (await cliente.query<{ revision: string | null }>('select revision::text from "politicaLegal" where id=true for share')).rows[0]?.revision;
  if (!actual) throw new ErrorAplicacion(503, "DOCUMENTO_LEGAL_NO_DISPONIBLE", "Los textos aún no están disponibles. Consulta al CPPP.");
  if (actual !== revision) throw new ErrorAplicacion(409, "VERSION_LEGAL_CAMBIO", "Los textos cambiaron. Lee la nueva versión antes de aceptar.");
}

export async function insertarAceptacionLegal(cliente: PoolClient, usuarioId: number, revision: string) {
  await cliente.query(`insert into "aceptacionesLegales"("usuarioId",revision,"aceptaTerminos","aceptaPrivacidad")
    values($1,$2,true,true) on conflict("usuarioId",revision) do nothing`, [usuarioId, revision]);
  return (await cliente.query<AceptacionLegal>(`select revision::text as "revisionLegal", ${horaAceptada} as "aceptadaEnLima"
    from "aceptacionesLegales" where "usuarioId"=$1 and revision=$2`, [usuarioId, revision])).rows[0]!;
}

export const legalRepository: LegalRepository = {
  async vigente() {
    return (await pool.query<PaqueteLegal>(`select ${camposPaquete} from "politicaLegal" p
      join "versionesLegales" v on v.revision=p.revision where p.id=true`)).rows[0] ?? null;
  },
  async version(revision) {
    return (await pool.query<PaqueteLegal>(`select ${camposPaquete} from "versionesLegales" v where v.revision=$1`, [revision])).rows[0] ?? null;
  },
  async estado(usuarioId) {
    return (await pool.query<EstadoBaseLegal>(`select p.revision::text as "revisionVigente",
      a.revision::text as "revisionAceptada", ${horaAceptada} as "aceptadaEnLima"
      from "politicaLegal" p left join lateral (
        select revision,"aceptadaEn" from "aceptacionesLegales" where "usuarioId"=$1
        order by (revision=p.revision) desc,"aceptadaEn" desc,id desc limit 1
      ) a on true where p.id=true`, [usuarioId])).rows[0]
      ?? { revisionVigente: null, revisionAceptada: null, aceptadaEnLima: null };
  },
  aceptar(usuarioId, revision) {
    return conTransaccion(pool, async cliente => {
      const persona = await cliente.query("select id from users where id=$1 and active and role in ('agremiado','instructor') for share", [usuarioId]);
      if (!persona.rowCount) throw new ErrorAplicacion(401, "NO_AUTENTICADO", "Tu sesión expiró. Vuelve a ingresar.");
      await comprobarRevisionLegal(cliente, revision);
      return insertarAceptacionLegal(cliente, usuarioId, revision);
    });
  }
};

export function publicarLegal(paquete: PublicacionLegal) {
  return conTransaccion(pool, async cliente => {
    const actual = (await cliente.query<{ revision: string | null }>('select revision::text from "politicaLegal" where id=true for update')).rows[0];
    if (!actual) throw new Error("Falta la fila de política legal; revisa las migraciones.");
    const previa = (await cliente.query<PublicacionLegal>(`select revision::text,terminos,privacidad,"referenciaAprobacion"
      from "versionesLegales" where revision=$1`, [paquete.revision])).rows[0];
    if (previa) {
      const igual = previa.referenciaAprobacion === paquete.referenciaAprobacion
        && ["terminos", "privacidad"].every(tipo => {
          const clave = tipo as "terminos" | "privacidad";
          return ["version", "titulo", "contenido", "huella"].every(campo =>
            previa[clave][campo as keyof typeof previa.terminos] === paquete[clave][campo as keyof typeof paquete.terminos]);
        });
      if (!igual || actual.revision !== paquete.revision) throw new ErrorAplicacion(409, "VERSION_LEGAL_INMUTABLE", "No se puede modificar ni reactivar una versión publicada.");
      return { revision: paquete.revision, creada: false };
    }
    await cliente.query(`insert into "versionesLegales"(revision,terminos,privacidad,"referenciaAprobacion") values($1,$2,$3,$4)`,
      [paquete.revision, JSON.stringify(paquete.terminos), JSON.stringify(paquete.privacidad), paquete.referenciaAprobacion]);
    await cliente.query('update "politicaLegal" set revision=$1 where id=true', [paquete.revision]);
    return { revision: paquete.revision, creada: true };
  });
}
