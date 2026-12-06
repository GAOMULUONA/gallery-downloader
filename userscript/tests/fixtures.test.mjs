import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

/**
 * Regression tests over real captured responses:
 *   tests/fixtures/nhentai-gallery-*.json      real nhentai v2 gallery payloads
 *   tests/fixtures/nhentai-search-*.json       real v2 search result page
 *   tests/fixtures/nhentai-related-*.json      real related result page
 *   tests/fixtures/nhentai-gallery-page-*.html nhentai page shape generated from the real payload
 *   tests/fixtures/hentaizap-search.html       trimmed real HentaiZap search page
 *   tests/fixtures/zeri-article-520835.html    trimmed real Zeri article page
 *   tests/fixtures/zeri-list-secret-garden.html real Zeri list page (tag_id=5537&search_key=Secret)
 */
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const code = readFileSync(join(root, 'nhentai-downloader.user.js'), 'utf8');
const fixture = (name) => readFileSync(join(here, 'fixtures', name), 'utf8');
const jsonFixture = (name) => JSON.parse(fixture(name));

const jsdomWindow = new JSDOM('<!doctype html><html><body></body></html>').window;

const sandbox = {
  console,
  TextEncoder,
  TextDecoder,
  Uint8Array,
  Uint32Array,
  ArrayBuffer,
  DataView,
  Date,
  Math,
  JSON,
  Number,
  String,
  Array,
  Object,
  Set,
  Map,
  Error,
  TypeError,
  Promise,
  RegExp,
  setTimeout,
  clearTimeout,
  DOMParser: jsdomWindow.DOMParser,
  URL: jsdomWindow.URL,
  URLSearchParams: jsdomWindow.URLSearchParams,
  location: { href: 'https://nhentai.net/g/657524/', search: '', pathname: '/g/657524/' },
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'nhentai-downloader.user.js' });

const H = sandbox.__NHD_TEST_HOOKS__;
assert.ok(H, 'test hooks were not exported');
const plain = (value) => JSON.parse(JSON.stringify(value));

const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

test('real nhentai payloads normalise with the expected metadata', () => {
  const original = H.normalizeGallery(jsonFixture('nhentai-gallery-657524.json'));
  const translated = H.normalizeGallery(jsonFixture('nhentai-gallery-657927.json'));
  const otherPart = H.normalizeGallery(jsonFixture('nhentai-gallery-584902.json'));

  assert.equal(
    original.englishTitle,
    '[Beans Mame (Mochiji)] Mahou Shoujo ga Owaru Hi Kouhen: Zetsubou ni Oreru Kokoro [Digital]',
  );
  assert.equal(
    original.japaneseTitle,
    '[ビーンズ豆 (モチヂ)] 魔法少女が終わる日 後編:絶望に折れる心 [DL版]',
  );
  assert.deepEqual(plain(original.artists), ['mochiji']);
  assert.ok(original.languages.includes('japanese'));
  assert.equal(original.pages, 48);

  // The dirty translation upload still exposes its family name/background tags.
  assert.ok(translated.languages.includes('chinese'));
  assert.ok(translated.languages.includes('translated'));
  assert.equal(translated.pages, 50);
  // The "][" prefix is gone from the display title.
  assert.equal(translated.englishTitle.startsWith(']'), false);
  assert.match(translated.englishTitle, /^\[Beans Mame \(Mochiji\)\]/);
});

test('real gallery set classifies like a live scan', () => {
  const original = H.normalizeGallery(jsonFixture('nhentai-gallery-657524.json'));
  const translated = H.normalizeGallery(jsonFixture('nhentai-gallery-657927.json'));
  const otherPart = H.normalizeGallery(jsonFixture('nhentai-gallery-584902.json'));

  assert.equal(H.classifyGalleryRelation(original, translated, ''), 'translation');
  assert.equal(H.classifyGalleryRelation(translated, original, ''), 'translation');
  assert.equal(H.classifyGalleryRelation(original, otherPart, ''), 'related');

  const result = H.buildNhentaiResult(
    original,
    new Map([
      ['657927', { gallery: translated, source: 'search' }],
      ['584902', { gallery: otherPart, source: 'search' }],
    ]),
    '',
  );
  assert.deepEqual(plain(result.translations.map((item) => item.id)), [657927]);
  const otherPartIds = [...result.series, ...result.related, ...result.titleOnly].map(
    (item) => item.id,
  );
  assert.ok(otherPartIds.includes(584902), 'other part is kept in series/related/titleOnly');
});

