# Fase 1 — Identificación de activos (sitio, área, tag y etiquetas por lote) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada activo tenga sitio y área de catálogo y un tag permanente `PREFIJO-NNNNN`; que el inventario existente se pueda migrar a sitio y área en bloque; que las etiquetas QR se impriman por lotes por sitio; y que cualquier lector (Urovo en modo teclado o cámara) encuentre un activo por QR, tag o serie.

**Architecture:** Las reglas puras de identidad (prefijos, áreas, tags, sugerencias) viven en `shared/asset-identity.js`, compartido por servidor y frontend, igual que `shared/asset-relations.js`. El servidor asigna el consecutivo de tag dentro de `updateDb` (lock global del documento JSONB) usando `db.meta.nextAssetTagNumber`. El frontend agrega una función pura de resolución de lecturas, un generador puro de hoja de etiquetas en `src/reports/`, y dos hooks coordinadores en `src/hooks/actions/` que reciben sus dependencias por parámetros.

**Tech Stack:** Node 20 + Express 4 (`node --test`), React 19 + TypeScript + Vite + Tailwind 4 (`vitest`), `qrcode.react` 4.

**Spec:** `docs/superpowers/specs/2026-12-11-auditoria-activos-urovo-design.md` (secciones 2 y 8, Fase 1).

## Global Constraints

- Sitios: `TJ01`, `TJ02`, `TJ03`, `TC01`, `CEDIS` + nuevo `CORP` (Corporativo).
- Áreas iniciales: Cajas, Gerencia, Site/Rack, Recibo, Bodega, Oficinas, Piso de venta. En esta fase son una lista fija en código (`ASSET_AREAS`); hacerlas editables desde catálogos queda fuera de la Fase 1.
- Formato de tag: `PREFIJO-NNNNN`, consecutivo global de 5 dígitos con relleno de ceros. Ejemplo: `CPU-00042`.
- Prefijos: `CPU`, `LAP`, `MON`, `IMP`, `POS`, `BAS`, `SRV`, `RED`, `UPS`, `TEL`, `HH`, `OTR`.
- El sitio **no** forma parte del tag. Los tags existentes se conservan; el formato nuevo aplica solo a altas sin tag.
- Etiqueta de 50×25 mm: QR firmado (`mtiqr1…`) a la izquierda; tag grande, sitio · área y franja de color por prefijo a la derecha.
- Orden de resolución de lecturas: token QR firmado → tag exacto → número de serie (ambos sin distinguir mayúsculas).
- Design System: solo componentes de `src/components/ui/` (`Button`, `Input`, `Select`, `Badge`, `FilterChip`, `Toast`); el layout va en `className`; sin variantes de un solo consumidor; `bg-brand` / `text-brand` en lugar de hex.
- Reportes en `src/reports/` (funciones puras datos → HTML). Hooks coordinadores en `src/hooks/actions/` reciben dependencias por parámetros y no importan el store.
- Validación tras cada tarea: `npx tsc -b` · `npx eslint <archivos tocados>` · `npm run test:ui` · `npm run build`. En tareas de servidor, además `npm run test:server`.
- Commits en una rama propia (`feat/fase1-identificacion-activos`), no en `polish/favicon-y-metadatos`.

---

## Mapa de archivos

| Archivo | Acción | Responsabilidad |
|---|---|---|
| `shared/asset-identity.js` | Crear | Prefijos, áreas, `tagPrefixForTipo`, `formatAssetTag`, `parseAssetTagNumber`, `allocateAssetTag`, `normalizeAssetArea`, `suggestAssetArea`. |
| `shared/asset-identity.d.ts` | Crear | Tipos para el frontend. |
| `server/asset-identity.test.js` | Crear | Pruebas puras del módulo compartido. |
| `server/utils/helpers.js` | Modificar | `CORP` en `DEFAULT_BRANCH_CATALOG`. |
| `server/store.js` | Modificar | `CORP` en `DEFAULT_TICKET_BRANCHES`. |
| `server/index.js` | Modificar | `sitio`, `area` y `etiquetaImpresa` en `ASSET_FIELDS`, `normalizeAssetPayload` y `finalizeAsset`; tag opcional al crear. |
| `server/routes/activos.js` | Modificar | Tag automático, validación de sitio, filtros `sitio` y `sinEtiqueta`, `POST /ubicaciones`, `POST /qr-tokens`, `POST /etiquetas/impresas`. |
| `server/api.integration.test.js` | Modificar | Pruebas de las rutas nuevas. |
| `src/types/app.ts` | Modificar | Campos nuevos en `Activo` y `FormDataState`. |
| `src/constants/app.ts` | Modificar | `CORP` en `TICKET_BRANCHES`. |
| `src/components/modals/AssetFormModal.tsx` | Modificar | Selects de Sitio y Área; tag opcional. |
| `src/hooks/actions/useAssetActions.ts` | Modificar | Enviar `sitio` y `area`. |
| `src/utils/assetLookup.ts` (+ `.test.ts`) | Crear | `decodeAssetQrTokenId`, `resolveAssetScan`. |
| `src/hooks/useQrScanner.ts` | Modificar | Aceptar tag y serie además del QR firmado. |
| `src/hooks/actions/useAssetSiteAssignment.ts` (+ `.test.ts`) | Crear | Propuestas de sitio y área y aplicación en bloque. |
| `src/components/modals/AssetSiteAssignmentModal.tsx` | Crear | Asistente de migración. |
| `src/reports/assetLabelSheet.ts` (+ `.test.ts`) | Crear | HTML de la hoja de etiquetas (carta o térmica). |
| `src/hooks/actions/useAssetLabelBatch.ts` | Crear | Pide tokens, genera SVG de QR, abre la impresión y marca como impresas. |
| `src/components/modals/AssetLabelBatchModal.tsx` | Crear | Selección de sitio, solo sin etiqueta y formato. |
| `src/components/views/InventoryView.tsx` | Modificar | Filtro por sitio y botones "Asignar sitio/área" y "Etiquetas por lote". |
| `src/App.tsx` | Modificar | Conectar hooks y modales nuevos. |

---

### Task 0: Rama de trabajo

- [ ] **Step 1: Crear la rama desde `main` sin arrastrar los cambios de favicon**

La rama actual `polish/favicon-y-metadatos` tiene cambios en stage ajenos a esta fase. No los toques.

```powershell
git stash push --include-untracked -m "wip favicon"
git switch main
git pull
git switch -c feat/fase1-identificacion-activos
git checkout stash@{0} -- docs/superpowers/specs/2026-12-11-auditoria-activos-urovo-design.md docs/superpowers/plans/2026-12-11-fase1-identificacion-activos.md
git commit -m "docs: spec y plan de la fase 1 de identificación de activos"
```

Después, el usuario decide cuándo recuperar su trabajo de favicon (`git switch polish/favicon-y-metadatos` y `git stash pop`). **No hagas `stash pop` en esta rama.**

---

### Task 1: Módulo compartido de identidad de activos

**Files:**
- Create: `shared/asset-identity.js`
- Create: `shared/asset-identity.d.ts`
- Test: `server/asset-identity.test.js`

**Interfaces:**
- Produces:
  - `ASSET_TAG_PREFIXES: ReadonlyArray<{ prefix: string; label: string; color: string }>`
  - `ASSET_AREAS: readonly string[]`
  - `tagPrefixForTipo(tipo: string): string` → uno de los prefijos; `'OTR'` si no reconoce el tipo.
  - `formatAssetTag(prefix: string, n: number): string` → `'CPU-00042'`.
  - `parseAssetTagNumber(tag: string): number | null` → número si el tag tiene formato nuevo; si no, `null`.
  - `allocateAssetTag(db: { meta: Record<string, unknown>; activos: Array<{ tag?: string }> }, tipo: string): string` → muta `db.meta.nextAssetTagNumber`.
  - `normalizeAssetArea(value: string): string` → área canónica o `''`.
  - `suggestAssetArea(text: string): string` → área canónica o `''`.
  - `assetPrefixColor(prefix: string): string` → hex de la franja.

- [ ] **Step 1: Escribir la prueba que falla**

`server/asset-identity.test.js`:

```js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ASSET_AREAS,
  ASSET_TAG_PREFIXES,
  allocateAssetTag,
  assetPrefixColor,
  formatAssetTag,
  normalizeAssetArea,
  parseAssetTagNumber,
  suggestAssetArea,
  tagPrefixForTipo,
} from '../shared/asset-identity.js';

test('los prefijos son exactamente los del spec', () => {
  assert.deepEqual(
    ASSET_TAG_PREFIXES.map((item) => item.prefix),
    ['CPU', 'LAP', 'MON', 'IMP', 'POS', 'BAS', 'SRV', 'RED', 'UPS', 'TEL', 'HH', 'OTR'],
  );
  assert.deepEqual(ASSET_AREAS, ['Cajas', 'Gerencia', 'Site/Rack', 'Recibo', 'Bodega', 'Oficinas', 'Piso de venta']);
});

test('tagPrefixForTipo reconoce tipos comunes sin acentos ni mayúsculas', () => {
  assert.equal(tagPrefixForTipo('Laptop'), 'LAP');
  assert.equal(tagPrefixForTipo('PC Escritorio'), 'CPU');
  assert.equal(tagPrefixForTipo('Báscula'), 'BAS');
  assert.equal(tagPrefixForTipo('Impresora de tickets'), 'IMP');
  assert.equal(tagPrefixForTipo('Handheld Urovo'), 'HH');
  assert.equal(tagPrefixForTipo('Switch'), 'RED');
  assert.equal(tagPrefixForTipo('No Break'), 'UPS');
  assert.equal(tagPrefixForTipo('POS'), 'POS');
  assert.equal(tagPrefixForTipo('Servidor'), 'SRV');
  assert.equal(tagPrefixForTipo('Teléfono IP'), 'TEL');
  assert.equal(tagPrefixForTipo('Monitor'), 'MON');
  assert.equal(tagPrefixForTipo('Proyector'), 'OTR');
  assert.equal(tagPrefixForTipo(''), 'OTR');
});

test('formatAssetTag y parseAssetTagNumber son inversos y rechazan tags legacy', () => {
  assert.equal(formatAssetTag('CPU', 42), 'CPU-00042');
  assert.equal(parseAssetTagNumber('CPU-00042'), 42);
  assert.equal(parseAssetTagNumber('hh-00007'), 7);
  assert.equal(parseAssetTagNumber('POS-001'), null);
  assert.equal(parseAssetTagNumber('LAP-INT-900'), null);
  assert.equal(parseAssetTagNumber('XYZ-00001'), null);
});

test('allocateAssetTag es consecutivo global y nunca reutiliza un número', () => {
  const db = { meta: { nextId: 10 }, activos: [{ tag: 'POS-001' }, { tag: 'MON-00009' }] };
  assert.equal(allocateAssetTag(db, 'Laptop'), 'LAP-00010');
  assert.equal(allocateAssetTag(db, 'Monitor'), 'MON-00011');
  db.activos = [];
  assert.equal(allocateAssetTag(db, 'POS'), 'POS-00012');
  assert.equal(db.meta.nextAssetTagNumber, 13);
});

test('normalizeAssetArea y suggestAssetArea devuelven áreas canónicas', () => {
  assert.equal(normalizeAssetArea('site/rack'), 'Site/Rack');
  assert.equal(normalizeAssetArea('PISO DE VENTA'), 'Piso de venta');
  assert.equal(normalizeAssetArea('Azotea'), '');
  assert.equal(suggestAssetArea('Caja Rápida 1'), 'Cajas');
  assert.equal(suggestAssetArea('Frutas y Verduras'), 'Piso de venta');
  assert.equal(suggestAssetArea('Site'), 'Site/Rack');
  assert.equal(suggestAssetArea('Almacén general'), 'Bodega');
  assert.equal(suggestAssetArea('Recepción de mercancía'), 'Recibo');
  assert.equal(suggestAssetArea('Oficina de Gerencia'), 'Gerencia');
  assert.equal(suggestAssetArea('Contabilidad'), 'Oficinas');
  assert.equal(suggestAssetArea('???'), '');
});

test('assetPrefixColor devuelve un color por prefijo y uno neutro por defecto', () => {
  assert.match(assetPrefixColor('CPU'), /^#[0-9A-F]{6}$/);
  assert.equal(assetPrefixColor('ZZZ'), assetPrefixColor('OTR'));
});
```

