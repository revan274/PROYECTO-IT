import { verifySignedAssetQrToken } from './qr-token.js';
import { itamSchemaReady } from './itam-migrations.js';

export const CATALOG_KINDS = ['category', 'department', 'location', 'status'];
const catalogFields = { categoryId: 'category', departmentId: 'department', locationId: 'location', statusId: 'status' };
const textFields = {
  tipo: 80, marca: 100, modelo: 100, serial: 160, ubicacion: 160, responsable: 120,
  nombreVisible: 120, garantia: 200, comentarios: 2000, previousIdentifier: 160,
};
const assetFields = ['sitio', 'fechaCompra', 'valorAdquisicion', 'moneda', ...Object.keys(textFields), ...Object.keys(catalogFields)];

export class ItamError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function invalid(message) {
  return new ItamError(400, 'ITAM_INVALID_INPUT', message);
}

export function positiveId(value, label = 'ID') {
  const id = typeof value === 'number' || (typeof value === 'string' && /^[1-9]\d*$/.test(value)) ? Number(value) : 0;
  if (!Number.isSafeInteger(id) || id < 1) throw invalid(`${label} inválido.`);
  return id;
}

export function boundedText(value, max, label) {
  // PostgreSQL no admite caracteres NUL en texto ni JSONB.
  if (typeof value !== 'string' || value.trim().length > max || value.includes(String.fromCharCode(0))) {
    throw invalid(`${label} inválido.`);
  }
  return value.trim();
}

const normalized = (value) => String(value ?? '').trim().toUpperCase();

export function activeSite(db, value) {
  const code = boundedText(value, 12, 'Sucursal').toUpperCase();
  if (!(db.catalogos?.sucursales ?? []).some((row) => row.code === code && row.activo !== false)) {
    throw invalid('Selecciona una sucursal activa del catálogo.');
  }
  return code;
}

export function validateAssetPatch(body) {
  if (!body || Array.isArray(body) || typeof body !== 'object') throw invalid('Ficha inválida.');
  const entries = Object.entries(body);
  if (!entries.length || entries.some(([key]) => !assetFields.includes(key))) {
    throw invalid('Hay campos desconocidos o no editables en la ficha.');
  }
  const values = {};
  for (const [key, value] of entries) {
    if (key in textFields) values[key] = boundedText(value, textFields[key], key);
    if (key in catalogFields) values[key] = value === null ? null : positiveId(value, key);
    if (key === 'sitio') values[key] = boundedText(value, 12, key);
    if (key === 'fechaCompra') {
      const date = boundedText(value, 10, key);
      if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date)
        || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
        throw invalid('Fecha de adquisición inválida.');
      }
      values[key] = date;
    }
    if (key === 'valorAdquisicion') {
      if (value !== null && (typeof value !== 'string' || !/^\d{1,10}(\.\d{1,2})?$/.test(value))) throw invalid('Valor de adquisición inválido.');
      values[key] = value;
    }
    if (key === 'moneda') {
      const currency = boundedText(value, 3, key).toUpperCase();
      if (currency && !/^[A-Z]{3}$/.test(currency)) throw invalid('Moneda inválida.');
      values[key] = currency;
    }
  }
  return values;
}

export async function applyAssetPatch(client, db, previous, values) {
  const { sitio, garantia, valorAdquisicion, moneda, previousIdentifier, ...fields } = values;
  const next = { ...previous, itam: { ...previous.itam } };
  if (sitio !== undefined || !previous.id) next.sitio = activeSite(db, sitio ?? '');
  for (const [key, value] of Object.entries(fields)) {
    if (key in catalogFields) next.itam[key] = value;
    else next[key] = key === 'tipo' || key === 'serial' ? value.toUpperCase() : value;
  }
  if (!next.tipo || !next.marca || !next.ubicacion) throw invalid('Tipo, marca y ubicación física son obligatorios.');
  for (const [key, value] of Object.entries({ garantia, valorAdquisicion, moneda })) {
    if (value !== undefined) next.itam[key] = value;
  }
  if (next.itam.valorAdquisicion != null && !next.itam.moneda) throw invalid('Indica la moneda del valor de adquisición.');
  const ids = Object.keys(catalogFields).map((field) => next.itam[field]).filter(Boolean);
  const catalog = ids.length ? (await client.query('SELECT * FROM itam_catalog WHERE id = ANY($1::integer[])', [ids])).rows : [];
  for (const [field, kind] of Object.entries(catalogFields)) {
    const id = next.itam[field];
    if (!id) continue;
    const item = catalog.find((row) => row.id === id && row.kind === kind);
    const expectedSite = kind === 'department' || kind === 'location' ? next.sitio : '';
    const assignmentChanged = !previous.id || id !== previous.itam?.[field] || (expectedSite && next.sitio !== previous.sitio);
    if (!item || item.site !== expectedSite || (assignmentChanged && !item.active)) throw invalid(`Referencia de catálogo inválida: ${kind}.`);
    if (kind === 'department') next.departamento = item.code;
    if (kind === 'status' && assignmentChanged) next.estado = item.code === 'OPERATIVO' ? 'Operativo' : 'Falla';
  }
  if (values.departmentId === null) next.departamento = '';
  if (!previous.id) next.equipo = next.tipo;
  if (!previous.id && (!next.itam.categoryId || !next.itam.statusId || !next.itam.locationId || !next.itam.departmentId)) {
    throw invalid('Selecciona categoría, estado, departamento y ubicación.');
  }
  if (next.serial && db.activos.some((asset) => asset.id !== previous.id && normalized(asset.serial) === next.serial)
    && next.serial !== previous.serial) {
    throw new ItamError(409, 'ITAM_DUPLICATE_SERIAL', 'La serie ya existe en el inventario.');
  }
  return { next, previousIdentifier };
}

