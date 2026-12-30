import { linkTicketAssets, ticketReferencesAsset } from '../../shared/asset-relations.js';
import express from 'express';
import { isRestrictedViewer } from '../domain/roles.js';
import { readDb, updateDb, nextId } from '../store.js';
import { allocateAssetTag, normalizeAssetArea } from '../../shared/asset-identity.js';
import { getBranchCodesFromCatalog, getRequestDb } from '../utils/helpers.js';

export function createActivosRouter({
  requireAuth,
  summarizeAssetRisks,
  normalizeTextKey,
  asNonEmptyString,
  stripSensitiveAssetFields,
  assetRequiresNetworkIdentity,
  assetRequiresResponsible,
  parseAssetLifeYears,
  parsePagination,
  paginateList,
  toInt,
  ensurePermission,
  getRequestActor,
  normalizeAssetPayload,
  finalizeAsset,
  buildAssetIndexes,
  findAssetConflicts,
  pushAuditWithContext,
  IMPORT_MAX_ROWS,
  importAssets,
  buildSignedAssetQrToken,
}) {
  const router = express.Router();

  function invalidSite(db, sitio) {
    return Boolean(sitio) && !getBranchCodesFromCatalog(db).has(sitio);
  }

router.get('/riesgos', requireAuth, async (req, res, next) => {
  try {
    if (isRestrictedViewer(req.authUser?.rol)) {
      return res.status(403).json({ error: 'No autorizado para consultar riesgos de activos.' });
    }
    const db = await getRequestDb(req);
    res.json({
      ...summarizeAssetRisks(db.activos),
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    if (isRestrictedViewer(req.authUser?.rol)) {
      return res.status(403).json({ error: 'No autorizado para consultar inventario.' });
    }
    const db = await getRequestDb(req);
    const role = req.authUser?.rol || '';
    const search = normalizeTextKey(req.query.search || '');
    const estado = asNonEmptyString(req.query.estado);
    const departamento = normalizeTextKey(req.query.departamento || '');
    const tipo = normalizeTextKey(req.query.tipo || '');
    const risk = asNonEmptyString(req.query.risk).toUpperCase();
    const withPagination = req.query.page !== undefined || req.query.pageSize !== undefined;

    let list = db.activos
      .map((asset) => stripSensitiveAssetFields(asset, role))
      .slice();

    if (estado) {
      list = list.filter((asset) => asNonEmptyString(asset.estado).toLowerCase() === estado.toLowerCase());
    }
    if (departamento) {
      list = list.filter((asset) => normalizeTextKey(asset.departamento || '') === departamento);
    }
    if (tipo) {
      list = list.filter((asset) => normalizeTextKey(asset.tipo || asset.equipo || '') === tipo);
    }
    const sitio = asNonEmptyString(req.query.sitio).toUpperCase();
    if (sitio === 'SIN') {
      list = list.filter((asset) => !asNonEmptyString(asset.sitio));
    } else if (sitio) {
      list = list.filter((asset) => asNonEmptyString(asset.sitio).toUpperCase() === sitio);
    }
    if (req.query.sinEtiqueta === '1') {
      list = list.filter((asset) => asset.etiquetaImpresa !== true);
    }
    if (search) {
      list = list.filter((asset) => {
        const fields = [
          asset.tag,
          asset.tipo,
          asset.marca,
          asset.modelo,
          asset.serial,
          asset.idInterno,
          asset.responsable,
          asset.departamento,
          asset.ubicacion,
          asset.sitio,
          asset.area,
          asset.ipAddress,
          asset.macAddress,
          asset.cpu,
          asset.ram,
          asset.disco,
        ];
        return fields.some((value) => normalizeTextKey(value || '').includes(search));
      });
    }

    if (risk) {
      const ipCount = new Map();
      const macCount = new Map();
      list.forEach((asset) => {
        const ip = asNonEmptyString(asset.ipAddress);
        const mac = asNonEmptyString(asset.macAddress).toLowerCase();
        if (ip) ipCount.set(ip, (ipCount.get(ip) || 0) + 1);
        if (mac) macCount.set(mac, (macCount.get(mac) || 0) + 1);
      });

      if (risk === 'SIN_IP') list = list.filter((asset) => assetRequiresNetworkIdentity(asset) && !asNonEmptyString(asset.ipAddress));
      if (risk === 'SIN_MAC') list = list.filter((asset) => assetRequiresNetworkIdentity(asset) && !asNonEmptyString(asset.macAddress));
      if (risk === 'SIN_RESP') list = list.filter((asset) => assetRequiresResponsible(asset) && !asNonEmptyString(asset.responsable));
      if (risk === 'VIDA_ALTA') list = list.filter((asset) => {
        const years = parseAssetLifeYears(asset.aniosVida);
        return years !== null && years >= 4;
      });
      if (risk === 'DUP_RED') {
        list = list.filter((asset) => {
          const ip = asNonEmptyString(asset.ipAddress);
          const mac = asNonEmptyString(asset.macAddress).toLowerCase();
          return (ip && (ipCount.get(ip) || 0) > 1) || (mac && (macCount.get(mac) || 0) > 1);
        });
      }
    }

    list.sort((left, right) => normalizeTextKey(left.tag).localeCompare(normalizeTextKey(right.tag)));

    if (!withPagination) {
      return res.json(list);
    }

    const { page, pageSize } = parsePagination(req.query);
    const paged = paginateList(list, page, pageSize);
    return res.json(paged);
  } catch (error) {
    next(error);
  }
});

router.get('/:id/qr-token', requireAuth, async (req, res, next) => {
  try {
    if (isRestrictedViewer(req.authUser?.rol)) {
      return res.status(403).json({ error: 'No autorizado para generar QR de activos.' });
    }
    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: 'ID inválido.' });

    const db = await getRequestDb(req);
    const asset = db.activos.find((item) => Number(item.id) === Number(id));
    if (!asset) return res.status(404).json({ error: 'Activo no encontrado.' });

    const signed = buildSignedAssetQrToken(asset);
    return res.json({
      token: signed.token,
      scheme: signed.scheme,
      assetId: signed.payload.aid,
      issuedAt: new Date(signed.payload.iat * 1000).toISOString(),
    });
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    if (!ensurePermission(req, res, 'activos.create')) return;
    const { usuario } = getRequestActor(req);

    const parsed = normalizeAssetPayload(req.body, { mode: 'create' });
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.errors.join('. ') || 'Campos requeridos incompletos para activo.' });
    }
    const normalized = finalizeAsset(parsed.item);

    const created = await updateDb((db) => {
      if (invalidSite(db, normalized.sitio)) return { ok: false, code: 'INVALID_SITE' };
      if (!normalized.tag) normalized.tag = allocateAssetTag(db, normalized.tipo);
      const indexes = buildAssetIndexes(db.activos);
      const conflicts = findAssetConflicts(indexes, normalized, null);
      if (conflicts.length > 0) {
        return { ok: false, code: 'CONFLICT', fields: conflicts };
      }

      const nuevo = { id: nextId(db), ...normalized };
      db.activos.push(nuevo);
      pushAuditWithContext(db, req, {
        accion: 'Alta Activo',
        item: nuevo.tag,
        cantidad: 1,
        usuario,
        modulo: 'activos',
        entidad: 'activo',
        entidadId: nuevo.id,
        after: nuevo,
      });
      return { ok: true, item: nuevo };
    });

    if (!created?.ok && created?.code === 'CONFLICT') {
      return res.status(409).json({ error: `Activo duplicado por: ${created.fields.join(', ')}` });
    }
    if (!created?.ok && created?.code === 'INVALID_SITE') {
      return res.status(400).json({ error: 'Sitio no válido.' });
    }
    if (!created?.ok) {
      return res.status(500).json({ error: 'No se pudo registrar el activo.' });
    }
    res.status(201).json(created.item);
  } catch (error) {
    next(error);
  }
});

  const BULK_MAX = 500;
  // El saneador de auditoría conserva hasta 30 elementos por lista.
  const AUDIT_BATCH_MAX = 30;

  function auditAssetBatch(db, req, { accion, usuario, ids, changes }) {
    for (let offset = 0; offset < ids.length; offset += AUDIT_BATCH_MAX) {
      const batchIds = ids.slice(offset, offset + AUDIT_BATCH_MAX);
      pushAuditWithContext(db, req, {
        accion,
        item: `${batchIds.length} activos`,
        cantidad: batchIds.length,
        usuario,
        modulo: 'activos',
        entidad: 'activo',
        meta: {
          ids: batchIds,
          ...(changes ? { changes: changes.slice(offset, offset + AUDIT_BATCH_MAX) } : {}),
        },
      });
    }
  }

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
        const changes = [];
        for (const item of parsed) {
          const asset = db.activos.find((candidate) => Number(candidate.id) === item.id);
          if (!asset) continue;
          if (asset.sitio === item.sitio && asset.area === item.area) continue;
          changes.push({
            id: asset.id,
            sitioAnterior: asNonEmptyString(asset.sitio),
            areaAnterior: asNonEmptyString(asset.area),
            sitioNuevo: item.sitio,
            areaNueva: item.area,
          });
          asset.sitio = item.sitio;
          asset.area = item.area;
        }
        const updated = changes.length;
        auditAssetBatch(db, req, {
          accion: 'Asignación Sitio/Área',
          usuario,
          ids: changes.map((item) => item.id),
          changes,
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
      if (isRestrictedViewer(req.authUser?.rol)) {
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
      const { usuario } = getRequestActor(req);
      const ids = parseIdList(req.body?.ids);
      if (!ids) return res.status(400).json({ error: `Envía entre 1 y ${BULK_MAX} ids.` });
      const wanted = new Set(ids);
      const updated = await updateDb((db) => {
        const printedIds = [];
        for (const asset of db.activos) {
          if (wanted.has(Number(asset.id)) && asset.etiquetaImpresa !== true) {
            asset.etiquetaImpresa = true;
            printedIds.push(asset.id);
          }
        }
        const count = printedIds.length;
        auditAssetBatch(db, req, {
          accion: 'Etiquetas Impresas',
          usuario,
          ids: printedIds,
        });
        return count;
      });
      return res.json({ updated });
    } catch (error) {
      next(error);
    }
  });

