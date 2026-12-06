import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const code = readFileSync(join(root, 'nhentai-downloader.user.js'), 'utf8');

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
  URL,
  URLSearchParams,
  location: { href: 'https://nhentai.net/g/761/', search: '', pathname: '/g/761/' },
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'nhentai-downloader.user.js' });

const H = sandbox.__NHD_TEST_HOOKS__;
assert.ok(H, 'test hooks were not exported');

// Objects built inside the vm have a different Object.prototype; normalise them
// before deep comparisons.
const plain = (value) => JSON.parse(JSON.stringify(value));

const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

test('source profiles expose shared adapter settings', () => {
  assert.equal(H.sourceProfile('nhentai').label, 'nhentai');
  assert.equal(H.sourceProfile('zeri').label, 'Zeri');
  assert.equal(H.sourceScanTimeoutMs('zeri', false), 100000);
  assert.equal(H.sourceScanTimeoutMs('nhentai', true), 90000);
  assert.equal(H.sourceScanTimeoutMs('unknown', false), 35000);
});

test('shared title search terms strip decorations and expose aliases', () => {
  const terms = H.buildTitleSearchTerms({
    englishTitle: '[Tester] Test Title 2 [Digital]',
    japaneseTitle: '[テスター] テスト2 [DL版]',
    title: { pretty: '[Tester] Test Title 2 [Digital]' },
    tags: [{ type: 'artist', slug: 'tester', name: 'Tester' }],
    artists: ['Tester'],
  });
  assert.equal(terms.englishCore, 'Test Title 2');
  assert.equal(terms.japaneseCore, 'テスト2');
  assert.equal(terms.base, 'テスト2');
  assert.equal(terms.artist, 'tester');
  assert.ok(terms.aliases.includes('Test Title 2'));
});

test('shared issue helper recommends an existing action', () => {
  assert.equal(
    H.recommendedNextAction({ errors: ['扫描超时'], hasCandidates: true }),
    '请求浏览器收集',
  );
  assert.equal(
    H.recommendedNextAction({ errors: [], hydrateRemaining: 3, hasCandidates: true }),
    '继续补全',
  );
  assert.equal(
    H.recommendedNextAction({ errors: [], hydrateRemaining: 0, hasCandidates: false }),
    '深度扫描',
  );
  assert.match(
    H.formatScanIssue(['扫描超时'], { hasCandidates: true }),
    /建议点「请求浏览器收集」/,
  );
});

test('shared classifier handles translation, series and related', () => {
  const current = {
    source: 'nhentai', id: 1,
    englishTitle: '[Artist] Test 1 [Digital]',
    japaneseTitle: '[Artist] テスト1',
    title: { pretty: 'Test 1' },
    artists: ['artist'],
    tags: [{ type: 'artist', slug: 'artist', name: 'Artist' }],
  };
  const translation = {
    source: 'nhentai', id: 2,
    englishTitle: '[Artist] Test 1 [English]',
    japaneseTitle: '[Artist] テスト1',
    title: { pretty: 'Test 1' },
    artists: ['artist'],
    tags: [{ type: 'artist', slug: 'artist', name: 'Artist' }],
  };
  const series = {
    source: 'nhentai', id: 3,
    englishTitle: '[Artist] Test 2 [Digital]',
    japaneseTitle: '[Artist] テスト2',
    title: { pretty: 'Test 2' },
    artists: ['artist'],
    tags: [{ type: 'artist', slug: 'artist', name: 'Artist' }],
  };
  const unrelated = {
    source: 'nhentai', id: 4,
    englishTitle: '[Other] Different Work',
    japaneseTitle: '[Other] 別作品',
    title: { pretty: 'Different Work' },
    artists: ['other'],
    tags: [{ type: 'artist', slug: 'other', name: 'Other' }],
  };
  assert.equal(H.classifyGalleryRelation(current, translation, ''), 'translation');
  assert.equal(H.classifyGalleryRelation(current, series, 'Test'), 'series');
  assert.equal(H.classifyGalleryRelation(current, unrelated, ''), 'related');
});

test('buildNhentaiResult keeps same-author full magazine issues', () => {
  const artistTag = { type: 'artist', name: 'Artist', slug: 'artist' };
  const current = {
    id: 1,
    source: 'nhentai',
    englishTitle: '[Artist] Chapter (COMIC BAVEL 2026-10) [Digital]',
    japaneseTitle: '[Artist] 読み切り (COMIC BAVEL 2026年10月号) [DL版]',
    title: { pretty: 'Chapter' },
    artists: ['Artist'],
    tags: [artistTag],
    pages: 20,
  };
  const issue = {
    id: 2,
    source: 'nhentai',
    englishTitle: 'COMIC BAVEL 2026-10 [Digital]',
    japaneseTitle: 'COMIC BAVEL 2026年10月号 [DL版]',
    title: {
      english: 'COMIC BAVEL 2026-10 [Digital]',
      japanese: 'COMIC BAVEL 2026年10月号 [DL版]',
      pretty: 'COMIC BAVEL 2026-10 [Digital]',
    },
    artists: ['Artist'],
    tags: [artistTag],
    pages: 685,
  };
  const collected = new Map([
    ['1', { gallery: current, source: 'related' }],
    ['2', { gallery: issue, source: 'artist' }],
  ]);
  const result = H.buildNhentaiResult(current, collected, '');
  assert.equal(result.authorMagazineIssues.length, 1);
  assert.equal(result.authorMagazineIssues[0].id, 2);
});

test('parseSeries recognises common numbering styles', () => {
  assert.deepEqual(plain(H.parseSeries('Test 1')), { base: 'Test', index: 1 });
  assert.deepEqual(plain(H.parseSeries('Test 2')), { base: 'Test', index: 2 });
  assert.deepEqual(plain(H.parseSeries('Test Vol. 2')), { base: 'Test', index: 2 });
  assert.deepEqual(plain(H.parseSeries('Test Ch. 03')), { base: 'Test', index: 3 });
  assert.deepEqual(plain(H.parseSeries('Test - 4')), { base: 'Test', index: 4 });
  assert.deepEqual(plain(H.parseSeries('Test (5)')), { base: 'Test', index: 5 });
  assert.deepEqual(plain(H.parseSeries('テスト 第4話')), { base: 'テスト', index: 4 });
  assert.deepEqual(plain(H.parseSeries('人間操作リモコン3')), {
    base: '人間操作リモコン',
    index: 3,
  });
  assert.deepEqual(plain(H.parseSeries('Rinjin wa Yuumei Haishinsha 5-ninme')), {
    base: 'Rinjin wa Yuumei Haishinsha',
    index: 5,
  });
  assert.deepEqual(plain(H.parseSeries('隣人は有名配信者5人目')), {
    base: '隣人は有名配信者',
    index: 5,
  });
  assert.equal(H.parseSeries('Metamorphosis'), null);
  assert.equal(H.parseSeries('Room 2049'), null);
  assert.equal(H.parseSeries('Room 101'), null);
});

test('coreTitle strips upload decorations', () => {
  const source =
    '[MM] Ecchi na Omise ni Ittara, Mukashi no Doukyuusei ga Ita Hanashi [English] [AI-Translated]';
  assert.equal(
    H.coreTitle(source),
    'Ecchi na Omise ni Ittara, Mukashi no Doukyuusei ga Ita Hanashi',
  );
  assert.equal(H.coreTitle('[Group] Test [Chinese] [Digital]'), 'Test');
  assert.equal(H.coreTitle('Test - English'), 'Test');
  assert.equal(
    H.coreTitle(
      "[Hotate Chanpon (Hotate-chan)] Deriheru yondara wakareta kanojo no mama ga kita | My Escort Was My Ex's Mom [English] [pape245] [Digital]",
    ),
    'Deriheru yondara wakareta kanojo no mama ga kita',
  );
  assert.equal(H.coreTitle('Title: Subtitle [English]'), 'Title');
  assert.equal(H.coreTitle('Title - Subtitle'), 'Title');
  assert.equal(H.coreTitle('A | B'), 'A');
  assert.equal(H.coreTitle('A｜B'), 'A');
  assert.equal(H.coreTitle('Re:Zero'), 'Re:Zero');
  assert.equal(H.coreTitle('K-ON!'), 'K-ON!');
  assert.equal(H.coreTitle('Test - 1'), 'Test');
  assert.equal(
    H.titlePrefix(
      '(FF45) [MoNyaMoNya (Sera Shousa)] Sara ni RABBIT no NeCHUshou Taisaku (Blue Archive) [Chinese] [Decensored]',
      4,
    ),
    'Sara ni RABBIT no',
  );
  assert.equal(
    H.japanesePrefix('[MM] エッチなお店に行ったら、昔の同級生がいた話', 10),
    'エッチなお店に行った',
  );
  // Latin-only titles must not be cut mid-word ("Secret Garden" -> "Secret Garde").
  assert.equal(
    H.japanesePrefix(
      '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳] [DL版]',
      12,
    ),
    '',
  );
  const latinTerms = H.buildTitleSearchTerms({
    englishTitle:
      '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳] [DL版]',
    japaneseTitle:
      '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳] [DL版]',
    title: { pretty: 'Secret Garden' },
    tags: [{ type: 'artist', name: 'ホムンクルス' }],
    artists: ['ホムンクルス'],
  });
  assert.equal(latinTerms.japanesePrefix, '');
  assert.equal(latinTerms.englishPrefix, 'Secret Garden');
});

test('core title identity distinguishes translations from series entries', () => {
  const base =
    'Ecchi na Omise ni Ittara, Mukashi no Doukyuusei ga Ita Hanashi';
  const chinese = `[MM] ${base} [Chinese] [空気系☆漢化]`;
  assert.equal(H.isSameCoreTitle(`[MM] ${base} [English] [AI-Translated]`, chinese), true);

  // Different event editions: similar title, but not the same work.
  const c106 =
    '(C106) [MoNyaMoNya (Sera Shousa)] Sara ni RABBIT no NetsuChushou Taisaku | 强化版RABBIT的热SHE病对策 (Blue Archive) [Chinese] [欶澜汉化组]';
  const ff45 =
    '(FF45) [MoNyaMoNya (Sera Shousa)] Sara ni RABBIT no NeCHUshou Taisaku (Blue Archive) [Chinese] [Decensored]';
  assert.equal(H.isSameCoreTitle(c106, ff45), false);
});

test('matchesSeriesBase is prefix + digit, not arbitrary prefix', () => {
  assert.equal(H.matchesSeriesBase('Test 2', 'Test'), true);
  assert.equal(H.matchesSeriesBase('Test', 'Test'), true);
  assert.equal(H.matchesSeriesBase('Test 2 - Side Story', 'Test'), true);
  assert.equal(H.matchesSeriesBase('Testament', 'Test'), false);
  assert.equal(H.matchesSeriesBase('Testing 2', 'Test'), false);
});

test('sanitizeSegment handles Windows-illegal names', () => {
  assert.equal(H.sanitizeSegment('A/B:C*?"<>|'), 'A_B_C______');
  assert.equal(H.sanitizeSegment('  name...  '), 'name');
  assert.equal(H.sanitizeSegment('CON'), '_CON');
  assert.equal(H.sanitizeSegment('', 'Fallback'), 'Fallback');
  assert.equal(H.sanitizeSegment('x'.repeat(120), 'Fallback', 10), 'xxxxxxxxxx');
});

test('normalizeGallery derives tags, pages and cover URL', () => {
  const g = H.normalizeGallery({
    id: 42,
    media_id: '12345',
    title: { english: 'Test 1', japanese: 'テスト 1', pretty: 'Test' },
    images: {
      pages: [{ t: 'j' }, { t: 'p' }],
      cover: { t: 'p' },
    },
    tags: [
      { type: 'artist', name: 'Artist A' },
      { type: 'language', name: 'chinese' },
      { type: 'tag', name: 'uncensored' },
    ],
    num_pages: 2,
  });

  assert.equal(g.id, 42);
  assert.equal(g.pages, 2);
  assert.deepEqual(plain(g.artists), ['Artist A']);
  assert.deepEqual(plain(g.languages), ['chinese']);
  assert.equal(g.uncensored, true);
  assert.equal(g.coverUrl, 'https://t.nhentai.net/galleries/12345/cover.png');
  assert.equal(g.thumbUrl, 'https://t.nhentai.net/galleries/12345/thumb.webp');
  assert.equal(H.languageRank(g), 0);
});

test('sort order: language, pages, uncensored', () => {
  const base = { id: 1, pages: 10, tags: [], uncensored: false };
  const chinese = { ...base, id: 1, pages: 20, tags: [{ type: 'language', name: 'chinese' }] };
  const japanese = { ...base, id: 2, pages: 100, tags: [{ type: 'language', name: 'japanese' }] };
  const englishCensored = { ...base, id: 3, pages: 300, tags: [{ type: 'language', name: 'english' }] };
  const englishUncensored = {
    ...base,
    id: 4,
    pages: 30,
    uncensored: true,
    tags: [
      { type: 'language', name: 'english' },
      { type: 'tag', name: 'uncensored' },
    ],
  };

  const sorted = H.sortVariants([englishCensored, japanese, englishUncensored, chinese]);
  assert.deepEqual(plain(sorted.map((x) => x.id)), [1, 2, 3, 4]);

  const example = [
    { ...base, id: 10, pages: 6, tags: [{ type: 'language', name: 'chinese' }] },
    { ...base, id: 11, pages: 8, uncensored: true, tags: [{ type: 'language', name: 'english' }] },
    { ...base, id: 12, pages: 6, uncensored: true, tags: [{ type: 'language', name: 'japanese' }] },
  ];
  assert.deepEqual(
    H.sortVariants(example).map((x) => x.id),
    [10, 12, 11],
  );

  const languageArray = [
    { ...base, id: 20, pages: 5, tags: [], languages: ['english'] },
    { ...base, id: 21, pages: 5, tags: [], languages: ['chinese'] },
    { ...base, id: 22, pages: 5, tags: [], languages: ['japanese'] },
  ];
  assert.deepEqual(
    H.sortVariants(languageArray).map((x) => x.id),
    [21, 22, 20],
  );
});

test('buildPathPlan creates artist / Japanese / English.zip and warnings', () => {
  const g = H.normalizeGallery({
    id: 7,
    media_id: '777',
    title: { english: 'Test 1: A/B', japanese: 'テスト 1', pretty: 'Test 1' },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: 'Artist A' },
      { type: 'artist', name: 'Artist B' },
      { type: 'language', name: 'chinese' },
    ],
    num_pages: 1,
  });

  const plan = H.buildPathPlan(g, 'Downloads');
  assert.deepEqual(plain(plan.segments), [
    'Artist',
    'artist a & artist b',
    'Test（テスト）',
  ]);
  assert.equal(plan.fileName, 'Test 01 [Chinese].zip');
  assert.equal(
    plan.relPath,
    'Artist/artist a & artist b/Test（テスト）/Test 01 [Chinese].zip',
  );
  assert.ok(plan.warnings.some((w) => w.code === 'multi-artist'));

  const cbz = H.buildPathPlan(g, 'Downloads', 'cbz');
  assert.equal(cbz.fileName, 'Test 01 [Chinese].cbz');

  const missing = H.buildPathPlan(
    H.normalizeGallery({
      id: 8,
      media_id: '888',
      title: { english: 'Only English', japanese: '', pretty: '' },
      images: { pages: [{ t: 'j' }] },
      tags: [],
      num_pages: 1,
    }),
  );
  assert.equal(missing.segments[0], 'Others');
  assert.equal(missing.segments[1], 'Only English');
  assert.ok(missing.warnings.some((w) => w.code === 'no-artist'));
  assert.ok(missing.warnings.some((w) => w.code === 'no-japanese'));
});

test('magazine filenames use issue + fixed tags', () => {
  const g = H.normalizeGallery({
    id: 8,
    title: {
      english: 'COMIC BAVEL 2026-09 [Chinese] [Decensored] [Digital]',
      japanese: '',
      pretty: 'COMIC BAVEL 2026-09',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'language', name: 'chinese' }],
    num_pages: 1,
  });
  const plan = H.buildPathPlan(g, 'doujinshi');
  assert.deepEqual(plain(plan.segments), ['COMIC', 'BAVEL']);
  assert.equal(plan.fileName, '2026-09 [Chinese] [Uncensored].zip');

  const beast = H.normalizeGallery({
    id: 9,
    title: {
      english: 'COMIC Kairakuten BEAST 2026-08 [Digital]',
      japanese: '',
      pretty: 'COMIC Kairakuten BEAST 2026-08',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'language', name: 'japanese' }],
    num_pages: 1,
  });
  const beastPlan = H.buildPathPlan(beast, 'doujinshi');
  assert.deepEqual(plain(beastPlan.segments), ['COMIC', 'Kairakuten']);
  assert.equal(beastPlan.fileName, 'BEAST 2026-08.zip');

  const multiAuthor = H.normalizeGallery({
    id: 10,
    title: {
      english: 'COMIC BAVEL 2026-08 [Chinese] [Decensored] [Digital]',
      japanese: 'COMIC BAVEL 2026年8月号 [中国翻訳] [無修正] [DL版]',
      pretty: 'COMIC BAVEL 2026-08',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: 'Yumeno Tanuki' },
      { type: 'artist', name: 'Tel' },
      { type: 'language', name: 'chinese' },
    ],
    num_pages: 1,
  });
  const multiPlan = H.buildPathPlan(multiAuthor, 'doujinshi');
  assert.deepEqual(plain(multiPlan.segments), ['COMIC', 'BAVEL']);
  assert.equal(
    multiPlan.fileName,
    '2026-08 [Chinese] [Uncensored].zip',
  );
  assert.ok(!multiPlan.warnings.some((w) => w.code === 'multi-artist'));
});

test('part series compilation matches only safe candidates', () => {
  const current = {
    englishTitle:
      '(C105) [Tori Salt (Nada Salt, Dexys)] Shoujo Baishun Jima Zenpen - Girl Prostitution Island [Chinese]',
    japaneseTitle:
      '(C105) [トリソルト (なだソルト、でゃいす)] 少女売春島 前編 [中国翻訳]',
    pages: 48,
    artists: ['nada shio', 'toriuchi'],
    tags: [{ type: 'group', name: 'tori salt' }],
  };
  const compilation = {
    englishTitle:
      '[Tori Salt (Dexys)] Shoujo Baishun Shima - Girl Prostitution Island [Digital]',
    japaneseTitle: '少女売春島 [DL版]',
    pages: 80,
    artists: ['toriuchi'],
    tags: [{ type: 'group', name: 'tori salt' }],
  };
  const unrelated = {
    englishTitle: 'Shoujo Baishun Jima Side Story',
    japaneseTitle: '少女売春島 番外編',
    pages: 20,
    artists: ['other'],
    tags: [],
  };
  assert.equal(H.isPartSeriesCompilation(current, compilation), true);
  assert.equal(H.isPartSeriesCompilation(current, unrelated), false);
});

test('no-artist works with a group use Groups fallback', () => {
  const g = H.normalizeGallery({
    id: 11,
    title: {
      english: 'Test Group Work [Chinese]',
      japanese: 'テスト作品',
      pretty: 'Test Group Work',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: '' },
      { type: 'group', name: 'Suinose | Umour', slug: 'suinose-umour', id: 160242 },
    ],
    num_pages: 1,
  });
  const plan = H.buildPathPlan(g, 'doujinshi');
  assert.deepEqual(plain(plan.segments), [
    'Groups',
    'suinose-umour',
    'Test Group Work（テスト作品）',
  ]);
  assert.ok(plan.warnings.some((w) => /Groups\//.test(w.text)));

  const noSlug = H.normalizeGallery({
    id: 12,
    title: {
      english: 'Test Group Work [Chinese]',
      japanese: 'テスト作品',
      pretty: 'Test Group Work',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'group', name: 'Suinose | Umour' }],
    num_pages: 1,
  });
  assert.deepEqual(
    plain(H.buildPathPlan(noSlug, 'doujinshi').segments),
    ['Groups', 'suinose-umour', 'Test Group Work（テスト作品）'],
  );
});

test('Group identity matches by tag id and does not use search hints', () => {
  const current = {
    artists: [],
    tags: [{ id: 160242, type: 'group', name: 'suinose | umour', slug: 'suinose-umour' }],
    tagIds: [],
  };
  assert.equal(
    H.sharesGroup(current, { artists: [], tags: [], tagIds: [160242] }),
    true,
  );
  assert.equal(
    H.sharesGroup(current, { artists: [], tags: [], tagIds: [999999] }),
    false,
  );
  assert.equal(
    H.sharesGroup(current, {
      artists: [],
      tags: [{ id: 82191, type: 'group', name: 'suinose', slug: 'suinose' }],
      tagIds: [82191],
    }),
    false,
  );
});

test('ComicInfo.xml is escaped', () => {
  const g = H.normalizeGallery({
    id: 9,
    media_id: '999',
    title: { english: 'A & B <C>', japanese: 'あ & い', pretty: '' },
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'artist', name: 'A & B' }],
    num_pages: 1,
  });
  const xml = H.buildComicInfo(g, H.buildPathPlan(g));
  assert.match(xml, /<Title>A &amp; B &lt;C&gt;<\/Title>/);
  assert.match(xml, /<Writer>A &amp; B<\/Writer>/);
  assert.match(xml, /<PageCount>1<\/PageCount>/);
  assert.match(xml, /<Web>https:\/\/nhentai.net\/g\/9\/<\/Web>/);
});

test('official download payload detection', () => {
  const zip = new TextEncoder().encode('PK\x03\x04rest');
  const torrent = new TextEncoder().encode('d8:announce20:https://example.test');
  const html = new TextEncoder().encode('<!doctype html><html>Just a moment...</html>');

  assert.equal(H.isZipBytes(zip), true);
  assert.equal(H.isZipBytes(torrent), false);
  assert.equal(H.isTorrentBytes(torrent), true);
  assert.match(H.describeOfficialPayload(torrent), /\.torrent/);
  assert.match(H.describeOfficialPayload(html), /Cloudflare/);
});

test('ZipWriter produces a valid store-method archive', async () => {
  const chunks = [];
  const zip = new H.ZipWriter(async (chunk) => {
    chunks.push(Buffer.from(chunk));
  });
  await zip.add('ComicInfo.xml', new TextEncoder().encode('<ComicInfo/>'));
  const image = new Uint8Array(1024);
  for (let i = 0; i < image.length; i++) image[i] = i & 0xff;
  await zip.add('001.jpg', image);
  const result = await zip.finish();

  const buffer = Buffer.concat(chunks);
  assert.equal(buffer.length, result.size);
  assert.equal(buffer.readUInt32LE(0), 0x04034b50);
  assert.equal(buffer.readUInt32LE(buffer.length - 22), 0x06054b50);

  mkdirSync(join(here, 'out'), { recursive: true });
  writeFileSync(join(here, 'out', 'sample.zip'), buffer);
});

test('non-series titles keep their numbers in the title', () => {
  const room = H.normalizeGallery({
    id: 710,
    title: { english: 'Room 101', japanese: 'ルーム101', pretty: 'Room 101' },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: 'Artist A' },
      { type: 'language', name: 'english' },
    ],
    num_pages: 1,
  });
  const plan = H.buildPathPlan(room, 'Downloads');
  assert.equal(plan.partIndex, null);
  assert.equal(plan.fileName, 'Room 101 [English].zip');
  assert.equal(plan.segments[2], 'Room 101（ルーム101）');

  const threeGal = H.normalizeGallery({
    id: 711,
    title: { english: '3 Gal', japanese: '3ギャル', pretty: '3 Gal' },
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'language', name: 'english' }],
    num_pages: 1,
  });
  assert.equal(H.buildPathPlan(threeGal).partIndex, null);
});

