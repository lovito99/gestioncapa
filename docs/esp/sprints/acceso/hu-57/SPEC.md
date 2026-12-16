# HU-57 · Términos y consentimiento de datos personales

Estado: especificación y plan aprobados mediante «implementa»; implementación
preparada, pendiente de integración/E2E manuales y aprobación/publicación del texto.
Fecha: 14 de diciembre de 2026. Origen: reunión CPPP del 18/11/2026.
Sprint Acceso: agrupación provisional existente, número sin asignar. Jira: pendiente;
no reutilizar SCRUM-152 de HU-41. [Plan](plan.md) · [Tareas y evidencia](todo.md).

## Objetivo, actores y alcance

El colegiado o docente externo debe poder leer y aceptar los términos y el
tratamiento de datos al crear una cuenta con contraseña (HU-50) o Google (HU-41).
Cada aceptación debe acreditar el texto exacto, su versión y el instante del servidor
presentado en hora de Lima. Una versión nueva requiere otra decisión explícita.

El usuario confirmó bloquear funciones privadas de AGREMIADO e INSTRUCTOR mientras
la versión vigente esté pendiente, incluidas las sesiones abiertas. ADMIN queda
fuera de ese bloqueo. Las altas públicas actuales, incluidas las llamadas «docente»,
crean `agremiado`; HU-57 no concede el rol `instructor` ni cambia esa política.

Se incluyen lectura pública y enlaces desde pie y detalles público/privado del curso,
alta, evidencia persistida, renovación, guard de backend, UI y simulación MSW.
Se propone publicación operativa de versiones aprobadas sin pantalla administrativa.
Se excluyen redacción jurídica, gestor editorial, marketing/cookies, eliminación de
cuenta, cambio de roles, nuevas bases legales, consentimiento de grabación e
inscripción, y revisión general del tratamiento de datos de otros módulos.

## Confirmaciones, supuestos propuestos y preguntas

- Confirmado: alcance de bloqueo por rol y sesiones abiertas indicado arriba.
- El usuario indicó «continúa con algo generado»: se incorpora el
  [borrador legal](borradorLegal.md), revisión de trabajo `borrador-hu57-1`.
  Es contenido generado para revisión, no texto aprobado. Faltan completar los datos
  institucionales y referencia inequívoca de aprobación CPPP antes de publicarlo.
  No se sustituye esa aprobación por el aviso actual del sitio institucional.
- Propuesta a aprobar: un paquete publicado con dos textos identificados, términos
  y tratamiento de datos, y dos casillas explícitas inicialmente desmarcadas. Ambas
  se requieren para el alta y la renovación del paquete. La aprobación del CPPP debe
  delimitar finalidades necesarias; no incluir finalidades opcionales como condición
  obligatoria de acceso. Un cambio en cualquiera de los textos crea un paquete nuevo.
- Propuesta a aprobar: cuentas sin evidencia de HU-57, incluidas las históricas,
  deben aceptar el paquete vigente. No hacer backfill de aceptación con una URL o
  con el hecho de haber iniciado sesión; ADMIN no recibe aceptación implícita.
- Propuesta a aprobar: publicar nuevas versiones mediante comando operativo backend
  con artefacto aprobado y transacción PostgreSQL, ejecutado manualmente por operador
  autorizado. No se incorpora una API pública de edición ni una pantalla de gestión.
- CPPP debe identificar responsable, finalidades/bases aplicables, destinatarios y
  transferencias, conservación de datos/evidencia y canales/procedimiento de derechos
  y revocación. El diseño no fija plazos legales ni simula una revocación mediante logout.
- Confirmar si existen menores o tratamientos sensibles en el alcance del texto.
  Su ausencia no se presume ni se resuelve con una casilla genérica.
- El usuario aprobó SPEC/plan y eligió «Implementa; ejecutaré integración y E2E
  manualmente». No se ejecutan migraciones, seeds, servicios o publicación por el agente.

## Diagnóstico inicial, antes de implementar

HEAD local inspeccionado: `8e8526f`; árbol limpio al inicio, diff vacío.
Todas las rutas siguientes son relativas a la raíz del repositorio.

