import { leerEnteroDeEntorno } from '../utils/env.js';

const PG_STATE_TABLE = 'mesa_it_state';
const PG_HISTORY_TABLE = 'mesa_it_state_history';

export function getStateHistorySettings() {
  return {
    enabled: process.env.STATE_HISTORY_ENABLE?.trim().toLowerCase() !== 'false',
    keep: leerEnteroDeEntorno('STATE_HISTORY_KEEP', { porDefecto: 200, min: 10, max: 5000 }),
  };
}

export async function snapshotStateVersion(client, { version, rawJson, origen }) {
  const { enabled, keep } = getStateHistorySettings();
  if (!enabled) return;

  try {
    await client.query(
      `INSERT INTO ${PG_HISTORY_TABLE} (version, data, bytes, origen)
       VALUES ($1, $2::jsonb, $3, $4) ON CONFLICT (version) DO NOTHING`,
      [version, rawJson, Buffer.byteLength(rawJson), origen],
    );
    if (origen !== 'restauracion') {
      await client.query(`DELETE FROM ${PG_HISTORY_TABLE} WHERE version <= $1`, [version - keep]);
    }
  } catch {
    // Los errores de PostgreSQL pueden incluir fragmentos del JSON en detail o where.
    throw new Error(`No se pudo guardar el historial de estado. Versión ${version}, origen ${origen}.`);
  }
}

export async function listStateHistory(client) {
  const { rows } = await client.query(
    `SELECT version, bytes, origen, created_at FROM ${PG_HISTORY_TABLE} ORDER BY version DESC`,
  );
  return rows;
}

export async function getStateHistoryDiagnostics(client) {
  const { rows: [summary] } = await client.query(`
    SELECT count(*) AS count, min(version) AS "minVersion", max(version) AS "maxVersion",
           COALESCE(sum(bytes), 0) AS "totalBytes",
           COALESCE((
             SELECT json_agg(entry ORDER BY entry.version DESC)
             FROM (
               SELECT version, bytes, origen, created_at
               FROM ${PG_HISTORY_TABLE} ORDER BY version DESC LIMIT 20
             ) AS entry
           ), '[]'::json) AS latest
    FROM ${PG_HISTORY_TABLE}
  `);
  return {
    ...getStateHistorySettings(),
    ...summary,
    count: Number(summary.count),
    totalBytes: Number(summary.totalBytes),
  };
}

async function withLockedState(client, operation) {
  await client.query('BEGIN');
  try {
    const selected = await client.query(
      `SELECT data, version FROM ${PG_STATE_TABLE} WHERE id = 1 FOR UPDATE`,
    );
    if (!selected.rows[0]) {
      throw new Error('No existe el documento de estado de Mesa IT.');
    }

    const result = await operation(selected.rows[0]);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
}

async function writeStateVersion(client, db, version) {
  db.meta.revision = version;
  try {
    await client.query(
      `UPDATE ${PG_STATE_TABLE}
       SET data = $1::jsonb, version = $2, updated_at = NOW()
       WHERE id = 1`,
      [JSON.stringify(db), version],
    );
  } catch {
    throw new Error(`No se pudo escribir el estado de Mesa IT. Versión ${version}.`);
  }
}

export async function normalizePostgresStateWithLock(client, normalizeDb) {
  return withLockedState(client, async ({ data, version }) => {
    const rawJson = JSON.stringify(data);
    const currentVersion = Math.max(1, Math.trunc(Number(version) || 1));
    const db = normalizeDb(data || {});
    db.meta.revision = currentVersion;
    if (JSON.stringify(db) !== rawJson) {
      await snapshotStateVersion(client, { version: currentVersion, rawJson, origen: 'arranque' });
      await writeStateVersion(client, db, currentVersion + 1);
    }
  });
}

export async function mutatePostgresStateWithLock(client, normalizeDb, mutator) {
  return withLockedState(client, async ({ data, version }) => {
    const rawJson = JSON.stringify(data);
    const currentVersion = Math.max(1, Math.trunc(Number(version) || 1));
    const db = normalizeDb(data || {});
    db.meta.revision = currentVersion;
    // Igual que en el camino de archivo (store.js updateDb): la foto previa sale del
    // documento ya normalizado y con la revisión asignada. Contra el crudo, una reparación
    // de la normalización contaba como cambio y una petición rechazada escribía el
    // documento y subía la versión — acá además dentro del lock global y forzando a cada
    // cliente conectado a volver a bajar el bootstrap.
    const snapshotBefore = JSON.stringify(db);
    const result = await mutator(db);
    const snapshotAfter = JSON.stringify(db);

    if (snapshotAfter !== snapshotBefore) {
      await snapshotStateVersion(client, { version: currentVersion, rawJson, origen: 'mutacion' });
      await writeStateVersion(client, db, currentVersion + 1);
    }

    return result;
  });
}

export async function previewStateRestore(client, version) {
  const { rows: [row] } = await client.query(
    `SELECT state.version AS current_version, state.data AS current_data, history.version, history.bytes
     FROM ${PG_STATE_TABLE} AS state
     LEFT JOIN ${PG_HISTORY_TABLE} AS history ON history.version = $1
     WHERE state.id = 1`,
    [version],
  );
  if (!row) throw new Error('No existe el documento de estado de Mesa IT.');
  if (row.version == null) throw new Error(`No existe la versión ${version} en el historial.`);
  return {
    currentVersion: Number(row.current_version),
    currentBytes: Buffer.byteLength(JSON.stringify(row.current_data)),
    targetVersion: row.version,
    targetBytes: row.bytes,
  };
}

export async function restoreStateVersion(client, version) {
  if (!getStateHistorySettings().enabled) {
    throw new Error('Habilita STATE_HISTORY_ENABLE para respaldar el estado antes de restaurar.');
  }
  return withLockedState(client, async ({ data, version: current }) => {
    const { rows: [target] } = await client.query(
      `SELECT data FROM ${PG_HISTORY_TABLE} WHERE version = $1`, [version],
    );
    if (!target) throw new Error(`No existe la versión ${version} en el historial.`);
    const currentVersion = Number(current);
    const nextVersion = currentVersion + 1;
    const restored = target.data;
    restored.meta ??= {};
    await snapshotStateVersion(client, {
      version: currentVersion, rawJson: JSON.stringify(data), origen: 'restauracion',
    });
    await writeStateVersion(client, restored, nextVersion);
    return { currentVersion, targetVersion: version, nextVersion };
  });
}