- [ ] **Step 2: Correr la prueba y verificar que falla**

Run: `node --test server/asset-identity.test.js`
Expected: FAIL con `Cannot find module '../shared/asset-identity.js'`.

- [ ] **Step 3: Implementar `shared/asset-identity.js`**

```js
// Identidad física de un activo: prefijo de tag, consecutivo y área.
// Compartido por servidor y frontend. Funciones puras, salvo allocateAssetTag, que muta db.meta
// y por eso solo debe llamarse dentro de updateDb (lock global del documento).

export const ASSET_TAG_PREFIXES = Object.freeze([
  { prefix: 'CPU', label: 'Computadora', color: '#2563EB' },
  { prefix: 'LAP', label: 'Laptop', color: '#7C3AED' },
  { prefix: 'MON', label: 'Monitor', color: '#0891B2' },
  { prefix: 'IMP', label: 'Impresora', color: '#DB2777' },
  { prefix: 'POS', label: 'Punto de venta', color: '#F58220' },
  { prefix: 'BAS', label: 'Báscula', color: '#65A30D' },
  { prefix: 'SRV', label: 'Servidor', color: '#DC2626' },
  { prefix: 'RED', label: 'Red', color: '#0D9488' },
  { prefix: 'UPS', label: 'UPS / No break', color: '#CA8A04' },
  { prefix: 'TEL', label: 'Telefonía', color: '#4F46E5' },
  { prefix: 'HH', label: 'Handheld', color: '#8CC63F' },
  { prefix: 'OTR', label: 'Otro', color: '#64748B' },
]);

export const ASSET_AREAS = Object.freeze([
  'Cajas', 'Gerencia', 'Site/Rack', 'Recibo', 'Bodega', 'Oficinas', 'Piso de venta',
]);

const PREFIX_SET = new Set(ASSET_TAG_PREFIXES.map((item) => item.prefix));
const TAG_PATTERN = /^([A-Z]{2,3})-(\d{5})$/;

function fold(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

function tokensOf(value) {
  return fold(value).split(/[^a-z0-9]+/).filter(Boolean);
}

// Orden importante: lo más específico primero (HH antes que POS por "terminal").
// Una regla con espacio se busca como frase; sin espacio, como palabra completa.
const PREFIX_RULES = [
  ['HH', ['handheld', 'urovo', 'colector', 'pda', 'terminal portatil']],
  ['LAP', ['laptop', 'portatil', 'notebook']],
  ['BAS', ['bascula', 'balanza']],
  ['IMP', ['impresora', 'printer', 'multifuncional', 'etiquetadora']],
  ['MON', ['monitor', 'pantalla']],
  ['SRV', ['servidor', 'server', 'nas']],
  ['RED', ['switch', 'router', 'firewall', 'modem', 'ap', 'access point', 'antena']],
  ['UPS', ['ups', 'nobreak', 'no break', 'regulador']],
  ['TEL', ['telefono', 'conmutador', 'telefonia']],
  ['POS', ['pos', 'terminal punto de venta', 'caja registradora']],
  ['CPU', ['cpu', 'pc', 'desktop', 'computadora', 'escritorio', 'all in one']],
];

function matchesRule(text, tokens, keyword) {
  return keyword.includes(' ') ? text.includes(keyword) : tokens.includes(keyword);
}

export function tagPrefixForTipo(tipo) {
  const text = fold(tipo);
  const tokens = tokensOf(tipo);
  for (const [prefix, keywords] of PREFIX_RULES) {
    if (keywords.some((keyword) => matchesRule(text, tokens, keyword))) return prefix;
  }
  return 'OTR';
}

export function formatAssetTag(prefix, n) {
  return `${prefix}-${String(Math.trunc(n)).padStart(5, '0')}`;
}

export function parseAssetTagNumber(tag) {
  const match = String(tag || '').trim().toUpperCase().match(TAG_PATTERN);
  if (!match || !PREFIX_SET.has(match[1])) return null;
  return Number(match[2]);
}

export function allocateAssetTag(db, tipo) {
  const maxUsed = (db.activos || []).reduce((max, asset) => {
    const n = parseAssetTagNumber(asset?.tag);
    return n !== null && n > max ? n : max;
  }, 0);
  const stored = Math.trunc(Number(db.meta?.nextAssetTagNumber) || 0);
  const next = Math.max(stored, maxUsed + 1, 1);
  db.meta.nextAssetTagNumber = next + 1;
  return formatAssetTag(tagPrefixForTipo(tipo), next);
}

export function normalizeAssetArea(value) {
  const key = fold(value);
  if (!key) return '';
  return ASSET_AREAS.find((area) => fold(area) === key) || '';
}

const AREA_RULES = [
  ['Gerencia', ['gerencia', 'gerente']],
  ['Cajas', ['caja', 'cajas', 'checkout', 'linea de cajas']],
  ['Site/Rack', ['site', 'rack', 'servidores', 'cuarto de sistemas', 'sistemas']],
  ['Recibo', ['recibo', 'recibos', 'recepcion', 'anden']],
  ['Bodega', ['bodega', 'almacen']],
  ['Oficinas', ['oficina', 'oficinas', 'contabilidad', 'rh', 'administracion', 'corporativo']],
  ['Piso de venta', ['piso', 'venta', 'frutas', 'verduras', 'carnes', 'carniceria', 'panaderia', 'salchichoneria', 'abarrotes', 'farmacia']],
];

export function suggestAssetArea(text) {
  const folded = fold(text);
  const tokens = tokensOf(text);
  for (const [area, keywords] of AREA_RULES) {
    if (keywords.some((keyword) => matchesRule(folded, tokens, keyword))) return area;
  }
  return '';
}

export function assetPrefixColor(prefix) {
  const found = ASSET_TAG_PREFIXES.find((item) => item.prefix === prefix);
  return (found || ASSET_TAG_PREFIXES[ASSET_TAG_PREFIXES.length - 1]).color;
}
```

- [ ] **Step 4: Crear `shared/asset-identity.d.ts`**

```ts
export interface AssetTagPrefix { prefix: string; label: string; color: string }
export const ASSET_TAG_PREFIXES: ReadonlyArray<AssetTagPrefix>;
export const ASSET_AREAS: readonly string[];
export function tagPrefixForTipo(tipo: string): string;
export function formatAssetTag(prefix: string, n: number): string;
export function parseAssetTagNumber(tag: string): number | null;
export function allocateAssetTag(
  db: { meta: Record<string, unknown>; activos: Array<{ tag?: string }> },
  tipo: string,
): string;
export function normalizeAssetArea(value: string): string;
export function suggestAssetArea(text: string): string;
export function assetPrefixColor(prefix: string): string;
```

- [ ] **Step 5: Correr la prueba y verificar que pasa**

Run: `node --test server/asset-identity.test.js`
Expected: PASS (6 tests).

- [ ] **Step 6: Lint y commit**

```powershell
npx eslint shared/asset-identity.js server/asset-identity.test.js
git add shared/asset-identity.js shared/asset-identity.d.ts server/asset-identity.test.js
git commit -m "feat(activos): módulo compartido de identidad (prefijos, áreas y tag consecutivo)"
```

---

### Task 2: Servidor — sitio, área, CORP y tag automático al crear

**Files:**
- Modify: `server/utils/helpers.js:39-45` (`DEFAULT_BRANCH_CATALOG`)
- Modify: `server/store.js:45-51` (`DEFAULT_TICKET_BRANCHES`)
- Modify: `server/index.js:188-193` (`ASSET_FIELDS`), `:427-495` (`normalizeAssetPayload`), `:497-532` (`finalizeAsset`)
- Modify: `server/routes/activos.js` (`POST /`, `PATCH /:id`)
- Test: `server/api.integration.test.js`

**Interfaces:**
- Consumes: `allocateAssetTag`, `normalizeAssetArea` (Task 1); `getBranchCodesFromCatalog(db): Set<string>` (ya existe en `server/utils/helpers.js`).
- Produces: el activo persistido y devuelto por la API tiene `sitio: string` (código o `''`), `area: string` (área canónica o `''`) y `etiquetaImpresa: boolean`. `POST /api/activos` sin `tag` responde 201 con un tag `PREFIJO-NNNNN`. Un `sitio` que no está entre las sucursales activas responde 400 `Sitio no válido`.

