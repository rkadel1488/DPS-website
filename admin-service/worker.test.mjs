// Run: node --test admin-service/*.test.mjs
// Uses a stand-in for GitHub and for Firestore's answer. The real Firestore rules are tested by rules.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import worker from './worker.js';
import { fakeGithub } from './fake-github.mjs';
import { PAGES, parse, getBackground } from '../assets/js/page-engine.js';

const ORIGIN = 'https://rkadel1488.github.io';
const env = { FIREBASE_PROJECT: 'p', GITHUB_REPO: 'o/r', GITHUB_BRANCH: 'main', ALLOWED_ORIGINS: ORIGIN, Github_Token: 'fake' };
const token = uid => `x.${Buffer.from(JSON.stringify({ user_id: uid })).toString('base64url')}.x`;
const STAFF = {
  asha: { fields: { name: { stringValue: 'Asha' }, website: { booleanValue: true } } },
  planner: { fields: { name: { stringValue: 'Planner only' } } },
};
let hub, failSaves = 0, savedAnyway = false;
globalThis.fetch = async (url, init) => {
  if (url.includes('firestore')) {
    const uid = url.split('/').at(-1);
    if (uid === 'expired') return Response.json({}, { status: 401 });
    return STAFF[uid] ? Response.json(STAFF[uid]) : Response.json({}, { status: 403 });
  }
  const query = JSON.parse(init.body);
  if (query.query.startsWith('mutation') && failSaves > 0) {
    failSaves--;
    if (savedAnyway) hub.handle(query);
    return Response.json({ message: 'Something went wrong' }, { status: 502 });
  }
  return Response.json(hub.handle(query));
};
const call = async (path, body, uid = 'asha') => {
  const res = await worker.fetch(new Request('https://w' + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { Origin: ORIGIN, ...(uid && { Authorization: 'Bearer ' + token(uid) }) },
  }), env);
  return { status: res.status, ...await res.json() };
};
const key = (html, text) => { const p = parse(html); return p.nodes.find(n => n.text && html.slice(n.start, n.end).trim() === text).i; };
const faculty = () => hub.get('faculty.html').toString();
const rename = async (from, to) => {
  const { html, commit } = await call('/page?page=faculty.html');
  return call('/publish', { page: 'faculty.html', commit, edits: { texts: { [key(html, from)]: to } } });
};
test.beforeEach(() => { hub = fakeGithub(); });

test('only approved website staff get in', async () => {
  assert.equal((await call('/page?page=faculty.html', null, null)).status, 401);
  assert.equal((await call('/page?page=faculty.html', null, 'expired')).status, 401);
  for (const uid of ['planner', 'stranger']) {
    assert.equal((await call('/history', null, uid)).status, 403);
    assert.equal((await call('/publish', { page: 'faculty.html' }, uid)).status, 403);
  }
  assert.equal(hub.commits.length, 1);
});

test('publish changes only the edited words, and undo brings them back', async () => {
  const before = faculty();
  assert.equal((await rename('Our Professional Educators', 'Our <script>alert(1)</script> Team')).status, 200);
  assert.equal(faculty(), before.replace('Our Professional Educators', 'Our &lt;script&gt;alert(1)&lt;/script&gt; Team'));
  const { changes } = await call('/history');
  assert.deepEqual([changes[0].by, changes[0].page], ['Asha', 'faculty.html']);
  assert.equal((await call('/undo', { commit: changes[0].commit })).status, 200);
  assert.equal(faculty(), before);
});

test('two people editing the same page cannot overwrite each other', async () => {
  const { html, commit } = await call('/page?page=faculty.html');
  await rename('Our Professional Educators', 'First');
  const late = await call('/publish', { page: 'faculty.html', commit, edits: { texts: { [key(html, 'Our Professional Educators')]: 'Second' } } });
  assert.equal(late.status, 409);
  assert.match(faculty(), /First/);
});

