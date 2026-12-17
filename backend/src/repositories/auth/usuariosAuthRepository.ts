import type { PoolClient } from "pg";
import { pool } from "../../shared/database.js";
import type { CredencialesUsuario, NuevoDocente, PublicUser, UsuarioParaSesion } from "../../entities/auth/usuarioPublico.js";
import type { ConsentimientoLegal } from "../../entities/legal/legal.js";
import { comprobarRevisionLegal, insertarAceptacionLegal } from "../legal/legalRepository.js";

export type UsuariosAuthRepository = {
  buscarPorEmail(email: string): Promise<CredencialesUsuario | null>;
  /** Solo usuarios activos: un usuario desactivado deja de estar autenticado. */
  buscarActivoPorId(id: number): Promise<UsuarioParaSesion | null>;
  /** Idempotente: no cambia la clave de un administrador que ya existe. */
  insertarAdministrador(nombre: string, email: string, hash: string): Promise<void>;
  /** Devuelve null si el DNI o el correo ya están registrados; los índices resuelven carreras entre instancias. */
  registrarDocente(datos: NuevoDocente, hash: string, consentimiento: ConsentimientoLegal): Promise<PublicUser | null>;
};

export const restriccionesDuplicado = ["usersDniUnico", "usersCorreoNormalizadoUnico", "users_email_key"];

export async function insertarDocente(cliente: PoolClient, datos: NuevoDocente, hash: string | null, consentimiento: ConsentimientoLegal) {
  await comprobarRevisionLegal(cliente, consentimiento.revisionLegal);
  const usuario = (await cliente.query<PublicUser>(`insert into users
    (name,nombres,apellidos,email,celular,dni,password_hash,role,"gradoAcademico",especialidad,"tieneTitulo","numeroTitulo")
    values($1,$2,$3,$4,$5,$6,$7,'agremiado',$8,$9,$10,$11) returning id,name,email,role`,
    [`${datos.nombres} ${datos.apellidos}`, datos.nombres, datos.apellidos, datos.email,
      datos.celular, datos.dni, hash, datos.gradoAcademico, datos.especialidad, datos.tieneTitulo, datos.numeroTitulo])).rows[0]!;
  await cliente.query(`insert into "auditoriaRegistro"("usuarioId","aceptaPrivacidad","versionAviso") values($1,true,$2)`, [usuario.id, `/api/legal/versiones/${consentimiento.revisionLegal}`]);
  await insertarAceptacionLegal(cliente, usuario.id, consentimiento.revisionLegal);
  return usuario;
}

export const usuariosAuthRepository: UsuariosAuthRepository = {
  async buscarPorEmail(email) {
    const result = await pool.query<CredencialesUsuario>(
      `
      select id, name, email, role, password_hash, active, "versionSesion"
      from users
      where lower(email) = $1
      limit 1
    `,
      [email]
    );
    return result.rows[0] ?? null;
  },
  async buscarActivoPorId(id) {
    const result = await pool.query<UsuarioParaSesion>(
      `
      select id, name, email, role, "versionSesion"
      from users
      where id = $1 and active
      limit 1
    `,
      [id]
    );
    return result.rows[0] ?? null;
  },
  async insertarAdministrador(nombre, email, hash) {
    await pool.query('select "asegurarAdministradorInicial"($1, $2, $3)', [nombre, email, hash]);
  },
  async registrarDocente(datos, hash, consentimiento) {
    const cliente = await pool.connect();
    try {
      await cliente.query("begin");
      const usuario = await insertarDocente(cliente, datos, hash, consentimiento);
      await cliente.query("commit");
      return usuario;
    } catch (error) {
      await cliente.query("rollback");
      const fallo = error as { code?: string; constraint?: string };
      if (fallo.code === "23505" && restriccionesDuplicado.includes(fallo.constraint ?? "")) return null;
      throw error;
    } finally {
      cliente.release();
    }
  }
};
