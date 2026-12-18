import { tipoDocumento } from "../../shared/tipoDocumento.js";
import { createHash } from 'node:crypto';
import { entradaArchivoVoucher } from '../../dto/pagos/pagoDto.js';
import type { ArchivoVoucher } from '../../entities/pagos/pago.js';
import { ErrorPago } from '../../shared/errorPago.js';

export const limiteVoucher=5*1024*1024;

/** Comprueba el contenido real (firma de PNG, JPEG o PDF), no solo el tipo declarado. */
export function validarArchivoVoucher(entrada:unknown):ArchivoVoucher {
  const datos=entradaArchivoVoucher.parse(entrada);
  if(datos.contenidoBase64.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(datos.contenidoBase64)) throw new ErrorPago(422,'VOUCHER_INVALIDO','El archivo no es válido.');
  const contenido=Buffer.from(datos.contenidoBase64,'base64');
  if(contenido.length>limiteVoucher||contenido.toString('base64')!==datos.contenidoBase64) throw new ErrorPago(422,'VOUCHER_INVALIDO','Selecciona un archivo válido de hasta 5 MiB.');
  if (tipoDocumento(contenido) !== datos.tipo) throw new ErrorPago(422,'TIPO_VOUCHER_INVALIDO','El contenido no corresponde a un JPG, PNG o PDF admitido.');
  return {tipo:datos.tipo,contenido,tamano:contenido.length,hash:createHash('sha256').update(contenido).digest('hex')};
}
