import assert from "node:assert/strict";
import { xmlExcel } from "./archivoExcel.js";
import { test } from "node:test";
import { PDFDocument } from "pdf-lib";
import type { PlanillaAsistencia } from "../src/entities/asistencia/planillaAsistencia.js";
import { planillaAsistencia } from "../src/providers/asistencia/planillaAsistencia.js";

const base = { curso: "Educación inicial", descarga: "17/12/2026 10:35" };
const persona = { nombre: "=Ángela Prueba", dni: "****1234" };
const sesion = {
  ...base, tipo: "sesion", detalle: "Sesión de apertura · 01/12/2026",
  filas: [{ ...persona, estado: "Presente*", hora: "08:25", medio: "QR en la puerta" }]
} satisfies PlanillaAsistencia;
const curso = {
  ...base, tipo: "curso", detalle: "Periodo del 01/12/2026 al 03/12/2026",
  sesiones: ["01/12/2026 Apertura", "02/12/2026 Desarrollo", "03/12/2026 Cierre"],
  filas: [{ ...persona, marcas: ["P", "J*", "A"], porcentaje: 50 }]
} satisfies PlanillaAsistencia;

async function leerExcel(datos: PlanillaAsistencia) {
  const { tipo, contenido } = await planillaAsistencia(datos, "xlsx");
  assert.match(tipo, /spreadsheetml/);
  return xmlExcel(contenido);
}

test("HU-63 · Excel de sesión conserva estado marcado, hora, medio y encabezado sin ejecutar fórmulas", async () => {
  const xml = await leerExcel(sesion);
  for (const texto of [base.curso, sesion.detalle, base.descarga, persona.nombre, persona.dni, "Presente*", "08:25", "QR en la puerta"]) {
    assert.ok(xml.includes(texto), texto);
  }
  assert.doesNotMatch(xml, /<f(?:\s|>)/);
});

test("HU-63 · Excel del curso incluye las sesiones en columnas y el porcentaje como número", async () => {
  const xml = await leerExcel(curso);
  for (const texto of [curso.detalle, ...curso.sesiones, persona.nombre, persona.dni, "P", "J*", "A"]) {
    assert.ok(xml.includes(`>${texto}<`), texto);
  }
  const celda = xml.match(/<c r="F6"[^>]* s="(\d+)"[^>]*><v>0\.5<\/v>/);
  assert.ok(celda, "F6 debe contener el porcentaje como número y tener un estilo");
  const estilos = xml.match(/<cellXfs\b[^>]*>(.*?)<\/cellXfs>/s)?.[1]?.match(/<xf\b[^>]*>/g);
  const formato = estilos?.[Number(celda[1])]?.match(/numFmtId="(\d+)"/)?.[1];
  assert.ok(formato, "El estilo de F6 debe definir el formato numérico");
  // Excel admite 0.00% como formato integrado 10 o como formato personalizado.
  if (formato !== "10") {
    const personalizado = xml.match(/<numFmt\b[^>]*>/g)?.find(f => f.includes(`numFmtId="${formato}"`));
    assert.match(personalizado ?? "", /formatCode="0\.00%"/);
  }
});

test("HU-63 · PDF imprimible de sesión y planilla ancha paginada en ambos ejes", async () => {
  const simple = await planillaAsistencia(sesion, "pdf");
  assert.equal(simple.tipo, "application/pdf");
  assert.equal((await PDFDocument.load(simple.contenido)).getPageCount(), 1);
  const sesiones = Array.from({ length: 12 }, (valor, i) => `01/12/2026 Sesión ${i + 1}`);
  const filas = Array.from({ length: 50 }, (valor, i) => ({
    ...persona, nombre: i === 0 ? "Á".repeat(160) : `Colegiado ${i}`, marcas: sesiones.map(() => "P"), porcentaje: 100
  }));
  const amplia = await planillaAsistencia({ ...curso, sesiones, filas }, "pdf");
  const pdf = await PDFDocument.load(amplia.contenido);
  assert.ok(pdf.getPageCount() >= 4);
  for (const pagina of pdf.getPages()) assert.ok(pagina.getWidth() > pagina.getHeight());
});