test('generated filenames keep only language and uncensored tags', () => {
  const g = H.normalizeGallery({
    id: 720,
    title: {
      english: '[Author] Tag Cleanup 02 [Chinese] [汉化组] [Decensored] [Digital]',
      japanese: '[作者] タグ整理 2 [中国翻訳]',
      pretty: 'Tag Cleanup 2',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: 'Author' },
      { type: 'language', name: 'chinese' },
      { type: 'tag', name: 'uncensored', slug: 'uncensored' },
    ],
    num_pages: 1,
  });
  const plan = H.buildPathPlan(g, 'Downloads');
  assert.equal(plan.fileName, 'Tag Cleanup 02 [Chinese] [Uncensored].zip');
});

test('bilingual artist and group folders', () => {
  const artistGallery = H.normalizeGallery({
    id: 700,
    title: {
      english: '[Test Group (Test Artist)] Work',
      japanese: '[テストグループ (テスト作者)] 作品',
      pretty: 'Work',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: 'Test Artist' },
      { type: 'group', name: 'Test Group' },
      { type: 'language', name: 'japanese' },
    ],
    num_pages: 1,
  });
  const artistPlan = H.buildPathPlan(artistGallery, 'Downloads');
  assert.equal(artistPlan.segments[0], 'Artist');
  assert.equal(artistPlan.segments[1], 'test artist（テスト作者）');

  const groupGallery = H.normalizeGallery({
    id: 701,
    title: {
      english: '[Test Group (Test Artist)] Work',
      japanese: '[テストグループ (テスト作者)] 作品',
      pretty: 'Work',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'group', name: 'Test Group' },
      { type: 'language', name: 'japanese' },
    ],
    num_pages: 1,
  });
  const groupPlan = H.buildPathPlan(groupGallery, 'doujinshi');
  assert.equal(groupPlan.segments[0], 'Groups');
  assert.equal(groupPlan.segments[1], 'test-group（テストグループ）');
  assert.equal(groupPlan.segments[2], 'Work（作品）');
});

test('search and creator fallbacks clean decorated titles', () => {
  assert.equal(
    H.searchTitleBase('[とりぬき] 『NTR』清楚な爆乳生徒会長が秘密のバイト先で'),
    '清楚な爆乳生徒会長が秘密のバイト先で',
  );
  assert.equal(
    H.titleCreatorName('[Dai-kotetsu Dan (92M)] Sister Contrast', '', ''),
    'Dai-kotetsu Dan (92M)',
  );
  assert.equal(
    H.titleCreatorName('[92M] Sister Contrast', '', ''),
    '92M',
  );
  assert.equal(H.titleCreatorName('[AI Generated] Test', '', ''), '');

  const guessed = H.normalizeGallery({
    id: 501,
    title: { english: '[Dai-kotetsu Dan (92M)] Sister Contrast', japanese: '', pretty: '' },
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'language', name: 'english' }],
    num_pages: 1,
  });
  assert.equal(guessed.titleCreator, 'Dai-kotetsu Dan (92M)');

  const ai = H.normalizeGallery({
    id: 502,
    title: { english: '[AI Generated] Test', japanese: '', pretty: '' },
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'tag', name: 'ai generated', slug: 'ai-generated' }],
    num_pages: 1,
  });
  assert.equal(ai.titleCreator, undefined);
});

test('tag overlap and page tolerance support creator-less translations', () => {
  const a = {
    tags: [
      { type: 'tag', slug: 'big-breasts' },
      { type: 'tag', slug: 'netorare' },
      { type: 'tag', slug: 'sole-male' },
    ],
    pages: 41,
  };
  const b = {
    tags: [
      { type: 'tag', slug: 'big-breasts' },
      { type: 'tag', slug: 'netorare' },
      { type: 'tag', slug: 'stockings' },
    ],
    pages: 48,
  };
  assert.ok(H.tagOverlapScore(a, b) >= 0.5);
  assert.equal(H.pageCountClose(a, b), true);
  assert.equal(H.pageCountClose({ pages: 20 }, { pages: 80 }), false);
});

test('numbered series base groups variants without current numbering', () => {
  const current = {
    englishTitle: 'Sister Contrast Dekiai Onee-chan to Noumitsu Seikatsu',
    japaneseTitle: 'しすたーこんとらすと 溺愛お姉ちゃんと濃密性活',
    title: { pretty: 'Sister Contrast Dekiai Onee-chan to Noumitsu Seikatsu' },
  };
  const candidate = {
    englishTitle: 'Sister Contrast 2: Muttsuri Onee-chan to Henai Koubi',
    japaneseTitle: 'しすたーこんとらすと2 むっつりお姉ちゃんと偏愛交尾',
    title: { pretty: 'Sister Contrast 2' },
  };
  assert.equal(H.sharesNumberedSeriesBase(current, candidate), true);
  const yuinaCurrent = {
    englishTitle: 'Gal Yuina-chan to Ecchi 3 -Kataomoi no Kanojo ga Boku ni Sekimen!?-',
    japaneseTitle: 'ギャルゆいなちゃんとえっち3',
    title: { pretty: 'Gal Yuina-chan to Ecchi 3' },
  };
  assert.equal(
    H.sharesNumberedSeriesBase(yuinaCurrent, {
      englishTitle:
        'Ryou Kataomoi Gal wa Boku ni Dake Yokujou ga Tomaranai - Gal to Kotatsu de Benkyou Shitetara Ecchi na Koto o Shikakete kite Koufun ga Tomaranai- Gal Yuina-chan to Ecchi 7',
      japaneseTitle: 'ギャルゆいなちゃんとえっち 7',
      title: { pretty: 'Gal Yuina-chan to Ecchi 7' },
    }),
    true,
  );
  assert.equal(
    H.sharesNumberedSeriesBase(yuinaCurrent, {
      englishTitle: 'Gal Yuina-chan to Ecchi',
      japaneseTitle: 'ギャルゆいなちゃんとえっち',
      title: { pretty: 'Gal Yuina-chan to Ecchi' },
    }),
    true,
  );
  assert.equal(
    H.sharesNumberedSeriesBase(current, {
      englishTitle: 'Another Work 2',
      japaneseTitle: '',
      title: { pretty: 'Another Work 2' },
    }),
    false,
  );

  const buildCurrent = H.normalizeGallery({
    id: 630,
    title: { english: current.englishTitle, japanese: current.japaneseTitle, pretty: current.englishTitle },
    images: { pages: Array.from({ length: 67 }, () => ({ t: 'j' })) },
    tags: [{ type: 'artist', name: '92M' }],
    num_pages: 67,
  });
  const buildCandidate = H.normalizeGallery({
    id: 631,
    title: { english: candidate.englishTitle, japanese: candidate.japaneseTitle, pretty: candidate.englishTitle },
    images: { pages: Array.from({ length: 80 }, () => ({ t: 'j' })) },
    tags: [{ type: 'artist', name: '92M' }],
    num_pages: 80,
  });
  const result = H.buildNhentaiResult(
    buildCurrent,
    new Map([['631', { gallery: buildCandidate, source: 'search' }]]),
    '',
  );
  assert.equal(result.series.length, 1);
  assert.equal(result.series[0].id, 631);
});

test('compilation detection separates multi-work volumes', () => {
  const current = H.normalizeGallery({
    id: 620,
    title: { english: 'Sister Contrast 1', japanese: 'しすたーこんとらすと', pretty: 'Sister Contrast 1' },
    images: { pages: Array.from({ length: 67 }, () => ({ t: 'j' })) },
    tags: [{ type: 'artist', name: '92M' }],
    num_pages: 67,
  });
  const compilation = H.normalizeGallery({
    id: 621,
    title: {
      english: 'Sister Contrast 1 + Sister Contrast 2',
      japanese: 'しすたーこんとらすと 1+2',
      pretty: 'Sister Contrast 1 + Sister Contrast 2',
    },
    images: { pages: Array.from({ length: 150 }, () => ({ t: 'j' })) },
    tags: [{ type: 'artist', name: '92M' }],
    num_pages: 150,
  });
  const translation = H.normalizeGallery({
    id: 622,
    title: { english: 'Sister Contrast 1 (Chinese)', japanese: 'しすたーこんとらすと', pretty: 'Sister Contrast 1' },
    images: { pages: Array.from({ length: 69 }, () => ({ t: 'j' })) },
    tags: [
      { type: 'artist', name: '92M' },
      { type: 'language', name: 'chinese' },
    ],
    num_pages: 69,
  });
  assert.equal(H.isCompilationCandidate(current, compilation), true);
  assert.equal(H.isCompilationCandidate(current, translation), false);
});

test('compilation detection rejects other creators with similar titles', () => {
  const current = H.normalizeGallery({
    id: 666438,
    title: {
      english: '[Kakisoba] All Night Sex',
      japanese: '[かきそば] オールナイトセックス',
      pretty: 'All Night Sex',
    },
    images: { pages: Array.from({ length: 147 }, () => ({ t: 'j' })) },
    tags: [{ type: 'artist', name: 'kakisoba' }],
    num_pages: 147,
  });
  const otherCreator = H.normalizeGallery({
    id: 587004,
    title: {
      english:
        "[Daiki Fuun] That Won't Fit...! All Night Sex with the Biggest Cock Vol.1-5 [English] [Complete]",
      japanese: '',
      pretty: '',
    },
    images: { pages: Array.from({ length: 365 }, () => ({ t: 'j' })) },
    tags: [{ type: 'artist', name: 'fuun daiki' }],
    num_pages: 365,
  });
  const sameCreator = H.normalizeGallery({
    id: 900001,
    title: {
      english: '[Kakisoba] All Night Sex Vol.1-5 [English]',
      japanese: '',
      pretty: '',
    },
    images: { pages: Array.from({ length: 365 }, () => ({ t: 'j' })) },
    tags: [{ type: 'artist', name: 'kakisoba' }],
    num_pages: 365,
  });
  const unknownCreator = H.normalizeGallery({
    id: 900002,
    title: { english: 'All Night Sex Vol.1-5 [English]', japanese: '', pretty: '' },
    images: { pages: Array.from({ length: 365 }, () => ({ t: 'j' })) },
    num_pages: 365,
  });
  const unknownWrongTitle = H.normalizeGallery({
    id: 900003,
    title: {
      english: "That Won't Fit...! All Night Sex with the Biggest Cock Vol.1-5",
      japanese: '',
      pretty: '',
    },
    images: { pages: Array.from({ length: 365 }, () => ({ t: 'j' })) },
    num_pages: 365,
  });
  assert.equal(
    H.isCompilationCandidate(current, otherCreator),
    false,
    'different creator must not be a compilation',
  );
  assert.equal(H.isCompilationCandidate(current, sameCreator), true);
  assert.equal(H.isCompilationCandidate(current, unknownCreator), true);
  assert.equal(
    H.isCompilationCandidate(current, unknownWrongTitle),
    false,
    'title that only contains the current title mid-sentence is not a compilation',
  );
});

test('buildNhentaiResult de-duplicates candidates by gallery id', () => {
  const base = {
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'artist', name: 'Artist A' }],
    num_pages: 10,
  };
  const current = H.normalizeGallery({
    ...base,
    id: 610,
    title: { english: 'Test 1', japanese: 'テスト 1', pretty: 'Test 1' },
  });
  const translated = H.normalizeGallery({
    ...base,
    id: 611,
    title: { english: 'Test 1 (Chinese)', japanese: 'テスト 1', pretty: 'Test 1' },
    tags: [
      { type: 'artist', name: 'Artist A' },
      { type: 'language', name: 'chinese' },
    ],
  });
  const collected = new Map([
    ['610', { gallery: current, source: 'search' }],
    ['611a', { gallery: translated, source: 'search' }],
    ['611b', { gallery: translated, source: 'related' }],
  ]);
  const result = H.buildNhentaiResult(current, collected, '');
  assert.equal(result.translations.length, 1);
  assert.equal(result.translations[0].id, 611);
});

test('dirty translation titles are recognised as the same work', () => {
  const current = H.normalizeGallery({
    id: 657524,
    media_id: '3996640',
    title: {
      english:
        '[Beans Mame (Mochiji)] Mahou Shoujo ga Owaru Hi Kouhen: Zetsubou ni Oreru Kokoro [Digital]',
      japanese:
        '[ビーンズ豆 (モチヂ)] 魔法少女が終わる日 後編:絶望に折れる心 [DL版]',
      pretty: 'Mahou Shoujo ga Owaru Hi Kouhen: Zetsubou ni Oreru Kokoro',
    },
    images: { pages: Array.from({ length: 48 }, () => ({ t: 'j' })) },
    tags: [
      { type: 'artist', name: 'mochiji', slug: 'mochiji' },
      { type: 'group', name: 'beans mame', slug: 'beans-mame' },
      { type: 'language', name: 'japanese' },
    ],
    num_pages: 48,
  });
  const translated = H.normalizeGallery({
    id: 657927,
    media_id: '3996641',
    title: {
      english:
        '][Beans Mame (Mochiji)] Mahou Shoujo ga Owaru Hi Kouhen: Zetsubou ni Oreru Kokoro | 魔法少女的落幕之日~后篇：摧折于绝望的心~ [Chinese] [白杨汉化组] [Digital]',
      japanese:
        '[ビーンズ豆 (モチヂ)] 魔法少女が終わる日~後編:絶望に折れる心~ [中国翻訳] [DL版]',
      pretty:
        '][Beans Mame (Mochiji)] Mahou Shoujo ga Owaru Hi Kouhen: Zetsubou ni Oreru Kokoro | 魔法少女的落幕之日~后篇：摧折于绝望的心~',
    },
    images: { pages: Array.from({ length: 50 }, () => ({ t: 'j' })) },
    tags: [
      { type: 'artist', name: 'mochiji', slug: 'mochiji' },
      { type: 'group', name: 'beans mame', slug: 'beans-mame' },
      { type: 'language', name: 'chinese' },
    ],
    num_pages: 50,
  });
  // Same series name, different part: must stay out of "其他版本 / 翻译".
  const otherPart = H.normalizeGallery({
    id: 584902,
    media_id: '3900000',
    title: {
      english:
        "[Beans Mame (Mochiji)] Mahou Shoujo ga Owaru Hi ~Mushibamareru Nichijou~ | Magical girl's last day [English] [Digital]",
      japanese:
        '[ビーンズ豆 (モチヂ)] 魔法少女が終わる日 ~蝕まれる日常~ [英訳] [DL版]',
      pretty: 'Mahou Shoujo ga Owaru Hi ~Mushibamareru Nichijou~',
    },
    images: { pages: Array.from({ length: 37 }, () => ({ t: 'j' })) },
    tags: [
      { type: 'artist', name: 'mochiji', slug: 'mochiji' },
      { type: 'group', name: 'beans mame', slug: 'beans-mame' },
      { type: 'language', name: 'english' },
    ],
    num_pages: 37,
  });

  // The leading "][" junk is removed from display titles and core titles.
  assert.equal(
    H.stripLeadingTitleJunk('][Beans Mame (Mochiji)] Test'),
    '[Beans Mame (Mochiji)] Test',
  );
  assert.equal(translated.englishTitle.startsWith(']'), false);
  assert.equal(
    H.coreTitle(translated.englishTitle),
    'Mahou Shoujo ga Owaru Hi Kouhen',
  );

  // "~" wrappers, [中国翻訳] tags and punctuation width differences no longer
  // break the identity check.
  assert.equal(
    H.isSameWorkTitle(current.japaneseTitle, translated.japaneseTitle),
    true,
  );
  assert.equal(
    H.isSameWorkTitle(current.englishTitle, translated.englishTitle),
    true,
  );
  assert.equal(H.classifyGalleryRelation(current, translated, ''), 'translation');
  assert.equal(H.classifyGalleryRelation(translated, current, ''), 'translation');
  assert.equal(H.classifyGalleryRelation(current, otherPart, ''), 'related');

  const result = H.buildNhentaiResult(
    current,
    new Map([
      ['657927', { gallery: translated, source: 'search' }],
      ['584902', { gallery: otherPart, source: 'search' }],
    ]),
    '',
  );
  assert.deepEqual(plain(result.translations.map((item) => item.id)), [657927]);
  const otherPartBuckets = [...(result.series || []), ...(result.related || [])].map(
    (item) => String(item.id),
  );
  assert.ok(
    otherPartBuckets.includes('584902'),
    'different part is still listed (series or related), just not as a translation',
  );
  assert.ok(
    !(result.translations || []).some((item) => String(item.id) === '584902'),
    'different part is not a translation',
  );

  const plan = H.buildPathPlan(translated, 'Downloads', 'cbz');
  assert.ok(!plan.fileName.startsWith(']'), 'file name has no stray bracket');
  assert.ok(!plan.relPath.includes(']['), 'path has no stray bracket');
});

test('work identity never merges numbered series entries', () => {
  assert.equal(H.isSameWorkTitle('Sister Contrast', 'Sister Contrast 2'), false);
  assert.equal(H.isSameWorkTitle('テスト', 'テスト 2'), false);
  assert.equal(
    H.isSameWorkTitle('しすたーこんとらすと', 'しすたーこんとらすと2'),
    false,
  );
  assert.equal(H.isSameWorkTitle('Test 1', 'Test 1 (Chinese)'), true);
  assert.equal(
    H.isSameWorkTitle(
      '(C106) [MoNyaMoNya (Sera Shousa)] Sara ni RABBIT no NetsuChushou Taisaku',
      '(FF45) [MoNyaMoNya (Sera Shousa)] Sara ni RABBIT no NeCHUshou Taisaku',
    ),
    false,
  );
});

test('scan cache key follows the classifier algorithm hash', () => {
  assert.ok(
    !code.includes('__NHD_SCAN_ALGO__'),
    'build must replace the scan cache algo token',
  );
  assert.match(code, /const SCAN_CACHE_ALGO = '[0-9a-f]{8}';/);
});

test('library duplicate detection reads ComicInfo from existing CBZ', async () => {
  const gallery = H.normalizeGallery({
    id: 730,
    media_id: '730000',
    title: {
      english: 'Library Dupe Test 02',
      japanese: 'ライブラリ重複テスト 2',
      pretty: 'Library Dupe Test 02',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: 'Artist A' },
      { type: 'language', name: 'chinese' },
    ],
    num_pages: 1,
  });
  const plan = H.buildPathPlan(gallery, 'Downloads');
  const xml = H.buildComicInfo(gallery, plan);

  const chunks = [];
  const zip = new H.ZipWriter(async (chunk) => {
    chunks.push(Buffer.from(chunk));
  });
  await zip.add('ComicInfo.xml', new TextEncoder().encode(xml));
  await zip.add('001.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
  await zip.finish();
  const bytes = new Uint8Array(Buffer.concat(chunks));

  const info = await H.readComicInfoFromZipBytes(bytes);
  assert.ok(info, 'ComicInfo.xml parsed from archive bytes');
  assert.equal(info.web, 'https://nhentai.net/g/730/');
  assert.equal(info.language, 'zh');
  assert.equal(info.series, plan.seriesBase);

  const expected = H.parseComicInfoFields(xml);
  assert.equal(H.comicInfoMatchesGallery(info, gallery, expected), true);
  // 同一系列/编号/语言但缺少 Web 字段时，仍判为同一作品
  assert.equal(
    H.comicInfoMatchesGallery({ ...info, web: '' }, gallery, expected),
    true,
  );

  const otherGallery = H.normalizeGallery({
    id: 731,
    media_id: '731000',
    title: {
      english: 'Another Work 05',
      japanese: '別作品 5',
      pretty: 'Another Work 05',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: 'Artist B' },
      { type: 'language', name: 'chinese' },
    ],
    num_pages: 1,
  });
  const otherPlan = H.buildPathPlan(otherGallery, 'Downloads');
  assert.equal(
    H.comicInfoMatchesGallery(
      info,
      otherGallery,
      H.parseComicInfoFields(H.buildComicInfo(otherGallery, otherPlan)),
    ),
    false,
  );

  // 非 ZIP / 无 ComicInfo 的数据不能误报
  assert.equal(await H.readComicInfoFromZipBytes(new Uint8Array([1, 2, 3])), null);
});

test('download rate-limit retry honours 429 and Retry-After', async () => {
  assert.equal(H.parseRetryAfterMs('Retry-After: 7'), 7000);
  assert.equal(H.parseRetryAfterMs({ get: () => '12' }), 12000);
  assert.equal(H.parseRetryAfterMs(''), 0);
  assert.equal(H.parseRetryAfterMs(undefined), 0);
  assert.equal(H.parseRetryAfterMs('Retry-After: 99999'), 5 * 60 * 1000);

  const dateHeader = `Retry-After: ${new Date(Date.now() + 5000).toUTCString()}`;
  const dateDelay = H.parseRetryAfterMs(dateHeader);
  assert.ok(dateDelay > 3000 && dateDelay <= 5000, `date delay ${dateDelay}`);

  const base = H.rateLimitDelayMs(0);
  assert.ok(base >= 1000 && base <= 1400, `first backoff ${base}`);
  const second = H.rateLimitDelayMs(1);
  assert.ok(second >= 2000 && second <= 2400, `second backoff ${second}`);
  assert.equal(H.rateLimitDelayMs(0, 8000), 8000);
  assert.ok(H.rateLimitDelayMs(20) <= 5 * 60 * 1000);

  const waits = [];
  let calls = 0;
  const result = await H.withRateLimitRetry(
    async () => {
      calls += 1;
      if (calls < 3) {
        const error = new Error('HTTP 429');
        error.status = 429;
        throw error;
      }
      return 'ok';
    },
    { sleep: async (ms) => waits.push(ms), onWait: () => {} },
  );
  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  assert.equal(waits.length, 2);

  await assert.rejects(
    H.withRateLimitRetry(
      async () => {
        throw new Error('boom');
      },
      { sleep: async () => {}, onWait: () => {} },
    ),
    /boom/,
  );

  await assert.rejects(
    H.withRateLimitRetry(
      async () => {
        const error = new Error('HTTP 429');
        error.status = 429;
        throw error;
      },
      { sleep: async () => {}, onWait: () => {}, maxAttempts: 2 },
    ),
    /429/,
  );

  // Retry-After on the error wins over the exponential default.
  const hinted = [];
  await H.withRateLimitRetry(
    async () => {
      const error = new Error('HTTP 429');
      error.status = 429;
      error.retryAfterMs = 6000;
      throw error;
    },
    { sleep: async (ms) => hinted.push(ms), onWait: () => {}, maxAttempts: 2 },
  ).catch(() => {});
  assert.equal(hinted[0], 6000);
});