router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!ensurePermission(req, res, 'activos.update')) return;
    const id = toInt(req.params.id);
    const { usuario } = getRequestActor(req);
    if (id === null) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = normalizeAssetPayload(req.body, { mode: 'create' });
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.errors.join('. ') || 'Campos requeridos incompletos para activo.' });
    }
    const normalized = finalizeAsset(parsed.item);

    const updated = await updateDb((db) => {
      const idx = db.activos.findIndex((item) => Number(item.id) === Number(id));
      if (idx < 0) return { ok: false, code: 'NOT_FOUND' };
      if (invalidSite(db, normalized.sitio)) return { ok: false, code: 'INVALID_SITE' };
      if (!normalized.tag) normalized.tag = db.activos[idx].tag;

      const indexes = buildAssetIndexes(db.activos);
      const conflicts = findAssetConflicts(indexes, normalized, id);
      if (conflicts.length > 0) {
        return { ok: false, code: 'CONFLICT', fields: conflicts };
      }

      const previous = db.activos[idx];
      const nextItem = {
        ...previous, ...normalized, id,
        etiquetaImpresa: normalized.tag === previous.tag && previous.etiquetaImpresa === true,
      };
      db.activos[idx] = nextItem;
      linkTicketAssets(db);
      pushAuditWithContext(db, req, {
        accion: 'Edición Activo',
        item: nextItem.tag,
        cantidad: 1,
        usuario,
        modulo: 'activos',
        entidad: 'activo',
        entidadId: nextItem.id,
        after: stripSensitiveAssetFields(nextItem, req.authUser?.rol),
      });
      return { ok: true, item: nextItem };
    });

    if (!updated?.ok && updated?.code === 'NOT_FOUND') {
      return res.status(404).json({ error: 'Activo no encontrado.' });
    }
    if (!updated?.ok && updated?.code === 'CONFLICT') {
      return res.status(409).json({ error: `Activo duplicado por: ${updated.fields.join(', ')}` });
    }
    if (!updated?.ok && updated?.code === 'INVALID_SITE') {
      return res.status(400).json({ error: 'Sitio no válido.' });
    }
    if (!updated?.ok) {
      return res.status(500).json({ error: 'No se pudo actualizar el activo.' });
    }

    return res.json(updated.item);
  } catch (error) {
    next(error);
  }
});

