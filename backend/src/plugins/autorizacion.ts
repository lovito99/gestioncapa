import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { buscarPermiso } from "./permisos.js";

export type Rol = "ADMIN" | "INSTRUCTOR" | "AGREMIADO";

export type UsuarioAutenticado = {
  id: number;
  name: string;
  email: string;
  role: string;
};

export type ControlesAcceso = {
  tokenRevocado?: (token: string) => Promise<boolean>;
  limitar?: (usuarioId: number) => Promise<number>;
};

/** Debe devolver null si el usuario no existe o está inactivo. */
export type BuscarUsuario = (id: number) => Promise<(UsuarioAutenticado & { versionSesion?: number | undefined; consentimientoPendiente?: string | null }) | null>;

declare module "fastify" {
  interface FastifyRequest {
    usuario?: UsuarioAutenticado;
    versionSesion?: number;
    expiracionParaRevocar?: number;
    consentimientoPendiente?: string | null;
  }
}

const noAutenticado = (reply: FastifyReply) =>
  reply.code(401).send({
    code: "NO_AUTENTICADO",
    message: "Tu sesión expiró. Vuelve a iniciar sesión."
  });

/** El cierre solo necesita la credencial. Puede revocar aunque la cuenta cambie. */
const requerirSesionParaRevocar: preHandlerAsyncHookHandler = async (request, reply) => {
  try {
    const jwt = await request.jwtVerify<{ sub: string; exp: number }>();
    if (!jwt.sub || !Number.isFinite(jwt.exp)) return noAutenticado(reply);
    request.expiracionParaRevocar = jwt.exp;
  } catch {
    return noAutenticado(reply);
  }
};

/**
 * Crea el guard de roles: sin sesión válida → 401, rol incorrecto → 403.
 * El usuario se lee de la base en cada request para que desactivarlo surta efecto
 * aunque su JWT siga vigente. Sin roles, basta con estar autenticado.
 */
export function crearGuard(buscarUsuario: BuscarUsuario, controles: ControlesAcceso = {}) {
  return (...roles: Rol[]): preHandlerAsyncHookHandler =>
    async function guard(request: FastifyRequest, reply: FastifyReply) {
      let id: number;
      let metodo: string | undefined;
      let version: number;

      try {
        // Rechaza token ausente, expirado o con otra firma.
        const payload = await request.jwtVerify<{ sub: string; metodo?: string; versionSesion?: number }>();
        id = Number(payload.sub);
        metodo = payload.metodo;
        version = payload.versionSesion ?? 0;
      } catch {
        return noAutenticado(reply);
      }

      const token = request.headers.authorization?.replace(/^Bearer\s+/i, '').trim() ?? '';
      if (controles.tokenRevocado && await controles.tokenRevocado(token)) return noAutenticado(reply);
      const usuario = Number.isInteger(id) ? await buscarUsuario(id) : null;

      if (!usuario || version !== (usuario.versionSesion ?? 0) || (metodo === "google" && usuario.role !== "agremiado")) {
        return noAutenticado(reply);
      }

      const espera = controles.limitar ? await controles.limitar(usuario.id) : 0;
      if (espera > 0) return reply.header('Retry-After', String(espera)).code(429).send({
        code: 'LIMITE_PETICIONES', message: `Has realizado muchas solicitudes. Espera ${espera} segundos e intenta de nuevo.`
      });
      if (roles.length > 0 && !roles.includes(usuario.role.toUpperCase() as Rol)) {
        return reply.code(403).send({
          code: "SIN_PERMISO",
          message: "No tienes permiso para realizar esta acción."
        });
      }

      const { id: usuarioId, email, name, role } = usuario;
      request.usuario = { id: usuarioId, email, name, role };
      request.versionSesion = version;
      request.consentimientoPendiente = usuario.consentimientoPendiente ?? null;
    };
}

/**
 * Aplica el guard de la matriz de permisos a cada ruta que se registre después.
 * Una ruta que no figura en la matriz detiene el arranque: no hay rutas abiertas
 * por omisión. El guard corre antes del handler, así que un 401/403 no modifica datos.
 */
export function registrarAutorizacion(app: FastifyInstance, buscarUsuario: BuscarUsuario, controles: ControlesAcceso = {}) {
  const requerirRol = crearGuard(buscarUsuario, controles);

  app.addHook("onRoute", (opciones) => {
    const metodos = [opciones.method].flat();

    // Las preflight de CORS nunca llevan credenciales.
    if (metodos.every((metodo) => metodo === "OPTIONS")) {
      return;
    }

    for (const metodo of metodos) {
      const permiso = buscarPermiso(metodo, opciones.url);

      if (!permiso) {
        throw new Error(
          `Ruta sin permiso declarado: ${metodo} ${opciones.url}. Agrégala a backend/src/plugins/permisos.ts.`
        );
      }

      if (permiso.acceso === "publico") {
        continue;
      }

      const guard = permiso.acceso === "revocarSesion" ? requerirSesionParaRevocar
        : permiso.acceso === "autenticado" ? requerirRol() : requerirRol(...permiso.acceso);
      opciones.preHandler = [guard, ...(permiso.permiteConsentimientoPendiente ? [] : [comprobarConsentimiento]), ...[opciones.preHandler ?? []].flat()];
      return;
    }
  });
}

const comprobarConsentimiento: preHandlerAsyncHookHandler = async (request, reply) => {
  if (request.consentimientoPendiente) return reply.header('Cache-Control', 'no-store').code(403).send({
    code: 'CONSENTIMIENTO_PENDIENTE', message: 'Lee y acepta el documento vigente para acceder a tu cuenta.'
  });
};
