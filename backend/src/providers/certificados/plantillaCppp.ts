import { readFile } from 'node:fs/promises';
import { concatTransformationMatrix, degrees, popGraphicsState, pushGraphicsState, rgb,
  type PDFDocument, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import type { DatosDocumento } from '../../entities/certificados/certificado.js';
import { etiquetasModalidadCurso, modalidadesCurso, type ModalidadCurso } from '../../entities/cursos/modalidad.js';
import { cargarFirma } from './firmaDecano.js';

const rojo = rgb(.64, .07, .11);
const tinta = rgb(.14, .10, .09);
const crema = rgb(1, .975, .91);
const centro = 444;
const fechaCurso = new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeZone: 'UTC' });

function periodo(inicio: string | null, fin: string | null) {
  if (!inicio || !fin) return 'en fechas no registradas';
  const desde = new Date(inicio);
  const hasta = new Date(fin);
  if (isNaN(desde.getTime()) || isNaN(hasta.getTime())) return 'en fechas no registradas';
  if (inicio === fin) return `el ${fechaCurso.format(desde)}`;
  return `del ${fechaCurso.format(desde)} al ${fechaCurso.format(hasta)}`;
}

function marco(pagina: PDFPage) {
  pagina.drawRectangle({ x: 17, y: 17, width: 808, height: 561, color: crema });
  // Franja tejida en vectores, con el mismo motivo reducido en el borde derecho.
  function franja(x: number, y: number, ancho: number, cantidad: number) {
    const alto = ancho * cantidad;
    pagina.drawRectangle({ x, y, width: ancho, height: alto, color: rojo });
    for (const lado of [.10, .9]) {
      pagina.drawLine({ start: { x: x + ancho * lado, y }, end: { x: x + ancho * lado, y: y + alto }, thickness: ancho * .09, color: tinta });
      pagina.drawLine({ start: { x: x + ancho * lado, y }, end: { x: x + ancho * lado, y: y + alto }, thickness: ancho * .035, color: crema, dashArray: [1, 1] });
    }
    for (let i = 0; i < cantidad; i++) {
      for (const radio of [.48, .38, .23, .08]) {
        pagina.drawSvgPath('M 0 -1 L .7 0 L 0 1 L -.7 0 Z', {
          x: x + ancho / 2, y: y + ancho * (i + .5), scale: ancho * radio, borderColor: crema, borderWidth: .024 / radio
        });
      }
    }
  }
  franja(17, 17, 56, 10);
  franja(793, 197, 16, 13);
  for (const lado of [1, -1]) {
    const y = lado === 1 ? 555 : 40;
    pagina.drawLine({ start: { x: 462, y }, end: { x: 801, y }, thickness: 4, color: rojo });
    pagina.drawLine({ start: { x: 801, y }, end: { x: 801, y: y - lado * 128 }, thickness: 4, color: rojo });
    pagina.drawRectangle({ x: 789, y: y - 12, width: 24, height: 24, borderColor: rojo, borderWidth: 2 });
  }
}

type Recursos = { documento: PDFDocument; pagina: PDFPage; fuente: PDFFont; negrita: PDFFont; logo: PDFImage; qr: PDFImage };

