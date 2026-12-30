import { leerEnteroDeEntorno } from '../utils/env.js';
import { itamEnabled } from './itam-migrations.js';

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
  } catch (error) {
    if (['PIT02', 'PIT04', 'PIT05', 'PIT06', '2200H'].includes(error.code)) throw error;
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
    const result = await mutator(db, client);
    const snapshotAfter = JSON.stringify(db);

    if (snapshotAfter !== snapshotBefore) {
      if (itamEnabled()) await client.query("SELECT set_config('mesa.itam_enabled', 'on', true)");
      await snapshotStateVersion(client, { version: currentVersion, rawJson, origen: 'mutacion' });
      await writeStateVersion(client, db, currentVersion + 1);
    }

    return result;
  });
}

function getStateUsers(users) {
  return Array.isArray(users) ? users.filter((user) => user && typeof user === 'object') : [];
}

function indexUsersById(users) {
  const byId = new Map();
  for (const user of getStateUsers(users)) {
    const id = Number(user.id);
    if (Number.isSafeInteger(id) && id > 0) byId.set(id, user);
  }
  return byId;
}

function getAccessChanges(currentUsers, restoredUsers) {
  const currentById = indexUsersById(currentUsers);
  const changes = { active: [], password: [], returning: [] };
  for (const restored of getStateUsers(restoredUsers)) {
    const current = currentById.get(Number(restored.id));
    // Los snapshots legacy pueden contener usernames fuera del formato actual.
    const name = typeof restored.username === 'string' ? restored.username.trim() : '';
    const username = /^[a-z0-9._-]+$/i.test(name)
      ? name
      : '(usuario sin nombre mostrable)';
    if (!current) {
      changes.returning.push(username);
      continue;
    }
    if ((current.activo !== false) !== (restored.activo !== false)) changes.active.push(username);
    if ((current.passwordHash ?? '') !== (restored.passwordHash ?? '')) changes.password.push(username);
  }
  return changes;
}

export async function previewStateRestore(client, version) {
  const { rows: [row] } = await client.query(
    `SELECT state.version AS current_version, state.data AS current_data,
            history.version, history.bytes, history.data->'users' AS target_users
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
    accessChanges: getAccessChanges(row.current_data?.users, row.target_users),
  };
}

function finiteCounter(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const id = Number(value);
  return Number.isFinite(id) ? id : undefined;
}

function authVersionOf(user) {
  const version = Number(user?.authVersion);
  return Number.isFinite(version) ? Math.max(0, Math.trunc(version)) : 0;
}

export async function restoreStateVersion(client, version) {
  if (!getStateHistorySettings().enabled) {
    throw new Error('Habilita STATE_HISTORY_ENABLE para respaldar el estado antes de restaurar.');
  }
  // auth-persistence importa el store. La carga diferida evita un ciclo al iniciar.
  const { PG_SESSION_TABLE } = await import('./auth-persistence.js');
  return withLockedState(client, async ({ data, version: current }) => {
    const { rows: [target] } = await client.query(
      `SELECT data FROM ${PG_HISTORY_TABLE} WHERE version = $1`, [version],
    );
    if (!target) throw new Error(`No existe la versión ${version} en el historial.`);
    const { rows: [schema] } = await client.query("SELECT to_regclass('itam_asset_identity') IS NOT NULL AS present");
    if (schema.present) {
      const { rowCount } = await client.query('SELECT 1 FROM itam_asset_identity LIMIT 1');
      if (rowCount) throw new Error('Hay identidades ITAM asignadas. Restaura el respaldo coordinado de PostgreSQL.');
    }
    const currentVersion = Number(current);
    const nextVersion = currentVersion + 1;
    const restored = target.data;
    if (!restored.meta || typeof restored.meta !== 'object' || Array.isArray(restored.meta)) {
      restored.meta = {};
    }
    for (const key of ['nextId', 'nextAssetTagNumber']) {
      const restoredCounter = finiteCounter(restored.meta[key]);
      const currentCounter = finiteCounter(data?.meta?.[key]);
      if (restoredCounter !== undefined || currentCounter !== undefined) {
        restored.meta[key] = Math.max(restoredCounter ?? -Infinity, currentCounter ?? -Infinity);
      }
    }

    const currentUsers = indexUsersById(data?.users);
    for (const user of getStateUsers(restored.users)) {
      const authVersion = Math.max(authVersionOf(user), authVersionOf(currentUsers.get(Number(user.id)))) + 1;
      if (!Number.isSafeInteger(authVersion)) {
        throw new Error('No se pudo incrementar la versión de autenticación de una cuenta.');
      }
      user.authVersion = authVersion;
    }

    await snapshotStateVersion(client, {
      version: currentVersion, rawJson: JSON.stringify(data), origen: 'restauracion',
    });
    await writeStateVersion(client, restored, nextVersion);
    try {
      await client.query(`DELETE FROM ${PG_SESSION_TABLE}`);
    } catch {
      throw new Error('No se pudieron cerrar las sesiones. Se canceló la restauración.');
    }
    return { currentVersion, targetVersion: version, nextVersion };
  });
}
