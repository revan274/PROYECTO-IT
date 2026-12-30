import { getSharedPostgresPool, closeStore } from '../store.js';
import { migrateItam } from '../modules/itam-migrations.js';

if (process.argv.length !== 3 || process.argv[2] !== '--confirm' || !process.env.DATABASE_URL) {
  console.error('Define DATABASE_URL para la base autorizada y ejecuta npm run itam:migrate -- --confirm.');
  process.exitCode = 1;
} else {
  try {
    const pool = await getSharedPostgresPool();
    const version = await migrateItam(pool);
    console.log(`Esquema ITAM en versión ${version}.`);
  } catch (error) {
    console.error('No se pudo aplicar la migración ITAM.', error.code || 'ITAM_MIGRATION');
    process.exitCode = 1;
  } finally {
    await closeStore();
  }
}