router.post('/import', requireAuth, async (req, res, next) => {
  try {
    if (!ensurePermission(req, res, 'activos.import')) return;
    const { usuario } = getRequestActor(req);
    const fileName = asNonEmptyString(req.body?.fileName) || 'Importación Excel';
    const dryRun = req.body?.dryRun === true;
    const upsert = req.body?.upsert !== false;
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (items.length === 0) {
      return res.status(400).json({ error: 'No hay filas para importar.' });
    }
    if (items.length > IMPORT_MAX_ROWS) {
      return res.status(413).json({ error: `La importacion excede el maximo permitido (${IMPORT_MAX_ROWS} filas).` });
    }
    if (items.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
      return res.status(400).json({ error: 'Formato de filas inválido para importación.' });
    }

    if (dryRun) {
      const db = await readDb();
      const previewDb = JSON.parse(JSON.stringify(db));
      const report = importAssets(previewDb, {
        items,
        upsert,
        usuario,
        fileName,
        persist: false,
        auditReq: req,
      });
      return res.json({ ...report, dryRun: true });
    }

    const result = await updateDb((db) =>
      importAssets(db, {
        items,
        upsert,
        usuario,
        fileName,
        persist: true,
        auditReq: req,
      }),
    );

    return res.json({ ...result, dryRun: false });
  } catch (error) {
    next(error);
  }
});