test('real gallery payload produces clean archive naming and ComicInfo', () => {
  const translated = H.normalizeGallery(jsonFixture('nhentai-gallery-657927.json'));
  const plan = H.buildPathPlan(translated, 'Downloads', 'cbz');
  assert.equal(
    plan.relPath,
    'Artist/mochiji（モチヂ）/Mahou Shoujo ga Owaru Hi Kouhen（魔法少女が終わる日）/Mahou Shoujo ga Owaru Hi Kouhen [Chinese].cbz',
  );
  assert.ok(!plan.relPath.includes(']['));

  const xml = H.buildComicInfo(translated, plan);
  assert.match(xml, /<Title>\[Beans Mame \(Mochiji\)\] Mahou Shoujo ga Owaru Hi Kouhen/);
  assert.match(xml, /<Series>Mahou Shoujo ga Owaru Hi Kouhen<\/Series>/);
  assert.match(xml, /<LanguageISO>zh<\/LanguageISO>/);
  assert.match(xml, /<Web>https:\/\/nhentai\.net\/g\/657927\/<\/Web>/);
  assert.match(xml, /<PageCount>50<\/PageCount>/);
});

test('real search and related responses expose result arrays and page counts', () => {
  const search = jsonFixture('nhentai-search-mahou-shoujo.json');
  const related = jsonFixture('nhentai-related-657524.json');

  const searchResults = plain(H.extractGalleryArray(search));
  assert.equal(searchResults.length, 10);
  assert.ok(searchResults.some((item) => item.id === 657927));
  assert.ok(searchResults.some((item) => item.id === 657524));

  const relatedResults = plain(H.extractGalleryArray(related));
  assert.equal(relatedResults.length, 5);
  assert.equal(H.isGalleryLike({ id: 0 }), false);
  assert.equal(H.isGalleryLike({ gallery_id: 5 }), true);
});

test('nhentai gallery page shape is parsed into a gallery object', () => {
  const dom = new JSDOM(fixture('nhentai-gallery-page-657524.html'));
  const parsed = H.parseGalleryDocument(dom.window.document, 657524);
  assert.ok(parsed, 'gallery parsed from page DOM');
  assert.match(parsed.englishTitle, /^\[Beans Mame \(Mochiji\)\]/);
  assert.equal(parsed.japaneseTitle, '[ビーンズ豆 (モチヂ)] 魔法少女が終わる日 後編:絶望に折れる心 [DL版]');
  assert.equal(parsed.media_id, '3996640');
  assert.equal(parsed.pages, 48);
  assert.deepEqual(plain(parsed.artists), ['mochiji']);
  assert.ok(parsed.languages.includes('japanese'));
});

