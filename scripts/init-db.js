/**
 * Aplica database/schema.sql no banco configurado no .env
 * Uso: npm run db:init
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

async function main() {
  const file = path.join(__dirname, '..', 'database', 'schema.sql');
  let sql = fs.readFileSync(file, 'utf8');
  sql = sql
    .split('\n')
    .filter((line) => {
      const t = line.trim();
      return t.length && !t.startsWith('--');
    })
    .join('\n');

  const chunks = sql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length);

  const client = await pool.connect();
  try {
    for (const chunk of chunks) {
      await client.query(chunk + ';');
    }
    console.log('Tabelas criadas/atualizadas com sucesso.');
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
