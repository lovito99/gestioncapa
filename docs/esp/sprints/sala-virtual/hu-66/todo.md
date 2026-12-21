# Seguimiento de HU-66

- [x] Validar el fin de la sesión, la asignación, la inscripción y el plazo de acceso.
- [x] Verificar YouTube, validar el formato de Drive y recordar los permisos.
- [x] Publicar con aviso único y auditar publicación, reemplazo y retiro.
- [x] Integrar el curso, Mis clases, Sesiones, Grabaciones y los avisos de HU-31.
- [x] Comprobar la navegación y que la consulta no genere asistencia.
- [ ] Aplicar `0070-grabacionesSesion.sql` en destino y comprobar `youtubeClaveApi`.
- [ ] Revisar si el entorno anterior fijaba `VITE_GRABACIONES=false`.
- [ ] Comprobar CI, ejecutar el build manual y validar con videos y permisos reales.

## Verificación local

Pasaron 958 pruebas de backend, 277 de frontend y 8 del servidor web.
Se verificaron los tipos de ambos espacios de trabajo y de E2E, también
con dependencias limpias en Node 24. Oxlint revisó los archivos TypeScript
modificados. Se comprobó el formato con `git diff --check`.

Con PostgreSQL y Redis aislados pasaron 716 pruebas de integración.
Tras incluir el curso en Mis clases, se repitieron con éxito las 21 pruebas
de grabaciones, QR y sesiones de curso.
Los casos de HU-66 incluyen publicación concurrente, permisos por sesión,
enlaces inválidos, errores de proveedor, revisión de metadatos, avisos,
auditoría y vencimiento al final de mes. La simulación también comprueba
un cierre en el que Lima y UTC tienen fechas diferentes.

Playwright cubrió Grabaciones y Mis cursos en escritorio y móvil con la
simulación. Contra la API real se probó la publicación de Drive, el aviso
al inscrito, la apertura en otra pestaña a 360 px y el retiro del enlace.
Se simularon la consulta a YouTube y las páginas externas. El tamaño móvil
corresponde a un navegador emulado.
