// Cloudflare Worker behind admin.html: the only thing that can change the website.
// It checks who is asking, checks every edit, then saves one commit to GitHub.
// Settings are in wrangler.toml. Github_Token is a Cloudflare secret, never in a file.
import { Buffer } from 'node:buffer';
import {
  PAGES, UPLOAD, EditError, parse, render, applySharedFast, keepShared, contactReplacer, sharedText, tidy,
} from '../assets/js/page-engine.js';

const CONTACT_FILES = [...Object.keys(PAGES), 'assets/js/main.js'];
const PREFIX = 'Website editor: ';
const MAX_BODY = 8_000_000;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const stop = (status, message) => { throw new HttpError(status, message); };

// Firestore checks the login token itself, and its rules only let people read their own
// staff document. So a forged, expired or unapproved login never gets past this request.
async function editor(request, env) {
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]*)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!token) stop(401, 'Please log in.');
  let uid;
  try { uid = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).user_id; } catch { /* handled below */ }
  if (!/^[\w-]{1,128}$/.test(uid ?? '')) stop(401, 'Please log in again.');
  const base = env.FIRESTORE_URL ?? 'https://firestore.googleapis.com';
  const res = await fetch(`${base}/v1/projects/${env.FIREBASE_PROJECT}/databases/(default)/documents/staff/${uid}`,
    { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) stop(401, 'Your login has expired. Please log in again.');
  if (res.status >= 500 || res.status === 429) stop(503, 'Cannot check your login right now. Please try again.');
  const fields = res.ok ? (await res.json()).fields : null;
  if (fields?.website?.booleanValue !== true) stop(403, 'This login is not approved to edit the website.');
  return tidy(fields.name?.stringValue ?? '').slice(0, 60) || 'Staff';
}

async function github(env, query, variables) {
  const res = await fetch(env.GITHUB_URL ?? 'https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.Github_Token}`, 'User-Agent': 'school-website-editor', 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) {
    console.error('GitHub', res.status, JSON.stringify(body.errors ?? body.message));
    if (body.errors?.some(e => e.type === 'STALE_DATA' || /expected .*head/i.test(e.message))) {
      stop(409, 'Someone else published at the same moment. Please try again.');
    }
    stop(502, 'GitHub did not accept the request. Nothing was changed.');
  }
  return body.data;
}

// files: [[path, commit]], where commit may be missing (latest) or "<id>^" (just before it).
async function read(env, files) {
  const [owner, name] = env.GITHUB_REPO.split('/');
  const data = await github(env,
    `query($owner:String!,$name:String!,$ref:String!,${files.map((_, i) => `$e${i}:String!`)}){repository(owner:$owner,name:$name){` +
    `ref(qualifiedName:$ref){target{oid}}${files.map((_, i) => `f${i}:object(expression:$e${i}){...on Blob{text isTruncated}}`).join(' ')}}}`,
    { owner, name, ref: `refs/heads/${env.GITHUB_BRANCH}`, ...Object.fromEntries(files.map(([path, at], i) => [`e${i}`, `${at ?? env.GITHUB_BRANCH}:${path}`])) });
  const repo = data.repository;
  return {
    head: repo.ref.target.oid,
    texts: files.map(([path], i) => {
      const file = repo[`f${i}`];
      if (typeof file?.text !== 'string' || file.isTruncated) stop(404, `${path} could not be read.`);
      return file.text;
    }),
  };
}

