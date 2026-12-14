# Instrucciones del sprint Acceso

Aplica las [instrucciones del proyecto](../../../../AGENTS.md) y consulta
el [manifiesto](sprint.yml). El nombre del sprint es provisional y su número
queda pendiente de asignación.

## HU-41

- Consulta la [especificación](hu-41/SPEC.md), el [plan](hu-41/plan.md) y el
  [seguimiento](hu-41/todo.md). Espera la aprobación antes de implementar.
- Comprueba el rol desde la cuenta local y aplica la revocación de HU-02.
  Mantén fuera de las trazas el DNI y los datos del intercambio con Google.
- Registra evidencia roja y verde. Las pruebas nuevas quedan locales.
  El usuario ejecuta los builds y las operaciones Git.

## HU-57

- Consulta [SPEC.md](hu-57/SPEC.md), [plan.md](hu-57/plan.md) y
  [todo.md](hu-57/todo.md). Espera aprobación expresa antes de implementar.
  La aprobación «implementa» está registrada; integración y E2E quedan manuales
  por decisión del usuario. El borrador aún no tiene aprobación institucional.
- El alcance confirmado bloquea funciones privadas de AGREMIADO e INSTRUCTOR,
  también con sesiones abiertas, hasta aceptar la versión vigente. Conserva
  lectura pública de textos, comprobación de sesión, aceptación propia y logout.
- Conserva el borrador generado solicitado como propuesta pendiente de revisión.
  No lo presentes como texto aprobado ni uses una URL histórica como prueba de
  aceptación de textos nuevos. CPPP debe aprobar el texto exacto antes de publicarlo.
- Mantén intactos HU-41 y sus archivos locales ignorados. Su regla de pruebas
  locales pertenece a HU-41; no extiendas esa excepción por inferencia a HU-57.
- No confundas este consentimiento con condiciones de inscripción o aviso de
  grabación. No derives nuevos roles de la etiqueta «docente externo».
- Migraciones, fixtures y servicios aislados requieren autorización de ejecución;
  el usuario conserva builds, Git y publicación manuales.
## HU-28

- Consulta [especificación](hu-28/SPEC.md), [plan](hu-28/plan.md) y
  [seguimiento](hu-28/todo.md). Usa cuentas de prueba y entrega SMTP local.
- Protege los enlaces de cuenta y conserva la compatibilidad de la sesión y
  el acceso de Google.

## HU-12

- Consulta [especificación](hu-12/SPEC.md), [plan](hu-12/plan.md) y
  [seguimiento](hu-12/todo.md). Comprueba los roles tanto en la API como en
  el navegador y usa la zona horaria de Lima.
