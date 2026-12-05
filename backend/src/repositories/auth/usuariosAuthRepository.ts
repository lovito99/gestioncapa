import type { PoolClient } from "pg";
import { pool } from "../../shared/database.js";
import type { CredencialesUsuario, NuevoDocente, PublicUser, UsuarioParaSesion } from "../../entities/auth/usuarioPublico.js";
import { comprobarVersionConsentimiento, guardarConsentimiento } from "./consentimientoRepository.js";

export type UsuariosAuthRepository = {
  buscarPorEmail(email: string): Promise<CredencialesUsuario | null>;
  /** Solo usuarios activos: un usuario desactivado deja de estar autenticado. */
  buscarActivoPorId(id: number): Promise<UsuarioParaSesion | null>;
  /** Idempotente: no cambia la clave de un administrador que ya existe. */
  insertarAdministrador(nombre: string, email: string, hash: string): Promise<void>;
  /** Devuelve null si el DNI o el correo ya están registrados; los índices resuelven carreras entre instancias. */
  registrarDocente(datos: NuevoDocente, hash: string): Promise<PublicUser | null>;
};

export const restriccionesDuplicado = ["usersDniUnico", "usersCorreoNormalizadoUnico", "users_email_key"];

export async function insertarDocente(cliente: PoolClient, datos: NuevoDocente, hash: string | null) {
  const versionTerminos = await comprobarVersionConsentimiento(cliente, datos.versionTerminos);
  const usuario = (await cliente.query<PublicUser>(`insert into users
    (name,nombres,apellidos,email,celular,dni,password_hash,role)
    values($1,$2,$3,$4,$5,$6,$7,'agremiado') returning id,name,email,role`,
    [`${datos.nombres} ${datos.apellidos}`, datos.nombres, datos.apellidos, datos.email,
      datos.celular, datos.dni, hash])).rows[0]!;
  await guardarConsentimiento(cliente, usuario.id, versionTerminos, "REGISTRO_DOCENTE");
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
      select u.id,u.name,u.email,u.role,u."versionSesion",
        (select d.version from "documentosConsentimiento" d where d.vigente and u.role='agremiado'
          and not exists(select 1 from "auditoriaRegistro" a where a."usuarioId"=u.id and a."versionTerminos"=d.version)) as "consentimientoPendiente"
      from users u
      where u.id = $1 and u.active
      limit 1
    `,
      [id]
    );
    return result.rows[0] ?? null;
  },
  async insertarAdministrador(nombre, email, hash) {
    await pool.query('select "asegurarAdministradorInicial"($1, $2, $3)', [nombre, email, hash]);
  },
  async registrarDocente(datos, hash) {
    const cliente = await pool.connect();
    try {
      await cliente.query("begin");
      const usuario = await insertarDocente(cliente, datos, hash);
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
