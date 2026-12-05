import { randomBytes } from "node:crypto";

const VARIABLES_GENERADAS = ["JWT_SECRET", "ADMIN_PASSWORD", "QR_SECRET", "DB_PASSWORD", "REDIS_PASSWORD"] as const;

const aleatorioPorDefecto = () => randomBytes(24).toString("base64url");

// Copia la plantilla y reemplaza los marcadores de secretos por valores aleatorios.
export function generarEnv(plantilla: string, aleatorio: () => string = aleatorioPorDefecto) {
  const secretos = new Map(VARIABLES_GENERADAS.map(nombre => [nombre, aleatorio()]));
  return plantilla
    .split("\n")
    .map((linea) => {
      const variable = VARIABLES_GENERADAS.find((nombre) => linea.startsWith(`${nombre}=`));
      if (variable) return `${variable}=${secretos.get(variable)}`;
      if (!linea.startsWith("REDIS_URL=")) return linea;
      const redis = new URL(linea.slice("REDIS_URL=".length));
      redis.password = secretos.get("REDIS_PASSWORD")!;
      return `REDIS_URL=${redis.href}`;
    })
    .join("\n");
}
