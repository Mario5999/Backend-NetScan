const fs = require('node:fs/promises');
const path = require('node:path');
const { closePool, query } = require('../src/db/pool');

async function main() {
  const schemaPath = process.argv[2];
  if (!schemaPath) {
    throw new Error('Indica la ruta del archivo postgresql_schema.sql.');
  }

  const schema = await fs.readFile(path.resolve(schemaPath), 'utf8');
  await query(schema);
  console.log('Esquema inicial de NetScan aplicado correctamente.');
}

main()
  .catch((error) => {
    console.error(`No se pudo aplicar el esquema: ${error.code || error.message}`);
    process.exitCode = 1;
  })
  .finally(closePool);