| Evidencia | Comportamiento actual y brecha |
| --- | --- |
| `backend/src/dto/auth/authDto.ts`, `frontend/src/lib/registro.ts` | `aceptaPrivacidad: true` ya es obligatorio en ambos lados; esquema estricto. Falta aceptación de términos y vincular el envío a una versión concreta. |
| `frontend/src/paginas/RegistroPagina.tsx`, `paginas/AccesoGooglePagina.tsx` | Formulario compartido en alta clásica y Google, casilla inicialmente sin marcar y aviso externo. No hay página legal propia ni renovación. |
| `backend/src/controllers/auth/authGoogleController.ts` | Valida la casilla con DTO y la retira antes de llamar al alta. Sesión Google existente o vinculada no vuelve a pasar por el formulario. Cubrir esas salidas, no solo `/registrar`. |
| `backend/src/repositories/auth/usuariosAuthRepository.ts` | `insertarDocente` crea usuario y `auditoriaRegistro` en la misma transacción de alta. `versionAviso` es una URL fija mutable, no una versión del contenido. |
| `backend/src/repositories/auth/identidadesGoogleRepository.ts` | Alta Google compone usuario, auditoría y vínculo dentro de `conTransaccion`. Preservar esa atomicidad y los conflictos de identidad. |
| `backend/migraciones/0011-registroDocente.sql` | Auditoría existente: `usuarioId`, true, `versionAviso`, `fecha timestamptz default now()`. Conserva instante absoluto; no guarda copia verificable del texto ni sucesivas aceptaciones. No editar la migración aplicada. |
| `backend/src/plugins/autorizacion.ts`, `permisos.ts` | Cada petición protegida relee cuenta activa y rol, valida JWT/revocación y límites. No consulta aceptación vigente. API directa puede eludir cualquier casilla de React si no se extiende este punto. |
| `frontend/src/auth/AuthContext.tsx`, `RutaProtegida.tsx`, `servicios/auth.ts` | Guard de UI por sesión/rol; `/auth/me` valida vigencia. La query tiene `staleTime: Infinity` y ante error puede conservar usuario anterior: no sirve por sí sola como control de renovación. |
| `frontend/src/lib/api.ts` | Solo el 401 de rutas no autenticadoras expira sesión. Un 403 legal debe distinguirse de `SIN_PERMISO`, sin bucles de logout. |
| `frontend/src/components/layout/PiePagina.tsx`, `lib/cppp.ts` | El pie ya enlaza un aviso externo; falta enlace explícito a términos. El aviso consultado habla de habilidad y trámites, sin identificar una versión para GestionCapa. |
| `frontend/src/paginas/cursos/PaginaPublicaCursoPagina.tsx`, `DetalleCursoPagina.tsx` | Dos detalles distintos; ambos necesitan enlace visible. Incluir alias público `/c/:id`. No basta con cambiar el pie. |
| `frontend/src/paginas/cursos/ConfirmarInscripcion.tsx` | Existe otra aceptación de condiciones del curso/privacidad. No es evidencia versionada de HU-57 y no se reemplaza su regla de inscripción en esta historia. |
| `frontend/src/mocks/handlers.ts` | Registro MSW reutiliza esquema frontend, login/me simulados; Google está deshabilitado. Falta historial/versionado demo y renovación. MSW no demuestra persistencia PostgreSQL. |

Stack declarado: React `^19.2.8`, React Router `^7.18.4`, TanStack Query `^5.104.1`,
Zod `^4.6.7`, Fastify `^5.12.8`, pg `^8.16.3`; PostgreSQL 17/Redis 8 en Compose.
El proyecto no declara paquetes Astryx. No se presume versión instalada por una
declaración con rango ni servicios activos por su presencia en Compose.

## Recorridos y contrato propuesto

### Lectura y aceptación

Una ruta pública `/terminos` muestra el texto completo vigente, versión y fecha;
`/privacidad` muestra el texto de tratamiento del mismo paquete. Admitir lectura
de una revisión publicada concreta por parámetro validado para conservar referencias
históricas. No acceder a borradores ni importar HTML del sitio externo al renderizar.
React presenta texto seguro con párrafos/encabezados, sin `dangerouslySetInnerHTML`.

El formulario obtiene el paquete vigente, ofrece enlaces que conservan los datos
escritos y dos casillas sin premarcar. Enviar false, omitir aceptación o versión,
alterar revisión o enviar fecha de cliente no crea cuenta ni vínculo. Una caída de
red mantiene el formulario con reintento; no sustituirlo por un texto ficticio.

