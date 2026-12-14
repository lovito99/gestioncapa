import { readFile } from "node:fs/promises";
import { prepararPublicacionLegal } from "../services/legal/publicacionLegalService.js";
import { publicarLegal } from "../repositories/legal/legalRepository.js";
import { pool } from "../shared/database.js";
import { ZodError } from "zod";
import { ErrorAplicacion } from "../shared/errorAplicacion.js";

try {
  const archivo = process.argv[2];
  if (!archivo || process.argv.length !== 3) throw new Error("Uso: npm run legal:publicar -w backend -- <artefacto-aprobado.json>");
  const paquete = prepararPublicacionLegal(JSON.parse(await readFile(archivo, "utf8")));
  const resultado = await publicarLegal(paquete);
  console.log(JSON.stringify(resultado));
} catch (error) {
  if (error instanceof ZodError) console.error(JSON.stringify({ code: "VALIDACION", fields: error.issues.map(issue => ({ campo: issue.path.join('.'), motivo: issue.message })) }));
  else if (error instanceof ErrorAplicacion) console.error(JSON.stringify({ code: error.code, message: error.message }));
  else console.error(JSON.stringify({ code: "PUBLICACION_LEGAL_FALLIDA", causa: (error as { code?: string }).code ?? "FORMATO_O_USO",
    message: "No se publicó. Comprueba el artefacto aprobado, migraciones y conexión. Uso: npm run legal:publicar -w backend -- <archivo.json>" }));
  process.exitCode = 1;
} finally {
  await pool.end();
}
