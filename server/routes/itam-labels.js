import express from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { buildItamLabelPdf, labelBarcode } from '../../src/reports/itamLabelPdf.js';
import {
  ITAM_LABEL_MAX_COPIES, ITAM_LABEL_MAX_ITEMS, ITAM_LABEL_MAX_TOTAL,
  ITAM_LABEL_TEMPLATE, normalizeLabelCode,
} from '../../shared/itam-labels.js';
import { updateDb } from '../store.js';
import { ensurePermission, getRequestDb, pushAuditWithContext } from '../utils/helpers.js';
import { boundedText, invalid, ItamError, loadIdentityMap, positiveId } from '../modules/itam-inventory.js';
import { itamLabelsAvailable } from '../modules/itam-migrations.js';

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const notFound = () => new ItamError(404, 'ITAM_LABEL_NOT_FOUND', 'Emisión de etiquetas no encontrada.');
const stale = () => new ItamError(412, 'ITAM_STALE_LABEL', 'El inventario cambió. Actualiza los datos antes de generar la etiqueta.');
const wrap = (fn) => async (req, res, next) => { try { await fn(req, res, next); } catch (error) { next(error); } };

function parseInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => !['items', 'copies', 'reason', 'revision'].includes(key))) throw invalid('Emisión inválida.');
  const { items, copies, reason, revision } = body;
  if (!Array.isArray(items) || !items.length || items.length > ITAM_LABEL_MAX_ITEMS) throw invalid('Selecciona entre 1 y 50 activos.');
  if (!Number.isInteger(copies) || copies < 1 || copies > ITAM_LABEL_MAX_COPIES || copies * items.length > ITAM_LABEL_MAX_TOTAL) {
    throw invalid('Se permiten hasta 10 copias por activo y 100 etiquetas por lote.');
  }
  const parsed = items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)
      || Object.keys(item).some((key) => !['assetId', 'code', 'previousReference'].includes(key))) throw invalid('Activo de la emisión inválido.');
    const code = normalizeLabelCode(item.code);
    try { labelBarcode(code); } catch (error) { throw invalid(error.message); }
    return { assetId: positiveId(item.assetId), code, previousReference: boundedText(item.previousReference ?? '', 80, 'Referencia anterior') };
  }).sort((a, b) => a.assetId - b.assetId);
  if (new Set(parsed.map((item) => item.assetId)).size !== parsed.length
    || new Set(parsed.map((item) => item.code)).size !== parsed.length) throw invalid('No repitas activos ni códigos dentro del lote.');
  const cleanReason = boundedText(reason, 500, 'Motivo');
  if (!cleanReason) throw invalid('Escribe el motivo de la emisión o reimpresión.');
  return { items: parsed, copies, reason: cleanReason, revision: positiveId(revision, 'Revisión') };
}

function sourceSnapshot(asset, db) {
  return {
    equipment: asset.nombreVisible || [asset.tipo, asset.marca, asset.modelo].filter(Boolean).join(' '),
    site: asset.sitio || '', branchName: db.catalogos.sucursales.find((site) => site.code === asset.sitio)?.name || '',
    sourceTag: asset.tag || '',
  };
}

async function prepare(req, input) {
  const db = await getRequestDb(req);
  if (Number(db.meta.revision) !== input.revision) throw stale();
  const assets = input.items.map(({ assetId }) => db.activos.find((asset) => asset.id === assetId));
  if (assets.some((asset) => !asset)) throw new ItamError(404, 'ITAM_NOT_FOUND', 'Activo no encontrado.');
  const identities = await loadIdentityMap(req.itamPool, assets);
  const snapshots = input.items.map((item, index) => {
    const identity = identities.get(item.assetId);
    if (!identity) throw invalid('Incorpora primero los activos desde Revisar inventario anterior.');
    if (identity.label_code && identity.label_code !== item.code) {
      throw new ItamError(409, 'ITAM_LABEL_IMMUTABLE', 'El identificador principal ya fue asignado y no puede cambiarse.');
    }
    if (!assets[index].sitio) throw invalid('Asigna una sucursal al activo antes de emitir su etiqueta.');
    return { assetId: item.assetId, code: item.code, previousReference: item.previousReference, ...sourceSnapshot(assets[index], db) };
  });
  return { snapshots, pdf: await buildItamLabelPdf(snapshots, input.copies) };
}