export async function dibujarConstancia({ documento, pagina, fuente, negrita, logo, qr }: Recursos,
  datos: DatosDocumento, codigo: string, emitidoEn: string, carpeta?: string) {
  const serif = await documento.embedFont(await readFile(new URL('../../../assets/fuenteSerif.ttf', import.meta.url)), { subset: true });
  const geredu = await documento.embedPng(await readFile(new URL('../../../assets/insignia-geredu.png', import.meta.url)));
  marco(pagina);
  pagina.drawImage(geredu, { x: 81, y: 475, width: 93, height: 93 });
  pagina.drawImage(logo, { x: 711, y: 483, ...logo.scaleToFit(55, 68) });
  pagina.drawImage(logo, { x: 303, y: 109, ...logo.scaleToFit(282, 385), opacity: .065 });

  function centrar(texto: string, y: number, size: number, font = fuente, ancho = 670, x = centro, color = tinta, cursiva = false) {
    const valor = texto.normalize('NFC').replace(/[\x00-\x1f\x7f]/g, ' ');
    const medida = font.widthOfTextAtSize(valor, size);
    const escala = Math.min(1, ancho / medida);
    pagina.pushOperators(pushGraphicsState(), concatTransformationMatrix(escala, 0, 0, 1, x, y));
    pagina.drawText(valor, { x: -medida / 2, y: 0, size, font, color, ySkew: degrees(cursiva ? 10 : 0) });
    pagina.pushOperators(popGraphicsState());
  }
  function bloque(texto: string, y: number, size: number, font: PDFFont, ancho: number, maximo: number) {
    const limpio = texto.normalize('NFC').replace(/\s+/g, ' ').trim();
    // Repartir textos extensos entre los renglones disponibles antes de ajustar el ancho.
    const medida = font.widthOfTextAtSize(limpio, size);
    const limite = Math.max(ancho, medida / maximo);
    size = Math.max(12, Math.min(size, Math.floor(size * ancho / limite)));
    const lineas = [''];
    const palabras = limpio.split(' ').flatMap(palabra => {
      const anchoPalabra = font.widthOfTextAtSize(palabra, size);
      if (anchoPalabra <= ancho) return [palabra];
      const longitud = Math.ceil(palabra.length / Math.ceil(anchoPalabra / ancho));
      return palabra.match(new RegExp(`.{1,${longitud}}`, 'gu')) ?? [];
    });
    for (const palabra of palabras) {
      const ultima = lineas.length - 1;
      const linea = [lineas[ultima], palabra].join(' ').trim();
      if (lineas[ultima] && lineas.length < maximo && font.widthOfTextAtSize(linea, size) > ancho) lineas.push(palabra);
      else lineas[ultima] = linea;
    }
    lineas.forEach((linea, i) => centrar(linea, y + ((lineas.length - 1) / 2 - i) * (size + 2), size, font, ancho, centro, tinta, true));
  }

  const aprobacion = datos.tipo === 'APROBACION';
  centrar('GERENCIA REGIONAL DE EDUCACIÓN CUSCO', 523, 23, negrita, 514);
  centrar('COLEGIO PROFESIONAL DE PROFESORES DEL PERÚ - REGIÓN CUSCO', 499, 16, negrita, 514);
  centrar(aprobacion ? 'CERTIFICADO DE APROBACIÓN' : 'CONSTANCIA DE PARTICIPACIÓN', 466, 10, negrita, 600, centro, rojo);
  centrar(aprobacion ? 'CERTIFICA A:' : 'CONSTANCIA A:', 420, 44, serif, 600, centro, rgb(.77, .5, .025));
  bloque(datos.nombre, 368, 24, serif, 641, 2);
  pagina.drawLine({ start: { x: 126, y: 348 }, end: { x: 762, y: 348 }, thickness: 1.2, color: rojo });
  centrar(`DNI: ${datos.dniEnmascarado ?? 'No registrado'}`, 331, 10);
  centrar(aprobacion ? 'Por haber aprobado satisfactoriamente el curso' : 'Por haber concluido satisfactoriamente, en calidad de PARTICIPANTE, el curso', 308, 13, serif, 650, centro, tinta, true);
  bloque(`«${datos.curso}»`, 274, 15, negrita, 658, 3);
  const fechas = periodo(datos.fechaInicio, datos.fechaFin);
  centrar('organizado por el Colegio Profesional de Profesores del Perú - Región Cusco', 235, 12, serif, 660, centro, tinta, true);
  centrar(`y desarrollado ${fechas}, con una duración de ${datos.horasLectivas} horas lectivas.`, 217, 12, serif, 660, centro, tinta, true);
  const modalidad = modalidadesCurso.includes(datos.modalidad as ModalidadCurso) ? etiquetasModalidadCurso[datos.modalidad as ModalidadCurso] : 'No registrada';
  const nota = aprobacion && datos.nota !== undefined ? `     ·     Nota final: ${datos.nota.toLocaleString('es-PE', { maximumFractionDigits: 2 })}/20` : '';
  centrar(`Modalidad: ${modalidad}${nota}`, 196, 11, negrita);
  centrar(`Instructor: ${datos.instructorNombre}`, 178, 10, fuente, 652);
  const fecha = new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeZone: 'America/Lima' }).format(new Date(emitidoEn));
  centrar(`Cusco, ${fecha}`, 153, 11, serif, 240, 557, tinta, true);

  const registro = carpeta ? await cargarFirma(carpeta, datos.tipo, emitidoEn) : undefined;
  const firma = registro && await documento.embedPng(registro.firma).catch(() => undefined);
  if (firma && registro) {
    const medidas = firma.scaleToFit(145, 43);
    pagina.drawImage(firma, { x: 593 - medidas.width / 2, y: 95, ...medidas });
    centrar(registro.permiso.decano, 82, 9, negrita, 164, 593);
  } else {
    centrar('DEMO / SIN VALIDEZ OFICIAL', 120, 15, negrita, 540, 388, rojo);
  }
  for (const [x, cargo] of [[187, 'GERENTE REGIONAL DE EDUCACIÓN'], [390, 'DIRECCIÓN DE GESTIÓN PEDAGÓGICA'], [593, 'DECANO REGIONAL - CPPP-RC']] as const) {
    pagina.drawLine({ start: { x: x - 83, y: 94 }, end: { x: x + 83, y: 94 }, thickness: 1, color: rojo });
    centrar(cargo, 69, 8.5, negrita, 172, x);
  }
  pagina.drawImage(qr, { x: 691, y: 55, width: 94, height: 94 });
  centrar(`Código: ${codigo}`, 40, 10, fuente, 355, 276);
  return firma ? registro?.permiso : undefined;
}