// The message body is what History shows, and what Undo uses.
async function save(env, head, title, info, files) {
  if (!files.length) stop(400, 'Nothing has changed.');
  const body = JSON.stringify(info);
  const send = () => github(env, 'mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}', {
    input: {
      branch: { repositoryNameWithOwner: env.GITHUB_REPO, branchName: env.GITHUB_BRANCH },
      expectedHeadOid: head,
      message: { headline: PREFIX + title, body },
      fileChanges: { additions: files.map(([path, contents]) => ({ path, contents })) },
    },
  });
  let data;
  try { data = await send(); } catch (err) {
    if (err.status !== 502) throw err;
    // GitHub sometimes fails for a moment, and may have saved the commit anyway. Look before trying once more.
    const [last, before] = await commits(env, 2);
    if (before?.oid === head && last.messageBody === body) return { commit: last.oid };
    data = await send();
  }
  return { commit: data.createCommitOnBranch.commit.oid };
}
const base64 = text => Buffer.from(text).toString('base64');
const pageName = page => Object.hasOwn(PAGES, page ?? '') ? page : stop(400, 'Unknown page.');
const commitId = id => /^[a-f0-9]{40}$/.test(id ?? '') ? id : stop(400, 'Unknown version.');

async function readImages(images = {}, html) {
  const entries = Object.entries(images).filter(([path]) => html.includes(path));
  if (entries.length > 12) stop(400, 'Please publish at most 12 new pictures at a time.');
  return Promise.all(entries.map(async ([path, data]) => {
    if (!UPLOAD.test(path) || typeof data !== 'string') stop(400, 'That picture cannot be used.');
    const bytes = Buffer.from(data, 'base64');
    const type = bytes.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'jpg'
      : bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'png'
      : bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : '';
    const hash = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex').slice(0, 32);
    if (path !== `assets/images/uploads/${hash}.${type}`) stop(400, 'That file is not a JPEG, PNG or WebP picture.');
    if (bytes.length > 1_500_000) stop(400, 'That picture is too big.');
    return [path, bytes.toString('base64')];
  }));
}

