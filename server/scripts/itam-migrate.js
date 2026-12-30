import { getSharedPostgresPool, closeStore } from '../store.js';
import { migrateItam } from '../modules/itam-migrations.js';

const args = process.argv.slice(2);
if (!(args.length === 1 || args.length === 2) || args[0] !== '--confirm'
  || (args.length === 2 && args[1] !== '--labels') || !process.env.DATABASE_URL) {
  console.error('Define DATABASE_URL y ejecuta npm run itam:migrate -- --confirm [--labels] para la base autorizada.');
  process.exitCode = 1;
} else {
  try {
    const pool = await getSharedPostgresPool();
    // El predeploy existente conserva v1 hasta que se autorice explícitamente la ampliación.
    // Primero se despliega el lector compatible, luego se aplica --labels y al final el flag.
    const version = await migrateItam(pool, { targetVersion: args.includes('--labels') ? 2 : 1 });
    console.log(`Esquema ITAM en versión ${version}.`);
  } catch (error) {
    console.error('No se pudo aplicar la migración ITAM.', error.code || 'ITAM_MIGRATION');
    process.exitCode = 1;
  } finally {
    await closeStore();
  }
}
