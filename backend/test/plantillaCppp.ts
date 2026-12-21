import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

// El rectángulo azul permite detectar si se incorporó la imagen sin usar una firma real.
export async function prepararFirma(carpeta: string, tipo: 'PARTICIPACION' | 'APROBACION') {
  const firma = await sharp({ create: { width: 600, height: 120, channels: 3, background: 'blue' } }).png().toBuffer();
  await writeFile(join(carpeta, 'firma.png'), firma);
  return {
    estado: 'AUTORIZADA', referencia: 'PRUEBA-SINTETICA', fecha: '2026-11-20', tipo,
    decano: 'Nombre de prueba', plantilla: 'cppp-1', firmaSha256: createHash('sha256').update(firma).digest('hex')
  };
}
