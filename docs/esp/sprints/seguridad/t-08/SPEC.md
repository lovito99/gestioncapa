# T-08 Seguridad de aplicación

Origen de los criterios: reunión con el CPPP del 18 de noviembre de 2026.

| Criterio | Comportamiento esperado |
|---|---|
| Encabezados | Helmet aplica los encabezados de seguridad de la API. |
| Entradas | Los datos que consume cada endpoint se validan con Zod en el controlador, DTO o servicio al que delega. Se preservan los errores de contrato por ruta. |
| CORS | Producción autoriza únicamente el origen HTTPS configurado para el frontend. |
| Secretos | Los archivos locales y de producción con valores reales se excluyen de Git. La plantilla publica marcadores y se rotan las claves que hayan reutilizado el valor anterior. |
| Transporte | Antes de publicar, un proxy con certificado válido sirve el frontend y la API por HTTPS. El backend de producción solo admite solicitudes que el proxy identificado haya recibido por HTTPS. |
| Dependencias | `npm audit --audit-level=high` supera la verificación en los dos workspaces. |
| Trazabilidad | Los rechazos de acceso y las operaciones que ejecutan administradores se registran con estado, método y plantilla de ruta. Las acciones administrativas incluyen el ID de la cuenta. |

En desarrollo y en pruebas se conserva el acceso HTTP local. En el despliegue,
los logs del backend deben guardarse en un destino con acceso restringido.
