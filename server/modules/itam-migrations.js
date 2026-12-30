import { readFile } from 'node:fs/promises';

const migrations = [new URL('../migrations/itam/001-foundation.sql', import.meta.url)];
export const ITAM_SCHEMA_VERSION = migrations.length;

export async function migrateItam(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM mesa_it_state WHERE id = 1 FOR UPDATE');
    await client.query(`CREATE TABLE IF NOT EXISTS itam_schema_migrations (
      version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const { rows } = await client.query('SELECT version FROM itam_schema_migrations');
    const applied = new Set(rows.map(({ version }) => version));
    if ([...applied].some((version) => version < 1 || version > migrations.length)) {
      throw new Error('Versión de esquema ITAM incompatible.');
    }
    for (const [index, migration] of migrations.entries()) {
      const version = index + 1;
      if (applied.has(version)) continue;
      await client.query(await readFile(migration, 'utf8'));
      await client.query('INSERT INTO itam_schema_migrations(version) VALUES ($1)', [version]);
    }
    await client.query('COMMIT');
    return ITAM_SCHEMA_VERSION;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function itamEnabled() {
  return process.env.ITAM_ENABLED?.trim().toLowerCase() === 'true';
}

export async function itamSchemaReady(db) {
  const { rows: [row] } = await db.query("SELECT to_regclass('itam_schema_migrations') IS NOT NULL AS present");
  if (!row.present) return false;
  const result = await db.query('SELECT array_agg(version ORDER BY version) AS versions FROM itam_schema_migrations');
  const versions = result.rows[0]?.versions;
  return versions?.length === ITAM_SCHEMA_VERSION && versions.every((version, index) => version === index + 1);
}
