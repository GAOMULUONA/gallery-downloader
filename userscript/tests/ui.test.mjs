import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const code = readFileSync(join(root, 'nhentai-downloader.user.js'), 'utf8');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(predicate, label, timeout = 4000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (predicate()) return;
    await sleep(20);
  }
  throw new Error(`timed out waiting for ${label}`);
}

function makeGallery({ id, english, japanese, pages, language, artists = ['Artist A'], tags = [] }) {
  return {
    id,
    media_id: String(10000 + id),
    title: { english, japanese, pretty: english },
    images: {
      pages: Array.from({ length: pages }, () => ({ t: 'j', w: 10, h: 10 })),
      cover: { t: 'j', w: 10, h: 10 },
    },
    tags: [
      ...artists.map((name) => ({ type: 'artist', name })),
      { type: 'language', name: language },
      ...tags.map((name) => ({ type: 'tag', name })),
    ],
    num_pages: pages,
  };
}

const current = makeGallery({
  id: 100,
  english: 'Test 1',
  japanese: 'テスト 1',
  pages: 1,
  language: 'english',
});
const chinese = makeGallery({
  id: 101,
  english: 'Test 1 (Chinese)',
  japanese: 'テスト 1',
  pages: 2,
  language: 'chinese',
  tags: ['uncensored'],
});
const series = makeGallery({
  id: 102,
  english: 'Test 2',
  japanese: 'テスト 2',
  pages: 3,
  language: 'japanese',
});
const unrelated = makeGallery({
  id: 103,
  english: 'Other Work',
  japanese: '別の作品',
  pages: 1,
  language: 'english',
  artists: ['Artist B'],
});

class FakeFile {
  constructor(name) {
    this.name = name;
    this.data = null;
  }
}

class FakeWritable {
  constructor(file) {
    this.file = file;
    this.chunks = [];
  }
  async write(chunk) {
    this.chunks.push(Buffer.from(chunk));
  }
  async close() {
    this.file.data = Buffer.concat(this.chunks);
  }
  async abort() {
    this.file.data = null;
  }
}

class FakeFileHandle {
  constructor(file) {
    this.file = file;
  }
  async createWritable() {
    return new FakeWritable(this.file);
  }
  async getFile() {
    const data = this.file.data || Buffer.alloc(0);
    return {
      size: data.length,
      async text() {
        return data.toString('utf8');
      },
      async arrayBuffer() {
        return data.buffer.slice(data.byteOffset, data.byteOffset + data.length);
      },
    };
  }
}

function notFound(name) {
  const error = new Error(`${name} not found`);
  error.name = 'NotFoundError';
  return error;
}

class FakeDirectory {
  constructor(name) {
    this.name = name;
    this.dirs = new Map();
    this.files = new Map();
  }
  async getDirectoryHandle(name, options = {}) {
    if (this.dirs.has(name)) return this.dirs.get(name);
    if (!options.create) throw notFound(name);
    const dir = new FakeDirectory(name);
    this.dirs.set(name, dir);
    return dir;
  }
  async getFileHandle(name, options = {}) {
    if (this.files.has(name)) return new FakeFileHandle(this.files.get(name));
    if (!options.create) throw notFound(name);
    const file = new FakeFile(name);
    this.files.set(name, file);
    return new FakeFileHandle(file);
  }
  async removeEntry(name, options = {}) {
    if (this.dirs.has(name)) {
      this.dirs.delete(name);
      return;
    }
    if (this.files.has(name)) {
      this.files.delete(name);
      return;
    }
    throw notFound(name);
  }
  async *entries() {
    for (const [name, dir] of this.dirs) {
      yield [name, { kind: 'directory', name, __fakeDir: dir }];
    }
    for (const [name, file] of this.files) {
      yield [name, { kind: 'file', name, __fakeFile: file }];
    }
  }
  async queryPermission() {
    return 'granted';
  }
  async requestPermission() {
    return 'granted';
  }
}

const fakeRoot = new FakeDirectory('Downloads');
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6]);
const officialZip = new Uint8Array([
  0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x01, 0x02, 0x03, 0x04, 0x05, 0x06,
]);

function jsonResponse(data) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => data,
    text: async () => JSON.stringify(data),
  };
}

function binaryResponse(data, contentType = 'image/jpeg') {
  return {
    ok: true,
    status: 200,
    headers: {
      get(name) {
        if (name === 'content-type') return contentType;
        if (name === 'content-length') return String(data.byteLength);
        if (name === 'content-disposition') return 'attachment; filename="download.zip"';
        return '';
      },
    },
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    json: async () => {
      throw new Error('not json');
    },
  };
}

const html = `<!doctype html>
<html><head><title>Test 1 - nhentai</title></head>
<body>
  <div id="info">
    <h1 class="title">Test 1</h1>
    <h2 class="subtitle">テスト 1</h2>
    <div class="buttons"><a class="btn btn-secondary" href="/g/100/download">Download</a></div>
  </div>
  <div id="tags"></div>
</body></html>`;

