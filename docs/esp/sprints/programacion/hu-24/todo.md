# Seguimiento HU-24

- [x] Restringir los cambios al administrador y al instructor asignado.
- [x] Validar motivo, fecha de corte, horarios y solapamientos.
- [x] Mantener asistencia e inscripciones y sincronizar la sala virtual.
- [x] Notificar por correo, retirar la sesión de pendientes y bloquear QR y sala.
- [x] Verificar la interfaz de gestión, las rutas protegidas, el modo demo y los tipos.
- [ ] Aplicar la migración 0054 en el entorno de destino y ejecutar el build manual.
- [ ] Confirmar la entrega de correo con la configuración SMTP del entorno de destino.

## Verificación local

Se probaron las solicitudes simultáneas, los horarios contiguos y en conflicto,
la conservación de asistencia, los avisos y los enlaces guardados de QR y sala.
Las pruebas usaron PostgreSQL y Redis aislados. Un receptor SMTP local confirmó
un mensaje de reprogramación y otro de cancelación para el inscrito de prueba.

## Archivos de la historia

### Persistencia y API

- [backend/migraciones/0054-cambiosSesion.sql](../../../../../backend/migraciones/0054-cambiosSesion.sql)
- [backend/src/controllers/clases/clasesController.ts](../../../../../backend/src/controllers/clases/clasesController.ts)
- [backend/src/dto/clases/claseDto.ts](../../../../../backend/src/dto/clases/claseDto.ts)
- [backend/src/entities/asistencia/asistencia.ts](../../../../../backend/src/entities/asistencia/asistencia.ts)
- [backend/src/entities/clases/clase.ts](../../../../../backend/src/entities/clases/clase.ts)
- [backend/src/entities/notificaciones/correo.ts](../../../../../backend/src/entities/notificaciones/correo.ts)
- [backend/src/entities/reuniones/reunion.ts](../../../../../backend/src/entities/reuniones/reunion.ts)
- [backend/src/plugins/permisos.ts](../../../../../backend/src/plugins/permisos.ts)
- [backend/src/repositories/asistencia/asistenciaRepository.ts](../../../../../backend/src/repositories/asistencia/asistenciaRepository.ts)
- [backend/src/repositories/clases/clasesRepository.ts](../../../../../backend/src/repositories/clases/clasesRepository.ts)
- [backend/src/repositories/notificaciones/avisosCorreoRepository.ts](../../../../../backend/src/repositories/notificaciones/avisosCorreoRepository.ts)
- [backend/src/repositories/reuniones/reunionesRepository.ts](../../../../../backend/src/repositories/reuniones/reunionesRepository.ts)
- [backend/src/services/clases/clasesService.ts](../../../../../backend/src/services/clases/clasesService.ts)
- [backend/src/services/notificaciones/correoContenido.ts](../../../../../backend/src/services/notificaciones/correoContenido.ts)
- [backend/src/services/reuniones/reunionesService.ts](../../../../../backend/src/services/reuniones/reunionesService.ts)

### Interfaz y simulación

- [frontend/src/mocks/cursos.ts](../../../../../frontend/src/mocks/cursos.ts)
- [frontend/src/mocks/handlers.ts](../../../../../frontend/src/mocks/handlers.ts)
- [frontend/src/mocks/sesionesCurso.test.ts](../../../../../frontend/src/mocks/sesionesCurso.test.ts)
- [frontend/src/paginas/coordinador/ClasesPagina.tsx](../../../../../frontend/src/paginas/coordinador/ClasesPagina.tsx)
- [frontend/src/paginas/coordinador/DetalleClasePagina.tsx](../../../../../frontend/src/paginas/coordinador/DetalleClasePagina.tsx)
- [frontend/src/paginas/cursos/DetalleCursoPagina.tsx](../../../../../frontend/src/paginas/cursos/DetalleCursoPagina.tsx)
- [frontend/src/paginas/cursos/SesionesDetalle.tsx](../../../../../frontend/src/paginas/cursos/SesionesDetalle.tsx)
- [frontend/src/paginas/cursos/sesiones/AccionesSesion.tsx](../../../../../frontend/src/paginas/cursos/sesiones/AccionesSesion.tsx)
- [frontend/src/paginas/cursos/sesiones/SesionesCursoPagina.tsx](../../../../../frontend/src/paginas/cursos/sesiones/SesionesCursoPagina.tsx)
- [frontend/src/paginas/instructor/MisClasesPagina.tsx](../../../../../frontend/src/paginas/instructor/MisClasesPagina.tsx)
- [frontend/src/paginas/notificaciones/CorreosPagina.tsx](../../../../../frontend/src/paginas/notificaciones/CorreosPagina.tsx)
- [frontend/src/paginas/participante/DetalleClaseParticipantePagina.tsx](../../../../../frontend/src/paginas/participante/DetalleClaseParticipantePagina.tsx)
- [frontend/src/paginas/reuniones/SalaReunionPagina.tsx](../../../../../frontend/src/paginas/reuniones/SalaReunionPagina.tsx)
- [frontend/src/paginas/reuniones/piezasSala.tsx](../../../../../frontend/src/paginas/reuniones/piezasSala.tsx)
- [frontend/src/servicios/clases.ts](../../../../../frontend/src/servicios/clases.ts)
- [frontend/src/servicios/cursos.ts](../../../../../frontend/src/servicios/cursos.ts)
- [frontend/src/servicios/notificacionesCorreo.ts](../../../../../frontend/src/servicios/notificacionesCorreo.ts)
- [frontend/src/types/api.ts](../../../../../frontend/src/types/api.ts)

### Pruebas

- [backend/test/clasesService.test.ts](../../../../../backend/test/clasesService.test.ts)
- [backend/test/integracion/clases.test.ts](../../../../../backend/test/integracion/clases.test.ts)
- [backend/test/integracion/modalidadSesion.test.ts](../../../../../backend/test/integracion/modalidadSesion.test.ts)
- [backend/test/integracion/sesionesCurso.test.ts](../../../../../backend/test/integracion/sesionesCurso.test.ts)
- [e2e/ayud/admin.ts](../../../../../e2e/ayud/admin.ts)
- [e2e/prb/demo/clases.spec.ts](../../../../../e2e/prb/demo/clases.spec.ts)
- [e2e/prb/real/clases.spec.ts](../../../../../e2e/prb/real/clases.spec.ts)

### Documentación

- [docs/API.md](../../../../API.md)
- [docs/esp/permisos.md](../../../permisos.md)
- [docs/esp/programar.md](../../../programar.md)
- [docs/esp/sprints/programacion/hu-24/SPEC.md](SPEC.md)
- [docs/esp/sprints/programacion/hu-24/plan.md](plan.md)
- [docs/esp/sprints/programacion/sprint.yml](../sprint.yml)