test('persistent library index records, serialises and prunes entries', () => {
  const gallery = H.normalizeGallery({
    id: 740,
    title: { english: 'Index Test 01', japanese: '', pretty: 'Index Test 01' },
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'language', name: 'chinese' }],
    num_pages: 1,
  });
  const plan = H.buildPathPlan(gallery, 'Downloads');
  const index = new Map();
  const entry = H.recordLibraryEntry(index, gallery, plan, {
    series: 'Index Test',
    number: '1',
    language: 'zh',
  });
  assert.ok(entry);
  assert.equal(entry.key, 'nhentai:740');
  assert.equal(entry.relPath, plan.relPath);
  assert.equal(entry.language, 'zh');
  assert.equal(H.libraryIndexEntryFor(index, gallery).fileName, plan.fileName);

  const restored = H.deserializeLibraryIndex(H.serializeLibraryIndex(index));
  assert.equal(restored.size, 1);
  assert.equal(H.libraryIndexEntryFor(restored, gallery).relPath, plan.relPath);

  assert.equal(H.deserializeLibraryIndex('not json').size, 0);
  assert.equal(H.deserializeLibraryIndex('{"entries":[{"key":"","relPath":""}]}').size, 0);
  assert.equal(H.deserializeLibraryIndex('').size, 0);

  // Keys are scoped by source: the same numeric id from another source differs.
  assert.notEqual(
    H.libraryIndexEntryKey({ id: 740, source: 'hanimeone' }),
    H.libraryIndexEntryKey(gallery),
  );

  const big = new Map();
  for (let i = 0; i < H.LIBRARY_INDEX_MAX + 3; i += 1) {
    H.recordLibraryEntry(
      big,
      { id: i, source: 'nhentai' },
      { relPath: `a/${i}.cbz`, fileName: `${i}.cbz` },
      {},
    );
  }
  assert.equal(big.size, H.LIBRARY_INDEX_MAX);
  assert.equal(big.has('nhentai:0'), false);
  assert.equal(big.has(`nhentai:${H.LIBRARY_INDEX_MAX + 2}`), true);
});

test('library index verifies the recorded archive is still on disk', async () => {
  const fileHandle = { name: 'work.cbz' };
  const seriesDir = {
    async getFileHandle(name) {
      if (name === 'work.cbz') return fileHandle;
      const error = new Error('missing');
      error.name = 'NotFoundError';
      throw error;
    },
  };
  const root = {
    async getDirectoryHandle(name) {
      if (name === 'Artist') return seriesDir;
      const error = new Error('missing');
      error.name = 'NotFoundError';
      throw error;
    },
  };

  assert.equal(
    await H.libraryEntryFileExists(root, { relPath: 'Artist/work.cbz' }),
    true,
  );
  assert.equal(
    await H.libraryEntryFileExists(root, { relPath: 'Artist/gone.cbz' }),
    false,
  );
  assert.equal(await H.libraryEntryFileExists(root, { relPath: '' }), false);
  assert.equal(await H.libraryEntryFileExists(null, { relPath: 'Artist/work.cbz' }), false);
});

test('download format resolver mirrors source rules', () => {
  assert.equal(H.resolveDownloadFormat({ source: 'nhentai' }, 'nhentai', 'cbz'), 'cbz');
  assert.equal(H.resolveDownloadFormat({ source: 'nhentai' }, 'nhentai', 'zip'), 'zip');
  // Cross-source nhentai works always download as local CBZ.
  assert.equal(H.resolveDownloadFormat({ source: 'nhentai' }, 'hanimeone', 'zip'), 'cbz');
  // Non-nhentai sources follow the preferred format.
  assert.equal(H.resolveDownloadFormat({ source: 'hanimeone' }, 'nhentai', 'zip'), 'zip');
  assert.equal(H.resolveDownloadFormat({ source: 'zeri' }, 'zeri', 'zip'), 'zip');
  assert.equal(H.resolveDownloadFormat({ source: 'hentaizap' }, 'hentaizap', 'cbz'), 'cbz');
});

test('download queue helpers order, cancel and prune tasks', () => {
  const queue = [];
  const first = H.createQueueTask({ id: 1, source: 'nhentai' }, 'cbz');
  const second = H.createQueueTask({ id: 2, source: 'zeri' }, 'zip');
  assert.equal(H.pendingQueueCount(queue), 0);
  assert.equal(H.enqueueQueueTask(queue, first), true);
  assert.equal(H.enqueueQueueTask(queue, second), true);
  assert.equal(H.pendingQueueCount(queue), 2);
  assert.equal(H.nextQueueTask(queue), first);

  first.status = 'running';
  assert.equal(H.nextQueueTask(queue), second);
  assert.equal(H.cancelQueueTasks(queue), 1);
  assert.equal(second.status, 'cancelled');
  assert.equal(H.nextQueueTask(queue), null);

  const finished = [];
  for (let i = 0; i < 25; i += 1) {
    const task = H.createQueueTask({ id: 100 + i, source: 'nhentai' }, 'cbz');
    task.status = 'done';
    task.finishedAt = i;
    finished.push(task);
  }
  H.pruneQueueTasks(finished, 10);
  assert.equal(finished.length, 10);
  assert.equal(finished[0].finishedAt, 15);
  assert.equal(finished[9].finishedAt, 24);

  const overflow = [];
  for (let i = 0; i < H.DOWNLOAD_QUEUE_MAX + 1; i += 1) {
    H.enqueueQueueTask(overflow, H.createQueueTask({ id: 200 + i, source: 'nhentai' }, 'cbz'));
  }
  assert.equal(overflow.length, H.DOWNLOAD_QUEUE_MAX);
});

function fakeLibraryDir(name, { dirs = [], files = [] } = {}) {
  const dirMap = new Map(dirs.map((dir) => [dir.name, dir]));
  const fileMap = new Map(files.map((file) => [file.name, file]));
  const notFound = () => {
    const error = new Error('missing');
    error.name = 'NotFoundError';
    return error;
  };
  return {
    kind: 'directory',
    name,
    async getDirectoryHandle(childName) {
      const hit = dirMap.get(childName);
      if (hit) return hit;
      throw notFound();
    },
    async *entries() {
      for (const [childName, child] of dirMap) yield [childName, child];
      for (const [childName, child] of fileMap) yield [childName, child];
    },
  };
}

function fakeLibraryFile(name, bytes) {
  const file = new File([bytes], name);
  return {
    kind: 'file',
    name,
    async getFile() {
      return file;
    },
  };
}

async function makeLibraryZip(gallery, plan) {
  const chunks = [];
  const zip = new H.ZipWriter(async (chunk) => {
    chunks.push(Buffer.from(chunk));
  });
  await zip.add('ComicInfo.xml', new TextEncoder().encode(H.buildComicInfo(gallery, plan)));
  await zip.add('001.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9]));
  await zip.finish();
  return new Uint8Array(Buffer.concat(chunks));
}

test('library duplicate scan crosses sibling series folders', async () => {
  const gallery = H.normalizeGallery({
    id: 750,
    media_id: '750000',
    title: {
      english: 'Cross Dir Test 01',
      japanese: 'クロスディレクトリ 1',
      pretty: 'Cross Dir Test 01',
    },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: 'Artist A' },
      { type: 'language', name: 'chinese' },
    ],
    num_pages: 1,
  });
  const plan = H.buildPathPlan(gallery, 'Downloads');
  // RelPath should be Artist/artist a/Cross Dir Test 01 01 [Chinese].cbz style.
  const bytes = await makeLibraryZip(gallery, plan);
  const oldFile = fakeLibraryFile('old-name.cbz', bytes);
  const oldDir = fakeLibraryDir('Old Series', { files: [oldFile] });
  const artistDir = fakeLibraryDir('artist a', { dirs: [oldDir] });
  const artistRoot = fakeLibraryDir('Artist', { dirs: [artistDir] });
  const root = fakeLibraryDir('Downloads', { dirs: [artistRoot] });

  const candidates = await H.collectDuplicateCandidateDirs(root, plan);
  const bases = plain(candidates.map((candidate) => candidate.base)).sort();
  assert.deepEqual(bases, ['Artist/artist a/Old Series']);

  const match = await H.findLibraryDuplicate(root, gallery, plan);
  assert.ok(match, 'duplicate found in sibling series folder');
  assert.equal(match.relPath, 'Artist/artist a/Old Series/old-name.cbz');
  assert.equal(match.reason, 'web');
});

test('library index matches by work URL as well as by source id', () => {
  const index = new Map();
  const gallery = H.normalizeGallery({
    id: 751,
    title: { english: 'Web Match', japanese: '', pretty: 'Web Match' },
    images: { pages: [{ t: 'j' }] },
    tags: [{ type: 'language', name: 'chinese' }],
    num_pages: 1,
  });
  const plan = H.buildPathPlan(gallery, 'Downloads');
  H.recordLibraryEntry(index, gallery, plan, { series: 'Web Match', language: 'zh' });
  const byUrl = { url: 'https://nhentai.net/g/751/' };
  const otherId = { id: 999, url: 'https://nhentai.net/g/751/' };
  assert.equal(H.libraryIndexWebMatch(index, byUrl).id, 751);
  assert.equal(H.libraryIndexWebMatch(index, otherId).id, 751);
  assert.equal(
    H.libraryIndexWebMatch(index, { id: 752, url: 'https://nhentai.net/g/752/' }),
    null,
  );
});

test('ComicInfo can be read from a file handle without loading the archive', async () => {
  const gallery = H.normalizeGallery({
    id: 753,
    media_id: '753000',
    title: { english: 'Handle Reader 01', japanese: 'ハンドル 1', pretty: 'Handle Reader 01' },
    images: { pages: [{ t: 'j' }] },
    tags: [
      { type: 'artist', name: 'Artist A' },
      { type: 'language', name: 'chinese' },
    ],
    num_pages: 1,
  });
  const plan = H.buildPathPlan(gallery, 'Downloads');
  const bytes = await makeLibraryZip(gallery, plan);
  const info = await H.readComicInfoFromFileHandle(fakeLibraryFile('a.cbz', bytes));
  assert.ok(info);
  assert.equal(info.web, 'https://nhentai.net/g/753/');
  assert.equal(info.language, 'zh');
  assert.equal(await H.readComicInfoFromFileHandle(fakeLibraryFile('bad.cbz', new Uint8Array([1, 2, 3]))), null);
  assert.equal(await H.readComicInfoFromFileHandle(null), null);
});

test('copy file names avoid overwriting existing archives', async () => {
  assert.equal(H.uniqueFileName('Work.cbz', 2), 'Work (2).cbz');
  assert.equal(H.uniqueFileName('Work (2).cbz', 3), 'Work (3).cbz');
  assert.equal(H.uniqueFileName('Work', 2), 'Work (2)');
  assert.equal(H.uniqueFileName('', 2), 'gallery (2)');

  const existing = new Set(['Work.cbz', 'Work (2).cbz', 'Work (4).cbz']);
  const dir = {
    async getFileHandle(name) {
      if (existing.has(name)) return { name };
      const error = new Error('missing');
      error.name = 'NotFoundError';
      throw error;
    },
  };
  assert.equal(await H.findAvailableFileName(dir, 'Work.cbz'), 'Work (3).cbz');

  const emptyDir = {
    async getFileHandle() {
      const error = new Error('missing');
      error.name = 'NotFoundError';
      throw error;
    },
  };
  assert.equal(await H.findAvailableFileName(emptyDir, 'New.cbz'), 'New (2).cbz');
});

function makeMemoryLibraryRoot() {
  class MemoryFile {
    constructor(name) {
      this.name = name;
      this.kind = 'file';
      this.bytes = Buffer.alloc(0);
      this.textValue = '';
    }
    async getFile() {
      const data = this.bytes;
      const textValue = this.textValue;
      return {
        size: data.length,
        async text() {
          return textValue;
        },
        async arrayBuffer() {
          return data.buffer.slice(data.byteOffset, data.byteOffset + data.length);
        },
      };
    }
    async createWritable() {
      const file = this;
      return {
        async write(chunk) {
          if (typeof chunk === 'string') {
            file.textValue = chunk;
            file.bytes = Buffer.from(chunk, 'utf8');
          } else {
            const view = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
            file.bytes = Buffer.from(view);
            file.textValue = Buffer.from(view).toString('utf8');
          }
        },
        async close() {},
        async abort() {},
      };
    }
  }
  class MemoryDir {
    constructor(name) {
      this.name = name;
      this.kind = 'directory';
      this.dirs = new Map();
      this.files = new Map();
    }
    async getDirectoryHandle(name, options = {}) {
      if (this.dirs.has(name)) return this.dirs.get(name);
      if (!options.create) throw notFound(name);
      const dir = new MemoryDir(name);
      this.dirs.set(name, dir);
      return dir;
    }
    async getFileHandle(name, options = {}) {
      if (this.files.has(name)) return this.files.get(name);
      if (!options.create) throw notFound(name);
      const file = new MemoryFile(name);
      this.files.set(name, file);
      return file;
    }
    async removeEntry(name, options = {}) {
      if (this.dirs.delete(name) || this.files.delete(name)) return;
      throw notFound(name);
    }
    async *entries() {
      for (const [name, dir] of this.dirs) yield [name, dir];
      for (const [name, file] of this.files) yield [name, file];
    }
  }
  const notFound = (name) => {
    const error = new Error(`${name} not found`);
    error.name = 'NotFoundError';
    return error;
  };
  return new MemoryDir('root');
}

test('resume cache tracks pages and validates compatibility', async () => {
  const root = makeMemoryLibraryRoot();
  const gallery = H.normalizeGallery({
    id: 760,
    media_id: '760000',
    title: { english: 'Resume Test 01', japanese: 'レジューム 1', pretty: 'Resume Test 01' },
    images: { pages: [{ t: 'j' }, { t: 'p' }] },
    tags: [{ type: 'language', name: 'chinese' }],
    num_pages: 2,
  });
  const plan = H.buildPathPlan(gallery, 'Downloads');

  assert.equal(H.isResumableDownload({ format: 'cbz', source: 'nhentai' }), true);
  assert.equal(H.isResumableDownload({ format: 'zip', source: 'nhentai' }), false);
  assert.equal(H.isResumableDownload({ format: 'zip', source: 'zeri' }), true);

  const created = await H.saveResumeTask(root, gallery, plan);
  assert.ok(created, 'resume task created');
  await H.writeResumePage(created.dir, 0, 'jpg', new Uint8Array([1, 2, 3]));
  await H.writeResumePage(created.dir, 1, 'png', new Uint8Array([4, 5, 6, 7]));

  const loaded = await H.loadResumeState(root, gallery);
  assert.ok(loaded);
  assert.equal(loaded.pages.size, 2);
  assert.equal(H.resumeStateCompatible(loaded.state, gallery, plan), true);
  assert.equal(
    H.resumeStateCompatible(loaded.state, gallery, { ...plan, fileName: 'other.cbz' }),
    false,
  );
  const changedGallery = H.normalizeGallery({
    id: 760,
    media_id: '760000',
    title: { english: 'Resume Test 01', japanese: 'レジューム 1', pretty: 'Resume Test 01' },
    images: { pages: [{ t: 'j' }, { t: 'p' }, { t: 'j' }] },
    tags: [{ type: 'language', name: 'chinese' }],
    num_pages: 3,
  });
  assert.equal(
    H.resumeStateCompatible(
      loaded.state,
      changedGallery,
      H.buildPathPlan(changedGallery, 'Downloads'),
    ),
    false,
  );

  const info = await H.inspectResumeProgress(root, gallery, plan);
  assert.deepEqual(plain(info), { done: 2, total: 2, resumable: true });

  const prepared = await H.prepareResumeDownload(root, gallery, plan);
  assert.equal(prepared.resumed, true);
  assert.equal(prepared.pages.size, 2);

  await H.clearResumeTask(root, gallery);
  assert.equal(await H.loadResumeState(root, gallery), null);

  const stale = await H.saveResumeTask(root, gallery, plan);
  assert.ok(stale);
  const removed = await H.cleanupStaleResumeTasks(
    root,
    Date.now() + H.RESUME_MAX_AGE_MS + 1000,
  );
  assert.equal(removed, 1);
});

test('writeCbz resumes after an interrupted local download', async () => {
  const root = makeMemoryLibraryRoot();
  H.APP.rootHandle = root;
  const gallery = H.normalizeGallery({
    id: 761,
    media_id: '761000',
    title: {
      english: 'Resume Integration 01',
      japanese: 'レジューム統合 1',
      pretty: 'Resume Integration 01',
    },
    images: { pages: [{ t: 'j' }, { t: 'j' }, { t: 'j' }] },
    pageUrls: [
      'https://i.nhentai.net/galleries/761000/1.jpg',
      'https://i.nhentai.net/galleries/761000/2.jpg',
      'https://i.nhentai.net/galleries/761000/3.jpg',
    ],
    tags: [{ type: 'language', name: 'chinese' }],
    num_pages: 3,
  });
  const plan = H.buildPathPlan(gallery, 'Downloads');
  let targetDir = root;
  for (const segment of plan.segments) {
    targetDir = await targetDir.getDirectoryHandle(segment, { create: true });
  }

  const calls = [];
  let failOnce = true;
  sandbox.GM_xmlhttpRequest = (options) => {
    const url = String(options.url || '');
    calls.push(url);
    if (failOnce && /\/3\.jpg$/.test(url)) {
      failOnce = false;
      setTimeout(() => options.onerror && options.onerror(), 0);
      return;
    }
    const image = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
    setTimeout(
      () =>
        options.onload &&
        options.onload({ status: 200, response: image.buffer, responseHeaders: '' }),
      0,
    );
  };

  const makeCtrl = () => ({ cancelled: false, aborts: new Set(), writer: null });
  const progress = [];

  let interrupted = false;
  try {
    await H.writeCbz(gallery, plan, targetDir, makeCtrl(), (value) => progress.push(value));
  } catch (error) {
    interrupted = true;
  }
  assert.equal(interrupted, true, 'first attempt was interrupted');
  const cached = await H.loadResumeState(root, gallery);
  assert.ok(cached);
  assert.equal(cached.pages.size, 2, 'finished pages stay in the resume cache');

  calls.length = 0;
  const result = await H.writeCbz(gallery, plan, targetDir, makeCtrl(), (value) =>
    progress.push(value),
  );
  assert.ok(result.size > 0, 'resumed download produced an archive');
  const fetched = calls.map((url) => (/\/\d+\.jpg$/.exec(url) || [])[0]).filter(Boolean);
  assert.deepEqual(fetched, ['/3.jpg'], 'only the missing page is fetched on resume');
  assert.equal(await H.loadResumeState(root, gallery), null, 'cache cleared after success');
  const savedFile = targetDir.files.get(plan.fileName);
  assert.ok(savedFile && savedFile.bytes.length > 0);
  assert.equal(savedFile.bytes.subarray(0, 2).toString('hex'), '504b', 'final file is a ZIP');
});

test('work keys are derived from ComicInfo Web URLs', () => {
  assert.deepEqual(plain(H.workKeyFromWebUrl('https://nhentai.net/g/657524/')), {
    source: 'nhentai',
    id: 657524,
  });
  assert.deepEqual(plain(H.workKeyFromWebUrl('https://hanimeone.me/comic/123')), {
    source: 'hanimeone',
    id: 123,
  });
  assert.deepEqual(plain(H.workKeyFromWebUrl('https://hentaizap.com/gallery/456/')), {
    source: 'hentaizap',
    id: 456,
  });
  assert.deepEqual(plain(H.workKeyFromWebUrl('https://zeri-m.monster/comic/789')), {
    source: 'zeri',
    id: 789,
  });
  assert.equal(H.workKeyFromWebUrl(''), null);
  assert.equal(H.workKeyFromWebUrl('https://example.com/g/1/'), null);
  assert.equal(H.workKeyFromWebUrl('not a url'), null);
});

test('library index can be rebuilt from the download root', async () => {
  const root = makeMemoryLibraryRoot();
  const makeGallery = (id, title) =>
    H.normalizeGallery({
      id,
      media_id: `${id}000`,
      title: { english: title, japanese: 'リビルド 1', pretty: title },
      images: { pages: [{ t: 'j' }] },
      tags: [
        { type: 'artist', name: 'Artist A' },
        { type: 'language', name: 'chinese' },
      ],
      num_pages: 1,
    });
  const galleryA = makeGallery(770, 'Rebuild Test A');
  const galleryB = makeGallery(771, 'Rebuild Test B');
  const zipA = await makeLibraryZip(galleryA, H.buildPathPlan(galleryA, 'Downloads'));
  const zipB = await makeLibraryZip(galleryB, H.buildPathPlan(galleryB, 'Downloads'));

  const artistDir = await root.getDirectoryHandle('Artist', { create: true });
  const artistSubDir = await artistDir.getDirectoryHandle('artist a', { create: true });
  const fileA = await artistSubDir.getFileHandle('old-name.cbz', { create: true });
  const writeA = await fileA.createWritable();
  await writeA.write(zipA);
  await writeA.close();

  const othersDir = await root.getDirectoryHandle('Others', { create: true });
  const fileB = await othersDir.getFileHandle('b.cbz', { create: true });
  const writeB = await fileB.createWritable();
  await writeB.write(zipB);
  await writeB.close();

  const notes = await othersDir.getFileHandle('notes.txt', { create: true });
  const writeNotes = await notes.createWritable();
  await writeNotes.write('not an archive');
  await writeNotes.close();

  const broken = await othersDir.getFileHandle('broken.cbz', { create: true });
  const writeBroken = await broken.createWritable();
  await writeBroken.write(new Uint8Array([1, 2, 3, 4]));
  await writeBroken.close();

  // The resume cache directory must not be indexed.
  const resumeDir = await root.getDirectoryHandle('.nhd-resume', { create: true });
  const resumeKeyDir = await resumeDir.getDirectoryHandle('nhentai-770', { create: true });
  const hidden = await resumeKeyDir.getFileHandle('hidden.cbz', { create: true });
  const writeHidden = await hidden.createWritable();
  await writeHidden.write(zipA);
  await writeHidden.close();

  const index = new Map();
  const result = await H.rebuildLibraryIndex(root, { index, persist: false });
  assert.equal(result.files, 3, 'only archives outside the resume cache are scanned');
  assert.equal(result.entries, 2, 'two valid archives indexed');
  assert.equal(result.skipped, 1, 'broken archive skipped');
  assert.ok(index.has('nhentai:770'));
  assert.ok(index.has('nhentai:771'));
  const entry = index.get('nhentai:770');
  assert.equal(entry.relPath, 'Artist/artist a/old-name.cbz');
  assert.equal(entry.web, 'https://nhentai.net/g/770');
  assert.equal(entry.language, 'zh');
  assert.ok(H.LIBRARY_REBUILD_MAX_FILES >= 1000);
});

test('lightweight candidates are detected for honest UI and hydration', () => {
  const bare = {
    source: 'nhentai',
    id: 1,
    englishTitle: 'Bare',
    artists: [],
    tags: [],
    languages: ['unknown'],
  };
  assert.equal(H.candidateNeedsHydration(bare), true);
  assert.equal(H.candidateNeedsHydration({ ...bare, artists: ['takeyuu'] }), false);
  assert.equal(
    H.candidateNeedsHydration({ ...bare, tags: [{ type: 'group', name: 'nekonokone' }] }),
    false,
  );
  assert.equal(H.candidateNeedsHydration({ ...bare, source: 'hanimeone' }), false);

  const result = {
    translations: [bare, { ...bare, id: 2, artists: ['takeyuu'] }],
    highRelated: [bare],
    sameAuthor: [{ ...bare, id: 3 }],
  };
  assert.deepEqual(plain(H.lightweightCandidateIds(result)), ['1', '3']);
});

test('payload work keys and sequence numbers separate works', () => {
  assert.equal(H.galleryWorkKey({ source: 'nhentai', id: 770 }), 'nhentai:770');
  assert.equal(H.galleryWorkKey({ source: 'hanimeone', id: '12' }), 'hanimeone:12');
  assert.equal(H.galleryWorkKey({}), 'nhentai:0');
  const first = H.nextScanPayloadSeq();
  const second = H.nextScanPayloadSeq();
  assert.ok(second > first, 'payload sequence must increase');
});