- [ ] **Step 1: Escribir la prueba de integración que falla**

Agregar al final de `server/api.integration.test.js` (el catálogo de la prueba solo tiene `TJ01`):

```js
test('POST /api/activos sin tag asigna PREFIJO-NNNNN y guarda sitio y área', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const base = {
    tipo: 'Laptop',
    marca: 'HP',
    modelo: 'ProBook 440',
    ubicacion: 'Escritorio gerente',
    serial: 'SN-FASE1-0001',
    sitio: 'tj01',
    area: 'gerencia',
  };

  const first = await requestJson('/api/activos', { method: 'POST', token: session.token, body: base });
  assert.equal(first.response.status, 201, JSON.stringify(first.data));
  assert.match(first.data.tag, /^LAP-\d{5}$/);
  assert.equal(first.data.sitio, 'TJ01');
  assert.equal(first.data.area, 'Gerencia');
  assert.equal(first.data.etiquetaImpresa, false);

  const second = await requestJson('/api/activos', {
    method: 'POST',
    token: session.token,
    body: { ...base, tipo: 'Monitor', serial: 'SN-FASE1-0002' },
  });
  assert.equal(second.response.status, 201, JSON.stringify(second.data));
  assert.match(second.data.tag, /^MON-\d{5}$/);
  assert.equal(Number(second.data.tag.slice(4)), Number(first.data.tag.slice(4)) + 1);

  const badSite = await requestJson('/api/activos', {
    method: 'POST',
    token: session.token,
    body: { ...base, serial: 'SN-FASE1-0003', sitio: 'CEDIS' },
  });
  assert.equal(badSite.response.status, 400);
  assert.match(badSite.data.error, /Sitio no válido/);

  const badArea = await requestJson('/api/activos', {
    method: 'POST',
    token: session.token,
    body: { ...base, serial: 'SN-FASE1-0004', area: 'Azotea' },
  });
  assert.equal(badArea.response.status, 400);
  assert.match(badArea.data.error, /Área no válida/);
});
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `node --test --test-name-pattern="sin tag asigna" server/api.integration.test.js`
Expected: FAIL; la primera aserción recibe 400 `Campos requeridos incompletos para activo` porque hoy el tag es obligatorio.

- [ ] **Step 3: Agregar CORP a los catálogos por defecto**

En `server/utils/helpers.js`, dentro de `DEFAULT_BRANCH_CATALOG`, y en `server/store.js`, dentro de `DEFAULT_TICKET_BRANCHES`, agregar después de la línea de `CEDIS`:

```js
  { code: 'CORP', name: 'Corporativo', activo: true },
```

> Esto solo afecta instalaciones nuevas. En producción, el catálogo ya guardado no cambia: el administrador agrega `CORP – Corporativo` desde Catálogos → Sucursales (la pantalla actual lo permite). Anótalo en el resumen del PR.

- [ ] **Step 4: Campos nuevos en `server/index.js`**

En `ASSET_FIELDS`, agregar `'sitio', 'area'` al final de la lista (así `mergeAsset` y la importación los respetan). `etiquetaImpresa` **no** entra en `ASSET_FIELDS`, porque solo la cambia el endpoint de la Task 3.

Agregar el import al inicio del archivo:

```js
import { normalizeAssetArea } from '../shared/asset-identity.js';
```

En `normalizeAssetPayload`:

1. Reemplazar la validación de no-importación:

```js
  } else {
    if (!tipo || !marca || !ubicacion || !serial) {
      errors.push('Campos requeridos incompletos para activo');
    }
  }
```

(se quita `!tag`: el tag pasa a ser opcional porque el servidor lo asigna).

2. Antes de `if (errors.length > 0)`, agregar:

```js
  const rawArea = asNonEmptyString(payload?.area);
  const area = normalizeAssetArea(rawArea);
  if (rawArea && !area) {
    errors.push('Área no válida');
  }
  const sitio = asNonEmptyString(payload?.sitio).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
```

3. En el objeto `normalized`, cambiar la línea de `tag` y agregar los campos nuevos:

```js
    tag: tag || (fromImport ? normalizeAssetTag(`${equipo || 'ACT'}-${payload?.rowNumber || Date.now()}`) : ''),
    sitio,
    area,
```

En `finalizeAsset`, reemplazar la primera línea del cuerpo después de la copia y agregar los campos nuevos:

```js
  copy.tag = normalizeAssetTag(copy.tag);
  copy.sitio = asNonEmptyString(copy.sitio).toUpperCase();
  copy.area = normalizeAssetArea(copy.area);
  copy.etiquetaImpresa = copy.etiquetaImpresa === true;
```

> `finalizeAsset` ya no inventa un tag con `Date.now()`. Las rutas que crean activos asignan el tag (Step 5) y la importación sigue generando el suyo en `normalizeAssetPayload` (`fromImport`).

- [ ] **Step 5: Tag automático y validación de sitio en `server/routes/activos.js`**

Agregar el import y extender el import existente de `../utils/helpers.js` (hoy solo trae `getRequestDb`):

```js
import { allocateAssetTag } from '../../shared/asset-identity.js';
import { getBranchCodesFromCatalog, getRequestDb } from '../utils/helpers.js';
```

Agregar dentro de `createActivosRouter`, antes de las rutas:

```js
  function invalidSite(db, sitio) {
    return Boolean(sitio) && !getBranchCodesFromCatalog(db).has(sitio);
  }
```

En `POST /`, dentro de `updateDb`, al inicio del callback:

```js
      if (invalidSite(db, normalized.sitio)) return { ok: false, code: 'INVALID_SITE' };
      if (!normalized.tag) normalized.tag = allocateAssetTag(db, normalized.tipo);
```

y después de la respuesta 409 existente:

```js
    if (!created?.ok && created?.code === 'INVALID_SITE') {
      return res.status(400).json({ error: 'Sitio no válido.' });
    }
```

En `PATCH /:id`, dentro de `updateDb`, después de `if (idx < 0) ...`:

```js
      if (invalidSite(db, normalized.sitio)) return { ok: false, code: 'INVALID_SITE' };
      if (!normalized.tag) normalized.tag = db.activos[idx].tag;
```

con la misma respuesta 400 para `INVALID_SITE` después de la de `CONFLICT`. Además, el `nextItem` debe conservar `etiquetaImpresa` del activo guardado:

```js
      const nextItem = { ...db.activos[idx], ...normalized, id, etiquetaImpresa: db.activos[idx].etiquetaImpresa === true };
```

- [ ] **Step 6: Correr las pruebas del servidor**

Run: `npm run test:server`
Expected: PASS, incluido el test nuevo y el existente `POST/PATCH /api/activos crea y actualiza activos persistidos` (ese sigue mandando tag explícito).

- [ ] **Step 7: Lint y commit**

```powershell
npx eslint server/index.js server/routes/activos.js server/utils/helpers.js server/store.js server/api.integration.test.js
git add server/index.js server/routes/activos.js server/utils/helpers.js server/store.js server/api.integration.test.js
git commit -m "feat(activos): sitio y área por catálogo, CORP y tag automático al dar de alta"
```

---

### Task 3: Servidor — filtros, asignación en bloque, tokens QR por lote y marca de impresas

**Files:**
- Modify: `server/routes/activos.js`
- Test: `server/api.integration.test.js`

**Interfaces:**
- Consumes: `normalizeAssetArea` (Task 1), `invalidSite` (Task 2), `buildSignedAssetQrToken` (ya inyectado en el router).
- Produces:
  - `GET /api/activos?sitio=TJ01&sinEtiqueta=1` filtra por sitio exacto (`sitio=SIN` devuelve los que no tienen sitio) y por `etiquetaImpresa !== true`.
  - `POST /api/activos/ubicaciones` body `{ items: Array<{ id: number; sitio: string; area: string }> }` → `{ updated: number }`. Permiso `activos.update`; máximo 500 items; 400 si algún sitio o área es inválido (no aplica nada).
  - `POST /api/activos/qr-tokens` body `{ ids: number[] }` → `{ tokens: Array<{ id: number; token: string }> }`. Bloqueado para `solicitante`; máximo 500 ids; ids inexistentes se omiten.
  - `POST /api/activos/etiquetas/impresas` body `{ ids: number[] }` → `{ updated: number }`. Permiso `activos.update`.

- [ ] **Step 1: Escribir la prueba de integración que falla**

```js
test('ubicaciones en bloque, tokens QR por lote y etiquetas impresas', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const createOne = async (serial) => {
    const created = await requestJson('/api/activos', {
      method: 'POST',
      token: session.token,
      body: { tipo: 'CPU', marca: 'Dell', ubicacion: 'Caja 2', serial },
    });
    assert.equal(created.response.status, 201, JSON.stringify(created.data));
    return created.data;
  };
  const a = await createOne('SN-LOTE-A');
  const b = await createOne('SN-LOTE-B');

  const sinSitio = await requestJson('/api/activos?sitio=SIN', { token: session.token });
  assert.ok(sinSitio.data.some((item) => item.id === a.id));

  const assigned = await requestJson('/api/activos/ubicaciones', {
    method: 'POST',
    token: session.token,
    body: { items: [{ id: a.id, sitio: 'TJ01', area: 'Cajas' }, { id: b.id, sitio: 'TJ01', area: 'cajas' }] },
  });
  assert.equal(assigned.response.status, 200, JSON.stringify(assigned.data));
  assert.equal(assigned.data.updated, 2);

  const rejected = await requestJson('/api/activos/ubicaciones', {
    method: 'POST',
    token: session.token,
    body: { items: [{ id: a.id, sitio: 'NOPE', area: 'Cajas' }] },
  });
  assert.equal(rejected.response.status, 400);

  const pending = await requestJson('/api/activos?sitio=TJ01&sinEtiqueta=1', { token: session.token });
  const pendingIds = pending.data.map((item) => item.id);
  assert.ok(pendingIds.includes(a.id) && pendingIds.includes(b.id));

  const tokens = await requestJson('/api/activos/qr-tokens', {
    method: 'POST',
    token: session.token,
    body: { ids: [a.id, b.id, 999999] },
  });
  assert.equal(tokens.response.status, 200, JSON.stringify(tokens.data));
  assert.equal(tokens.data.tokens.length, 2);
  assert.match(tokens.data.tokens[0].token, /^mtiqr1\./);

  const marked = await requestJson('/api/activos/etiquetas/impresas', {
    method: 'POST',
    token: session.token,
    body: { ids: [a.id] },
  });
  assert.equal(marked.data.updated, 1);

  const stillPending = await requestJson('/api/activos?sitio=TJ01&sinEtiqueta=1', { token: session.token });
  assert.equal(stillPending.data.some((item) => item.id === a.id), false);
  assert.equal(stillPending.data.some((item) => item.id === b.id), true);

  const readonly = await login(READONLY_USER.username, READONLY_PASSWORD);
  const forbidden = await requestJson('/api/activos/ubicaciones', {
    method: 'POST',
    token: readonly.token,
    body: { items: [{ id: a.id, sitio: 'TJ01', area: 'Cajas' }] },
  });
  assert.equal(forbidden.response.status, 403);
});
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `node --test --test-name-pattern="ubicaciones en bloque" server/api.integration.test.js`
Expected: FAIL; `POST /api/activos/ubicaciones` responde 404.