test('real HentaiZap search page still parses into cards', () => {
  const cards = plain(
    H.parseHentaiZapCards(fixture('hentaizap-search.html'), 'https://hentaizap.com/'),
  );
  assert.equal(cards.length, 6);
  const ids = new Set(cards.map((card) => card.id));
  assert.equal(ids.size, cards.length, 'card ids are unique');
  for (const card of cards) {
    assert.ok(Number(card.id) > 0);
    assert.equal(card.source, 'hentaizap');
    assert.ok(card.englishTitle && card.englishTitle.length > 0);
    assert.match(card.url, /^https:\/\/hentaizap\.com\/gallery\/\d+\//);
  }
});

test('real Zeri article page parses and drives the author+title query', () => {
  const dom = new JSDOM(fixture('zeri-article-520835.html'));
  const url =
    'https://zeri-m.monster/index.php?route=comic/article&c_id=72fec4401739fe8bc6309d5a528b640a&comic_id=520835';
  const parsed = H.zeriParseGallery(dom.window.document, url, 520835);
  assert.ok(parsed, 'article parsed from the real page');
  assert.equal(parsed.id, 520835);
  assert.equal(parsed.pages, 27);
  assert.equal(
    parsed.japaneseTitle,
    '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳] [DL版]',
  );
  assert.deepEqual(plain(parsed.artists), ['homunculus']);
  const artistTag = (parsed.tags || []).find(
    (tag) => tag.type === 'artist' && /[?&]tag_id=5537/.test(String(tag.url || '')),
  );
  assert.ok(artistTag, 'artist tag id is captured from the Artist section');

  // 1.8.1: Latin titles must not yield a mid-word Japanese prefix query
  // ("Secret Garde"); the bare title + canonical artist name are enough.
  assert.deepEqual(plain(H.bridgeQueriesFor('zeri', parsed)), [
    'Secret Garden',
    'homunculus',
  ]);
  const combined = plain(H.zeriAuthorTitleQueries(parsed));
  assert.equal(combined.length, 1);
  assert.equal(combined[0].tagId, '5537');
  assert.equal(combined[0].keyword, 'Secret');
});

test('real Zeri list page parses into unique cards', () => {
  const entries = plain(
    H.parseZeriListCards(fixture('zeri-list-secret-garden.html')),
  );
  // Each card links twice (cover + title), so raw entries can exceed cards.
  assert.ok(entries.length >= 10);
  const cards = entries
    .filter((entry) => entry.gallery)
    .map((entry) => entry.gallery);
  const ids = cards.map((card) => card.id);
  assert.equal(new Set(ids).size, 10, 'card ids are unique');
  assert.ok(ids.includes('72fec4401739fe8bc6309d5a528b640a'));
  for (const card of cards) {
    assert.equal(card.source, 'zeri');
    assert.match(
      card.url,
      /^https:\/\/zeri-m\.monster\/index\.php\?route=comic\/article&/,
    );
    assert.ok(card.cId && card.comicId > 0);
    assert.ok(card.englishTitle.length > 0);
  }
  // The combined author+title query is precise but still same-author noise
  // tolerant: at least the Secret Garden variants must be there.
  const secretGarden = cards.filter((card) =>
    card.englishTitle.includes('Secret Garden'),
  );
  assert.ok(secretGarden.length >= 9);
  const target = cards.find(
    (card) => card.id === '72fec4401739fe8bc6309d5a528b640a',
  );
  assert.match(target.englishTitle, /Secret Garden/);
});

test('logged-in gt_id artist tags resolve to numeric tag ids anonymously', async () => {
  const dom = new JSDOM(fixture('zeri-article-520835.html'));
  const publicUrl =
    'https://zeri-m.monster/index.php?route=comic/article&c_id=72fec4401739fe8bc6309d5a528b640a&comic_id=520835';
  const current = plain(H.zeriParseGallery(dom.window.document, publicUrl, 520835));
  // Simulate the logged-in page: the Artist link carries an encrypted gt_id
  // token and the article URL has no comic_id.
  current.tags = current.tags.map((tag) =>
    tag.type === 'artist' && /tag_id=5537/.test(String(tag.url || ''))
      ? {
          ...tag,
          url: 'https://zeri-m.monster/index.php?route=comic/list&gt_id=ENCRYPTED_TOKEN',
        }
      : tag,
  );
  current.url =
    'https://zeri-m.monster/index.php?route=comic/article&gk_id=TOKEN&c_id=72fec4401739fe8bc6309d5a528b640a';
  current.sourceUrl = current.url;
  current.webUrl = current.url;

  // Logged-in pages expose encrypted gt_id links: the combined query uses the
  // token directly (the legacy template ignores numeric tag_id).
  const gtQueries = plain(H.zeriAuthorTitleQueries(current));
  assert.equal(gtQueries.length, 1);
  assert.equal(gtQueries[0].gtId, 'ENCRYPTED_TOKEN');
  assert.equal(gtQueries[0].tagId, undefined);

  // The anonymous resolver still works as a fallback when no tag token exists.
  const resolved = plain(
    await H.zeriResolveArtistTagIds(current, {
      lookupComicId: async () => 520835,
      fetchArticleHtml: async () => fixture('zeri-article-520835.html'),
    }),
  );
  assert.deepEqual(
    resolved.map((tag) => ({ name: tag.name, tagId: tag.tagId })),
    [{ name: 'homunculus', tagId: '5537' }],
  );

  const queries = plain(
    H.zeriAuthorTitleQueries(current, {
      artistTagIds: resolved.map((tag) => tag.tagId),
    }),
  );
  assert.equal(queries.length, 1);
  assert.equal(queries[0].tagId, '5537');
  assert.equal(queries[0].keyword, 'Secret');
});

test('zeri search ranks candidates before applying the cap', async () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Homunculus] Secret Garden (COMIC Kairakuten 2020-08) [Chinese]',
    japaneseTitle: '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳]',
    title: { pretty: 'Secret Garden' },
    artists: ['homunculus'],
    tags: [{ type: 'artist', name: 'ホムンクルス' }],
  };
  const cards = [
    ['a1', '(C97) [ActiveMover (Arikawa Satoru)] Secret Garden VI (Flower Knight Girl) [English]'],
    ['a2', '(C95) [ActiveMover (Arikawa Satoru)] Secret Garden IV (Flower Knight Girl) [English]'],
    ['a3', '(C93) [ActiveMover (Arikawa Satoru)] Secret Garden II (Flower Knight Girl) [English]'],
    ['g1', '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [韓国翻訳] [DL版]'],
  ];
  const html = `<html><body><div id="imageList">${cards
    .map(
      ([id, title]) =>
        `<div class="card col-1 img-area"><div class="img-data"><a class="apt" href="./index.php?route=comic/article&amp;c_id=${id}&amp;comic_id=1"><img src="//c2.example/image/cover/h300/1/2/${id}.avif" /></a></div><div class="card-body"><a class="a-bisque" href="./index.php?route=comic/article&amp;c_id=${id}&amp;comic_id=1">${title}</a></div></div>`,
    )
    .join('')}</div></body></html>`;
  const found = plain(
    await H.searchZeriComics('Secret Garden', {
      maxCandidates: 2,
      maxPages: 1,
      rank: H.zeriCandidateRank(current),
      fetchHtml: async () => html,
    }),
  );
  assert.equal(found.length, 2);
  assert.equal(found[0].id, 'g1');
});

