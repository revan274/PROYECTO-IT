# Auditoría de activos por sitio, altas y bajas con Urovo — Diseño

Fecha: 2026-12-11 · Estado: aprobado en brainstorming, pendiente de plan de implementación.

## 1. Objetivo

Saber en todo momento qué activos de TI hay en cada tienda, el CeDis y el corporativo; identificarlos en segundos
con un Urovo; registrar altas y bajas en campo; y auditar físicamente cada sitio conciliando lo esperado contra lo
encontrado.

Contexto de partida:

- Casi ningún equipo está etiquetado: se etiquetará todo desde cero.
- La conectividad del Urovo en sitio es desconocida: la auditoría debe funcionar sin conexión.
- Las bajas generan acta imprimible para firma; el activo se conserva en historial.
- Enfoque elegido: todo dentro de Mesa IT (sin app nativa). El Urovo funciona como lector en modo teclado sobre
  Chrome.

Fuera de alcance: app Android nativa, integración con el SDK de Urovo, contabilidad o depreciación, feriados.

## 2. Identificación y modelo de datos (Fase 1)

### 2.1 Sitios y áreas

- Catálogo de sitios: se reutilizan las sucursales existentes (`TJ01`, `TJ02`, `TJ03`, `TC01`, `CEDIS`) y se agrega
  `CORP` (Corporativo).
- Cada sitio tiene un catálogo de áreas editable. Áreas iniciales: Cajas, Gerencia, Site/Rack, Recibo, Bodega,
  Oficinas, Piso de venta.
- Fase 1: las áreas son una lista fija en código (`shared/asset-identity.js`), igual para todos los sitios. Hacerlas
  editables por sitio desde la vista de catálogos queda para cuando haga falta.

### 2.2 Cambios en `Activo`

| Campo | Tipo | Notas |
|---|---|---|
| `sitio` | código del catálogo | Obligatorio en activos nuevos. |
| `area` | texto del catálogo del sitio | Obligatorio en activos nuevos. |
| `ubicacion` | texto libre (existente) | Se conserva como detalle, por ejemplo "Caja 3". |
| `estado` | `Operativo \| Falla \| Baja` | Se agrega `Baja`. |
| `baja` | `{ fecha, motivo, destino, folioActa, autorizo, tecnico, observaciones }` | Solo si `estado = Baja`. |
| `ultimaAuditoria` | `{ fecha, folioConteo, sitio }` | La escribe el cierre de conteo. |
| `etiquetaImpresa` | boolean | Alimenta la cola de etiquetas. |

Un activo en `Baja` nunca se borra. Se excluye de los listados por defecto, de los conteos esperados y de los KPIs
operativos, y se puede consultar con un filtro.

### 2.3 Formato de tag

- `PREFIJO-NNNNN`: el prefijo viene del tipo y el consecutivo es global, de 5 dígitos, con relleno de ceros.
  Ejemplo: `CPU-00042`.
- Prefijos: `CPU`, `LAP`, `MON`, `IMP`, `POS`, `BAS`, `SRV`, `RED`, `UPS`, `TEL`, `HH`, `OTR`.
- El servidor asigna el consecutivo dentro del mismo lock del documento, así que no puede duplicarse.
- El sitio **no** forma parte del tag: si el equipo se mueve, la etiqueta sigue siendo válida.
- Los tags existentes se conservan; el formato nuevo aplica solo a altas nuevas.

### 2.4 Etiqueta

- 50×25 mm. QR firmado (`mtiqr1…`, el que ya existe) a la izquierda. A la derecha, el tag en grande, el sitio y área
  en chico, y una franja de color por prefijo.
- Impresión por lotes: filtro por sitio y "solo sin etiqueta". Dos salidas: hoja carta de etiquetas e impresora
  térmica (una etiqueta por página).
- Generador puro en `src/reports/` (datos → HTML), basado en `qrLabelReport.ts`.
- Al imprimir un lote se ofrece marcar sus activos como `etiquetaImpresa = true`.

### 2.5 Resolución de lecturas

Función pura `resolverLectura(codigo, indice)`. Orden de búsqueda:

1. Token QR firmado: con conexión se verifica en el servidor; sin conexión se decodifica el payload para obtener el id
   (la firma se verifica al sincronizar).
2. Tag exacto, sin distinguir mayúsculas.
3. Número de serie del fabricante, sin distinguir mayúsculas.