test('files outside the list and unsafe changes are refused', async () => {
  const { html, commit } = await call('/page?page=faculty.html');
  for (const page of ['firestore.rules', '../x', 'constructor', 'admin.html']) assert.equal((await call('/publish', { page, commit })).status, 400, page);
  const link = parse(html).nodes.find(n => n.tag === 'a' && !n.shared);
  if (link) assert.equal((await call('/publish', { page: 'faculty.html', commit, edits: { attrs: { [link.i]: { href: 'javascript:alert(1)' } } } })).status, 400);
  assert.equal(hub.commits.length, 1);
});

test('pictures are checked by content, not by name', async () => {
  const { html, commit } = await call('/page?page=facilities.html');
  const img = parse(html).nodes.find(n => n.tag === 'img' && !n.shared).i;
  const send = (bytes, ext, include = true) => {
    const path = `assets/images/uploads/${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.${ext}`;
    return call('/publish', { page: 'facilities.html', commit, edits: { attrs: { [img]: { src: path, alt: 'Lab "new"' } } }, images: include ? { [path]: bytes.toString('base64') } : {} });
  };
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(20)]);
  assert.equal((await send(Buffer.from('<svg onload=alert(1)>'), 'png')).status, 400);
  assert.equal((await send(png, 'jpg')).status, 400);
  assert.equal((await send(png, 'png', false)).status, 400);
  assert.equal((await send(png, 'png')).status, 200);
  assert.match(hub.get('facilities.html').toString(), /alt="Lab &quot;new&quot;"/);
});

test('a passing GitHub fault is retried, and never publishes twice', async () => {
  const publish = async text => {
    const { html, commit } = await call('/page?page=about.html');
    const i = parse(html).nodes.find(n => n.text && !n.shared).i;
    const before = hub.commits.length;
    const { status } = await call('/publish', { page: 'about.html', commit, edits: { texts: { [i]: text } } });
    return [status, hub.commits.length - before];
  };
  failSaves = 1;
  assert.deepEqual(await publish('Retry one'), [200, 1]);
  failSaves = 1; savedAnyway = true;
  assert.deepEqual(await publish('Retry two'), [200, 1]);
  failSaves = 2; savedAnyway = false;
  assert.deepEqual(await publish('Retry three'), [502, 0]);
  assert.equal(failSaves, 0);
});

test('a banner background picture can be replaced', async () => {
  const { html, commit } = await call('/page?page=eca.html');
  const { nodes, src } = parse(html);
  const banner = nodes.find(n => !n.text && getBackground(src.slice(n.start, n.openEnd))).i;
  const bytes = Buffer.concat([Buffer.from('RIFF0000WEBP'), Buffer.alloc(20)]);
  const path = `assets/images/uploads/${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.webp`;
  const send = (background, images) => call('/publish', { page: 'eca.html', commit, edits: { attrs: { [banner]: { background } } }, images });
  assert.equal((await send("x') url(https://evil.com/a.png", {})).status, 400);
  assert.equal((await send(path, {})).status, 400);
  assert.equal((await send(path, { [path]: bytes.toString('base64') })).status, 200);
  assert.equal(hub.get('eca.html').toString(), html.replace('assets/images/SPORTS-1.webp', path));
  assert.ok(hub.get(path).equals(bytes));
});

const WEBP = n => Buffer.concat([Buffer.from('RIFF0000WEBP'), Buffer.alloc(20, n)]);
const uploadPath = bytes => `assets/images/uploads/${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.webp`;

test('new pictures can be added where the page had none, and undone', async () => {
  const { html, commit } = await call('/page?page=about.html');
  const { nodes, spare } = parse(html);
  const [, img, , words] = nodes.slice(spare.i), path = uploadPath(WEBP(1));
  const section = nodes.find(n => n.tag === 'section' && !n.shared), order = section.parent.kids.map(k => String(k.i));
  const send = entry => call('/publish', { page: 'about.html', commit, images: { [path]: WEBP(1).toString('base64') }, edits: {
    orders: { [section.parent.i]: [...order, entry] }, attrs: { [`c1/${img.i}`]: { src: path, alt: 'Hall' } }, texts: { [`c1/${words.i}`]: 'New <b>hall' },
  } });
  assert.equal((await send(String(spare.i))).status, 400);
  assert.equal((await send(`c1:${spare.i}`)).status, 200);
  const after = hub.get('about.html').toString(), added = `<figure class="added-picture"><img src="${path}" alt="Hall" loading="lazy"><figcaption>New &lt;b&gt;hall</figcaption></figure>`;
  assert.ok(after.includes(added));
  assert.ok(after.endsWith('</html>\n') || after.endsWith('</html>'));
  await call('/undo', { commit: (await call('/history')).changes[0].commit });
  assert.equal(hub.get('about.html').toString(), html);
});

