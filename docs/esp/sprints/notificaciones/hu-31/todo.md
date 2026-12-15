# Seguimiento HU-31

- [x] Persistencia y emisión de avisos.
- [x] Consulta privada y conservación de la primera lectura.
- [x] Campana, navegación y demo.
- [x] Pruebas, tipos y documentación.
- [ ] Aplicar la migración 0056 en el entorno de destino con `npm run bd:migrate`.
- [ ] Ejecutar el build manual.

## Verificación local

- PostgreSQL y Redis aislados, correo deshabilitado. Pasaron 560 pruebas de
  integración. Tras incluir la inscripción directa en clases se repitieron
  las 50 pruebas de clases, sesiones, cobro de cursos y certificados.
- Se comprobaron la separación entre usuarios, la paginación, la lectura
  simultánea y la ausencia de avisos duplicados al repetir inscripciones.
- Pasaron 760 pruebas de backend, 215 de frontend y 8 del servidor.
- Playwright aprobó 18 casos en demo y 4 con API real. Se comprobó la lectura
  tras recargar, el reintento tras un error, el acceso móvil a 360 px y la
  navegación desde la campana a una reserva, un curso y una clase cancelada.
- TypeScript de aplicación y E2E, y lint de los archivos de frontend modificados.

## Archivos de la historia

### Persistencia y API

- [backend/migraciones/0056-avisosUsuario.sql](../../../../../backend/migraciones/0056-avisosUsuario.sql)
- [backend/src/app.ts](../../../../../backend/src/app.ts)
- [backend/src/controllers/notificaciones/avisosController.ts](../../../../../backend/src/controllers/notificaciones/avisosController.ts)
- [backend/src/dto/notificaciones/avisoDto.ts](../../../../../backend/src/dto/notificaciones/avisoDto.ts)
- [backend/src/entities/notificaciones/aviso.ts](../../../../../backend/src/entities/notificaciones/aviso.ts)
- [backend/src/plugins/permisos.ts](../../../../../backend/src/plugins/permisos.ts)
- [backend/src/repositories/certificados/certificadosRepository.ts](../../../../../backend/src/repositories/certificados/certificadosRepository.ts)
- [backend/src/repositories/clases/clasesRepository.ts](../../../../../backend/src/repositories/clases/clasesRepository.ts)
- [backend/src/repositories/cursos/inscripcionesRepository.ts](../../../../../backend/src/repositories/cursos/inscripcionesRepository.ts)
- [backend/src/repositories/notificaciones/avisosCorreoRepository.ts](../../../../../backend/src/repositories/notificaciones/avisosCorreoRepository.ts)
- [backend/src/repositories/notificaciones/avisosRepository.ts](../../../../../backend/src/repositories/notificaciones/avisosRepository.ts)
- [backend/src/repositories/pagos/avisosPagoRepository.ts](../../../../../backend/src/repositories/pagos/avisosPagoRepository.ts)
- [backend/src/routes/notificaciones.routes.ts](../../../../../backend/src/routes/notificaciones.routes.ts)
- [backend/src/services/notificaciones/avisosService.ts](../../../../../backend/src/services/notificaciones/avisosService.ts)

### Interfaz y demo

- [frontend/src/components/layout/Campana.tsx](../../../../../frontend/src/components/layout/Campana.tsx)
- [frontend/src/components/layout/Encabezado.tsx](../../../../../frontend/src/components/layout/Encabezado.tsx)
- [frontend/src/mocks/avisos.ts](../../../../../frontend/src/mocks/avisos.ts)
- [frontend/src/mocks/certificados.ts](../../../../../frontend/src/mocks/certificados.ts)
- [frontend/src/mocks/cursos.ts](../../../../../frontend/src/mocks/cursos.ts)
- [frontend/src/mocks/handlers.ts](../../../../../frontend/src/mocks/handlers.ts)
- [frontend/src/mocks/pagos.ts](../../../../../frontend/src/mocks/pagos.ts)
- [frontend/src/paginas/cursos/DetalleCursoPagina.tsx](../../../../../frontend/src/paginas/cursos/DetalleCursoPagina.tsx)
- [frontend/src/paginas/pagos/PagarCursoPagina.tsx](../../../../../frontend/src/paginas/pagos/PagarCursoPagina.tsx)
- [frontend/src/servicios/avisos.ts](../../../../../frontend/src/servicios/avisos.ts)

### Pruebas

- [backend/test/integracion/certificados.test.ts](../../../../../backend/test/integracion/certificados.test.ts)
- [backend/test/integracion/clases.test.ts](../../../../../backend/test/integracion/clases.test.ts)
- [backend/test/integracion/cobroCurso.test.ts](../../../../../backend/test/integracion/cobroCurso.test.ts)
- [backend/test/integracion/sesionesCurso.test.ts](../../../../../backend/test/integracion/sesionesCurso.test.ts)
- [e2e/prb/demo/avisos.spec.ts](../../../../../e2e/prb/demo/avisos.spec.ts)
- [e2e/prb/real/avisos.spec.ts](../../../../../e2e/prb/real/avisos.spec.ts)
- [frontend/src/mocks/sesionesCurso.test.ts](../../../../../frontend/src/mocks/sesionesCurso.test.ts)
- [frontend/src/servicios/avisos.test.ts](../../../../../frontend/src/servicios/avisos.test.ts)

### Documentación

- [docs/API.md](../../../../../docs/API.md)
- [docs/enfoqueCppp.md](../../../../../docs/enfoqueCppp.md)
- [docs/esp/sprints/notificaciones/AGENTS.md](../../../../../docs/esp/sprints/notificaciones/AGENTS.md)
- [docs/esp/sprints/notificaciones/hu-31/SPEC.md](../../../../../docs/esp/sprints/notificaciones/hu-31/SPEC.md)
- [docs/esp/sprints/notificaciones/hu-31/plan.md](../../../../../docs/esp/sprints/notificaciones/hu-31/plan.md)
- [docs/esp/sprints/notificaciones/hu-31/todo.md](../../../../../docs/esp/sprints/notificaciones/hu-31/todo.md)
- [docs/esp/sprints/notificaciones/sprint.yml](../../../../../docs/esp/sprints/notificaciones/sprint.yml)