Si no coincide nada, la lectura es "desconocida".

### 2.6 Migración

Un asistente propone `sitio` y `area` a partir del texto de `ubicacion` y `departamento` (por ejemplo, "Caja Rápida 1"
→ área Cajas). El administrador confirma en bloque o corrige. Los activos sin propuesta quedan como "sin sitio" y
aparecen en un filtro.

## 3. Modo campo: alta y baja (Fase 2)

### 3.1 Pantalla

- Vista nueva "Modo campo", con diseño para pantallas de 4 a 6": botones táctiles grandes y un solo campo de lectura
  que recupera el foco tras cada acción.
- Hook `useScannerInput`: acumula la entrada del teclado y procesa la lectura al recibir Enter. Ignora lecturas vacías
  o de menos de 3 caracteres.
- Sitio de trabajo seleccionado al entrar, guardado en `localStorage`.
- Componentes del Design System existente (`Button`, `Input`, `Select`, `Badge`, `Toast`). No se crean variantes de un
  solo consumidor.

### 3.2 Lectura desconocida → alta

- Formulario corto: tipo, marca, modelo, serie (precargada con la lectura si no parece un tag), sitio y área
  (precargados con el sitio de trabajo), responsable, y opcionales: fecha de compra y factura.
- Al guardar, el servidor asigna el tag y el activo entra a la cola de etiquetas del sitio.
- Una serie duplicada bloquea el alta y muestra el activo que ya existe.

### 3.3 Lectura conocida → ficha rápida

Muestra tag, tipo, marca y modelo, sitio y área, estado y última auditoría. Acciones:

- **Mover**: cambia sitio y área; queda en la bitácora.
- **Reportar falla**: abre el formulario de ticket con el activo ya ligado.
- **Dar de baja**: agrega el activo al lote de bajas.

### 3.4 Bajas en lote con acta

- Por cada activo se capturan:
  - motivo: Daño irreparable, Obsolescencia, Robo/Extravío, Venta/Donación o Garantía/Reemplazo;
  - destino: Chatarra, Almacén de bajas CEDIS, Proveedor o Donación;
  - observaciones.
- Por lote se captura quién autoriza.
- Al confirmar, el servidor asigna el folio `BAJA-AAAA-NNNN` (consecutivo anual), marca los activos como `Baja` y
  devuelve el acta.
- Acta: generador puro en `src/reports/`. Incluye folio, fecha, sitio, una tabla con tag, serie, tipo, marca y modelo,
  motivo y destino, y firmas de técnico, gerente del sitio y autorizador. Se imprime desde escritorio o se guarda en
  PDF desde Chrome en el Urovo.
- Si un activo tiene tickets abiertos, aparece una advertencia, pero la baja se permite.
- Reversión: solo administradores, con motivo obligatorio. Devuelve el activo a `Operativo` y conserva el folio del
  acta en el historial.

### 3.5 Permisos

Permisos nombrados nuevos en la matriz existente:

- `activos.alta`, `activos.mover`, `activos.baja`: `admin` y `tecnico`.
- `activos.baja.revertir`: solo `admin`.
- `auditoria.conteo`: `admin` y `tecnico`.

El rol `consulta` solo puede identificar (ver la ficha).

### 3.6 Conexión

Alta, mover y baja requieren conexión. Sin conexión, el botón se deshabilita y aparece un mensaje claro. Nada queda
guardado a medias.

## 4. Auditoría física por sitio (Fase 3)

### 4.1 Conteo

- Entidad `ConteoAuditoria`:
  - `folio` (`AUD-<SITIO>-<AAAA-MM-DD>`, con sufijo `-2`, `-3`… si se repite en el mismo día), `sitio`, `area`
    opcional;
  - `estado`: `Abierto | Cerrado`; `abiertoPor`, `abiertoEn`, `cerradoEn`;
  - `esperados`: snapshot de ids al abrir;
  - `lecturas`: `{ id, codigo, activoId?, clasificacion, leidoEn, leidoPor }`.
- Al abrir, el Urovo descarga la lista esperada (activos no dados de baja del sitio o área: id, tag, serie, tipo,
  área) y la guarda localmente.

### 4.2 Clasificación de lecturas

Función pura `clasificarLectura`:

