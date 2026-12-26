// The PIN service: a Cloudflare Worker with a D1 database. It holds the parts of a
// plan its owner chose to share, and hands them to whoever types the right PIN.
//
//   POST   /open             { pin }      → { content, updatedAt }        anyone
//   GET    /check                         → { ok }                        owner
//   POST   /shares           { content }  → { id, pin }                   owner
//   PUT    /shares/:id       { content }  → { updatedAt }                 owner
//   POST   /shares/:id/pin                → { pin }                       owner
//   DELETE /shares/:id                    → { ok }                        owner
//
// Owner requests carry OWNER_KEY (a Worker secret) as a bearer token.

export const MAX_CONTENT = 1_900_000; // a D1 row can hold 2 MB
export const WRONG_PER_VISITOR = 10; // an hour
export const WRONG_OVERALL = 200; // an hour, however many visitors are guessing

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
};

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const bytes = (s) => new TextEncoder().encode(s);
const sha256 = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(s)));
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

async function isOwner(request, env) {
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const [a, b] = await Promise.all([sha256(given), sha256(env.OWNER_KEY)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Eight digits, each value equally likely.
function newPin() {
  const limit = 4_200_000_000;
  let n;
  do { [n] = crypto.getRandomValues(new Uint32Array(1)); } while (n >= limit);
  return String(n % 100_000_000).padStart(8, '0');
}

// Two shares can't have the same PIN; on the rare clash, draw again.
async function withFreshPin(save) {
  for (let i = 0; ; i++) {
    const pin = newPin();
    try { return { pin, result: await save(pin) }; } catch (err) { if (i >= 4 || !/UNIQUE/i.test(String(err))) throw err; }
  }
}

// Someone on IPv6 has a whole /64 to guess from, so count that as one visitor.
async function visitor(request, env) {
  let ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (ip.includes(':')) {
    const [head, tail] = ip.split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const full = ip.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
    ip = full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
  }
  return hex(await sha256(`${env.OWNER_KEY}|${ip}`)); // never store the address itself
}

async function open(request, env) {
  const body = await request.json().catch(() => null);
  const pin = String((body && body.pin) || '').replace(/\D/g, '');
  if (pin.length !== 8) return reply(400, { error: 'A PIN has 8 digits.' });

  const hour = Math.floor(Date.now() / 3_600_000);
  const limits = [[await visitor(request, env), WRONG_PER_VISITOR], ['all', WRONG_OVERALL]];
  const tooMany = () => reply(429, { error: 'Too many wrong PINs. Try again in an hour.' });
  for (const [who, max] of limits) {
    const row = await env.DB.prepare('SELECT n FROM guesses WHERE who = ? AND hour = ?').bind(who, hour).first();
    if (row && row.n >= max) return tooMany();
  }
  // Count the guess before looking, so many at once can't slip past the limit; a right one is taken back.
  for (const [who, max] of limits) {
    const row = await env.DB.prepare('INSERT INTO guesses (who, hour, n) VALUES (?, ?, 1) ON CONFLICT (who, hour) DO UPDATE SET n = n + 1 RETURNING n').bind(who, hour).first();
    if (row.n > max) return tooMany();
    if (who === 'all' && row.n === 1) await env.DB.prepare('DELETE FROM guesses WHERE hour < ?').bind(hour).run();
  }
  const share = await env.DB.prepare('SELECT content, updated_at FROM shares WHERE pin = ?').bind(pin).first();
  if (!share) return reply(404, { error: "That PIN doesn't match anything. Check it with whoever sent it." });
  for (const [who] of limits) await env.DB.prepare('UPDATE guesses SET n = n - 1 WHERE who = ? AND hour = ?').bind(who, hour).run();
  return reply(200, { content: JSON.parse(share.content), updatedAt: share.updated_at });
}

async function readContent(request) {
  const text = await request.text();
  if (bytes(text).length > MAX_CONTENT) return { error: reply(413, { error: "That's too much to share at once." }) };
  let body;
  try { body = JSON.parse(text); } catch { return { error: reply(400, { error: 'Not valid JSON.' }) }; }
  if (!body || typeof body.content !== 'object' || !body.content) return { error: reply(400, { error: 'Nothing to share.' }) };
  return { content: JSON.stringify(body.content) };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    try {
      if (!env.OWNER_KEY || env.OWNER_KEY.length < 24) return reply(500, { error: 'OWNER_KEY is missing or shorter than 24 characters.' });
      const { pathname } = new URL(request.url);
      const at = `${request.method} ${pathname}`;
      if (at === 'POST /open') return await open(request, env);

      if (!(await isOwner(request, env))) return reply(401, { error: 'That sharing key is not right.' });
      if (at === 'GET /check') return reply(200, { ok: true });
      if (at === 'POST /shares') {
        const { content, error } = await readContent(request);
        if (error) return error;
        const id = hex(crypto.getRandomValues(new Uint8Array(16)));
        const { pin } = await withFreshPin((p) => env.DB.prepare('INSERT INTO shares (id, pin, content, updated_at) VALUES (?, ?, ?, ?)').bind(id, p, content, Date.now()).run());
        return reply(201, { id, pin });
      }
      const match = pathname.match(/^\/shares\/([0-9a-f]{32})(\/pin)?$/);
      if (match) {
        const [, id, forPin] = match;
        const gone = () => reply(404, { error: 'That share is no longer online.' });
        if (forPin && request.method === 'POST') {
          const { pin, result } = await withFreshPin((p) => env.DB.prepare('UPDATE shares SET pin = ? WHERE id = ? RETURNING id').bind(p, id).first());
          return result ? reply(200, { pin }) : gone();
        }
        if (!forPin && request.method === 'PUT') {
          const { content, error } = await readContent(request);
          if (error) return error;
          const updatedAt = Date.now();
          const row = await env.DB.prepare('UPDATE shares SET content = ?, updated_at = ? WHERE id = ? RETURNING id').bind(content, updatedAt, id).first();
          return row ? reply(200, { updatedAt }) : gone();
        }
        if (!forPin && request.method === 'DELETE') {
          await env.DB.prepare('DELETE FROM shares WHERE id = ?').bind(id).run();
          return reply(200, { ok: true });
        }
      }
      return reply(404, { error: 'Not found.' });
    } catch (err) {
      console.error(err);
      return reply(500, { error: 'The sharing service had a problem. Try again in a minute.' });
    }
  },
};
