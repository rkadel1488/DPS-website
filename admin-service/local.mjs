// Try the editor on this computer only. Nothing here touches GitHub or the live Firebase project.
// 1) firebase emulators:start --only auth,firestore --project dps-yearly-planner
// 2) node admin-service/local.mjs      3) open http://localhost:8080/admin.html
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { fakeGithub } from './fake-github.mjs';
import { LOGINS } from './logins.mjs';
import worker from './worker.js';

const PORT = +(process.env.PORT ?? 8080), AUTH = 'http://localhost:9099', STORE = 'http://localhost:8085', PROJECT = 'dps-yearly-planner';
for (const { email, password, name, website } of LOGINS) {
  const post = path => fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:${path}?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) }).then(r => r.json());
  let user = await post('signUp');
  if (!user.localId) user = await post('signInWithPassword');
  await fetch(`${STORE}/v1/projects/${PROJECT}/databases/(default)/documents/staff/${user.localId}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { name: { stringValue: name }, website: { booleanValue: website } } }) });
}

const hub = fakeGithub();
const env = { FIREBASE_PROJECT: PROJECT, FIRESTORE_URL: STORE, GITHUB_URL: `http://localhost:${PORT}/github`, GITHUB_REPO: 'o/r', GITHUB_BRANCH: 'main', Github_Token: 'fake', ALLOWED_ORIGINS: `http://localhost:${PORT}` };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.pdf': 'application/pdf' };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  if (url.pathname === '/github') return res.end(JSON.stringify(hub.handle(JSON.parse(body))));
  if (url.pathname.startsWith('/service/')) {
    const r = await worker.fetch(new Request(url.origin + url.pathname.slice(8) + url.search, { method: req.method, headers: req.headers, body: body.length ? body : undefined }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(Buffer.from(await r.arrayBuffer()));
  }
  const path = decodeURIComponent(url.pathname).slice(1) || 'index.html';
  const file = /^(assets\/|[\w-]+\.html$)/.test(path) && !path.includes('..') ? hub.get(path) : null;
  res.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  res.end(file ?? 'Not found');
}).listen(PORT, '127.0.0.1', () => console.log(`Open http://localhost:${PORT}/admin.html`));
