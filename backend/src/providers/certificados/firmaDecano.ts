import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { DatosDocumento } from '../../entities/certificados/certificado.js';

const autorizacion = z.strictObject({
  estado: z.literal('AUTORIZADA'),
  referencia: z.string().trim().min(1).max(500),
  decano: z.string().trim().min(1).max(161),
  tipo: z.enum(['PARTICIPACION', 'APROBACION']),
  plantilla: z.literal('cppp-1'),
  fecha: z.iso.date(),
  firmaSha256: z.hash('sha256')
});

/** Solo el operador del servidor registra permisos. La imagen por sí sola no habilita la firma. */
export async function cargarFirma(carpeta: string, tipo: DatosDocumento['tipo'], emitidoEn: string) {
  try {
    const contenido = await readFile(join(carpeta, 'autorizaciones.json'), 'utf8');
    const permisos = z.array(autorizacion).parse(JSON.parse(contenido)).filter(registro => registro.tipo === tipo);
    const permiso = permisos[0];
    if (!permiso || permisos.length !== 1) return;
    const fecha = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima' }).format(new Date(emitidoEn));
    if (permiso.fecha > fecha) return;
    const firma = await readFile(join(carpeta, 'firma.png'));
    if (permiso.firmaSha256 === createHash('sha256').update(firma).digest('hex')) return { firma, permiso };
  } catch {
    // Sin registro legible y válido la emisión sigue siendo de demostración.
    return;
  }
}
