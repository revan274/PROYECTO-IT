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
