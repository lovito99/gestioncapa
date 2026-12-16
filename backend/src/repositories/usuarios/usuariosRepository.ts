import type { Afiliacion } from "../../entities/cursos/curso.js";
import { padronVigente } from "../cursos/padron.js";
import type { Pool } from "pg";
import { esViolacionUnica, type Consultor } from "../../shared/database.js";
import { conTransaccion } from "../../shared/transaccion.js";
import { ErrorAplicacion } from "../../shared/errorAplicacion.js";
import type { Rol, Usuario } from "../../entities/usuarios/usuario.js";

type DatosUsuario = { nombre: string; email: string; dni?: string | undefined; rol: Rol; activo: boolean };
type DatosEdicionUsuario = Omit<DatosUsuario, "email"> & { email?: string | undefined };
type Auditoria = { usuarioId: string; actorId: number; anterior?: string; nuevo: string; motivo: string };

/** Operaciones disponibles dentro de la transacción de gestión de usuarios. */
export type UsuariosTransaccion = {
  /** Serializa las altas y ediciones para que no se pierda el último administrador. */
  bloquearGestion(): Promise<void>;
  esAdminActivo(id: number): Promise<boolean>;
  bloquearUsuario(id: number): Promise<{ rol: string; activo: boolean } | null>;
  /** Devuelve null si el correo ya pertenece a otra cuenta; la transacción debe abandonarse. */
  crear(datos: DatosUsuario & { hash: string }): Promise<Usuario | null>;
  /** Devuelve null si el correo ya pertenece a otra cuenta; la transacción debe abandonarse. */
  actualizar(id: number, datos: DatosEdicionUsuario): Promise<Usuario | null>;
  auditar(registro: Auditoria): Promise<void>;
};

type Coincidencia = Omit<Usuario, "dni"> & { dniParcial: string | null; afiliacion: Afiliacion | null };

export type UsuariosRepository = {
  buscar(filtro: { buscar: string; rol?: Rol | undefined; limite: number; desplazamiento: number }): Promise<{ items: Coincidencia[]; total: number }>;
  enTransaccion<T>(trabajo: (tx: UsuariosTransaccion) => Promise<T>): Promise<T>;
};

const columnas = "id::text,name as nombre,email,dni,role as rol,active as activo";
// Bloqueo consultivo compartido por todas las operaciones de gestión de usuarios.
const claveGestion = 351426;

async function siCorreoLibre(consulta: Promise<{ rows: Usuario[] }>) {
  try {
    return (await consulta).rows[0] ?? null;
  } catch (error) {
    if (esViolacionUnica(error) && (error as { constraint?: string }).constraint === "usersDniUnico") {
      throw new ErrorAplicacion(409, "DNI_REGISTRADO", "Ese DNI ya está asociado a otra cuenta.");
    }
    if (esViolacionUnica(error)) return null;
    throw error;
  }
}

function transaccion(cliente: Consultor): UsuariosTransaccion {
  return {
    async bloquearGestion() {
      await cliente.query(`select pg_advisory_xact_lock(${claveGestion})`);
    },
    async esAdminActivo(id) {
      return Boolean((await cliente.query("select id from users where id=$1 and role='admin' and active for share", [id])).rowCount);
    },
    async bloquearUsuario(id) {
      return (await cliente.query<{ rol: string; activo: boolean }>("select role as rol,active as activo from users where id=$1 for update", [id])).rows[0] ?? null;
    },
    crear({ nombre, email, hash, rol, activo, dni }) {
      return siCorreoLibre(cliente.query<Usuario>(`insert into users(name,email,password_hash,role,active,dni) values($1,$2,$3,$4,$5,$6) returning ${columnas}`,
        [nombre, email, hash, rol, activo, dni ?? null]));
    },
    actualizar(id, { nombre, email, rol, activo, dni }) {
      return siCorreoLibre(cliente.query<Usuario>(`update users set name=$2,email=coalesce($3::varchar,email),role=$4,active=$5,dni=coalesce($6,dni),
        "versionSesion"="versionSesion"+case when lower(email)<>$3::varchar then 1 else 0 end, updated_at=now()
        where id=$1 returning ${columnas}`, [id, nombre, email ?? null, rol, activo, dni ?? null]));
    },
    async auditar({ usuarioId, actorId, anterior, nuevo, motivo }) {
      await cliente.query(`insert into "auditoriaRoles"("usuarioId","actorId",anterior,nuevo,motivo) values($1,$2,$3,$4,$5)`,
        [usuarioId, actorId, anterior ?? null, nuevo, motivo]);
    }
  };
}

export function crearUsuariosRepository(pool: Pick<Pool, "query" | "connect">): UsuariosRepository {
  return {
    async buscar({ buscar, rol, limite, desplazamiento }) {
      const filtro = `($2::text is null or role=$2) and (dni=$1 or strpos(lower(name||' '||email),lower($1))>0)`;
      const parametros = [buscar, rol ?? null];
      // Solo se cruza con el padrón la página solicitada. El DNI íntegro no sale de la consulta.
      const items = (await pool.query<Coincidencia>(`
        select u.id::text, u.name as nombre, u.email, u.role as rol, u.active as activo,
          '•••• ' || right(u.dni,4) as "dniParcial",
          case when r.id is not null then json_build_object(
            'habilitado', p.habilitado, 'vinculado', p."usuarioIdVerificado"=u.id) end as afiliacion
        from (select id,name,email,role,active,dni from users where ${filtro}
          order by name,id limit $3 offset $4) u
        left join "controlPadronCppp" r on ${padronVigente}
        left join "padronCppp" p on r.id is not null and p.dni=u.dni
        order by u.name,u.id`, [...parametros, limite, desplazamiento])).rows;
      const total = (await pool.query<{ total: number }>(`select count(*)::int as total from users where ${filtro}`, parametros)).rows[0]!.total;
      return { items, total };
    },
    enTransaccion(trabajo) {
      return conTransaccion(pool, (cliente) => trabajo(transaccion(cliente)));
    }
  };
}