async function publishPage(env, by, { page, commit, edits, images }) {
  pageName(page);
  const { head, texts: [now, seen] } = await read(env, [[page], [page, commitId(commit)]]);
  if (now !== seen) stop(409, 'Someone else changed this page while you were editing.');
  const html = render(parse(now), edits ?? {});
  if (html === now) stop(400, 'Nothing has changed.');
  // A new picture must arrive with this publish, or already be in the page.
  const pictures = await readImages(images, html);
  for (const [path] of html.matchAll(/assets\/images\/uploads\/[^"')]+/g)) {
    if (!now.includes(path) && !pictures.some(([p]) => p === path)) stop(400, 'A new picture is missing. Please choose it again.');
  }
  return save(env, head, Object.values(edits.attrs ?? {}).some(a => a.notice) ? 'Pop-up notice changed' : `${PAGES[page]} page changed`, { kind: 'page', by, page }, [[page, base64(html)], ...pictures]);
}

// Writes `change` on every page. merged = the new value was already in use somewhere,
// so swapping back later would change too much.
async function publishShared(env, by, change, title) {
  const contact = change.kind === 'contact';
  const paths = contact ? CONTACT_FILES : Object.keys(PAGES);
  const { head, texts } = await read(env, paths.map(p => [p]));
  let edit, merged = false;
  if (contact) {
    const { from, to } = change;
    if (typeof from !== 'string' || typeof to !== 'string') stop(400, 'Enter the old and new contact details.');
    edit = contactReplacer(from, to);
    const back = contactReplacer(to, from);
    merged = texts.some(t => back(t) !== t);
  } else {
    if ([change.text, change.href].some(v => typeof v !== 'string' || v.length > 5000)) stop(400, 'That item was not found.');
    change.shown = sharedText(change);
    edit = src => applySharedFast(src, change, () => { merged = true; });
  }
  const files = texts.map((t, i) => [paths[i], t, edit(t)]).filter(([, before, after]) => before !== after);
  if (!files.length) stop(409, 'That item has changed since you opened it. Please open Shared parts again.');
  const result = await save(env, head, title, { ...change, by, merged }, files.map(([p, , after]) => [p, base64(after)]));
  return { ...result, pages: files.length };
}

async function commits(env, count) {
  const [owner, name] = env.GITHUB_REPO.split('/');
  const data = await github(env,
    `query($owner:String!,$name:String!,$ref:String!){repository(owner:$owner,name:$name){ref(qualifiedName:$ref){target{...on Commit{history(first:${count}){nodes{oid committedDate messageHeadline messageBody}}}}}}}`,
    { owner, name, ref: `refs/heads/${env.GITHUB_BRANCH}` });
  return data.repository.ref.target.history.nodes;
}

async function history(env) {
  return (await commits(env, 100)).filter(c => c.messageHeadline.startsWith(PREFIX)).flatMap(c => {
    try { return [{ commit: c.oid, date: c.committedDate, title: c.messageHeadline.slice(PREFIX.length), ...JSON.parse(c.messageBody) }]; } catch { return []; }
  });
}

async function undo(env, by, { commit }) {
  const list = await history(env);
  const index = list.findIndex(c => c.commit === commitId(commit));
  const entry = list[index];
  if (!entry) stop(404, 'That change is too old to undo here.');
  const title = `Undid "${entry.title}"`.slice(0, 120);

  if (entry.kind === 'page') {
    pageName(entry.page);
    const { head, texts: [now, before] } = await read(env, [[entry.page], [entry.page, `${commit}^`]]);
    let html = keepShared(parse(before), parse(now));
    // Phone and email changes made since then must not come back.
    for (const c of list.slice(0, index).reverse()) if (c.kind === 'contact') html = contactReplacer(c.from, c.to)(html);
    return save(env, head, title, { kind: 'page', by, page: entry.page }, html === now ? [] : [[entry.page, base64(html)]]);
  }
  if (entry.merged) stop(409, 'This cannot be undone automatically, because the new value was already used elsewhere. Please change it by hand.');
  if (entry.kind === 'contact') return publishShared(env, by, { kind: 'contact', from: entry.to, to: entry.from }, title);
  return publishShared(env, by, {
    kind: 'shared', text: entry.shown, href: entry.newHref ?? entry.href,
    newRaw: entry.text, newHref: entry.newHref === undefined ? undefined : entry.href,
  }, title);
}

async function route(request, env) {
  const url = new URL(request.url);
  const by = await editor(request, env);
  if (request.method === 'GET') {
    if (url.pathname === '/page') {
      const page = pageName(url.searchParams.get('page'));
      const { head, texts: [html] } = await read(env, [[page]]);
      return { html, commit: head, by };
    }
    if (url.pathname === '/all') return { pages: (await read(env, CONTACT_FILES.map(p => [p]))).texts };
    if (url.pathname === '/history') return { changes: await history(env), by };
  }
  if (request.method === 'POST') {
    const text = await request.text();
    if (text.length > MAX_BODY) stop(413, 'Too many new pictures at once. Please publish fewer.');
    let body;
    try { body = JSON.parse(text); } catch { /* handled below */ }
    if (!body || typeof body !== 'object') stop(400, 'The request could not be read.');
    if (url.pathname === '/publish') return publishPage(env, by, body);
    if (url.pathname === '/undo') return undo(env, by, body);
    if (url.pathname === '/shared') {
      const { text: old, href, newText, newHref } = body;
      return publishShared(env, by, { kind: 'shared', text: old, href, newText, newHref }, 'Shared part changed');
    }
    if (url.pathname === '/contact') return publishShared(env, by, { kind: 'contact', from: body.from, to: body.to }, 'Contact details changed');
  }
  return stop(404, 'Not found.');
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' };
    if (env.ALLOWED_ORIGINS.split(' ').includes(origin)) {
      Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' });
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      return Response.json(await route(request, env), { headers });
    } catch (err) {
      const status = err instanceof HttpError ? err.status : err instanceof EditError ? 400 : 500;
      if (status === 500) console.error(err);
      return Response.json({ error: status === 500 ? 'Something went wrong. Nothing was changed.' : err.message }, { status, headers });
    }
  },
};
