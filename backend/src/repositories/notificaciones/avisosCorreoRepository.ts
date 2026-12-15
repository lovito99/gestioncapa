import { registrarAviso } from './avisosRepository.js';
import type { PoolClient } from 'pg';
import type { TipoCorreo } from '../../entities/notificaciones/correo.js';

type EventoCurso = {
  cursoId: string;
  eventoId: string;
  detalles: string[];
  tipo: Exclude<TipoCorreo, 'CAMBIO_SESION' | 'COMPROBANTE' | 'RECHAZO'>;
  usuarioId: number | string;
};

export async function encolarAvisoCurso(cliente: PoolClient, evento: EventoCurso) {
  await cliente.query(`insert into "notificacionesCorreo"
    (tipo,"eventoId","cursoId","usuarioId",destinatario,datos)
    select $1,$2,c.id,u.id,u.email,
      jsonb_build_object('nombre',u.name,'curso',c.titulo,'cursoId',c.id::text,'detalles',$4::jsonb)
    from cursos c join users u on u.id=$5 and u.role='agremiado'
    where c.id=$3 on conflict (tipo,"eventoId","usuarioId") do nothing`,
    [evento.tipo, evento.eventoId, evento.cursoId, JSON.stringify(evento.detalles), evento.usuarioId]);
}

type CambioSesion = { claseId: number; eventoId: string; detalles: string[] };

export async function encolarAvisoSesion(cliente: PoolClient, evento: CambioSesion) {
  // Los dos canales comparten los mismos inscritos y se confirman con el cambio de sesión.
  await cliente.query(`with destinatarios as (
    select s.curso_id, s.id, u.id as usuario, u.email, u.name, coalesce(c.titulo,s.nombre) as curso,
      case when s.estado='CANCELADA' then 'sesionCancelada' else 'sesionModificada' end as tipo
    from classes s join enrollments e on e.class_id=s.id join users u on u.id=e.user_id
    left join cursos c on c.id=s.curso_id
    where s.id=$1 and u.active and u.role='agremiado' and (s.curso_id is null or "tieneAccesoCurso"(s.curso_id,u.id))
  ), avisos as (
    insert into "avisosUsuario" (tipo,"eventoId","cursoId","claseId","usuarioId")
    select tipo,$2,curso_id,id,usuario from destinatarios
    on conflict ("usuarioId",tipo,"eventoId") do nothing
  )
  insert into "notificacionesCorreo" (tipo,"eventoId","cursoId","claseId","usuarioId",destinatario,datos)
    select 'CAMBIO_SESION',$2,curso_id,id,usuario,email,
      jsonb_build_object('nombre',name,'curso',curso,'cursoId',curso_id::text,'detalles',$3::jsonb)
    from destinatarios on conflict (tipo,"eventoId","usuarioId") do nothing`, [evento.claseId, evento.eventoId, JSON.stringify(evento.detalles)]);
}

export async function avisarInscripcionConfirmada(cliente: PoolClient, cursoId: string, usuarioId: number | string, intentoId: string) {
  await registrarAviso(cliente, { tipo: 'inscripcion', cursoId, usuarioId, eventoId: intentoId });
  await encolarAvisoCurso(cliente, {
    tipo: 'INSCRIPCION_CONFIRMADA', cursoId, usuarioId, eventoId: intentoId,
    detalles: ['Tu inscripción está confirmada. En el curso encontrarás sus horarios y materiales disponibles.'],
  });
}