- [ ] **Step 3: Filtros en `GET /`**

En `GET /`, después del filtro de `tipo`:

```js
    const sitio = asNonEmptyString(req.query.sitio).toUpperCase();
    if (sitio === 'SIN') {
      list = list.filter((asset) => !asNonEmptyString(asset.sitio));
    } else if (sitio) {
      list = list.filter((asset) => asNonEmptyString(asset.sitio).toUpperCase() === sitio);
    }
    if (req.query.sinEtiqueta === '1') {
      list = list.filter((asset) => asset.etiquetaImpresa !== true);
    }
```

Agregar `asset.sitio` y `asset.area` a la lista `fields` de la búsqueda de texto.

- [ ] **Step 4: Rutas nuevas**

Agregar el import de `normalizeAssetArea` desde `../../shared/asset-identity.js` (junto al de `allocateAssetTag`) y estas rutas **antes** de `router.patch('/:id', …)`:

```js
  const BULK_MAX = 500;

  function parseIdList(value) {
    if (!Array.isArray(value)) return null;
    const ids = value.map((item) => toInt(item)).filter((id) => id !== null && id > 0);
    return ids.length > 0 && ids.length <= BULK_MAX ? Array.from(new Set(ids)) : null;
  }

  router.post('/ubicaciones', requireAuth, async (req, res, next) => {
    try {
      if (!ensurePermission(req, res, 'activos.update')) return;
      const { usuario } = getRequestActor(req);
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      if (items.length === 0 || items.length > BULK_MAX) {
        return res.status(400).json({ error: `Envía entre 1 y ${BULK_MAX} activos.` });
      }
      const parsed = items.map((item) => ({
        id: toInt(item?.id),
        sitio: asNonEmptyString(item?.sitio).toUpperCase(),
        area: normalizeAssetArea(item?.area),
      }));
      if (parsed.some((item) => item.id === null || !item.sitio || !item.area)) {
        return res.status(400).json({ error: 'Cada activo necesita id, sitio y área válidos.' });
      }

      const result = await updateDb((db) => {
        if (parsed.some((item) => invalidSite(db, item.sitio))) return { ok: false, code: 'INVALID_SITE' };
        let updated = 0;
        for (const item of parsed) {
          const asset = db.activos.find((candidate) => Number(candidate.id) === item.id);
          if (!asset) continue;
          asset.sitio = item.sitio;
          asset.area = item.area;
          updated += 1;
        }
        pushAuditWithContext(db, req, {
          accion: 'Asignación Sitio/Área',
          item: `${updated} activos`,
          cantidad: updated,
          usuario,
          modulo: 'activos',
          entidad: 'activo',
          meta: { ids: parsed.map((item) => item.id) },
        });
        return { ok: true, updated };
      });

      if (!result?.ok) return res.status(400).json({ error: 'Sitio no válido.' });
      return res.json({ updated: result.updated });
    } catch (error) {
      next(error);
    }
  });

  router.post('/qr-tokens', requireAuth, async (req, res, next) => {
    try {
      if (req.authUser?.rol === 'solicitante') {
        return res.status(403).json({ error: 'No autorizado para generar QR de activos.' });
      }
      const ids = parseIdList(req.body?.ids);
      if (!ids) return res.status(400).json({ error: `Envía entre 1 y ${BULK_MAX} ids.` });
      const db = await getRequestDb(req);
      const byId = new Map(db.activos.map((asset) => [Number(asset.id), asset]));
      const tokens = ids
        .map((id) => byId.get(id))
        .filter(Boolean)
        .map((asset) => ({ id: Number(asset.id), token: buildSignedAssetQrToken(asset).token }));
      return res.json({ tokens });
    } catch (error) {
      next(error);
    }
  });

  router.post('/etiquetas/impresas', requireAuth, async (req, res, next) => {
    try {
      if (!ensurePermission(req, res, 'activos.update')) return;
      const ids = parseIdList(req.body?.ids);
      if (!ids) return res.status(400).json({ error: `Envía entre 1 y ${BULK_MAX} ids.` });
      const wanted = new Set(ids);
      const updated = await updateDb((db) => {
        let count = 0;
        for (const asset of db.activos) {
          if (wanted.has(Number(asset.id)) && asset.etiquetaImpresa !== true) {
            asset.etiquetaImpresa = true;
            count += 1;
          }
        }
        return count;
      });
      return res.json({ updated });
    } catch (error) {
      next(error);
    }
  });
```

- [ ] **Step 5: Correr las pruebas del servidor**

Run: `npm run test:server`
Expected: PASS. Si `READONLY_USER` responde 401 en lugar de 403, revisa que esté en el seed de la prueba (líneas 62-70); `ensurePermission` responde 403 para `consulta`.

- [ ] **Step 6: Lint y commit**

```powershell
npx eslint server/routes/activos.js server/api.integration.test.js
git add server/routes/activos.js server/api.integration.test.js
git commit -m "feat(activos): filtros por sitio, asignación en bloque, tokens QR por lote y marca de etiquetas"
```

---

### Task 4: Frontend — tipos, CORP y formulario con Sitio y Área

**Files:**
- Modify: `src/types/app.ts:92-118` (`Activo`), `:466` (`FormDataState`)
- Modify: `src/constants/app.ts:89-95` (`TICKET_BRANCHES`)
- Modify: `src/components/modals/AssetFormModal.tsx`
- Modify: `src/hooks/actions/useAssetActions.ts:54-79`
- Modify: `src/components/views/InventoryView.tsx` (pasar `sitios` al modal)
- Modify: `src/App.tsx` (prop `sitios` y `canSubmit`)

**Interfaces:**
- Consumes: `ASSET_AREAS` desde `../../../shared/asset-identity.js`; `CatalogBranch[]` del catálogo (`useAppCatalogs`).
- Produces: `Activo.sitio?: string`, `Activo.area?: string`, `Activo.etiquetaImpresa?: boolean`; `FormDataState.sitio?: string`, `FormDataState.area?: string`; prop nueva `sitios: CatalogBranch[]` en `AssetFormModal`.

- [ ] **Step 1: Tipos**

En `Activo`, después de `ubicacion: string;`:

```ts
  sitio?: string;
  area?: string;
  etiquetaImpresa?: boolean;
```

En `FormDataState`, después de `ubicacion?: string;`:

```ts
  sitio?: string;
  area?: string;
```

En `TICKET_BRANCHES` (`src/constants/app.ts`), después de CEDIS:

```ts
  { code: 'CORP', name: 'Corporativo' },
```

- [ ] **Step 2: Escribir la prueba de UI que falla**

Crear `src/components/modals/AssetFormModal.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { AssetFormModal } from './AssetFormModal';

describe('AssetFormModal — sitio y área', () => {
  test('ofrece los sitios activos y las áreas fijas, y el tag es opcional', () => {
    const onChange = vi.fn();
    render(
      <AssetFormModal
        isOpen
        title="Nuevo activo"
        submitLabel="Guardar"
        formData={{}}
        isSaving={false}
        canSubmit
        onClose={() => {}}
        onSubmit={(event) => event.preventDefault()}
        onChange={onChange}
        sitios={[
          { code: 'TJ01', name: 'Sucursal Estrella', activo: true },
          { code: 'CORP', name: 'Corporativo', activo: true },
          { code: 'OLD', name: 'Cerrada', activo: false },
        ]}
      />,
    );

    // El proyecto no usa jest-dom: se comprueban propiedades nativas del elemento.
    const tag = screen.getByLabelText('Tag del activo') as HTMLInputElement;
    expect(tag.required).toBe(false);

    const sitio = screen.getByLabelText('Sitio') as HTMLSelectElement;
    expect(sitio.required).toBe(true);
    expect(screen.getByRole('option', { name: 'CORP - Corporativo' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'OLD - Cerrada' })).toBeNull();
    fireEvent.change(sitio, { target: { value: 'CORP' } });
    expect(onChange).toHaveBeenCalledWith({ sitio: 'CORP' });

    const area = screen.getByLabelText('Área');
    expect(screen.getByRole('option', { name: 'Site/Rack' })).toBeTruthy();
    fireEvent.change(area, { target: { value: 'Cajas' } });
    expect(onChange).toHaveBeenCalledWith({ area: 'Cajas' });
  });
});
```

- [ ] **Step 3: Correr y verificar que falla**

Run: `npx vitest run src/components/modals/AssetFormModal.test.tsx`
Expected: FAIL; `Unable to find a label with the text of: Sitio` y el tag sigue siendo `required`.

- [ ] **Step 4: Modificar `AssetFormModal.tsx`**

Agregar los imports:

```tsx
import { ASSET_AREAS } from '../../../shared/asset-identity.js';
import type { CatalogBranch, EstadoActivo, FormDataState } from '../../types/app';
```

(el import de `EstadoActivo, FormDataState` existente se sustituye por esta línea). Agregar `sitios: CatalogBranch[];` a `AssetFormModalProps` y desestructurar `sitios`.

Cambiar el texto de requeridos a:

```tsx
<p className="text-xs font-semibold text-text-subtle">Requeridos: Tipo, Marca, Serial, Sitio, Área, Ubicación. El tag se asigna solo si lo dejas vacío.</p>
```

En el `Input` del tag: quitar `required` y cambiar `placeholder="TAG *"` por `placeholder="TAG (automático)"`.

Agregar, inmediatamente después del primer `<div className="grid grid-cols-1 md:grid-cols-3 gap-4">…</div>` (tag / id interno / serial), una fila nueva:

```tsx
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                required
                aria-label="Sitio"
                value={formData.sitio || ''}
                variant="form"
                onChange={(e) => onChange({ sitio: e.target.value })}
              >
                <option value="">SITIO *</option>
                {sitios.filter((sitio) => sitio.activo !== false).map((sitio) => (
                  <option key={sitio.code} value={sitio.code}>{`${sitio.code} - ${sitio.name}`}</option>
                ))}
              </Select>
              <Select
                required
                aria-label="Área"
                value={formData.area || ''}
                variant="form"
                onChange={(e) => onChange({ area: e.target.value })}
              >
                <option value="">ÁREA *</option>
                {ASSET_AREAS.map((area) => (
                  <option key={area} value={area}>{area}</option>
                ))}
              </Select>
            </div>
```

`variant="form"` es el que ya usan los demás controles de este modal.

- [ ] **Step 5: Correr y verificar que pasa**

Run: `npx vitest run src/components/modals/AssetFormModal.test.tsx`
Expected: PASS.

- [ ] **Step 6: Enviar sitio y área y conectar la prop**

En `useAssetActions.ts`, dentro de `activoPayload`, después de `ubicacion`:

```ts
      sitio: formData.sitio || '',
      area: formData.area || '',
```

En `InventoryView.tsx`, agregar `sitios: CatalogBranch[]` a la interfaz de `assetFormModal` (busca `assetFormModal:` en las props) y pasar `sitios={assetFormModal.sitios}` al `<AssetFormModal …/>` (línea ~538). En `App.tsx` (bloque `assetFormModal={{`, línea ~2292) agregar `sitios: catalogos.sucursales,`; usa el nombre de variable con el que `App.tsx` ya recibe el catálogo de `useAppCatalogs` (busca `sucursales` en `App.tsx`).

- [ ] **Step 7: Validación completa y commit**

```powershell
npx tsc -b
npx eslint src/types/app.ts src/constants/app.ts src/components/modals/AssetFormModal.tsx src/components/modals/AssetFormModal.test.tsx src/hooks/actions/useAssetActions.ts src/components/views/InventoryView.tsx src/App.tsx
npm run test:ui
npm run build
git add src/types/app.ts src/constants/app.ts src/components/modals/AssetFormModal.tsx src/components/modals/AssetFormModal.test.tsx src/hooks/actions/useAssetActions.ts src/components/views/InventoryView.tsx src/App.tsx
git commit -m "feat(activos): sitio y área en el formulario y tag automático opcional"
```

---

### Task 5: Resolución de lecturas por QR, tag o serie

**Files:**
- Create: `src/utils/assetLookup.ts`
- Test: `src/utils/assetLookup.test.ts`
- Modify: `src/hooks/useQrScanner.ts` (`resolveQrPayload`)

**Interfaces:**
- Consumes: `extractSignedQrToken(value: string): string` de `src/utils/qrTokens.ts`.
- Produces:
  - `decodeAssetQrTokenId(token: string): number | null` decodifica `aid` del payload sin verificar la firma (solo para uso sin conexión).
  - `resolveAssetScan(code: string, activos: Activo[]): AssetScanResult`, donde
    `type AssetScanResult = { kind: 'token'; token: string; assetId: number | null; asset: Activo | null } | { kind: 'tag' | 'serial'; asset: Activo } | { kind: 'unknown'; code: string }`.

- [ ] **Step 1: Escribir la prueba que falla**

`src/utils/assetLookup.test.ts`:

```ts
import { describe, expect, test } from 'vitest';
import type { Activo } from '../types/app';
import { decodeAssetQrTokenId, resolveAssetScan } from './assetLookup';

// Así un Urovo (modo teclado) o la cámara encuentran el mismo activo por cualquiera
// de sus tres identificadores. Si el orden se rompe, un serie que coincide con un tag
// ajeno abriría el equipo equivocado.

function asset(partial: Partial<Activo>): Activo {
  return {
    id: 1, tag: 'CPU-00001', tipo: 'CPU', marca: 'Dell', ubicacion: 'Caja 1',
    estado: 'Operativo', serial: 'SN-1', fechaCompra: '2026-01-01', ...partial,
  };
}

function tokenFor(aid: number): string {
  const payload = btoa(JSON.stringify({ v: 1, t: 'activo', aid, iat: 1 }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `mtiqr1.${payload}.firmaFalsa_123`;
}

const activos = [
  asset({ id: 10, tag: 'CPU-00042', serial: '5CG1234XYZ' }),
  asset({ id: 11, tag: 'MON-00043', serial: 'CN0ABC' }),
];

describe('decodeAssetQrTokenId', () => {
  test('lee el aid del payload y rechaza basura', () => {
    expect(decodeAssetQrTokenId(tokenFor(10))).toBe(10);
    expect(decodeAssetQrTokenId('mtiqr1.@@@.x')).toBeNull();
    expect(decodeAssetQrTokenId('')).toBeNull();
  });
});

describe('resolveAssetScan', () => {
  test('un QR firmado (también dentro de una URL) resuelve por id', () => {
    const result = resolveAssetScan(`https://mesa.example/qr?token=${tokenFor(11)}`, activos);
    expect(result).toMatchObject({ kind: 'token', assetId: 11 });
    expect(result.kind === 'token' && result.asset?.tag).toBe('MON-00043');
  });

  test('un QR de un activo que no está en la lista local conserva el id', () => {
    expect(resolveAssetScan(tokenFor(99), activos)).toMatchObject({ kind: 'token', assetId: 99, asset: null });
  });

  test('el tag gana a la serie y no distingue mayúsculas ni espacios', () => {
    expect(resolveAssetScan('  cpu-00042\n', activos)).toMatchObject({ kind: 'tag', asset: { id: 10 } });
  });

  test('si no es tag, busca por número de serie', () => {
    expect(resolveAssetScan('cn0abc', activos)).toMatchObject({ kind: 'serial', asset: { id: 11 } });
  });

  test('lo demás es desconocido y conserva el código limpio', () => {
    expect(resolveAssetScan(' 7501234567890 ', activos)).toEqual({ kind: 'unknown', code: '7501234567890' });
  });
});
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `npx vitest run src/utils/assetLookup.test.ts`
Expected: FAIL con `Failed to resolve import "./assetLookup"`.

- [ ] **Step 3: Implementar `src/utils/assetLookup.ts`**

```ts
import type { Activo } from '../types/app';
import { extractSignedQrToken } from './qrTokens';

export type AssetScanResult =
  | { kind: 'token'; token: string; assetId: number | null; asset: Activo | null }
  | { kind: 'tag' | 'serial'; asset: Activo }
  | { kind: 'unknown'; code: string };

/** Lee el id del payload de un token mtiqr1 SIN verificar la firma. Solo para uso sin conexión. */
export function decodeAssetQrTokenId(token: string): number | null {
  const payload = String(token || '').split('.')[1];
  if (!payload || !/^[A-Za-z0-9_-]+$/.test(payload)) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const parsed = JSON.parse(atob(base64)) as { aid?: unknown };
    const aid = Number(parsed.aid);
    return Number.isSafeInteger(aid) && aid > 0 ? aid : null;
  } catch {
    return null;
  }
}

const key = (value: unknown) => String(value ?? '').trim().toUpperCase();

export function resolveAssetScan(code: string, activos: Activo[]): AssetScanResult {
  const clean = String(code || '').trim();
  const token = extractSignedQrToken(clean);
  if (token) {
    const assetId = decodeAssetQrTokenId(token);
    const asset = assetId === null ? null : activos.find((item) => Number(item.id) === assetId) || null;
    return { kind: 'token', token, assetId, asset };
  }
  const wanted = key(clean);
  if (wanted) {
    const byTag = activos.find((item) => key(item.tag) === wanted);
    if (byTag) return { kind: 'tag', asset: byTag };
    const bySerial = activos.find((item) => key(item.serial) === wanted);
    if (bySerial) return { kind: 'serial', asset: bySerial };
  }
  return { kind: 'unknown', code: clean };
}
```

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npx vitest run src/utils/assetLookup.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Usarlo en `useQrScanner.resolveQrPayload`**

Agregar el import `import { resolveAssetScan } from '../utils/assetLookup';` y, en `resolveQrPayload`, reemplazar el bloque desde `const signedToken = extractSignedQrToken(raw);` hasta el `return false;` del aviso "QR no reconocido" por:

```ts
    const scan = resolveAssetScan(raw, activos);
    if (scan.kind === 'tag' || scan.kind === 'serial') {
      onAssetResolved(scan.asset);
      showToast(`Activo ${scan.asset.tag} encontrado por ${scan.kind === 'tag' ? 'tag' : 'número de serie'}`, 'success');
      return true;
    }
    if (scan.kind === 'unknown') {
      showToast('Código no registrado. Escanea el QR, el tag o el número de serie del equipo.', 'warning');
      return false;
    }
    const signedToken = scan.token;
```

El resto (validación en línea contra `/qr/resolve/…`) queda igual: un QR firmado se sigue verificando en el servidor. Cambia también el texto `'Escanea un QR firmado (mtiqr1).'` del `useEffect` por `'Escanea el QR, el tag o el número de serie.'`.

- [ ] **Step 6: Validación completa y commit**

```powershell
npx tsc -b
npx eslint src/utils/assetLookup.ts src/utils/assetLookup.test.ts src/hooks/useQrScanner.ts
npm run test:ui
npm run build
git add src/utils/assetLookup.ts src/utils/assetLookup.test.ts src/hooks/useQrScanner.ts
git commit -m "feat(activos): encontrar activos por QR, tag o número de serie"
```

---

### Task 6: Asistente de migración a sitio y área

**Files:**
- Create: `src/hooks/actions/useAssetSiteAssignment.ts`
- Test: `src/hooks/actions/useAssetSiteAssignment.test.ts`
- Create: `src/components/modals/AssetSiteAssignmentModal.tsx`
- Modify: `src/components/views/InventoryView.tsx` (botón y modal)
- Modify: `src/App.tsx` (conectar el hook)