test('zeri combined query client filter drops broad-search noise', async () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Homunculus] Secret Garden (COMIC Kairakuten 2020-08) [Chinese]',
    japaneseTitle: '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳]',
    title: { pretty: 'Secret Garden' },
    artists: ['homunculus'],
    tags: [{ type: 'artist', name: 'ホムンクルス' }],
  };
  const cards = [
    ['n1', '(C97) [ActiveMover (Arikawa Satoru)] Secret Garden VI (Flower Knight Girl) [English]'],
    ['n2', 'secret care cafe fan artwork'],
    ['g1', '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [韓国翻訳] [DL版]'],
    ['g2', '[ホムンクルス] ヒメゴトハニートラップ (COMlC 快楽天 2018年6月号) [中国翻訳] [DL版]'],
  ];
  const html = `<html><body><div id="imageList">${cards
    .map(
      ([id, title]) =>
        `<div class="card col-1 img-area"><div class="img-data"><a class="apt" href="./index.php?route=comic/article&amp;c_id=${id}&amp;comic_id=1"><img src="//c2.example/image/cover/h300/1/2/${id}.avif" /></a></div><div class="card-body"><a class="a-bisque" href="./index.php?route=comic/article&amp;c_id=${id}&amp;comic_id=1">${title}</a></div></div>`,
    )
    .join('')}</div></body></html>`;
  const stats = {};
  const found = plain(
    await H.searchZeriComics('Secret', {
      maxCandidates: 10,
      maxPages: 1,
      gtId: 'TOKEN',
      filter: H.zeriCombinedCandidateFilter(current),
      fetchHtml: async () => html,
      stats,
    }),
  );
  assert.equal(found.length, 2);
  assert.deepEqual(found.map((gallery) => gallery.id).sort(), ['g1', 'g2']);
  assert.equal(stats.filteredOut, 2);
});

