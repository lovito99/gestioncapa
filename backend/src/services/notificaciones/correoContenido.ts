import { plantillasCorreo, type DatosCorreo, type TipoCorreo } from '../../entities/notificaciones/correo.js';

export function origenCorreoValido(valor: string, permitirLoopback = false) {
  if (/[\\\s]/.test(valor)) return false;
  const url = URL.parse(valor);
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return false;
  return url.protocol === 'https:' || (permitirLoopback && url.protocol === 'http:'
    && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
}

function escapar(texto: string) {
  const caracteres: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return texto.replace(/[&<>"']/g, caracter => caracteres[caracter]!);
}

export function contenidoCorreo(tipo: TipoCorreo, origen: string, datos: DatosCorreo, permitirLoopback = false) {
  const independiente = tipo === 'CAMBIO_SESION' && datos.cursoId === null;
  if (!origenCorreoValido(origen, permitirLoopback) || (!independiente && !/^[1-9]\d{0,18}$/.test(datos.cursoId ?? ''))) {
    throw new Error('Destino de correo inválido');
  }
  const [titulo, accion] = plantillasCorreo[tipo];
  const ruta = independiente ? '/participante/clases' : tipo === 'CONSTANCIA_EMITIDA' ? '/historial' : tipo === 'CUPO_MINIMO'
    ? `/admin/cursos/${datos.cursoId}/convocatoria` : `/cursos/${datos.cursoId}`;
  const enlace = new URL(ruta, origen).href;
  const saludo = 'Hola, ' + datos.nombre + '.';
  const lineas = [saludo, (independiente ? 'Clase: ' : 'Curso: ') + datos.curso, ...datos.detalles];
  const texto = [...lineas, accion + ': ' + enlace, 'CPPP Región Cusco'].join('\n');
  const html = '<!doctype html><html lang="es"><meta charset="utf-8"><body style="background:#f5f4f0;margin:0;color:#24251e;font-family:Arial,sans-serif">'
    + '<table role="presentation" width="100%"><tr><td align="center">'
    + '<table role="presentation" width="100%" style="max-width:600px;background:white;text-align:left">'
    + '<tr><td style="padding:24px;background:#304426;color:white">Colegio Profesional de Profesores del Perú · Región Cusco</td></tr>'
    + '<tr><td style="padding:24px"><h1 style="font-size:24px">' + escapar(titulo) + '</h1>'
    + lineas.map(linea => '<p>' + escapar(linea) + '</p>').join('')
    + '<p><a style="background:#304426;color:white;padding:12px;display:inline-block" href="'
    + escapar(enlace) + '">' + escapar(accion) + '</a></p></td></tr></table></td></tr></table></body></html>';
  return { asunto: 'CPPP: ' + titulo, texto, html };
}
