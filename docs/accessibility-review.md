# Accesibilidad de Mesa IT

Revisión e implementación con ui-ux-pro-max sobre el sistema de diseño existente. Se mantienen los colores de marca, permisos, endpoints, datos y reglas de negocio.

## Correcciones

| Área | Resultado |
| --- | --- |
| Navegación | Enlace «Saltar al contenido principal» compatible con HashRouter, región principal identificada y foco al contenido después de navegar. Los enlaces y summary comparten el outline de los controles. |
| Menú móvil | Cerrado queda fuera del árbol de accesibilidad y del recorrido de Tab. Abierto funciona como diálogo con Escape, foco contenido y restitución al disparador. En horizontal se desplaza todo el menú para evitar que el pie tape enlaces. Al pasar a escritorio se libera el fondo. |
| Modales | ModalDialog usa un portal y una pila compartida. Solo el superior recibe Tab/Escape; el fondo y los diálogos inferiores quedan inert. Omite controles ocultos, deshabilitados y tabindex negativo. Restaura foco y bloqueo de scroll, incluyendo el caso de un disparador eliminado. Se conserva la protección isBusy. |
| Formularios | Etiquetas visibles y asociadas en activos, insumos y filtros de Reportería/Auditoría. El alta de activos identifica errores junto a cada campo y enfoca el primero. Input/Select/TextArea exponen aria-invalid al recibir invalid. Los errores de insumos enlazan sus descripciones y se conservan los valores. |
| Acceso | Errores persistentes, enfocados y asociados a los campos vacíos. Un fallo de autenticación/conexión mantiene las credenciales introducidas. Autocomplete y pegado siguen disponibles. |
| Avisos | Error y warning permanecen hasta cerrarlos. Success pausa su temporizador con foco o hover. Los mensajes viven dentro del diálogo activo o en el espacio de avisos de la aplicación, evitando cubrir campos. Al cerrarlos se recupera un destino de foco útil. |
| Tablas y gráficas | ScrollRegion comparte foco y nombre para el desplazamiento con flechas en Inventario, Usuarios y Auditoría. Insumos y Reportería nombran sus barras y controles de stock. |
| Contraste | Límites de controles con border-strong, ajustado en ambos temas. Tendencias de Reportería/Dashboard usan tonos semánticos y enlaces de etiquetas ITAM usan brand-text. Los colores de marca no cambian. |

Los títulos, cuerpos desplazables y acciones de confirmaciones/formularios se adaptan a alturas cortas. Los iconos decorativos no añaden nombres redundantes.

## Validación

- TypeScript, ESLint de todos los archivos modificados, `npm run test:ui` y build de producción.
- **456 pruebas en 64 archivos**, incluyendo regresiones de pila de modales, controles ocultos, foco de retorno, inert previo, busy, errores de acceso, avisos persistentes y contraste de tokens.
- Cobertura con Node 20.19.0: umbrales del repositorio superados.
- **56 combinaciones de página**: Dashboard, Inventario, Tickets, Insumos, Reportería, Auditoría y Usuarios; temas claro/oscuro; 1440×1000, 375×812, 320×640 y 812×375.
- **34 escenarios de diálogo/acceso**: menú, formularios de ticket/activo/insumo y errores de login. Sin hallazgos de axe (WCAG 2.0/2.1/2.2 A/AA) en esos escenarios ni en las páginas revisadas; sin desbordamiento horizontal del documento.
- Recorridos con Tab/Shift+Tab, foco visible de 2 px, enlace de salto, Escape, devolución de foco y foco sin quedar tapado.
- Confirmación destructiva anidada: foco inicial en Cancelar, Escape cierra solo la confirmación y devuelve foco al diálogo padre. No se ejecuta la eliminación.
- Guardado fallido simulado con HTTP 503: se intercepta el POST, se conservan valores, el error sigue visible y el recorrido por los campos queda despejado.
- Flechas en tablas, cambio de móvil a escritorio con menú abierto, texto al 200 %, foco con forced-colors y movimiento reducido.
- Roles consulta y solicitante simulados para verificar la interfaz; autorización del backend sin modificaciones.

El build mantiene los avisos existentes de chunks grandes e importación mixta de React. Axe y los recorridos de teclado no sustituyen una auditoría manual completa con lector de pantalla. ITAM se beneficia de los componentes compartidos; su backend no estaba habilitado en el entorno local revisado.

Las capturas y los resultados detallados se entregan como artefactos de esta revisión.