**Interfaces:**
- Consumes: `suggestAssetArea`, `ASSET_AREAS` (Task 1); `resolveAssetBranchCode(asset, codes)` de `src/utils/assets.ts` (ya existe); `POST /api/activos/ubicaciones` (Task 3); `apiRequest`, `getApiErrorMessage` de `src/utils/api.ts`.
- Produces:
  - `export interface SiteAssignmentRow { id: number; tag: string; descripcion: string; ubicacion: string; sitio: string; area: string; incluir: boolean }`
  - `export function buildSiteAssignmentRows(activos: Activo[], branchCodes: ReadonlySet<string>): SiteAssignmentRow[]` (pura) devuelve solo los activos sin `sitio` o sin `area`; `incluir` es `true` cuando la propuesta trae sitio y área.
  - `export function useAssetSiteAssignment(deps: { activos: Activo[]; branchCodes: ReadonlySet<string>; showToast: (m: string, t?: ToastType) => void; refreshData: () => Promise<void> })` devuelve `{ rows, setRow(id, patch), applyAssignment(): Promise<boolean>, isApplying }`.

- [ ] **Step 1: Escribir la prueba que falla (función pura)**

`src/hooks/actions/useAssetSiteAssignment.test.ts`:

```ts
import { describe, expect, test } from 'vitest';
import type { Activo } from '../../types/app';
import { buildSiteAssignmentRows } from './useAssetSiteAssignment';

const codes = new Set(['TJ01', 'CEDIS', 'CORP']);
const base: Activo = {
  id: 1, tag: 'POS-001', tipo: 'POS', marca: 'IBM', ubicacion: 'TJ01 Caja Rápida 1',
  estado: 'Operativo', serial: 'S1', fechaCompra: '2022-01-01',
};

describe('buildSiteAssignmentRows', () => {
  test('propone sitio por código en la ubicación y área por palabras clave', () => {
    const [row] = buildSiteAssignmentRows([base], codes);
    expect(row).toMatchObject({ id: 1, sitio: 'TJ01', area: 'Cajas', incluir: true });
  });

  test('usa el departamento como sitio si es un código válido', () => {
    const [row] = buildSiteAssignmentRows([{ ...base, ubicacion: 'Site', departamento: 'cedis' }], codes);
    expect(row).toMatchObject({ sitio: 'CEDIS', area: 'Site/Rack', incluir: true });
  });

  test('sin propuesta completa queda desmarcado para revisión manual', () => {
    const [row] = buildSiteAssignmentRows([{ ...base, ubicacion: 'Frutas y Verduras' }], codes);
    expect(row).toMatchObject({ sitio: '', area: 'Piso de venta', incluir: false });
  });

  test('omite los activos que ya tienen sitio y área', () => {
    expect(buildSiteAssignmentRows([{ ...base, sitio: 'TJ01', area: 'Cajas' }], codes)).toEqual([]);
  });
});
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `npx vitest run src/hooks/actions/useAssetSiteAssignment.test.ts`
Expected: FAIL; el módulo no existe.

- [ ] **Step 3: Implementar el hook**

`src/hooks/actions/useAssetSiteAssignment.ts`:

```ts
import { useCallback, useMemo, useState } from 'react';
import { suggestAssetArea } from '../../../shared/asset-identity.js';
import type { Activo, ToastType } from '../../types/app';
import { apiRequest, getApiErrorMessage } from '../../utils/api';
import { resolveAssetBranchCode } from '../../utils/assets';

export interface SiteAssignmentRow {
  id: number;
  tag: string;
  descripcion: string;
  ubicacion: string;
  sitio: string;
  area: string;
  incluir: boolean;
}

export function buildSiteAssignmentRows(activos: Activo[], branchCodes: ReadonlySet<string>): SiteAssignmentRow[] {
  return activos
    .filter((asset) => !asset.sitio || !asset.area)
    .map((asset) => {
      const sitio = asset.sitio || resolveAssetBranchCode(asset, branchCodes);
      const area = asset.area || suggestAssetArea(`${asset.ubicacion || ''} ${asset.departamento || ''}`);
      return {
        id: asset.id,
        tag: asset.tag,
        descripcion: [asset.tipo, asset.marca, asset.modelo].filter(Boolean).join(' '),
        ubicacion: asset.ubicacion || '',
        sitio,
        area,
        incluir: Boolean(sitio && area),
      };
    });
}

interface Deps {
  activos: Activo[];
  branchCodes: ReadonlySet<string>;
  showToast: (message: string, type?: ToastType) => void;
  refreshData: () => Promise<void>;
}

