import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crearServidorFrontend } from "./servidor.js";

const carpetaFrontend = path.dirname(fileURLToPath(import.meta.url));
const archivoEnv = path.join(carpetaFrontend, ".env");
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);

const distPath = path.join(carpetaFrontend, "dist");
const port = Number(process.env.PORT ?? 3000);
const backendUrl = process.env.VITE_BACKEND_URL || "http://localhost:8080";
const produccion = process.env.NODE_ENV === "production";
const host = process.env.HOST ?? (produccion ? "127.0.0.1" : undefined);
const origenApi = URL.parse(backendUrl);

if (produccion && (origenApi?.protocol !== "https:" || origenApi.username || origenApi.password ||
    origenApi.pathname !== "/" || origenApi.search || origenApi.hash)) {
  console.error("Configura VITE_BACKEND_URL con el origen HTTPS público para iniciar el frontend en producción.");
  process.exit(1);
}

if (!existsSync(distPath)) {
  console.error("No existe frontend/dist. Ejecute npm run build -w frontend antes de iniciar.");
  process.exit(1);
}

const app = crearServidorFrontend({ carpetaDist: distPath, backendUrl, proxyApi: !produccion });

app.listen(port, host, () => {
  console.log(`Frontend listo en el puerto ${port}`);
});
