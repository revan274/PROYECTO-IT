import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { attachPoolErrorHandler, buildPoolOptions } from '../modules/postgres-pool.js';
import { listStateHistory, previewStateRestore, restoreStateVersion } from '../modules/postgres-state.js';

const HELP = `Uso:
  npm run state:restore -- --list
  npm run state:restore -- --version N --dry-run
  npm run state:restore -- --version N --confirm`;

export async function runStateRestore(argv, {
  env = process.env,
  openPool = (connectionString) => attachPoolErrorHandler(
    new Pool(buildPoolOptions({ connectionString, max: 1 }, env)),
    () => console.warn('Se perdió una conexión con PostgreSQL.'),
  ),
  log = console.log,
  error = console.error,
} = {}) {
  const [flag, rawVersion, mode] = argv;
  if (argv.length === 1 && flag === '--help') {
    log(HELP);
    return 0;
  }

  const listOnly = argv.length === 1 && flag === '--list';
  const version = Number(rawVersion);
  if (!listOnly && !(argv.length === 3 && flag === '--version'
    && /^[1-9]\d*$/.test(rawVersion) && version <= 2_147_483_647
    && (mode === '--dry-run' || mode === '--confirm'))) {
    error(HELP);
    return 1;
  }

  const connectionString = env.DATABASE_URL?.trim();
  if (!connectionString) {
    error('DATABASE_URL es obligatoria para consultar o restaurar el historial.');
    return 1;
  }

  let pool;
  try {
    pool = openPool(connectionString);
    if (listOnly) {
      const versions = await listStateHistory(pool);
      for (const { version, bytes, origen, created_at } of versions) {
        log(`${version}\t${bytes} bytes\t${origen}\t${new Date(created_at).toISOString()}`);
      }
      if (versions.length === 0) log('No hay versiones en el historial.');
    } else if (mode === '--dry-run') {
      const plan = await previewStateRestore(pool, version);
      log(`Versión actual ${plan.currentVersion} (${plan.currentBytes} bytes).`);
      log(`Versión seleccionada ${plan.targetVersion} (${plan.targetBytes} bytes).`);
      const { active, password, returning } = plan.accessChanges;
      for (const [label, usernames] of [
        ['Usuarios con cambio de estado activo', active],
        ['Usuarios con cambio de contraseña', password],
        ['Usuarios que reaparecerían', returning],
      ]) {
        log(`${label}: ${usernames.length}${usernames.length ? ` (${usernames.join(', ')})` : ''}.`);
      }
    } else {
      const client = await pool.connect();
      try {
        const result = await restoreStateVersion(client, version);
        log(`Versión ${result.targetVersion} restaurada como ${result.nextVersion}. Se respaldó la versión ${result.currentVersion}.`);
        log('Todas las sesiones se cerraron. Revisa usuarios y contraseñas: la versión restaurada puede reactivar cuentas o contraseñas anteriores.');
      } finally {
        client.release();
      }
    }
    return 0;
  } finally {
    await pool?.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await runStateRestore(process.argv.slice(2));
  } catch {
    // Nunca imprimir errores crudos del driver, que pueden incluir datos o credenciales.
    console.error('Falló la operación. Comprueba la conexión, la versión indicada y que el historial esté habilitado para restaurar.');
    process.exitCode = 1;
  }
}
