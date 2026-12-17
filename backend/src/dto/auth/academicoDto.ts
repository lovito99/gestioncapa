import { z } from 'zod';
import { gradosAcademicos, type DatosAcademicos, type FormacionRegistro } from '../../entities/auth/usuarioPublico.js';

const campos = z.strictObject({
  gradoAcademico: z.enum(gradosAcademicos, 'Elige tu grado académico.'),
  especialidad: z.string('Ingresa tu especialidad.').trim().min(1, 'Ingresa tu especialidad.').max(100, 'La especialidad admite hasta 100 caracteres.'),
  tieneTitulo: z.boolean('Indica si tienes título profesional.'),
  numeroTitulo: z.string('Ingresa el número de tu título.').trim().max(30, 'El número de título admite hasta 30 caracteres.').optional()
});

function validarTitulo(datos: DatosAcademicos, contexto: z.RefinementCtx) {
  if (datos.tieneTitulo && !datos.numeroTitulo) {
    contexto.addIssue({ code: 'custom', path: ['numeroTitulo'], message: 'Ingresa el número de tu título.' });
  } else if (datos.tieneTitulo === false && datos.numeroTitulo !== undefined) {
    contexto.addIssue({ code: 'custom', path: ['numeroTitulo'], message: 'Omite el número si no tienes título profesional.' });
  }
}

export const editarAcademico = campos.superRefine(validarTitulo);
export const camposRegistroAcademico = campos.partial().shape;

/** Los clientes anteriores pueden omitir el bloque completo, nunca enviar solo una parte. */
export function validarRegistroAcademico(datos: FormacionRegistro, contexto: z.RefinementCtx) {
  const { gradoAcademico, especialidad, tieneTitulo, numeroTitulo } = datos;
  if ([gradoAcademico, especialidad, tieneTitulo, numeroTitulo].every(valor => valor === undefined)) return;
  const resultado = editarAcademico.safeParse({ gradoAcademico, especialidad, tieneTitulo, numeroTitulo });
  if (!resultado.success) {
    for (const problema of resultado.error.issues) {
      contexto.addIssue({ code: 'custom', path: problema.path, message: problema.message });
    }
  }
}
