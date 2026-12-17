import { readFile } from 'node:fs/promises';
import fontkit from '@pdf-lib/fontkit';
import { PageSizes, PDFDocument, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import type { DatosDocumento, DocumentoPrograma } from '../../entities/certificados/certificado.js';
import { dibujarConstancia } from './plantillaCppp.js';

async function crearQr(documento: PDFDocument, origenPublico: string, codigo: string) {
  const enlace = `${origenPublico.replace(/\/$/, '')}/verificar/${encodeURIComponent(codigo)}`;
  return documento.embedPng(await QRCode.toBuffer(enlace, { errorCorrectionLevel: 'M', margin: 4, scale: 12 }));
}

/** `origenPublico` es la dirección del frontend donde se verifica el código del QR. */
export async function crearConstancia(datos: DatosDocumento | DocumentoPrograma, codigo: string, emitidoEn: string, origenPublico: string) {
  return (await generarDocumento(datos, codigo, emitidoEn, origenPublico)).archivo;
}

export async function generarDocumento(datos: DatosDocumento | DocumentoPrograma, codigo: string, emitidoEn: string,
  origenPublico: string, carpeta?: string) {
  const aprobacion = datos.tipo !== 'PARTICIPACION';
  const documento = await PDFDocument.create();
  documento.registerFontkit(fontkit);
  const fuente = await documento.embedFont(await readFile(new URL('../../../assets/fuenteRegular.ttf', import.meta.url)), { subset: true });
  const negrita = await documento.embedFont(await readFile(new URL('../../../assets/fuenteNegrita.ttf', import.meta.url)), { subset: true });
  documento.setTitle(`${aprobacion ? 'Certificado' : 'Constancia'} ${codigo}`);
  const qr = await crearQr(documento, origenPublico, codigo);
  const logo = await documento.embedPng(await readFile(new URL('../../../assets/insignia-cppp.png', import.meta.url)));
  let pagina = documento.addPage([PageSizes.A4[1], PageSizes.A4[0]]);
  if (datos.tipo !== 'PROGRAMA') {
    const autorizacionDecano = await dibujarConstancia({ documento, pagina, fuente, negrita, logo, qr }, datos, codigo, emitidoEn, carpeta);
    return { archivo: Buffer.from(await documento.save()), autorizacionDecano };
  }

  // HU-46 conserva el modelo de demostración y sus anexos.
  const escribir = (texto: string, y: number, tamano = 12, ancho = 720) => {
    const seguro = texto.normalize('NFC').replace(/[\x00-\x1f\x7f]/g, ' ');
    const lineas: string[] = []; let linea = '';
    const fragmentos: string[] = [];
    for (const palabra of seguro.split(/\s+/)) {
      let fragmento = '';
      for (const letra of palabra) {
        if (fuente.widthOfTextAtSize(fragmento + letra, tamano) > ancho && fragmento) { fragmentos.push(fragmento); fragmento = letra; }
        else fragmento += letra;
      }
      fragmentos.push(fragmento);
    }
    for (const palabra of fragmentos) {
      const siguiente = linea ? `${linea} ${palabra}` : palabra;
      if (fuente.widthOfTextAtSize(siguiente, tamano) > ancho && linea) { lineas.push(linea); linea = palabra; } else linea = siguiente;
    }
    lineas.push(linea);
    for (const [indice, valor] of lineas.entries()) pagina.drawText(valor, { x: 60, y: y-indice*(tamano+5), size: tamano, font: fuente, color: rgb(.16,.13,.13), maxWidth: ancho });
  };
  pagina.drawRectangle({ x: 25, y: 25, width: 792, height: 545, borderWidth: 2, borderColor: rgb(.48,.13,.2) });
  const dimensiones = logo.scaleToFit(65, 75);
  pagina.drawImage(logo, { x: 60, y: 474, ...dimensiones });
  pagina.drawText('Colegio Profesional de Profesores del Perú', { x:145, y:515, size:18, font:negrita });
  pagina.drawText('Región Cusco', { x:145, y:490, size:16, font:fuente });
  pagina.drawText('PROGRAMA DE ESPECIALIZACIÓN', { x: 185, y: 445, size: 23, font: negrita, color: rgb(.48,.13,.2) });
  escribir('Se otorga a:', 400);
  escribir(datos.nombre, 371, Math.min(20, 1250 / fuente.widthOfTextAtSize(datos.nombre.normalize('NFC'), 1)));
  escribir(`Por aprobar el Programa de especialización «${datos.curso}»`, 325, 14);
  escribir(`${datos.cursos.length} cursos obligatorios | ${datos.horasLectivas} horas lectivas`, 249);
  escribir(datos.fechaInicio && datos.fechaFin ? `Fechas: ${datos.fechaInicio} al ${datos.fechaFin}` : 'Fechas: no registradas en el documento original', 225);
  escribir(`Emisión: ${new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima' }).format(new Date(emitidoEn))}`, 202);
  escribir(`Nota promedio: ${datos.nota.toLocaleString('es-PE', { maximumFractionDigits: 2 })}/20`, 178);
  pagina.drawImage(qr, { x: 665, y: 85, width: 105, height: 105 });
  escribir('Firma demo del Decano', 149);
  escribir(`Código: ${codigo}`, 79, 10);
  escribir('DEMO - SIN VALIDEZ OFICIAL | Firmas genéricas de demostración', 48, 11);
  documento.setCreationDate(new Date(emitidoEn));
  documento.setModificationDate(new Date(emitidoEn));
  for (const [indice, curso] of datos.cursos.entries()) {
    const fila = indice % 10;
    if (fila === 0) {
      pagina = documento.addPage([842, 595]);
      escribir('Programa de especialización · Cursos aprobados', 540, 17);
      escribir(`Código: ${codigo}`, 510, 11);
      escribir('DEMO - SIN VALIDEZ OFICIAL', 34, 10);
    }
    escribir(`${indice + 1}. ${curso.titulo} · ${curso.horasLectivas} h`, 470 - fila * 42, 10);
  }
  return { archivo: Buffer.from(await documento.save()), autorizacionDecano: undefined };
}