test('empty nhentai search means "no results", not an error', async () => {
  let legacyCalls = 0;
  const empty = await H.searchGalleries('COMIC Kairakuten BEAST 2026-06', {
    apiV2: async () => [],
    apiLegacy: async () => {
      legacyCalls += 1;
      return [];
    },
  });
  assert.deepEqual(plain(empty), []);
  assert.equal(legacyCalls, 0, 'legacy endpoint must not run when v2 is empty');

  const fallback = await H.searchGalleries('anything', {
    apiV2: async () => {
      throw Object.assign(new Error('boom'), { status: 500 });
    },
    apiLegacy: async () => [{ id: 1, num_pages: 5 }],
  });
  assert.equal(plain(fallback).length, 1, 'legacy is still used when v2 fails');

  await assert.rejects(
    H.searchGalleries('anything', {
      apiV2: async () => {
        throw new Error('Failed to fetch');
      },
      apiLegacy: async () => {
        throw Object.assign(new Error('HTTP 403'), { status: 403 });
      },
    }),
    (error) => /Failed to fetch/.test(error.message) && error.status === 403,
  );
});

test('magazine search errors are classified for retry', () => {
  const blocked = Object.assign(new Error('HTTP 403'), { status: 403 });
  assert.equal(H.magazineSearchRetryable(blocked), true);
  assert.match(H.magazineSearchErrorText(blocked), /拦截|可稍后重试/);
  const timedOut = new Error('请求超时');
  assert.equal(H.magazineSearchRetryable(timedOut), true);
  const boom = new Error('boom');
  assert.equal(H.magazineSearchRetryable(boom), false);
  assert.equal(H.magazineSearchErrorText(boom), 'boom');
});

test('hentaizap gallery links normalize to ids', () => {
  assert.deepEqual(plain(H.hentaiZapGalleryUrl('https://hentaizap.com/gallery/1607922/')), {
    id: '1607922',
    url: 'https://hentaizap.com/gallery/1607922/',
  });
  assert.deepEqual(plain(H.hentaiZapGalleryUrl('1607922')), {
    id: '1607922',
    url: 'https://hentaizap.com/gallery/1607922/',
  });
  assert.throws(() => H.hentaiZapGalleryUrl('not a link'), /不是有效的 HentaiZap/);
  assert.throws(() => H.hentaiZapGalleryUrl(''), /请输入 HentaiZap/);
});

test('japanese titles build AND keyword queries', () => {
  const short = plain(H.japaneseKeywordQueries('11月のティアドロップ'));
  assert.equal(short.andQuery, '11月 ティアドロップ');
  assert.equal(short.longest, 'ティアドロップ');

  const long = plain(
    H.japaneseKeywordQueries('[つかこ] 人間嫌いの女の子が中出しを受け入れるまで♥'),
  );
  assert.equal(long.andQuery, '人間嫌い 中出し 受け入れるまで');
  assert.equal(long.longest, '受け入れるまで');

  assert.equal(H.japaneseKeywordQueries('11月'), null);
  assert.equal(H.japaneseKeywordQueries('ティアドロップ'), null);
});

test('hydration stats separate missing creator, unlabeled author, missing tags', () => {
  const bare = {
    source: 'nhentai',
    englishTitle: 'A',
    artists: [],
    tags: [],
    languages: ['unknown'],
  };
  const result = {
    translations: [
      { ...bare, id: 1 },
      { ...bare, id: 2, tags: [{ type: 'tag', name: 'x' }], languages: ['japanese'] },
      { ...bare, id: 3, artists: ['a'], tags: [{ type: 'tag', name: 'x' }] },
      { ...bare, id: 4, artists: ['a'], tags: [{ type: 'tag', name: 'x' }], languages: ['japanese'] },
    ],
  };
  assert.deepEqual(plain(H.hydrationCardStats(result)), {
    missing: 1,
    unlabeled: 1,
    missingTags: 1,
  });
  assert.equal(H.candidateUnlabeledAuthor(result.translations[1]), true);
  assert.equal(H.candidateNeedsHydration(result.translations[1]), false);
});

test('candidates without detail tags need hydration even with an artist', () => {
  const g = {
    source: 'nhentai',
    id: 1,
    englishTitle: 'A',
    artists: ['takeyuu'],
    tags: [],
    languages: ['unknown'],
  };
  assert.equal(H.candidateNeedsDetails(g), true);
  assert.equal(H.candidateNeedsDetails({ ...g, tags: [{ type: 'tag', name: 't' }] }), false);
  assert.equal(H.candidateNeedsDetails({ ...g, source: 'hanimeone' }), false);
  assert.equal(H.candidateNeedsDetails(null), false);
});

test('sharesArtist splits alias lists like "A | B"', () => {
  assert.equal(
    H.sharesArtist(
      { artists: ['indo curry | in-ka of the dead'] },
      { artists: ['in-ka of the dead'] },
    ),
    true,
  );
  assert.equal(H.sharesArtist({ artists: ['a | b'] }, { artists: ['b'] }), true);
  assert.equal(H.sharesArtist({ artists: ['a'] }, { artists: ['b'] }), false);
});

test('artist alias helpers split and dedupe names', () => {
  assert.deepEqual(plain(H.artistAliases('indo curry | in-ka of the dead')), [
    'indo curry',
    'in-ka of the dead',
  ]);
  assert.deepEqual(plain(H.artistAliases('  ')), []);
  assert.deepEqual(
    plain(H.uniqueNonEmpty(['a', 'a', '', '  b  ', null])),
    ['a', 'b'],
  );
});

test('title search terms expose bare keyword for decorated titles', () => {
  const terms = plain(
    H.buildTitleSearchTerms({
      englishTitle: '[Indo Curry] - 蝶子【完全版】',
      japaneseTitle: '[印度カリー] 蝶子【完全版】',
      title: {
        english: '[Indo Curry] - 蝶子【完全版】',
        japanese: '[印度カリー] 蝶子【完全版】',
        pretty: '蝶子【完全版】',
      },
      artists: ['indo curry | in-ka of the dead'],
      tags: [{ type: 'artist', name: '印度カリー' }],
    }),
  );
  assert.equal(terms.japaneseKeyword, '蝶子');
  const dashed = plain(
    H.buildTitleSearchTerms({
      englishTitle: '[Indo Curry] - 蝶子【完全版】',
      japaneseTitle: '[印度カリー] - 蝶子【完全版】',
      title: {
        english: '[Indo Curry] - 蝶子【完全版】',
        japanese: '[印度カリー] - 蝶子【完全版】',
        pretty: '蝶子【完全版】',
      },
      artists: ['indo curry | in-ka of the dead'],
      tags: [{ type: 'artist', name: '印度カリー' }],
    }),
  );
  assert.equal(dashed.japaneseKeyword, '蝶子');
  assert.equal(dashed.englishKeyword, '蝶子');
});

test('guessed author names do not create false creator conflicts', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Indo Curry] - 蝶子【完全版】',
    japaneseTitle: '[印度カリー] 蝶子【完全版】',
    title: {
      english: '[Indo Curry] - 蝶子【完全版】',
      japanese: '[印度カリー] 蝶子【完全版】',
      pretty: '蝶子【完全版】',
    },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
  };
  const guessed = {
    source: 'zeri',
    id: 'g1',
    englishTitle: '[印度カリー] 蝶子-性倫理の壊れた幼馴染が見知らぬ男に抱かれる配信を視て-(3)',
    japaneseTitle: '[印度カリー] 蝶子-性倫理の壊れた幼馴染が見知らぬ男に抱かれる配信を視て-(3)',
    title: {
      english: '[印度カリー] 蝶子-性倫理の壊れた幼馴染が見知らぬ男に抱かれる配信を視て-(3)',
      japanese: '[印度カリー] 蝶子-性倫理の壊れた幼馴染が見知らぬ男に抱かれる配信を視て-(3)',
      pretty: '蝶子-性倫理の壊れた幼馴染が見知らぬ男に抱かれる配信を視て-(3)',
    },
    artists: ['印度カリー'],
    artistGuessed: true,
    tags: [],
  };
  assert.equal(H.classifyGalleryRelation(current, guessed, '蝶子'), 'series');
  const other = { ...guessed, artistGuessed: false, artists: ['someone else'] };
  assert.equal(H.classifyGalleryRelation(current, other, '蝶子'), 'related');
});

test('zeri build keeps same-creator series entries out of related', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Indo Curry] - 蝶子 【完全版】',
    japaneseTitle: '[印度カリー] 蝶子 【完全版】',
    title: {
      english: '[Indo Curry] - 蝶子 【完全版】',
      japanese: '[印度カリー] 蝶子 【完全版】',
      pretty: '[Indo Curry] - 蝶子 【完全版】',
    },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: 258,
  };
  const make = (id, en, jp) => ({
    source: 'zeri',
    id,
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: jp },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: 30,
    pageUrls: ['https://example.test/1.avif'],
  });
  const collected = new Map();
  const seriesWork = make(
    's1',
    '[Inbou no Teikoku (Indo Curry)] Chouko -Soushuuhen- [Chinese] [Digital]',
    '[陰謀の帝国 (印度カリー)] 蝶子-総集編- [中国翻訳] [DL版]',
  );
  const seriesWork2 = make(
    's2',
    '[Inbou no Teikoku (Indo Curry)] Chouko IV -Shinseki no Ossan no Onaho',
    '[陰謀の帝国 (印度カリー)] 蝶子IV-親戚のオッサンのオナホになった色狂いの従姉',
  );
  collected.set('s1', seriesWork);
  collected.set('s2', seriesWork2);
  const result = plain(H.buildZeriResult(current, collected));
  const seriesIds = (result.series || []).map((g) => String(g.id));
  assert.ok(seriesIds.includes('s1'), 's1 should be a series entry');
  assert.ok(seriesIds.includes('s2'), 's2 should be a series entry');
  const relatedIds = (result.related || []).map((g) => String(g.id));
  assert.ok(!relatedIds.includes('s1'), 's1 should not be demoted to related');
});

test('zeri build flags same-creator titles that mention the series as short works', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Indo Curry] - 蝶子 【完全版】',
    japaneseTitle: '[印度カリー] 蝶子 【完全版】',
    title: {
      english: '[Indo Curry] - 蝶子 【完全版】',
      japanese: '[印度カリー] 蝶子 【完全版】',
      pretty: '[Indo Curry] - 蝶子 【完全版】',
    },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: 258,
  };
  const shortWork = {
    source: 'zeri',
    id: 'short1',
    englishTitle: '[陰謀の帝国 (印度カリー)]淫棒通信﹣C106-蝶子ASMRの好きなシーン絵に起こすぞおまけ漫画',
    japaneseTitle: '[陰謀の帝国 (印度カリー)]淫棒通信﹣C106-蝶子ASMRの好きなシーン絵に起こすぞおまけ漫画',
    title: { english: '淫棒通信﹣C106-蝶子ASMR', japanese: '淫棒通信﹣C106-蝶子ASMR', pretty: '淫棒通信﹣C106-蝶子ASMR' },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: 10,
    pageUrls: ['https://example.test/1.avif'],
  };
  const result = plain(
    H.buildZeriResult(current, new Map([['short1', shortWork]])),
  );
  const all = [
    ...(result.sameAuthor || []),
    ...(result.lowRelated || []),
    ...(result.related || []),
  ];
  const item = all.find((g) => String(g.id) === 'short1');
  assert.ok(item, 'short work should be kept somewhere');
  assert.equal(item.sameAuthorShort, true);
});

test('zeri author+title query combines artist tag id with the title keyword', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[印度カリー] 蝶子 【完全版】 [DL版]',
    japaneseTitle: '[印度カリー] 蝶子 【完全版】',
    title: { pretty: '蝶子' },
    artists: ['印度カリー'],
    tags: [
      {
        type: 'artist',
        name: '印度カリー',
        url: 'https://zeri-m.monster/index.php?route=comic/list&tag_id=11162',
      },
    ],
  };
  const queries = plain(H.zeriAuthorTitleQueries(current));
  assert.ok(queries.length >= 1, 'artist tag url should yield a combined query');
  assert.ok(queries.every((item) => item.tagId === '11162'));
  assert.match(queries[0].keyword, /蝶子/);
  assert.match(queries[0].label, /作者\+标题/);
  const url = H.zeriListSearchUrl(queries[0].keyword, {
    tagId: queries[0].tagId,
  });
  assert.match(url, /^https:\/\/zeri-m\.monster\/index\.php\?route=comic\/list&/);
  assert.match(url, /tag_id=11162/);
  assert.ok(!url.includes('route=comic%2Flist'));

  // 长标题应提取裸系列名，而不是把整串标题塞进 search_key。
  const longTitle = {
    ...current,
    englishTitle:
      '[陰謀の帝国 (印度カリー)]淫棒通信﹣C106-蝶子ASMRの好きなシーン絵に起こすぞおまけ漫画',
    japaneseTitle:
      '[陰謀の帝国 (印度カリー)]淫棒通信﹣C106-蝶子ASMRの好きなシーン絵に起こすぞおまけ漫画',
    title: { pretty: '淫棒通信' },
  };
  const longQueries = plain(H.zeriAuthorTitleQueries(longTitle));
  assert.equal(longQueries[0].keyword, '淫棒通信');
  assert.match(
    H.zeriListSearchUrl(longQueries[0].keyword, { tagId: longQueries[0].tagId }),
    /search_key=%E6%B7%AB%E6%A3%92%E9%80%9A%E4%BF%A1&/,
  );
});

test('zeri author+title query is skipped when the artist tag has no tag id', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Artist] Test 1',
    japaneseTitle: '[アーティスト] テスト1',
    title: { pretty: 'Test 1' },
    tags: [{ type: 'artist', name: 'Artist', url: '' }],
  };
  assert.deepEqual(plain(H.zeriAuthorTitleQueries(current)), []);
});

test('zeri author+title query accepts anonymously resolved artist tag ids', () => {
  const current = {
    source: 'zeri',
    id: '72fec4401739fe8bc6309d5a528b640a',
    englishTitle:
      '[Homunculus] Secret Garden (COMIC Kairakuten 2020-08) [Chinese] [無邪気漢化組] [Digital]',
    japaneseTitle:
      '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳] [DL版]',
    title: { pretty: 'Secret Garden' },
    artists: ['homunculus'],
    tags: [
      {
        type: 'artist',
        name: 'homunculus',
        url: 'https://zeri-m.monster/index.php?route=comic/list&gt_id=ENCRYPTED_TOKEN',
      },
    ],
  };
  // Logged-in pages expose encrypted gt_id links: use them directly.
  const gtQueries = plain(H.zeriAuthorTitleQueries(current));
  assert.equal(gtQueries.length, 1);
  assert.equal(gtQueries[0].gtId, 'ENCRYPTED_TOKEN');
  assert.equal(gtQueries[0].tagId, undefined);
  const gtUrl = H.zeriListSearchUrl(gtQueries[0].keyword, {
    gtId: gtQueries[0].gtId,
  });
  assert.match(gtUrl, /&gt_id=ENCRYPTED_TOKEN$/);
  assert.ok(!gtUrl.includes('tag_id='));
  // The anonymous resolver path still supplies numeric ids when no tag token
  // is present at all.
  const queries = plain(
    H.zeriAuthorTitleQueries(current, { artistTagIds: ['5537'] }),
  );
  assert.equal(queries.length, 1);
  assert.equal(queries[0].tagId, '5537');
  assert.equal(queries[0].keyword, 'Secret');
  assert.match(queries[0].label, /作者\+标题/);
});

test('zeri guessed-creator conflict keeps same-title works out of translations', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle:
      '[Homunculus] Secret Garden (COMIC Kairakuten 2020-08) [Chinese] [無邪気漢化組] [Digital]',
    japaneseTitle:
      '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳] [DL版]',
    title: { pretty: 'Secret Garden' },
    artists: ['homunculus'],
    tags: [
      { type: 'artist', name: 'homunculus' },
      { type: 'artist', name: 'ホムンクルス' },
    ],
    pages: 27,
  };
  const make = (id, en, jp, artists) => ({
    source: 'zeri',
    id,
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: en },
    artists,
    artistGuessed: true,
    tags: [],
    pages: 24,
  });
  const otherWork = make(
    'other',
    "[772ya (Kayan)] Secret Garden (Natsume's Book of Friends) [Digital]",
    '[772屋 (かやん)] Secret Garden (夏目友人帳) [DL版]',
    ['かやん'],
  );
  const genuine = make(
    'genuine',
    '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [韓国翻訳] [DL版]',
    '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [韓国翻訳] [DL版]',
    ['ホムンクルス'],
  );
  const options = {
    englishTranslation: true,
    translationNeedsCreator: true,
    guessedCreatorConflict: true,
  };
  assert.equal(H.classifyGalleryRelation(current, otherWork, '', options), 'related');
  assert.equal(H.classifyGalleryRelation(current, genuine, '', options), 'translation');

  const built = plain(
    H.buildZeriResult(
      current,
      new Map([
        ['other', otherWork],
        ['genuine', genuine],
      ]),
    ),
  );
  const translationIds = (built.translations || []).map((gallery) =>
    String(gallery.id),
  );
  assert.ok(!translationIds.includes('other'));
  assert.ok(translationIds.includes('genuine'));
});

test('zeri build never marks the current work as a same-author short work', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Indo Curry] - 蝶子 【完全版】',
    japaneseTitle: '[印度カリー] 蝶子 【完全版】',
    title: {
      english: '[Indo Curry] - 蝶子 【完全版】',
      japanese: '[印度カリー] 蝶子 【完全版】',
      pretty: '[Indo Curry] - 蝶子 【完全版】',
    },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: 258,
  };
  current.sameAuthorShort = true;
  const shortWork = {
    source: 'zeri',
    id: 'short1',
    englishTitle: '[陰謀の帝国 (印度カリー)]淫棒通信﹣C106-蝶子ASMR',
    japaneseTitle: '[陰謀の帝国 (印度カリー)]淫棒通信﹣C106-蝶子ASMR',
    title: {
      english: '淫棒通信﹣C106-蝶子ASMR',
      japanese: '淫棒通信﹣C106-蝶子ASMR',
      pretty: '淫棒通信﹣C106-蝶子ASMR',
    },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: 10,
    pageUrls: ['https://example.test/1.avif'],
  };
  H.buildZeriResult(current, new Map([['short1', shortWork]]));
  assert.equal(current.sameAuthorShort, undefined);
  assert.equal(shortWork.sameAuthorShort, true);
});

test('zeri candidate ranking prefers matching creators over page order', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Homunculus] Secret Garden (COMIC Kairakuten 2020-08) [Chinese]',
    japaneseTitle: '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳]',
    title: { pretty: 'Secret Garden' },
    artists: ['homunculus'],
    tags: [{ type: 'artist', name: 'ホムンクルス' }],
  };
  const rank = H.zeriCandidateRank(current);
  const noise = {
    source: 'zeri',
    id: 'noise',
    englishTitle:
      '(C97) [ActiveMover (Arikawa Satoru)] Secret Garden VI (Flower Knight Girl) [English]',
    title: {},
    artists: ['arikawa satoru'],
    artistGuessed: true,
    tags: [],
  };
  const genuine = {
    source: 'zeri',
    id: 'genuine',
    englishTitle:
      '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [韓国翻訳] [DL版]',
    title: {},
    artists: ['ホムンクルス'],
    artistGuessed: true,
    tags: [],
  };
  assert.ok(rank(genuine) > rank(noise));
});

test('zeri combined filter keeps only matching creators or near-identical titles', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Homunculus] Secret Garden (COMIC Kairakuten 2020-08) [Chinese]',
    japaneseTitle: '[ホムンクルス] Secret Garden (COMIC快楽天 2020年8月号) [中国翻訳]',
    title: { pretty: 'Secret Garden' },
    artists: ['homunculus'],
    tags: [{ type: 'artist', name: 'ホムンクルス' }],
  };
  const filter = H.zeriCombinedCandidateFilter(current);
  const make = (id, title, artists) => ({
    source: 'zeri',
    id,
    englishTitle: title,
    title: {},
    artists,
    artistGuessed: true,
    tags: [],
  });
  assert.equal(
    filter(make('g1', '[ホムンクルス] Secret Garden (COMIC 快楽天 2020年8月号) [韓国翻訳] [DL版]', ['ホムンクルス'])),
    true,
  );
  assert.equal(
    filter(make('g2', 'Secret Garden (COMIC Kairakuten 2020-08) [Spanish]', ['Homunculus'])),
    true,
  );
  assert.equal(
    filter(make('n1', '(C97) [ActiveMover (Arikawa Satoru)] Secret Garden VI (Flower Knight Girl) [English]', ['arikawa satoru'])),
    false,
  );
  assert.equal(filter(make('n2', 'secret care cafe fan artwork', [])), false);
});

test('zeri list url adds tag filter and pagination only when asked', () => {
  assert.equal(
    H.zeriListSearchUrl('蝶子'),
    'https://zeri-m.monster/index.php?route=comic/list&search_key=%E8%9D%B6%E5%AD%90&category_id=0&only_favorite=0',
  );
  assert.match(
    H.zeriListSearchUrl('淫棒通信', { tagId: 11162, page: 2 }),
    /&tag_id=11162&page=2$/,
  );
  assert.ok(!H.zeriListSearchUrl('蝶子', { tagId: 0 }).includes('tag_id='));
});

test('title relevance ignores creator/group parentheticals', () => {
  const current = {
    englishTitle: '[Inbou no Teikoku (IN-KA of the Dead)] Chouko -Soushuuhen- [Digital]',
    japaneseTitle: '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子-総集編- [DL版]',
    artists: ['indo curry | in-ka of the dead'],
    tags: [
      { type: 'artist', name: 'indo curry | in-ka of the dead' },
      { type: 'artist', name: '印カ・オブ・ザ・デッド' },
      { type: 'group', name: 'inbou no teikoku' },
    ],
  };
  const sameCreatorOther = {
    englishTitle:
      '[Inbou no Teikoku (IN-KA of the Dead)] Kikyou Kiryuu VS Kusa Chin (Blue Archive) [English]',
    japaneseTitle:
      '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 桔梗桔梗VS草ちん (ブルーアーカイブ)',
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'group', name: 'inbou no teikoku' }],
  };
  const translation = {
    englishTitle: '[Inbou no Teikoku (IN-KA of the Dead)] Chouko -Soushuuhen- [Chinese]',
    japaneseTitle: '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子-総集編- [中国翻訳]',
    artists: ['indo curry | in-ka of the dead'],
  };
  assert.equal(H.isHighRelevanceMatch(current, sameCreatorOther), false);
  assert.equal(H.isHighRelevanceMatch(current, translation), true);
});