export function useAssetSiteAssignment({ activos, branchCodes, showToast, refreshData }: Deps) {
  const proposed = useMemo(() => buildSiteAssignmentRows(activos, branchCodes), [activos, branchCodes]);
  const [edits, setEdits] = useState<Record<number, Partial<SiteAssignmentRow>>>({});
  const [isApplying, setIsApplying] = useState(false);

  const rows = useMemo(
    () => proposed.map((row) => ({ ...row, ...edits[row.id] })),
    [proposed, edits],
  );

  const setRow = useCallback((id: number, patch: Partial<SiteAssignmentRow>) => {
    setEdits((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }, []);

  const applyAssignment = useCallback(async (): Promise<boolean> => {
    const items = rows
      .filter((row) => row.incluir && row.sitio && row.area)
      .map(({ id, sitio, area }) => ({ id, sitio, area }));
    if (items.length === 0) {
      showToast('Marca al menos un activo con sitio y área.', 'warning');
      return false;
    }
    setIsApplying(true);
    try {
      for (let start = 0; start < items.length; start += 500) {
        await apiRequest('/activos/ubicaciones', {
          method: 'POST',
          body: JSON.stringify({ items: items.slice(start, start + 500) }),
        });
      }
      setEdits({});
      await refreshData();
      showToast(`${items.length} activos con sitio y área asignados`, 'success');
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudo asignar sitio y área', 'error');
      return false;
    } finally {
      setIsApplying(false);
    }
  }, [refreshData, rows, showToast]);

  return { rows, setRow, applyAssignment, isApplying };
}
```

Confirma que `resolveAssetBranchCode` se exporta desde `src/utils/assets.ts` (lo importa `qrLabelReport.ts`). Si la firma de `refreshData` en `App.tsx` es otra (por ejemplo, recibe opciones), envuélvela al conectar: `refreshData: () => refreshAppData({ silent: true, force: true })`.

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npx vitest run src/hooks/actions/useAssetSiteAssignment.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Modal del asistente**

`src/components/modals/AssetSiteAssignmentModal.tsx`:

```tsx
import { ASSET_AREAS } from '../../../shared/asset-identity.js';
import type { SiteAssignmentRow } from '../../hooks/actions/useAssetSiteAssignment';
import type { CatalogBranch } from '../../types/app';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Select } from '../ui/Select';
import { ModalLayout } from './ModalLayout';

interface AssetSiteAssignmentModalProps {
  isOpen: boolean;
  rows: SiteAssignmentRow[];
  sitios: CatalogBranch[];
  isApplying: boolean;
  onClose: () => void;
  onRowChange: (id: number, patch: Partial<SiteAssignmentRow>) => void;
  onApply: () => void | Promise<unknown>;
}

export function AssetSiteAssignmentModal({
  isOpen, rows, sitios, isApplying, onClose, onRowChange, onApply,
}: AssetSiteAssignmentModalProps) {
  const selected = rows.filter((row) => row.incluir && row.sitio && row.area).length;
  const activeSites = sitios.filter((sitio) => sitio.activo !== false);

  return (
    <ModalLayout isOpen={isOpen} title="Asignar sitio y área" onClose={onClose} isBusy={isApplying} widthClassName="max-w-5xl">
      <div className="p-6 space-y-4">
        <p className="text-sm text-text-subtle">
          Propuesta a partir de la ubicación y el departamento. Revisa, corrige y aplica en bloque.
        </p>
        {rows.length === 0 ? (
          <EmptyState title="Todo el inventario tiene sitio y área" />
        ) : (
          <div className="max-h-[60vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-text-subtle">
                  <th className="p-2">Aplicar</th>
                  <th className="p-2">Activo</th>
                  <th className="p-2">Ubicación actual</th>
                  <th className="p-2">Sitio</th>
                  <th className="p-2">Área</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        aria-label={`Aplicar ${row.tag}`}
                        checked={row.incluir}
                        onChange={(event) => onRowChange(row.id, { incluir: event.target.checked })}
                      />
                    </td>
                    <td className="p-2">
                      <p className="font-semibold">{row.tag}</p>
                      <p className="text-xs text-text-subtle">{row.descripcion}</p>
                    </td>
                    <td className="p-2">{row.ubicacion || '—'}</td>
                    <td className="p-2">
                      <Select
                        aria-label={`Sitio de ${row.tag}`}
                        value={row.sitio}
                        variant="form"
                        onChange={(event) => onRowChange(row.id, { sitio: event.target.value, incluir: Boolean(event.target.value && row.area) })}
                      >
                        <option value="">Elegir…</option>
                        {activeSites.map((sitio) => <option key={sitio.code} value={sitio.code}>{sitio.code}</option>)}
                      </Select>
                    </td>
                    <td className="p-2">
                      <Select
                        aria-label={`Área de ${row.tag}`}
                        value={row.area}
                        variant="form"
                        onChange={(event) => onRowChange(row.id, { area: event.target.value, incluir: Boolean(row.sitio && event.target.value) })}
                      >
                        <option value="">Elegir…</option>
                        {ASSET_AREAS.map((area) => <option key={area} value={area}>{area}</option>)}
                      </Select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={isApplying}>Cerrar</Button>
          <Button variant="primary" onClick={() => void onApply()} disabled={isApplying || selected === 0}>
            {isApplying ? 'Aplicando…' : `Aplicar a ${selected} activos`}
          </Button>
        </div>
      </div>
    </ModalLayout>
  );
}
```

Variantes verificadas: `Button` acepta `primary | secondary | dark | …` (por defecto `secondary`); `Select` usa `variant="form"` por defecto; `EmptyState` recibe `title`. No crees variantes nuevas.

- [ ] **Step 6: Conectar en `InventoryView` y `App`**

En `App.tsx`, llamar al hook junto a `useAssetActions`:

```ts
  const siteAssignment = useAssetSiteAssignment({
    activos,
    branchCodes: activeTicketBranchCodes,
    showToast,
    refreshData: () => refreshAppData({ silent: true, force: true }),
  });
  const [showSiteAssignment, setShowSiteAssignment] = useState(false);
```

Pasar a `InventoryView` una prop nueva:

```ts
siteAssignment={{
  isOpen: showSiteAssignment,
  pendingCount: siteAssignment.rows.length,
  rows: siteAssignment.rows,
  sitios: <el mismo arreglo de sucursales usado en la Task 4>,
  isApplying: siteAssignment.isApplying,
  open: () => setShowSiteAssignment(true),
  onClose: () => setShowSiteAssignment(false),
  onRowChange: siteAssignment.setRow,
  onApply: siteAssignment.applyAssignment,
}}
```

En `InventoryView.tsx`, declarar el tipo de esa prop, mostrar el botón junto a las acciones de importación (solo si `canEdit`):

```tsx
<Button variant="secondary" onClick={siteAssignment.open}>
  Asignar sitio/área{siteAssignment.pendingCount > 0 ? ` (${siteAssignment.pendingCount})` : ''}
</Button>
```

y renderizar `<AssetSiteAssignmentModal … />` al lado de `<AssetFormModal … />`.

- [ ] **Step 7: Validación completa y commit**

```powershell
npx tsc -b
npx eslint src/hooks/actions/useAssetSiteAssignment.ts src/hooks/actions/useAssetSiteAssignment.test.ts src/components/modals/AssetSiteAssignmentModal.tsx src/components/views/InventoryView.tsx src/App.tsx
npm run test:ui
npm run build
git add src/hooks/actions/useAssetSiteAssignment.ts src/hooks/actions/useAssetSiteAssignment.test.ts src/components/modals/AssetSiteAssignmentModal.tsx src/components/views/InventoryView.tsx src/App.tsx
git commit -m "feat(activos): asistente para asignar sitio y área en bloque"
```

---

### Task 7: Hoja de etiquetas por lote

**Files:**
- Create: `src/reports/assetLabelSheet.ts`
- Test: `src/reports/assetLabelSheet.test.ts`
- Create: `src/hooks/actions/useAssetLabelBatch.ts`
- Create: `src/components/modals/AssetLabelBatchModal.tsx`
- Modify: `src/components/views/InventoryView.tsx`, `src/App.tsx`

**Interfaces:**
- Consumes: `assetPrefixColor`, `parseAssetTagNumber`, `tagPrefixForTipo` (Task 1); `POST /api/activos/qr-tokens` y `POST /api/activos/etiquetas/impresas` (Task 3); `escapeHtml` de `src/utils/format.ts`; `openAutoPrintLabelWindow(html: string): boolean` (ya usado en `App.tsx`; importa desde donde lo importe `App.tsx`).
- Produces:
  - `export type LabelSheetFormat = 'carta' | 'termica'`
  - `export interface LabelSheetItem { tag: string; sitio: string; area: string; descripcion: string; qrSvg: string }`
  - `export function buildAssetLabelSheetHtml(items: LabelSheetItem[], format: LabelSheetFormat, sitioNombre: string): string` (pura)
  - `export function useAssetLabelBatch(deps: { activos: Activo[]; showToast; refreshData; openPrintWindow: (html: string) => boolean; sitioNombre: (code: string) => string })` devuelve `{ printBatch(options: { sitio: string; soloSinEtiqueta: boolean; format: LabelSheetFormat }): Promise<boolean>; markPrinted(): Promise<void>; lastPrintedIds: number[]; isPrinting: boolean }`

- [ ] **Step 1: Escribir la prueba que falla**

`src/reports/assetLabelSheet.test.ts`:

```ts
import { describe, expect, test } from 'vitest';
import { buildAssetLabelSheetHtml } from './assetLabelSheet';

const item = {
  tag: 'CPU-00042',
  sitio: 'TJ01',
  area: 'Cajas',
  descripcion: 'Dell OptiPlex <3000>',
  qrSvg: '<svg data-test="qr"></svg>',
};

describe('buildAssetLabelSheetHtml', () => {
  test('carta: 50x25 mm, tag, sitio · área, franja de color y QR', () => {
    const html = buildAssetLabelSheetHtml([item, { ...item, tag: 'POS-00007' }], 'carta', 'Sucursal Estrella');
    expect(html).toContain('size: letter');
    expect(html).toContain('width: 50mm');
    expect(html).toContain('height: 25mm');
    expect(html).toContain('CPU-00042');
    expect(html).toContain('TJ01 · Cajas');
    expect(html).toContain('#2563EB');
    expect(html).toContain('#F58220');
    expect(html).toContain('<svg data-test="qr"></svg>');
    expect(html.match(/class="label"/g)).toHaveLength(2);
  });

  test('térmica: una etiqueta por página', () => {
    const html = buildAssetLabelSheetHtml([item], 'termica', 'Sucursal Estrella');
    expect(html).toContain('size: 50mm 25mm');
    expect(html).toContain('page-break-after: always');
  });

  test('escapa el texto pero no el SVG del QR', () => {
    const html = buildAssetLabelSheetHtml([item], 'carta', 'A&B');
    expect(html).toContain('Dell OptiPlex &lt;3000&gt;');
    expect(html).toContain('A&amp;B');
  });

  test('un tag legacy usa el color del prefijo inferido del tipo en la descripción', () => {
    const html = buildAssetLabelSheetHtml([{ ...item, tag: 'POS-001', descripcion: 'POS IBM' }], 'carta', 'X');
    expect(html).toContain('#F58220');
  });
});
```

- [ ] **Step 2: Correr y verificar que falla**

Run: `npx vitest run src/reports/assetLabelSheet.test.ts`
Expected: FAIL; el módulo no existe.

- [ ] **Step 3: Implementar `src/reports/assetLabelSheet.ts`**

```ts
import { assetPrefixColor, parseAssetTagNumber, tagPrefixForTipo } from '../../shared/asset-identity.js';
import { escapeHtml } from '../utils/format';

export type LabelSheetFormat = 'carta' | 'termica';

export interface LabelSheetItem {
  tag: string;
  sitio: string;
  area: string;
  descripcion: string;
  /** SVG del QR ya renderizado (confiable: lo genera qrcode.react en el cliente). */
  qrSvg: string;
}

function prefixOf(item: LabelSheetItem): string {
  const tag = item.tag.toUpperCase();
  if (parseAssetTagNumber(tag) !== null) return tag.split('-')[0];
  return tagPrefixForTipo(item.descripcion);
}

/**
 * Hoja de etiquetas 50x25 mm. Función pura: datos → HTML.
 * carta: rejilla en hoja carta; termica: una etiqueta por página.
 */
export function buildAssetLabelSheetHtml(items: LabelSheetItem[], format: LabelSheetFormat, sitioNombre: string): string {
  const page = format === 'carta'
    ? '@page { size: letter; margin: 10mm; } .sheet { display: grid; grid-template-columns: repeat(4, 50mm); gap: 2mm; }'
    : '@page { size: 50mm 25mm; margin: 0; } .label { page-break-after: always; }';

  const labels = items.map((item) => {
    const color = assetPrefixColor(prefixOf(item));
    const ubicacion = [item.sitio, item.area].filter(Boolean).join(' · ');
    return `<div class="label">
  <div class="qr">${item.qrSvg}</div>
  <div class="info">
    <p class="tag">${escapeHtml(item.tag)}</p>
    <p class="loc">${escapeHtml(ubicacion)}</p>
    <p class="desc">${escapeHtml(item.descripcion)}</p>
  </div>
  <div class="stripe" style="background:${color}"></div>
</div>`;
  }).join('\n');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Etiquetas ${escapeHtml(sitioNombre)}</title>
  <style>
    ${page}
    * { box-sizing: border-box; margin: 0; font-family: Arial, sans-serif; }
    .label { position: relative; width: 50mm; height: 25mm; display: flex; align-items: center; gap: 1.5mm; padding: 1.5mm 3.5mm 1.5mm 1.5mm; border: 0.2mm dashed #cbd5e1; overflow: hidden; }
    .qr { width: 21mm; height: 21mm; flex: none; }
    .qr svg { width: 100%; height: 100%; }
    .info { min-width: 0; }
    .tag { font-size: 11pt; font-weight: 700; letter-spacing: 0.3pt; }
    .loc { font-size: 7pt; font-weight: 600; }
    .desc { font-size: 6pt; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .stripe { position: absolute; right: 0; top: 0; bottom: 0; width: 2.5mm; }
  </style>
</head>
<body>
  <div class="sheet">
${labels}
  </div>
</body>
</html>`;
}
```

- [ ] **Step 4: Correr y verificar que pasa**

Run: `npx vitest run src/reports/assetLabelSheet.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Hook coordinador `src/hooks/actions/useAssetLabelBatch.ts`**

```ts
import { useCallback, useState } from 'react';
import type { Activo, ToastType } from '../../types/app';
import { buildAssetLabelSheetHtml, type LabelSheetFormat } from '../../reports/assetLabelSheet';
import { apiRequest, getApiErrorMessage } from '../../utils/api';

interface Deps {
  activos: Activo[];
  showToast: (message: string, type?: ToastType) => void;
  refreshData: () => Promise<void>;
  openPrintWindow: (html: string) => boolean;
  sitioNombre: (code: string) => string;
}

export interface LabelBatchOptions {
  sitio: string;
  soloSinEtiqueta: boolean;
  format: LabelSheetFormat;
}

export function selectAssetsForLabels(activos: Activo[], { sitio, soloSinEtiqueta }: Pick<LabelBatchOptions, 'sitio' | 'soloSinEtiqueta'>): Activo[] {
  return activos
    .filter((asset) => asset.sitio === sitio && (!soloSinEtiqueta || asset.etiquetaImpresa !== true))
    .sort((left, right) => `${left.area || ''}${left.tag}`.localeCompare(`${right.area || ''}${right.tag}`));
}

async function renderQrSvgs(tokens: Array<{ id: number; token: string }>): Promise<Map<number, string>> {
  const [{ createElement }, { renderToStaticMarkup }, { QRCodeSVG }] = await Promise.all([
    import('react'),
    import('react-dom/server'),
    import('qrcode.react'),
  ]);
  return new Map(tokens.map(({ id, token }) => [
    id,
    renderToStaticMarkup(createElement(QRCodeSVG, { value: token, size: 96, level: 'L', marginSize: 1 })),
  ]));
}

export function useAssetLabelBatch({ activos, showToast, refreshData, openPrintWindow, sitioNombre }: Deps) {
  const [isPrinting, setIsPrinting] = useState(false);
  const [lastPrintedIds, setLastPrintedIds] = useState<number[]>([]);

  const printBatch = useCallback(async (options: LabelBatchOptions): Promise<boolean> => {
    const selected = selectAssetsForLabels(activos, options).slice(0, 500);
    if (selected.length === 0) {
      showToast('No hay activos para etiquetar con ese filtro.', 'warning');
      return false;
    }
    setIsPrinting(true);
    try {
      const { tokens } = await apiRequest<{ tokens: Array<{ id: number; token: string }> }>('/activos/qr-tokens', {
        method: 'POST',
        body: JSON.stringify({ ids: selected.map((asset) => asset.id) }),
      });
      const svgs = await renderQrSvgs(tokens);
      const items = selected
        .filter((asset) => svgs.has(asset.id))
        .map((asset) => ({
          tag: asset.tag,
          sitio: asset.sitio || '',
          area: asset.area || '',
          descripcion: [asset.tipo, asset.marca, asset.modelo].filter(Boolean).join(' '),
          qrSvg: svgs.get(asset.id) || '',
        }));
      const html = buildAssetLabelSheetHtml(items, options.format, sitioNombre(options.sitio));
      if (!openPrintWindow(html)) {
        showToast('Permite ventanas emergentes para imprimir etiquetas', 'warning');
        return false;
      }
      setLastPrintedIds(selected.map((asset) => asset.id));
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudieron preparar las etiquetas', 'error');
      return false;
    } finally {
      setIsPrinting(false);
    }
  }, [activos, openPrintWindow, showToast, sitioNombre]);

  const markPrinted = useCallback(async () => {
    if (lastPrintedIds.length === 0) return;
    try {
      await apiRequest('/activos/etiquetas/impresas', {
        method: 'POST',
        body: JSON.stringify({ ids: lastPrintedIds }),
      });
      setLastPrintedIds([]);
      await refreshData();
      showToast('Etiquetas marcadas como impresas', 'success');
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudieron marcar las etiquetas', 'error');
    }
  }, [lastPrintedIds, refreshData, showToast]);

  return { printBatch, markPrinted, lastPrintedIds, isPrinting };
}
```

Agregar a `src/reports/assetLabelSheet.test.ts` (o a un `useAssetLabelBatch.test.ts` nuevo) la prueba de la selección:

```ts
import { selectAssetsForLabels } from '../hooks/actions/useAssetLabelBatch';

test('selectAssetsForLabels filtra por sitio y, opcionalmente, solo sin etiqueta', () => {
  const base = { tipo: 'CPU', marca: 'X', ubicacion: '', estado: 'Operativo' as const, serial: '', fechaCompra: '' };
  const activos = [
    { ...base, id: 1, tag: 'CPU-00002', sitio: 'TJ01', area: 'Cajas' },
    { ...base, id: 2, tag: 'CPU-00001', sitio: 'TJ01', area: 'Cajas', etiquetaImpresa: true },
    { ...base, id: 3, tag: 'CPU-00003', sitio: 'CEDIS', area: 'Bodega' },
  ];
  expect(selectAssetsForLabels(activos, { sitio: 'TJ01', soloSinEtiqueta: true }).map((a) => a.id)).toEqual([1]);
  expect(selectAssetsForLabels(activos, { sitio: 'TJ01', soloSinEtiqueta: false }).map((a) => a.id)).toEqual([2, 1]);
});
```

- [ ] **Step 6: Modal `src/components/modals/AssetLabelBatchModal.tsx`**

```tsx
import { useState } from 'react';
import type { LabelBatchOptions } from '../../hooks/actions/useAssetLabelBatch';
import type { CatalogBranch } from '../../types/app';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { ModalLayout } from './ModalLayout';

interface AssetLabelBatchModalProps {
  isOpen: boolean;
  sitios: CatalogBranch[];
  isPrinting: boolean;
  pendingToMark: number;
  countFor: (options: Pick<LabelBatchOptions, 'sitio' | 'soloSinEtiqueta'>) => number;
  onClose: () => void;
  onPrint: (options: LabelBatchOptions) => void | Promise<unknown>;
  onMarkPrinted: () => void | Promise<unknown>;
}

export function AssetLabelBatchModal({
  isOpen, sitios, isPrinting, pendingToMark, countFor, onClose, onPrint, onMarkPrinted,
}: AssetLabelBatchModalProps) {
  const activeSites = sitios.filter((sitio) => sitio.activo !== false);
  const [sitio, setSitio] = useState(activeSites[0]?.code || '');
  const [soloSinEtiqueta, setSoloSinEtiqueta] = useState(true);
  const [format, setFormat] = useState<LabelBatchOptions['format']>('carta');
  const total = sitio ? countFor({ sitio, soloSinEtiqueta }) : 0;

  return (
    <ModalLayout isOpen={isOpen} title="Etiquetas por lote" onClose={onClose} isBusy={isPrinting} widthClassName="max-w-lg">
      <div className="p-6 space-y-4">
        <Select aria-label="Sitio" value={sitio} variant="form" onChange={(event) => setSitio(event.target.value)}>
          {activeSites.map((item) => <option key={item.code} value={item.code}>{`${item.code} - ${item.name}`}</option>)}
        </Select>
        <Select aria-label="Formato" value={format} variant="form" onChange={(event) => setFormat(event.target.value as LabelBatchOptions['format'])}>
          <option value="carta">Hoja carta de etiquetas</option>
          <option value="termica">Impresora térmica 50×25 mm</option>
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={soloSinEtiqueta} onChange={(event) => setSoloSinEtiqueta(event.target.checked)} />
          Solo activos sin etiqueta
        </label>
        <p className="text-sm text-text-subtle">{total} etiquetas (máximo 500 por lote).</p>
        <div className="flex flex-wrap justify-end gap-3">
          {pendingToMark > 0 && (
            <Button variant="secondary" onClick={() => void onMarkPrinted()}>
              {`Marcar ${pendingToMark} como impresas`}
            </Button>
          )}
          <Button variant="primary" onClick={() => void onPrint({ sitio, soloSinEtiqueta, format })} disabled={isPrinting || total === 0}>
            {isPrinting ? 'Preparando…' : 'Imprimir'}
          </Button>
        </div>
      </div>
    </ModalLayout>
  );
}
```


- [ ] **Step 7: Conectar en `App` e `InventoryView`**

En `App.tsx`:

```ts
  const labelBatch = useAssetLabelBatch({
    activos,
    showToast,
    refreshData: () => refreshAppData({ silent: true, force: true }),
    openPrintWindow: openAutoPrintLabelWindow,
    sitioNombre: (code) => <sucursales>.find((item) => item.code === code)?.name || code,
  });
  const [showLabelBatch, setShowLabelBatch] = useState(false);
```

(`<sucursales>` es el mismo arreglo de catálogo de la Task 4). Pasar a `InventoryView` la prop `labelBatch={{ isOpen: showLabelBatch, open: () => setShowLabelBatch(true), onClose: () => setShowLabelBatch(false), sitios, isPrinting: labelBatch.isPrinting, pendingToMark: labelBatch.lastPrintedIds.length, countFor: (options) => selectAssetsForLabels(activos, options).length, onPrint: labelBatch.printBatch, onMarkPrinted: labelBatch.markPrinted }}`. En `InventoryView`, el botón "Etiquetas por lote" va junto a "Asignar sitio/área" y el modal junto al de la Task 6.

- [ ] **Step 8: Filtro por sitio en el inventario**

En `InventoryView.tsx`, agrega un `Select` "Sitio" a los filtros existentes, con la opción "Todos", "Sin sitio" (`SIN`) y una opción por sucursal activa. El estado del filtro va en `useInventoryUiState` (junto a los filtros actuales de tipo y departamento), y el filtrado en el mismo lugar donde hoy se filtran tipo y departamento (busca en `useAssetDirectoryData.ts`). Agrega a `src/hooks/useAssetDirectoryData.test.ts` un caso con dos activos de sitios distintos: filtrar `TJ01` deja solo el de TJ01 y `SIN` deja solo el que no tiene sitio.

- [ ] **Step 9: Validación completa y commit**

```powershell
npx tsc -b
npx eslint src/reports/assetLabelSheet.ts src/reports/assetLabelSheet.test.ts src/hooks/actions/useAssetLabelBatch.ts src/components/modals/AssetLabelBatchModal.tsx src/components/views/InventoryView.tsx src/hooks/useInventoryUiState.ts src/hooks/useAssetDirectoryData.ts src/hooks/useAssetDirectoryData.test.ts src/App.tsx
npm run test:ui
npm run build
git add src/reports/assetLabelSheet.ts src/reports/assetLabelSheet.test.ts src/hooks/actions/useAssetLabelBatch.ts src/components/modals/AssetLabelBatchModal.tsx src/components/views/InventoryView.tsx src/hooks/useInventoryUiState.ts src/hooks/useAssetDirectoryData.ts src/hooks/useAssetDirectoryData.test.ts src/App.tsx
git commit -m "feat(activos): etiquetas QR por lote por sitio y filtro de inventario por sitio"
```

---

### Task 8: Verificación final en el navegador

- [ ] **Step 1: Suite completa**

```powershell
npm run test:server
npx tsc -b
npm run lint
npm run test:ui
npm run build
```

Expected: todo en verde. La cobertura de functions en CI tiene poco margen (0,35 puntos): si `test:ui:coverage` baja, agrega pruebas a las funciones nuevas antes de abrir el PR.

- [ ] **Step 2: Prueba manual con `npm run dev:full`**

1. Catálogos → Sucursales: agregar `CORP – Corporativo` si no aparece.
2. Inventario → "Asignar sitio/área": revisar propuestas, corregir dos y aplicar. El contador del botón baja.
3. Nuevo activo sin tag, tipo "Laptop", sitio CORP, área Oficinas: se crea `LAP-000NN`.
4. "Etiquetas por lote" → CORP, solo sin etiqueta, carta: se abre la hoja; escanear un QR con el celular devuelve `mtiqr1…`. "Marcar como impresas": la etiqueta deja de contarse.
5. Lector QR → entrada manual: escribir el tag `LAP-000NN` y luego el número de serie; los dos abren el activo.

- [ ] **Step 3: Push y PR (solo con el visto bueno del usuario)**

En el resumen del PR incluye: el paso manual de agregar `CORP` al catálogo de producción y que el área es una lista fija en esta fase.
