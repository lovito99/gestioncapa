/** Detecta los formatos admitidos por vouchers y sustentos, independientemente del nombre recibido. */
export function tipoDocumento(contenido: Buffer) {
  const png=contenido.length>=33&&contenido.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&contenido.subarray(12,16).toString()==='IHDR'&&
    contenido.readUInt32BE(16)>0&&contenido.readUInt32BE(20)>0&&contenido.readUInt32BE(16)<=12000&&contenido.readUInt32BE(20)<=12000;
  const jpeg=contenido.length>=10&&contenido[0]===255&&contenido[1]===216&&contenido[2]===255&&contenido.at(-2)===255&&contenido.at(-1)===217;
  const pdf=contenido.length>=16&&/^%PDF-[12]\.\d/.test(contenido.subarray(0,8).toString('ascii'))&&contenido.subarray(-1024).includes(Buffer.from('%%EOF'));
  if (png) return "image/png";
  if (jpeg) return "image/jpeg";
  if (pdf) return "application/pdf";
  return null;
}