test('zeri compilation base promotes numbered siblings into series', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Inbou no Teikoku (IN-KA of the Dead)] Chouko -Soushuuhen- [Digital]',
    japaneseTitle: '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子-総集編- [DL版]',
    title: { pretty: 'Chouko -Soushuuhen-' },
    artists: ['indo curry | in-ka of the dead'],
    tags: [
      { type: 'artist', name: 'indo curry | in-ka of the dead' },
      { type: 'artist', name: '印カ・オブ・ザ・デッド' },
      { type: 'group', name: 'inbou no teikoku' },
    ],
    pages: 220,
  };
  const make = (id, en, jp) => ({
    source: 'zeri',
    id,
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: en },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', name: 'indo curry | in-ka of the dead' }],
    pages: 30,
    pageUrls: [`https://example.test/${id}.avif`],
  });
  const collected = new Map([
    [
      'sib2',
      make(
        'sib2',
        '[Inbou no Teikoku (IN-KA of the Dead)] Chouko II -Character...',
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子II-性格最悪の裏垢女子…',
      ),
    ],
    [
      'sib4',
      make(
        'sib4',
        '[Inbou no Teikoku (IN-KA of the Dead)] Chouko IV -Shinseki...',
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子IV-親戚のオッサン…',
      ),
    ],
    [
      'other',
      make(
        'other',
        '[Inbou no Teikoku (IN-KA of the Dead)] Kikyou Kiryuu VS Kusa Chin (Blue Archive) [English]',
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 桔梗桔梗VS草ちん (ブルーアーカイブ)',
      ),
    ],
  ]);
  const result = plain(H.buildZeriResult(current, collected));
  const seriesIds = (result.series || []).map((g) => String(g.id));
  const relatedIds = (result.related || []).map((g) => String(g.id));
  const sameAuthorIds = (result.sameAuthor || []).map((g) => String(g.id));
  assert.ok(seriesIds.includes('sib2'), '蝶子II should be promoted to series');
  assert.ok(seriesIds.includes('sib4'), '蝶子IV should be promoted to series');
  assert.ok(!relatedIds.includes('other'), 'unrelated same-author work leaves related');
  assert.ok(sameAuthorIds.includes('other'), 'unrelated same-author work falls to sameAuthor');
});

test('server-side author+title results are trusted before hydration', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Inbou no Teikoku (IN-KA of the Dead)] Chouko -Soushuuhen- [Digital]',
    japaneseTitle: '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子-総集編- [DL版]',
    title: { pretty: 'Chouko -Soushuuhen-' },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', name: 'indo curry | in-ka of the dead' }],
    pages: 220,
  };
  const cold = (id, en, jp, extra = {}) => ({
    source: 'zeri',
    id,
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: en },
    artists: ['印カ・オブ・ザ・デッド'],
    artistGuessed: true,
    tags: [],
    pages: 0,
    pageUrls: [],
    ...extra,
  });
  const collected = new Map([
    [
      'sib2',
      cold(
        'sib2',
        '[Inbou no Teikoku (IN-KA of the Dead)] Chouko II -Character...',
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子II-性格最悪の裏垢女子…',
        { authorFiltered: true },
      ),
    ],
    [
      'other',
      cold(
        'other',
        '[Inbou no Teikoku (IN-KA of the Dead)] Kikyou Kiryuu VS Kusa Chin',
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 桔梗桔梗VS草ちん',
        { authorFiltered: true },
      ),
    ],
    [
      'plain',
      cold(
        'plain',
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] なんか別の漫画',
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] なんか別の漫画',
      ),
    ],
  ]);
  const result = plain(H.buildZeriResult(current, collected));
  const seriesIds = (result.series || []).map((g) => String(g.id));
  const sameAuthorIds = (result.sameAuthor || []).map((g) => String(g.id));
  const allIds = ['translations', 'series', 'related', 'sameAuthor', 'titleOnly']
    .flatMap((key) => (result[key] || []))
    .map((g) => String(g.id));
  assert.ok(seriesIds.includes('sib2'), 'author-filtered 蝶子II should be series');
  assert.ok(sameAuthorIds.includes('other'), 'author-filtered unrelated title stays sameAuthor');
  assert.ok(!allIds.includes('plain'), 'unflagged cold leftover is still pruned');
});

test('zeri compilation base promotes every same-base series title', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Inbou no Teikoku (IN-KA of the Dead)] Chouko -Soushuuhen- [Digital]',
    japaneseTitle: '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子-総集編- [DL版]',
    title: { pretty: 'Chouko -Soushuuhen-' },
    artists: ['indo curry | in-ka of the dead'],
    tags: [
      { type: 'artist', name: 'indo curry | in-ka of the dead' },
      { type: 'artist', name: '印カ・オブ・ザ・デッド' },
      { type: 'group', name: 'inbou no teikoku' },
    ],
    pages: 220,
  };
  const make = (id, en, jp) => ({
    source: 'zeri',
    id,
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: en },
    artists: ['indo curry | in-ka of the dead'],
    tags: [
      { type: 'artist', name: 'indo curry | in-ka of the dead' },
      { type: 'artist', name: '印カ・オブ・ザ・デッド' },
      { type: 'group', name: 'inbou no teikoku' },
    ],
    pages: 30,
    pageUrls: [`https://example.test/${id}.avif`],
  });
  const collected = new Map([
    [
      'seirinri',
      make(
        'seirinri',
        '[Inbou no Teikoku (Indo Curry)] Chouko -Seirinri no Kowareta Osananajimi (3)',
        '[印度カリー] 蝶子-性倫理の壊れた幼馴染が見知らぬ男に抱かれる配信を視て-(3)',
      ),
    ],
    [
      'zasshi',
      make(
        'zasshi',
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子杂图整合 [中国翻訳]',
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子杂图整合 [中国翻訳]',
      ),
    ],
    [
      'kanzenban',
      make(
        'kanzenban',
        '[Indo Curry] - 蝶子 【完全版】',
        '[印度カリー] 蝶子 【完全版】 [DL版]',
      ),
    ],
    [
      'ibouC106',
      make(
        'ibouC106',
        '[陰謀の帝国 (印度カリー)]淫棒通信﹣C106-蝶子ASMRの好きなシーン絵に起こすぞおまけ漫画',
        '[陰謀の帝国 (印度カリー)]淫棒通信﹣C106-蝶子ASMRの好きなシーン絵に起こすぞおまけ漫画',
      ),
    ],
    [
      'loveLive',
      make(
        'loveLive',
        '(C96) [陰謀の帝国 (印カ・オブ・ザ・デッド)] エッチスケッチ露オナ内。 総集編 (ラブライブ! サンシャイン!!)',
        '(C96) [陰謀の帝国 (印カ・オブ・ザ・デッド)] エッチスケッチ露オナ内。 総集編 (ラブライブ! サンシャイン!!)',
      ),
    ],
  ]);
  const result = plain(H.buildZeriResult(current, collected));
  const seriesIds = (result.series || []).map((g) => String(g.id));
  const sameAuthorIds = (result.sameAuthor || []).map((g) => String(g.id));
  const relatedIds = (result.related || []).map((g) => String(g.id));
  assert.ok(seriesIds.includes('seirinri'), '蝶子-性倫理(3) should be series');
  assert.ok(seriesIds.includes('zasshi'), '蝶子杂图整合 should be series');
  assert.ok(seriesIds.includes('kanzenban'), '蝶子 完全版 should be series');
  assert.ok(relatedIds.includes('ibouC106'), '淫棒通信-C106-蝶子ASMR should be related');
  assert.ok(!seriesIds.includes('ibouC106'), '淫棒通信-C106 should not be series');
  assert.ok(
    !sameAuthorIds.includes('ibouC106'),
    '淫棒通信-C106 is not an unrelated same-author title',
  );
  assert.ok(sameAuthorIds.includes('loveLive'), 'unrelated Love Live work stays sameAuthor');
  assert.ok(!relatedIds.includes('kanzenban'), '蝶子 完全版 leaves related');
});

test('zeri collected merge keeps authorFiltered and richer fields', () => {
  const collected = new Map();
  H.mergeZeriCollected(collected, {
    id: 'x1',
    englishTitle: '[Inbou no Teikoku] Chouko V',
    pages: 0,
    pageUrls: [],
  });
  H.mergeZeriCollected(collected, {
    id: 'x1',
    englishTitle: '[Inbou no Teikoku] Chouko V',
    authorFiltered: true,
    pages: 38,
    pageUrls: ['https://example.test/1.avif'],
    artists: ['indo curry | in-ka of the dead'],
  });
  const merged = collected.get('x1');
  assert.equal(merged.authorFiltered, true);
  assert.equal(merged.pages, 38);
  assert.deepEqual(plain(merged.pageUrls), ['https://example.test/1.avif']);
  assert.deepEqual(plain(merged.artists), ['indo curry | in-ka of the dead']);
});

test('zeri group tags classify same-circle works as same author', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Test Circle (Artist One)] Group Test',
    japaneseTitle: '[テストサークル (アーティスト・ワン)] グループ判定テスト',
    title: { pretty: 'Group Test' },
    artists: ['artist one'],
    groups: [{ name: 'test circle' }],
    tags: [
      { type: 'artist', name: 'artist one' },
      { type: 'group', name: 'test circle' },
    ],
    pages: 20,
  };
  const make = (id, en, jp, artist, group) => ({
    source: 'zeri',
    id,
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: en },
    artists: [artist],
    groups: [{ name: group }],
    tags: [
      { type: 'artist', name: artist },
      { type: 'group', name: group },
    ],
    pages: 20,
    pageUrls: [`https://example.test/${id}.avif`],
  });
  const collected = new Map([
    [
      'same-circle',
      make(
        'same-circle',
        '[Test Circle (Artist Two)] Other Work',
        '[テストサークル (アーティスト・ツー)] 別作品',
        'artist two',
        'test circle',
      ),
    ],
    [
      'other-circle',
      make(
        'other-circle',
        '[Other Circle (Artist Three)] Unrelated',
        '[別サークル (アーティスト・スリー)] 無関係',
        'artist three',
        'other circle',
      ),
    ],
  ]);
  const result = plain(H.buildZeriResult(current, collected));
  const sameAuthor = result.sameAuthor || [];
  const sameCircleEntry = sameAuthor.find((g) => String(g.id) === 'same-circle');
  assert.ok(sameCircleEntry, 'same-circle work should be classified as same author');
  assert.ok(!sameCircleEntry.fallbackKept, 'same-circle match must be confirmed, not fallback');
  const unrelatedEntry = sameAuthor.find((g) => String(g.id) === 'other-circle');
  assert.ok(
    !unrelatedEntry || unrelatedEntry.fallbackKept,
    'other circle must not be a confirmed same-author match',
  );
});

test('series index survives punctuation before the number', () => {
  assert.deepEqual(
    plain(H.parseSeries('真面目な後輩から快楽責めされるなんて聞いてない!3')),
    { base: '真面目な後輩から快楽責めされるなんて聞いてない', index: 3 },
  );
  assert.equal(
    H.parseSeries('真面目な後輩から快楽責めされるなんて聞いてない!'),
    null,
  );
  assert.equal(
    H.isSameWorkTitle(
      '真面目な後輩から快楽責めされるなんて聞いてない!3',
      '真面目な後輩から快楽責めされるなんて聞いてない!',
    ),
    false,
    'part 1 must not be considered the same work as part 3',
  );
  assert.deepEqual(
    plain(
      H.parseSeries('Majime na Kouhai kara Kairaku Zeme Sareru nante Kiitenai! 3'),
    ),
    {
      base: 'Majime na Kouhai kara Kairaku Zeme Sareru nante Kiitenai',
      index: 3,
    },
    'english base must drop trailing punctuation',
  );
});

test('same-creator different-series stays out of related', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle:
      '[Kyapefuro (Furokkorii)] Majime na Kouhai kara Kairaku Zeme Sareru nante Kiitenai! 3 | 没想到会被一本正经的后辈用快感折磨！3 [Chinese] [惑星]',
    japaneseTitle:
      '[きゃぺふろ (ふろっこりー)] 真面目な後輩から快楽責めされるなんて聞いてない!3 [中国翻訳]',
    title: { pretty: '真面目な後輩から快楽責めされるなんて聞いてない!3' },
    artists: ['ふろっこりー'],
    groups: [{ name: 'kyapefuro' }],
    tags: [
      { type: 'artist', name: 'ふろっこりー' },
      { type: 'group', name: 'kyapefuro' },
    ],
    pages: 134,
  };
  const relatedWork = {
    source: 'zeri',
    id: 'ichihara',
    englishTitle:
      '[Kyapefuro (Furokkorii)] Moto SeFri no Ichihara ga Nigashite Kurenai | “前”炮友市原穷追不舍 [Chinese] [惑星]',
    japaneseTitle: '[きゃぺふろ (ふろっこりー)] ”元”セフレの市原が逃がしてくれない [中国翻訳]',
    title: { english: 'Moto SeFri no Ichihara ga Nigashite Kurenai' },
    artists: ['ふろっこりー'],
    groups: [{ name: 'kyapefuro' }],
    tags: [
      { type: 'artist', name: 'ふろっこりー' },
      { type: 'group', name: 'kyapefuro' },
    ],
    pages: 156,
    pageUrls: ['https://example.test/1.avif'],
  };
  const result = plain(
    H.buildZeriResult(current, new Map([['ichihara', relatedWork]])),
  );
  const relatedIds = (result.related || []).map((g) => String(g.id));
  const sameAuthorIds = (result.sameAuthor || []).map((g) => String(g.id));
  assert.ok(!relatedIds.includes('ichihara'), 'different series must not be related');
  assert.ok(
    sameAuthorIds.includes('ichihara'),
    'same creator different series belongs to sameAuthor',
  );
});

test('tag merge keeps urls when desktop meta replaces tags', () => {
  const previous = [
    {
      type: 'group',
      name: 'kyapefuro',
      id: 0,
      slug: '',
      url: 'https://zeri-m.monster/index.php?route=comic/list&gt_id=TOKEN',
    },
  ];
  const next = [
    { type: 'group', name: 'kyapefuro', id: 0, slug: '', url: '' },
    { type: 'language', name: 'chinese', id: 0, slug: '', url: '' },
  ];
  const merged = plain(H.mergeTagDetails(previous, next));
  assert.equal(merged[0].url, previous[0].url, 'known group URL must survive');
  assert.equal(merged[1].url, '', 'unknown tag stays untouched');
});

test('empty zeri queries are not reported as partial failures', () => {
  const issues = plain(
    H.zeriQueryIssues([
      { label: '中文标题', cards: 0, parsed: 0 },
      { label: '英文标题', cards: 5, parsed: 0 },
      { label: '正常查询', cards: 3, parsed: 3 },
    ]),
  );
  assert.equal(issues.length, 1, 'only parse failures are user-facing');
  assert.match(issues[0], /解析为 0/);
});

test('issue-number-only magazines are detected as whole issues', () => {
  const make = (title, pages) =>
    H.normalizeGallery({
      id: 1,
      title: { english: title, japanese: title, pretty: title },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'sabaku' },
        { type: 'category', name: 'manga' },
      ],
    });
  const issue = make('COMIC ExE 75 [Digital]', 693);
  assert.equal(H.magazineFolderFor(issue), 'ExE');
  assert.match(H.magazineFileBase(issue), /Vol\.75/);
  const small = make('COMIC ExE 75 [Digital]', 24);
  assert.equal(
    H.magazineFolderFor(small),
    '',
    'small doujinshi with the same name is not a whole issue',
  );
  const datedUnknown = make('COMIC LO 2024-12 [Digital]', 500);
  assert.equal(H.magazineFolderFor(datedUnknown), 'LO');
  const datedKnown = make('COMIC AUN 2025-08 [Digital]', 535);
  assert.equal(H.magazineFolderFor(datedKnown), 'AUN');
});

test('zeri artist guess skips leading event decorations', () => {
  assert.deepEqual(
    plain(
      H.zeriArtistData(
        '(コミティア130) [陰謀の帝国 (印度カリー)] 蝶子-性倫理… [中国翻訳]',
      ),
    ),
    ['印度カリー'],
  );
  assert.deepEqual(
    plain(
      H.zeriArtistData(
        '(C104) [ActiveMover (有河サトル)] Secret Garden XI (フラワーナイトガール)',
      ),
    ),
    ['有河サトル'],
  );
  assert.deepEqual(
    plain(H.zeriArtistData('[ホムンクルス] Secret Garden (COMIC 快楽天)')),
    ['ホムンクルス'],
  );
});

test('zeri background rebuild keeps every bucket (incl. titleOnly)', () => {
  const result = {
    translations: [{ id: 'tr' }],
    compilations: [{ id: 'cp' }],
    series: [{ id: 'se' }],
    related: [{ id: 're' }],
    highRelated: [{ id: 'hr' }],
    lowRelated: [{ id: 'lr' }],
    sameAuthor: [{ id: 'sa' }],
    titleOnly: [{ id: 'to' }],
    magazineIssues: [{ id: 'mi' }],
    authorMagazineIssues: [{ id: 'am' }],
  };
  const ids = [...H.zeriCollectedFromResult(result).keys()].sort();
  assert.deepEqual(ids, [
    'am',
    'cp',
    'hr',
    'lr',
    'mi',
    're',
    'sa',
    'se',
    'to',
    'tr',
  ]);
});

test('zeri continue hydration resolves without throwing', async () => {
  const current = {
    id: 'cur',
    source: 'zeri',
    englishTitle: '[Indo Curry] - 蝶子 【完全版】',
    japaneseTitle: '[印度カリー] 蝶子 【完全版】',
    title: { english: '[Indo Curry] - 蝶子 【完全版】', japanese: '[印度カリー] 蝶子 【完全版】', pretty: '[Indo Curry] - 蝶子 【完全版】' },
    artists: ['indo curry | in-ka of the dead'],
    tags: [],
  };
  const result = {
    translations: [],
    series: [],
    related: [],
    highRelated: [],
    lowRelated: [],
  };
  let partials = 0;
  await H.continueZeriBackground(current, result, {
    onPartial: () => {
      partials += 1;
    },
  });
  assert.ok(partials >= 1, 'continue should publish a result');
});

test('zeri build merges language variants and flags pending fallbacks', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Indo Curry] - 蝶子 【完全版】',
    japaneseTitle: '[印度カリー] 蝶子 【完全版】',
    title: {
      english: '[Indo Curry] - 蝶子 【完全版】',
      japanese: '[印度カリー] 蝶子 【完全版】',
      pretty: '[Indo Curry] - 蝶子 【完全版】',
    },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: 258,
  };
  const make = (id, jp, pageUrls = ['https://example.test/1.avif']) => ({
    source: 'zeri',
    id,
    englishTitle: jp,
    japaneseTitle: jp,
    title: { english: jp, japanese: jp, pretty: jp },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: pageUrls.length ? 30 : 0,
    pageUrls,
  });
  const base = '[陰謀の帝国 (印度カリー)] 蝶子-性倫理の壊れた幼馴染が見知らぬ男に抱かれる配信を視て';
  const collected = new Map([
    ['v1', make('v1', `${base} [中国翻訳]`)],
    ['v2', make('v2', `${base} [韓国翻訳]`)],
    [
      'unrelated',
      {
        source: 'zeri',
        id: 'unrelated',
        englishTitle: '[Mochiji] Chouko Ojou-sama no Shitsukekata',
        japaneseTitle: '[Mochiji] Chouko Ojou-sama no Shitsukekata',
        title: { english: '[Mochiji] Chouko', japanese: '[Mochiji] Chouko', pretty: '[Mochiji] Chouko' },
        artists: ['mochiji'],
        tags: [{ type: 'artist', slug: 'mochiji', name: 'mochiji' }],
        pages: 0,
        pageUrls: [],
      },
    ],
  ]);
  const result = plain(H.buildZeriResult(current, collected));
  assert.equal((result.series || []).length, 1, 'language variants share one series entry');
  const representative = result.series[0];
  assert.equal(
    (representative.seriesVariants || []).length,
    1,
    'other language edition is attached to the representative',
  );
  assert.equal(
    (result.translations || []).length,
    0,
    'translations must only hold versions of the current work',
  );
  assert.equal(
    (result.sameAuthor || []).some((g) => String(g.id) === 'unrelated'),
    false,
    'unhydrated leftovers are no longer shipped in the payload',
  );
  assert.equal(result.fallbackPendingSkipped, 1);
});

test('zeri build separates related works from same-author other works', () => {
  const current = {
    source: 'zeri',
    id: 'cur',
    englishTitle: '[Indo Curry] - 蝶子 【完全版】',
    japaneseTitle: '[印度カリー] 蝶子 【完全版】',
    title: {
      english: '[Indo Curry] - 蝶子 【完全版】',
      japanese: '[印度カリー] 蝶子 【完全版】',
      pretty: '[Indo Curry] - 蝶子 【完全版】',
    },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: 258,
  };
  const make = (id, jp) => ({
    source: 'zeri',
    id,
    englishTitle: jp,
    japaneseTitle: jp,
    title: { english: jp, japanese: jp, pretty: jp },
    artists: ['indo curry | in-ka of the dead'],
    tags: [{ type: 'artist', slug: 'indo-curry', name: 'indo curry' }],
    pages: 30,
    pageUrls: ['https://example.test/1.avif'],
  });
  const collected = new Map([
    ['other', make('other', '[陰謀の帝国 (印度カリー)] 婚約者の妹は顔SSR、性格最悪地獄のエロダンス女。')],
    ['related', make('related', '[陰謀の帝国 (印度カリー)] 蝶子 総集編')],
  ]);
  const result = plain(H.buildZeriResult(current, collected));
  const authorIds = (result.sameAuthor || []).map((g) => String(g.id));
  const relatedIds = [
    ...(result.related || []),
    ...(result.series || []),
  ].map((g) => String(g.id));
  assert.ok(authorIds.includes('other'), 'unrelated same-author work belongs to author works');
  assert.ok(relatedIds.includes('related'), 'series/title related work is not an author-only entry');
  assert.ok(!authorIds.includes('related'), 'title-related work must not fall into author works');
  const all = [
    ...(result.translations || []),
    ...(result.series || []),
    ...(result.related || []),
    ...(result.sameAuthor || []),
    ...(result.titleOnly || []),
  ].map((g) => String(g.id));
  assert.equal(new Set(all).size, all.length, 'no work appears in more than one bucket');
});

test('nhentai uses short keyword, numbered series and short-work bucket', () => {
  const current = {
    id: 687022,
    source: 'nhentai',
    englishTitle: '[Indo Curry] Chouko Kanzenban [Digital]',
    japaneseTitle: '[印度カリー] 蝶子 【完全版】 [DL版]',
    title: {
      english: '[Indo Curry] Chouko Kanzenban [Digital]',
      japanese: '[印度カリー] 蝶子 【完全版】 [DL版]',
      pretty: '[Indo Curry] Chouko Kanzenban',
    },
    pages: 258,
    artists: ['indo curry'],
    tags: [{ id: 1, type: 'artist', name: 'indo curry', slug: 'indo-curry', url: '' }],
    languages: ['japanese'],
    pageUrls: ['https://example.test/1.avif'],
    url: 'https://nhentai.net/g/687022/',
    sourceUrl: 'https://nhentai.net/g/687022/',
  };
  const make = (id, jp, artists) => ({
    id,
    source: 'nhentai',
    englishTitle: jp,
    japaneseTitle: jp,
    title: { english: jp, japanese: jp, pretty: jp },
    pages: 30,
    artists,
    tags: artists.map((name, index) => ({ id: index + 2, type: 'artist', name, slug: '', url: '' })),
    languages: ['chinese'],
    pageUrls: ['https://example.test/1.avif'],
    url: `https://nhentai.net/g/${id}/`,
    sourceUrl: `https://nhentai.net/g/${id}/`,
  });
  const collected = new Map();
  const add = (gallery) => collected.set(String(gallery.id), { gallery });
  add(make(415546, '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子V-実質両想いの幼馴染がぽっと出同期の夜這いで寝取られるのを視て射精する', []));
  add(make(597404, '[陰謀の帝国 (印度カリー)]淫棒通信﹣C106-蝶子ASMRの好きなシーン絵に起こすぞおまけ漫画', ['indo curry']));
  add(make(900001, '[陰謀の帝国 (印度カリー)]婚約者の妹は顔SSR、性格最悪地獄のエロダンス女。', ['indo curry']));
  add(make(539841, '[モチヂ] 蝶子お嬢様の躾け方', ['mochiji']));
  const result = plain(H.buildNhentaiResult(current, collected));
  const seriesIds = (result.series || []).map((g) => String(g.id));
  const lowIds = (result.lowRelated || []).map((g) => String(g.id));
  const sameIds = (result.sameAuthor || []).map((g) => String(g.id));
  assert.ok(seriesIds.includes('415546'), '蝶子V goes to series via keyword+numbering');
  assert.ok(lowIds.includes('597404'), 'same-creator omake is kept in lowRelated');
  const omake = (result.lowRelated || []).find((g) => String(g.id) === '597404');
  assert.equal(omake.sameAuthorShort, true, 'omake is flagged as short work');
  assert.ok(!lowIds.includes('539841'), 'other-author short work is not a same-author entry');
  assert.ok(sameIds.includes('900001'), 'normal same-author work stays in sameAuthor');
});

