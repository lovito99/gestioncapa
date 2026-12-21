# Plan de HU-58

1. Reutilizar `BotonCompartir` en la edición de cursos publicados y conservar
   los accesos de las tarjetas y el detalle.
2. Consultar [el contrato público](../../../../API.md) de
   `GET /api/publico/cursos/:id/compartir` al abrir el diálogo. Usar
   `vistaPrevia` para la ficha, `url` para compartir y `enlaceCorto` para mostrar.
3. Codificar por separado la URL de Facebook, el asunto y el cuerpo de
   `mailto:`. Delegar la apertura del correo en la aplicación configurada.
4. Verificar con Vitest los títulos con caracteres especiales y la retirada
   del curso. Probar ambos perfiles con Playwright e interceptar Facebook.
