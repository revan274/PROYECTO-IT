import express from 'express';
import { allocateAssetTag } from '../../shared/asset-identity.js';
import { roleHasPermission } from '../../shared/permissions.js';
import { getSharedPostgresPool, nextId, readDb, updateDb } from '../store.js';
import { ensurePermission, getRequestDb, pushAuditWithContext } from '../utils/helpers.js';
import {
  ItamError, CATALOG_KINDS, activeSite, applyAssetPatch, assetDetail, assetSummary,
  boundedText, ensureIdentity, invalid, loadIdentityMap, positiveId, resolveAssetCode, validateAssetPatch,
} from '../modules/itam-inventory.js';
import { itamEnabled, itamSchemaReady, itamLabelsAvailable } from '../modules/itam-migrations.js';
import { createItamLabelsRouter } from './itam-labels.js';

const notFound = () => new ItamError(404, 'ITAM_NOT_FOUND', 'Activo no encontrado.');
const siteScoped = (kind) => kind === 'department' || kind === 'location';

function handler(callback) {
  return async (req, res, next) => {
    try {
      await callback(req, res, next);
    } catch (error) {
      if (error instanceof ItamError) {
        return res.status(error.status).json({ code: error.code, error: error.message, ...error.extra });
      }
      if (error.code === '23505') return res.status(409).json({ code: 'ITAM_DUPLICATE', error: 'Ya existe un registro con ese código.' });
      if (error.code === '2200H') return res.status(409).json({ code: 'ITAM_CODES_EXHAUSTED', error: 'Se agotaron los códigos de activos.' });
      next(error);
    }
  };
}

async function catalogPayload(db, client) {
  const { rows } = await client.query('SELECT * FROM itam_catalog ORDER BY kind, site, name, id');
  return { branches: db.catalogos.sucursales, entries: rows };
}

async function updateCatalog(req, db, client) {
  const { kind } = req.params;
  if (!CATALOG_KINDS.includes(kind)) throw invalid('Catálogo inválido.');
  const body = req.body;
  if (!body || Array.isArray(body) || typeof body !== 'object' || Object.keys(body).some(
    (key) => !['site', 'code', 'name', 'parentId', 'active'].includes(key),
  )) throw invalid('Registro de catálogo inválido.');
  const site = siteScoped(kind) ? activeSite(db, body.site) : '';
  if (!siteScoped(kind) && body.site) throw invalid('Este catálogo es global.');
  const code = boundedText(body.code, 32, 'Código').toUpperCase();
  const name = boundedText(body.name, 100, 'Nombre');
  if (!name || !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code) || typeof body.active !== 'boolean') throw invalid('Código, nombre o estado de catálogo inválido.');
  const parentId = body.parentId == null ? null : positiveId(body.parentId, 'Padre');
  const { rows: [previous] } = await client.query('SELECT * FROM itam_catalog WHERE kind = $1 AND site = $2 AND code = $3', [kind, site, code]);
  if (parentId) {
    const { rows: [parent] } = await client.query('SELECT * FROM itam_catalog WHERE id = $1', [parentId]);
    if (!['category', 'location'].includes(kind) || !parent?.active || parent.kind !== kind
      || parent.site !== site || parent.parent_id || parent.id === previous?.id) throw invalid('El padre debe ser una raíz activa del mismo catálogo y sucursal.');
    if (previous) {
      const { rowCount } = await client.query('SELECT 1 FROM itam_catalog WHERE parent_id = $1 LIMIT 1', [previous.id]);
      if (rowCount) throw invalid('Un registro con hijos no puede convertirse en subcategoría o sububicación.');
    }
  }
  if (previous && previous.name === name && previous.active === body.active && previous.parent_id === parentId) return previous;
  if (!body.active && previous) {
    const { rowCount } = await client.query('SELECT 1 FROM itam_catalog WHERE parent_id = $1 AND active LIMIT 1', [previous.id]);
    if (rowCount) throw invalid('Desactiva primero los registros hijos.');
  }
  const { rows: [entry] } = await client.query(`INSERT INTO itam_catalog(kind, site, code, name, parent_id, active)
    VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(kind, site, code)
    DO UPDATE SET name = excluded.name, parent_id = excluded.parent_id, active = excluded.active RETURNING *`,
  [kind, site, code, name, parentId, body.active]);
  pushAuditWithContext(db, req, { modulo: 'activos', accion: 'Catálogo ITAM', entidad: 'catálogo', item: code, before: previous, after: entry });
  return entry;
}