test('nhentai cross-language series prefix puts japanese-only titles into series', () => {
  const jpTitle =
    '[蜜棗工房 (KeinV)] 少子化対策未来庁―小野田 光編― チン媚びボディ面接官達のドスケベ誘惑面接 [英訳]';
  const enTitle =
    '[Mitsutoge Koubou (KeinV)] Shoushika Taisaku Mirai Chou - Onoda Hikaru Hen [English]';
  const current = {
    id: 699152,
    source: 'nhentai',
    englishTitle: enTitle,
    japaneseTitle: jpTitle,
    title: { english: enTitle, japanese: jpTitle, pretty: '' },
    pages: 67,
    artists: ['maskwolf'],
    tags: [
      { id: 1, type: 'artist', name: 'maskwolf', slug: 'maskwolf', url: '' },
      { id: 2, type: 'group', name: 'mitsutoge koubou', slug: 'mitsutoge-koubou', url: '' },
    ],
    languages: ['translated', 'english'],
    pageUrls: ['https://example.test/1.jpg'],
  };
  const make = (id, englishTitle, japaneseTitle, pages) => ({
    id,
    source: 'nhentai',
    englishTitle,
    japaneseTitle,
    title: { english: englishTitle, japanese: japaneseTitle, pretty: '' },
    pages,
    artists: ['maskwolf'],
    tags: [{ id: 1, type: 'artist', name: 'maskwolf', slug: 'maskwolf', url: '' }],
    languages: ['translated', 'chinese'],
    pageUrls: ['https://example.test/1.jpg'],
  });
  const collected = new Map();
  const add = (gallery) => collected.set(String(gallery.id), { gallery });
  add(make(582094, '[KeinV] 少子化対策未来庁・陽菜編 [Chinese]', '', 49));
  add(make(578136, '[KeinV] 少子化対策未来庁・陽菜編 [Chinese]', '', 41));
  add(make(616054, '[KeinV] Takoku Goudou Chousa Team 3 (Genshin Impact) [Chinese]', '', 17));
  const result = plain(H.buildNhentaiResult(current, collected));
  const seriesIds = (result.series || []).map((gallery) => String(gallery.id));
  const lowIds = (result.lowRelated || []).map((gallery) => String(gallery.id));
  assert.ok(seriesIds.includes('582094'), 'japanese-only title joins series by prefix');
  assert.ok(seriesIds.includes('578136'), 'second japanese-only title joins series');
  assert.ok(!lowIds.includes('582094'), 'prefix match is not left in same-author list');
});

test('part-number-aware translation rule keeps different parts in series', () => {
  const baseTags = [{ id: 1, type: 'artist', name: 'maskwolf', slug: 'maskwolf', url: '' }];
  const make = (id, englishTitle, japaneseTitle, pages) => ({
    id,
    source: 'nhentai',
    englishTitle,
    japaneseTitle,
    title: { english: englishTitle, japanese: japaneseTitle, pretty: '' },
    pages,
    artists: ['maskwolf'],
    tags: baseTags,
    languages: ['translated', 'chinese'],
    pageUrls: ['https://example.test/1.jpg'],
  });
  const current = make(
    900003,
    'Sister child 3 [Chinese] [Digital]',
    '姉の子ども3 [中国翻訳] [DL版]',
    59,
  );
  const collected = new Map();
  const add = (gallery) => collected.set(String(gallery.id), { gallery });
  add(make(900013, 'Sister child 3 [English] [Digital]', '姉の子ども3 [英訳] [DL版]', 59));
  add(make(900002, 'Sister child 2 [Chinese] [Digital]', '姉の子ども2 [中国翻訳] [DL版]', 61));
  add(make(900001, 'Sister child [Chinese] [Digital]', '姉の子ども [中国翻訳] [DL版]', 44));
  const result = plain(H.buildNhentaiResult(current, collected));
  const translationIds = (result.translations || []).map((gallery) => String(gallery.id));
  const seriesIds = (result.series || []).map((gallery) => String(gallery.id));
  assert.deepEqual(translationIds, ['900013'], 'only the same-part language version is a translation');
  assert.ok(seriesIds.includes('900002'), 'part 2 goes to series');
  assert.ok(seriesIds.includes('900001'), 'unnumbered part 1 goes to series');
  // Regression for the real Hyoco Road case: Chinese numbered part vs Chinese
  // unnumbered base title was classified as related instead of series.
  const hyocoroCurrent = make(
    920003,
    'Ichinengo, Ore no Ko o Haramu Imouto no Kiroku. 3 [Chinese] [Digital]',
    'ひよこ道 (ひよこー)一年後、俺の子を孕む妹の記録。3 [中国翻訳] [DL版]',
    58,
  );
  const hyocoroBase = make(
    920001,
    'Ichinengo, Ore no Ko o Haramu Imouto no Kiroku. [Chinese] [Digital]',
    'ひよこ道 (ひよこー)一年後、俺の子を孕む妹の記録。 [中国翻訳] [DL版]',
    44,
  );
  const hyocoroResult = plain(
    H.buildNhentaiResult(
      hyocoroCurrent,
      new Map([['920001', { gallery: hyocoroBase }]]),
    ),
  );
  assert.ok(
    (hyocoroResult.series || []).some((gallery) => String(gallery.id) === '920001'),
    'unnumbered base title is a series part, not related',
  );

  // Regression: RemoCon-style numbered translation must stay a translation.
  const remocon = make(
    910003,
    'RemoCon 3 [Digital]',
    '人間操作リモコン3 [DL版]',
    40,
  );
  const remoconEn = make(
    910013,
    'RemoCon 3 [English] [Digital]',
    '人間操作リモコン3 [英訳] [DL版]',
    40,
  );
  const second = plain(
    H.buildNhentaiResult(remocon, new Map([['910013', { gallery: remoconEn }]])),
  );
  assert.deepEqual(
    (second.translations || []).map((gallery) => String(gallery.id)),
    ['910013'],
    'same-part translation still goes to translations',
  );
});

test('bracket creator identity upgrades translation for short titles', () => {
  const make = (id, en, jp, tags) => ({
    id,
    source: 'nhentai',
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: en },
    pages: 156,
    artists: [],
    tags,
    languages: ['translated', 'chinese'],
    pageUrls: ['https://example.test/1.jpg'],
  });
  const currentTags = [
    { id: 1, type: 'tag', name: 'sole female' },
    { id: 2, type: 'tag', name: 'x-ray' },
    { id: 3, type: 'parody', name: 'original' },
    { id: 4, type: 'tag', name: 'muscle' },
    { id: 5, type: 'tag', name: 'story arc' },
  ];
  const unrelatedTags = [
    { id: 11, type: 'tag', name: 'femdom' },
    { id: 12, type: 'tag', name: 'bondage' },
    { id: 13, type: 'tag', name: 'stockings' },
    { id: 14, type: 'tag', name: 'glasses' },
    { id: 15, type: 'tag', name: 'ponytail' },
  ];
  const current = make(
    461156,
    '[Mitsuraku Oku (Tuhan Daisuki)] Haruka',
    '[密楽奥 (都有汎大好)] はるか',
    currentTags,
  );
  const sameBracket = make(
    515983,
    '[Mitsuraku Oku (Tuhan Daisuki)] Haruka [Chinese] [渔猫翻译组] [Digital]',
    '[密楽奥 (都有汎大好)] はるか [中国翻訳] [DL版]',
    unrelatedTags,
  );
  const otherBracket = make(
    673004,
    '[Shida Haruka] haruka-2 [Chinese]',
    '[しだはるか] haruka-2',
    unrelatedTags,
  );
  const collected = new Map([
    ['515983', { gallery: sameBracket, source: 'search' }],
    ['673004', { gallery: otherBracket, source: 'search' }],
  ]);
  const result = plain(H.buildNhentaiResult(current, collected));
  const translationIds = (result.translations || []).map((gallery) => String(gallery.id));
  assert.ok(translationIds.includes('515983'), 'same bracket creator + short title -> translation');
  assert.ok(!translationIds.includes('673004'), 'different bracket creator stays out of translations');
});

test('no-creator work does not use title-prefix series rule', () => {
  const tags = (names) => names.map((name, index) => ({ id: index + 1, type: 'tag', name }));
  const current = {
    id: 461156,
    source: 'nhentai',
    englishTitle: '[Mitsuraku Oku (Tuhan Daisuki)] Haruka',
    japaneseTitle: '[密楽奥 (都有汎大好)] はるか',
    title: { english: '[Mitsuraku Oku (Tuhan Daisuki)] Haruka', japanese: '[密楽奥 (都有汎大好)] はるか', pretty: 'Haruka' },
    pages: 156,
    artists: [],
    tags: [
      ...tags(['sole female', 'sole male', 'x-ray', 'muscle', 'story arc', 'beauty mark', 'condom', 'tall man', 'crying']),
      { id: 20, type: 'parody', name: 'original' },
      { id: 21, type: 'category', name: 'doujinshi' },
    ],
    languages: ['japanese'],
    pageUrls: ['x'],
  };
  const unrelated = {
    id: 673004,
    source: 'nhentai',
    englishTitle: '[Shida Haruka] haruka-2 [fanbox] [Chinese]',
    japaneseTitle: '[しだはるか] haruka-2 [fanbox] [中国翻訳]',
    title: { english: '[Shida Haruka] haruka-2 [fanbox] [Chinese]', japanese: '[しだはるか] haruka-2 [fanbox] [中国翻訳]', pretty: '' },
    pages: 178,
    artists: [],
    tags: [],
    languages: ['translated', 'chinese'],
    pageUrls: ['x'],
  };
  assert.notStrictEqual(
    H.classifyGalleryRelation(current, unrelated, ''),
    'series',
    'no-creator current must not pull unrelated titles into series',
  );
});

test('zeri related requires confirmed same author', () => {
  const baseTags = (name) => [{ id: 1, type: 'artist', name, slug: '', url: '' }];
  const current = {
    id: 'cur',
    source: 'zeri',
    englishTitle: '[Indo Curry] Chouko Kanzenban [Digital]',
    japaneseTitle: '[印度カリー] 蝶子 【完全版】 [DL版]',
    title: {
      english: '[Indo Curry] Chouko Kanzenban [Digital]',
      japanese: '[印度カリー] 蝶子 【完全版】 [DL版]',
      pretty: '蝶子 【完全版】',
    },
    pages: 258,
    artists: ['indo curry'],
    tags: baseTags('indo curry'),
    languages: ['japanese'],
    pageUrls: ['x'],
  };
  const make = (id, title, artists) => ({
    id,
    source: 'zeri',
    englishTitle: title,
    japaneseTitle: title,
    title: { english: title, japanese: title, pretty: title },
    pages: 20,
    artists,
    tags: artists.map((name, index) => ({
      id: index + 2,
      type: 'artist',
      name,
      slug: name,
      url: '',
    })),
    languages: ['english'],
    pageUrls: ['x'],
  });
  const sameAuthorWork = make('same1', '[Indo Curry] Chouko Kanzenban 2 [Digital]', ['indo curry']);
  const otherAuthorWork = make(
    'other1',
    '[Harumitsu (Chouko)] Chouko prejudice (Axis Powers Hetalia)',
    ['蝶子'],
  );
  const noAuthorWork = make('noauth1', '[Harumitsu (Chouko)] Chouko prejudice 2', []);
  const collected = new Map([
    ['same1', sameAuthorWork],
    ['other1', otherAuthorWork],
    ['noauth1', noAuthorWork],
  ]);
  const result = H.buildZeriResult(current, collected);
  const relatedIds = (result.related || []).map((g) => String(g.id));
  const titleOnlyIds = (result.titleOnly || []).map((g) => String(g.id));
  const fallbackIds = (result.sameAuthor || [])
    .filter((g) => g.fallbackKept)
    .map((g) => String(g.id));
  const allClassified = ['translations', 'series', 'related', 'sameAuthor'].some((key) =>
    (result[key] || []).some((gallery) => String(gallery.id) === 'same1'),
  );
  assert.ok(allClassified, 'confirmed same author is classified into one of the buckets');
  assert.ok(!relatedIds.includes('other1'), 'different author must not enter related');
  assert.ok(!relatedIds.includes('noauth1'), 'unknown author must not enter related');
  assert.ok(titleOnlyIds.includes('other1') || titleOnlyIds.includes('noauth1'));
  assert.ok(
    !fallbackIds.includes('other1') && !fallbackIds.includes('noauth1'),
    'titleOnly items must not be duplicated into the fallback bucket',
  );
});

test('ellipsis-numbered parts are parsed as series entries', () => {
  const english = H.parseSeries(
    'Iede Shite Uchi ni Kita Beit no Kouhai ga Erosugita node...2',
  );
  assert.ok(english, 'english ellipsis part parsed');
  assert.equal(english.index, 2);
  const japanese = H.parseSeries(
    '家出してウチに来たバイトの後輩がエロすぎたので…2',
  );
  assert.ok(japanese, 'japanese ellipsis part parsed');
  assert.equal(japanese.index, 2);

  const tags = [{ id: 1, type: 'artist', name: 'yamakonbu', slug: '', url: '' }];
  const make = (id, en, jp, pages) => ({
    id,
    source: 'nhentai',
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: en },
    pages,
    artists: ['yamakonbu'],
    tags,
    languages: ['translated', 'chinese'],
    pageUrls: ['https://example.test/1.jpg'],
  });
  const current = make(
    528405,
    '[Yamakon-ya (Yamakonbu)] Iede Shite Uchi ni Kita Beit no Kouhai ga Erosugita node…',
    '[山紺屋 (やまこんぶ)] 家出してウチに来たバイトの後輩がエロすぎたので… [中国翻訳] [DL版]',
    88,
  );
  const part2 = make(
    623840,
    '[Yamakon-ya (Yamakonbu)] Iede Shite Uchi ni Kita Beit no Kouhai ga Erosugita node...2',
    '[山紺屋 (やまこんぶ)] 家出してウチに来たバイトの後輩がエロすぎたので…2 [中国翻訳] [DL版]',
    112,
  );
  const samePart = make(
    515751,
    '[Yamakon-ya (Yamakonbu)] Iede Shite Uchi ni Kita Beit no Kouhai ga Erosugita node…',
    '[山紺屋 (やまこんぶ)] 家出してウチに来たバイトの後輩がエロすぎたので… [DL版]',
    88,
  );
  const result = plain(
    H.buildNhentaiResult(
      current,
      new Map([
        ['623840', { gallery: part2 }],
        ['515751', { gallery: samePart }],
      ]),
    ),
  );
  const translationIds = (result.translations || []).map((g) => String(g.id));
  const seriesIds = (result.series || []).map((g) => String(g.id));
  assert.ok(!translationIds.includes('623840'), 'part 2 is not a translation of part 1');
  assert.ok(seriesIds.includes('623840'), 'part 2 goes to series');
  assert.ok(translationIds.includes('515751'), 'same-part edition stays a translation');
});

test('compilation suffix is stripped for search', () => {
  assert.equal(H.stripCompilationSuffix('おもいでせっくす総集編'), 'おもいでせっくす');
  assert.equal(H.stripCompilationSuffix('[アクアドロップ (三上ミカ)] おもいでせっくす総集編 [DL版]'), 'おもいでせっくす');
  assert.equal(H.stripCompilationSuffix('作品名 完全版'), '作品名');
  assert.equal(H.stripCompilationSuffix('Omoide Sex Soushuuhen'), 'Omoide Sex');
  assert.equal(H.stripCompilationSuffix('普通の作品名'), '');
});

test('series output keeps all entries and sorts by index', () => {
  const tags = [{ id: 1, type: 'artist', name: 'kamizuki shiki', slug: '', url: '' }];
  const make = (id, en, jp, pages) => ({
    id,
    source: 'nhentai',
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: en },
    pages,
    artists: ['kamizuki shiki'],
    tags,
    languages: ['japanese'],
    pageUrls: ['https://example.test/1.jpg'],
  });
  const current = make(
    1000,
    '[Kamishiki] Ocha Shimasen ka? 10',
    '[かみしき] お茶しませんか 10',
    50,
  );
  const collected = new Map();
  for (let index = 1; index <= 45; index += 1) {
    if (index === 10) continue;
    const id = 2000 + index;
    collected.set(String(id), {
      gallery: make(
        id,
        `[Kamishiki] Ocha Shimasen ka? ${index}`,
        `[かみしき] お茶しませんか ${index}`,
        20 + index,
      ),
    });
  }
  const result = plain(H.buildNhentaiResult(current, collected));
  assert.ok((result.series || []).length > 32, 'series is not capped at 32');
  const indexes = (result.series || [])
    .map((gallery) => {
      const parsed = H.parseSeries(H.coreTitle(gallery.englishTitle || ''));
      return parsed ? parsed.index : null;
    })
    .filter((value) => value != null);
  const sorted = indexes.slice().sort((a, b) => a - b);
  assert.deepEqual(indexes, sorted, 'series sorted by index');
  assert.ok(indexes.includes(2), 'part 2 is kept');
});

test('unmatched candidates are kept in titleOnly', () => {
  const current = {
    id: 'cur',
    source: 'nhentai',
    englishTitle: 'Ocha Shimasen ka? 10',
    japaneseTitle: 'お茶しませんか 10',
    title: { english: 'Ocha Shimasen ka? 10', japanese: 'お茶しませんか 10', pretty: '' },
    pages: 50,
    artists: ['kamizuki shiki'],
    tags: [{ id: 1, type: 'artist', name: 'kamizuki shiki', slug: '', url: '' }],
    languages: ['japanese'],
    pageUrls: ['x'],
  };
  const unknownCandidate = {
    id: 'unknown',
    source: 'nhentai',
    englishTitle: 'Completely Different Title',
    japaneseTitle: '全然違うタイトル',
    title: { english: 'Completely Different Title', japanese: '全然違うタイトル', pretty: '' },
    pages: 20,
    artists: [],
    tags: [],
    languages: [],
    pageUrls: [],
    lightweight: true,
  };
  const otherCandidate = {
    id: 'other',
    source: 'nhentai',
    englishTitle: 'Another Work',
    japaneseTitle: '別の作品',
    title: { english: 'Another Work', japanese: '別の作品', pretty: '' },
    pages: 20,
    artists: ['someone else'],
    tags: [{ id: 2, type: 'artist', name: 'someone else', slug: '', url: '' }],
    languages: ['japanese'],
    pageUrls: ['x'],
  };
  const tiers = H.splitRelatedTiers(current, [unknownCandidate, otherCandidate]);
  const ids = [...tiers.high, ...tiers.low, ...tiers.titleOnly].map((gallery) => String(gallery.id));
  assert.ok(ids.includes('unknown'), 'unmatched candidate is kept');
  assert.ok(ids.includes('other'), 'other candidate is kept');
});

test('related-source candidates are tagged for the related section', () => {
  const make = (id, en, jp, pages) => ({
    id,
    source: 'nhentai',
    englishTitle: en,
    japaneseTitle: jp,
    title: { english: en, japanese: jp, pretty: en },
    pages,
    artists: ['kamizuki shiki'],
    tags: [{ id: 1, type: 'artist', name: 'kamizuki shiki', slug: '', url: '' }],
    languages: ['japanese'],
    pageUrls: ['https://example.test/1.jpg'],
  });
  const current = make(1000, '[Kamishiki] Ocha Shimasen ka? 10', '[かみしき] お茶しませんか 10', 50);
  const related = { ...make(2000, 'Totally Unrelated Recommendation', '全然関係ない推薦', 30), artists: ['someone else'], tags: [{ id: 9, type: 'artist', name: 'someone else', slug: '', url: '' }] };
  const search = { ...make(3000, 'Another Unrelated Work', '別の作品', 20), artists: ['other artist'], tags: [{ id: 10, type: 'artist', name: 'other artist', slug: '', url: '' }] };
  const collected = new Map([
    ['2000', { gallery: related, source: 'related' }],
    ['3000', { gallery: search, source: 'search' }],
  ]);
  const result = plain(H.buildNhentaiResult(current, collected));
  const titleOnly = result.titleOnly || [];
  const relatedEntry = titleOnly.find((gallery) => String(gallery.id) === '2000');
  const searchEntry = titleOnly.find((gallery) => String(gallery.id) === '3000');
  assert.ok(relatedEntry, 'related candidate is kept in titleOnly');
  assert.ok(relatedEntry.relatedSource, 'related candidate carries relatedSource flag');
  assert.ok(searchEntry, 'search candidate is kept');
  assert.ok(!searchEntry.relatedSource, 'search candidate has no relatedSource flag');
});

/* --- 18comic source adapter (mobile API + image de-scramble) --- */

const jmFixture = (name) =>
  JSON.parse(readFileSync(join(here, 'fixtures', name), 'utf8'));

