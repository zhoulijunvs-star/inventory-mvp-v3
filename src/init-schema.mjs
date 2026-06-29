import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './db.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const sqlPath = path.join(__dirname, '..', 'sql', 'init.sql');
const sql = await readFile(sqlPath, 'utf8');
const statements = sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);

for (const statement of statements) {
  await pool.query(statement);
}

console.log('Database schema initialized.');
await pool.end();
