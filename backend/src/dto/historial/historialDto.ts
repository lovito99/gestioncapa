import { idCurso } from "../cursos/cursoDto.js";

/** Identificador numérico positivo de la URL (usuario o certificado). */
export const esIdHistorial = (id: string | undefined): id is string => idCurso.safeParse(id).success;