| Resultado | Condición | Señal |
|---|---|---|
| Encontrado | Coincide con un esperado no leído. | Sonido corto, verde. |
| Duplicado | Ya se había leído en este conteo. | Se ignora, gris. |
| Fuera de lugar | Coincide con un activo que no está en esperados (por id del token, o por tag o serie si el índice lo tiene). | Ámbar, vibración. |
| Desconocido | No coincide con nada. | Rojo, se anota para dar de alta después. |

La interfaz muestra el contador grande encontrados / esperados y la lista de pendientes agrupada por área.

### 4.3 Sin conexión y sincronización

- Cada lectura se guarda al instante en IndexedDB, con un id generado en el cliente.
- Sincronización por lotes cuando hay red: `POST /api/auditorias/:folio/lecturas`. Es idempotente por id de lectura,
  así que reintentar no duplica.
- Varios técnicos pueden auditar el mismo conteo; sus lecturas se suman.
- Las lecturas "fuera de lugar" o "desconocido" hechas sin conexión se reclasifican en el servidor al sincronizar.

### 4.4 Cierre y conciliación

Función pura `conciliarConteo(esperados, lecturas, activos)`. Resultados:

- **Encontrados**: se actualiza `ultimaAuditoria`.
- **Faltantes**: para cada uno se decide *buscar después*, *mover a otro sitio* o *iniciar baja por extravío* (abre el
  flujo de la sección 3.4).
- **Fuera de lugar**: acción "Mover todos a este sitio".
- **Desconocidos**: pasan a la cola de altas.

El reporte se genera como HTML imprimible (`src/reports/`) y como Excel (`src/exports/`), con exactitud =
encontrados / esperados. Para cerrar, todas las lecturas deben estar sincronizadas; si no, se avisa.

### 4.5 Tablero por sitio

Vista de escritorio con una tarjeta por sitio (TJ01, TJ02, TJ03, TC01, CEDIS, CORP): número de activos, fecha del
último conteo, exactitud, faltantes abiertos y etiquetas pendientes.

### 4.6 Almacenamiento

Los conteos viven en el documento JSONB, bajo el lock global existente. Al cerrar un conteo, sus lecturas se compactan
(solo se conservan el resultado y las lecturas con incidencia) para acotar el tamaño del documento.

## 5. Configuración del Urovo

Guía para el técnico (una página, se entrega con la Fase 2):

1. Ajustes → Scanner (o la app "ScanWedge" / "Scanner Settings", según el modelo).
2. Modo de salida: **Keyboard / emulación de teclado**. Sufijo: **Enter**. Prefijo: ninguno.
3. Simbologías activas: QR, Code128, DataMatrix, EAN-13.
4. Chrome → Mesa IT → "Agregar a pantalla de inicio".
5. Prueba: entrar a Modo campo, escanear una etiqueta y confirmar que aparece la ficha.

## 6. Errores

| Caso | Comportamiento |
|---|---|
| Lectura vacía o ilegible | Se ignora con sonido de error. |
| QR con firma inválida | "Desconocido · sospechoso"; queda en la bitácora. |
| Serie duplicada en alta | Se bloquea y se muestra el activo existente. |
| Baja con ticket abierto | Advertencia; se permite. |
| Cerrar conteo con lecturas sin sincronizar | Se bloquea con aviso. |
| Sin conexión en alta, mover o baja | Acción deshabilitada con mensaje. |

## 7. Pruebas

- Unitarias: `resolverLectura`, `clasificarLectura`, `conciliarConteo`, el formato y consecutivo del tag, los
  generadores de etiquetas, del acta de baja y del reporte de auditoría, y la migración de `ubicacion` a sitio y área.
- Servidor: consecutivo de tags y folios sin duplicados, sincronización idempotente, permisos nuevos, baja y
  reversión.
- UI: flujo de lectura simulando teclado más Enter, alta desde lectura desconocida, lote de bajas.
- Validación del proyecto en cada grupo de cambios: `npx tsc -b` · `npx eslint <archivos>` · `npm run test:ui` ·
  `npm run build`.

## 8. Fases de entrega

1. **Identificación**: catálogo de sitios y áreas más CORP, campos nuevos, migración, formato de tag, etiquetas por
   lote y búsqueda por QR, tag o serie.
2. **Modo campo, alta y baja**: pantalla para el Urovo, alta, mover, bajas en lote con acta, permisos y guía de
   configuración.
3. **Auditoría física**: conteo sin conexión, sincronización, conciliación, reporte y tablero.

Cada fase se entrega y se puede usar por separado. Cada una tiene su propio plan de implementación.
