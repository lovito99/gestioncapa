# Seguimiento HU-15

- [x] Migración, permisos y gestión administrativa.
- [x] Filtros, precio cero y compatibilidad en ambos catálogos.
- [x] Interfaz, demo y documentación de API.
- [x] Pruebas y tipos.
- [ ] Aplicar la migración 0055 en el entorno de destino.
- [ ] Ejecutar el build manual.

## Verificación local

- PostgreSQL y Redis aislados. Migración desde 0054 con una categoría personalizada,
  conservación del curso y repetición sin migraciones pendientes.
- Integración con permisos, asignación de varias etiquetas, filtros combinados,
  reversión por etiquetas inválidas, cambios de costo, historial y solicitudes simultáneas.
- Playwright con API real y demo. Creación, publicación, filtrado móvil, recarga,
  bloqueo de eliminación, reasignación, portadas y regresión de pago previo.
- Pruebas de backend, frontend y servidor. Tipos de aplicación y E2E.

## Archivos de la historia

### Persistencia y API

- [backend/migraciones/0055-categoriasEtiquetas.sql](../../../../../backend/migraciones/0055-categoriasEtiquetas.sql)
- [backend/src/controllers/cursos/cursosController.ts](../../../../../backend/src/controllers/cursos/cursosController.ts)
- [backend/src/dto/cursos/cursoDto.ts](../../../../../backend/src/dto/cursos/cursoDto.ts)
- [backend/src/entities/cursos/curso.ts](../../../../../backend/src/entities/cursos/curso.ts)
- [backend/src/plugins/permisos.ts](../../../../../backend/src/plugins/permisos.ts)
- [backend/src/repositories/cursos/clasificacionRepository.ts](../../../../../backend/src/repositories/cursos/clasificacionRepository.ts)
- [backend/src/repositories/cursos/cursosRepository.ts](../../../../../backend/src/repositories/cursos/cursosRepository.ts)
- [backend/src/routes/cursos.routes.ts](../../../../../backend/src/routes/cursos.routes.ts)
- [backend/src/services/cursos/cursosService.ts](../../../../../backend/src/services/cursos/cursosService.ts)

### Interfaz y demostración

- [frontend/src/mocks/cursos.ts](../../../../../frontend/src/mocks/cursos.ts)
- [frontend/src/mocks/cursosDemo.test.ts](../../../../../frontend/src/mocks/cursosDemo.test.ts)
- [frontend/src/paginas/cursos/ClasificacionCurso.tsx](../../../../../frontend/src/paginas/cursos/ClasificacionCurso.tsx)
- [frontend/src/paginas/cursos/CursoFormPagina.tsx](../../../../../frontend/src/paginas/cursos/CursoFormPagina.tsx)
- [frontend/src/paginas/cursos/CursosPagina.tsx](../../../../../frontend/src/paginas/cursos/CursosPagina.tsx)
- [frontend/src/servicios/cursos.ts](../../../../../frontend/src/servicios/cursos.ts)

### Pruebas de integración y navegador

- [backend/test/integracion/catalogo.test.ts](../../../../../backend/test/integracion/catalogo.test.ts)
- [e2e/prb/real/clasificacion.spec.ts](../../../../../e2e/prb/real/clasificacion.spec.ts)

### Documentación

- [docs/API.md](../../../../../docs/API.md)
- [docs/enfoqueCppp.md](../../../../../docs/enfoqueCppp.md)
- [docs/esp/catalogo.md](../../../../../docs/esp/catalogo.md)
- [docs/esp/sprints/catalogo/AGENTS.md](../../../../../docs/esp/sprints/catalogo/AGENTS.md)
- [docs/esp/sprints/catalogo/hu-15/SPEC.md](../../../../../docs/esp/sprints/catalogo/hu-15/SPEC.md)
- [docs/esp/sprints/catalogo/hu-15/plan.md](../../../../../docs/esp/sprints/catalogo/hu-15/plan.md)
- [docs/esp/sprints/catalogo/hu-15/todo.md](../../../../../docs/esp/sprints/catalogo/hu-15/todo.md)
- [docs/esp/sprints/catalogo/sprint.yml](../../../../../docs/esp/sprints/catalogo/sprint.yml)
