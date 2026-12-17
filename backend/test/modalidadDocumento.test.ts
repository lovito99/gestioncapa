import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFStream, type PDFObject } from 'pdf-lib';
import type { DatosDocumento } from '../src/entities/certificados/certificado.js';
import { prepararFirma } from './plantillaCppp.js';
import { cargarFirma } from '../src/providers/certificados/firmaDecano.js';
import { crearConstancia, generarDocumento } from '../src/providers/certificados/constanciaPdf.js';

// Las fuentes incrustadas del certificado usan glifos de dos bytes con un mapa ToUnicode.
async function leerTextoCertificado(archivo: Uint8Array) {
  const pdf = await PDFDocument.load(archivo);
  const pagina = pdf.getPage(0).node;
  const contenidos = pagina.Contents();
  const fuentes = pagina.Resources()?.lookup(PDFName.of('Font'), PDFDict);
  assert.ok(contenidos instanceof PDFArray && fuentes);
  const textoDelFlujo = (flujo: PDFObject | undefined) => {
    assert.ok(flujo instanceof PDFRawStream);
    return Buffer.from(decodePDFRawStream(flujo).decode()).toString();
  };
  const utf = new TextDecoder('utf-16be');
  const texto = [];
  for (const referencia of contenidos.asArray()) {
    const contenido = textoDelFlujo(pdf.context.lookup(referencia));
    for (const [, fuente, glifos] of contenido.matchAll(/\/(\S+) [\d.]+ Tf\n[^<]*<([A-F0-9]+)> Tj/g)) {
      const mapa = fuentes.lookup(PDFName.of(fuente!), PDFDict).lookup(PDFName.of('ToUnicode'));
      const caracteres = new Map(Array.from(textoDelFlujo(mapa).matchAll(/<([A-F0-9]{4})> <([A-F0-9]+)>/g),
        ([, glifo, valor]) => [glifo, utf.decode(Buffer.from(valor!, 'hex'))]));
      texto.push(glifos!.match(/.{4}/g)!.map(glifo => caracteres.get(glifo)).join(''));
    }
  }
  return texto.join('\n');
}

test('HU19-09: el PDF conserva la modalidad real de cada curso', async () => {
  for (const [modalidad, etiqueta] of [
    ['PRESENCIAL', 'Presencial'], ['VIRTUAL', 'Virtual'], ['HIBRIDA', 'Híbrida'], ['GRABADO', 'Grabada']
  ] as const) {
    const datos: DatosDocumento = {
      nombre: 'Colegiada de prueba', dniEnmascarado: null, curso: 'Curso de prueba', modalidad,
      horasLectivas: 10, fechaInicio: null, fechaFin: null, instructorNombre: 'Instructor', tipo: 'PARTICIPACION', demo: true
    };
    const archivo = await crearConstancia(datos, 'CPPP-PRUEBA', '2026-11-25T12:00:00Z', 'https://cursos.example');
    const texto = await leerTextoCertificado(archivo);
    assert.ok(texto.includes(`Modalidad: ${etiqueta}`), texto);
  }
});

test('HU19-08/09: el PDF de aprobación incluye la mejor nota y el título correcto', async () => {
  const datos: DatosDocumento = {
    nombre: 'Colegiada de prueba', dniEnmascarado: null, curso: 'Curso de prueba', modalidad: 'GRABADO',
    horasLectivas: 10, fechaInicio: null, fechaFin: null, instructorNombre: 'Instructor',
    tipo: 'APROBACION', nota: 20, demo: true
  };
  const archivo = await crearConstancia(datos, 'CPPP-PRUEBA', '2026-11-25T12:00:00Z', 'https://cursos.example');
  const texto = await leerTextoCertificado(archivo);
  assert.match(texto, /CERTIFICADO DE APROBACIÓN/);
  assert.match(texto, /Nota final: 20\/20/);
});

