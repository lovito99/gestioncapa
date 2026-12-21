# Plan de T-27

1. Extender el proveedor de PDF existente con texto y marco vectoriales, fuentes
   incrustadas y QR local. Revisar A4, textos largos y lectura del código.
2. Comprobar el registro privado en la emisión y persistir la autorización usada
   junto con el PDF. Probar ausencia, revocación, fecha, tipo, huella y corrección.
3. Mostrar el archivo guardado en el visor privado. Verificar descarga, impresión
   y consulta sin sesión en Chromium. Conservar la vista de documentos anteriores.
4. Cotejar las muestras con el CPPP antes de configurar la firma en producción.

## Verificación local

- `npm test`, `npm run typecheck` y `npm run e2e:tipos`.
- Con PostgreSQL y Redis aislados, desde `backend`, ejecutar
  `NODE_ENV=test node --import tsx --test --test-concurrency=1 test/integracion/{certificados,certificadosAprobacion,cobroCurso,historial}.test.ts`.
- Desde la raíz, `npm run e2e:real -- certificados.spec.ts evaluaciones.spec.ts cobroConstancia.spec.ts --workers=1`
  con la base exclusiva de E2E y sin una firma real.
- Renderizar a 300 ppp y comparar la URL decodificada con el código visible.