test('zeri combined filter only runs when the page looks unfiltered', async () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Homunculus] Secret Garden (COMIC Kairakuten 2020-08) [Chinese]',
    japaneseTitle: '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳]',
    title: { pretty: 'Secret Garden' },
    artists: ['homunculus'],
    tags: [{ type: 'artist', name: 'ホムンクルス' }],
  };
  const cards = [
    ['g1', '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [韓国翻訳] [DL版]'],
    ['g2', '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [中国翻訳] [DL版]'],
    ['n1', '(C97) [ActiveMover (Arikawa Satoru)] Secret Garden VI (Flower Knight Girl) [English]'],
    ['n2', 'secret care cafe fan artwork'],
  ];
  const html = `<html><body><div id="imageList">${cards
    .map(
      ([id, title]) =>
        `<div class="card col-1 img-area"><div class="img-data"><a class="apt" href="./index.php?route=comic/article&amp;c_id=${id}&amp;comic_id=1"><img src="//c2.example/image/cover/h300/1/2/${id}.avif" /></a></div><div class="card-body"><a class="a-bisque" href="./index.php?route=comic/article&amp;c_id=${id}&amp;comic_id=1">${title}</a></div></div>`,
    )
    .join('')}</div></body></html>`;
  const filter = H.zeriCombinedCandidateFilter(current);

  // Small page = the server-side artist filter worked; trust it.
  const trusted = plain(
    await H.searchZeriComics('Secret', {
      maxCandidates: 10,
      maxPages: 1,
      gtId: 'TOKEN',
      filter,
      filterMinCards: 50,
      fetchHtml: async () => html,
    }),
  );
  assert.equal(trusted.length, 4);

  // Broad page = filter likely ignored; apply the client-side safety net.
  const stats = {};
  const filtered = plain(
    await H.searchZeriComics('Secret', {
      maxCandidates: 10,
      maxPages: 1,
      gtId: 'TOKEN',
      filter,
      fetchHtml: async () => html,
      stats,
    }),
  );
  assert.equal(filtered.length, 2);
  assert.equal(stats.filteredOut, 2);
});

test('zeri combined query can mark results as author-filtered', async () => {
  const cards = [
    ['g1', '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [韓国翻訳] [DL版]'],
    ['g2', '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [中国翻訳] [DL版]'],
  ];
  const html = `<html><body><div id="imageList">${cards
    .map(
      ([id, title]) =>
        `<div class="card col-1 img-area"><div class="img-data"><a class="apt" href="./index.php?route=comic/article&amp;c_id=${id}&amp;comic_id=1"><img src="//c2.example/image/cover/h300/1/2/${id}.avif" /></a></div><div class="card-body"><a class="a-bisque" href="./index.php?route=comic/article&amp;c_id=${id}&amp;comic_id=1">${title}</a></div></div>`,
    )
    .join('')}</div></body></html>`;
  const marked = plain(
    await H.searchZeriComics('Secret', {
      maxCandidates: 10,
      maxPages: 1,
      gtId: 'TOKEN',
      markAuthorFiltered: true,
      fetchHtml: async () => html,
    }),
  );
  assert.equal(marked.length, 2);
  assert.ok(marked.every((gallery) => gallery.authorFiltered === true));

  const unmarked = plain(
    await H.searchZeriComics('Secret', {
      maxCandidates: 10,
      maxPages: 1,
      gtId: 'TOKEN',
      fetchHtml: async () => html,
    }),
  );
  assert.ok(unmarked.every((gallery) => gallery.authorFiltered === undefined));
});

