import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const code = readFileSync(join(root, 'nhentai-downloader.user.js'), 'utf8');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(predicate, label, timeout = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (predicate()) return;
    await sleep(20);
  }
  throw new Error(`timed out waiting for ${label}`);
}

function galleryHtml({ id, english, japanese, language, pages, artist = 'Artist A' }) {
  const thumbs = Array.from({ length: pages }, (_, index) => {
    return `<a href="/g/${id}/${index + 1}/"><img data-src="https://t.nhentai.net/galleries/${1000 + id}/${index + 1}t.jpg"></a>`;
  }).join('');
  return `<!doctype html><html><body>
    <div id="info">
      <h1>${english}</h1>
      <h2>${japanese}</h2>
      <div class="buttons"><a class="btn" href="/g/${id}/download">Download</a></div>
    </div>
    <div id="tags">
      <a class="tag" href="/artist/${artist.toLowerCase().replace(/ /g, '-')}/"><span class="name">${artist}</span></a>
      <a class="tag" href="/language/${language}/"><span class="name">${language}</span></a>
    </div>
    <div id="thumbnail-container">${thumbs}</div>
  </body></html>`;
}

const currentHtml = galleryHtml({
  id: 100,
  english: 'Test 1',
  japanese: 'テスト 1',
  language: 'english',
  pages: 1,
});
const translationHtml = galleryHtml({
  id: 101,
  english: 'Test 1 (Chinese)',
  japanese: 'テスト 1',
  language: 'chinese',
  pages: 2,
});
const seriesHtml = galleryHtml({
  id: 102,
  english: 'Test 2',
  japanese: 'テスト 2',
  language: 'japanese',
  pages: 3,
});

const searchHtml = `<!doctype html><html><body>
  <a href="/g/100/">current</a>
  <a href="/g/101/">translation</a>
  <a href="/g/102/">series</a>
</body></html>`;

const dom = new JSDOM(currentHtml, {
  url: 'https://nhentai.net/g/100/',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
});
const { window } = dom;
window.TextEncoder = TextEncoder;
window.TextDecoder = TextDecoder;

function htmlResponse(html, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'text/html; charset=utf-8' },
    text: async () => html,
    json: async () => {
      throw new Error('not json');
    },
  };
}

window.fetch = async (input) => {
  const url = new URL(String(input), window.location.href);
  if (url.pathname.startsWith('/api/')) {
    return htmlResponse('<html><head><title>Just a moment...</title></head><body>403</body></html>', 403);
  }
  if (url.pathname === '/search') return htmlResponse(searchHtml);
  if (url.pathname === '/g/101/') return htmlResponse(translationHtml);
  if (url.pathname === '/g/102/') return htmlResponse(seriesHtml);
  if (url.pathname === '/g/100/') return htmlResponse(currentHtml);
  return htmlResponse('not found', 404);
};

window.eval(code);
if (window.document.readyState === 'loading') {
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
}

await waitFor(() => window.__NHD_TEST_HOOKS__?.APP, 'test hooks');
const hooks = window.__NHD_TEST_HOOKS__;
await waitFor(() => window.document.querySelector('.nhd-trigger-slot'), 'trigger');

const triggerHost = window.document.querySelector('.nhd-trigger-slot');
triggerHost.shadowRoot.querySelector('.nhd-trigger').click();

const overlay = window.document.querySelector('.nhd-overlay-host');
await waitFor(() => overlay.shadowRoot.textContent.includes('当前作品'), 'panel');
await waitFor(() => hooks.APP.scan.status === 'done', 'scan completion', 60000);

assert.ok(hooks.APP.gallery.artists.includes('Artist A'), 'current page tags were parsed');
assert.ok(hooks.APP.gallery.languages.includes('english'), 'current page language was parsed');

const result = hooks.APP.scan.result;
assert.equal(result.usedHtmlFallback, true, 'HTML fallback was used');
assert.ok(result.translations.some((item) => item.id === 101), 'translation found via HTML');
assert.ok(result.series.some((item) => item.id === 102), 'series found via HTML');
assert.equal(hooks.APP.scan.errors.length, 0, '403 noise is hidden when fallback works');

const text = overlay.shadowRoot.textContent;
assert.match(text, /网页搜索备用通道/);
assert.match(text, /Test 1 \(Chinese\)/);
assert.match(text, /Test 2/);

console.log('HTML fallback test passed');