Alta clásica y Google validan el paquete vigente dentro de la misma transacción
que crea cuenta, auditoría y, si corresponde, identidad Google. Tras commit se emite
la sesión existente. No se cambian PKCE, verificación de buzón, rol fijo ni límites.
Google puede autenticar una cuenta ya existente sin casilla de alta: `/auth/me` y
el guard la conducen a renovación cuando falte la aceptación, también tras vincular.

### Renovación y acceso

Después de autenticar, el frontend verifica `/auth/me` antes de mostrar contenido
privado; estado pendiente lleva a `/aceptar-condiciones`, con textos, versión,
casillas, «Aceptar y continuar» y «Cerrar sesión». Rechazar o salir no acepta,
no desactiva la cuenta ni cancela inscripciones/pagos. La lectura pública sigue abierta.

Backend revalida por petición el paquete vigente para roles afectados, después de
autenticar/revocar y comprobar rol, antes del handler. Excepciones por ruta exacta:
`/api/auth/me`, `/api/auth/logout` y el endpoint de aceptación propia. Las rutas
públicas siguen su matriz vigente. No usar excepciones amplias como `/api/auth/*`.
No basar el control solo en JWT, localStorage o una caché Redis sin invalidación.

Una sesión abierta queda bloqueada en su siguiente petición privada tras publicar
una nueva revisión. Las peticiones ya autorizadas pueden terminar; no se pretende
revertir operaciones en curso ni bloquear cámaras/salas ya conectadas de terceros.
Una conexión futura y la siguiente operación protegida sí aplican el guard.

La UI invalida estado legal al entrar, aceptar y recibir el código legal 403;
revalida al recuperar foco/volver a privado. No mostrar contenido privado usando
como fallback un usuario cacheado cuando la comprobación legal falla. Conserva
destino local permitido en estado de navegación, sin introducir retornos externos
ni copiar tokens de QR a logs, auditoría o URLs de consentimiento. El backend es
la autoridad, aunque una pestaña permanezca visualmente abierta sin peticiones.

### API implementada

| Ruta | Permiso / entrada | Resultado |
| --- | --- | --- |
| `GET /api/legal/vigente` | Pública; sin datos personales | 200 `{ revision, publicadaEn, terminos: { version, titulo, contenido, huella }, privacidad: { version, titulo, contenido, huella } }`. Revisión UUID v4 estable del artefacto, contenido texto UTF-8, huella SHA-256. |
| `GET /api/legal/versiones/:revision` | Pública; revisión publicada válida | Mismo paquete inmutable, 404 si no existe/no publicado, 422 para formato inválido. |
| `POST /api/auth/consentimientos` | JWT de INSTRUCTOR/AGREMIADO; `{ revisionLegal, aceptaTerminos: true, aceptaPrivacidad: true }` estricto | 200 `{ revisionLegal, aceptadaEnLima }`. Sujeto siempre del JWT. Mismo usuario/revisión devuelve la primera fecha, sin duplicar. Sin versión previa vigente no permite usar privados. |
| `GET /api/auth/me` | Sesión activa, aun pendiente | Conserva `user`/`usuario`; añade `consentimiento: { aplica, requiereAceptacion, revisionVigente, revisionAceptada, aceptadaEnLima, disponible }`. Ausentes como null, ADMIN `aplica:false` sin inventar aceptación. |
| `POST /api/auth/registro`, `POST /api/auth/google/registrar` | Conservan datos y `aceptaPrivacidad`; añaden obligatorios `aceptaTerminos:true`, `revisionLegal` | Conservan respuestas de sesión existentes; nueva aceptación queda antes del commit. Login y las otras salidas Google mantienen forma; `/me` comunica el estado legal. |