router.delete('/', requireAuth, async (req, res, next) => {
  try {
    if (!ensurePermission(req, res, 'activos.deleteAll')) return;
    const { usuario } = getRequestActor(req);

    const result = await updateDb((db) => {
      const removedCount = Array.isArray(db.activos) ? db.activos.length : 0;
      if (db.activos.some((asset) => db.tickets.some((ticket) => ticketReferencesAsset(ticket, asset)))) {
        return { blocked: true };
      }
      if (removedCount > 0) {
        db.activos = [];
        pushAuditWithContext(db, req, {
          accion: 'Borrado Masivo Activos',
          item: 'Inventario completo',
          cantidad: removedCount,
          usuario,
          modulo: 'activos',
          entidad: 'activo',
          meta: { removedCount },
        });
      }
      return { removedCount };
    });

    if (result?.blocked) return res.status(409).json({ error: 'Hay activos vinculados a tickets. No se puede borrar el inventario.' });
    res.json({ ok: true, removedCount: Number(result?.removedCount || 0) });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!ensurePermission(req, res, 'activos.delete')) return;
    const id = toInt(req.params.id);
    const { usuario } = getRequestActor(req);
    if (id === null) return res.status(400).json({ error: 'ID inválido.' });

    const removed = await updateDb((db) => {
      const idx = db.activos.findIndex((a) => a.id === id);
      if (idx < 0) return null;
      if (db.tickets.some((ticket) => ticketReferencesAsset(ticket, db.activos[idx]))) return { blocked: true };
      const [activo] = db.activos.splice(idx, 1);
      pushAuditWithContext(db, req, {
        accion: 'Baja Activo',
        item: activo.tag,
        cantidad: 1,
        usuario,
        modulo: 'activos',
        entidad: 'activo',
        entidadId: activo.id,
        before: stripSensitiveAssetFields(activo, req.authUser?.rol),
      });
      return activo;
    });

    if (removed?.blocked) return res.status(409).json({ error: 'El activo tiene tickets asociados y debe conservarse.' });
    if (!removed) return res.status(404).json({ error: 'Activo no encontrado.' });
    res.json({ ok: true, removed });
  } catch (error) {
    next(error);
  }
});

  return router;
}
