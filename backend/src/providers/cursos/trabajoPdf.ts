import { PDFDocument } from 'pdf-lib';

export async function esPdfLegible(archivo: Buffer) {
  if (!archivo.subarray(-1024).includes('%%EOF')) return false;
  try {
    const pdf = await PDFDocument.load(archivo, { updateMetadata: false, throwOnInvalidObject: true });
    return pdf.getPageCount() > 0;
  } catch {
    return false;
  }
}
