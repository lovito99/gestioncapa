# Cómo pedir una tarea en GestionCapa

Copia una petición de la tabla en el chat de Codex y sustituye lo que esté entre corchetes. El signo `$` identifica la skill en el chat. Estas instrucciones no son comandos de terminal.

## Plantilla general

Si no sabes cuál elegir, deja que Codex seleccione las skills según la tarea. Puedes omitir las líneas que no necesites.

```text
Usa $using-agent-skills para elegir las skills adecuadas.
Quiero [acción y resultado esperado] en [módulo, ruta o historia].
Actualmente [qué ocurre, mensaje de error o contexto].
Limita el trabajo a [alcance y exclusiones].
Considera la tarea terminada cuando [criterio comprobable].
Verifica [casos o pruebas] y dime qué queda pendiente.
Respeta AGENTS.md y las instrucciones del sprint si corresponde.
Deja el build y las operaciones de escritura de Git para mí.
Entrega Summary y Description en español.
```

## Lista única de skills y ejemplos

Inventario de esta sesión del 14 de diciembre de 2026. Las 2 skills del proyecto viven en `.agents/skills/`. Las otras 49 dependen del perfil de usuario, del sistema o de los plugins disponibles. Algunas tareas requieren una conexión activa o un archivo de entrada.

| N.º | Origen | Tarea para copiar en el chat |
| ---: | --- | --- |
| 1 | Proyecto | `Usa $archify para crear un diagrama HTML del registro de asistencia, desde la pantalla hasta PostgreSQL. Verifica el flujo en el código.` |
| 2 | Proyecto | `Usa $versionado-git para revisar los cambios de [historia], recomendar una versión según VERSIONING.md y preparar Summary y Description sin modificar Git.` |
| 3 | Usuario | `Usa $using-agent-skills para elegir y aplicar las skills necesarias para [tarea].` |
| 4 | Usuario | `Usa $interview-me para definir quién puede anular una inscripción. Hazme una pregunta a la vez.` |
| 5 | Usuario | `Usa $idea-refine para proponer tres formas de gestionar una lista de espera y recomendar una según el esfuerzo y la experiencia del alumno.` |
| 6 | Usuario | `Usa $context-engineering para localizar la documentación, las rutas y las pruebas de [historia]. Resume qué archivos tendría que revisar.` |
| 7 | Usuario | `Usa $spec-driven-development para redactar el SPEC.md de [historia] con reglas de negocio, casos límite y criterios de aceptación. Aún no implementes código.` |
| 8 | Usuario | `Usa $constraint-driven-development para acordar y documentar requisitos medibles de rendimiento, accesibilidad y cobertura para [módulo].` |
| 9 | Usuario | `Usa $planning-and-task-breakdown para convertir el SPEC.md de [historia] en plan.md y todo.md con dependencias y verificaciones por tarea.` |
| 10 | Usuario | `Usa $source-driven-development para contrastar [decisión técnica] con la documentación oficial de la versión instalada. Cita las fuentes.` |
| 11 | Usuario | `Usa $doubt-driven-development para cuestionar los supuestos de [propuesta] y señalar qué evidencia falta antes de implementarla.` |
| 12 | Usuario | `Usa $incremental-implementation para implementar [historia] en pasos pequeños y verificar cada paso antes de continuar.` |
| 13 | Usuario | `Usa $api-and-interface-design para diseñar el endpoint de consulta de asistencia. Define permisos, parámetros, respuestas y errores con ejemplos.` |
| 14 | Usuario | `Usa $frontend-ui-engineering para adaptar [pantalla] a móvil y escritorio, con navegación por teclado y estados de carga, error y lista vacía.` |
| 15 | Usuario | `Usa $solid-principles para revisar las responsabilidades de [servicio] y proponer cambios concretos sin alterar su contrato público.` |
| 16 | Usuario | `Usa $test-driven-development para corregir [fallo]. Escribe primero una prueba que lo reproduzca, aplica la corrección mínima y vuelve a probar.` |
| 17 | Usuario | `Usa $testing-best-practices para revisar las pruebas de [módulo] y añadir los casos límite que faltan sin duplicar cobertura.` |
| 18 | Usuario | `Usa $browser-testing-with-devtools para probar [flujo] en el navegador a 390 y 1440 píxeles de ancho. Registra errores de consola y solicitudes fallidas.` |
| 19 | Usuario | `Usa $debugging-and-error-recovery para investigar por qué npm run db:migrate devuelve Missing script en backend. Comprueba los scripts y dime el comando correcto sin ejecutar migraciones.` |
| 20 | Usuario | `Usa $code-review-and-quality para revisar los cambios de [historia] sin editar archivos. Ordena los hallazgos por gravedad e indica archivo, línea e impacto.` |
| 21 | Usuario | `Usa $code-simplification para simplificar [función] conservando su comportamiento y comprobarlo con las pruebas existentes.` |
| 22 | Usuario | `Usa $security-and-hardening para reforzar la validación de [formulario] en el backend y añadir pruebas de entradas inválidas y permisos.` |
| 23 | Usuario | `Usa $performance-optimization para medir la carga de [pantalla], identificar el cuello de botella y comparar los tiempos antes y después de optimizar.` |
| 24 | Usuario | `Usa $observability-and-instrumentation para registrar la duración y los errores de [operación] sin guardar datos personales ni credenciales.` |
| 25 | Usuario | `Usa $deprecation-and-migration para planificar el retiro de [API antigua] con compatibilidad temporal, validaciones y un plan de reversión.` |
| 26 | Usuario | `Usa $documentation-and-adrs para documentar en un ADR por qué elegimos [decisión], qué alternativas evaluamos y qué consecuencias tiene.` |
| 27 | Usuario | `Usa $git-workflow-and-versioning para sugerir cómo dividir los cambios locales en commits coherentes. Solo consulta Git y enumera los archivos de cada grupo.` |
| 28 | Usuario | `Usa $ci-cd-and-automation para preparar un flujo de integración continua con comprobación de tipos y pruebas unitarias. Deja el build manual.` |
| 29 | Usuario | `Usa $shipping-and-launch para preparar una lista de comprobaciones previas al despliegue de [versión] y un plan de reversión. No despliegues.` |
| 30 | Sistema | `Usa $imagegen para crear una ilustración horizontal de un aula virtual para la portada de [curso], sin texto ni logotipos.` |
| 31 | Sistema | `Usa $openai-docs para consultar la documentación oficial de Codex y explicar cómo configurar [función] con enlaces a las fuentes.` |
| 32 | Sistema | `Usa $skill-creator para crear una skill de proyecto que compruebe si cada historia tiene SPEC.md, plan.md y todo.md.` |
| 33 | Sistema | `Usa $skill-installer para listar las skills disponibles para instalar relacionadas con [tema] e indicar cuáles ya tengo.` |
| 34 | Plugin | `Usa $documents:documents para crear un informe Word de [sprint] a partir de [archivos], con objetivos, resultados y pendientes.` |
| 35 | Plugin | `Usa $pdf:pdf para revisar [archivo.pdf] página por página y localizar tablas cortadas o texto superpuesto.` |
| 36 | Plugin | `Usa $presentations:Presentations para crear una presentación de cinco diapositivas con los avances de [sprint] según [fuente].` |
| 37 | Plugin | `Usa $spreadsheets:Spreadsheets para crear un Excel de seguimiento de historias con responsable, estado, puntos y avance calculado.` |
| 38 | Plugin | `Usa $spreadsheets:excel-live-control para revisar las fórmulas de avance del libro abierto en Excel y señalar las celdas inconsistentes.` |
| 39 | Plugin | `Usa $template-creator:template-creator para convertir [informe de ejemplo] en una plantilla reutilizable de cierre de sprint.` |
| 40 | Plugin | `Usa $visualize:visualize para mostrar en el chat un gráfico interactivo de puntos completados por sprint con [datos].` |
| 41 | Plugin | `Usa $pages:write-page para crear en [espacio] una página con los acuerdos y pendientes de [reunión] a partir de [notas].` |
| 42 | Plugin | `Usa $pages:maintain-space para actualizar [página] con los resultados de [sprint] a partir de [evidencia] y conservar las decisiones vigentes.` |
| 43 | Plugin | `Usa $pages:organize-space para agrupar las páginas de [espacio] por sprint y mantener sus enlaces.` |
| 44 | Plugin | `Usa $pages:page-comments para responder en el hilo de [comentario] de [página] con los resultados verificados de [prueba].` |
| 45 | Plugin | `Usa $pages:manage-schedules para revisar las actualizaciones programadas de [página] y sugerir una frecuencia sin modificar la programación.` |
| 46 | Plugin | `Usa $plugin-management:plugin-management para revisar qué plugins permiten trabajar con [servicio] y qué permisos requieren.` |
| 47 | Plugin | `Usa $sites:sites para crear un sitio de demostración del catálogo de cursos con datos ficticios y dejarlo en borrador.` |
| 48 | Plugin | `Usa $sites:sites-remix para crear una variante de [sitio de Sites] orientada a docentes y conservar el original.` |
| 49 | Plugin | `Usa $work-pets:pets para mostrar mis mascotas de ChatGPT Work e indicar cuál está activa.` |
| 50 | Plugin | `Usa $work-pets:create-pet para crear una mascota animada de ChatGPT Work con aspecto de búho bibliotecario.` |
| 51 | Plugin | `Usa $work-pets:update-pet para cambiar el nombre de mi mascota personalizada [nombre actual] a [nombre nuevo] y conservar sus animaciones.` |
