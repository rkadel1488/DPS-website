import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import { getAuth, connectAuthEmulator, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { PAGES, EditError, parse, render, formatText, checkLink, getAttr, getBackground, captionAttr, sharedItems, applySharedFast, contactReplacer, stillFits, tidy } from './page-engine.js';

// The key below only names the project. Who may publish is decided by the publishing service.
const LOCAL = location.hostname === 'localhost';
const SERVICE = LOCAL ? location.origin + '/service' : 'https://dps-website-editor.dps-website.workers.dev';
const auth = getAuth(initializeApp({
  apiKey: 'AIzaSyDAj0prNYot1HHuTBQWBUIHFgc5WgBBqFg',
  authDomain: 'dps-yearly-planner.firebaseapp.com',
  projectId: 'dps-yearly-planner',
}));
if (LOCAL) connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });

const $ = id => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter(k => k != null && k !== false));
  return el;
};
const decode = s => new DOMParser().parseFromString(s.replace(/</g, '&lt;'), 'text/html').documentElement.textContent;
let toastTimer;
const toast = (message, ms = 6000) => {
  $('toast').replaceChildren(message);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').replaceChildren(), ms);
};
// Problems stay on screen until they are closed or the next button is pressed.
const problem = message => {
  toast(message);
  clearTimeout(toastTimer);
  $('toast').append(h('button', { type: 'button', textContent: 'Close', onclick: () => $('toast').replaceChildren() }));
};