async function batchSummary(client, id) {
  const { rows: [batch] } = await client.query(`SELECT b.id, b.actor_name AS "actorName", b.template, b.reason, b.copies, b.total,
    b.created_at AS "createdAt", c.confirmed_at AS "confirmedAt", c.actor_name AS "confirmedBy"
    FROM itam_label_batch b LEFT JOIN itam_label_print_confirmation c ON c.batch_id=b.id WHERE b.id=$1`, [id]);
  if (!batch) throw notFound();
  const { rows } = await client.query('SELECT asset_id AS "assetId", snapshot, reprint FROM itam_label_issue WHERE batch_id=$1 ORDER BY asset_id', [id]);
  return { ...batch, items: rows.map((row) => ({ ...row, assetId: Number(row.assetId) })) };
}

async function findReplay(client, actorId, key, fingerprint) {
  const { rows: [row] } = await client.query('SELECT id, request_fingerprint FROM itam_label_batch WHERE actor_id=$1 AND request_key=$2', [actorId, key]);
  if (!row) return null;
  if (row.request_fingerprint !== fingerprint) throw new ItamError(409, 'ITAM_LABEL_KEY_REUSED', 'El intento ya se utilizó con otros datos.');
  return row.id;
}

async function createBatch(req, input, key, fingerprint, prepared) {
  return updateDb(async (db, client) => {
    const replay = await findReplay(client, req.authUser.id, key, fingerprint);
    if (replay) return { id: replay, replay: true };
    if (Number(db.meta.revision) !== input.revision) throw stale();
    const id = randomUUID();
    for (const snapshot of prepared.snapshots) {
      const { rows: [existing] } = await client.query('SELECT code FROM itam_asset_label_code WHERE asset_id=$1', [snapshot.assetId]);
      if (existing && existing.code !== snapshot.code) throw new ItamError(409, 'ITAM_LABEL_IMMUTABLE', 'El identificador principal no puede cambiarse.');
      const aliasConflict = db.activos.some((asset) => asset.id !== snapshot.assetId
        && [asset.tag, asset.serial].some((value) => String(value || '').trim().toUpperCase() === snapshot.code));
      const { rowCount } = await client.query(`SELECT 1 FROM (
        SELECT asset_id FROM itam_asset_identifier WHERE value=$1
        UNION SELECT asset_id FROM itam_asset_identity WHERE public_code=$1
        UNION SELECT asset_id FROM itam_asset_label_code WHERE code=$1
      ) matches WHERE asset_id<>$2 LIMIT 1`, [snapshot.code, snapshot.assetId]);
      if (aliasConflict || rowCount) throw new ItamError(409, 'ITAM_LABEL_DUPLICATE', 'El código pertenece a otro activo o referencia.');
      if (!existing) await client.query('INSERT INTO itam_asset_label_code(asset_id,code,assigned_by) VALUES($1,$2,$3)', [snapshot.assetId, snapshot.code, req.authUser.id]);
    }
    await client.query(`INSERT INTO itam_label_batch(id,actor_id,actor_name,request_key,request_fingerprint,template,reason,copies,total,pdf)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [id, req.authUser.id, req.authUser.nombre || req.authUser.username, key, fingerprint, ITAM_LABEL_TEMPLATE, input.reason, input.copies,
      input.copies * input.items.length, prepared.pdf]);
    for (const snapshot of prepared.snapshots) {
      await client.query(`INSERT INTO itam_label_issue(batch_id,asset_id,snapshot,reprint)
        SELECT $1,$2,$3::jsonb,EXISTS(SELECT 1 FROM itam_label_issue WHERE asset_id=$2)`, [id, snapshot.assetId, JSON.stringify(snapshot)]);
    }
    pushAuditWithContext(db, req, { modulo: 'activos', accion: 'Emisión de etiquetas ITAM', entidad: 'lote de etiquetas', item: id,
      cantidad: input.copies * input.items.length, meta: { ids: input.items.map((item) => item.assetId), copies: input.copies, reason: input.reason, template: ITAM_LABEL_TEMPLATE } });
    return { id, replay: false };
  });
}

/** Se monta detrás de requireAuth, itam.read y la comprobación del esquema base del router ITAM. */
export function createItamLabelsRouter() {
  const router = express.Router();
  router.use(['/labels', '/assets/:id/labels'], wrap(async (req, res, next) => {
    if (!await itamLabelsAvailable(req.itamPool)) return res.status(404).json({ code: 'ITAM_LABELS_DISABLED', error: 'El etiquetado ITAM no está habilitado.' });
    next();
  }));
  router.post('/labels/preview', wrap(async (req, res) => {
    if (!ensurePermission(req, res, 'itam.labels.issue')) return;
    const prepared = await prepare(req, parseInput(req.body));
    res.type('application/pdf').set('Content-Disposition', 'inline; filename="vista-previa-etiquetas.pdf"').set('X-Content-Type-Options', 'nosniff').send(prepared.pdf);
  }));
  router.post('/labels/batches', wrap(async (req, res) => {
    if (!ensurePermission(req, res, 'itam.labels.issue')) return;
    const input = parseInput(req.body);
    const key = req.get('Idempotency-Key');
    if (!uuid.test(key || '')) throw invalid('Se requiere una clave de emisión UUID válida.');
    const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const existing = await findReplay(req.itamPool, req.authUser.id, key, fingerprint);
    if (existing) return res.status(200).set('Idempotency-Replayed', 'true').json(await batchSummary(req.itamPool, existing));
    const prepared = await prepare(req, input);
    const result = await createBatch(req, input, key, fingerprint, prepared);
    res.status(result.replay ? 200 : 201).json(await batchSummary(req.itamPool, result.id));
  }));
  router.get('/labels/batches/:batchId/pdf', wrap(async (req, res) => {
    if (!uuid.test(req.params.batchId)) throw notFound();
    const { rows: [batch] } = await req.itamPool.query('SELECT pdf FROM itam_label_batch WHERE id=$1', [req.params.batchId]);
    if (!batch) throw notFound();
    res.type('application/pdf').set('Content-Disposition', 'attachment; filename="etiquetas-itam.pdf"').set('X-Content-Type-Options', 'nosniff').send(batch.pdf);
  }));
  router.get('/assets/:id/labels', wrap(async (req, res) => {
    const assetId = positiveId(req.params.id);
    if (!(await getRequestDb(req)).activos.some((asset) => asset.id === assetId)) throw new ItamError(404, 'ITAM_NOT_FOUND', 'Activo no encontrado.');
    const { rows } = await req.itamPool.query(`SELECT b.id, b.created_at AS "createdAt", b.actor_name AS "actorName", b.copies, b.reason,
      b.template, i.snapshot, i.reprint, c.confirmed_at AS "confirmedAt", c.actor_name AS "confirmedBy"
      FROM itam_label_issue i JOIN itam_label_batch b ON b.id=i.batch_id LEFT JOIN itam_label_print_confirmation c ON c.batch_id=b.id
      WHERE i.asset_id=$1 ORDER BY b.created_at DESC,b.id DESC LIMIT 50`, [assetId]);
    res.json({ items: rows });
  }));
  router.post('/labels/batches/:batchId/confirm', wrap(async (req, res) => {
    if (!ensurePermission(req, res, 'itam.labels.issue')) return;
    const id = req.params.batchId;
    if (!uuid.test(id)) throw notFound();
    await updateDb(async (db, client) => {
      const batch = await batchSummary(client, id);
      if (batch.confirmedAt) return;
      for (const item of batch.items) {
        const asset = db.activos.find((row) => row.id === item.assetId);
        if (!asset || Object.entries(sourceSnapshot(asset, db)).some(([key, value]) => item.snapshot[key] !== value)) {
          throw new ItamError(409, 'ITAM_LABEL_OUTDATED', 'La ficha cambió desde la emisión. Genera una etiqueta actualizada antes de confirmar.');
        }
      }
      await client.query('INSERT INTO itam_label_print_confirmation(batch_id,actor_id,actor_name) VALUES($1,$2,$3)', [id, req.authUser.id, req.authUser.nombre || req.authUser.username]);
      for (const item of batch.items) db.activos.find((asset) => asset.id === item.assetId).etiquetaImpresa = true;
      pushAuditWithContext(db, req, { modulo: 'activos', accion: 'Impresión ITAM confirmada', entidad: 'lote de etiquetas', item: id, cantidad: batch.total });
    });
    res.json(await batchSummary(req.itamPool, id));
  }));
  router.use((error, req, res, next) => {
    if (error instanceof ItamError) return res.status(error.status).json({ code: error.code, error: error.message });
    if (error.code === '23505') return res.status(409).json({ code: 'ITAM_LABEL_DUPLICATE', error: 'El código pertenece a otra emisión o activo.' });
    next(error);
  });
  return router;
}