test('the pop-up notice can be shown and stopped, and nothing else on the page changes', async () => {
  const path = uploadPath(WEBP(2));
  const publish = async (attrs, images) => {
    const { html, commit } = await call('/page?page=index.html'), { nodes, src } = parse(html);
    const box = nodes.find(n => !n.text && src.slice(n.start, n.openEnd).includes('data-notice=')), part = tag => nodes.find(n => n.tag === tag && n.start > box.start).i;
    return call('/publish', { page: 'index.html', commit, images, edits: { attrs: attrs(box.i, part('a'), part('img')) } });
  };
  const start = hub.get('index.html').toString();
  assert.equal((await publish(box => ({ [box]: { notice: 'on" onclick="x' } }))).status, 400);
  assert.equal((await publish((box, a) => ({ [a]: { notice: 'on' } }))).status, 400);
  assert.equal((await publish((box, a, img) => ({ [box]: { notice: 'on' }, [a]: { href: 'admissions.html' }, [img]: { src: path, alt: 'Holiday' } }), { [path]: WEBP(2).toString('base64') })).status, 200);
  assert.match(hub.get('index.html').toString(), new RegExp(`data-notice="on"[\\s\\S]*<a href="admissions.html"><img src="${path}" alt="Holiday"></a>`));
  assert.equal((await call('/history')).changes[0].title, 'Pop-up notice changed');
  assert.equal((await publish(box => ({ [box]: { notice: 'off' } }))).status, 200);
  await call('/undo', { commit: (await call('/history')).changes.at(-1).commit });
  assert.equal(hub.get('index.html').toString(), start);
});

test('a shared change reaches all pages once, survives a page undo, and can be undone', async () => {
  const start = Object.fromEntries(Object.keys(PAGES).map(p => [p, hub.get(p).toString()]));
  await rename('Our Professional Educators', 'Team');
  const pageChange = (await call('/history')).changes[0].commit;
  const item = { text: 'Mission &amp; Vision', href: 'mission-and-vision.html' };
  assert.equal((await call('/shared', { ...item, newText: 'Goals & Values' })).pages, Object.keys(PAGES).length);
  for (const p of Object.keys(PAGES)) assert.match(hub.get(p).toString(), /Goals &amp; Values/, p);
  await call('/undo', { commit: pageChange });
  assert.match(faculty(), /Our Professional Educators/);
  assert.match(faculty(), /Goals &amp; Values/);
  const shared = (await call('/history')).changes.find(c => c.kind === 'shared').commit;
  assert.equal((await call('/undo', { commit: shared })).status, 200);
  for (const p of Object.keys(PAGES)) assert.equal(hub.get(p).toString(), start[p], p);
  assert.equal((await call('/shared', { ...item, newText: 'a\nb' })).status, 400);
});

test('contact details: change, undo, and no undo after merging two numbers', async () => {
  const start = faculty();
  await rename('Our Professional Educators', 'Team');
  const pageChange = (await call('/history')).changes[0].commit;
  assert.equal((await call('/contact', { from: '+977 9820756608', to: '+977 9811111111' })).status, 200);
  assert.doesNotMatch(Object.keys(PAGES).map(p => hub.get(p)).join() + hub.get('assets/js/main.js'), /9820756608/);
  await call('/undo', { commit: pageChange });
  assert.doesNotMatch(faculty(), /9820756608/);
  await call('/undo', { commit: (await call('/history')).changes.find(c => c.kind === 'contact').commit });
  assert.equal(faculty(), start);
  await call('/contact', { from: '+977 9820756605', to: '+977 9820756608' });
  assert.equal((await call('/undo', { commit: (await call('/history')).changes[0].commit })).status, 409);
});
