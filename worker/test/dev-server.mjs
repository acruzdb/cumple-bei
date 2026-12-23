// Servidor de pruebas: la web estática + el Worker real con D1/KV simulados.
// Uso: node worker/test/dev-server.mjs <puerto>
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import worker from '../src/index.js';
import { makeEnv } from './shim.mjs';

const port = Number(process.argv[2] || 8799);
const root = new URL('../../', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

const env = makeEnv();
env.ASSETS = {
  async fetch(req) {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = normalize(join(root, p));
    if (!f.startsWith(root) || f.includes('/worker/') || f.includes('/.git/') || !existsSync(f) || !statSync(f).isFile())
      return new Response('nf', { status: 404 });
    return new Response(readFileSync(f), { headers: { 'Content-Type': types[extname(f)] || 'application/octet-stream' } });
  },
};

http.createServer(async (rq, rs) => {
  const chunks = []; for await (const c of rq) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const req = new Request('http://127.0.0.1:' + port + rq.url, {
    method: rq.method, headers: rq.headers, body: ['GET', 'HEAD'].includes(rq.method) ? undefined : body,
  });
  const res = await worker.fetch(req, env);
  const out = Buffer.from(await res.arrayBuffer());
  rs.writeHead(res.status, Object.fromEntries(res.headers));
  rs.end(out);
}).listen(port, '127.0.0.1', () => console.log('listo ' + port));
