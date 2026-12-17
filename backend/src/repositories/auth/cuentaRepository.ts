import type { DatosAcademicos } from "../../entities/auth/usuarioPublico.js";
import { pool } from "../../shared/database.js";
import { conTransaccion } from "../../shared/transaccion.js";

export type UsoEnlaceCuenta = "RECUPERACION" | "CORREO";
type TitularEnlace = { id: string; email: string; versionSesion: number; hash: string | null };
type Perfil = { nombre: string; dni: string | null; email: string; celular: string | null; tieneContrasena: boolean };
type FilaPerfil = Perfil & { formacion: DatosAcademicos | null };
const columnasPerfil = `name as nombre,dni,email,celular,(password_hash is not null) as "tieneContrasena",
  case when role='agremiado' and "gradoAcademico" is not null then jsonb_strip_nulls(jsonb_build_object(
    'gradoAcademico',"gradoAcademico",'especialidad',especialidad,'tieneTitulo',"tieneTitulo",'numeroTitulo',"numeroTitulo"))
  end as formacion`;

function perfilDe(fila?: FilaPerfil) {
  if (!fila) return null;
  const { formacion, ...perfil } = fila;
  return { ...perfil, ...formacion };
}

const vigente = `e.huella=$1 and e.uso=$2 and e."venceEn">clock_timestamp()
  and u.active and u."versionSesion"=e."versionSesion" and lower(u.email)=e."correoActual"`;

export const cuentaRepository = {
  async perfil(id: number, version: number) {
    return perfilDe((await pool.query<FilaPerfil>(`select ${columnasPerfil} from users where id=$1 and active and "versionSesion"=$2`,
      [id, version])).rows[0]);
  },

  async editarAcademico(id: number, version: number, datos: DatosAcademicos) {
    return perfilDe((await pool.query<FilaPerfil>(
      `update users set "gradoAcademico"=$3,especialidad=$4,"tieneTitulo"=$5,"numeroTitulo"=$6,updated_at=now()
       where id=$1 and active and role='agremiado' and "versionSesion"=$2 returning ${columnasPerfil}`,
      [id, version, datos.gradoAcademico, datos.especialidad, datos.tieneTitulo, datos.numeroTitulo ?? null])).rows[0]);
  },

  async editarCelular(id: number, version: number, celular: string) {
    return perfilDe((await pool.query<FilaPerfil>(
      `update users set celular=$3,updated_at=now() where id=$1 and active and "versionSesion"=$2 returning ${columnasPerfil}`,
      [id, version, celular])).rows[0]);
  },

  async correoOcupado(email: string) {
    return Boolean((await pool.query("select 1 from users where lower(email)=$1", [email])).rowCount);
  },

  async emitir(uso: UsoEnlaceCuenta, huella: string, correo: string, actor?: { id: number; version: number; destino: string }) {
    const resultado = await pool.query<{ id: string }>(`
      insert into "enlacesCuenta" ("usuarioId",uso,huella,"venceEn","versionSesion","correoActual","correoDestino")
      select u.id,$1::varchar,$2::char(64),clock_timestamp() + interval '30 minutes',u."versionSesion",lower(u.email),$4::varchar
      from users u
      where u.active and lower(u.email)=$3
        and (($1='RECUPERACION' and u.password_hash is not null) or ($1='CORREO' and u.id=$5 and u."versionSesion"=$6))
      for update of u
      on conflict ("usuarioId",uso) do update set huella=excluded.huella,"venceEn"=excluded."venceEn",
        "versionSesion"=excluded."versionSesion","correoActual"=excluded."correoActual","correoDestino"=excluded."correoDestino"
      returning "usuarioId"::text as id`, [uso, huella, correo, actor?.destino ?? null, actor?.id ?? null, actor?.version ?? null]);
    return resultado.rows[0]?.id ?? null;
  },

  async titular(uso: UsoEnlaceCuenta, huella: string) {
    return (await pool.query<TitularEnlace>(`select u.id::text,u.email,u."versionSesion",u.password_hash as hash
      from "enlacesCuenta" e join users u on u.id=e."usuarioId" where ${vigente}`, [huella, uso])).rows[0] ?? null;
  },

  async revocar(huella: string) {
    await pool.query('delete from "enlacesCuenta" where huella=$1', [huella]);
  },

  aplicar(uso: UsoEnlaceCuenta, huella: string, titular: TitularEnlace, nuevoHash?: string) {
    return conTransaccion(pool, async cliente => {
      // Todas las confirmaciones de una cuenta se serializan antes de consumir su enlace.
      const cuenta = await cliente.query(`select 1 from users where id=$1 and active and "versionSesion"=$2 for update`,
        [titular.id, titular.versionSesion]);
      if (!cuenta.rowCount) return null;
      const enlace = (await cliente.query<{ destino: string | null }>(`
        delete from "enlacesCuenta" e using users u where u.id=e."usuarioId" and u.id=$3 and ${vigente}
        returning e."correoDestino" as destino`, [huella, uso, titular.id])).rows[0];
      if (!enlace) return null;
      if (uso === "RECUPERACION") {
        await cliente.query('update users set password_hash=$2,"versionSesion"="versionSesion"+1,updated_at=now() where id=$1', [titular.id, nuevoHash]);
      } else {
        await cliente.query('update users set email=$2,"versionSesion"="versionSesion"+1,updated_at=now() where id=$1', [titular.id, enlace.destino]);
      }
      await cliente.query('delete from "enlacesCuenta" where "usuarioId"=$1', [titular.id]);
      return titular.id;
    });
  }
};
