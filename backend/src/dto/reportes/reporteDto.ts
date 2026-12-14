import { z } from "zod";
import { idCurso } from "../cursos/cursoDto.js";

const fecha = z.iso.date().refine(valor => !valor.startsWith("0000"), "Indica una fecha válida.");
const filtro = { desde: fecha.optional(), hasta: fecha.optional() };
const ordenValido = (filtros: { desde?: string | undefined; hasta?: string | undefined }) =>
  !filtros.desde || !filtros.hasta || filtros.desde <= filtros.hasta;
const errorPeriodo = { path: ["hasta"], message: "La fecha final debe ser igual o posterior a la inicial." };

export const filtrosReporte = z.strictObject({ ...filtro, cursoId: idCurso.optional() }).refine(ordenValido, errorPeriodo);
export const paginaReporte = z.strictObject({
  ...filtro,
  pagina: z.coerce.number().int().min(1).max(1000000).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25)
}).refine(ordenValido, errorPeriodo);

export const parametroCursoReporte = z.object({ id: idCurso });
export const parametroFormatoReporte = z.object({ formato: z.enum(["pdf", "xlsx"]) });
