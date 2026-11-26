// Local dev server that mimics Vercel: static files + /api/* functions.
// MOCK=1 node tests/devserver.js  → fake external APIs (no keys needed). PORT defaults to 8787.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.env.MOCK === '1') {
  const { installMockFetch } = await import('./mockfetch.js');
  installMockFetch();
  Object.assign(process.env, { BRAND24_API_KEY: 'test-key', BRAND24_PROJECT_ID: '1', GROQ_API_KEY: 'g', ...process.env });
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) {
    const name = u.pathname.slice(5).replace(/[^a-z]/g, '');
    const file = path.join(root, 'api', name + '.js');
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('{}'); }
    let body = ''; for await (const c of req) body += c;
    const { default: h } = await import(file);
    const out = { status(c) { res.statusCode = c; return out; }, json(b) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)); return out; }, setHeader: (k, v) => res.setHeader(k, v) };
    return h({ method: req.method, headers: req.headers, query: Object.fromEntries(u.searchParams), body }, out);
  }
  const f = path.join(root, u.pathname === '/' ? 'index.html' : path.normalize(u.pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(+process.env.PORT || 8787, () => console.log('http://localhost:' + (process.env.PORT || 8787)));
