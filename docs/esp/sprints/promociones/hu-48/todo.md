# Seguimiento HU-48

- [x] Cupones y paquetes por API.
- [x] Gestión, reserva y pago desde la interfaz con API real.
- [x] Pruebas, regresión y documentación.
- [ ] Aplicar `npm run bd:migrate` en destino.
- [ ] Ejecutar el build manual.

## Evidencia local

- Las tres pruebas iniciales fallaron con 404 antes de incorporar las rutas.
  Se verificó la migración desde 0059 a 0060 en PostgreSQL aislado y su
  repetición sin cambios. Redis también se ejecutó de forma aislada.
- Pasaron 820 pruebas de backend, 220 de frontend, 8 del servidor y 603
  de la suite completa de integración. Después se amplió la prueba del
  último uso a órdenes de cursos distintos y se agregó el límite de fecha
  en Lima. Las cinco pruebas específicas de HU-48 pasaron.
- TypeScript de backend, frontend y E2E y revisión de espacios sin errores.
  Oxlint conserva una advertencia previa por la sincronización de la
  búsqueda en CursosPagina.
- Seis recorridos en Chromium con API real cubrieron catálogo, pago previo,
  constancia, pasarela con checkout simulado, promociones y transferencia.
  En la prueba móvil un paquete de S/ 150.00 quedó en S/ 139.50 tras descontar
  S/ 10.50. PostgreSQL registró dos reservas y un único pago. El titular
  accedió al contenido de ambos cursos tras la confirmación.
- Se distinguieron las claves de React de los dos medios de pago que
  compartían el id de orden. Se repitieron constancias y promociones sin
  la advertencia y se verificó el mensaje para un código inexistente.

## Archivos de la historia

### Persistencia y API

- [backend/migraciones/0060-promociones.sql](../../../../../backend/migraciones/0060-promociones.sql)
- [backend/src/app.ts](../../../../../backend/src/app.ts)
- [backend/src/controllers/pagos/promocionesController.ts](../../../../../backend/src/controllers/pagos/promocionesController.ts)
- [backend/src/dto/pagos/promocionesDto.ts](../../../../../backend/src/dto/pagos/promocionesDto.ts)
- [backend/src/plugins/permisos.ts](../../../../../backend/src/plugins/permisos.ts)
- [backend/src/repositories/cursos/cursosRepository.ts](../../../../../backend/src/repositories/cursos/cursosRepository.ts)
- [backend/src/repositories/cursos/inscripcionesRepository.ts](../../../../../backend/src/repositories/cursos/inscripcionesRepository.ts)
- [backend/src/repositories/historial/historialRepository.ts](../../../../../backend/src/repositories/historial/historialRepository.ts)
- [backend/src/repositories/inicio/inicioRepository.ts](../../../../../backend/src/repositories/inicio/inicioRepository.ts)
- [backend/src/repositories/pagos/avisosPagoRepository.ts](../../../../../backend/src/repositories/pagos/avisosPagoRepository.ts)
- [backend/src/repositories/pagos/consultasPagoRepository.ts](../../../../../backend/src/repositories/pagos/consultasPagoRepository.ts)
- [backend/src/repositories/pagos/pagosRepository.ts](../../../../../backend/src/repositories/pagos/pagosRepository.ts)
- [backend/src/repositories/pagos/promocionesRepository.ts](../../../../../backend/src/repositories/pagos/promocionesRepository.ts)
- [backend/src/routes/cursos.routes.ts](../../../../../backend/src/routes/cursos.routes.ts)
- [backend/src/routes/pagos.routes.ts](../../../../../backend/src/routes/pagos.routes.ts)
- [backend/src/services/cursos/inscripcionService.ts](../../../../../backend/src/services/cursos/inscripcionService.ts)
- [backend/src/services/pagos/promocionesService.ts](../../../../../backend/src/services/pagos/promocionesService.ts)

### Interfaz

- [frontend/src/paginas/cursos/CursosPagina.tsx](../../../../../frontend/src/paginas/cursos/CursosPagina.tsx)
- [frontend/src/paginas/cursos/ListaCursos.tsx](../../../../../frontend/src/paginas/cursos/ListaCursos.tsx)
- [frontend/src/paginas/cursos/PagoCurso.tsx](../../../../../frontend/src/paginas/cursos/PagoCurso.tsx)
- [frontend/src/paginas/cursos/PaquetesCatalogo.tsx](../../../../../frontend/src/paginas/cursos/PaquetesCatalogo.tsx)
- [frontend/src/paginas/cursos/PromocionesAdmin.tsx](../../../../../frontend/src/paginas/cursos/PromocionesAdmin.tsx)
- [frontend/src/paginas/pagos/CuponPago.tsx](../../../../../frontend/src/paginas/pagos/CuponPago.tsx)
- [frontend/src/paginas/pagos/PagarCursoPagina.tsx](../../../../../frontend/src/paginas/pagos/PagarCursoPagina.tsx)
- [frontend/src/servicios/pagos.ts](../../../../../frontend/src/servicios/pagos.ts)
- [frontend/src/servicios/promociones.ts](../../../../../frontend/src/servicios/promociones.ts)

### Pruebas

- [backend/test/integracion/cobroCurso.test.ts](../../../../../backend/test/integracion/cobroCurso.test.ts)
- [e2e/prb/real/promociones.spec.ts](../../../../../e2e/prb/real/promociones.spec.ts)

### Documentación

- [docs/API.md](../../../../../docs/API.md)
- [docs/esp/sprints/promociones/AGENTS.md](../../../../../docs/esp/sprints/promociones/AGENTS.md)
- [docs/esp/sprints/promociones/hu-48/SPEC.md](../../../../../docs/esp/sprints/promociones/hu-48/SPEC.md)
- [docs/esp/sprints/promociones/hu-48/plan.md](../../../../../docs/esp/sprints/promociones/hu-48/plan.md)
- [docs/esp/sprints/promociones/hu-48/todo.md](../../../../../docs/esp/sprints/promociones/hu-48/todo.md)
- [docs/esp/sprints/promociones/sprint.yml](../../../../../docs/esp/sprints/promociones/sprint.yml)
