# Fase 2 — Etiquetado ITAM

## Alcance implementado

- Etiquetas monocromáticas de 60 × 40 mm basadas en el diseño aprobado: encabezado LOS GIGANTES | MESA TI, CONTROL DE ACTIVOS, nombre del equipo, sucursal vigente, Code 128, identificador principal y referencia anterior.
- Code 128 real mediante bwip-js; PDF vectorial con PDFKit. Barras de dos puntos por módulo a 203 DPI, zonas de silencio de diez módulos y rechazo de códigos demasiado anchos. No se comprimen las barras para hacerlas caber.
- Hasta 50 activos por lote, de 1 a 10 copias por equipo, máximo 100 etiquetas. Una página de tamaño exacto por etiqueta, tanto individual como por lote.
- Vista previa sin escrituras. Emisión confirmada e historial inmutables, PDF original persistido en PostgreSQL y descarga autenticada. Repetir una descarga no crea otra emisión.
- Identificador principal único, inmutable y buscable. Conserva el código técnico SMLG-IT, tags, referencias, IDs, tickets y QR anteriores.
- El usuario confirmó que el código de la imagen, por ejemplo TJ03-MON-C02, debe conservarse incluso al mover el activo. No se infiere la ubicación actual a partir del código.
- Como no se definió el significado de C02, el código principal se captura y confirma explícitamente; no hay una regla automática inventada para ese segmento. La identidad técnica SMLG-IT sigue siendo automática.
- Emisión/reimpresión requiere motivo. Se registra autor, fecha, copias, plantilla y snapshot impreso. Confirmar impresión es una operación separada y explícita; descargar o generar PDF no pone `etiquetaImpresa=true`.
- Cambios en nombre/tipo/marca/modelo, sucursal, nombre de sucursal o tag invalidan la marca de impresión, incluso desde rutas anteriores. Los documentos emitidos y el código principal permanecen intactos.
- Admin/técnico pueden emitir y confirmar (`itam.labels.issue`). Consulta puede leer historial/PDF; solicitante y gerente siguen sin acceso a ITAM.

## Preparación de prueba y entrega productiva posterior

No se despliega ni se migra producción al desarrollar este bloque. Las migraciones se probaron únicamente con una base local descartable y datos ficticios.

1. Respaldar y comprobar recuperación de PostgreSQL completo antes de una futura aplicación productiva. El historial del JSONB no contiene los nuevos códigos, PDFs ni emisiones y no sustituye ese respaldo.
2. Desplegar primero este lector compatible con `ITAM_LABELS_ENABLED=false`. El comando de predeploy anterior `npm run itam:migrate -- --confirm` conserva v1; no activa la migración 2 accidentalmente. Si ya existe v2, no degrada ni elimina nada.
3. Con aprobación del despliegue, ejecutar en el entorno autorizado `npm run itam:migrate -- --confirm --labels`. La migración aditiva 002 crea códigos principales, lotes/PDF, emisiones, confirmaciones e invalidación de impresiones obsoletas. No modifica la migración 001 ni renumera activos.
4. Confirmar esquema y habilitar `ITAM_ENABLED=true` e `ITAM_LABELS_ENABLED=true`. La capacidad aparece solo con el flag y esquema mínimo 2. El inventario base sigue funcionando con esquema 1.
5. Incorporar el inventario antiguo mediante su flujo existente antes de etiquetarlo; etiquetar no adopta equipos de forma implícita.
6. Desde Gestión de activos, seleccionar equipos o abrir Etiquetas e historial. Capturar el código principal, revisar la vista previa y confirmar la emisión.
7. Imprimir a tamaño real, papel 60 × 40 mm, sin ajustar a página. Comprobar físicamente texto y lectura con TE210/Urovo; solo entonces confirmar impresión.

La vista previa PDF abre en otra pestaña mediante una URL blob local y también permite descarga. No requiere relajar la política CSP que bloquea iframes/objects.

## Contratos nuevos

| Método/ruta bajo /api/itam | Efecto |
|---|---|
| POST /labels/preview | PDF de vista previa, sin guardar códigos, documentos ni auditoría. |
| POST /labels/batches | Emite PDF y snapshots; exige Idempotency-Key UUID. |
| GET /labels/batches/:id/pdf | Recupera exactamente el PDF original con autenticación y no-store. |
| GET /assets/:id/labels | Últimas 50 emisiones del activo, más confirmación de impresión. |
| POST /labels/batches/:id/confirm | Confirma impresión física; reintento no escribe nuevamente. Rechaza una ficha con información impresa obsoleta. |

Emisión y vista previa reciben `{ items: [{ assetId, code, previousReference }], copies, reason, revision }`.
Misma clave/mismo cuerpo recupera la emisión original; misma clave/otro cuerpo responde 409. Una revisión obsoleta responde 412 y no asigna códigos. Cualquier conflicto dentro de un lote revierte todo el lote.

## Límites y reversión

- No se ha validado impresión física; la prueba de PDF/decodificación por software no la sustituye.
- TSPL directo queda para evaluación con la impresora real y un canal autorizado. No se presume que un navegador puede acceder al USB.
- Capturar un código no equivale a definir una nomenclatura automática. Antes de automatizarla falta confirmar qué representa C02 y cómo evitar conflictos en ubicaciones con varios equipos iguales.
- Desactivar `ITAM_LABELS_ENABLED` pausa el etiquetado y conserva datos. No eliminar tablas/triggers ni restaurar solo el JSONB para revertir esta fase. Una vuelta a código anterior debe mantener compatibilidad con los esquemas e identificadores asignados.

## Validación ejecutada

Con Node 20.19.0, sin cambiar umbrales ni timeouts:

| Comprobación | Resultado |
|---|---|
| TypeScript (`tsc -b`) | Exit 0. |
| ESLint de archivos tocados | Exit 0. |
| Servidor con cobertura y PostgreSQL local real | 512 pruebas pasaron; 0 fallos; 0 omitidas. Líneas 86.92 %, ramas 77.61 %, funciones 93.30 %. |
| UI con cobertura | 419 pruebas pasaron en 59 archivos. Líneas 63.31 %, ramas 52.45 %, funciones 60.30 %. |
| Build de producción | Exit 0. Persisten avisos de tamaño de chunks/importación mixta de React del proyecto. |
| PDF de muestra | Una página, 170.07874 × 113.385827 puntos = 60 × 40 mm; revisión visual completada. |
| Lectura independiente del PDF renderizado | ZXing-C++ detectó Code 128 y devolvió exactamente TJ03-MON-C02. No sustituye el piloto de impresión física. |

La base local utilizada para integración fue PostgreSQL portable 19.0, descartable y enlazada solo a 127.0.0.1; CI conserva su servicio PostgreSQL 17. Se ejecutaron las diez pruebas ITAM PostgreSQL, incluyendo el rollback total de lote, unicidad concurrente, idempotencia, v1/v2, permisos, documentos inmutables y traslado con invalidación de la marca de impresión.

Referencias de las bibliotecas: [bwip-js](https://bwip-js.metafloor.com/) y [PDFKit](https://pdfkit.org/docs/getting_started.html).
