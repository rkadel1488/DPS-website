// Turns a list of edits into changed HTML. Used by admin.html (to show edits) and
// by admin-service/worker.js (to check and save them), so both always agree.
// Everything outside an edited item is copied byte for byte.

export const PAGES = {
  'index.html': 'Home',
  'about.html': 'About Us',
  'school-overview.html': 'School Overview',
  'mission-and-vision.html': 'Mission & Vision',
  'faculty.html': 'Faculty',
  'facilities.html': 'Facilities',
  'school-profile.html': 'School Profile',
  'eca.html': 'ECA',
  'feedback.html': 'Feedback',
  'academics.html': 'Academics',
  'pre-school.html': 'Pre-School',
  'middle-school.html': 'Middle School',
  'high-school.html': 'High School',
  'cbse-book-list.html': 'CBSE Book List',
  'school-uniform.html': 'School Uniform',
  'yearly-planner.html': 'Yearly Planner',
  'gallery.html': 'Gallery',
  'contact.html': 'Contact',
  'admissions.html': 'Admissions',
  'privacy-policy.html': 'Privacy Policy',
  'terms-and-conditions.html': 'Terms & Conditions',
};

export class EditError extends Error {}
const fail = message => { throw new EditError(message); };

const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
// Comments and the insides of script, style and similar elements are skipped whole.
const TOKEN = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(script|style|svg|textarea|select|title|iframe|noscript|video)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/([a-z][\w-]*)\s*>|<([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/gi;
const SHARED_CLASS = /\sclass="(?:[^"]*\s)?(announcement-bar|main-nav-wrapper|mobile-drawer|site-footer)[\s"]/;

// A picture added where the page had none. Every page carries this spare one, and edits place copies of it.
const NEW_PICTURE = '<figure class="added-picture"><img src="assets/images/dps-crest.webp" alt="" loading="lazy"><figcaption>Caption</figcaption></figure>';

// page = { src, root, nodes, full, spare }. full is src followed by the spare picture, and node positions count in it.
export function parse(src, inBody = false) {
  const page = read(src, inBody);
  if (inBody) return page;
  const extra = read(NEW_PICTURE, true);
  for (const node of extra.nodes) {
    node.i += page.nodes.length;
    for (const at of ['start', 'openEnd', 'closeStart', 'end']) node[at] += src.length;
  }
  extra.root.parent = page.root;
  return { ...page, full: src + NEW_PICTURE, nodes: [...page.nodes, ...extra.nodes], spare: extra.nodes[0] };
}

function read(src, inBody) {
  const root = { tag: '#root', kids: [], openEnd: 0, closeStart: src.length };
  const nodes = [];
  let open = root, last = 0;
  const add = node => {
    node.i = nodes.length;
    node.parent = open;
    node.shared = open.shared || node.shared;
    nodes.push(node);
    open.kids.push(node);
  };
  const text = end => {
    if (inBody && src.slice(last, end).trim()) add({ text: true, start: last, end });
  };
  for (const m of src.matchAll(TOKEN)) {
    text(m.index);
    const end = m.index + m[0].length;
    last = end;
    if (m[2]) {
      const tag = m[2].toLowerCase();
      if (open.tag !== tag) fail(`The page has a mismatched </${tag}> tag.`);
      open.closeStart = m.index;
      open.end = end;
      open = open.parent;
    } else if (m[3]) {
      const tag = m[3].toLowerCase();
      if (tag === 'body') inBody = true;
      const node = { tag, start: m.index, openEnd: end, kids: [], shared: SHARED_CLASS.exec(m[0])?.[1] };
      add(node);
      if (VOID.has(tag) || m[4].endsWith('/')) { node.closeStart = node.end = end; node.empty = true; }
      else open = node;
    }
  }
  if (open !== root) fail(`The page has an unclosed <${open.tag}> tag.`);
  return { src, full: src, root, nodes };
}

const escape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Staff type plain text. **bold**, __italic__ and new lines are the only formatting.
export function formatText(value) {
  if (typeof value !== 'string' || !value.trim()) fail('Text cannot be empty.');
  if (value.length > 5000) fail('That text is too long (5,000 letters at most).');
  return escape(value.trim())
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<em>$1</em>')
    .replace(/\r?\n/g, '<br>');
}

export function checkLink(href) {
  const ok = typeof href === 'string' && href.length <= 500 && (
    /^https?:\/\/[^\s"'<>\\]+$/i.test(href) ||
    /^mailto:[\w.+-]+@[\w.-]+$/i.test(href) ||
    /^tel:\+?[\d-]{5,20}$/.test(href) ||
    /^assets\/[\w ./()-]+\.pdf$/i.test(href) && !href.includes('..') ||
    /^#[\w-]*$/.test(href) ||
    /^[\w-]+\.html(#[\w-]*)?$/.test(href) && Object.hasOwn(PAGES, href.split('#')[0]));
  if (!ok) fail('That link is not allowed. Use a page of this site, https://, mailto: or tel:.');
  return href;
}

export const UPLOAD = /^assets\/images\/uploads\/[a-f0-9]{32}\.(webp|jpg|png)$/;
export function checkImage(src) {
  const ok = typeof src === 'string' && !src.includes('..') &&
    /^assets\/images\/[\w ./()-]+\.(webp|jpe?g|png)$/i.test(src);
  if (!ok) fail('That picture cannot be used.');
  return src;
}

export function getAttr(tag, name) {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return m ? m[1] ?? m[2] : null;
}
// The picture behind a section, set in its style attribute.
const BACKGROUND = /url\((['"]?)(assets\/images\/[^'")]+)\1\)/;
export const getBackground = tag => BACKGROUND.exec(getAttr(tag, 'style') ?? '')?.[2] ?? null;
// Words about a picture that are kept on the item around it.
export const captionAttr = tag => ['data-caption', 'title'].find(name => getAttr(tag, name) !== null);
function setAttr(tag, name, value) {
  const attr = ` ${name}="${escape(value)}"`;
  const pattern = new RegExp(`\\s${name}\\s*=\\s*(?:"[^"]*"|'[^']*')`, 'i');
  return pattern.test(tag) ? tag.replace(pattern, () => attr) : tag.replace(/\s*\/?>$/, () => attr + '>');
}

// edits = { texts: {key: text}, attrs: {key: {href|src|alt|background|caption|notice}}, orders: {key: [child, ...]} }
// A key is the node's number in the page, or "c1/12" for node 12 inside copy c1.
// A child is "12", or "c1:12" for a new copy (c1) of node 12. Node 12 may also be page.spare, the new picture.
// options.raw is for applyShared only: its texts are already escaped.
// options.mark adds data-e="key" for the editor; options.shared allows edits to shared parts;
// options.image lets the editor show a picture that is not uploaded yet.
export function render(page, edits, options = {}) {
  const { full: src, root, nodes } = page;
  const { texts = {}, attrs = {}, orders = {} } = edits;
  const copies = new Set();
  const allowed = node => {
    if (node.shared && !options.shared) fail('Change this in Shared parts, so every page stays the same.');
  };
  const gapBefore = (parent, k) => src.slice(k ? parent.kids[k - 1].end : parent.openEnd, parent.kids[k].start);

  const draw = (node, prefix) => {
    const key = prefix + node.i;
    if (node.text) {
      const raw = src.slice(node.start, node.end);
      let out = raw;
      if (Object.hasOwn(texts, key)) {
        allowed(node);
        out = raw.match(/^\s*/)[0] + (options.raw ? texts[key] : formatText(texts[key])) + raw.match(/\s*$/)[0];
      }
      return options.mark ? `<span data-e="${key}">${out}</span>` : out;
    }
    let tag = src.slice(node.start, node.openEnd);
    if (prefix) tag = tag.replace(/\sid\s*=\s*(?:"[^"]*"|'[^']*')/i, '');
    if (Object.hasOwn(attrs, key)) {
      allowed(node);
      for (const [name, value] of Object.entries(attrs[key])) {
        if (node.tag === 'a' && name === 'href') tag = setAttr(tag, name, checkLink(value));
        else if (node.tag === 'img' && name === 'src') {
          // onerror would bring the old picture back.
          tag = setAttr(tag, name, options.image?.(value) ?? checkImage(value)).replace(/\sonerror\s*=\s*(?:"[^"]*"|'[^']*')/i, '');
        }
        else if (name === 'background' && getBackground(tag)) {
          const url = `url('${options.image?.(value) ?? checkImage(value)}')`;
          tag = tag.replace(BACKGROUND, () => url);
        }
        else if (node.tag === 'img' && name === 'alt' && typeof value === 'string' && value.length <= 300) tag = setAttr(tag, name, value);
        else if (name === 'caption' && captionAttr(tag) && typeof value === 'string' && value.length <= 300) tag = setAttr(tag, captionAttr(tag), value);
        else if (name === 'notice' && getAttr(tag, 'data-notice') && (value === 'on' || value === 'off')) tag = setAttr(tag, 'data-notice', value);
        else fail('That change is not allowed.');
      }
    }
    if (options.mark) tag = setAttr(tag, 'data-e', key);
    return node.empty ? tag : tag + inner(node, prefix) + src.slice(node.closeStart, node.end);
  };

  const inner = (node, prefix) => {
    const key = prefix + node.i;
    const tail = src.slice(node.kids.length ? node.kids.at(-1).end : node.openEnd, node.closeStart);
    if (!Object.hasOwn(orders, key)) {
      return node.kids.map((kid, k) => gapBefore(node, k) + draw(kid, prefix)).join('') + tail;
    }
    allowed(node);
    const order = orders[key];
    if (!Array.isArray(order) || !order.length || order.length > 300 || node.kids.some(kid => kid.text)) fail('Those items cannot be rearranged.');
    const used = new Set();
    return order.map(entry => {
      const m = /^(?:(c\d{1,4}):)?(\d{1,6})$/.exec(entry);
      const isNew = m?.[1] && page.spare && nodes[m[2]] === page.spare;
      const k = isNew ? 0 : m ? node.kids.indexOf(nodes[m[2]]) : -1;
      const seen = m?.[1] ? copies : used;
      if (k < 0 || seen.has(m[1] ?? m[2])) fail('Those items cannot be rearranged.');
      seen.add(m[1] ?? m[2]);
      return gapBefore(node, k) + draw(isNew ? page.spare : node.kids[k], m[1] ? m[1] + '/' : prefix);
    }).join('') + tail;
  };

  const top = root.kids.map((kid, k) => gapBefore(root, k) + draw(kid, '')).join('');
  return top + page.src.slice(root.kids.length ? root.kids.at(-1).end : 0);
}

// ---- Shared parts: notice bar, menu, phone menu, footer ----

export const tidy = s => s.replace(/\s+/g, ' ').trim();
const linkOf = node => { while (node && node.tag !== 'a') node = node.parent; return node; };

// One item per piece of text, or per link that only holds an icon.
export function sharedItems(page) {
  const items = [];
  const withText = new Set(page.nodes.filter(n => n.shared && n.text).map(linkOf));
  for (const node of page.nodes) {
    if (!node.shared) continue;
    const link = linkOf(node);
    const href = link ? getAttr(page.src.slice(link.start, link.openEnd), 'href') ?? '' : '';
    if (node.text) items.push({ part: node.shared, text: tidy(page.src.slice(node.start, node.end)), href, node, link });
    else if (node === link && !withText.has(link)) {
      items.push({ part: node.shared, text: '', href, node: null, link,
        label: getAttr(page.src.slice(link.start, link.openEnd), 'title') ?? getAttr(page.src.slice(link.start, link.openEnd), 'aria-label') });
    }
  }
  return items;
}

// change = { text, href, newText, newHref }: text and href exactly as they stand in the page.
// newRaw is used only by Undo, to put back text that is already in the page's own form.
export const sharedText = change => change.newRaw ?? (change.newText === undefined ? change.text : tidy(formatText(change.newText)));
export function applyShared(page, change, onClash) {
  const raw = sharedText(change), href = change.newHref ?? change.href;
  if (/[<>]/.test(raw)) fail('Shared parts can only hold plain text on one line.');
  const texts = {}, attrs = {};
  for (const item of sharedItems(page)) {
    if (item.text === raw && item.href === href) onClash?.();
    if (item.text !== change.text || item.href !== change.href) continue;
    if (item.node && raw !== change.text) texts[item.node.i] = raw;
    if (item.link && change.newHref !== undefined) attrs[item.link.i] = { href };
  }
  return render(page, { texts, attrs }, { shared: true, raw: true });
}

// Same result as applyShared(parse(src), change), but reads only the shared parts.
// The free Cloudflare plan allows 10 ms of work, and one change touches all 21 pages.
const SHARED_HTML = /<div class="announcement-bar">[\s\S]*?(?=\s*(?:<!--[^>]*-->\s*)?<header\b)|<(header|aside|footer)\b[^>]*>[\s\S]*?<\/\1>/g;
export const applySharedFast = (src, change, onClash) =>
  src.replace(SHARED_HTML, part => applyShared(parse(part, true), change, onClash));

// Puts the shared parts of `current` into `old`, for going back to an older page.
export function keepShared(old, current) {
  const parts = page => page.nodes.filter(n => n.shared && !n.parent.shared);
  const from = parts(current), to = parts(old);
  if (from.length !== to.length) fail('That version is too different to bring back automatically.');
  let out = '', last = 0;
  to.forEach((node, k) => {
    out += old.src.slice(last, node.start) + current.src.slice(from[k].start, from[k].end);
    last = node.end;
  });
  return out + old.src.slice(last);
}

// ---- Phone numbers and emails, wherever they appear ----

const PHONE = /^\+?\d[\d -]{5,18}\d$/, EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;
export function contactReplacer(from, to) {
  const email = EMAIL.test(from) && EMAIL.test(to);
  if (!email && !(PHONE.test(from) && PHONE.test(to))) fail('Enter a full phone number or email address.');
  const swap = new Map([[from, to]]);
  if (!email) {
    const a = from.replace(/\D/g, ''), b = to.replace(/\D/g, '');
    swap.set(a, b);
    if (from.startsWith('+977') && to.startsWith('+977')) swap.set(a.slice(3), b.slice(3));
  }
  const any = [...swap.keys()].map(s => s.replace(/[.+-]/g, '\\$&')).join('|');
  const edge = email ? '[\\w.+-]' : '\\d';
  const pattern = new RegExp(`(?<!${edge})(?:${any})(?!${edge})`, 'g');
  return src => src.replace(pattern, m => swap.get(m));
}

// True if edits made on `a` still fit `b`: same structure, and the edited items are unchanged.
export function stillFits(a, b, edits) {
  const shape = p => p.nodes.map(n => n.text ? 't' : n.tag).join();
  const own = (p, i) => p.src.slice(p.nodes[i].start, p.nodes[i].text ? p.nodes[i].end : p.nodes[i].openEnd);
  return shape(a) === shape(b) &&
    Object.keys({ ...edits.texts, ...edits.attrs }).every(k => { const i = k.split('/').at(-1); return own(a, i) === own(b, i); });
}
