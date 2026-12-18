# Instrucciones del sprint Asistencia presencial

Aplica las [instrucciones del proyecto](../../../../AGENTS.md) y consulta
el [manifiesto](sprint.yml) para ubicar la historia. La agrupación es
provisional y conserva el número sin asignar hasta confirmación del equipo.

## HU-39

- Revisa la [especificación](hu-39/SPEC.md), el [plan](hu-39/plan.md) y el
  [seguimiento](hu-39/todo.md). Implementa después de la aprobación.
- Verifica por sesión quién puede registrar, qué se muestra del DNI y cómo se
  evita el duplicado entre puertas y el QR rotatorio. Conserva las reglas de
  asistencia virtual, cobro e inscripción.
- Registra evidencia de pruebas en rojo y verde. Las pruebas nuevas quedan
  locales. Aplica las referencias de calidad y seguridad del proyecto. El
  usuario ejecuta build, commits y publicación.

## HU-08 · Verificación de atomicidad y cobertura

- Consulta [SPEC.md](hu-08/SPEC.md), [plan.md](hu-08/plan.md) y
  [todo.md](hu-08/todo.md). No implementes hasta la aprobación expresa de
  especificación y plan. La confirmación del alcance de cobertura no es esa aprobación.
- El alcance confirmado incluye todo el módulo actual, también puerta,
  credenciales y PDF de HU-39. Conserva el mínimo de 60 % en líneas, ramas y funciones.
- No edites las pruebas locales excluidas de Git ni sus exclusiones. El usuario
  autorizó pruebas nuevas versionables para esta tarea como excepción a la regla
  local de HU-39; esta autorización no aprueba aún la implementación del plan.
- No ejecutes integración o cobertura sin autorización para los efectos de sus
  hooks sobre PostgreSQL y Redis aislados, incluidas migraciones y seeds.

## HU-62

Consulta la [especificación](hu-62/SPEC.md), el [plan](hu-62/plan.md) y el
[seguimiento](hu-62/todo.md). Conserva la evidencia automática de QR, puerta y sala.
Comprueba los porcentajes junto con las justificaciones de HU-65.

## HU-63

Consulta la [especificación](hu-63/SPEC.md), el [plan](hu-63/plan.md) y el
[seguimiento](hu-63/todo.md). Usa datos sintéticos para abrir ambos formatos
y compara los porcentajes con los requisitos del curso y la HU-62.
