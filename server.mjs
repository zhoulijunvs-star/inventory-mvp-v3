import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from './src/router.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const server = createServer({
  staticDir: path.join(__dirname, 'public')
});

server.listen(PORT, HOST, () => {
  console.log(`Inventory MVP v3 running at http://${HOST}:${PORT}`);
});