async function api(path, body) {
  const res = await fetch(SERVICE + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + await auth.currentUser.getIdToken() },
    body: body && JSON.stringify(body),
  }).catch(() => { throw new Error('Cannot reach the publishing service. Check your internet and try again.'); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong. Nothing was changed.'), { status: res.status });
  return data;
}
// Runs a button's job once at a time and shows any problem in plain words.
const busy = (button, job) => async () => {
  if (button.disabled) return;
  button.disabled = true;
  $('toast').replaceChildren();
  try { await job(); } catch (err) { if (!(err instanceof EditError) && !err.status) console.error(err); problem(err.message); }
  finally { button.disabled = false; }
};
const action = (label, job, className = '') => {
  const b = h('button', { type: 'button', textContent: label, className });
  b.onclick = busy(b, job);
  return b;
};

// ---- Showing pages inside a locked frame (it cannot reach this login) ----

// The script goes first, so a quick tap counts even while pictures are still loading.
const inFrame = (html, page, script) => html.replace(/<head[^>]*>/i,
  m => `${m}<base href="${new URL(page, location.href).href.replace(/"/g, '%22')}"><script>(${script})()</` + 'script>');

const previewScript = () => {
  for (const type of ['click', 'submit']) addEventListener(type, e => { if (type === 'submit' || e.target.closest('a')) e.preventDefault(); }, true);
};
const editScript = () => {
  const css = document.createElement('style');
  css.textContent = '*{animation:none!important;transition:none!important;scroll-behavior:auto!important}span[data-e]:hover,img[data-e]:hover{outline:2px dashed #c98a1b;outline-offset:2px;cursor:pointer}.e-on{outline:3px solid #c98a1b!important;outline-offset:2px}.e-group{outline:2px dashed #0b6b3a!important;outline-offset:4px}';
  document.head.append(css);
  const find = key => document.querySelector('[data-e="' + key + '"]');
  addEventListener('submit', e => e.preventDefault(), true);
  addEventListener('click', e => {
    e.preventDefault();
    e.stopImmediatePropagation();
    let hit = e.target.closest('[data-e]');
    if (hit && hit.tagName !== 'IMG' && hit.tagName !== 'SPAN') {
      const inside = hit.querySelectorAll('span[data-e], img[data-e]');
      if (inside.length === 1) hit = inside[0];
    }
    // Pictures often sit under shading or text, so look through whatever is on top of them.
    const pictures = document.elementsFromPoint(e.clientX, e.clientY).filter(el => el.matches('img[data-e], [data-e][style*="url("]')
      && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    const link = hit?.closest('a');
    if (pictures.length && !hit?.matches('span, img') && (!link || link.contains(pictures[0]))) hit = pictures[0];
    if (hit) parent.postMessage({ key: hit.dataset.e, pictures: pictures.map(el => el.dataset.e) }, '*');
  }, true);
  addEventListener('message', e => {
    if (e.source !== parent) return;
    const { html, replace, on, group, scroll } = e.data;
    if (html) {
      const fresh = new DOMParser().parseFromString(html, 'text/html').querySelector('[data-e="' + replace + '"]');
      fresh.querySelectorAll('script').forEach(s => s.remove());
      find(replace).replaceWith(document.adoptNode(fresh));
    }
    document.querySelectorAll('.e-on,.e-group').forEach(el => el.classList.remove('e-on', 'e-group'));
    if (group) find(group)?.classList.add('e-group');
    if (on) {
      find(on)?.classList.add('e-on');
      if (scroll) find(on)?.scrollIntoView({ block: 'center' });
      // Blocks around the item that have room for a new picture below them (not inside a row, a link or a list).
      const spots = [];
      for (let el = find(on); el && el !== document.body; el = el.parentElement) {
        if (el.dataset.e && ['block', 'flow-root'].includes(getComputedStyle(el.parentElement).display)
          && getComputedStyle(el).position !== 'absolute' && !el.parentElement.closest('a,button,p,ul,ol,table,figure,form,dialog')) spots.push(el.dataset.e);
      }
      parent.postMessage({ on, spots }, '*');
    }
  });
};
const withoutScripts = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');

// ---- Login ----

onAuthStateChanged(auth, user => {
  for (const id of ['login', 'home', 'editor']) $(id).hidden = true;
  if (user && !user.isAnonymous) { $('home').hidden = false; show('pages'); } else { ed = null; $('login').hidden = false; }
});
$('loginForm').onsubmit = async e => {
  e.preventDefault();
  const form = e.target;
  $('loginError').textContent = '';
  try {
    await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value);
    form.reset();
  } catch (err) {
    $('loginError').textContent = err.code === 'auth/network-request-failed' ? 'No internet connection. Please try again.'
      : err.code === 'auth/too-many-requests' ? 'Too many tries. Please wait a few minutes.' : 'That email or password is not right.';
  }
};
$('forgot').onclick = busy($('forgot'), async () => {
  const email = $('loginForm').email.value.trim();
  if (!email) throw new Error('Type your email first, then press "Forgot password?" again.');
  await sendPasswordResetEmail(auth, email).catch(() => {});
  toast('If that email has a login, a message to reset the password is on its way.');
});
$('logout').onclick = () => signOut(auth);

// ---- Pages, Shared parts, History ----

const view = $('view');
let shownView;
async function show(name) {
  shownView = name;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-current', b.dataset.view === name);
  view.replaceChildren(h('p', { textContent: 'Loading…' }));
  try {
    const kids = await { pages: pagesView, notice: noticeView, shared: sharedView, history: historyView }[name]();
    if (shownView === name) view.replaceChildren(...kids);
  } catch (err) {
    if (shownView === name) view.replaceChildren(h('p', { className: 'error', textContent: err.message }), action('Try again', () => show(name)));
  }
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => show(b.dataset.view);

const draftKey = page => 'website-draft:' + page;
const readDraft = page => { try { return JSON.parse(localStorage.getItem(draftKey(page))); } catch { return null; } };

const pagesView = () => [
  h('h1', { textContent: 'Choose a page to change' }),
  h('ul', { className: 'rows' }, ...Object.entries(PAGES).map(([page, title]) => h('li', {},
    h('span', { className: 'grow', textContent: title }),
    localStorage.getItem(draftKey(page)) && h('span', { className: 'badge', textContent: 'Not published yet' }),
    h('a', { href: page, target: '_blank', rel: 'noopener', textContent: 'View' }),
    action('Edit', () => openEditor(page))))),
];

const PHONES = /\+977[ -]?\d[\d -]{6,}\d|\b0\d{2}-\d{6}\b/g, EMAILS = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function sharedView() {
  const pages = Object.keys(PAGES);
  const sources = (await api('/all')).pages.slice(0, pages.length);

  const contacts = new Map(), items = new Map();
  sources.forEach((src, i) => {
    for (const value of src.match(PHONES)?.concat(src.match(EMAILS) ?? []) ?? []) {
      if (value.endsWith('@example.com')) continue;
      const id = value.includes('@') ? value : value.replace(/\D/g, '');
      const c = contacts.get(id) ?? contacts.set(id, { value, pages: new Set() }).get(id);
      if (value.includes(' ')) c.value = value;
      c.pages.add(i);
    }
    for (const item of sharedItems(parse(src))) {
      const id = JSON.stringify([item.text, item.href]);
      (items.get(id) ?? items.set(id, { ...item, pages: new Set() }).get(id)).pages.add(i);
    }
  });
  const isContact = item => /^(tel|mailto):/.test(item.href) || !item.text.replace(PHONES, '').replace(EMAILS, '').replace(/[\s|,]/g, '') && item.text;

  const row = (name, used, fields, publish) => {
    const details = h('div', { hidden: true, className: 'grow' }, ...fields);
    const open = h('button', { type: 'button', textContent: 'Change' });
    const li = h('li', { className: 'stack' }, h('span', { className: 'grow' }, name, h('small', { textContent: 'On ' + plural(used.size, 'page') })), open);
    open.onclick = () => {
      li.replaceChildren(details);
      details.hidden = false;
      details.append(h('div', { className: 'tools' }, action('Preview and publish', publish, 'primary'), action('Cancel', () => show('shared'))));
      details.querySelector('input')?.focus();
    };
    return li;
  };
  const publish = async (path, body, used, change) => {
    const i = used.has(4) ? 4 : [...used][0]; // Faculty, or the first page that has it
    const html = change(sources[i]);
    if (!await ask(`Change ${plural(used.size, 'page')}?`, `This is how the ${PAGES[pages[i]]} page will look.`, 'Publish', inFrame(html, pages[i], previewScript))) return;
    await api(path, body);
    toast('Published. The website updates in about 1–2 minutes.');
    await show('shared');
  };

  const contactRows = [...contacts.values()].map(({ value, pages: used }) => {
    const input = h('input', { value });
    return row(value, used, [h('label', {}, `New ${value.includes('@') ? 'email' : 'number'}`, input)], () => {
      const to = input.value.trim();
      if (to === value) throw new Error('Nothing has changed.');
      return publish('/contact', { from: value, to }, used, contactReplacer(value, to));
    });
  });
  const titles = { 'announcement-bar': 'Notice bar', 'main-nav-wrapper': 'Menu', 'mobile-drawer': 'Phone menu', 'site-footer': 'Footer' };
  const sections = Object.entries(titles).flatMap(([part, title]) => {
    const rows = [...items.values()].filter(i => i.part === part && !isContact(i)).map(item => {
      const text = item.text && h('input', { value: decode(item.text) });
      const link = item.href && h('input', { value: decode(item.href) });
      return row(decode(item.text || item.label || item.href), item.pages,
        [text && h('label', {}, 'Text', text), link && h('label', {}, 'Link', link)].filter(Boolean), () => {
          const change = { text: item.text, href: item.href };
          if (text && text.value.trim() !== decode(item.text)) change.newText = text.value;
          if (link && link.value.trim() !== decode(item.href)) change.newHref = checkLink(link.value.trim());
          if (change.newText === undefined && change.newHref === undefined) throw new Error('Nothing has changed.');
          return publish('/shared', change, item.pages, src => applySharedFast(src, change));
        });
    });
    return rows.length ? [h('h2', { textContent: title }), h('ul', { className: 'rows' }, ...rows)] : [];
  });
  return [
    h('h1', { textContent: 'Shared parts' }),
    h('p', { className: 'hint', textContent: 'Change something once here and it changes on every page that uses it. Words used in both the menu and the footer change in both.' }),
    h('h2', { textContent: 'Phone numbers and emails' }), h('ul', { className: 'rows' }, ...contactRows), ...sections,
  ];
}

// The notice is a hidden box on the Home page. Each publish starts from the newest Home page.
async function noticeView() {
  const load = async () => {
    const { html, commit } = await api('/page?page=index.html');
    const model = parse(html), find = test => model.nodes.find(test);
    const box = find(n => !n.text && getAttr(source(model, n), 'data-notice'));
    if (!box) throw new Error('The Home page has no place for a pop-up notice.');
    const inside = tag => find(n => n.tag === tag && n.start > box.start && n.end < box.end);
    return { commit, model, box, link: inside('a'), img: inside('img') };
  };
  const now = await load();
  const value = (part, name) => decode(getAttr(source(now.model, now[part]), name) ?? '');
  const on = value('box', 'data-notice') === 'on', used = value('link', 'href') !== '#' || on || value('img', 'src').includes('/uploads/');
  const images = {};
  let src = used ? value('img', 'src') : '';

  const shown = h('img', { src, alt: '', hidden: !src });
  const file = h('input', { type: 'file', accept: 'image/*' });
  const words = h('textarea', { value: used ? value('img', 'alt') : '', maxLength: 300 });
  const link = h('input', { value: value('link', 'href').replace(/^#$/, ''), placeholder: 'admissions.html or https://…' });
  link.setAttribute('list', 'noticePages');
  file.onchange = busy(file, async () => {
    if (!file.files[0]) return;
    for (const old of Object.keys(images)) delete images[old];
    src = await addPicture(file.files[0], images);
    Object.assign(shown, { src: dataUrl(src, images), hidden: false });
  });
  const publish = async (title, text, yes, attrs) => {
    const fresh = await load();
    const edits = { attrs: attrs(fresh) };
    const html = render(fresh.model, edits, { image: path => images[path] && dataUrl(path, images) });
    if (!await ask(title, text, yes, inFrame(html, 'index.html', previewScript))) return;
    await api('/publish', { page: 'index.html', commit: fresh.commit, edits, images });
    toast('Published. The website updates in about 1–2 minutes.', 10000);
    await show('notice');
  };
  return [
    h('h1', { textContent: 'Pop-up notice' }),
    h('p', { className: 'hint', textContent: 'A picture that opens over the Home page. Each visitor sees it once per visit, and again when you change the picture.' }),
    h('p', {}, h('span', { className: 'badge', textContent: on ? 'Showing on the website now' : 'Not showing' })),
    h('div', { className: 'form' }, shown,
      h('label', {}, used ? 'Choose a new picture' : 'Choose the notice picture', file),
      h('label', {}, 'What the notice says (for people who cannot see the picture)', words),
      h('label', {}, 'Page to open when the picture is clicked (optional)', link),
      h('datalist', { id: 'noticePages' }, ...Object.entries(PAGES).map(([p, t]) => h('option', { value: p, textContent: t }))),
      h('div', { className: 'tools' },
        action('Preview and publish', () => {
          if (!src) throw new Error('Choose a picture first.');
          if (!words.value.trim()) throw new Error('Type what the notice says.');
          const href = link.value.trim() ? checkLink(link.value.trim()) : '#';
          return publish('Publish this notice?', 'Everyone who opens the Home page will see it.', 'Publish',
            at => ({ [at.box.i]: { notice: 'on' }, [at.link.i]: { href }, [at.img.i]: { src, alt: words.value.trim() } }));
        }, 'primary'),
        on && action('Stop showing it', () => publish('Stop showing the notice?', 'The notice will no longer open on the Home page. You can publish it again later.', 'Stop showing it',
          at => ({ [at.box.i]: { notice: 'off' } })), 'danger'))),
  ];
}

async function historyView() {
  const { changes } = await api('/history');
  if (!changes.length) return [h('h1', { textContent: 'History' }), h('p', { textContent: 'Nothing has been published from here yet.' })];
  return [h('h1', { textContent: 'History' }), h('ul', { className: 'rows' }, ...changes.map((c, i) => {
    const detail = c.kind === 'contact' ? `${c.from} → ${c.to}` : c.kind === 'shared' ? `${decode(c.text || c.href)} → ${decode(c.shown || c.newHref || '')}` : '';
    const later = c.kind === 'page' ? changes.slice(0, i).filter(x => x.page === c.page).length : 0;
    return h('li', { className: 'stack' },
      h('span', { className: 'grow' }, c.title, h('small', { textContent: [c.by, new Date(c.date).toLocaleString(), detail].filter(Boolean).join(' · ') })),
      !c.merged && action('Undo', async () => {
        const what = later ? `This page goes back to how it was before this change. ${plural(later, 'later change')} to it will be undone too.` : 'The website goes back to how it was before this change.';
        if (!await ask('Undo this change?', what, 'Undo it')) return;
        await api('/undo', { commit: c.commit });
        toast('Undone. The website updates in about 1–2 minutes.');
        await show('history');
      }));
  }))];
}

function ask(title, text, yes, html) {
  const box = $('confirmBox');
  $('confirmTitle').textContent = title;
  $('confirmText').textContent = text;
  $('confirmYes').textContent = yes;
  $('confirmFrame').parentElement.hidden = !html;
  $('confirmFrame').srcdoc = html ?? '';
  box.returnValue = '';
  box.showModal();
  return new Promise(resolve => { box.onclose = () => resolve(box.returnValue === 'yes'); });
}

// ---- Page editor ----

let ed = null; // { page, model, commit, edits, images, undo: [], selected, preview }
const panel = $('panel'), frame = $('frame');
const emptyEdits = () => ({ texts: {}, attrs: {}, orders: {} });
const changeCount = () => Object.values(ed.edits).reduce((n, group) => n + Object.keys(group).length, 0);
const at = key => { const [, prefix = '', i] = /^(c\d+\/)?(\d+)$/.exec(key); return { prefix, node: ed.model.nodes[i] }; };
const source = (model, node) => model.full.slice(node.start, node.text ? node.end : node.openEnd);
const markup = node => source(ed.model, node);
const marked = () => withoutScripts(render(ed.model, ed.edits, { mark: true, image: src => ed.images[src] && dataUrl(src) }));
const dataUrl = (src, images = ed.images) => `data:image/${src.split('.').pop().replace('jpg', 'jpeg')};base64,${images[src]}`;

async function openEditor(page) {
  const { html, commit } = await api('/page?page=' + page);
  ed = { page, model: parse(html), commit, edits: emptyEdits(), images: {}, undo: [], selected: null, preview: false };
  const draft = readDraft(page);
  if (draft) {
    if (stillFits(parse(draft.html), ed.model, draft.edits)) Object.assign(ed, { edits: draft.edits, images: draft.images });
    else toast('This page was changed by someone else, so your unpublished changes no longer fit and were left out.', 12000);
  }
  $('home').hidden = true;
  $('editor').hidden = false;
  $('editorTitle').textContent = PAGES[page];
  drawFrame();
  select(null);
}

function drawFrame() {
  frame.srcdoc = ed.preview
    ? inFrame(render(ed.model, ed.edits, { image: src => ed.images[src] && dataUrl(src) }), ed.page, previewScript)
    : inFrame(marked(), ed.page, editScript);
  $('previewButton').textContent = ed.preview ? 'Back to editing' : 'Preview';
  $('sizeButton').hidden = !ed.preview;
  $('listButton').hidden = panel.hidden = ed.preview;
  sizeFrame();
}
function sizeFrame() {
  const box = $('frameBox'), phone = ed?.preview && box.classList.contains('phone');
  const scale = ed?.preview && !phone ? Math.min(1, box.clientWidth / 1200) : 1;
  Object.assign(frame.style, scale < 1 ? { width: '1200px', height: box.clientHeight / scale + 'px', transform: `scale(${scale})` } : { width: '', height: '', transform: '' });
}
addEventListener('resize', sizeFrame);

// Saves the draft and shows the change in the frame. `replace` is the part to redraw.
function changed(replace) {
  try {
    if (changeCount()) localStorage.setItem(draftKey(ed.page), JSON.stringify({ html: ed.model.src, edits: ed.edits, images: ed.images }));
    else localStorage.removeItem(draftKey(ed.page));
  } catch { toast('Your changes are too big to keep in this browser. Please publish before you close this page.'); }
  send({ html: marked(), replace });
  buttons();
}
const send = message => frame.contentWindow.postMessage({ on: ed.selected, group: ed.group, ...message }, '*');
const buttons = () => {
  const n = changeCount();
  $('publish').textContent = n ? `Publish (${n})` : 'Publish';
  $('publish').disabled = !n;
  $('undoEdit').disabled = !ed.undo.length;
};
const remember = () => {
  const now = JSON.stringify(ed.edits);
  if (ed.undo.at(-1) !== now) ed.undo.push(now);
};
const put = (group, key, value) => { if (value === undefined) delete ed.edits[group][key]; else ed.edits[group][key] = value; };

addEventListener('message', e => {
  const known = key => /^(c\d+\/)?\d+$/.test(key) && at(key).node;
  if (!ed || ed.preview || e.source !== frame.contentWindow) return;
  if (known(e.data?.key)) select(e.data.key, false, e.data.pictures.filter(known));
  if (e.data?.spots && e.data.on === ed.selected) offerBelow(e.data.spots.filter(known));
});

// Repeated items, such as cards, photos or list rows: neighbours built the same way.
const looks = node => [node.tag, getAttr(markup(node), 'class'), ...node.kids.map(k => k.tag ?? 't')].join();
const isPicture = node => node.tag === 'img' || !node.text && !!getBackground(markup(node));
const inside = node => [node, ...(node.kids ?? []).flatMap(inside)];
// A picture put there with "Add a picture below this", before or after it is published.
const isAdded = node => !node.text && /\badded-picture\b/.test(getAttr(markup(node), 'class'));
const repeats = node => isAdded(node) || !node.text && (node.tag !== 'button' || inside(node).some(isPicture)) && !['section', 'input', 'label', 'br', 'i', 'td', 'th'].includes(node.tag) && node.parent.kids?.every(k => !k.text)
  && node.parent.kids.filter(k => looks(k) === looks(node)).length > 1;
// Where an item sits: the key of its container, and its name in that container's order.
function place(key) {
  const { prefix, node } = at(key);
  const copy = prefix && `${prefix.slice(0, -1)}:${node.i}`;
  const owner = copy && Object.keys(ed.edits.orders).find(k => ed.edits.orders[k].includes(copy));
  const parent = owner || prefix + node.parent.i, entry = owner ? copy : String(node.i);
  return { parent, entry, order: ed.edits.orders[parent] ?? at(parent).node.kids.map(k => String(k.i)) };
}
const around = key => place(key).parent;

function copyItem(from, node, to) {
  const inside = key => { const p = at(key); return p.prefix === from && p.node.start >= node.start && (p.node.end ?? 0) <= node.end; };
  for (const group of ['texts', 'attrs', 'orders']) {
    for (const key of Object.keys(ed.edits[group]).filter(inside)) {
      const value = ed.edits[group][key];
      ed.edits[group][to + at(key).node.i] = group !== 'orders' ? structuredClone(value) : value.map(entry => {
        const [copy, i] = entry.split(':');
        if (!i) return entry;
        const id = nextCopy();
        copyItem(copy + '/', ed.model.nodes[i], id + '/');
        return `${id}:${i}`;
      });
    }
  }
}

// Lets staff choose new pictures and name each one. add({ src, name }, n) then puts them on the page.
function addPictures(label, hint, add) {
  const box = h('div'), file = h('input', { type: 'file', accept: 'image/*', multiple: true });
  file.onchange = busy(file, async () => {
    const chosen = [];
    for (const f of file.files) chosen.push({ src: await addPicture(f, ed.images, chosen.map(c => c.src)), name: h('input', { maxLength: 300 }) });
    if (!chosen.length) return;
    box.replaceChildren(
      ...chosen.flatMap(c => [h('img', { src: dataUrl(c.src), alt: '' }), h('label', {}, 'Name of this picture', c.name)]),
      h('div', { className: 'tools' }, action('Add to the page', () => {
        if (chosen.some(c => !c.name.value.trim())) throw new Error('Give every picture a name.');
        remember();
        add(chosen.map(c => ({ src: c.src, name: c.name.value.trim() })));
      }, 'primary'), action('Cancel', () => select(ed.selected))));
    chosen[0].name.focus();
  });
  box.append(h('hr'), h('label', {}, label, file), h('p', { className: 'hint', textContent: hint }));
  return box;
}
// Puts copies of a node after an item, and selects the first. fill(prefix, picture) sets what each copy shows.
function insertAfter(key, node, from, pictures, fill) {
  const { parent, entry, order } = place(key);
  const ids = pictures.map(picture => {
    const id = nextCopy();
    copyItem(from, node, id + '/');
    fill(id + '/', picture);
    return id;
  });
  const i = order.indexOf(entry) + 1;
  put('orders', parent, [...order.slice(0, i), ...ids.map(id => `${id}:${node.i}`), ...order.slice(i)]);
  changed(parent);
  select(`${ids[0]}/${inside(node).find(isPicture).i}`, true);
}
// Photo items such as those in a gallery: one picture and at most two short texts. Videos need more than a picture.
const isPhoto = node => {
  const all = inside(node);
  return !isAdded(node) && all.filter(isPicture).length === 1 && all.filter(n => n.text).length <= 2 && !all.some(n => !n.text && getAttr(markup(n), 'data-video-id'));
};
const addToGroup = key => addPictures('Add new pictures here', 'They go after this one, in the same group. You can choose several at once.', pictures => {
  const { node, prefix } = at(key), all = inside(node);
  insertAfter(key, node, prefix, pictures, (to, { src, name }) => {
    const pic = all.find(isPicture), words = all.findLast(n => n.text), around = all.find(n => !n.text && captionAttr(markup(n)));
    const set = (n, change) => put('attrs', to + n.i, { ...ed.edits.attrs[to + n.i], ...change });
    set(pic, pic.tag === 'img' ? { src, alt: name } : { background: src });
    if (around) set(around, { caption: name });
    if (words) put('texts', to + words.i, name);
  });
});
// The frame answers with the blocks that have room below them. The smallest one is used.
function offerBelow(spots) {
  const spot = spots.find(k => !at(k).node.shared && !at(k).node.text && at(place(k).parent).node.kids.every(kid => !kid.text));
  const old = panel.querySelector('.below');
  if (!spot || !old) return;
  old.replaceWith(addPictures('Add a picture below this', 'It goes under this part of the page, with its name below it.', pictures =>
    insertAfter(spot, ed.model.spare, '', pictures, (to, { src, name }) => {
      const [, pic, , words] = inside(ed.model.spare);
      put('attrs', to + pic.i, { src, alt: name });
      put('texts', to + words.i, name);
    })));
}
const nextCopy = () => 'c' + (ed.copies = Math.max(ed.copies ?? 0, ...[...JSON.stringify(ed.edits).matchAll(/"c(\d+)[:/]/g)].map(m => +m[1])) + 1);

function select(key, scroll, pictures = []) {
  ed.selected = key;
  ed.group = null;
  panel.scrollTop = 0;
  buttons();
  if (!key) {
    panel.replaceChildren(h('h2', { textContent: 'Click anything on the page' }),
      h('p', { className: 'hint', textContent: 'Choose some text, a picture, a link or a button to change it. You can also add new pictures next to it. Press "All items" to find things that are hidden, such as slides.' }));
    send({});
    return;
  }
  const { node, prefix } = at(key);
  if (node.shared) {
    panel.replaceChildren(h('h2', { textContent: 'This is a shared part' }),
      h('p', { textContent: 'The notice bar, menu and footer are the same on every page. Change them once in Shared parts.' }),
      action('Open Shared parts', () => { closeEditor(); return show('shared'); }));
    send({ scroll });
    return;
  }
  const kids = [];
  if (node.text) {
    const original = tidy(decode(markup(node)));
    const problem = h('p', { className: 'error' });
    const box = h('textarea', { value: ed.edits.texts[key] ?? original });
    const update = () => {
      problem.textContent = '';
      try { formatText(box.value); } catch (err) { problem.textContent = err.message; return; }
      remember();
      put('texts', key, box.value.trim() === original ? undefined : box.value);
      changed(key);
    };
    box.oninput = update;
    const wrap = (label, mark) => action(label, () => {
      const { selectionStart: a, selectionEnd: b, value } = box;
      if (a === b) throw new Error('Select some words first.');
      box.setRangeText(mark + value.slice(a, b) + mark, a, b, 'select');
      update();
      box.focus();
    });
    kids.push(h('label', {}, 'Text', box), problem, h('div', { className: 'tools' }, wrap('Bold', '**'), wrap('Italic', '__')));
  }
  const behind = !node.text && getBackground(markup(node));
  if (node.tag === 'img' || behind) {
    const name = behind ? 'background' : 'src';
    const now = { [name]: behind || decode(getAttr(markup(node), 'src') ?? ''), alt: decode(getAttr(markup(node), 'alt') ?? ''), ...ed.edits.attrs[key] };
    const set = change => { remember(); put('attrs', key, { ...ed.edits.attrs[key], ...change }); changed(key); };
    const file = h('input', { type: 'file', accept: 'image/*' });
    file.onchange = async () => {
      if (!file.files[0]) return;
      try { const src = await addPicture(file.files[0], ed.images); set({ [name]: src }); select(key); } catch (err) { problem(err.message); }
    };
    kids.push(h('img', { src: ed.images[now[name]] ? dataUrl(now[name]) : now[name], alt: '' }),
      h('label', {}, 'Choose a new picture', file));
    if (!behind) kids.push(h('label', {}, 'Describe the picture (for people who cannot see it)', h('input', { value: now.alt, maxLength: 300, oninput: e => set({ alt: e.target.value }) })));
  }
  let link = key;
  while (at(link).node.tag !== 'a' && at(link).node.parent.parent) link = around(link);
  if (at(link).node.tag === 'a') {
    const original = decode(getAttr(markup(at(link).node), 'href') ?? '');
    const href = ed.edits.attrs[link]?.href ?? original;
    const problem = h('p', { className: 'error' });
    const other = h('input', { value: href, placeholder: 'https://…' });
    const pick = h('select', {}, ...Object.entries(PAGES).map(([p, t]) => h('option', { value: p, textContent: t })), h('option', { value: '', textContent: 'Another address…' }));
    const known = Object.hasOwn(PAGES, href);
    pick.value = known ? href : '';
    other.hidden = known;
    const set = value => {
      problem.textContent = '';
      try { checkLink(value); } catch (err) { problem.textContent = err.message; return; }
      remember();
      put('attrs', link, value === original ? undefined : { href: value });
      changed(link);
    };
    pick.onchange = () => { other.hidden = !!pick.value; if (pick.value) { other.value = pick.value; set(pick.value); } else other.focus(); };
    other.oninput = () => set(other.value.trim());
    kids.push(h('label', {}, 'Where this link goes', pick, other), problem);
  }

  const under = pictures.find(p => p !== key && !at(p).node.shared);
  if (under) kids.push(action('Change the picture behind this', () => select(under)));

  const groups = [];
  for (let k = key; at(k).node.parent.parent; k = around(k)) if (repeats(at(k).node)) groups.push(k);
  const tools = h('div');
  const showGroup = n => {
    const item = groups[n];
    ed.group = item;
    const { parent, entry, order } = place(item);
    const i = order.indexOf(entry), now = at(item), me = looks(now.node);
    const same = j => order[j] !== undefined && (isAdded(now.node) || looks(ed.model.nodes[order[j].split(':').at(-1)]) === me);
    const apply = (next, then) => { remember(); put('orders', parent, next); changed(parent); select(then, true); };
    const swap = j => { const next = [...order]; [next[i], next[j]] = [next[j], next[i]]; apply(next, key); };
    const button = (label, on, job, cls) => { const b = action(label, job, cls); const run = b.onclick; b.disabled = !on; if (!on) b.onclick = null; else b.onclick = run; return b; };
    tools.replaceChildren(h('hr'), h('h2', { textContent: 'This item (green outline)' }), h('div', { className: 'tools' },
      button('Move earlier', same(i - 1), () => swap(i - 1)),
      button('Move later', same(i + 1), () => swap(i + 1)),
      button('Add a copy', true, () => {
        remember();
        const id = nextCopy();
        copyItem(now.prefix, now.node, id + '/');
        apply([...order.slice(0, i + 1), `${id}:${now.node.i}`, ...order.slice(i + 1)], `${id}/${at(key).node.i}`);
      }),
      button('Remove', order.length > 1, () => apply(order.filter(e => e !== entry), null), 'danger'),
      groups[n + 1] && action('Choose the bigger block', () => showGroup(n + 1))));
    send({});
  };
  const photos = groups.find(k => isPhoto(at(k).node));
  if (groups.length) kids.push(tools);
  if (photos) kids.push(addToGroup(photos));
  kids.push(h('div', { className: 'below' }));
  if (kids.length === 1) kids.unshift(h('p', { className: 'hint', textContent: 'There is nothing to change here. Try clicking the words or the picture.' }));
  panel.replaceChildren(...kids);
  if (groups.length) showGroup(0);
  send({ scroll });
}

// Saves every picture as WebP and removes hidden details such as where a photo was taken.
// Quality 1 keeps every pixel exactly (Chrome and Edge): right for PNG logos and drawings.
// Photos start at a quality where no difference is visible, and drop only if the file is too big.
// The service takes 12 new pictures and 8 MB at a time, so stop before the limit instead of when publishing.
async function addPicture(file, images, alsoUsed = []) {
  const used = Object.keys(images).filter(src => alsoUsed.includes(src) || JSON.stringify(ed?.edits.attrs ?? {}).includes(src));
  const room = 7_500_000 - used.reduce((n, src) => n + images[src].length, 0);
  const full = 'That is as many new pictures as one publish can hold. Publish these first, then add more.';
  if (used.length >= 12) throw new Error(full);
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This picture cannot be opened. Please use a JPEG, PNG or WebP picture.'); });
  const steps = [[2560, .92], [2560, .86], [1920, .9], [1920, .82], [1600, .8]];
  if (file.type === 'image/png') steps.unshift([2560, 1]);
  for (const [size, quality] of steps) {
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    const canvas = h('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
    const pen = canvas.getContext('2d');
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
    if (blob && blob.type !== 'image/webp') throw new Error('This browser cannot save pictures as WebP. Please use Chrome, Edge or Firefox to add pictures.');
    if (!blob || blob.size > 1_000_000) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
    const src = `assets/images/uploads/${hash}.webp`;
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const data = btoa(binary);
    if (data.length > room) throw new Error(full);
    images[src] = data;
    toast(`Picture ready: WebP, ${canvas.width} × ${canvas.height}, ${Math.round(blob.size / 1000)} KB.`);
    return src;
  }
  throw new Error('This picture is too big. Please try a smaller one.');
}

$('listButton').onclick = () => {
  const doc = new DOMParser().parseFromString(marked(), 'text/html');
  const items = [...doc.querySelectorAll('span[data-e], img[data-e], [data-e][style*="url("]')].filter(el => /^(c\d+\/)?\d+$/.test(el.dataset.e) && !at(el.dataset.e).node.shared && (at(el.dataset.e).node.text || !el.matches('span:not([style*="url("])')));
  const isText = el => !!at(el.dataset.e).node.text;
  const name = el => isText(el) ? tidy(el.textContent) : el.tagName === 'IMG' ? `Picture: ${el.alt || 'no description'}` : 'Picture: page background';
  const list = els => h('div', { className: 'items' }, ...els.map(el => h('button', { type: 'button', textContent: name(el), onclick: () => select(el.dataset.e, true) })));
  panel.replaceChildren(h('h2', { textContent: 'Pictures on this page' }), list(items.filter(el => !isText(el))), h('hr'),
    h('h2', { textContent: 'Text on this page' }), list(items.filter(isText)));
};
$('undoEdit').onclick = () => {
  const now = JSON.stringify(ed.edits);
  let last;
  do last = ed.undo.pop(); while (last === now && ed.undo.length);
  if (last) ed.edits = JSON.parse(last);
  ed.selected = ed.group = null;
  changed(String(ed.model.nodes.find(n => n.tag === 'body').i));
  select(null);
};
$('previewButton').onclick = () => { ed.preview = !ed.preview; ed.selected = null; drawFrame(); if (!ed.preview) select(null); };
$('sizeButton').onclick = () => { $('sizeButton').textContent = $('frameBox').classList.toggle('phone') ? 'Computer size' : 'Phone size'; sizeFrame(); };

function closeEditor() {
  ed = null;
  frame.srcdoc = '';
  $('editor').hidden = true;
  $('home').hidden = false;
}
$('back').onclick = () => { closeEditor(); show('pages'); };

$('publish').onclick = async () => {
  const { page } = ed;
  const html = inFrame(render(ed.model, ed.edits, { image: src => ed.images[src] && dataUrl(src) }), page, previewScript);
  if (!await ask(`Publish the ${PAGES[page]} page?`, 'Check the page below. Everyone will see this.', 'Publish', html)) return;
  await busy($('publish'), async () => {
    const { commit, edits, images } = ed;
    const used = Object.fromEntries(Object.entries(images).filter(([src]) => JSON.stringify(edits.attrs).includes(src)));
    try { await api('/publish', { page, commit, edits, images: used }); } catch (err) {
      if (err.status !== 409) throw err;
      const fresh = await api('/page?page=' + page), model = parse(fresh.html);
      if (!stillFits(ed.model, model, edits)) throw new Error('Someone else changed the same part of this page. Your changes are still here: copy any words you want to keep, go back to Pages and open this page again.');
      Object.assign(ed, { model, commit: fresh.commit });
      drawFrame();
      throw new Error('Someone else just changed this page. Your changes still fit. Please check the page and press Publish again.');
    }
    localStorage.removeItem(draftKey(page));
    closeEditor();
    await show('pages');
    toast('Published. The website updates in about 1–2 minutes.', 10000);
  })();
  if (ed) buttons();
};
addEventListener('beforeunload', e => { if (ed && changeCount() && !localStorage.getItem(draftKey(ed.page))) e.preventDefault(); });