export async function ensureIdentity(client, asset, previousIdentifier) {
  // La transacción ya tiene el lock del documento; el SELECT evita gastar códigos al reintentar.
  let { rows: [identity] } = await client.query('SELECT * FROM itam_asset_identity WHERE asset_id = $1', [asset.id]);
  if (!identity) {
    ({ rows: [identity] } = await client.query('INSERT INTO itam_asset_identity(asset_id) VALUES ($1) RETURNING *', [asset.id]));
  }
  for (const [kind, raw] of [['TAG', asset.tag], ['PREVIOUS', previousIdentifier]]) {
    const value = normalized(raw);
    if (value && value.length <= 160) {
      const result = await client.query(`INSERT INTO itam_asset_identifier(asset_id, kind, value)
        VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [asset.id, kind, value]);
      if (kind === 'PREVIOUS') identity.aliasAdded = result.rowCount > 0;
    }
  }
  return identity;
}

export async function loadIdentityMap(client, assets) {
  if (!assets.length) return new Map();
  const labelsReady = await itamSchemaReady(client, 2);
  const { rows } = await client.query(`SELECT i.asset_id, i.public_code, ${labelsReady ? 'l.code' : 'NULL::text'} AS label_code,
    COALESCE(array_agg(a.value ORDER BY a.value) FILTER (WHERE a.kind = 'PREVIOUS'), '{}') AS previous_identifiers
    FROM itam_asset_identity i LEFT JOIN itam_asset_identifier a ON a.asset_id = i.asset_id
    ${labelsReady ? 'LEFT JOIN itam_asset_label_code l ON l.asset_id = i.asset_id' : ''}
    WHERE i.asset_id = ANY($1::bigint[]) GROUP BY i.asset_id ${labelsReady ? ', l.code' : ''}`, [assets.map(({ id }) => id)]);
  return new Map(rows.map((identity) => [Number(identity.asset_id), identity]));
}

export function assetSummary(asset, identity) {
  const { id, tag, tipo, marca, modelo, serial, sitio, ubicacion, departamento, responsable, estado } = asset;
  const classification = asset.itam || {};
  return {
    id, tag, tipo, marca, modelo, serial, sitio, ubicacion, departamento, responsable, estado,
    code: identity?.public_code || null, nombreVisible: asset.nombreVisible || '',
    labelCode: identity?.label_code || null,
    categoryId: classification.categoryId ?? null, departmentId: classification.departmentId ?? null,
    locationId: classification.locationId ?? null, statusId: classification.statusId ?? null,
  };
}

export function assetDetail(asset, identity, canEdit) {
  const result = assetSummary(asset, identity);
  return {
    ...result, fechaCompra: asset.fechaCompra || '', garantia: asset.itam?.garantia || '',
    previousIdentifiers: identity?.previous_identifiers || [],
    ...(canEdit ? {
      comentarios: asset.comentarios || '', valorAdquisicion: asset.itam?.valorAdquisicion ?? null,
      moneda: asset.itam?.moneda || '',
    } : {}),
  };
}

export async function resolveAssetCode(pool, db, raw) {
  const code = normalized(raw);
  if (await itamSchemaReady(pool, 2)) {
    const { rows: [primary] } = await pool.query('SELECT asset_id FROM itam_asset_label_code WHERE code=$1', [code]);
    if (primary) return db.activos.filter((asset) => asset.id === Number(primary.asset_id));
  }
  if (raw.startsWith('mtiqr1.')) {
    const signed = verifySignedAssetQrToken(raw);
    return signed.ok ? db.activos.filter((asset) => asset.id === signed.payload.aid) : [];
  }
  const { rows } = await pool.query(`SELECT asset_id FROM itam_asset_identity WHERE public_code = $1
    UNION SELECT asset_id FROM itam_asset_identifier WHERE value = $1`, [code]);
  const aliases = new Set(rows.map((row) => Number(row.asset_id)));
  const candidates = db.activos.filter((asset) => aliases.has(asset.id) || normalized(asset.tag) === code);
  return candidates.length ? candidates : db.activos.filter((asset) => normalized(asset.serial) === code);
}
