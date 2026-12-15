# Seguimiento HU-45

- [x] Política, entrega y calificación.
- [x] Avance y certificación.
- [x] Interfaz y controles de acceso.
- [x] Verificaciones y documentación.
- [ ] Aplicar la migración 0058 en destino con `npm run bd:migrate`.
- [ ] Ejecutar el build manual.

## Verificaciones locales

- Las dos pruebas nuevas fallaron al principio porque la política de HU-44
  rechazaba el campo del trabajo. Tras el cambio se comprobaron privacidad,
  concurrencia, PDF falso, límite de tamaño, plazo, convocatoria postergada,
  nota insuficiente y emisión de la constancia solo para quien cumplió.
- PostgreSQL y Redis aislados. Se verificó la migración desde 0057 y su
  repetición sin cambios. Pasaron 576 pruebas de integración.
- La prueba de arquitectura detectó dos importaciones indebidas del servicio.
  Se separó la lectura de PDF en un proveedor y el tipo de conexión quedó
  en el repositorio. Pasaron las 30 pruebas de arquitectura y se repitieron
  las seis de integración de requisitos.
- Pasaron 784 pruebas de backend, 219 de frontend y 8 de servidor. TypeScript
  de aplicación y E2E, lint del frontend modificado y `git diff --check`
  sin errores.
- Playwright aprobó cuatro recorridos con API real para HU-20, HU-38,
  HU-44 y HU-45. Se repitió HU-45 tras separar el proveedor. Se comprobó
  la entrega a 360 px, la descarga, la nota y el comentario tras recargar.

## Archivos de la historia

### Persistencia y API

- [backend/migraciones/0058-trabajosCurso.sql](../../../../../backend/migraciones/0058-trabajosCurso.sql)
- [backend/src/app.ts](../../../../../backend/src/app.ts)
- [backend/src/controllers/cursos/trabajosController.ts](../../../../../backend/src/controllers/cursos/trabajosController.ts)
- [backend/src/dto/cursos/trabajoDto.ts](../../../../../backend/src/dto/cursos/trabajoDto.ts)
- [backend/src/entities/cursos/requisitosCurso.ts](../../../../../backend/src/entities/cursos/requisitosCurso.ts)
- [backend/src/plugins/permisos.ts](../../../../../backend/src/plugins/permisos.ts)
- [backend/src/providers/cursos/trabajoPdf.ts](../../../../../backend/src/providers/cursos/trabajoPdf.ts)
- [backend/src/repositories/cursos/requisitosCursoRepository.ts](../../../../../backend/src/repositories/cursos/requisitosCursoRepository.ts)
- [backend/src/repositories/cursos/trabajosRepository.ts](../../../../../backend/src/repositories/cursos/trabajosRepository.ts)
- [backend/src/routes/requisitosCurso.routes.ts](../../../../../backend/src/routes/requisitosCurso.routes.ts)
- [backend/src/routes/trabajos.routes.ts](../../../../../backend/src/routes/trabajos.routes.ts)
- [backend/src/services/certificados/certificadosService.ts](../../../../../backend/src/services/certificados/certificadosService.ts)
- [backend/src/services/cursos/trabajosService.ts](../../../../../backend/src/services/cursos/trabajosService.ts)

### Interfaz

- [frontend/src/paginas/cursos/ConfiguracionRequisitosPagina.tsx](../../../../../frontend/src/paginas/cursos/ConfiguracionRequisitosPagina.tsx)
- [frontend/src/paginas/cursos/DetalleCursoPagina.tsx](../../../../../frontend/src/paginas/cursos/DetalleCursoPagina.tsx)
- [frontend/src/paginas/cursos/TrabajoFinal.tsx](../../../../../frontend/src/paginas/cursos/TrabajoFinal.tsx)
- [frontend/src/servicios/cursos.ts](../../../../../frontend/src/servicios/cursos.ts)
- [frontend/src/servicios/requisitosCurso.ts](../../../../../frontend/src/servicios/requisitosCurso.ts)
- [frontend/src/servicios/trabajos.ts](../../../../../frontend/src/servicios/trabajos.ts)

### Pruebas

- [backend/test/integracion/requisitosCurso.test.ts](../../../../../backend/test/integracion/requisitosCurso.test.ts)
- [e2e/prb/real/trabajos.spec.ts](../../../../../e2e/prb/real/trabajos.spec.ts)
- [frontend/src/paginas/cursos/TrabajoFinal.test.tsx](../../../../../frontend/src/paginas/cursos/TrabajoFinal.test.tsx)

### Documentación

- [docs/API.md](../../../../../docs/API.md)
- [docs/esp/sprints/aprendizaje/AGENTS.md](../../../../../docs/esp/sprints/aprendizaje/AGENTS.md)
- [docs/esp/sprints/aprendizaje/hu-45/SPEC.md](../../../../../docs/esp/sprints/aprendizaje/hu-45/SPEC.md)
- [docs/esp/sprints/aprendizaje/hu-45/plan.md](../../../../../docs/esp/sprints/aprendizaje/hu-45/plan.md)
- [docs/esp/sprints/aprendizaje/hu-45/todo.md](../../../../../docs/esp/sprints/aprendizaje/hu-45/todo.md)
- [docs/esp/sprints/aprendizaje/sprint.yml](../../../../../docs/esp/sprints/aprendizaje/sprint.yml)
