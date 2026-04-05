/**
 * Conecta ao banco padrão "postgres" e cria DB_NAME (se ainda não existir).
 * Uso: npm run db:create
 */
require('dotenv').config();
const { Client } = require('pg');

const name = process.env.DB_NAME;
if (!name || !/^[a-zA-Z0-9_]+$/.test(name)) {
  console.error('Defina DB_NAME válido no .env (apenas letras, números e _).');
  process.exit(1);
}

async function main() {
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: 'postgres',
  });

  await client.connect();

  const { rows } = await client.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [name]
  );

  if (rows.length) {
    console.log(`Banco "${name}" já existe.`);
  } else {
    await client.query(`CREATE DATABASE "${name}"`);
    console.log(`Banco "${name}" criado.`);
  }

  await client.end();
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
