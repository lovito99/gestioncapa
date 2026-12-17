# Seguimiento de T-27

- [x] Adaptar ambos PDF y conservar la señalización de demostración.
- [x] Probar los permisos con un PNG sintético y comprobar la privacidad.
- [x] Verificar archivo estable, corrección, pago retenido, historial y programas.
- [x] Revisar fuentes incrustadas, tamaño A4 y QR en imágenes de 300 ppp.
- [x] Verificar la vista privada, la descarga y el enlace público en Chromium.
- [ ] Confirmar ambas variantes, textos y emblemas con el CPPP e imprimir una prueba física.
- [ ] Recibir la firma y registrar el alcance y la referencia de autorización del Decano.
- [ ] Ejecutar el build manual y validar la entrega.

## Evidencia local

- TypeScript de ambos espacios de trabajo y E2E sin errores. Oxlint sin
  hallazgos en los archivos del frontend modificados.
- 855 pruebas unitarias del backend, 258 del frontend y 8 del servidor frontend.
- 52 pruebas de integración con PostgreSQL y Redis aislados. El permiso
  sintético se guarda al emitir y queda fuera de las respuestas HTTP.
  Retirarlo conserva los bytes originales y la corrección vuelve a DEMO.
- Cuatro recorridos con API real en Chromium. HU-20 también comprobó el
  ingreso manual del código en minúsculas desde una sesión anónima.
- Poppler confirmó una página A4 de 841,89 × 595,28 puntos, tres fuentes
  incrustadas y textos legibles en las dos variantes. ZXing leyó el QR de
  ambas muestras y de la descarga de Chromium a 300 ppp. La URL coincidió
  con el origen configurado y el código impreso.
