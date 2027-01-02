# Consistencia de Tickets, Inventario y Dashboard

La revisión con ui-ux-pro-max conserva los tokens de marca, las superficies semánticas y los permisos existentes. El sistema de diseño sigue siendo la fuente de verdad.

| Patrón | Criterio compartido |
| --- | --- |
| Botones y chips | Área mínima de 44 px, variantes existentes, foco y estado deshabilitado nativos. |
| Controles | Altura mínima de 44 px; texto de 16 px en móvil y 14 px en escritorio. Sin reglas descendientes repetidas por vista. |
| Encabezados | `PageHeading`: título h2 de 24 px, etiqueta superior y descripción opcional. |
| Indicadores | Superficies `Panel`/`panelSkin`, cifras de 30 px, separación de 8 px y padding de 16/20 px. |
| Filtros | Etiquetas `Field`, superficie semántica, separación de 12 px y controles secundarios consistentes. Tickets conserva el destino de `aria-controls` cuando se ocultan los filtros avanzados. |
| Paginación | `Pagination` en Tickets e Inventario: etiquetas, botones y distribución móvil comunes. El estado, los tamaños permitidos y los reinicios siguen en cada consumidor. |
| Vacíos | `EmptyState` incorpora acciones opcionales; limpiar criterios o crear ticket respetando permisos. |
| Carga y error | `FeedbackState` en carga diferida, sincronización, primera carga y detalle de ticket. `status`/`alert`, iconos decorativos y movimiento reducido. |

La primera carga de las tres vistas espera al bootstrap: evita mostrar ceros o vacíos antes de recibir datos. Un fallo inicial ofrece reintento. Si falla una actualización posterior, se mantienen los últimos datos y aparece un aviso persistente con reintento. El estado de presentación se vincula a la sesión; los endpoints, el polling, ETag y reglas de negocio se conservan.

## Validación

- TypeScript, ESLint de archivos modificados, `npm run test:ui` y build de producción.
- 443 pruebas en 61 archivos. Se añaden casos de carga/fallo/reintento para las tres rutas, conservación de datos tras fallo posterior y límites/callbacks de paginación.
- Cobertura con Node 20.19.0: umbrales cumplidos (63,06 % sentencias, 54,01 % ramas, 62,07 % funciones y 64,92 % líneas).
- Playwright en Edge: 36 combinaciones (tres vistas, claro/oscuro y 1440×1000, 1024×768, 768×1024, 375×812, 320×640 y 812×375).
- Sin hallazgos de axe en el alcance revisado de las tres vistas (WCAG A/AA 2.0, 2.1 y 2.2); sin desbordamiento horizontal del documento; controles visibles de al menos 44 px.
- Doce escenarios adicionales de estados: carga/error/reintento y vacío, por vista y tema. Sin hallazgos de axe en esos estados.
- Búsqueda sin coincidencias y limpieza, paginación, filtros, teclado, ampliación de texto al 200 % y permisos de consulta verificados con fixtures locales. La simulación de rol comprueba la interfaz; la autorización del backend no se modifica.
- El build conserva los avisos existentes de tamaño de chunks e importación mixta de React.

La revisión automatizada no sustituye una auditoría manual completa con lector de pantalla. Las capturas y el informe de navegador se entregan como artefactos de esta revisión.
