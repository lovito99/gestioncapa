import { registrarGrabaciones } from './routes/grabaciones.routes.js';
import { registrarForo } from './routes/foro.routes.js';
import { registrarTrabajos } from './routes/trabajos.routes.js';
import { registrarUsuarios } from './routes/usuarios.routes.js';
import { registrarInicio } from './routes/inicio.routes.js';
import { registrarReportes } from './routes/reportes.routes.js';
import { registrarCertificados } from './routes/certificados.routes.js';
import { registrarEvaluaciones } from './routes/evaluaciones.routes.js';
import { registrarAvance } from './routes/avance.routes.js';
import { registrarRequisitosCurso } from './routes/requisitosCurso.routes.js';
import { registrarConvocatorias } from './routes/convocatorias.routes.js';
import { registrarLecciones } from './routes/lecciones.routes.js';
import type { ConsultarYoutube } from './providers/lecciones/youtubeProvider.js';
import { registrarAccesoSesiones } from './plugins/accesoSesiones.js';
import { registrarHistorial } from './routes/historial.routes.js';
import { registrarCursos } from "./routes/cursos.routes.js";
import { registrarPagos, registrarPromociones } from './routes/pagos.routes.js';
import { registrarAvisos, registrarCorreo } from './routes/notificaciones.routes.js';
import { registrarRutasReuniones } from "./routes/reuniones.routes.js";
import { registrarEventosJitsi } from "./routes/jitsi.routes.js";
import Fastify from "fastify";
import type { GoogleOidc } from "./providers/auth/googleOidc.js";
import type { EnviarCodigoGoogle } from "./services/auth/authGoogleService.js";
import type { EnviarCorreoCuenta } from "./services/auth/cuentaService.js";
import { env } from "./config/env.js";
import { authRoutes, registrarAuthGoogle, registrarCuenta, ensureAdminUser, findUserById, limitarPeticiones, tokenRevocado } from "./routes/auth.routes.js";
import { asistenciaPuertaRoutes, asistenciaRoutes, asistenciaSesionRoutes, credencialAsistenciaRoutes } from "./routes/asistencia.routes.js";
import { clasesRoutes } from "./routes/clases.routes.js";
import { healthRoutes } from "./routes/health.routes.js";
import { rutasPendientes } from "./routes/pendientes.routes.js";
import { registrarAutorizacion } from "./plugins/autorizacion.js";
import { registrarErrores } from "./plugins/errores.js";
import { proxyDeConfianza, registerHttpPlugins } from "./plugins/http.js";
import { registrarAuditoria } from "./plugins/auditoria.js";
import { RegistroCompacto, rutaParaLog } from "./plugins/registroCompacto.js";
import { pool } from "./shared/database.js";
import { verificarMigraciones } from "./shared/migraciones.js";
import { ensureRedis } from "./shared/redis.js";
import { legalRoutes, legalService } from "./routes/legal.routes.js";

export async function buildApp(opciones: {
  consultarYoutube?: ConsultarYoutube; googleOidc?: GoogleOidc; enviarCodigoGoogle?: EnviarCodigoGoogle; enviarCorreoCuenta?: EnviarCorreoCuenta;
} = {}) {
  const desarrollo = env.NODE_ENV === "development";
  const esProxy = proxyDeConfianza(env.proxyHttpsConfiable);
  const app = Fastify({
    // Solo el extremo que escribe X-Forwarded-For puede declarar la IP del cliente.
    trustProxy: env.NODE_ENV === "production" && ((direccion, salto) => salto === 0 && esProxy(direccion)),
    // En desarrollo, una línea por petición; en producción se mantiene el JSON estructurado.
    ...(desarrollo ? { logController: new RegistroCompacto() } : {}),
    logger: {
      level: env.LOG_LEVEL,
      serializers: {
        req: (request) => {
          const version = request.headers["accept-version"];
          const remotePort = request.socket?.remotePort;
          return {
            method: request.method, url: rutaParaLog(request),
            host: request.host, remoteAddress: request.ip,
            ...(typeof version === "string" ? { version } : {}),
            ...(remotePort === undefined ? {} : { remotePort })
          };
        }
      },
      ...(desarrollo
        ? {
            transport: {
              target: "pino-pretty",
              options: {
                colorize: true,
                translateTime: "SYS:standard",
                ignore: "pid,hostname,reqId"
              }
            }
          }
        : {})
    }
  });

  await registerHttpPlugins(app, env);
  registrarErrores(app);
  registrarAuditoria(app);
  // Antes de registrar rutas: cada una recibe el guard de la matriz de permisos.
  registrarAutorizacion(app, findUserById, { tokenRevocado, limitar: limitarPeticiones, exigirConsentimiento: legalService.exigir });
  registrarAccesoSesiones(app);
  // No migra: exige que la base esté al día (npm run migrate) antes de aceptar tráfico.
  await verificarMigraciones(pool);
  await ensureAdminUser();
  await ensureRedis();
  await app.register(healthRoutes);
  await app.register(authRoutes);
  await app.register(legalRoutes);
  await app.register(registrarCuenta(opciones));
  await app.register(registrarAuthGoogle(opciones));
  await app.register(clasesRoutes);
  await app.register(registrarCursos);
  await app.register(registrarPagos);
  await app.register(registrarPromociones);
  await app.register(registrarCorreo);
  await app.register(registrarAvisos);
  await app.register(registrarHistorial);
  await app.register(registrarUsuarios);
  await app.register(registrarInicio);
  await app.register(registrarReportes);
  await app.register(registrarCertificados);
  await app.register(registrarEvaluaciones);
  await app.register(registrarAvance);
  await app.register(registrarRequisitosCurso);
  await app.register(registrarTrabajos);
  await app.register(registrarForo);
  await app.register(registrarGrabaciones(opciones.consultarYoutube));
  await app.register(registrarConvocatorias);
  await app.register(registrarLecciones(opciones.consultarYoutube));
  await app.register(asistenciaRoutes);
  await app.register(asistenciaSesionRoutes);
  await app.register(credencialAsistenciaRoutes);
  await app.register(asistenciaPuertaRoutes);
  // Al final: solo agrega las rutas del contrato que aún no existen (501).
  await app.register(registrarRutasReuniones);
  await app.register(registrarEventosJitsi);
  await app.register(rutasPendientes);

  return app;
}