const dom = new JSDOM(html, {
  url: 'https://nhentai.net/g/100/',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
});
const { window } = dom;
window.TextEncoder = TextEncoder;
window.TextDecoder = TextDecoder;
window.document.cookie = 'access_token=test-token';
window.showDirectoryPicker = async () => fakeRoot;
window.fetch = async (input) => {
  const url = String(input);
  if (url.includes('/api/v2/galleries/100/download')) {
    return jsonResponse({
      url: 'https://nhentai.net/files/100.zip',
      expires_at: Math.floor(Date.now() / 1000) + 60,
    });
  }
  if (url.endsWith('/files/100.zip')) return binaryResponse(officialZip, 'application/zip');
  if (url.includes('/api/v2/galleries/100/related')) {
    return jsonResponse({
      result: [
        { id: 100, num_pages: 1 },
        { id: 101, num_pages: 2 },
        { id: 102, num_pages: 3 },
        { id: 103, num_pages: 1 },
        { id: 999, num_pages: 1 },
      ],
      num_pages: 1,
    });
  }
  if (url.includes('/api/v2/search')) {
    const parsed = new URL(url);
    const query = parsed.searchParams.get('query') || '';
    if (query.includes('テスト 1')) {
      return jsonResponse({
        result: [
          { id: 100, num_pages: 1 },
          { id: 101, num_pages: 2 },
        ],
        num_pages: 1,
      });
    }
    if (query.includes('Test')) {
      return jsonResponse({
        result: [
          { id: 100, num_pages: 1 },
          { id: 101, num_pages: 2 },
          { id: 102, num_pages: 3 },
          { id: 103, num_pages: 1 },
        ],
        num_pages: 1,
      });
    }
    return jsonResponse({ result: [], num_pages: 1 });
  }
  if (url.endsWith('/api/v2/galleries/101')) return jsonResponse(chinese);
  if (url.endsWith('/api/v2/galleries/102')) return jsonResponse(series);
  if (url.endsWith('/api/v2/galleries/103')) return jsonResponse(unrelated);
  if (url.endsWith('/api/v2/galleries/100')) return jsonResponse(current);
  if (url.includes('/api/gallery/100/related')) {
    return jsonResponse({ result: [current, chinese, series, unrelated], num_pages: 1 });
  }
  if (url.includes('/api/gallery/100')) return jsonResponse(current);
  if (url.includes('/api/galleries/search')) {
    const parsed = new URL(url);
    const query = parsed.searchParams.get('query') || '';
    if (query.includes('テスト 1')) return jsonResponse({ result: [current, chinese], num_pages: 1 });
    if (query.includes('Test')) {
      return jsonResponse({ result: [current, chinese, series, unrelated], num_pages: 1 });
    }
    return jsonResponse({ result: [], num_pages: 1 });
  }
  if (/https:\/\/i\d*\.nhentai\.net\//.test(url)) return binaryResponse(jpeg);
  throw new Error(`unexpected fetch: ${url}`);
};

window.eval(code);
if (window.document.readyState === 'loading') {
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
}

await waitFor(() => window.__NHD_TEST_HOOKS__?.APP, 'test hooks');
const hooks = window.__NHD_TEST_HOOKS__;
await waitFor(() => window.document.querySelector('.nhd-trigger-slot'), 'trigger host');

const triggerHost = window.document.querySelector('.nhd-trigger-slot');
const trigger = triggerHost.shadowRoot.querySelector('.nhd-trigger');
assert.ok(trigger, 'trigger button exists');

trigger.click();

const overlay = window.document.querySelector('.nhd-overlay-host');
await waitFor(() => overlay.shadowRoot.textContent.includes('当前作品'), 'variant panel');
await waitFor(() => hooks.APP.scan.status === 'done', 'scan completion', 20000);

assert.equal(triggerHost.hidden, false, 'floating button stays visible above the page');
assert.equal(
  overlay.shadowRoot.querySelectorAll('.nhd-resize').length,
  8,
  'panel has eight resize handles',
);

const panelText = overlay.shadowRoot.textContent;
assert.match(panelText, /其他版本/);
assert.match(panelText, /同系列作品/);
assert.match(panelText, /Test 1 \(Chinese\)/);
assert.match(panelText, /Test 2/);
assert.match(panelText, /未修正/);
const artistLink = overlay.shadowRoot.querySelector('.nhd-artist-link');
assert.ok(artistLink, 'artist name is a link');
assert.equal(artistLink.getAttribute('href'), '/artist/artist-a/');
assert.equal(artistLink.getAttribute('target'), '_blank');
assert.match(panelText, /中文/);
assert.match(panelText, /日文/);
assert.doesNotMatch(panelText, /gallery-999/, 'unhydrated partial candidates are dropped');

// The panel can be minimized to the floating button and restored.
const minimizeButton = overlay.shadowRoot.querySelector('.nhd-minimize');
assert.ok(minimizeButton, 'minimize button exists');
minimizeButton.click();
await waitFor(() => hooks.APP.panelMinimized === true, 'panel minimized');
assert.equal(triggerHost.hidden, false, 'floating button is visible after minimize');
trigger.click();
await waitFor(
  () => hooks.APP.panelOpen === true && hooks.APP.panelMinimized === false,
  'panel restored',
);

const translationSection = [...overlay.shadowRoot.querySelectorAll('.nhd-section')].find(
  (node) => node.querySelector('h3')?.textContent === '其他版本 / 翻译',
);
assert.ok(translationSection, 'translation section exists');
const cardTitles = [...translationSection.querySelectorAll('.nhd-cardtitle')].map((node) =>
  node.textContent.trim(),
);
assert.equal(cardTitles[0], 'Test 1 (Chinese)', 'Chinese translation is listed first');

const currentCard = overlay.shadowRoot.querySelector('.nhd-card.is-current');
assert.ok(currentCard, 'current gallery is highlighted');
const downloadButton = currentCard.querySelector('.nhd-dl');
assert.ok(downloadButton, 'download button on current card');

downloadButton.click();
const downloadOverlay = [...window.document.querySelectorAll('.nhd-overlay-host')][1];
await waitFor(() => downloadOverlay.shadowRoot.textContent.includes('保存路径'), 'download dialog');
assert.ok(
  downloadOverlay.shadowRoot.querySelector('.nhd-backdrop').classList.contains('nhd-floating'),
  'download dialog is a floating window',
);
assert.equal(
  downloadOverlay.shadowRoot.querySelectorAll('.nhd-resize').length,
  8,
  'download dialog has eight resize handles',
);
assert.equal(window.document.documentElement.style.overflow, '', 'page scrolling is not locked');

const dialogText = downloadOverlay.shadowRoot.textContent;
assert.match(dialogText, /Downloads/);
assert.match(dialogText, /Artist\/artist a/i);
assert.match(dialogText, /テスト 1/);
assert.match(dialogText, /Test 01 \[English\]\.cbz/);

const startButton = [...downloadOverlay.shadowRoot.querySelectorAll('button')].find((node) =>
  node.textContent.includes('开始下载'),
);
assert.ok(startButton, 'start download button');
startButton.click();

try {
  await waitFor(
    () => downloadOverlay.shadowRoot.textContent.includes('下载完成'),
    'download completion',
    6000,
  );
} catch (error) {
  console.error('download phase:', hooks.APP.download?.phase);
  console.error('download error:', hooks.APP.download?.error);
  console.error('dialog text:', downloadOverlay.shadowRoot.textContent);
  throw error;
}

const artistRoot = fakeRoot.dirs.get('Artist');
assert.ok(artistRoot, 'Artist category directory created');
const artistDir = artistRoot.dirs.get('artist a');
assert.ok(artistDir, 'artist directory created');
const titleDir = artistDir.dirs.get('Test（テスト）');
assert.ok(titleDir, 'bilingual series directory created');
const file = titleDir.files.get('Test 01 [English].cbz');
assert.ok(file && file.data, 'official ZIP file written');
assert.equal(file.data.subarray(0, 4).toString('hex'), '504b0304', 'ZIP local header');
assert.ok(file.data.length > 0, 'CBZ file contains data');
// The page-cache used for resumable downloads is removed after success.
const resumeRoot = fakeRoot.dirs.get('.nhd-resume');
assert.ok(
  !resumeRoot || resumeRoot.dirs.size === 0,
  'resume page cache cleared after a successful download',
);
mkdirSync(join(here, 'out'), { recursive: true });
writeFileSync(join(here, 'out', 'ui-sample.zip'), file.data);

const closeButton = [...downloadOverlay.shadowRoot.querySelectorAll('button')].find(
  (node) => node.textContent.trim() === '关闭',
);
closeButton.click();
await waitFor(() => hooks.APP.downloadOpen === false, 'dialog closed');

// Second attempt must warn about the existing file and offer overwrite.
downloadButton.click();
await waitFor(() => downloadOverlay.shadowRoot.textContent.includes('目标文件已存在'), 'exists warning');
assert.match(downloadOverlay.shadowRoot.textContent, /覆盖并下载/);

// Conflict offers a "save as copy" action that switches to a (2) file name.
const saveCopyButton = [...downloadOverlay.shadowRoot.querySelectorAll('button')].find((node) =>
  node.textContent.includes('另存为副本'),
);
assert.ok(saveCopyButton, 'save-as-copy button exists on conflict');
saveCopyButton.click();
await waitFor(
  () => String(hooks.APP.download?.plan?.fileName || '').includes('(2)'),
  'copy file name applied',
);
assert.match(hooks.APP.download.plan.fileName, / \(2\)\.cbz$/);
assert.ok(
  !downloadOverlay.shadowRoot.textContent.includes('目标文件已存在'),
  'conflict warning cleared after choosing a copy name',
);

console.log('UI smoke test passed');