test('18comic md5 matches RFC 1321 vectors', () => {
  assert.equal(H.jmMd5Hex(''), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(H.jmMd5Hex('abc'), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(
    H.jmMd5Hex('The quick brown fox jumps over the lazy dog'),
    '9e107d9d372bb6826bd81d3542a419d6',
  );
});

test('18comic API payload decrypts with the ts-derived AES key', () => {
  const raw = jmFixture('jm-search-raw.json');
  assert.equal(raw.body.code, 200);
  const bytes = Uint8Array.from(H.jmDecryptPayload(raw.ts, raw.body.data));
  const data = JSON.parse(new TextDecoder().decode(bytes));
  assert.equal(data.total, 264);
  assert.ok(Array.isArray(data.content) && data.content.length > 0);
  assert.ok(data.content.some((item) => String(item.author).includes('MANA')));
});

test('18comic scramble block count follows the ported algorithm', () => {
  const md5 = (text) => createHash('md5').update(text, 'utf8').digest('hex');
  assert.equal(H.jmBlockNum(220980, 1000, '00001'), 0);
  assert.equal(H.jmBlockNum(1000, 2000, '00001'), 10);
  const smallHash = md5('30000000001');
  assert.equal(
    H.jmBlockNum(100000, 300000, '00001'),
    (smallHash.charCodeAt(31) % 10) * 2 + 2,
  );
  const largeHash = md5('148201900001');
  assert.equal(
    H.jmBlockNum(100000, 1482019, '00001'),
    (largeHash.charCodeAt(31) % 8) * 2 + 2,
  );
});

test('18comic image strips are recombined like stitch_img', () => {
  const width = 1;
  const height = 10;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    data[y * 4] = y;
    data[y * 4 + 1] = y;
    data[y * 4 + 2] = y;
    data[y * 4 + 3] = 255;
  }
  const output = H.jmStitchRgba(width, height, 3, data);
  const rows = Array.from({ length: height }, (_, y) => output[y * 4]);
  assert.deepEqual(rows, [6, 7, 8, 9, 3, 4, 5, 0, 1, 2]);
});

test('18comic album/chapter fixtures become a downloadable gallery', () => {
  const album = jmFixture('jm-album.json');
  const chapter = jmFixture('jm-chapter.json');
  const gallery = plain(H.jmBuildGallery(album, chapter, 220980, chapter.id));
  assert.ok(gallery, 'gallery built');
  assert.equal(gallery.source, '18comic');
  assert.equal(gallery.id, chapter.id);
  assert.equal(gallery.pages, chapter.images.length);
  assert.equal(gallery.artists[0], 'MANA');
  assert.equal(gallery.languages[0], 'chinese');
  assert.ok(gallery.tags.some((tag) => tag.type === 'parody'));
  assert.ok(gallery.pageUrls[0].includes(`/media/photos/${chapter.id}/00001.webp`));
  assert.equal(gallery.jm.blockNums.length, chapter.images.length);
  assert.equal(gallery.jm.pageExts[0], 'jpg');
  assert.ok(gallery.url.includes(`/photo/${chapter.id}/`));
  const md5Hex = createHash('md5')
    .update(`${chapter.id}00001`, 'utf8')
    .digest('hex');
  assert.equal(
    gallery.jm.blockNums[0],
    (md5Hex.charCodeAt(31) % 8) * 2 + 2,
  );
});

test('18comic related works fall back to the album cover URL', () => {
  const related = plain(
    H.jmRelatedGallery({ id: 150, image: '', author: 'someone', name: 'Related Work' }),
  );
  assert.ok(related);
  assert.equal(
    related.coverUrl,
    'https://cdn-msp.jmdanjonproxy.vip/media/albums/150.jpg',
  );
  assert.equal(related.thumbUrl, related.coverUrl);
});

test('series arc subtitles are extracted without numeric indices', () => {
  const english = H.seriesArcPart('Tanetsuke Nikki ~Inaka Hen~');
  assert.equal(english.base, 'Tanetsuke Nikki');
  assert.equal(english.part, 'Inaka Hen');
  const japanese = H.seriesArcPart('[もふまんじゅう (ぴろまゆ)] 種付け日記〜田舎編〜 [DL版]');
  assert.equal(japanese.base, '種付け日記');
  assert.equal(japanese.part, '田舎編');
  const spaced = H.seriesArcPart('種付け日記 学園編');
  assert.equal(spaced.base, '種付け日記');
  assert.equal(spaced.part, '学園編');
  const longPart = H.seriesArcPart(
    '種付け日記 〜政府公認で好きな子に種付け出来る話〜',
  );
  assert.equal(longPart.base, '種付け日記');
  assert.equal(longPart.part, '政府公認で好きな子に種付け出来る話');
});

test('arc-subtitle parts become series entries, not translations', () => {
  const make = (id, en, jp, pages) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'piro mayu' },
        { type: 'category', name: 'doujinshi' },
      ],
      images: { pages: [] },
    });
  const current = make(
    700183,
    '[Mofumanjuu (Piro Mayu)] Tanetsuke Nikki ~Inaka Hen~ [Digital]',
    '[もふまんじゅう (ぴろまゆ)] 種付け日記〜田舎編〜 [DL版]',
    68,
  );
  const entries = [
    make(
      505854,
      '[Mofumanjuu (Piro Mayu)] Tanetsuke Nikki ~Gakuen Hen~',
      '[もふまんじゅう (ぴろまゆ)] 種付け日記〜学園編〜',
      71,
    ),
    make(
      509507,
      '[Mofumanjuu (Piro Mayu)] Tanetsuke Nikki ~Gakuen Hen~ [Chinese] [白杨汉化组]',
      '[もふまんじゅう (ぴろまゆ)] 種付け日記〜学園編〜 [中国翻訳]',
      73,
    ),
    make(
      539500,
      '[Mofumanjuu (Piro Mayu)] Tanetsuke Nikki ~Resort Hen~ [Digital]',
      '[もふまんじゅう (ぴろまゆ)] 種付け日記〜リゾート編〜 [DL版]',
      63,
    ),
    make(
      461659,
      '[mofumanjuu (piro mayu)] Taneduke Diary ~Seifu Kounin de Suki na Ko ni Tanetsuke Dekiru Hanashi~ [Digital]',
      '[もふまんじゅう (ぴろまゆ)] 種付け日記 〜政府公認で好きな子に種付け出来る話〜 [DL版]',
      62,
    ),
    make(
      515931,
      'Breeding Diary (School Edition) [Tanetsuke Nikki (Gakuen-hen)]',
      '種付け日記 学園編',
      72,
    ),
    make(
      648701,
      '[Piro Mayu] Koakuma Secret (COMIC ExE 69) [Chinese] [Digital]',
      '[ぴろまゆ] 小悪魔シークレット (コミック エグゼ 69) [中国翻訳] [DL版]',
      38,
    ),
  ];
  const collected = new Map(
    entries.map((gallery) => [String(gallery.id), { gallery, source: 'search' }]),
  );
  const result = plain(H.buildNhentaiResult(current, collected));
  const seriesIds = result.series.map((gallery) => String(gallery.id));
  for (const id of ['505854', '509507', '539500', '461659', '515931']) {
    assert.ok(seriesIds.includes(id), `${id} should be classified as series`);
  }
  assert.ok(!seriesIds.includes('648701'), 'unrelated work stays out of series');
  assert.equal(result.translations.length, 0);
  const gakuen = result.series.find((gallery) => String(gallery.id) === '505854');
  assert.equal(gakuen.seriesBaseKey, '種付け日記');
  assert.equal(gakuen.seriesPart, '学園編');
  const schoolEdition = result.series.find(
    (gallery) => String(gallery.id) === '515931',
  );
  assert.equal(schoolEdition.seriesPart, '学園編');
  assert.ok(
    (result.sameAuthor || []).some((gallery) => String(gallery.id) === '648701'),
    'unrelated same-author work stays in sameAuthor',
  );
});

test('bridge classification tags series arc parts for Zeri/HanimeOne', () => {
  const make = (id, en, jp, pages) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'piro mayu' },
        { type: 'category', name: 'doujinshi' },
      ],
      images: { pages: [] },
    });
  const current = make(
    700183,
    '[Mofumanjuu (Piro Mayu)] Tanetsuke Nikki ~Inaka Hen~ [Digital]',
    '[もふまんじゅう (ぴろまゆ)] 種付け日記〜田舎編〜 [DL版]',
    68,
  );
  const galleries = [
    make(
      505854,
      '[Mofumanjuu (Piro Mayu)] Tanetsuke Nikki ~Gakuen Hen~',
      '[もふまんじゅう (ぴろまゆ)] 種付け日記〜学園編〜',
      71,
    ),
    make(
      539500,
      '[Mofumanjuu (Piro Mayu)] Tanetsuke Nikki ~Resort Hen~ [Digital]',
      '[もふまんじゅう (ぴろまゆ)] 種付け日記〜リゾート編〜 [DL版]',
      63,
    ),
    make(
      648701,
      '[Piro Mayu] Koakuma Secret (COMIC ExE 69) [Chinese] [Digital]',
      '[ぴろまゆ] 小悪魔シークレット (コミック エグゼ 69) [中国翻訳] [DL版]',
      38,
    ),
  ];
  const result = plain(
    H.classifyBridgeResults(current, galleries, {
      maxRelated: 60,
      guessedCreatorConflict: true,
    }),
  );
  const seriesIds = result.series.map((gallery) => String(gallery.id));
  assert.ok(seriesIds.includes('505854'));
  assert.ok(seriesIds.includes('539500'));
  assert.ok(!seriesIds.includes('648701'));
  assert.equal(result.translations.length, 0);
  const gakuen = result.series.find((gallery) => String(gallery.id) === '505854');
  const resort = result.series.find((gallery) => String(gallery.id) === '539500');
  assert.equal(gakuen.seriesPart, '学園編');
  assert.equal(resort.seriesPart, 'リゾート編');
  assert.equal(gakuen.seriesBaseKey, '種付け日記');
});

test('romaji part markers are extracted as series arc parts', () => {
  const kouhen = H.seriesArcPart(
    '[Fuguta-ke] Kyonyuu no Tomodachi to Tsukiau made no Hanashi Kouhen',
  );
  assert.equal(kouhen.base, 'Kyonyuu no Tomodachi to Tsukiau made no Hanashi');
  assert.equal(kouhen.part, 'Kouhen');
  const chuuhen = H.seriesArcPart(
    '[Fuguta-ke] Kyonyuu no Tomodachi to Tsukiau made no Hanashi Chuuhen | The Story of How I Started',
  );
  assert.equal(chuuhen.part, 'Chuuhen');
  const japanese = H.seriesArcPart(
    '[フグタ家] 巨乳の友達と付き合うまでの話 前編 [中国翻訳]',
  );
  assert.equal(japanese.part, '前編');
  // Same part written in romaji and Japanese must share the grouping key.
  assert.equal(
    kouhen.partKey,
    H.seriesArcPart('巨乳の友達と付き合うまでの話 後編').partKey,
  );
  assert.equal(
    japanese.partKey,
    H.seriesArcPart('巨乳の友達と付き合うまでの話 Zenpen').partKey,
  );
});

test('part vs full editions move romaji parts into the series bucket', () => {
  const make = (id, en, pages) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: en, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'fuguta-ke' },
        { type: 'category', name: 'doujinshi' },
      ],
      images: { pages: [] },
    });
  const base = 'Kyonyuu no Tomodachi to Tsukiau made no Hanashi';
  const current = make(
    694098,
    `[Fuguta-ke] ${base} [Chinese] [Digital]`,
    296,
  );
  const entries = [
    make(503073, `[Fuguta-ke] ${base} Zenpen [Chinese]`, 62),
    make(569692, `[Fuguta-ke] ${base} Zenpen [English]`, 62),
    make(507263, `[Fuguta-ke] ${base} Kouhen [Chinese]`, 71),
    make(616893, `[Fuguta-ke] ${base} Kouhen [English]`, 71),
    make(613865, `[Fuguta-ke] ${base} Chuuhen | The Story of How I Started`, 67),
    make(652244, `[Fuguta-ke] ${base} | Maybe We'll Start Dating Someday [English]`, 279),
    make(685324, '[Fuguta-ke] Minna ga Dare kato Tsukiaeru Made no Hanashi', 149),
  ];
  const collected = new Map(
    entries.map((gallery) => [String(gallery.id), { gallery, source: 'search' }]),
  );
  const result = plain(H.buildNhentaiResult(current, collected));
  const seriesIds = result.series.map((gallery) => String(gallery.id));
  const translationIds = result.translations.map((gallery) => String(gallery.id));
  for (const id of ['503073', '569692', '507263', '616893', '613865']) {
    assert.ok(seriesIds.includes(id), `${id} should be series`);
  }
  assert.ok(translationIds.includes('652244'), 'full English edition stays a translation');
  assert.ok(!translationIds.includes('503073'), 'Zenpen is not a translation');
  assert.ok(
    (result.sameAuthor || []).some((gallery) => String(gallery.id) === '685324'),
    'different work by the same author stays in sameAuthor',
  );
});

test('18comic chapter candidates stay lightweight and hydratable', () => {
  const chapter = H.jmChapterGallery({ id: 12345, name: '第 1 话' }, 999);
  assert.equal(chapter.source, '18comic');
  assert.equal(chapter.lightweight, true);
  assert.equal(chapter.jm.chapterId, 12345);
  assert.equal(chapter.jm.albumId, 999);
  assert.equal(chapter.pageUrls.length, 0);
  assert.equal(chapter.pages, 0);
});

test('18comic search hits map to lightweight candidates', () => {
  const gallery = H.jmSearchResultGallery({
    id: 777,
    author: '作者A，作者B',
    name: '[作者A] 标题 [中文]',
    image: '/media/photos/777.jpg',
  });
  assert.equal(gallery.source, '18comic');
  assert.equal(gallery.lightweight, true);
  assert.equal(gallery.jm.albumId, 777);
  assert.equal(gallery.artists.length, 2);
  assert.ok(gallery.coverUrl.includes('777'));
  assert.deepEqual(plain(gallery.languages), ['chinese']);
});

test('18comic album and chapter URLs are recognised', () => {
  sandbox.location.pathname = '/album/123456/';
  assert.equal(H.jmCurrentAlbumId(), 123456);
  assert.equal(H.jmCurrentChapterId(), 0);
  sandbox.location.pathname = '/photo/654321/';
  assert.equal(H.jmCurrentChapterId(), 654321);
  assert.equal(H.jmCurrentAlbumId(), 0);
  sandbox.location.pathname = '/g/761/';
});

test('18comic domain server payload decrypts to API domains', () => {
  const text = readFileSync(join(here, 'fixtures', 'jm-domain-server.txt'), 'utf8');
  const domains = plain(H.jmDecryptDomainServerText(text));
  assert.ok(domains.includes('www.cdngwc.net'));
  assert.ok(domains.includes('www.cdnutc.cc'));
  assert.ok(domains.length >= 4);
  assert.equal(H.jmNormDomain('https://WWW.CDNGWC.NET/path'), 'www.cdngwc.net');
  assert.equal(H.jmNormDomain('ftp://x'), '');
});

test('alias-tail titles parse the same arc part before and after "|"', () => {
  const withAlias =
    '[Himitsukessya Usagi (Dancyo)] Oyashiki Wonderful Life ~ Maid Saiyou da to Omottara, Inu ni Saremashita ~ | 宅邸的不可思议生活 [Chinese] [Digital]';
  const withoutAlias =
    '[Himitsukessya Usagi (Dancyo)] Oyashiki Wonderful Life ~ Maid Saiyou da to Omottara, Inu ni Saremashita ~ [Digital]';
  const a = H.seriesArcPart(withAlias);
  const b = H.seriesArcPart(withoutAlias);
  assert.ok(a && b);
  assert.equal(a.baseKey, b.baseKey);
  assert.equal(a.partKey, b.partKey);
});

test('same work with alias-tail title stays a translation, not a series part', () => {
  const make = (id, en, jp, pages) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'dancyo' },
        { type: 'group', name: 'himitsukessya usagi' },
      ],
      images: { pages: [] },
    });
  const enBase =
    '[Himitsukessya Usagi (Dancyo)] Oyashiki Wonderful Life ~ Maid Saiyou da to Omottara, Inu ni Saremashita ~';
  const jpBase =
    '[秘密結社うさぎ (だんちょ)] お屋敷わんだふるライフ～メイド採用だと思ったら、犬にされました～';
  const current = make(
    675872,
    `${enBase} | 宅邸的不可思议生活 [Chinese] [白杨汉化组] [Digital]`,
    `${jpBase} [中国翻訳] [DL版]`,
    31,
  );
  const candidates = [
    make(674712, `${enBase} [Digital]`, `${jpBase} [DL版]`, 30),
    make(
      675728,
      `${enBase} [English] [Digital]`,
      `${jpBase} [英訳] [DL版]`,
      30,
    ),
  ];
  const collected = new Map(
    candidates.map((gallery) => [String(gallery.id), { gallery, source: 'search' }]),
  );
  const result = plain(H.buildNhentaiResult(current, collected));
  const seriesIds = result.series.map((gallery) => String(gallery.id));
  const translationIds = result.translations.map((gallery) => String(gallery.id));
  assert.deepEqual(seriesIds, []);
  assert.ok(translationIds.includes('674712'));
  assert.ok(translationIds.includes('675728'));
});

test('scan payload drops lowRelated duplicates already in sameAuthor', () => {
  const make = (id) =>
    H.normalizeGallery({
      id,
      title: { english: `Work ${id}`, japanese: `作品${id}`, pretty: `Work ${id}` },
      num_pages: 10,
      tags: [{ type: 'artist', name: 'a' }],
      images: { pages: [] },
    });
  const result = {
    translations: [],
    series: [],
    highRelated: [],
    lowRelated: [make(1), make(2), make(3)],
    sameAuthor: [make(1), make(2)],
    titleOnly: [],
    magazineIssues: [],
    authorMagazineIssues: [],
  };
  const payload = plain(H.buildScanPayload(result, false));
  assert.deepEqual(
    payload.lowRelated.map((gallery) => String(gallery.id)),
    ['3'],
  );
  assert.deepEqual(
    payload.sameAuthor.map((gallery) => String(gallery.id)),
    ['1', '2'],
  );
});

test('18comic album chapters merge into one downloadable gallery', () => {
  const album = JSON.parse(readFileSync(join(here, 'fixtures', 'jm-album.json'), 'utf8'));
  const chapter = JSON.parse(readFileSync(join(here, 'fixtures', 'jm-chapter.json'), 'utf8'));
  const single = H.jmBuildGallery(album, chapter, 220980, chapter.id);
  const combined = plain(
    H.jmCombineChapterGalleries(album, [
      { chapter, scrambleId: 220980 },
      { chapter, scrambleId: 220980 },
    ]),
  );
  const expected = (single.pageUrls || []).length * 2;
  assert.ok(expected > 0);
  assert.equal(combined.pages, expected);
  assert.equal(combined.pageUrls.length, expected);
  assert.equal(combined.jm.files.length, expected);
  assert.equal(combined.jm.chapterIds.length, expected);
  assert.equal(combined.jm.combined, true);
  assert.equal(combined.englishTitle, album.name);
});

test('18comic cookie header is normalized and deduped', () => {
  assert.equal(H.jmNormalizeCookie('a=1; b=2; a=1'), 'a=1; b=2');
  assert.equal(H.jmNormalizeCookie(' AVS=x ; '), 'AVS=x');
});

test('18comic author results are filtered by the author field', () => {
  assert.equal(
    H.jmGalleryMatchesAuthor({ artists: ['秘密結社うさぎ (だんちょ)'] }, 'だんちょ'),
    true,
  );
  assert.equal(H.jmGalleryMatchesAuthor({ artists: ['Hn.03(だんちょ)'] }, 'だんちょ'), true);
  assert.equal(H.jmGalleryMatchesAuthor({ artists: ['Hornwood'] }, 'だんちょ'), false);
  assert.equal(H.jmGalleryMatchesAuthor({ artists: ['だんちょねこ'] }, 'だんちょ'), false);
  assert.equal(H.jmGalleryMatchesAuthor({ artists: [] }, 'だんちょ'), false);
});

test('18comic same-title versions are detected for the translations bucket', () => {
  const left =
    'お屋敷わんだふるライフ～メイド採用だと思ったら、犬にされました～ [中國翻譯] [DL版]';
  const right = 'お屋敷わんだふるライフ～メイド採用だと思ったら、犬にされました～ [DL版]';
  assert.equal(H.jmTitlesLikelySame(left, right), true);
  assert.equal(
    H.jmTitlesLikelySame('完全に違う作品タイトル', 'Another Completely Different Work'),
    false,
  );
});

test('18comic image output format defaults to jpeg and switches to png', () => {
  assert.equal(H.jmImageOutputFormat(), 'jpeg');
  assert.equal(H.jmSetImageOutputFormat('png'), 'png');
  assert.equal(H.jmSetImageOutputFormat('jpeg'), 'jpeg');
  assert.equal(H.jmSetImageOutputFormat('anything'), 'jpeg');
});

test('hydration rate-limit retry backoff grows and caps', () => {
  assert.equal(H.hydrateRetryDelay(1), 30000);
  assert.equal(H.hydrateRetryDelay(2), 60000);
  assert.equal(H.hydrateRetryDelay(3), 120000);
  assert.equal(H.hydrateRetryDelay(5), 480000 > 300000 ? 300000 : 480000);
  assert.equal(H.hydrateRetryDelay(99), 300000);
  assert.equal(H.hydrateRetryDelay(0), 30000);
});

test('missing artist tag is inferred and numbered sequels join the series', () => {
  const make = (id, en, jp, pages, artists = []) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        ...artists.map((name) => ({ type: 'artist', name })),
        { type: 'category', name: 'doujinshi' },
      ],
      images: { pages: [] },
    });
  const current = make(
    588541,
    '【むら茶木】新刊這麼×××都是因為小精靈的錯',
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです [中国翻訳]',
    93,
    [],
  );
  const entries = [
    make(
      551315,
      '[Murasaki-ya (Murasaki)] Shinkan ga xxx Nano wa Uriko no Sei desu',
      '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです',
      91,
      [],
    ),
    make(
      672982,
      '[Murasaki-ya (Murasaki)] Shinkan ga xxx Nano wa Uriko no Sei desu 2',
      '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです2',
      192,
      ['murasaki'],
    ),
    make(
      700001,
      'Something Entirely Different About Friends',
      '[別の作者] まったく別の作品',
      30,
      ['someone-else'],
    ),
  ];
  const collected = new Map(
    entries.map((gallery) => [String(gallery.id), { gallery, source: 'search' }]),
  );
  const result = plain(H.buildNhentaiResult(current, collected));
  assert.equal(result.current?.inferredCreator || current.inferredCreator, 'murasaki');
  const translationIds = result.translations.map((gallery) => String(gallery.id));
  const seriesIds = result.series.map((gallery) => String(gallery.id));
  assert.ok(translationIds.includes('551315'), 'same work joins translations');
  assert.ok(seriesIds.includes('672982'), 'numbered sequel joins series');
  const sequel = result.series.find((gallery) => String(gallery.id) === '672982');
  assert.equal(sequel.seriesPart, 'vol2');
  assert.ok(!translationIds.includes('672982'));
  assert.ok(!seriesIds.includes('700001'));
  const sameWork = result.translations.find(
    (gallery) => String(gallery.id) === '551315',
  );
  assert.equal(sameWork.inferredCreator, 'murasaki');
  assert.equal(sameWork.inferredCreatorSource, 'むら茶木');
});

test('nhentai query variants normalize apostrophes and glued digits', () => {
  const english = H.nhentaiTitleQueryVariants(
    "It's My Sale Assistant's Fault That My New Publication is XXX 2",
  );
  const englishQueries = english.map((item) => item.query);
  assert.ok(
    englishQueries.includes(
      '"It My Sale Assistant Fault That My New Publication is XXX 2"',
    ),
  );
  assert.ok(
    englishQueries.some((query) => query.includes('"It My Sale Assistant Fault')),
  );
  const japanese = H.nhentaiTitleQueryVariants('新刊が×××なのは売り子のせいです2');
  const japaneseQueries = japanese.map((item) => item.query);
  assert.ok(japaneseQueries.includes('"新刊が×××なのは売り子のせいです 2"'));
  assert.ok(japaneseQueries.includes('"新刊が×××なのは売り子のせいです"'));
});

test('candidate title follow-up uses another version translated title', () => {
  const make = (id, en, jp, artists = []) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: 100,
      tags: [
        ...artists.map((name) => ({ type: 'artist', name })),
        { type: 'category', name: 'doujinshi' },
      ],
      images: { pages: [] },
    });
  const current = make(
    588541,
    '【むら茶木】新刊這麼×××都是因為小精靈的錯',
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです [中国翻訳]',
  );
  const translated = make(
    646471,
    "[Murasaki-ya (Murasaki)] It's My Sale Assistant's Fault That My New Publication is XXX. [English] [Digital]",
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです [英訳] [DL版]',
    ['murasaki'],
  );
  const collected = new Map([
    [String(translated.id), { gallery: translated, source: 'search' }],
  ]);
  const followUps = H.candidateTitleFollowUpQueries(
    current,
    collected,
    new Set(),
    6,
  );
  assert.ok(
    followUps.some((item) =>
      item.query.includes('It My Sale Assistant Fault That My New Publication'),
    ),
    'translated English title variant is queued',
  );
});

