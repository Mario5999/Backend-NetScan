const { closePool, query } = require('../src/db/pool');

async function main() {
  try {
    const { rows } = await query(
      'SELECT current_database() AS database, NOW() AS connected_at',
    );
    console.log(`Conexión PostgreSQL correcta: ${rows[0].database}`);
  } catch (error) {
    console.error(`No se pudo conectar a PostgreSQL: ${error.code || error.message}`);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

void main();
