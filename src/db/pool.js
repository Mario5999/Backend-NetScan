const { Pool } = require('pg');
const { attachDatabasePool } = require('@vercel/functions');

require('dotenv').config();

const parsePositiveInteger = (value, fallback) => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const pool = new Pool({
  ...(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {}),
  max: parsePositiveInteger(process.env.DATABASE_POOL_MAX, 5),
  connectionTimeoutMillis: parsePositiveInteger(
    process.env.DATABASE_CONNECT_TIMEOUT_MS,
    5000,
  ),
  idleTimeoutMillis: parsePositiveInteger(process.env.DATABASE_IDLE_TIMEOUT_MS, 5000),
  ssl:
    process.env.DATABASE_SSL === 'true'
      ? { rejectUnauthorized: true }
      : false,
});
attachDatabasePool(pool);

pool.on('error', () => {
  console.error('PostgreSQL informó un error en una conexión inactiva del pool.');
});

function assertDatabaseConfigured() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Falta DATABASE_URL. Configúrala en Backend/.env o en el entorno del proceso.');
  }
}

async function query(text, values) {
  assertDatabaseConfigured();
  return pool.query(text, values);
}

async function withTransaction(work) {
  assertDatabaseConfigured();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function closePool() {
  await pool.end();
}

module.exports = { closePool, pool, query, withTransaction };