test('title purification handles multiple brackets and mixed-script aliases', () => {
  const gallery = H.normalizeGallery({
    id: 646988,
    title: {
      english:
        '[全彩乱涂机上色][Sabaku] Sekirei-chan to Boku | 鶺鴒美眉與我 [Chinese][Colorized][Decensored] [Digital]',
      japanese:
        '[全彩乱涂机上色][砂漠] セキレイちゃんと僕 [中国翻訳] [無修正] [DL版]',
      pretty: 'Sekirei-chan to Boku | 鶺鴒美眉與我',
    },
    tags: [
      { type: 'artist', name: 'sabaku', slug: 'sabaku' },
      { type: 'language', name: 'chinese', slug: 'chinese' },
    ],
    images: { pages: [] },
  });
  const purified = H.purifyGalleryTitle(gallery);
  const englishRoles = purified.english.segments.map((seg) => seg.role);
  assert.ok(englishRoles.includes('bracketHint'));
  assert.ok(englishRoles.includes('bracketCreator'));
  assert.equal(purified.english.aliases.length, 2);
  assert.ok(
    purified.english.aliases.some(
      (alias) => alias.text === 'Sekirei-chan to Boku' && alias.script === 'latin',
    ),
  );
  assert.ok(
    purified.english.aliases.some(
      (alias) => alias.text === '鶺鴒美眉與我' && alias.script === 'chinese',
    ),
  );
  assert.deepEqual(Array.from(purified.english.decorations), [
    'Chinese',
    'Colorized',
    'Decensored',
    'Digital',
  ]);
});

test('title purification splits single-bracket artist and pipe aliases', () => {
  const gallery = H.normalizeGallery({
    id: 687520,
    title: {
      english:
        '[Sabaku] Sekirei-chan to Boku | Me and Sekirei-chan [English] [Decensored] [MTL]',
      japanese: '[砂漠] セキレイちゃんと僕 [英訳] [無修正] [DL版]',
      pretty: 'Sekirei-chan to Boku | Me and Sekirei-chan',
    },
    tags: [{ type: 'artist', name: 'sabaku', slug: 'sabaku' }],
    images: { pages: [] },
  });
  const purified = H.purifyGalleryTitle(gallery);
  const creator = purified.english.segments.find(
    (seg) => seg.role === 'bracketCreator',
  );
  assert.equal(creator.text, 'Sabaku');
  assert.deepEqual(
    Array.from(purified.english.aliases, (alias) => alias.text),
    ['Sekirei-chan to Boku', 'Me and Sekirei-chan'],
  );
  assert.ok(H.isShortTitle('XXX', 'latin'));
  assert.ok(!H.isShortTitle('Sekirei-chan to Boku', 'latin'));
});

test('search aliases keep core and volume-less base per script', () => {
  const gallery = H.normalizeGallery({
    id: 672982,
    title: {
      english:
        '[Murasaki-ya (Murasaki)] Shinkan ga xxx Nano wa Uriko no Sei desu 2',
      japanese:
        '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです2',
      pretty: 'Shinkan ga xxx Nano wa Uriko no Sei desu 2',
    },
    tags: [{ type: 'artist', name: 'murasaki', slug: 'murasaki' }],
    images: { pages: [] },
  });
  const aliases = H.buildTitleSearchAliases(gallery);
  assert.ok(
    aliases.some(
      (alias) =>
        alias.script === 'latin' &&
        alias.kind === 'core' &&
        alias.text.includes('Shinkan ga xxx'),
    ),
  );
  assert.ok(
    aliases.some(
      (alias) =>
        alias.script === 'latin' &&
        alias.kind === 'base' &&
        !alias.text.endsWith('2'),
    ),
  );
  assert.ok(
    aliases.some(
      (alias) =>
        alias.script === 'japanese' &&
        alias.kind === 'base' &&
        alias.text.includes('新刊が×××'),
    ),
  );
});

test('cross-language translated alias joins translations/series', () => {
  const make = (id, en, jp, artists = []) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: 150,
      tags: [
        ...artists.map((name) => ({ type: 'artist', name })),
        { type: 'category', name: 'doujinshi' },
      ],
      images: { pages: [] },
    });
  const current = make(
    672982,
    '[Murasaki-ya (Murasaki)] Shinkan ga xxx Nano wa Uriko no Sei desu 2',
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです2',
    ['murasaki'],
  );
  const bridge = make(
    646471,
    "[Murasaki-ya (Murasaki)] It's My Sale Assistant's Fault That My New Publication is XXX. [English] [Digital]",
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです [英訳] [DL版]',
    ['murasaki'],
  );
  const target = make(
    658838,
    "It's My Sale Assistant's Fault That My New Publication is XXX 2",
    'Shinkan ga xxx Nano wa Uriko no Sei desu 2',
    ['murasaki'],
  );
  const collected = new Map([
    [String(bridge.id), { gallery: bridge, source: 'search' }],
    [String(target.id), { gallery: target, source: 'search' }],
  ]);
  const result = plain(H.buildNhentaiResult(current, collected));
  const translationIds = new Set(
    (result.translations || []).map((gallery) => String(gallery.id)),
  );
  const seriesIds = new Set(
    (result.series || []).map((gallery) => String(gallery.id)),
  );
  const relatedIds = new Set(
    [...(result.related || []), ...(result.titleOnly || [])].map((gallery) =>
      String(gallery.id),
    ),
  );
  assert.ok(translationIds.has('658838'));
  assert.ok(!seriesIds.has('658838'));
  assert.ok(!relatedIds.has('658838'));
  assert.equal(
    (result.series || []).find((gallery) => String(gallery.id) === '646471')
      ?.seriesPart,
    'vol1',
  );
});

test('final admission pass drops unrelated collected candidates', () => {
  const current = H.normalizeGallery({
    id: 672982,
    title: {
      english:
        '[Murasaki-ya (Murasaki)] Shinkan ga xxx Nano wa Uriko no Sei desu 2',
      japanese:
        '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです2',
      pretty: 'Shinkan ga xxx Nano wa Uriko no Sei desu 2',
    },
    tags: [{ type: 'artist', name: 'murasaki', slug: 'murasaki' }],
    images: { pages: [] },
  });
  const make = (id, english, japanese, artists) =>
    H.normalizeGallery({
      id,
      title: { english, japanese, pretty: english },
      tags: artists.map((name) => ({ type: 'artist', name })),
      images: { pages: [] },
    });
  const related = make(
    646471,
    "[Murasaki-ya (Murasaki)] It's My Sale Assistant's Fault That My New Publication is XXX.",
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです [英訳]',
    ['murasaki'],
  );
  const magazine = make(
    337865,
    'COMIC Unreal 2020-12 Vol. 88 [Digital]',
    'コミックアンリアル 2020年12月号 Vol.88',
    ['murasaki nyaa'],
  );
  const unresolved = make(
    658838,
    "It's My Sale Assistant's Fault That My New Publication is XXX 2",
    'Shinkan ga xxx Nano wa Uriko no Sei desu 2',
    [],
  );
  const creatorlessNoise = make(
    697266,
    '[Wanpaku Shoujo (2=8)] Onna to Shite Mirareru Kaikan2',
    '',
    [],
  );
  const collected = new Map([
    [String(related.id), { gallery: related, source: 'search' }],
    [String(magazine.id), { gallery: magazine, source: 'search' }],
    [String(unresolved.id), { gallery: unresolved, source: 'search' }],
    [String(creatorlessNoise.id), { gallery: creatorlessNoise, source: 'search' }],
  ]);
  const dropped = plain(H.dropUnrelatedCollected(current, collected));
  assert.ok(dropped.includes('337865'));
  assert.ok(dropped.includes('697266'));
  assert.ok(collected.has('646471'));
  assert.ok(!collected.has('337865'));
  // Creator-less lightweight row matching a known version alias survives.
  assert.ok(collected.has('658838'));
  assert.ok(!collected.has('697266'));
});

test('search alias normalization keeps digits separated and removes apostrophes', () => {
  assert.equal(
    H.normalizeNhentaiQueryText('新刊が×××なのは売り子のせいです2', 'japanese'),
    '新刊が×××なのは売り子のせいです 2',
  );
  assert.equal(
    H.normalizeNhentaiQueryText(
      '彼女の妹が巨乳ミニスカJKで小悪魔系7',
      'japanese',
    ),
    '彼女の妹が巨乳ミニスカ JK で小悪魔系 7',
  );
  assert.equal(
    H.normalizeNhentaiQueryText('隣人は有名配信者6人目', 'japanese'),
    '隣人は有名配信者 6人目',
  );
  assert.equal(
    H.normalizeNhentaiQueryText(
      "It's My Sale Assistant's Fault That My New Publication is XXX 2",
      'latin',
    ),
    'It My Sale Assistant Fault That My New Publication is XXX 2',
  );
  assert.equal(
    H.stripNhentaiVolumeSuffix('新刊が×××なのは売り子のせいです 2'),
    '新刊が×××なのは売り子のせいです',
  );
  assert.equal(
    H.stripNhentaiVolumeSuffix(
      "Her Sister Is a Big-Breasted Little-Devil Miniskirt JK, Vol.",
    ),
    'Her Sister Is a Big-Breasted Little-Devil Miniskirt JK',
  );
  assert.equal(
    H.stripNhentaiVolumeSuffix(
      'Kanojo no Imouto ga Kyonyuu MiniSkir JK de Koakuma-kei Vol. 7',
    ),
    'Kanojo no Imouto ga Kyonyuu MiniSkir JK de Koakuma-kei',
  );
});

test('English-only title match with different Japanese titles is not translation', () => {
  const make = (id, en, jp, pages, tags = []) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'murasaki', slug: 'murasaki' },
        ...tags.map((name) => ({ type: 'tag', name })),
      ],
      images: { pages: [] },
    });
  const current = make(
    672982,
    '[Murasaki-ya (Murasaki)] Shinkan ga xxx Nano wa Uriko no Sei desu 2',
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです2',
    100,
    ['sole female', 'sole male'],
  );
  const sameEnglish = make(
    900001,
    '[Murasaki-ya (Murasaki)] Shinkan ga xxx Nano wa Uriko no Sei desu 2',
    '全く別の作品',
    30,
    [],
  );
  const collected = new Map([
    [String(sameEnglish.id), { gallery: sameEnglish, source: 'search' }],
  ]);
  const result = plain(H.buildNhentaiResult(current, collected));
  const translationIds = (result.translations || []).map((g) => String(g.id));
  assert.ok(!translationIds.includes('900001'));
});

test('Japanese title match with different English title is translation', () => {
  const make = (id, en, jp, pages, tags = []) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'murasaki', slug: 'murasaki' },
        ...tags.map((name) => ({ type: 'tag', name })),
      ],
      images: { pages: [] },
    });
  const current = make(
    672982,
    '[Murasaki-ya (Murasaki)] Shinkan ga xxx Nano wa Uriko no Sei desu 2',
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです2',
    100,
    ['sole female', 'sole male'],
  );
  const sameJapanese = make(
    900002,
    'Another English Translation of the Same Work',
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです2',
    100,
    ['sole female', 'sole male'],
  );
  const collected = new Map([
    [String(sameJapanese.id), { gallery: sameJapanese, source: 'search' }],
  ]);
  const result = plain(H.buildNhentaiResult(current, collected));
  assert.ok(
    (result.translations || []).some((g) => String(g.id) === '900002'),
  );
});

test('alias-only match without extra evidence is not promoted', () => {
  const make = (id, en, jp, pages, tags = []) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'murasaki', slug: 'murasaki' },
        ...tags.map((name) => ({ type: 'tag', name })),
      ],
      images: { pages: [] },
    });
  const current = make(
    672982,
    '[Murasaki-ya (Murasaki)] Shinkan ga xxx Nano wa Uriko no Sei desu 2',
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです2',
    100,
    ['sole female', 'sole male'],
  );
  const bridge = make(
    646471,
    "[Murasaki-ya (Murasaki)] It's My Sale Assistant's Fault That My New Publication is XXX.",
    '[むら茶木屋 (むら茶木)] 新刊が×××なのは売り子のせいです [英訳]',
    100,
    ['sole female', 'sole male'],
  );
  const aliasOnly = make(
    900003,
    "It's My Sale Assistant's Fault That My New Publication is XXX",
    '全く別の作品',
    30,
    [],
  );
  const collected = new Map([
    [String(bridge.id), { gallery: bridge, source: 'search' }],
    [String(aliasOnly.id), { gallery: aliasOnly, source: 'search' }],
  ]);
  const result = plain(H.buildNhentaiResult(current, collected));
  assert.ok(
    !(result.translations || []).some((g) => String(g.id) === '900003'),
  );
});

test('English-only same-series uploads are classified as series', () => {
  const make = (id, en, jp, pages) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'chilt', slug: 'chilt' },
        { type: 'group', name: 'aohimo familia', slug: 'aohimo-familia' },
      ],
      images: { pages: [] },
    });
  const current = make(
    696887,
    '[Aohimo Familia (Chilt, Aohimo)] Kanojo no Imouto ga Kyonyuu MiniSkirt JK de Koakuma-kei 7 [Digital]',
    '[アオヒモファミリア (ちると、あおひも)] 彼女の妹が巨乳ミニスカJKで小悪魔系7 [DL版]',
    62,
  );
  const englishOnly = make(
    657978,
    "[Aohimo Familia (Chilt)] Kanojo no Imouto ga Kyonyuu MiniSkir JK de Koakuma-kei 4 My Girlfriend's Sister is a Busty Deviless in a Miniskirt 4 [Digital] [English] [Decensored]",
    '',
    38,
  );
  const japanese = make(
    578310,
    '[Aohimo Familia (Chilt, Aohimo)] Kanojo no Imouto ga Kyonyuu MiniSkir JK de Koakuma-kei 6',
    '[アオヒモファミリア (ちると、あおひも)] 彼女の妹が巨乳ミニスカJKで小悪魔系6',
    50,
  );
  const collected = new Map([
    [String(englishOnly.id), { gallery: englishOnly, source: 'search' }],
    [String(japanese.id), { gallery: japanese, source: 'search' }],
  ]);
  const result = plain(H.buildNhentaiResult(current, collected));
  assert.ok(
    (result.series || []).some((g) => String(g.id) === '657978'),
    'English-only Vol.4 should be series',
  );
  assert.ok(
    !(result.sameAuthor || []).some((g) => String(g.id) === '657978'),
    'English-only Vol.4 should not be sameAuthor',
  );
  const englishEntry = (result.series || []).find(
    (g) => String(g.id) === '657978',
  );
  const japaneseEntry = (result.series || []).find(
    (g) => String(g.id) === '578310',
  );
  assert.equal(englishEntry.seriesBaseKey, japaneseEntry.seriesBaseKey);
});

test('dual romaji/English title without separator splits into aliases', () => {
  const purified = H.purifyGalleryTitle({
    title: {
      english:
        "[Aohimo Familia (Chilt)] Kanojo no Imouto ga Kyonyuu MiniSkir JK de Koakuma-kei 4 My Girlfriend's Sister is a Busty Deviless in a Miniskirt 4 [English]",
      japanese: '',
    },
    tags: [{ type: 'artist', name: 'chilt', slug: 'chilt' }],
    num_pages: 38,
  });
  assert.equal(purified.english.volume, 4);
  assert.equal(
    purified.english.base,
    'Kanojo no Imouto ga Kyonyuu MiniSkir JK de Koakuma-kei',
  );
  assert.ok(
    purified.english.aliases.some((alias) =>
      alias.text.includes("My Girlfriend's Sister"),
    ),
  );
});

test('raw compilation markers and numeric ranges are detected before coreTitle strips them', () => {
  const make = (id, en, jp, pages) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'chilt', slug: 'chilt' },
        { type: 'group', name: 'aohimo familia', slug: 'aohimo-familia' },
      ],
      images: { pages: [] },
    });
  const current = make(
    696887,
    '[Aohimo Familia (Chilt, Aohimo)] Kanojo no Imouto ga Kyonyuu MiniSkirt JK de Koakuma-kei 7 [Digital]',
    '[アオヒモファミリア (ちると、あおひも)] 彼女の妹が巨乳ミニスカJKで小悪魔系7 [DL版]',
    62,
  );
  const soushuuhen = make(
    586180,
    '[Aohimo Familia (Chilt)] Kanojo no Imouto ga Kyonyuu Mini Suka JK de Shouakuma-kei [Soushuuhen]',
    '[アオヒモファミリア (あおひも)] 彼女の妹が巨乳ミニスカJKで小悪魔系【総集編】[中国翻訳]',
    135,
  );
  const range = make(
    433882,
    '[Aohimo Familia (Chilt, Aohimo)] Kanojo no Imouto ga Kyonyuu MiniSkir JK de Koakuma-kei 1-3',
    '[アオヒモファミリア (ちると)] 彼女の妹が巨乳ミニスカJKで小悪魔系 1~3 [中国翻訳]',
    85,
  );
  const incomplete = make(
    508134,
    '[Aohimo Familia (Chilt)] Kanojo no Imouto ga Kyonyuu Mini Suka JK de Shouakuma-kei [Soushuuhen] [Chinese] [Incomplete] [Digital]',
    '[アオヒモファミリア (あおひも)] 彼女の妹が巨乳ミニスカJKで小悪魔系【総集編】[中国翻訳] [ページ欠落] [DL版]',
    22,
  );
  assert.equal(H.isCompilationCandidate(current, soushuuhen), true);
  assert.equal(H.isCompilationCandidate(current, range), true);
  assert.equal(H.isCompilationCandidate(current, incomplete), true);
  assert.equal(
    H.isIncompleteCompilationTitle(incomplete.title.english),
    true,
  );
});

test('follow-up quota reserves distinct aliases and defers variants', () => {
  const make = (id, en, jp, pages) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'chilt', slug: 'chilt' },
        { type: 'group', name: 'aohimo familia', slug: 'aohimo-familia' },
      ],
      images: { pages: [] },
    });
  const current = make(
    696887,
    '[Aohimo Familia (Chilt, Aohimo)] Kanojo no Imouto ga Kyonyuu MiniSkirt JK de Koakuma-kei 7 [Digital]',
    '[アオヒモファミリア (ちると、あおひも)] 彼女の妹が巨乳ミニスカJKで小悪魔系7 [DL版]',
    62,
  );
  const translated = make(
    697417,
    '[Aohimo Familia (Chilt, Aohimo)] Kanojo no Imouto ga Kyonyuu MiniSkirt JK de Koakuma-kei 7 | Her Sister Is a Big-Breasted Little-Devil Miniskirt JK, Vol. 7 [English]',
    '[アオヒモファミリア (ちると、あおひも)] 彼女の妹が巨乳ミニスカJKで小悪魔系7 [英訳] [DL版]',
    62,
  );
  const chinese = make(
    586180,
    '[Aohimo Familia (Chilt)] Kanojo no Imouto ga Kyonyuu Mini Suka JK de Shouakuma-kei [Soushuuhen] | 女友的妹妹是穿著迷你裙的小惡魔巨乳JK 總集篇 [Chinese]',
    '[アオヒモファミリア (あおひも)] 彼女の妹が巨乳ミニスカJKで小悪魔系【総集編】[中国翻訳] [DL版]',
    135,
  );
  const collected = new Map([
    [String(translated.id), { gallery: translated, source: 'search' }],
    [String(chinese.id), { gallery: chinese, source: 'search' }],
  ]);
  const followUps = H.candidateTitleFollowUpQueries(
    current,
    collected,
    new Set(),
    4,
  );
  assert.ok(followUps.length <= 4);
  assert.ok(
    followUps.some((item) =>
      item.query.includes('Her Sister Is a Big-Breasted'),
    ),
  );
  assert.ok(
    followUps.some((item) => item.query.includes('女友的妹妹')),
    'Chinese alias should get a reserved slot',
  );
  assert.ok(
    !followUps.some((item) => item.query.includes('彼女の妹が巨乳')),
    'current Japanese alias should not be a follow-up',
  );
  assert.ok(
    followUps.every((item) => Array.isArray(item.fallbackQueries)),
    'volume variants should be deferred as fallbacks',
  );
});

test('romaji variant and same-author collections do not fall into sameAuthor', () => {
  const make = (id, en, jp, pages) =>
    H.normalizeGallery({
      id,
      title: { english: en, japanese: jp, pretty: en },
      num_pages: pages,
      tags: [
        { type: 'artist', name: 'miyamoto issa', slug: 'miyamoto-issa' },
        { type: 'group', name: 'nosebleed', slug: 'nosebleed' },
      ],
      images: { pages: [] },
    });
  const current = make(
    669202,
    '[NOSEBLEED (Miyamoto Issa)] Kuro Gal Maid Inma, Goshu O Kuu. 3 [Chinese]',
    '',
    38,
  );
  const romajiVariant = make(
    506639,
    '[NOSEBLEED (Miyamoto Issa)] kuro gyaru meido inma、 go syu wo ku u。2 [Chinese] [DL]',
    '[NOSEBLEED (宮元一佐)] 黒ギャルメイド淫魔、ごしゅを喰う。2 [中国翻訳] [DL]',
    38,
  );
  const collection = make(
    535391,
    '黒ギャルメイド淫魔、ごしゅを喰う。1+2｜享用主人的黑辣妹女僕淫魔。1+2 [中国翻訳]',
    '黒ギャルメイド淫魔、ごしゅを喰う。1+2｜享用主人的黑辣妹女僕淫魔。1+2 [中国翻訳]',
    78,
  );
  const collected = new Map([
    [String(romajiVariant.id), { gallery: romajiVariant, source: 'search' }],
    [String(collection.id), { gallery: collection, source: 'search' }],
  ]);
  const result = plain(H.buildNhentaiResult(current, collected));
  assert.ok(
    (result.series || []).some((g) => String(g.id) === '506639'),
    'romaji spelling variant should be series',
  );
  assert.ok(
    (result.compilations || []).some((g) => String(g.id) === '535391'),
    '1+2 collection should be compilation',
  );
  assert.ok(
    !(result.sameAuthor || []).some(
      (g) => String(g.id) === '506639' || String(g.id) === '535391',
    ),
  );
});

test('weak bracket-hint candidates stay in titleOnly', () => {
  const current = H.normalizeGallery({
    id: 415546,
    title: {
      english:
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子V-実質両想いの幼馴染がぽっと出同期',
      japanese:
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子V-実質両想いの幼馴染がぽっと出同期',
      pretty: '蝶子V-実質両想いの幼馴染がぽっと出同期',
    },
    num_pages: 38,
    tags: [],
    images: { pages: [] },
  });
  const candidate = H.normalizeGallery({
    id: 415547,
    title: {
      english:
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子V-実質両想いの幼馴染がぽっと出同期 2',
      japanese:
        '[陰謀の帝国 (印カ・オブ・ザ・デッド)] 蝶子V-実質両想いの幼馴染がぽっと出同期 2',
      pretty: '蝶子V-実質両想いの幼馴染がぽっと出同期 2',
    },
    num_pages: 40,
    tags: [],
    images: { pages: [] },
  });
  const collected = new Map([
    [String(candidate.id), { gallery: candidate, source: 'weak' }],
  ]);
  const result = plain(H.buildNhentaiResult(current, collected));
  assert.ok(
    (result.titleOnly || []).some((g) => String(g.id) === '415547'),
    'weak candidate should be titleOnly',
  );
  for (const key of ['translations', 'series', 'sameAuthor']) {
    assert.ok(
      !(result[key] || []).some((g) => String(g.id) === '415547'),
      `weak candidate must not be in ${key}`,
    );
  }
});

let passed = 0;
for (const [name, fn] of tests) {
  await fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
console.log(`\n${passed} tests passed`);