function adoptionPreview(assets) {
  const counts = new Map();
  for (const asset of assets) {
    for (const field of ['serial', 'tag']) {
      if (!asset[field]) continue;
      const key = field + ':' + asset[field].trim().toUpperCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return (asset, db) => [
    ...(!db.catalogos.sucursales.some((site) => site.code === asset.sitio && site.activo !== false) ? ['Sucursal sin confirmar'] : []),
    ...['tag', 'serial'].filter((field) => asset[field] && counts.get(field + ':' + asset[field].trim().toUpperCase()) > 1)
      .map((field) => field === 'tag' ? 'Etiqueta repetida' : 'Serie repetida'),
  ];
}

export function createItamRouter(requireAuth) {
  const router = express.Router();
  router.use(requireAuth, handler(async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!itamEnabled()) return res.status(404).json({ code: 'ITAM_DISABLED', error: 'Gestión de activos no está habilitada.' });
    if (!ensurePermission(req, res, 'itam.read')) return;
    const pool = await getSharedPostgresPool();
    if (!pool || !await itamSchemaReady(pool)) return res.status(503).json({ code: 'ITAM_SCHEMA_REQUIRED', error: 'El esquema PostgreSQL de ITAM aún no está preparado.' });
    req.itamPool = pool;
    req.itamEdit = roleHasPermission(req.authUser.rol, 'itam.write');
    req.itamManage = roleHasPermission(req.authUser.rol, 'itam.manage');
    next();
  }));
  router.use(createItamLabelsRouter());
  router.get('/catalogs', handler(async (req, res) => res.json(await catalogPayload(await getRequestDb(req), req.itamPool))));
  router.patch('/catalogs/:kind', handler(async (req, res) => {
    if (!ensurePermission(req, res, 'itam.manage')) return;
    res.json(await updateDb((db, client) => updateCatalog(req, db, client)));
  }));

  router.get('/assets', handler(async (req, res) => {
    const db = await getRequestDb(req);
    const after = req.query.after === undefined ? 0 : positiveId(req.query.after, 'Cursor');
    const limit = req.query.limit === undefined ? 25 : positiveId(req.query.limit, 'Límite');
    if (limit > 100) throw invalid('El límite máximo es 100.');
    const search = boundedText(req.query.q ?? '', 160, 'Búsqueda').toUpperCase();
    const sitio = boundedText(req.query.sitio ?? '', 12, 'Sucursal').toUpperCase();
    const categoryId = req.query.categoryId === undefined ? null : positiveId(req.query.categoryId, 'Categoría');
    const statusId = req.query.statusId === undefined ? null : positiveId(req.query.statusId, 'Estado');
    const adoption = req.query.adoption === 'pending';
    if (adoption && !ensurePermission(req, res, 'itam.manage')) return;
    let matched = new Set();
    if (search) {
      const labelsReady = await itamSchemaReady(req.itamPool, 2);
      const { rows } = await req.itamPool.query(`SELECT asset_id FROM itam_asset_identity WHERE strpos(public_code, $1) > 0
        UNION SELECT asset_id FROM itam_asset_identifier WHERE strpos(value, $1) > 0
        ${labelsReady ? 'UNION SELECT asset_id FROM itam_asset_label_code WHERE strpos(code, $1) > 0' : ''}`, [search]);
      matched = new Set(rows.map((row) => Number(row.asset_id)));
    }
    let assets = db.activos.filter((asset) => asset.id > after
      && (!sitio || asset.sitio === sitio)
      && (!categoryId || asset.itam?.categoryId === categoryId)
      && (!statusId || asset.itam?.statusId === statusId)
      && (!search || matched.has(asset.id) || [asset.tag, asset.serial, asset.tipo, asset.marca, asset.modelo, asset.nombreVisible]
        .some((value) => String(value || '').toUpperCase().includes(search))));
    if (adoption) {
      const identities = await loadIdentityMap(req.itamPool, assets);
      assets = assets.filter((asset) => !identities.has(asset.id));
    }
    assets.sort((left, right) => left.id - right.id);
    const page = assets.slice(0, limit);
    const identities = await loadIdentityMap(req.itamPool, page);
    const issuesFor = adoption ? adoptionPreview(db.activos) : null;
    res.json({
      items: page.map((asset) => ({ ...assetSummary(asset, identities.get(asset.id)), ...(issuesFor ? { issues: issuesFor(asset, db) } : {}) })),
      nextCursor: assets.length > limit ? page.at(-1).id : null, canWrite: req.itamEdit, canManage: req.itamManage,
      revision: Number(db.meta.revision),
      labelsAvailable: await itamLabelsAvailable(req.itamPool),
      canIssueLabels: roleHasPermission(req.authUser.rol, 'itam.labels.issue') && await itamLabelsAvailable(req.itamPool),
    });
  }));

  router.get('/assets/scan/:code', handler(async (req, res) => {
    const code = boundedText(req.params.code, 320, 'Lectura');
    if (!code) throw invalid('Escribe o escanea un identificador.');
    const assets = await resolveAssetCode(req.itamPool, await getRequestDb(req), code);
    if (!assets.length) throw notFound();
    const identities = await loadIdentityMap(req.itamPool, assets.slice(0, 20));
    if (assets.length > 1) throw new ItamError(409, 'ITAM_AMBIGUOUS', 'La lectura coincide con varios equipos.', {
      matches: assets.slice(0, 20).map((asset) => assetSummary(asset, identities.get(asset.id))),
    });
    res.json(assetDetail(assets[0], identities.get(assets[0].id), req.itamEdit));
  }));

  router.get('/assets/:id', handler(async (req, res) => {
    const id = positiveId(req.params.id);
    const asset = (await getRequestDb(req)).activos.find((row) => row.id === id);
    if (!asset) throw notFound();
    const identities = await loadIdentityMap(req.itamPool, [asset]);
    res.set('ETag', `"${req.appDbVersion}"`).json({ ...assetDetail(asset, identities.get(id), req.itamEdit), revision: req.appDbVersion });
  }));

  router.post('/assets/adopt', handler(async (req, res) => {
    if (!ensurePermission(req, res, 'itam.manage')) return;
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) throw invalid('Selecciona entre 1 y 100 activos.');
    const selected = [...new Set(ids.map((id) => positiveId(id)))].sort((a, b) => a - b);
    const revision = positiveId(req.body?.revision, 'Revisión');
    const result = await updateDb(async (db, client) => {
      const items = selected.map((id) => db.activos.find((asset) => asset.id === id));
      if (items.some((asset) => !asset)) throw notFound();
      const known = await loadIdentityMap(client, items);
      const issuesFor = items.some((asset) => !known.has(asset.id)) ? adoptionPreview(db.activos) : null;
      const candidates = items.map((asset) => ({ asset, issues: known.has(asset.id) ? [] : issuesFor(asset, db) }));
      const canAdopt = candidates.some(({ asset, issues }) => !known.has(asset.id) && !issues.length);
      if (canAdopt && db.meta.revision !== revision) throw new ItamError(409, 'ITAM_STALE_PREVIEW', 'El inventario cambió. Revisa la vista previa de nuevo.');
      const results = [];
      for (const { asset, issues } of candidates) {
        if (issues.length) {
          results.push({ id: asset.id, code: null, issues });
          continue;
        }
        const identity = known.get(asset.id) || await ensureIdentity(client, asset);
        results.push({ id: asset.id, code: identity.public_code, issues: [] });
        if (!known.has(asset.id)) pushAuditWithContext(db, req, {
          accion: 'Identidad ITAM asignada', item: identity.public_code, modulo: 'activos', entidad: 'activo',
          entidadId: asset.id, after: { code: identity.public_code, tag: asset.tag },
        });
      }
      return results;
    });
    res.json({ items: result });
  }));

  const save = (creating) => handler(async (req, res) => {
    if (!ensurePermission(req, res, 'itam.write')) return;
    const id = creating ? null : positiveId(req.params.id);
    const fields = validateAssetPatch(req.body);
    const match = req.get('If-Match');
    const assetId = await updateDb(async (db, client) => {
      const previous = creating ? {} : db.activos.find((asset) => asset.id === id);
      if (!previous) throw notFound();
      if (!creating && match !== `"${db.meta.revision}"`) {
        throw new ItamError(412, 'ITAM_STALE_ASSET', 'La ficha cambió. Vuelve a abrirla antes de editar.');
      }
      const { next, previousIdentifier } = await applyAssetPatch(client, db, previous, fields);
      if (creating) {
        do { next.tag = allocateAssetTag(db, next.tipo); } while (db.activos.some((asset) => asset.tag === next.tag));
        next.id = nextId(db);
        next.etiquetaImpresa = false;
      }
      const known = creating ? null : (await loadIdentityMap(client, [previous])).get(id);
      // Editar una ficha pendiente no la incorpora sin la revisión del administrador.
      if (previousIdentifier && !known && !creating) throw invalid('Incorpora primero el activo para registrar la referencia anterior.');
      const identity = creating || known ? await ensureIdentity(client, next, previousIdentifier) : null;
      if (!creating && !identity?.aliasAdded && JSON.stringify(previous) === JSON.stringify(next)) return id;
      if (creating) db.activos.push(next);
      else db.activos[db.activos.indexOf(previous)] = next;
      pushAuditWithContext(db, req, {
        accion: creating ? 'Alta ITAM' : 'Edición ITAM', modulo: 'activos', item: identity?.public_code || next.tag,
        entidad: 'activo', entidadId: next.id, before: creating ? undefined : assetSummary(previous, known),
        after: assetSummary(next, identity), meta: identity?.aliasAdded ? { referenciaAnterior: previousIdentifier } : undefined,
      });
      return next.id;
    });
    const db = await readDb();
    const asset = db.activos.find((row) => row.id === assetId);
    const identities = await loadIdentityMap(req.itamPool, asset ? [asset] : []);
    if (!asset) throw notFound();
    res.status(creating ? 201 : 200).set('ETag', `"${db.meta.revision}"`).json({ ...assetDetail(asset, identities.get(assetId), req.itamEdit), revision: db.meta.revision });
  });
  router.post('/assets', save(true));
  router.patch('/assets/:id', save(false));
  return router;
}
