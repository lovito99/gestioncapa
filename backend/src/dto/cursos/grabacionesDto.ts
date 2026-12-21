import { z } from 'zod';
import { identificarVideoYoutube } from '../../entities/lecciones/youtube.js';
import { idCurso } from './cursoDto.js';

export const sesionGrabacion = z.object({ id: idCurso, sesionId: idCurso });

export const enlaceGrabacion = z.strictObject({ url: z.string().trim().max(500) }).transform(({ url }, contexto) => {
  const enlace = URL.parse(url);
  if (enlace && /^https:\/\//i.test(url) && !/[\s\\]/.test(url) && !enlace.username && !enlace.password && !enlace.port) {
    const youtubeId = identificarVideoYoutube(url);
    if (youtubeId) return { url: `https://www.youtube.com/watch?v=${youtubeId}`, youtubeId };
    if (enlace.hostname === 'drive.google.com') {
      const ids = enlace.searchParams.getAll('id');
      const archivo = /^\/file\/d\/[\w-]+(?:\/(?:view|preview))?\/?$/.test(enlace.pathname);
      const abrir = enlace.pathname === '/open' && ids.length === 1 && /^[\w-]+$/.test(ids[0]!);
      if (archivo || abrir) return { url: enlace.href, youtubeId: null };
    }
  }
  contexto.addIssue({ code: 'custom', message: 'El enlace no identifica un video o archivo compatible.' });
  return z.NEVER;
});
