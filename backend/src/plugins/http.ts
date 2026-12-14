import { BlockList, isIP } from "node:net";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import jwt from "@fastify/jwt";
import sensible from "@fastify/sensible";
import type { FastifyInstance } from "fastify";
import type { Env } from "../config/env.schema.js";

type ConfiguracionHttp = Pick<Env, "NODE_ENV" | "FRONTEND_URL" | "JWT_SECRET" | "proxyHttpsConfiable">;

export function proxyDeConfianza(ip?: string) {
  const lista = new BlockList();
  if (ip) lista.addAddress(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
  return (direccion?: string) => {
    if (!direccion) return false;
    const tipo = isIP(direccion);
    return tipo > 0 && lista.check(direccion, tipo === 6 ? "ipv6" : "ipv4");
  };
}

export async function registerHttpPlugins(app: FastifyInstance, env: ConfiguracionHttp) {
  await app.register(helmet);
  if (env.NODE_ENV === "production") {
    const esProxy = proxyDeConfianza(env.proxyHttpsConfiable);
    app.addHook("onRequest", async (request, reply) => {
      // El proxy TLS debe sobrescribir este encabezado, nunca anexarlo.
      if (!esProxy(request.socket.remoteAddress) || request.headers["x-forwarded-proto"] !== "https") {
        return reply.code(403).send({ code: "HTTPS_REQUERIDO", message: "Accede mediante el portal HTTPS." });
      }
    });
  }
  await app.register(sensible);
  await app.register(jwt, {
    secret: env.JWT_SECRET
  });
  await app.register(cors, {
    origin: env.NODE_ENV === "production" ? [new URL(env.FRONTEND_URL).origin] : env.FRONTEND_URL,
    credentials: true
  });
}
