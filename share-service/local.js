// Runs the PIN service on this computer for trying things out, with no account:
//   OWNER_KEY=any-24-characters-or-more node share-service/local.js
// Shares are kept in memory and vanish when it stops.

import http from 'node:http';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from './worker.js';

// The few D1 calls the worker uses, on Node's own SQLite.
export function localDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => db.prepare(sql).get(...args) || null,
    run: async () => { db.prepare(sql).run(...args); return { success: true }; },
  });
  return { prepare: (sql) => statement(sql) };
}

if (import.meta.main) {
  const env = { OWNER_KEY: process.env.OWNER_KEY || '', DB: localDb() };
  const port = Number(process.env.PORT) || 5191;
  http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const headers = { ...req.headers, 'cf-connecting-ip': req.socket.remoteAddress };
    const request = new Request(`http://127.0.0.1:${port}${req.url}`, { method: req.method, headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const out = await worker.fetch(request, env);
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  }).listen(port, '127.0.0.1', () => console.log(`PIN service on http://127.0.0.1:${port}`));
}
