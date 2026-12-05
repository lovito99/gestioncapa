import { aUsuarioSesion, type DatosRegistro } from "../../dto/auth/authDto.js";
import { randomUUID } from "node:crypto";
import type { ReclamosSesion, UsuarioParaSesion } from "../../entities/auth/usuarioPublico.js";
import type { SeguridadAccesoRepository } from "../../repositories/auth/seguridadAccesoRepository.js";
import type { UsuariosAuthRepository } from "../../repositories/auth/usuariosAuthRepository.js";
import type * as Consentimiento from "../../repositories/auth/consentimientoRepository.js";

export type AuthServiceDeps = {
  usuarios: UsuariosAuthRepository;
  acceso: SeguridadAccesoRepository;
  consentimiento: Pick<typeof Consentimiento, 'leerDocumentoConsentimiento' | 'aceptarConsentimiento'>;
  claves: { cifrar(clave: string): Promise<string>; comparar(clave: string, hash: string): Promise<boolean> };
  configuracion: { ADMIN_NAME: string; ADMIN_EMAIL: string; ADMIN_PASSWORD: string };
};

export type ResultadoLogin =
  | { tipo: "aceptado"; usuario: UsuarioParaSesion }
  | { tipo: "bloqueado"; segundos: number }
  | { tipo: "credencialesInvalidas" }
  | { tipo: "inactivo" };

export type ResultadoRegistro =
  | { tipo: "creado"; usuario: UsuarioParaSesion }
  | { tipo: "limite"; espera: number }
  | { tipo: "duplicado" };

export function crearAuthService({ usuarios, acceso, consentimiento, claves, configuracion }: AuthServiceDeps) {
  return {
    leerDocumentoConsentimiento: consentimiento.leerDocumentoConsentimiento,
    aceptarConsentimiento: consentimiento.aceptarConsentimiento,
    async login(email: string, password: string): Promise<ResultadoLogin> {
      const bloqueado = await acceso.bloqueoLogin(email);
      if (bloqueado > 0) return { tipo: "bloqueado", segundos: bloqueado };

      const cuenta = await usuarios.buscarPorEmail(email.toLowerCase());
      if (!cuenta?.password_hash || !(await claves.comparar(password, cuenta.password_hash))) {
        const espera = await acceso.registrarFalloLogin(email);
        return espera > 0 ? { tipo: "bloqueado", segundos: espera } : { tipo: "credencialesInvalidas" };
      }
      // Se informa solo tras validar la contraseña, para no revelar qué cuentas existen.
      if (!cuenta.active) return { tipo: "inactivo" };

      const espera = await acceso.aceptarLogin(email);
      if (espera > 0) return { tipo: "bloqueado", segundos: espera };
      const { id, name, email: correo, role, versionSesion } = cuenta;
      return { tipo: "aceptado", usuario: { id: Number(id), name, email: correo, role, ...(versionSesion ? { versionSesion } : {}) } };
    },

    async registrar({ dni, nombres, apellidos, email, celular, password, versionTerminos }: DatosRegistro, direccion: string): Promise<ResultadoRegistro> {
      // El límite por dirección acota el trabajo de bcrypt antes de crear la cuenta.
      const espera = await acceso.limitarRegistros(direccion);
      if (espera > 0) return { tipo: "limite", espera };
      const usuario = await usuarios.registrarDocente({ dni, nombres, apellidos, email, celular, ...(versionTerminos && { versionTerminos }) }, await claves.cifrar(password));
      return usuario ? { tipo: "creado", usuario } : { tipo: "duplicado" };
    },

    /** Cada token lleva un identificador propio para poder revocarlo sin afectar otras sesiones. */
    reclamosSesion(usuario: UsuarioParaSesion, metodo?: "google"): ReclamosSesion {
      const { versionSesion } = usuario;
      return { sub: String(usuario.id), email: usuario.email, jti: randomUUID(), ...(metodo ? { metodo } : {}),
        ...(versionSesion ? { versionSesion } : {}) };
    },

    cerrarSesion(token: string, expiracion?: number) {
      return acceso.revocarToken(token, expiracion);
    },

    /** Usado por el guard en cada solicitud; null si el usuario no existe o está inactivo. */
    buscarUsuarioActivo(id: number) {
      return usuarios.buscarActivoPorId(id);
    },

    async asegurarAdministrador() {
      const hash = await claves.cifrar(configuracion.ADMIN_PASSWORD);
      await usuarios.insertarAdministrador(configuracion.ADMIN_NAME, configuracion.ADMIN_EMAIL.toLowerCase(), hash);
    }
  };
}

export type AuthService = ReturnType<typeof crearAuthService>;

export function crearRespuestaSesion(servicio: Pick<AuthService, "reclamosSesion">, firmar: (reclamos: ReclamosSesion) => string) {
  return (usuario: UsuarioParaSesion, metodo?: "google") => {
    const { id, name, email, role } = usuario;
    return { token: firmar(servicio.reclamosSesion(usuario, metodo)), user: { id, name, email, role }, usuario: aUsuarioSesion(usuario) };
  };
}
