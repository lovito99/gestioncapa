import { idInvitado } from "../reuniones/reunionDto.js";
import { z } from "zod";

/**
 * Evento del componente event_sync de Prosody (jitsi-contrib, Apache-2.0). Los nombres de
 * campo son su contrato externo; la identidad (`occupant.id`) sale del JWT validado por Prosody.
 */
const marcaTiempo = z.number().int().positive().max(32503680000);

const identidad = z.union([z.string().regex(/^\d{1,15}$/), idInvitado]);
export const esquemaAcceso = z.object({
  sala: z.string().min(1).max(200), id: identidad, conexion: z.string().min(1).max(128)
}).strict();

export const esquemaEventoSala = z.object({ room_name: z.string().min(1).max(200) });
export const esquemaEventoOcupante = esquemaEventoSala.extend({
  occupant: z.object({
    id: identidad.optional(),
    occupant_jid: z.string().min(3).max(320),
    joined_at: marcaTiempo,
    left_at: marcaTiempo.optional()
  }).loose()
}).loose();

export type EventoOcupanteDto = z.infer<typeof esquemaEventoOcupante>;
