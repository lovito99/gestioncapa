# HU-23 Reportes y exportación a PDF y Excel

El administrador del CPPP consulta en **Administración → Reportes** los
indicadores de un periodo y el detalle paginado de un curso. Puede descargar
ambos en PDF o Excel. Los filtros de fecha son inclusivos y usan Lima.

- **Horas dictadas**. Duración programada de sesiones terminadas y no
  canceladas, sumada una vez por sesión. El indicador general incluye sesiones
  independientes. Un curso grabado sin sesiones carece de horas dictadas en
  esta métrica.
- **Asistencia**. Marcas sobre inscripciones a esas sesiones. Se calcula el
  porcentaje global sobre el total de oportunidades de asistencia. Sin
  oportunidades se muestra «Sin sesiones con inscritos».
- **Inscripciones, aprobación, cobros y certificados**. El reporte muestra la
  inscripción registrada y su estado actual. Las aprobaciones usan el mejor
  intento de la evaluación oficial publicada, con su nota mínima. Los cobros
  muestran obligaciones pagadas, importe confirmado y pendientes vigentes.
  Los certificados cuentan documentos válidos.
- **Fechas del detalle**. El rango usa la fecha de inscripción, sesión,
  entrega del intento, confirmación del pago o emisión del certificado, según
  la métrica. Una fila aparece si tiene al menos un registro en el rango.
  Un pendiente vigente se atribuye al día de creación de la obligación.
  Una inscripción anterior al rango puede aparecer si tiene actividad en él.
- **Exportación**. Conserva curso y fechas aplicados, incluye los indicadores
  correspondientes y todas las filas que coinciden con el filtro. Tiene un
  máximo de 10 000 filas por descarga. El servidor indica cuándo acotar el
  rango. JSON, PDF y XLSX solo incluyen los últimos cuatro dígitos del DNI.
  Una exportación sin curso incluye los indicadores generales.

## Contrato HTTP

El prefijo es `/api/admin/reportes`. Las tres rutas son exclusivas de ADMIN y
responden con `Cache-Control: private, no-store`.

| GET | Parámetros |
|---|---|
| `/cursos/:id` | `desde`, `hasta`, `pagina` (1 por defecto), `limite` (25 por defecto, máximo 100) |
| `/indicadores` | `desde`, `hasta`, `cursoId` opcional |
| `/exportar/:formato` | `desde`, `hasta`, `cursoId` opcional. Formatos `pdf` y `xlsx` |

Las fechas se envían como YYYY-MM-DD. Pueden omitirse ambos extremos o uno
de ellos. Las filas se ordenan por nombre e identificador. Una página fuera
del resultado devuelve cero filas y conserva el total filtrado.

## Implementación y verificación

PostgreSQL alimenta un repositorio de lectura y Fastify valida con Zod. React
consume las rutas con el cliente autenticado existente. Se reutiliza el
generador PDF textual y se usa un escritor XLSX con celdas de texto y números.
Verificar autorización, paginación, filtros, métricas y ambos archivos con
datos sintéticos mediante `npm run typecheck`, `npm test` e integración contra
PostgreSQL y Redis aislados. El build se ejecuta manualmente.