test('zeri article parsing separates artist and group tags', () => {
  const doc = new jsdomWindow.DOMParser().parseFromString(
    fixture('zeri-article-group-tags.html'),
    'text/html',
  );
  const gallery = plain(
    H.zeriParseGallery(
      doc,
      'https://zeri-m.monster/index.php?route=comic/article&comic_id=1&c_id=abc',
      0,
    ),
  );
  assert.ok(gallery, 'article should parse');
  const tags = gallery.tags || [];
  assert.equal(
    tags.find((tag) => tag.type === 'group')?.name,
    'test circle',
    'group tag must be typed as group',
  );
  assert.equal(
    tags.find((tag) => tag.type === 'artist')?.name,
    'artist one | artist-1',
    'artist tag must be typed as artist',
  );
  assert.ok(
    tags.find((tag) => tag.type === 'language')?.name,
    'language tag must be typed as language',
  );
  assert.equal(gallery.groups?.length, 1);
  assert.equal(gallery.groups[0].name, 'test circle');
  assert.ok(gallery.groups[0].url.includes('tag_id=14815'));
});

test('zeri group-only uploads keep the group and skip artist guessing', () => {
  const html = `<!doctype html><html><head><title>[Test Circle (Fake Artist)] Group Only</title></head><body>
    <h1>[テストサークル (フェイク作者)] グループのみの作品</h1>
    <div class="alert alert-info">[Test Circle (Fake Artist)] Group Only [Digital]</div>
    <div class="row"><div class="col-12 fw-bold fs-5">Language</div><div class="col-12"><div class="btn-group" role="group"><a class="apt" href="./index.php?route=comic/list&amp;tag_id=3">translated</a></div></div></div>
    <div class="row"><div class="col-12 fw-bold fs-5">Group</div><div class="col-12"><div class="btn-group" role="group"><a class="apt" href="./index.php?route=comic/list&amp;tag_id=14815">test circle</a></div></div></div>
    <div class="row"><div class="col-12 m-1"><span class="fw-bold">Length : </span>10 pages</div></div>
  </body></html>`;
  const doc = new jsdomWindow.DOMParser().parseFromString(html, 'text/html');
  const gallery = plain(
    H.zeriParseGallery(
      doc,
      'https://zeri-m.monster/index.php?route=comic/article&comic_id=1&c_id=abc',
      0,
    ),
  );
  assert.deepEqual(gallery.artists, [], 'group-only upload must not invent an artist');
  assert.equal(gallery.artistGuessed, false);
  assert.equal(gallery.groups?.length, 1);
  assert.equal(gallery.groups[0].name, 'test circle');
  assert.equal(
    (gallery.tags || []).filter((tag) => tag.type === 'artist').length,
    0,
    'title-guessed artist tags must be dropped when a group exists',
  );
});

test('hentaizap gallery detail keeps the japanese subtitle', () => {
  const html = fixture('hentaizap-gallery-comic-exe-76.html');
  const detail = plain(
    H.parseHentaiZapDetailHtml(html, {
      id: 1682918,
      source: 'hentaizap',
      englishTitle: '',
      japaneseTitle: '',
      pages: 0,
      pageUrls: [],
      images: { pages: [] },
      tags: [],
      artists: [],
      languages: [],
      url: 'https://hentaizap.com/gallery/1682918/',
      title: {},
    }),
  );
  assert.match(detail.englishTitle, /COMIC ExE 76/);
  assert.equal(detail.japaneseTitle, 'コミック エグゼ 76 [DL版]');
  assert.equal(detail.title.japanese, 'コミック エグゼ 76 [DL版]');
  assert.equal(detail.pages, 636);
  assert.equal(detail.pageUrls.length, 636);
});

let passed = 0;
for (const [name, fn] of tests) {
  await fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
console.log(`\n${passed} tests passed`);