Los nuevos campos de alta obligatorios son un cambio deliberado de contrato:
cliente anterior no puede consentir una versión que nunca mostró. Se actualizan
frontend, API, demo y pruebas coordinadamente; no inferir versión vigente en servidor
a partir del antiguo booleano. Campos ausentes/false: 422 `VALIDACION` con `fields`.
`revisionLegal` usa el mismo UUID v4; títulos admiten hasta 200 caracteres,
etiquetas de versión hasta 80 y cada texto hasta 200.000 bytes UTF-8 como límite
técnico propuesto, no límite legal. No truncar contenido aprobado: rechazar el
artefacto que exceda y revisar capacidad si CPPP necesita más. Esquemas estrictos,
sin propiedades adicionales, y consultas parametrizadas.
Revisión válida pero desactualizada: 409 `VERSION_LEGAL_CAMBIO`, sin escritura;
recargar texto y desmarcar casillas. Petición privada pendiente: 403
`CONSENTIMIENTO_PENDIENTE` con `details.revisionVigente`, sin cerrar sesión.
Sin documento vigente disponible: 503 `DOCUMENTO_LEGAL_NO_DISPONIBLE` en altas,
aceptaciones y privados afectados; `/me` sigue permitiendo conocer ese estado y salir.
Errores de autenticación/rol existentes conservan prioridad; no revelar aceptaciones
de otra cuenta ni aceptar `usuarioId`, fecha o contenido aportado por el cliente.

Cache: lectura vigente con `no-store` inicialmente; paquetes históricos inmutables
pueden usar ETag/huella. Estado/aceptación privados siempre `private, no-store`.
El cambio de control no convierte webhooks públicos o verificación de certificados
en rutas que exijan aceptación de una persona.

## Persistencia, publicación y concurrencia propuestas

- `versionesLegales`: paquete publicado, revisión estable, versiones de cada texto,
  contenido exacto, huellas calculadas en servidor, referencia de aprobación CPPP,
  aprobación identificada y fecha de publicación. No editar contenido ya publicado.
- `politicaLegal`: fila estable de la institución que apunta al paquete vigente.
  Sin introducir tenant/organización nuevos que no existen en auth actual.
- `aceptacionesLegales`: identidad local, FK a revisión, dos decisiones true,
  `aceptadaEn timestamptz default now()`, unicidad por usuario/revisión. No almacenar
  contraseña, DNI, IP, agente de usuario ni identificador Google como evidencia nueva.
- La fecha la fija PostgreSQL, se conserva como instante absoluto y se expone en
  ISO con `-05:00` mediante `America/Lima`. No reutilizar un timestamp local sin zona
  de otro dominio ni aceptar reloj/navegador como autoridad.
- Publicar bloquea `politicaLegal` en exclusivo; aceptar/registrar la bloquea en
  compartido y compara revisión antes de escribir. Alta, aceptación y vínculo se
  confirman juntos. Un fallo revierte todo; el reintento no cambia la primera fecha.
  Una publicación posterior al commit puede exigir renovación en la siguiente llamada.
- El comando operativo valida artefacto, referencia de aprobación, versión nueva y
  huellas antes de activar en transacción. Repetir la misma publicación es idempotente;
  misma revisión con otros bytes es conflicto. No volver silenciosamente a una revisión
  antigua: el retorno funcional necesita una publicación nueva aprobada o suspender
  activación antes del despliegue. No descartar evidencias al volver código atrás.
  Si se reenvía el artefacto de una revisión ya sustituida, informar conflicto de
  activación sin cambiar el vigente; no generar otro UUID automáticamente al reintentar.
- Conservar `auditoriaRegistro` histórica sin editar filas ni fabricar nuevas
  aceptaciones. Mantener su escritura compatible y añadir evidencia HU-57 en la
  transacción; la URL histórica no demuestra versión nueva. Para bajas, se propone
  seguir FK `ON DELETE SET NULL` de la auditoría existente, sin copiar identidad;
  confirmar con CPPP conservación/anonimización antes de publicar. No desarrollar
  baja o purga ni retención indefinida por omisión en esta historia.
- Migración aditiva nueva, número calculado al implementar contra historial vigente,
  nunca modificar 0011 ni asignar de antemano un número que otra historia puede ocupar.

## Aceptación y escenarios BDD

