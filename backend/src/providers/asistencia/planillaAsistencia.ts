import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PageSizes, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import escribirExcel, { type CellObject, type Row } from "write-excel-file/node";
import type { PlanillaAsistencia } from "../../entities/asistencia/planillaAsistencia.js";

function tabla(datos: PlanillaAsistencia, inicio = 0, fin?: number) {
  const personas = ["Participante", "DNI"];
  if (datos.tipo === "sesion") return {
    columnas: [...personas, "Estado", "Hora de registro (Lima)", "Medio"],
    filas: datos.filas.map(fila => [fila.nombre, fila.dni, fila.estado, fila.hora, fila.medio])
  };
  return {
    columnas: [...personas, ...datos.sesiones.slice(inicio, fin), "Asistencia (%)"],
    filas: datos.filas.map(fila => [fila.nombre, fila.dni, ...fila.marcas.slice(inicio, fin), fila.porcentaje])
  };
}

function leyenda(datos: PlanillaAsistencia) {
  const marcas = datos.tipo === "curso" ? "P Presente    ·    A Ausente    ·    J Justificada       " : "";
  return marcas + "* Asistencia corregida o justificada";
}

function excel(datos: PlanillaAsistencia) {
  const { columnas, filas } = tabla(datos);
  const anchos = datos.tipo === "sesion" ? [42, 16, 22, 25, 30] : [42, 16, ...datos.sesiones.map(() => 24), 18];
  const destacado = { fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: "#183A4A" } as const;
  const linea = (value: string, estilo: Omit<CellObject, "value" | "type"> = {}): Row => [
    { value, columnSpan: columnas.length, wrap: true, height: 20 * Math.ceil(value.length / 65), ...estilo },
    ...columnas.slice(1).map(() => null)
  ];
  const hoja: Row[] = [
    linea(datos.curso, { ...destacado, fontSize: 13 }),
    linea(datos.detalle),
    linea(`Descarga (Lima) · ${datos.descarga}`),
    linea(leyenda(datos), { fontStyle: "italic" }),
    columnas.map(value => ({ value, ...destacado, wrap: true, alignVertical: "center" }))
  ];
  const stickyRowsCount = hoja.length;
  for (const fila of filas) {
    hoja.push(fila.map(value => typeof value === "number"
      ? { value: value / 100, format: "0.00%" }
      : { value, type: String, wrap: true }));
  }
  return escribirExcel(hoja, {
    sheet: "Asistencia", orientation: "landscape", stickyRowsCount, stickyColumnsCount: 2,
    columns: anchos.map(width => ({ width }))
  }).toBuffer();
}

const [alto, ancho] = PageSizes.A4;
const margen = 30;
const area = ancho - 2 * margen;
const tinta = rgb(0.09, 0.23, 0.29);

function envolver(texto: string, fuente: PDFFont, size: number, limite: number) {
  const lineas: string[] = [];
  let linea = "";
  for (const palabra of texto.normalize("NFC").split(/\s+/)) {
    const siguiente = linea ? linea + " " + palabra : palabra;
    if (fuente.widthOfTextAtSize(siguiente, size) <= limite) {
      linea = siguiente;
      continue;
    }
    if (linea) lineas.push(linea);
    linea = "";
    for (const letra of palabra) {
      if (fuente.widthOfTextAtSize(linea + letra, size) > limite) {
        lineas.push(linea);
        linea = "";
      }
      linea += letra;
    }
  }
  return [...lineas, linea];
}

async function pdf(datos: PlanillaAsistencia) {
  const documento = await PDFDocument.create();
  documento.setTitle(`Asistencia | ${datos.curso}`);
  documento.registerFontkit(fontkit);
  const fuente = await documento.embedFont(await readFile(new URL("../../../assets/fuenteRegular.ttf", import.meta.url)), { subset: true });
  const negrita = await documento.embedFont(await readFile(new URL("../../../assets/fuenteNegrita.ttf", import.meta.url)), { subset: true });

  // Cada bloque de sesiones repite participante, DNI y porcentaje del curso completo.
  const porBloque = 5;
  const total = datos.tipo === "curso" ? datos.sesiones.length : 1;
  for (let inicio = 0; inicio < Math.max(1, total); inicio += porBloque) {
    const { columnas, filas } = tabla(datos, inicio, inicio + porBloque);
    const anchos = datos.tipo === "sesion" ? [250, 86, 122, 140, area - 598]
      : [190, 74, ...columnas.slice(2, -1).map(() => (area - 344) / (columnas.length - 3)), 80];
    let pagina: PDFPage;
    let y: number;

    function nuevaPagina() {
      pagina = documento.addPage([ancho, alto]);
      const cabecera = total > porBloque ? `Sesiones ${inicio + 1} a ${Math.min(inicio + porBloque, total)} de ${total}` : "Asistencia";
      pagina.drawText(`CPPP   |   ${cabecera}`, { x: margen, y: alto - 34, size: 10, font: negrita, color: tinta });
      pagina.drawText(`Descarga (Lima) · ${datos.descarga}`, { x: ancho - 242, y: alto - 34, size: 9, font: fuente });
      pagina.drawText(leyenda(datos), { x: margen, y: 25, size: 9, font: fuente, color: tinta });
      pagina.drawText(`Página ${documento.getPageCount()}`, { x: ancho - 100, y: 25, size: 9, font: fuente });
      y = alto - 43;
      for (const linea of envolver(datos.curso, negrita, 14, area)) {
        y -= 18;
        pagina.drawText(linea, { x: margen, y, size: 14, font: negrita, color: tinta });
      }
      for (const linea of envolver(datos.detalle, fuente, 10, area)) {
        y -= 15;
        pagina.drawText(linea, { x: margen, y, size: 10, font: fuente });
      }
      y -= 12;
      dibujarFila(columnas, -1);
    }

    function dibujarFila(valores: (string | number)[], indice: number) {
      const titulo = indice === -1;
      const font = titulo ? negrita : fuente;
      const size = titulo ? 8 : 9;
      const celdas = valores.map((valor, i) =>
        envolver(typeof valor === "number" ? `${valor}%` : valor, font, size, anchos[i]! - 12));
      const altura = Math.max(...celdas.map(celda => celda.length)) * 12 + 10;
      if (!titulo && y - altura < 44) nuevaPagina();
      y -= altura;
      if (titulo || indice % 2 === 0) pagina.drawRectangle({
        x: margen, y, width: area, height: altura, color: titulo ? tinta : rgb(0.94, 0.96, 0.97)
      });
      let x = margen;
      celdas.forEach((celda, i) => {
        pagina.drawText(celda.join("\n"), {
          x: x + 6, y: y + (altura + celda.length * 12) / 2 - 9,
          size, font, lineHeight: 12, color: titulo ? rgb(1, 1, 1) : tinta
        });
        x += anchos[i]!;
      });
    }

    nuevaPagina();
    filas.forEach(dibujarFila);
  }
  return Buffer.from(await documento.save());
}

export async function planillaAsistencia(datos: PlanillaAsistencia, formato: "pdf" | "xlsx") {
  if (formato === "pdf") return { tipo: "application/pdf", contenido: await pdf(datos) };
  return {
    tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    contenido: await excel(datos)
  };
}
