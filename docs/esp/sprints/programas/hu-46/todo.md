# Seguimiento HU-46

- [x] Reglas, alta y permisos por API.
- [x] Emisión concurrente, vigencia y PDF con QR propio.
- [x] Administración y consulta por el titular en la interfaz con API real.
- [x] Comprobaciones locales y documentación.
- [ ] Aplicar la migración 0059 en destino con `npm run bd:migrate`.
- [ ] Ejecutar el build manual.
- [ ] Confirmar los umbrales, la denominación y la asignación del sprint con el CPPP.

## Verificaciones locales

- Las pruebas iniciales de integración devolvieron 404 en las rutas nuevas.
  La prueba del documento en la interfaz detectó que faltaba la denominación.
  Tras implementar los flujos pasaron ambas comprobaciones.
- PostgreSQL y Redis aislados. Migración desde 0058 y repetición sin pendientes.
  Pasaron 583 pruebas de integración, incluidas la emisión simultánea, el
  aniversario del 29 de febrero, el pago retenido y la anulación.
- Pasaron las 796 pruebas de backend, 220 de frontend y 8 del servidor.
  TypeScript de aplicación y E2E, lint de la interfaz modificada y revisión
  de espacios con Git sin errores.
- Chromium con API real aprobó cinco recorridos de HU-19, HU-20, HU-38,
  HU-44 y HU-46. Se descargó el PDF a 360 px, se extrajo su texto y se
  decodificó el QR. Su URL coincidió con el código impreso.
- La revisión de HU-34 confirmó que las horas se cuentan una sola vez aunque
  los cursos pertenezcan a dos programas. Una prueba adicional detectó que
  un alta posterior a una corrección podía recuperar un nombre anterior.
  Se priorizó el nombre de la emisión más reciente sin alterar la fecha de
  aprobación. Se repitieron las 8 pruebas de aprobación, las 7 de la interfaz
  de certificados, los tipos y el recorrido de HU-46 con éxito.

## Archivos de la historia

### Persistencia y API

- [backend/migraciones/0059-programas.sql](../../../../../backend/migraciones/0059-programas.sql)
- [backend/src/controllers/certificados/certificadosController.ts](../../../../../backend/src/controllers/certificados/certificadosController.ts)
- [backend/src/dto/certificados/certificadoDto.ts](../../../../../backend/src/dto/certificados/certificadoDto.ts)
- [backend/src/entities/certificados/certificado.ts](../../../../../backend/src/entities/certificados/certificado.ts)
- [backend/src/plugins/permisos.ts](../../../../../backend/src/plugins/permisos.ts)
- [backend/src/providers/certificados/constanciaPdf.ts](../../../../../backend/src/providers/certificados/constanciaPdf.ts)
- [backend/src/repositories/certificados/programasRepository.ts](../../../../../backend/src/repositories/certificados/programasRepository.ts)
- [backend/src/routes/certificados.routes.ts](../../../../../backend/src/routes/certificados.routes.ts)
- [backend/src/services/certificados/certificadosService.ts](../../../../../backend/src/services/certificados/certificadosService.ts)

### Interfaz

- [frontend/src/paginas/certificados/CertificadoPagina.tsx](../../../../../frontend/src/paginas/certificados/CertificadoPagina.tsx)
- [frontend/src/paginas/certificados/MisCertificadosPagina.tsx](../../../../../frontend/src/paginas/certificados/MisCertificadosPagina.tsx)
- [frontend/src/paginas/certificados/VerificarCertificadoPagina.tsx](../../../../../frontend/src/paginas/certificados/VerificarCertificadoPagina.tsx)
- [frontend/src/paginas/cursos/cierre/CertificadosAdminPagina.tsx](../../../../../frontend/src/paginas/cursos/cierre/CertificadosAdminPagina.tsx)
- [frontend/src/paginas/cursos/cierre/ProgramasAdmin.tsx](../../../../../frontend/src/paginas/cursos/cierre/ProgramasAdmin.tsx)
- [frontend/src/servicios/certificados.ts](../../../../../frontend/src/servicios/certificados.ts)

### Pruebas

- [backend/test/integracion/certificadosAprobacion.test.ts](../../../../../backend/test/integracion/certificadosAprobacion.test.ts)
- [e2e/prb/real/programas.spec.ts](../../../../../e2e/prb/real/programas.spec.ts)
- [frontend/src/paginas/certificados/certificadosColegiado.test.tsx](../../../../../frontend/src/paginas/certificados/certificadosColegiado.test.tsx)

### Documentación

- [docs/API.md](../../../../../docs/API.md)
- [docs/esp/sprints/programas/AGENTS.md](../../../../../docs/esp/sprints/programas/AGENTS.md)
- [docs/esp/sprints/programas/hu-46/SPEC.md](../../../../../docs/esp/sprints/programas/hu-46/SPEC.md)
- [docs/esp/sprints/programas/hu-46/plan.md](../../../../../docs/esp/sprints/programas/hu-46/plan.md)
- [docs/esp/sprints/programas/hu-46/todo.md](../../../../../docs/esp/sprints/programas/hu-46/todo.md)
- [docs/esp/sprints/programas/sprint.yml](../../../../../docs/esp/sprints/programas/sprint.yml)