| ID | Dado | Cuando | Entonces observable / prueba prevista |
| --- | --- | --- | --- |
| C57-01 / B1 | Alta clásica o Google con paquete publicado | Falta una casilla o revisión; se envía false o fecha/usuario ajenos | 422, ninguna cuenta, vínculo ni aceptación nuevos; validación también en API directa. Node unitarias, HTTP/BD y UI. |
| C57-02 / B2 | Texto vigente y ambas decisiones explícitas | Se completa alta por contraseña o Google | Una cuenta del rol actual, su auditoría y evidencia exacta tras commit; vínculo Google solo donde corresponde; fecha del servidor en Lima. HTTP/BD y regresión HU-50/HU-41. |
| C57-03 / B3 | Paquete publicado | Se abre pie, detalle público `/capacitaciones/:id` o `/c/:id` y detalle privado | Enlace explícito a términos, texto completo y versión accesibles sin login, incluso con aceptación pendiente. Vitest/Playwright real y demo. |
| C57-04 / B4 | Cuenta INSTRUCTOR/AGREMIADO con revisión anterior o sin evidencia HU-57 | Ingresa por contraseña/Google o sigue usando JWT abierto tras publicación | `/me` señala pendiente; siguiente privado responde 403 legal, UI pide nueva aceptación; lectura, aceptación propia y logout siguen operativos. ADMIN y público conservan permisos. HTTP/BD/UI. |
| C57-05 / B5 | Sesión pendiente | Acepta ambas decisiones vigentes o decide salir | Aceptar habilita siguiente operación y vuelve al destino permitido; salir no escribe aceptación ni altera cursos/pagos. Logout revoca con HU-02. HTTP/UI. |
| C57-06 / B6 | Formulario con revisión A leída | Se activa B antes de enviar, o hay dos aceptaciones simultáneas | A obsoleta recibe 409 sin escribir; dos envíos de B dejan una fila y misma primera fecha. Cuenta/vínculo se revierten ante fallo de evidencia. PostgreSQL real. |
| C57-07 / B7 | Hay historial de aceptación y paquete aprobado | Se consulta versión anterior, se repite publicación o se intenta modificarla | El texto histórico conserva bytes/huella; repetición idéntica no duplica; cambio bajo misma revisión falla. Historial anterior no se borra ni se convierte en consentimiento nuevo. PostgreSQL/CLI. |
| C57-08 / B8 | No hay versión aprobada disponible o falla red/servicio | Se abre lectura, registro o renovación | Estado visible con reintento/salida, sin fallback inventado ni aceptación automática; 503 backend donde corresponde, sin privados por caché. Unitarias/UI/HTTP. |
| C57-09 / B9 | Dos titulares, cambio de rol o cuenta inactiva | Se intenta aceptar por tercero, entrar tras ascenso a INSTRUCTOR o usar JWT inactivo | Solo el sujeto activo acepta para sí; rol actual gobierna bloqueo; inactividad/revocación conservan 401/403 actuales, sin elevar permisos. HTTP/BD. |
| C57-10 / B10 | Pantalla de lectura/alta/renovación | Se usa teclado y viewport 320/768/1024/1440 px | Casillas etiquetadas, foco visible, errores anunciados, texto legible y enlaces independientes de la casilla. Sin modal que atrape al usuario; lectura nunca cuenta como aceptar. Verificación visual y accesible. |

## Investigación y decisiones

