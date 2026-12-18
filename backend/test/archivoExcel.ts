import { execFileSync } from "node:child_process";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function xmlExcel(contenido: Buffer) {
  const carpeta = mkdtempSync(join(tmpdir(), "hu63-"));
  const archivo = join(carpeta, "asistencia.xlsx");
  try {
    writeFileSync(archivo, contenido);
    return execFileSync("unzip", ["-p", archivo, "xl/*.xml"], { encoding: "utf8" });
  } finally {
    unlinkSync(archivo);
    rmdirSync(carpeta);
  }
}