test('T-27: sin recursos autorizados ambos PDF son A4 y conservan la marca aunque los datos digan lo contrario', async () => {
  for (const tipo of ['PARTICIPACION', 'APROBACION'] as const) {
    const datos: DatosDocumento = {
      nombre: 'María Quispe', dniEnmascarado: '****1234', curso: 'Educación', modalidad: 'VIRTUAL',
      horasLectivas: 24, fechaInicio: null, fechaFin: null, instructorNombre: 'Docente', tipo, demo: false
    };
    const archivo = await crearConstancia(datos, 'CPPP-PRUEBA', '2026-11-25T12:00:00Z', 'https://cursos.example/');
    const texto = await leerTextoCertificado(archivo);
    assert.match(texto, /DEMO \/ SIN VALIDEZ OFICIAL/);
    assert.doesNotMatch(texto, /Firma demo del Decano/);
    assert.match(texto, /Código: CPPP-PRUEBA/);
    assert.match(texto, /GERENCIA REGIONAL DE EDUCACIÓN CUSCO/);
    assert.match(texto, /COLEGIO PROFESIONAL DE PROFESORES DEL PERÚ - REGIÓN CUSCO/);
    assert.match(texto, /DECANO REGIONAL/);
    assert.ok(texto.includes(tipo === 'PARTICIPACION' ? 'CONSTANCIA A:' : 'CERTIFICA A:'));
    const pdf = await PDFDocument.load(archivo);
    assert.equal(pdf.getPageCount(), 1);
    const { width, height } = pdf.getPage(0).getSize();
    assert.ok(Math.abs(width - 841.89) < 0.1 && Math.abs(height - 595.28) < 0.1);
  }
});

for (const tipo of ['PARTICIPACION', 'APROBACION'] as const) {
  test(`T-27: ${tipo} incorpora la imagen solo con autorización vigente para estos archivos`, async t => {
    const carpeta = await mkdtemp(join(tmpdir(), 'plantilla-'));
    t.after(() => rm(carpeta, { recursive: true, force: true }));
    const registro = await prepararFirma(carpeta, tipo);
    const datos: DatosDocumento = {
      nombre: 'María Quispe', dniEnmascarado: '****1234', curso: 'Educación', modalidad: 'HIBRIDA',
      horasLectivas: 24, fechaInicio: '2026-11-01', fechaFin: '2026-11-18', instructorNombre: 'Docente',
      tipo, demo: true, ...(tipo === 'APROBACION' ? { nota: 18 } : {})
    };
    const emitir = () => generarDocumento(datos, 'CPPP-PRUEBA', '2026-11-25T12:00:00Z', 'https://cursos.example/', carpeta);
    const ruta = join(carpeta, 'autorizaciones.json');
    for (const permiso of [null, { ...registro, firmaSha256: 'a'.repeat(64) }, registro]) {
      if (permiso) await writeFile(ruta, JSON.stringify([permiso]));
      const resultado = await emitir();
      const demo = permiso !== registro;
      assert.deepEqual(resultado.autorizacionDecano, demo ? undefined : registro);
      const texto = await leerTextoCertificado(resultado.archivo);
      assert.equal(texto.includes('DEMO / SIN VALIDEZ OFICIAL'), demo);
      assert.ok(texto.includes('María Quispe') && texto.includes('CPPP-PRUEBA') && texto.includes('Híbrida'), texto);
      assert.equal(texto.includes(registro.decano), !demo);
      assert.equal(texto.includes('18/20'), tipo === 'APROBACION');
      const pdf = await PDFDocument.load(resultado.archivo);
      assert.equal(pdf.getPageCount(), 1);
      assert.ok(texto.includes('1 de noviembre de 2026'));
      const objetos = pdf.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
      const imagenes = objetos.keys().filter(clave => objetos.lookup(clave, PDFStream).dict.get(PDFName.of('Subtype')) === PDFName.of('Image'));
      assert.equal(new Set(imagenes.map(clave => objetos.get(clave))).size, demo ? 3 : 4);
    }
  });
}

test('T-27: se rechaza un permiso ambiguo, futuro, revocado o de otra plantilla o tipo', async t => {
  const carpeta = await mkdtemp(join(tmpdir(), 'firma-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const registro = await prepararFirma(carpeta, 'PARTICIPACION');
  const ruta = join(carpeta, 'autorizaciones.json');
  for (const permisos of [[registro, registro], [{ ...registro, fecha: '2026-11-26' }], [{ ...registro, referencia: ' ' }],
    [{ ...registro, estado: 'REVOCADA' }], [{ ...registro, tipo: 'APROBACION' }], [{ ...registro, plantilla: 'otra' }]]) {
    await writeFile(ruta, JSON.stringify(permisos));
    assert.equal(await cargarFirma(carpeta, 'PARTICIPACION', '2026-11-26T02:00:00Z'), undefined);
  }
  await writeFile(ruta, JSON.stringify([registro]));
  await rm(join(carpeta, 'firma.png'));
  assert.equal(await cargarFirma(carpeta, 'PARTICIPACION', '2026-11-26T02:00:00Z'), undefined);
});
