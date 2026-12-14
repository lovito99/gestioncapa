# Seguimiento de HU-33

- [x] Verificación y registro transaccional.
- [x] Revisión administrativa y pruebas de concurrencia.
- [x] Estados de la interfaz, tipos y regresión.
- [ ] Validar la fuente oficial T-22 y la decisión NR-14 con el CPPP.
- [ ] Aplicar 0053 en destino y ejecutar el build manual.

## Comprobaciones locales

- Antes del cambio, los casos de rechazo y falta de respuesta generaban
  una reserva de pago con la opción de externos desactivada. Ambos casos se
  reprodujeron en el servicio. Al invertir la condición de admisión externa
  en una copia, fallaron las dos pruebas que distinguen ambas políticas.
- El bloqueo de lectura del padrón en PostgreSQL produjo una solicitud
  pendiente. Dos altas concurrentes dejaron una sola solicitud y dos
  revisiones simultáneas generaron una sola obligación de pago.
- El flujo real de HU-16 conservó la reserva por pago previo. En el recorrido
  local de HU-33 se comprobó la persistencia a 360 px, un reintento durante
  la indisponibilidad, la revisión a 1440 px y el acceso posterior del titular.
  Se usaron PostgreSQL y Redis temporales con identidades de prueba.
- En la prueba de recuperación de cobro se resolvió el cargador de TypeScript
  desde el workspace del backend para que el proceso hijo encuentre `tsx`.
- Con HU-43 habilitada solo en el entorno temporal, el recorrido de un DNI
  ausente exigió confirmar el precio general tras la revisión. Los recorridos
  de HU-33 usaron guiones locales temporales. Las pruebas de servicio,
  integración y componentes quedan en el repositorio.
- Pasaron los tipos del backend, frontend y E2E, las 733 pruebas del backend,
  202 del frontend, 8 de su servidor y 528 de integración. También pasaron
  el lint de los archivos de interfaz modificados y `git diff --check`.

## Archivos de la historia

| Área | Archivos |
| --- | --- |
| Persistencia | `backend/migraciones/0053-verificacionesInscripcion.sql`, `backend/src/repositories/cursos/inscripcionesRepository.ts` y `verificacionesRepository.ts` |
| API y reglas | En `backend/src/`, `controllers/cursos/cursosController.ts`, `dto/cursos/cursoDto.ts`, `entities/cursos/curso.ts`, `plugins/permisos.ts`, `services/cursos/cursosService.ts` e `inscripcionService.ts` |
| Interfaz | En `frontend/src/`, `servicios/cursos.ts` y en `paginas/cursos/`, `DetalleCursoPagina.tsx`, `ConfirmarInscripcion.tsx`, `VerificacionesCurso.tsx` y `VerificacionInscripcion.test.tsx` |
| Pruebas del padrón | `backend/test/inscripcionService.test.ts`, `backend/test/integracion/precioGeneral.test.ts`, `backend/test/integracion/padronPrueba.ts` y `backend/src/scripts/e2e.ts` |
| Datos de regresión | En `backend/test/integracion/`, suites `catalogo`, `certificadosAprobacion`, `cobroCurso`, `convocatorias`, `correoPago`, `modalidadSesion`, `requisitosCurso`, `sesionesCurso`, `transferenciasHttp` y `voucherPago`, todas con extensión `.test.ts` |
| Documentación | `README.md`, `docs/API.md`, `docs/enfoqueCppp.md`, `docs/esp/inscripcionCurso.md` y los cinco documentos del sprint provisional de inscripciones |
