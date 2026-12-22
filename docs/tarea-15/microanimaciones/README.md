# Task #15 — anexo Commit 3: microanimaciones

Se añade un commit a feat/estilo-vidrio sin reescribir el historial ni fusionar. El PR #48 ya estaba fusionado antes del anexo; se entrega mediante otro PR en borrador desde la misma rama.

| Elemento | Comportamiento |
| --- | --- |
| Menú | Un indicador de 44 px, pasos de 52 px (44+8); transform/opacity 240 ms cubic-bezier(.2,.8,.2,1). Misma coincidencia por segmento y mayúsculas que NavLink; raíz, barra final y ruta no coincidente probadas. Sin medición del DOM. |
| Barras | Entrada scaleX desde cero, origen izquierdo, 700 ms; transición de width 450 ms. Los 700 ms son la excepción específica solicitada frente al límite general de 450 ms. ARIA y límites visuales conservados; actualizar valores no remonta el relleno. |
| Button | Escala 0.96 en tamaños con forma; bare excluido; disabled excluido por :enabled. Transición de transform/scale 150 ms. |
| Indicadores | hover-lift: elevación de 2 px con ratón, pulsación 0.985. La sombra cambia instantáneamente: no se interpola box-shadow para respetar la lista de propiedades permitidas. |
| Filas del tablero | Pulsación 0.99, transición de transform 150 ms en tickets recientes y atención prioritaria. |
| Tema | startViewTransition opcional y fundido 200 ms; sin API o con movimiento reducido cambia directo. Fallo de API, captura omitida y clics rápidos diferidos probados. |

## Movimiento reducido

La regla global usa animation:none y transition:none con important, anula las escalas y elevaciones de pulsación/hover, y desactiva los pseudo-elementos de View Transition. La posición lógica del indicador se conserva, sin transición.

Se verificó en un banco aislado que importa los componentes reales y el CSS real. Para simular reducción se activó la propia CSSMediaRule y se simuló matchMedia, sin copiar las declaraciones ni modificar Windows. Resultado registrado en estilos-reducido.json: animationName none, duraciones y transiciones 0s, cero animaciones activas, escala 1 al pulsar y cero llamadas a View Transition tras cambiar el tema. Con movimiento normal: entrada 0.7s, width 0.45s, indicador 0.24s y botón 0.15s; la API de transición se llamó una vez. No se afirma haber emulado una preferencia nativa del sistema: esa comprobación falló por un error del control de Chrome (unknown or expired node_repl continuation); se recuperó la prueba en una pestaña nueva.

## Validación real

Node 20.19.0: tsc -b OK; npm run lint OK; servidor/cobertura 471 pruebas y 0 fallos/omisiones; npm run test:ui 383 pruebas en 55 archivos (29.25 s); UI/cobertura 383 pruebas en 55 archivos (32.10 s); build OK (Vite 10.11 s). Sin cambiar umbrales ni timeouts. Servidor ejecutado con c8 y todos los archivos enumerados por compatibilidad de Windows.

Cobertura statements/branches/functions/lines: servidor 82.02/75.80/88.94/82.02 %; UI 60.14/51.55/59.47/61.90 %. CSS compilado: 46,962 bytes, 9,552 gzip (antes del anexo 44,344 bytes).

Se comprobaron 56 combinaciones reales de Tablero, Tickets, Inventario, Insumos, Reportería, Auditoría y Usuarios, claro/oscuro a 375/768/1024/1440 px. Sin desbordamiento de página, contenido ni encabezado; enlaces de 44 px; un único indicador. Las barras en reportes conservan sus dimensiones finales y no alteran el layout. Evidencia en vistas.json. Sin dependencias nuevas ni cambios de servidor, API, datos, permisos o rutas. Primeras directivas de index.css intactas. Carpeta original mesa-it intacta.
