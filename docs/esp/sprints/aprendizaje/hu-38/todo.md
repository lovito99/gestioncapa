# Seguimiento HU-38

- [x] Configuración administrativa y compatibilidad de HU-44.
- [x] Inscripción condicionada, ciclos y concurrencia.
- [x] Interfaz y demo.
- [x] Pruebas y documentación.
- [ ] Coordinar la actualización del backend con la migración 0057 en destino
  mediante `npm run bd:migrate`. La versión anterior usa la columna trasladada.
- [ ] Ejecutar el build manual.

## Verificación local

- Los casos nuevos fallaron inicialmente por las rutas ausentes y por la
  acción de inscripción disponible con un previo pendiente. Pasaron tras
  implementar el flujo en la API, la interfaz y MSW.
- PostgreSQL y Redis aislados. La migración desde 0056 conservó el vínculo
  de prueba, el porcentaje del 89 % y la exigencia de documentos. Una
  segunda ejecución confirmó que la base estaba al día.
- Pasaron 566 pruebas de integración. Se repitieron las cuatro de requisitos
  al ampliar la cobertura de borradores y ciclos entre administrador e
  instructor. También se probaron cambios simultáneos, acceso por rol,
  inscripciones existentes y finalización por titular.
- Pasaron 768 pruebas de backend, 217 de frontend y 8 del servidor. Se
  verificaron TypeScript de aplicación y E2E, y lint del frontend modificado.
- Playwright con API real aprobó cuatro recorridos, incluido el de HU-38
  a 360 px con guardado, recarga, ciclo, bloqueo y posterior inscripción.
  Se corrigió una clave de React repetida y se verificó en la segunda
  ejecución. En demo pasaron seis casos de inscripción, avisos y pagos.

## Archivos de la historia

### Persistencia y API

- [backend/migraciones/0057-previosCurso.sql](../../../../../backend/migraciones/0057-previosCurso.sql)
- [backend/src/plugins/permisos.ts](../../../../../backend/src/plugins/permisos.ts)
- [backend/src/repositories/cursos/inscripcionesRepository.ts](../../../../../backend/src/repositories/cursos/inscripcionesRepository.ts)
- [backend/src/repositories/cursos/previosCursoRepository.ts](../../../../../backend/src/repositories/cursos/previosCursoRepository.ts)
- [backend/src/repositories/cursos/requisitosCursoRepository.ts](../../../../../backend/src/repositories/cursos/requisitosCursoRepository.ts)
- [backend/src/routes/requisitosCurso.routes.ts](../../../../../backend/src/routes/requisitosCurso.routes.ts)

### Interfaz y demo

- [frontend/src/mocks/cursos.ts](../../../../../frontend/src/mocks/cursos.ts)
- [frontend/src/paginas/cursos/AvanceRequisitos.tsx](../../../../../frontend/src/paginas/cursos/AvanceRequisitos.tsx)
- [frontend/src/paginas/cursos/ConfiguracionRequisitosPagina.tsx](../../../../../frontend/src/paginas/cursos/ConfiguracionRequisitosPagina.tsx)
- [frontend/src/paginas/cursos/CursoPrevio.tsx](../../../../../frontend/src/paginas/cursos/CursoPrevio.tsx)
- [frontend/src/paginas/cursos/DetalleCursoPagina.tsx](../../../../../frontend/src/paginas/cursos/DetalleCursoPagina.tsx)
- [frontend/src/servicios/requisitosCurso.ts](../../../../../frontend/src/servicios/requisitosCurso.ts)

### Pruebas

- [backend/test/integracion/requisitosCurso.test.ts](../../../../../backend/test/integracion/requisitosCurso.test.ts)
- [e2e/prb/real/requisitosCurso.spec.ts](../../../../../e2e/prb/real/requisitosCurso.spec.ts)
- [frontend/src/mocks/sesionesCurso.test.ts](../../../../../frontend/src/mocks/sesionesCurso.test.ts)
- [frontend/src/paginas/cursos/VerificacionInscripcion.test.tsx](../../../../../frontend/src/paginas/cursos/VerificacionInscripcion.test.tsx)

### Documentación

- [docs/API.md](../../../../../docs/API.md)
- [docs/esp/sprints/aprendizaje/AGENTS.md](../../../../../docs/esp/sprints/aprendizaje/AGENTS.md)
- [docs/esp/sprints/aprendizaje/hu-38/SPEC.md](../../../../../docs/esp/sprints/aprendizaje/hu-38/SPEC.md)
- [docs/esp/sprints/aprendizaje/hu-38/plan.md](../../../../../docs/esp/sprints/aprendizaje/hu-38/plan.md)
- [docs/esp/sprints/aprendizaje/hu-38/todo.md](../../../../../docs/esp/sprints/aprendizaje/hu-38/todo.md)
- [docs/esp/sprints/aprendizaje/sprint.yml](../../../../../docs/esp/sprints/aprendizaje/sprint.yml)
