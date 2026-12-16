# Seguimiento HU-27

- [x] Buscar por nombre, correo o DNI exacto, filtrar por rol y paginar.
- [x] Comprobar 403 para instructores y agremiados y evitar devolver el DNI completo en el listado.
- [x] Distinguir los seis resultados del padrón de HU-33 del estado de la cuenta.
- [x] Mostrar ayuda sin resultados y conservar el DNI en ediciones sin reemplazo.
- [x] Conservar los filtros y ajustar la página al editar la última coincidencia.
- [x] Verificar API, interfaz, modo demo, tipos y documentación.
- [ ] Ejecutar el build manual.

## Verificación local

La prueba inicial mostró que el listado exponía el DNI completo, carecía de
habilitación y no filtraba por rol. Tras el cambio pasaron las pruebas del
proyecto y de integración con PostgreSQL y Redis aislados, los tipos y el lint
de los archivos del frontend modificados.

Playwright verificó el flujo de Usuarios con la API real y el modo demo.
Una comprobación adicional de escritorio con 21 cuentas ficticias mostró 20
resultados en la primera página y uno en la segunda. Al cambiar el término, la
lista volvió a la primera página.

La prueba de regresión con respuestas simuladas reprodujo «Página 2 de 1»
al cambiar el nombre del único resultado de la segunda página. Tras el ajuste
se muestran las 20 coincidencias de la primera página y se conserva el filtro.

No se requiere migración. Para validar las habilitaciones reales se necesita
una carga vigente del padrón oficial del CPPP.

## Archivos de la historia

### Backend

- [backend/src/dto/usuarios/usuarioDto.ts](../../../../../backend/src/dto/usuarios/usuarioDto.ts)
- [backend/src/entities/cursos/afiliacion.ts](../../../../../backend/src/entities/cursos/afiliacion.ts)
- [backend/src/repositories/cursos/inscripcionesRepository.ts](../../../../../backend/src/repositories/cursos/inscripcionesRepository.ts)
- [backend/src/repositories/cursos/padron.ts](../../../../../backend/src/repositories/cursos/padron.ts)
- [backend/src/repositories/usuarios/usuariosRepository.ts](../../../../../backend/src/repositories/usuarios/usuariosRepository.ts)
- [backend/src/services/cursos/inscripcionService.ts](../../../../../backend/src/services/cursos/inscripcionService.ts)
- [backend/src/services/usuarios/usuariosService.ts](../../../../../backend/src/services/usuarios/usuariosService.ts)

### Frontend

- [frontend/src/mocks/usuarios.ts](../../../../../frontend/src/mocks/usuarios.ts)
- [frontend/src/paginas/admin/UsuariosPagina.tsx](../../../../../frontend/src/paginas/admin/UsuariosPagina.tsx)

### Pruebas

- [backend/test/integracion/usuariosCppp.test.ts](../../../../../backend/test/integracion/usuariosCppp.test.ts)
- [backend/test/usuariosService.test.ts](../../../../../backend/test/usuariosService.test.ts)
- [e2e/ayud/usuarios.ts](../../../../../e2e/ayud/usuarios.ts)
- [e2e/prb/demo/usuariosCppp.spec.ts](../../../../../e2e/prb/demo/usuariosCppp.spec.ts)
- [e2e/prb/real/usuariosCppp.spec.ts](../../../../../e2e/prb/real/usuariosCppp.spec.ts)

### Documentación

- [docs/API.md](../../../../API.md)
- [docs/esp/contratoSprint5Frontend.md](../../../contratoSprint5Frontend.md)
- [docs/esp/sprints/acceso/hu-27/SPEC.md](SPEC.md)
- [docs/esp/sprints/acceso/hu-27/plan.md](plan.md)
- [docs/esp/sprints/acceso/sprint.yml](../sprint.yml)