| Capacidad | Evidencia/fuente | Decisión y alternativa descartada |
| --- | --- | --- |
| Base normativa y texto institucional | [ANPD: reglamento vigente desde 31/03/2025](https://www.gob.pe/institucion/anpd/campa%C3%B1as/128319-nuevo-reglamento-de-proteccion-de-datos-personales); [Ley y Reglamento oficiales](https://diariooficial.elperuano.pe/Normas/obtenerDocumento?idNorma=23#page=20), Ley arts. 13/14/18 y Reglamento arts. 2–7/9–10. [Aviso CPPP consultado](https://www.cpppregion-cusco.com/privacidad.html). | **Construir evidencia técnica**, pendiente de texto aprobado. Política publicada y clic no sustituyen todos los requisitos de información/consentimiento. Hash/versionado son decisiones de ingeniería, no mandato técnico literal ni garantía de cumplimiento. No redactar términos ni copiar el aviso externo como aprobación de GestionCapa. |
| Versionado y atomicidad | `insertarDocente`, `conTransaccion`, PostgreSQL 17. [Bloqueos por fila](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS). | **Extender/componer** transacciones, FK, unicidad y fila vigente. No usar localStorage o URL mutable como única prueba ni Redis como fuente de verdad del consentimiento. |
| Estado y acceso | Guard, revocación HU-02 y `/me`. [OWASP: validar permisos por petición](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html#validate-the-permissions-on-every-request). | **Extender** guard por rol y excepciones exactas, `/me` aditivo y Axios con código propio. No confiar en claim de JWT ni en banner informativo sin control backend. |
| Lectura y formulario | `PaginaPublica`, `PiePagina`, `Boton`, `Campo`, `Alerta`, checkbox HTML actual. Astryx CLI/Core 0.7.16 consultado, fuera de proyecto: `CheckboxInput` exige etiqueta visible y ofrece estado/error; `Dialog` recomienda página si el contenido es largo. | **Extender** componentes locales y página de lectura, casillas separadas de enlaces. Astryx sirve de referencia; no instalar Core/CLI ni migrar el diseño existente. No usar `Dialogo` actual como puerta obligatoria: cierra por Escape/fondo y no implementa ciclo de foco completo. |
| Pruebas y demo | Node Test Runner, Vitest/MSW y Playwright existentes; Google demo apagado. [TanStack Query invalidación](https://tanstack.com/query/v5/docs/framework/react/guides/query-invalidation). | **Extender** fixtures/contratos y MSW; Google con proveedor controlado backend, sin habilitar proveedor real en demo. No demostrar PostgreSQL con MSW ni depender de pruebas HU-41 ignoradas. |

Canales: repositorio, skills, CLI Astryx, inventario de herramientas conectadas,
web/GitHub oficiales mediante investigador de solo lectura. Sin conector necesario
para editar un documento CPPP aprobado; no se recibió diseño Figma de esta historia.
Registro npm/PyPI y plataformas externas de consentimiento no investigados: pg, Zod,
crypto y componentes/pruebas existentes cubren el alcance; no hay paquete nuevo que
evaluar, instalar ni licenciar. No se ejecutó scaffolding ni configuración Astryx.

## Calidad, verificaciones y autorizaciones

Rigen los criterios anteriores: no debilitar checks, accesibilidad WCAG AA en el
flujo modificado, pruebas de permisos, concurrencia y rollback reales. No se fija
un nuevo porcentaje global de cobertura sin requerimiento. La publicación depende
de la referencia exacta de aprobación CPPP y las decisiones legales pendientes.

Se inspeccionaron scripts: frontend `typecheck` usa `tsc -b`; no ejecutarlo por la
regla de build manual. En implementación usar comprobación sin modo build del
tsconfig pertinente. Playwright real ejecuta `e2e:prep` antes de iniciar backend:
requiere revisar fixtures/servicios y autorización expresa, no es un chequeo inocuo.
Pruebas Google reales y SMTP requieren autorización/cuentas de ensayo; el plan
prefiere proveedor simulado. La migración está escrita pero no aplicada. Se
verificaron tipos, unitarias, HTTP inyectado sin BD y MSW; no se ejecutaron integración
PostgreSQL/Redis, E2E, verificación visual, build o publicación. Evidencias en [todo.md](todo.md).

Skills aplicadas: using-agent-skills/context-engineering para alcance y contexto;
spec-driven-development/planning-and-task-breakdown para contrato y trazabilidad;
interview-me para aclarar texto y bloqueo; search-first/source-driven-development
para fuentes y reutilización; api-and-interface-design, security-and-hardening y
frontend-ui-engineering para contratos/amenazas/estados; Astryx como referencia;
code-review-and-quality y versionado-git para revisión y entrega documental.
SPEC y plan se preparan juntos por petición expresa del usuario. No se aplica un
diagrama o dashboard a este flujo, ni skills de publicación en esta fase.

Durante la implementación se aplicaron incremental-implementation y TDD; revisión
adversarial con doubt-driven-development del backend, sin segunda opinión externa
por decisión del usuario. La revisión detectó el plazo reducido al reintentar Google
tras cambio legal; se conservó el vencimiento original con Redis TIME/PTTL y se
añadieron pruebas unitaria y de integración (esta última pendiente). Se mantuvieron
git-workflow-and-versioning y code-review-and-quality con Git manual del proyecto.

Las pruebas de publicación están en `backend/test/legalService.test.ts`, junto a
contratos y dominio. `legalHttp.test.ts` prueba el guard real sin BD y
`legalGoogleService.test.ts` el reintento sin prolongar el plazo. Las regresiones
anteriores usan un fixture explícito que acepta textos sintéticos para sus actores;
los casos propios HU-57 usan `app.inject` directo, sin aceptación automática.
MSW conserva historial solo de su simulación, compartido entre pestañas mediante
`gc.demo.legal`; sus fixtures iniciales ya incluyen evidencia ficticia identificada.
Nada de esto hace backfill en cuentas reales ni cambia la autoridad PostgreSQL.
