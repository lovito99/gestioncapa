import escribirExcel from "write-excel-file/node";
import { crearPdfTexto } from "../../shared/pdf.js";

export async function planillaAsistencia(filas: string[][], formato: "pdf" | "xlsx") {
  const encabezados = ["Fecha", "Sesión", "Participante", "DNI", "Estado"];
  const nota = "* Asistencia corregida o justificada";
  if (formato === "pdf") return {
    tipo: "application/pdf",
    contenido: crearPdfTexto("CPPP | Asistencia", [nota, "", encabezados.join(" | "), ...filas.map(fila => fila.join(" | "))])
  };
  return {
    tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    contenido: await escribirExcel([encabezados, ...filas, [], [nota]], {
      sheet: "Asistencia", columns: [16, 42, 42, 15, 22].map(width => ({ width }))
    }).toBuffer()
  };
}
