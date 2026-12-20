// Run: node --test admin-service/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAGES, parse, render, formatText, checkLink, checkImage, applyShared, applySharedFast, sharedItems, keepShared, contactReplacer, stillFits } from '../assets/js/page-engine.js';

const load = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('every page is understood and comes back byte for byte', () => {
  for (const name of Object.keys(PAGES)) {
    const src = load(name);
    const page = parse(src);
    assert.equal(render(page, {}), src, name);
    assert.equal(new Set(page.nodes.map(n => n.shared).filter(Boolean)).size, 4, name + ' shared parts');
  }
});

const html = '<body><div class="announcement-bar"><a href="contact.html">Call</a></div><ul>\n <li id="x"><a href="index.html">One</a></li>\n <li><img src="assets/images/a.jpg"></li>\n</ul></body>';
const page = parse(html);
const at = (p, f) => p.nodes.find(f).i;
const one = at(page, n => n.text && html.slice(n.start, n.end) === 'One');
const ul = at(page, n => n.tag === 'ul');
const [li1, li2] = page.nodes[ul].kids.map(k => k.i);
const img = at(page, n => n.tag === 'img');

test('only the edited text changes', () => {
  assert.equal(render(page, { texts: { [one]: 'A **b** & <script>' } }), html.replace('One', 'A <strong>b</strong> &amp; &lt;script&gt;'));
});

test('text cannot become markup', () => {
  assert.equal(formatText('**<img onerror=x>**\n__y__'), '<strong>&lt;img onerror=x&gt;</strong><br><em>y</em>');
  assert.throws(() => formatText('  '));
});

test('dangerous links and pictures are refused', () => {
  for (const bad of ['javascript:alert(1)', ' javascript:x', 'data:text/html,x', '//evil.com', 'https://a"onclick=', 'secret.html', 'constructor.html', '../x.html']) assert.throws(() => checkLink(bad), bad);
  for (const good of ['https://a.com/b?c=d&e', 'tel:+9779820756608', 'mailto:a@b.com', 'contact.html#map', '#']) checkLink(good);
  for (const bad of ['https://a.com/x.png', 'assets/images/../../x.png', 'assets/images/x.svg', 'x.png']) assert.throws(() => checkImage(bad), bad);
  assert.throws(() => render(page, { attrs: { [img]: { onerror: 'x' } } }));
});

test('items can be copied, moved and removed', () => {
  const out = render(page, { orders: { [ul]: [`${li2}`, `c1:${li1}`, `${li1}`] }, texts: { [`c1/${one}`]: 'New' } });
  assert.match(out, /<img[^>]*><\/li>\s*<li><a href="index.html">New<\/a><\/li>\s*<li id="x"><a href="index.html">One/);
  assert.doesNotMatch(render(page, { orders: { [ul]: [`${li2}`] } }), /One/);
  assert.throws(() => render(page, { orders: { [ul]: [`${one}`] } }));
  assert.throws(() => render(page, { orders: { [ul]: [`${li1}`, `${li1}`] } }));
});

test('shared parts change only through shared edits', () => {
  const call = at(page, n => n.text && n.shared);
  assert.throws(() => render(page, { texts: { [call]: 'x' } }), /Shared parts/);
  assert.equal(applyShared(page, { text: 'Call', href: 'contact.html', newText: 'Ring', newHref: 'tel:12345' }), html.replace('contact.html">Call', 'tel:12345">Ring'));
  const old = parse(html.replace('One', 'Old').replace('Call', 'Before'));
  assert.equal(keepShared(old, page), html.replace('One', 'Old'));
});

test('a shared change reaches every page', () => {
  for (const name of Object.keys(PAGES)) {
    const p = parse(load(name));
    const item = sharedItems(p).find(i => i.href === 'https://www.facebook.com/DPSBRT024');
    assert.ok(item, name);
    for (const i of sharedItems(p)) {
      const change = { text: i.text, href: i.href, ...(i.text && { newText: 'New' }), ...(i.href && { newHref: 'index.html' }) };
      assert.equal(applySharedFast(p.src, change), applyShared(p, change), name);
    }
    assert.doesNotMatch(applyShared(p, { ...item, newHref: 'https://www.facebook.com/new' }).match(/<footer[\s\S]*<\/footer>/)[0], /DPSBRT024/);
  }
});

test('contact details change in every written form', () => {
  const swap = contactReplacer('+977 9820756608', '+977 9811111111');
  assert.equal(swap('tel:+9779820756608 +977 9820756608 9820756608 98207566080'), 'tel:+9779811111111 +977 9811111111 9811111111 98207566080');
  assert.throws(() => contactReplacer('20', '<b>'));
  assert.throws(() => contactReplacer('a@b.com', '"><x'));
});

test('edits survive someone else changing a different item', () => {
  const edits = { texts: { [one]: 'x' } };
  assert.ok(stillFits(page, parse(html.replace('Call', 'Ring')), edits));
  assert.ok(!stillFits(page, parse(html.replace('One', 'Two')), edits));
});
