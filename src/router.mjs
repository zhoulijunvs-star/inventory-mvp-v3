import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createInventoryService, InsufficientStockError, NotFoundError, ValidationError } from './inventory-service.mjs';

function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function serveStatic(staticDir, req, res) {
  const filePath = req.url === '/' ? path.join(staticDir, 'index.html') : path.join(staticDir, req.url.replace(/^\//, ''));
  return readFile(filePath)
    .then((content) => {
      const ext = path.extname(filePath);
      const type = ext === '.js' ? 'text/javascript' : ext === '.css' ? 'text/css' : 'text/html';
      res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
      res.end(content);
    })
    .catch(() => {
      res.writeHead(404);
      res.end('Not found');
    });
}

export function createServer({ staticDir }) {
  const service = createInventoryService();

  return http.createServer(async (req, res) => {
const url = new URL(req.url, 'http://127.0.0.1');

    try {
      if (req.method === 'GET' && url.pathname === '/api/health') {
        return json(res, 200, { ok: true });
      }
      if (req.method === 'GET' && url.pathname === '/api/materials') {
        return json(res, 200, await service.listMaterials(Object.fromEntries(url.searchParams.entries())));
      }
      if (req.method === 'POST' && url.pathname === '/api/materials') {
        return json(res, 201, await service.createMaterial(await readBody(req)));
      }
      if (req.method === 'PUT' && url.pathname.startsWith('/api/materials/')) {
        const id = url.pathname.split('/').pop();
        return json(res, 200, await service.updateMaterial(id, await readBody(req)));
      }
      if (req.method === 'DELETE' && url.pathname.startsWith('/api/materials/')) {
        const id = url.pathname.split('/').pop();
        return json(res, 200, await service.deleteMaterial(id));
      }
      if (req.method === 'POST' && url.pathname === '/api/stock-in') {
        return json(res, 201, await service.recordStockIn(await readBody(req)));
      }
      if (req.method === 'POST' && url.pathname === '/api/stock-out') {
        return json(res, 201, await service.recordStockOut(await readBody(req)));
      }
      if (req.method === 'GET' && url.pathname === '/api/movements') {
        return json(res, 200, await service.listMovements(Object.fromEntries(url.searchParams.entries())));
      }
      if (req.method === 'GET' && url.pathname === '/api/alerts/low-stock') {
        return json(res, 200, await service.listLowStockMaterials());
      }
      return await serveStatic(staticDir, req, res);
    } catch (error) {
      if (error instanceof ValidationError) return json(res, 400, { error: error.message });
      if (error instanceof NotFoundError) return json(res, 404, { error: error.message });
      if (error instanceof InsufficientStockError) return json(res, 409, { error: error.message });
      if (error instanceof SyntaxError) return json(res, 400, { error: '请求体不是合法JSON' });
      return json(res, 500, { error: '服务器内部错误', detail: error.message });
    }
  });
}

