/* ------------------------------------------------------------------ *
 * Zeri / dvamh (zeri-m.monster) source adapter.
 * Search/list pages are server-rendered; reader images are public AVIF
 * files under /image/thumbnail/{bucket}/{gallery}/{page}.avif.
 * ------------------------------------------------------------------ */

/** Turn empty/odd list pages into user-facing warnings. A query with zero cards
 * simply has no results (Zeri titles are Japanese/romaji, so a translated
 * Chinese title practically never matches); that is not a partial-load failure.
 * Only "cards exist but the parser recognised none" deserves a warning. */
function zeriQueryIssues(queryStats) {
  const issues = [];
  for (const item of (queryStats || [])
    .filter((entry) => entry && entry.parsed === 0)
    .slice(0, 3)) {
    if (Number(item.cards) > 0) {
      issues.push(
        `Zeri「${item.label}」：页面有 ${item.cards} 张卡片但解析为 0（解析器不认该页面结构）`,
      );
    } else if (typeof nhdDebugLog === 'function') {
      nhdDebugLog('zeri-empty-query', { label: item.label });
    }
  }
  return issues;
}

function isZeriHost() {
  return /(^|\.)zeri-m\.monster$/i.test(location.hostname);
}

function zeriParam(name) {
  try {
    return new URLSearchParams(location.search).get(name) || '';
  } catch (error) {
    return '';
  }
}

function zeriComicId() {
  const comicId = Number(zeriParam('comic_id'));
  if (comicId) return comicId;
  const cId = zeriParam('c_id');
  return cId || 0;
}

function zeriLooksLikeCode(text) {
  return (
    /^\s*(?:var|let|const|function|\{|\/\/|<!--)/i.test(text) ||
    /comic_data|comic_id["']?\s*:|<script|<\/script/i.test(text)
  );
}

function zeriLooksLikeBadTitle(text) {
  const value = String(text || '');
  return (
    !value ||
    value.length > 240 ||
    /bookmark|thumbnail|same author|pictures?\s*\./i.test(value)
  );
}

function zeriJapaneseTitle(doc = document) {
  const heading = doc.querySelector('h1');
  let title = oneLine(heading?.textContent || '');
  if (!title) {
    title = oneLine(String(doc.title || '').split(/\s+,\s+/)[0]);
  }
  return zeriLooksLikeCode(title) || zeriLooksLikeBadTitle(title) ? '' : title;
}

function zeriEnglishTitle(doc = document) {
  const japanese = zeriJapaneseTitle(doc);
  const selectors = [
    '.alert-info',
    '.alert',
    '.bg-info',
    '.comic-subtitle',
    '.subtitle',
    '.title-en',
    'h2',
  ];
  for (const selector of selectors) {
    for (const node of doc.querySelectorAll(selector)) {
      const text = oneLine(node.textContent || '');
      if (
        text &&
        text !== japanese &&
        !zeriLooksLikeCode(text) &&
        !zeriLooksLikeBadTitle(text) &&
        /[A-Za-z]{3}/.test(text) &&
        /\[|Chinese|English|Digital|翻訳/i.test(text)
      ) {
        return text;
      }
    }
  }

  try {
    for (const line of String(doc.body?.innerText || '').split('\n')) {
      const text = oneLine(line);
      if (
        text &&
        text !== japanese &&
        !zeriLooksLikeCode(text) &&
        !zeriLooksLikeBadTitle(text) &&
        /[A-Za-z]{3}/.test(text) &&
        /\[Chinese\]|\[English\]|\[Digital\]/i.test(text)
      ) {
        return text;
      }
    }
  } catch (error) {
    /* ignore */
  }
  return japanese;
}

function zeriAbsolute(url, base = location.href) {
  try {
    return new URL(String(url), base).href;
  } catch (error) {
    return String(url || '');
  }
}

function zeriPageUrls(doc = document, base = location.href) {
  const pages = new Map();
  for (const image of doc.querySelectorAll('img')) {
    const src =
      image.getAttribute('data-src') ||
      image.getAttribute('data-original') ||
      image.currentSrc ||
      image.src ||
      '';
    if (!/\/image\/thumbnail\/\d+\/\d+\/\d+\.(?:avif|jpe?g|png|webp|gif)/i.test(src)) {
      continue;
    }
    const match = /\/thumbnail\/\d+\/(\d+)\/(\d+)\./i.exec(src);
    if (!match) continue;
    const page = Number(match[2]);
    if (!page) continue;
    pages.set(page, zeriAbsolute(src, base));
  }
  return [...pages.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([page, url]) => ({ page, url }));
}

function zeriMediaId(pageUrls) {
  for (const item of pageUrls) {
    const match = /\/thumbnail\/\d+\/(\d+)\/\d+\./i.exec(item.url);
    if (match) return match[1];
  }
  return '';
}

function zeriArtistData(title) {
  const groups = [];
  let rest = String(title || '').trim();
  // List titles often start with an event/decoration in parentheses before the
  // creator bracket: "(コミティア130) [陰謀の帝国 (印度カリー)] 蝶子…".
  // Skip those so the creator can still be parsed.
  for (let i = 0; i < 3; i += 1) {
    const next = rest.replace(
      /^(?:\([^()]{1,40}\)|（[^（）]{1,40}）)\s*/u,
      '',
    );
    if (next === rest) break;
    rest = next;
  }
  let match = /^\[([^\]]+)\]\s*/u.exec(rest);
  while (match) {
    groups.push(match[1].trim());
    rest = rest.slice(match[0].length);
    match = /^\[([^\]]+)\]\s*/u.exec(rest);
  }
  const source = groups.length ? groups[groups.length - 1] : '';
  if (!source) return [];
  const inner = /\(([^()]+)\)\s*$/u.exec(source);
  const name = (inner ? inner[1] : source).trim();
  return name ? [name] : [];
}

/** Insert a candidate or merge it with a previously collected copy. The first
 * copy wins for titles, but flags (authorFiltered) and richer detail fields are
 * merged, so a later high-confidence result still upgrades an earlier plain one. */
function mergeZeriCollected(collected, gallery) {
  if (!gallery || gallery.id == null) return;
  const id = String(gallery.id);
  const previous = collected.get(id);
  if (!previous) {
    collected.set(id, gallery);
    return;
  }
  const merged = { ...gallery, ...previous };
  if (gallery.authorFiltered || previous.authorFiltered) {
    merged.authorFiltered = true;
  }
  if (!merged.pageUrls?.length && gallery.pageUrls?.length) {
    merged.pageUrls = gallery.pageUrls;
  }
  if (!merged.pages && gallery.pages) merged.pages = gallery.pages;
  if (!merged.artists?.length && gallery.artists?.length) {
    merged.artists = gallery.artists;
  }
  if (!merged.tags?.length && gallery.tags?.length) merged.tags = gallery.tags;
  if (!merged.languages?.length && gallery.languages?.length) {
    merged.languages = gallery.languages;
  }
  collected.set(id, merged);
}

const ZERI_SECTION_LABELS = new Set([
  'Language',
  'Other',
  'Mixed',
  'Artist',
  'Group',
  'Circle',
  'Male',
  'Female',
  'Misc',
  'Category',
]);

function zeriHasOtherSection(text, current) {
  // Only a sibling whose whole text is another section heading ends the current
  // section. Substring matching broke tag values that merely contain a heading
  // word (e.g. a circle named "Something Circle" for the Group row).
  const value = oneLine(text || '');
  if (!value) return false;
  return [...ZERI_SECTION_LABELS].some(
    (label) => label !== current && value === label,
  );
}

function zeriAnchorData(anchors, base) {
  return anchors
    .map((anchor) => ({
      name: oneLine(anchor.textContent || ''),
      url: zeriAbsolute(anchor.getAttribute('href') || '', base),
    }))
    .filter((item) => item.name);
}

function zeriSectionTagData(doc, labelText, base = location.href) {
  const labels = [
    ...doc.querySelectorAll(
      'div, span, h1, h2, h3, h4, h5, h6, strong, b, p, label',
    ),
  ].filter((node) => oneLine(node.textContent || '') === labelText);

  for (const label of labels) {
    const anchors = [];
    let node = label.nextElementSibling;
    while (node) {
      const text = oneLine(node.textContent || '');
      if (zeriHasOtherSection(text, labelText)) break;
      anchors.push(
        ...node.querySelectorAll('a[href*="tag_id="], a[href*="gt_id="]'),
      );
      if (anchors.length > 60) break;
      node = node.nextElementSibling;
    }
    if (anchors.length) return zeriAnchorData(anchors, base);

    const parent = label.parentElement;
    if (
      parent &&
      !zeriHasOtherSection(oneLine(parent.textContent || ''), labelText)
    ) {
      const parentAnchors = [
        ...parent.querySelectorAll('a[href*="tag_id="], a[href*="gt_id="]'),
      ];
      if (parentAnchors.length && parentAnchors.length <= 60) {
        return zeriAnchorData(parentAnchors, base);
      }
    }
  }
  return [];
}

function zeriArtistTagData(doc = document, base = location.href) {
  return zeriSectionTagData(doc, 'Artist', base);
}

function zeriTags(doc = document, title = '', base = location.href) {
  const tags = [];
  const seen = new Set();
  for (const anchor of doc.querySelectorAll('a[href*="tag_id="], a[href*="gt_id="]')) {
    const name = oneLine(anchor.textContent || '');
    if (!name || seen.has(name)) continue;
    seen.add(name);
    tags.push({
      id: 0,
      type: 'tag',
      name,
      slug: '',
      url: zeriAbsolute(anchor.getAttribute('href') || '', base),
    });
  }
  for (const artist of zeriArtistData(title)) {
    tags.push({ id: 0, type: 'artist', name: artist, slug: '', url: '' });
  }
  return tags;
}

function zeriLanguages(title) {
  const text = String(title || '');
  const checks = [
    ['chinese', /中国翻訳|中文|汉语|漢語|汉化|漢化|简体|繁體|\[Chinese\]|chinese|simplified chinese|traditional chinese/i],
    ['japanese', /日本語|\[Japanese\]|japanese|日文|日语/i],
    ['english', /\[English\]|english|英訳|英文|英语/i],
    ['korean', /韓国翻訳|한국|\[Korean\]|korean|韩文|韩语|韓文|한국어/i],
    ['spanish', /\[Spanish\]|spanish|español|西班牙文|西班牙语/i],
    ['french', /\[French\]|french|français|法文|法语/i],
    ['german', /\[German\]|german|deutsch|德文|德语/i],
    ['portuguese', /\[Portuguese\]|portuguese|português|葡萄牙文|葡萄牙语/i],
    ['russian', /\[Russian\]|russian|русский|俄文|俄语/i],
    ['italian', /\[Italian\]|italian|italiano|意大利文|意大利语/i],
    ['vietnamese', /\[Vietnamese\]|vietnamese|tiếng việt|越南文|越南语/i],
    ['thai', /\[Thai\]|thai|ไทย|泰文|泰语/i],
    ['indonesian', /\[Indonesian\]|indonesian|bahasa indonesia|印尼文|印尼语/i],
    ['polish', /\[Polish\]|polish|polski|波兰文|波兰语/i],
    ['turkish', /\[Turkish\]|turkish|türkçe|土耳其文|土耳其语/i],
    ['dutch', /\[Dutch\]|dutch|nederlands|荷兰文|荷兰语/i],
    ['hungarian', /\[Hungarian\]|hungarian|magyar|匈牙利文|匈牙利语/i],
    ['czech', /\[Czech\]|czech|čeština|捷克文|捷克语/i],
    ['ukrainian', /\[Ukrainian\]|ukrainian|українська|乌克兰文|乌克兰语/i],
    ['arabic', /\[Arabic\]|arabic|العربية|阿拉伯文|阿拉伯语/i],
  ];
  const out = [];
  for (const [code, pattern] of checks) {
    if (pattern.test(text)) out.push(code);
  }
  return out.length ? out : ['japanese'];
}

function zeriParseGallery(doc, baseUrl, fallbackId = 0) {
  const japaneseTitle = zeriJapaneseTitle(doc);
  const englishTitle = zeriEnglishTitle(doc);
  const title = englishTitle || japaneseTitle;
  const pageUrls = zeriPageUrls(doc, baseUrl);
  if (!title && !pageUrls.length) return null;

  let id = fallbackId;
  try {
    const parsed = new URL(baseUrl);
    id =
      Number(parsed.searchParams.get('comic_id')) ||
      parsed.searchParams.get('c_id') ||
      fallbackId;
  } catch (error) {
    /* keep fallback */
  }

  const text = String(
    doc.body?.textContent || doc.documentElement?.textContent || '',
  );
  const lengthMatch = /Length\s*:\s*(\d+)\s*pages?/i.exec(text);
  const jsonLength = /"length"\s*:\s*"(\d+)"/i.exec(
    String(doc.documentElement?.innerHTML || ''),
  );
  const pages = Math.max(
    pageUrls.length,
    lengthMatch ? Number(lengthMatch[1]) || 0 : 0,
    jsonLength ? Number(jsonLength[1]) || 0 : 0,
  );

  const urlMap = new Map(pageUrls.map((item) => [item.page, item.url]));
  if (pages > urlMap.size && pageUrls.length) {
    const sample = pageUrls[0].url;
    const match = /^(.*\/)(\d+)(\.[a-z0-9]+)$/i.exec(sample);
    if (match) {
      for (let page = 1; page <= pages; page++) {
        if (!urlMap.has(page)) urlMap.set(page, `${match[1]}${page}${match[3]}`);
      }
    }
  }
  const filledUrls = [...urlMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([page, url]) => ({ page, url }));

  const media = zeriMediaId(filledUrls);
  const cover =
    doc.querySelector('meta[property="og:image"]')?.content ||
    doc.querySelector('img[src*="/image/cover/"]')?.src ||
    '';
  const artistTags = zeriArtistTagData(doc, baseUrl);
  const groupTags = [
    ...zeriSectionTagData(doc, 'Group', baseUrl),
    ...zeriSectionTagData(doc, 'Circle', baseUrl),
  ];
  const languageTags = zeriSectionTagData(doc, 'Language', baseUrl);
  const titleArtists = zeriArtistData(japaneseTitle);
  const hasArtistTag = artistTags.length > 0;
  const hasGroupTag = groupTags.length > 0;
  // Group-only uploads must not fabricate an artist from the title bracket:
  // the bracket already names the circle, and a guessed artist would hide the
  // real group tag. Only guess when there is no creator information at all.
  const artists = hasArtistTag
    ? artistTags.map((item) => item.name).filter(Boolean)
    : hasGroupTag
      ? []
      : titleArtists;
  const tags = zeriTags(doc, japaneseTitle, baseUrl);
  // zeriTags() cannot tell section rows apart: every tag link (language, artist,
  // group, content tag) becomes a plain `tag`. Re-classify by URL so creator and
  // group data is usable by the classifier and the UI.
  const typedAnchorTypes = new Map();
  for (const item of artistTags) {
    if (item.url) typedAnchorTypes.set(item.url, 'artist');
  }
  for (const item of groupTags) {
    if (item.url) typedAnchorTypes.set(item.url, 'group');
  }
  for (const item of languageTags) {
    if (item.url) typedAnchorTypes.set(item.url, 'language');
  }
  for (const tag of tags) {
    const type = tag.url ? typedAnchorTypes.get(tag.url) : '';
    if (type) tag.type = type;
  }
  const groups = groupTags.map((item) => ({
    id: 0,
    name: item.name,
    slug: '',
    url: item.url,
  }));
  const hasUncensoredTag = [
    ...doc.querySelectorAll('a[href*="tag_id="], a[href*="gt_id="]'),
  ].some((anchor) =>
    /^(?:uncensored|無修正|decensored)$/i.test(
      String(anchor.textContent || '').replace(/\s+/g, ' ').trim(),
    ),
  );
  for (const item of artistTags) {
    if (!tags.some((tag) => tag.type === 'artist' && tag.name === item.name)) {
      tags.push({ id: 0, type: 'artist', name: item.name, slug: '', url: item.url });
    }
  }
  if (!hasArtistTag && hasGroupTag) {
    for (let index = tags.length - 1; index >= 0; index -= 1) {
      const tag = tags[index];
      if (tag && tag.type === 'artist' && !tag.url) tags.splice(index, 1);
    }
  }

  return {
    id,
    source: 'zeri',
    sourceUrl: baseUrl,
    url: baseUrl,
    webUrl: baseUrl,
    media_id: media,
    englishTitle: title,
    japaneseTitle,
    title: { english: title, japanese: japaneseTitle, pretty: title },
    pages,
    pageUrls: filledUrls.map((item) => item.url),
    images: {
      pages: Array.from({ length: pages }, () => ({ t: 'avif' })),
    },
    tags,
    groups,
    artists,
    artistGuessed: !hasArtistTag && !hasGroupTag && titleArtists.length > 0,
    languages: zeriLanguages(
      `${englishTitle} ${japaneseTitle} ${languageTags
        .map((item) => item.name)
        .join(' ')}`,
    ),
    uncensored:
      /無修正|uncensored|decensored/i.test(
        `${englishTitle} ${japaneseTitle}`,
      ) || hasUncensoredTag,
    coverUrl: zeriAbsolute(cover, baseUrl),
    thumbUrl: zeriAbsolute(cover, baseUrl),
    scanlator: '',
  };
}

function zeriPageGallery() {
  return zeriParseGallery(document, location.href, zeriComicId());
}

/** Fetch a Zeri article page. Magazine issues embed every page preview, so the
 * document can be several MB and take far longer than a normal gallery page;
 * callers that know they are hydrating a magazine pass a larger timeout. */
async function fetchZeriHtml(url, options = {}) {
  const timeout = Number(options.timeout) || 12000;
  const gmTimeout = Number(options.gmTimeout) || 10000;
  let lastError = null;
  try {
    const html = await fetchText(url, timeout);

    if (
      html &&
      (/comic_data/i.test(html) ||
        /Length\s*:\s*<\/span>\s*\d+\s*pages/i.test(html))
    )
      return html;
    lastError = new Error('返回内容不是作品页');
  } catch (error) {
    lastError = error;
  }
  try {
    await sleep(300);
    const response = await gmRequest(url, {
      responseType: 'text',
      timeout: gmTimeout,
      headers: { Accept: 'text/html,application/xhtml+xml' },
    });
    const html =
      typeof response === 'string'
        ? response
        : response?.responseText || String(response || '');
    if (
      html &&
      (/comic_data/i.test(html) ||
        /Length\s*:\s*<\/span>\s*\d+\s*pages/i.test(html))
    )
      return html;
    lastError = new Error('GM 返回内容不是作品页');
  } catch (error) {
    lastError = error;
  }
  throw lastError || new Error('作品页读取失败');
}

function zeriComicIdFromUrl(value) {
  try {
    const url = new URL(String(value || ''), 'https://zeri-m.monster/');
    const comicId = Number(url.searchParams.get('comic_id'));
    return Number.isFinite(comicId) && comicId > 0 ? comicId : 0;
  } catch (error) {
    return 0;
  }
}

function zeriCanonicalArticleUrl(value, cId, comicId) {
  try {
    const url = new URL(String(value || ''), 'https://zeri-m.monster/');
    if (cId) url.searchParams.set('c_id', String(cId));
    if (comicId) url.searchParams.set('comic_id', String(comicId));
    return url.href.replace('route=comic%2Farticle', 'route=comic/article');
  } catch (error) {
    return String(value || '');
  }
}

const ZERI_COMIC_ID_CACHE_KEY = 'nhd-zeri-comic-id-v1';
function readZeriComicIdMap() {
  try {
    if (typeof GM_getValue !== 'function') return {};
    const raw = GM_getValue(ZERI_COMIC_ID_CACHE_KEY, '');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    return {};
  }
}
function writeZeriComicIdMap(map) {
  try {
    if (typeof GM_setValue !== 'function') return;
    const keys = Object.keys(map || {});
    if (keys.length > 800) {
      for (const key of keys.slice(0, keys.length - 800)) delete map[key];
    }
    GM_setValue(ZERI_COMIC_ID_CACHE_KEY, JSON.stringify(map));
  } catch (error) {
    /* cache is best-effort */
  }
}

/** Legacy list pages only carry gk_id + c_id (now behind a login wall).
 * New list pages expose comic_id, which is public. Resolve it by searching
 * the title once and remembering c_id -> comic_id for later hydrations. */
async function zeriResolveArticleUrl(gallery) {
  const rawUrl = String(gallery?.url || gallery?.webUrl || gallery?.sourceUrl || '');
  if (zeriComicIdFromUrl(rawUrl)) return rawUrl;
  const cId = String(
    gallery?.cId || (new URL(rawUrl, 'https://zeri-m.monster/').searchParams.get('c_id') || ''),
  );
  if (!cId) return rawUrl;
  const map = readZeriComicIdMap();
  if (map[cId]) return zeriCanonicalArticleUrl(rawUrl, cId, Number(map[cId]));
  const title = oneLine(
    String(gallery?.japaneseTitle || gallery?.englishTitle || ''),
  ).slice(0, 60);
  if (!title) return rawUrl;
  const lookupUrl = `https://zeri-m.monster/index.php?route=comic/list&search_key=${encodeURIComponent(title)}`;
  let html = '';
  try {
    html = await fetchTextGMAnon(lookupUrl, 30000);
  } catch (error) {
    html = '';
  }
  if (!html || !html.includes('comic_id=')) {
    try {
      const gm = await fetchTextGM(lookupUrl, 30000);
      if (gm && (!html || gm.includes('comic_id='))) html = gm;
    } catch (error) {
      /* keep anonymous GM result */
    }
  }
  if (!html || !html.includes('comic_id=')) {
    try {
      const anon = await fetchTextAnon(lookupUrl, 30000);
      if (anon && (!html || anon.includes('comic_id='))) html = anon;
    } catch (error) {
      /* keep GM result */
    }
  }
  if (!html || !html.includes('comic_id=')) {
    try {
      const withCookies = await fetchText(lookupUrl, 30000);
      if (withCookies) html = withCookies;
    } catch (error) {
      /* keep previous result */
    }
  }
  if (!html) return rawUrl;
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const anchor of doc.querySelectorAll('a[href*="route=comic/article"]')) {
      let parsed;
      try {
        parsed = new URL(anchor.getAttribute('href') || anchor.href, 'https://zeri-m.monster/');
      } catch (error) {
        continue;
      }
      const anchorCid = parsed.searchParams.get('c_id') || '';
      const comicId = Number(parsed.searchParams.get('comic_id')) || 0;
      if (anchorCid && comicId) map[anchorCid] = comicId;
    }
    writeZeriComicIdMap(map);
  } catch (error) {
    /* ignore parse errors */
  }
  if (map[cId]) return zeriCanonicalArticleUrl(rawUrl, cId, Number(map[cId]));
  return rawUrl;
}

async function hydrateZeriCandidate(gallery, options = {}) {
  const cacheKey = `zeri:${gallery.id}`;
  const cached = readCachedDetail(cacheKey);
  if (cached && !options.force) {
    if (cached.needsRefresh) {
      scheduleDetailRefresh(cacheKey, () =>
        hydrateZeriCandidate(gallery, { force: true }),
      );
    }
    return {
      ...gallery,
      ...cached.data,
      id: gallery.id,
      sourceUrl: gallery.sourceUrl,
      url: gallery.url,
      webUrl: gallery.url,
    };
  }

  const articleUrl = gallery.url;
  const html = await fetchZeriHtml(gallery.url, {
    timeout: options.timeout,
    gmTimeout: options.gmTimeout,
  });

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const full = zeriParseGallery(doc, articleUrl, gallery.id);
  if (!full) return gallery;
  const englishTitle = full.englishTitle || gallery.englishTitle || '';
  const japaneseTitle = full.japaneseTitle || gallery.japaneseTitle || '';
  const merged = {
    ...gallery,
    ...full,
    englishTitle,
    japaneseTitle,
    title: {
      english: englishTitle,
      japanese: japaneseTitle,
      pretty: englishTitle || japaneseTitle,
    },
    id: gallery.id,
    sourceUrl: gallery.sourceUrl,
    url: gallery.url,
    webUrl: gallery.url,
  };
  // Never cache a list/anti-bot page as if it were a valid gallery: that is
  // how zero-page cards used to survive in the detail cache.
  if (merged.pages > 0 && (merged.pageUrls || []).length) {
    cacheDetail(cacheKey, merged);
  }
  return merged;
}

async function loadZeriGallery() {
  const gallery = zeriPageGallery();
  if (!gallery) throw new Error('无法从当前 Zeri 页面读取作品信息。');
  return gallery;
}

function zeriListSearchUrl(query, { tagId = 0, gtId = '', page = 1 } = {}) {
  const params = [
    `search_key=${encodeURIComponent(String(query || ''))}`,
    'category_id=0',
    'only_favorite=0',
  ];
  // `gt_id` is the encrypted tag token served to logged-in sessions; the legacy
  // template ignores numeric `tag_id`, so gt_id must win when present. The token
  // is already URL-encoded in the captured tag URL, do not encode it again.
  if (gtId) params.push(`gt_id=${gtId}`);
  else if (Number(tagId) > 0) params.push(`tag_id=${Number(tagId)}`);
  if (Number(page) > 1) params.push(`page=${Number(page)}`);
  return `https://zeri-m.monster/index.php?route=comic/list&${params.join('&')}`;
}

/** Collect the author filter targets for the combined query.
 * - Anonymous/public pages expose numeric `tag_id` (works with `search_key`).
 * - Logged-in pages serve the legacy template: it only honours encrypted
 *   `gt_id` and silently ignores numeric `tag_id`, so prefer gt_id there. */
function zeriArtistFilterTargets(current, explicitTagIds) {
  const targets = [];
  const addTarget = (value) => {
    const tagId = String(value && value.tagId != null ? value.tagId : '').trim();
    const gtId = String(value && value.gtId != null ? value.gtId : '').trim();
    const target = {};
    if (/^\d+$/.test(tagId)) target.tagId = tagId;
    if (gtId) target.gtId = gtId;
    if (!target.tagId && !target.gtId) return;
    const key = `${target.tagId || ''}|${target.gtId || ''}`;
    if (targets.some((item) => `${item.tagId || ''}|${item.gtId || ''}` === key)) {
      return;
    }
    targets.push(target);
  };
  for (const tagId of Array.isArray(explicitTagIds) ? explicitTagIds : []) {
    addTarget({ tagId });
  }
  const addTargetsFromTags = (types) => {
    for (const tag of current?.tags || []) {
      if (!tag || !types.includes(tag.type)) continue;
      const url = String(tag.url || '');
      const tagIdMatch = /[?&]tag_id=(\d+)/.exec(url);
      const gtIdMatch = /[?&]gt_id=([^&]+)/.exec(url);
      if (!tagIdMatch && !gtIdMatch) continue;
      addTarget({
        tagId: tagIdMatch ? tagIdMatch[1] : '',
        gtId: gtIdMatch ? gtIdMatch[1] : '',
      });
    }
  };
  if (Array.isArray(explicitTagIds) && explicitTagIds.length) {
    for (const tagId of explicitTagIds) addTarget({ tagId });
    // Keep the resolved artist ids authoritative; only add circle filters.
    addTargetsFromTags(['group', 'circle']);
    return targets;
  }
  // Artist filters first (they drive the combined author+title query), then the
  // group/circle filter so same-circle works are also reachable.
  addTargetsFromTags(['artist']);
  addTargetsFromTags(['group', 'circle']);
  return targets;
}

/** Zeri 把作者/社团做成标签。列表接口支持「作者过滤 + search_key」组合，等价于
 * 作者 AND 标题；匿名模板用数字 `tag_id`，登录态 legacy 模板只认加密 `gt_id`。 */
function zeriAuthorTitleQueries(current, options = {}) {
  const targets = zeriArtistFilterTargets(current, options.artistTagIds);
  if (!targets.length) return [];
  const terms = buildTitleSearchTerms(current);
  const keywords = [];
  const addKeyword = (value) => {
    const text = oneLine(value || '').slice(0, 48);
    if (!text || charLength(text) < 2) return;
    const key = normKey(text);
    if (keywords.some((item) => {
      const existing = normKey(item);
      return existing === key || key.includes(existing);
    })) {
      return;
    }
    keywords.push(text);
  };
  // Zeri 的系列名通常没有空格，先按分隔符取裸系列名（「淫棒通信﹣C106-蝶子…」
  // → 「淫棒通信」），这样作者过滤后能召回整个系列而不是单本。
  addKeyword(
    oneLine(terms.japaneseCore || '')
      .split(/[\s﹣－\-–—:：·・~〜｜|（）()【】\[\]&＆]+/u)[0]
      .trim(),
  );
  addKeyword(shortSeriesKeyword(current));
  addKeyword(titlePrefix(terms.english || '', 3));
  addKeyword(terms.japaneseKeyword);
  addKeyword(terms.englishKeyword);
  if (!keywords.length) return [];
  const out = [];
  for (const target of targets.slice(0, 2)) {
    for (const keyword of keywords.slice(0, 2)) {
      out.push({
        ...target,
        keyword,
        label: `作者+标题「${keyword}」`,
      });
    }
  }
  return out;
}

const ZERI_ARTIST_TAG_CACHE_KEY = 'nhd-zeri-artist-tag-v1';
function readZeriArtistTagMap() {
  try {
    if (typeof GM_getValue !== 'function') return {};
    const raw = GM_getValue(ZERI_ARTIST_TAG_CACHE_KEY, '');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    return {};
  }
}
function writeZeriArtistTagMap(map) {
  try {
    if (typeof GM_setValue !== 'function') return;
    const keys = Object.keys(map || {});
    if (keys.length > 300) {
      for (const key of keys.slice(0, keys.length - 300)) delete map[key];
    }
    GM_setValue(ZERI_ARTIST_TAG_CACHE_KEY, JSON.stringify(map));
  } catch (error) {
    /* cache is best-effort */
  }
}

function zeriArtistNameMatches(left, right) {
  const a = normKey(left);
  const b = normKey(right);
  if (!a || !b) return false;
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 3) return false;
  return a.includes(b) || b.includes(a);
}

function zeriCreatorNames(current) {
  const names = [];
  const add = (value) => {
    const name = oneLine(value || '');
    if (name && !names.includes(name)) names.push(name);
  };
  for (const name of current?.artists || []) add(name);
  for (const tag of current?.tags || []) {
    if (tag && (tag.type === 'artist' || tag.type === 'group')) add(tag.name);
  }
  return names;
}

async function zeriFetchAnonymousHtml(url, timeout = 30000) {
  const attempts = [
    typeof fetchTextGMAnon === 'function' ? fetchTextGMAnon : null,
    typeof fetchTextAnon === 'function' ? fetchTextAnon : null,
  ].filter(Boolean);
  for (const attempt of attempts) {
    try {
      const html = await attempt(url, timeout);
      if (html && html.length > 1000) return html;
    } catch (error) {
      /* try the next transport */
    }
  }
  return '';
}

/** Logged-in Zeri pages render Artist links as encrypted `gt_id=` tokens, so
 * `zeriAuthorTitleQueries()` cannot build its numeric `tag_id` filter. Resolve
 * the public numeric tag id anonymously: c_id -> public comic_id (existing
 * title lookup) -> public article page -> Artist section `tag_id`. Results are
 * cached per c_id so a re-scan costs no extra request. */
async function zeriResolveArtistTagIds(current, options = {}) {
  const { lookupComicId = null, fetchArticleHtml = null } = options;
  const cId = String(current?.id || '');
  if (!cId) return [];
  const cache = readZeriArtistTagMap();
  const cached = cache[cId];
  if (cached && Array.isArray(cached.tags) && cached.tags.length) {
    return cached.tags;
  }

  let comicId = zeriComicIdFromUrl(
    current?.url || current?.webUrl || current?.sourceUrl || '',
  );
  if (!comicId) {
    try {
      if (typeof lookupComicId === 'function') {
        comicId = Number(await lookupComicId()) || 0;
      } else {
        const resolvedUrl = await zeriResolveArticleUrl(current);
        comicId = zeriComicIdFromUrl(resolvedUrl);
      }
    } catch (error) {
      comicId = 0;
    }
  }
  if (!comicId) return [];

  const articleUrl = `https://zeri-m.monster/index.php?route=comic/article&c_id=${encodeURIComponent(
    cId,
  )}&comic_id=${comicId}`;
  let html = '';
  try {
    html =
      typeof fetchArticleHtml === 'function'
        ? await fetchArticleHtml(articleUrl)
        : await zeriFetchAnonymousHtml(articleUrl);
  } catch (error) {
    html = '';
  }
  if (!html) return [];

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const found = zeriArtistTagData(doc, articleUrl)
    .map((tag) => {
      const match = /[?&]tag_id=(\d+)/.exec(String(tag.url || ''));
      if (!match) return null;
      const name = oneLine(tag.name || '');
      return name ? { name, tagId: match[1] } : null;
    })
    .filter(Boolean);
  if (!found.length) return [];

  const names = zeriCreatorNames(current);
  const matched = found.filter((tag) =>
    names.some((name) => zeriArtistNameMatches(name, tag.name)),
  );
  // A single Artist tag is safe to use; multiple unmatched tags could belong to
  // an anthology, so do not guess.
  const chosen = matched.length ? matched : found.length === 1 ? found : [];
  if (!chosen.length) return [];
  cache[cId] = { comicId, tags: chosen };
  writeZeriArtistTagMap(cache);
  return chosen;
}

/** Creator name keys (artists + artist/group tags, alias-aware) of a gallery. */
function zeriCreatorKeySet(entity) {
  const keys = new Set();
  const add = (value) => {
    for (const key of artistMatchKeys(value)) keys.add(key);
  };
  for (const name of entity?.artists || []) add(name);
  for (const tag of entity?.tags || []) {
    if (tag && (tag.type === 'artist' || tag.type === 'group')) add(tag.name);
  }
  return keys;
}

function zeriTitleSimilarity(current, card) {
  const currentTitles = [current?.englishTitle, current?.japaneseTitle].filter(
    Boolean,
  );
  if (!currentTitles.length) return 0;
  const candidateTitle = card?.englishTitle || card?.japaneseTitle || '';
  if (!candidateTitle) return 0;
  return Math.max(
    0,
    ...currentTitles.map((title) => titleSimilarity(title, candidateTitle)),
  );
}

/** Rank Zeri list cards before the candidate cap is applied: prefer cards whose
 * creators match the current work, then title similarity. Page order is not
 * relevance order, so a plain cap lets unrelated same-title uploads starve the
 * real translations. */
function zeriCandidateRank(current) {
  const creatorKeys = zeriCreatorKeySet(current);
  return (card) => {
    const candidateKeys = zeriCreatorKeySet(card);
    const sameCreator = [...candidateKeys].some((key) => creatorKeys.has(key));
    return (
      zeriTitleSimilarity(current, card) + (sameCreator ? 0.5 : 0)
    );
  };
}

/** Client-side safety net for the combined author+title query: the site's
 * logged-in legacy template ignores numeric `tag_id`, so a broken filter would
 * inject a full broad-search page of unrelated works. Keep only cards that
 * share a creator with the current work, or whose title is essentially the same
 * work (similarity >= 0.9). */
function zeriCombinedCandidateFilter(current) {
  const creatorKeys = zeriCreatorKeySet(current);
  return (card) => {
    const candidateKeys = zeriCreatorKeySet(card);
    if ([...candidateKeys].some((key) => creatorKeys.has(key))) return true;
    return zeriTitleSimilarity(current, card) >= 0.9;
  };
}

/** Parse one Zeri list page into candidate entries. Real list pages link each
 * work twice (cover + title), so one id can appear more than once; entries
 * without a usable title keep `gallery: null` so callers can still count cards
 * and parsed results separately. */
function parseZeriListCards(input, baseUrl = 'https://zeri-m.monster/') {
  const doc =
    typeof input === 'string'
      ? new DOMParser().parseFromString(input, 'text/html')
      : input;
  const entries = [];
  if (!doc) return entries;
  for (const anchor of doc.querySelectorAll('a[href*="route=comic/article"]')) {
    let parsed;
    try {
      const rawHref = anchor.getAttribute('href') || anchor.href || '';
      parsed = new URL(rawHref, baseUrl);
    } catch (error) {
      continue;
    }
    const comicId = Number(parsed.searchParams.get('comic_id'));
    const cId = parsed.searchParams.get('c_id') || '';
    // Keep c_id as the stable id (existing caches/dedup key on it); the new
    // site needs comic_id for the public article page.
    const id = cId || (comicId ? String(comicId) : '');
    if (!id) continue;
    const card =
      anchor.closest('.comic, .item, .card, article, li, .gallery') ||
      anchor.parentElement;
    const image = card?.querySelector?.('img');
    const cover = image
      ? image.getAttribute('data-src') ||
        image.getAttribute('data-original') ||
        image.currentSrc ||
        image.src ||
        ''
      : '';
    const rawCandidates = [
      image?.getAttribute?.('alt') || '',
      anchor.getAttribute('title') || '',
      anchor.textContent || '',
    ];
    const rawTitle =
      rawCandidates.find(
        (value) =>
          value && !/bookmark|thumbnail|same author|pictures?\s*\./i.test(value),
      ) || '';
    const title = oneLine(
      rawTitle.split(/\s+(?:Bookmark|Thumbnail|Same Author|Group)\b/i)[0].slice(0, 240),
    );
    if (!title || zeriLooksLikeBadTitle(title) || zeriLooksLikeCode(title)) {
      entries.push({ id, gallery: null });
      continue;
    }
    const text = String(card?.textContent || '');
    const pagesMatch = /(?:^|\s)(\d+)\s*(?:P|頁|页)(?:\s|$)/i.exec(text);
    const japaneseTitle = /[ぁ-んァ-ヶ一-龠]/u.test(title) ? title : '';
    const artists = zeriArtistData(title);
    const tags = artists.map((name) => ({
      id: 0,
      type: 'artist',
      name,
      slug: '',
      url: '',
    }));

    const articleUrl = zeriCanonicalArticleUrl(parsed.href, cId, comicId);
    entries.push({
      id,
      gallery: {
        id,
        cId,
        comicId: comicId || 0,
        source: 'zeri',
        sourceUrl: articleUrl,
        url: articleUrl,
        webUrl: articleUrl,
        media_id: '',
        englishTitle: title,
        japaneseTitle,
        title: { english: title, japanese: japaneseTitle, pretty: title },
        pages: pagesMatch ? Number(pagesMatch[1]) || 0 : 0,
        pageUrls: [],
        images: { pages: [] },
        tags,
        artists,
        artistGuessed: artists.length > 0,
        languages: zeriLanguages(title),
        uncensored: /無修正|uncensored|decensored/i.test(title),
        coverUrl: zeriAbsolute(cover),
        thumbUrl: zeriAbsolute(cover),
        scanlator: '',
      },
    });
  }
  return entries;
}

async function searchZeriComics(query, options = {}) {
  const {
    maxCandidates = 24,
    maxPages = 1,
    excludeId = 0,
    onProgress = () => {},
    isCancelled = () => false,
    url: explicitUrl = '',
    stats = null,
    tagId = 0,
    gtId = '',
    label = '',
    rank = null,
    filter = null,
    // Only apply the client-side filter when the page looks like an unfiltered
    // broad search (a working author filter returns a small page). Guessed
    // creator aliases (e.g. "印カ・オブ・ザ・デッド") would otherwise drop
    // genuine same-author works.
    filterMinCards = 0,
    // Mark results of the server-side author+title query: they are the highest
    // confidence candidates and must be hydrated first and classified as
    // same-author even before their detail page is fetched.
    markAuthorFiltered = false,
    fetchHtml = null,
  } = options;
  if (stats) {
    stats.pages = 0;
    stats.cards = 0;
    stats.parsed = 0;
    stats.filteredOut = 0;
  }
  const statsSeen = new Set();

  const results = [];
  const seen = new Set();
  const pageLabel = explicitUrl ? '作者页' : label || `搜索「${query}」`;
  for (let page = 1; page <= maxPages; page++) {
    if (isCancelled()) throw makeAbortError();
    onProgress(`正在读取 Zeri ${pageLabel}（第 ${page}/${maxPages} 页）…`);
    let url = explicitUrl || zeriListSearchUrl(query, { tagId, gtId, page });
    if (explicitUrl && page > 1) {
      url += `${url.includes('?') ? '&' : '?'}page=${page}`;
    }
    const fetchPage = typeof fetchHtml === 'function' ? fetchHtml : fetchText;
    const html = await fetchPage(url, 45000);
    onProgress(`Zeri ${pageLabel}第 ${page} 页已返回，正在解析…`);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    let added = 0;
    if (stats) stats.pages += 1;
    if (typeof nhdDiag === 'function') {
      nhdDiag('list', {
        query: String(query || '').slice(0, 60),
        page,
        len: html.length,
        hasComic: html.includes('comic_id='),
        anchors: doc.querySelectorAll('a[href*="route=comic/article"]').length,
      });
    }

    const pageCards = [];
    const pageSeen = new Set();
    for (const entry of parseZeriListCards(doc, 'https://zeri-m.monster/')) {
      if (isCancelled()) throw makeAbortError();
      const { id } = entry;
      if (seen.has(id) || pageSeen.has(id)) continue;
      if (String(id) === String(excludeId)) continue;
      if (stats && !statsSeen.has(String(id))) {
        statsSeen.add(String(id));
        stats.cards += 1;
      }
      if (!entry.gallery) continue;
      pageSeen.add(id);
      pageCards.push(entry.gallery);
    }
    let cardsToCollect = pageCards;
    // Optional client-side filter (combined author+title query): the logged-in
    // legacy template ignores numeric tag_id, so a broken server-side filter
    // must not inject a whole broad-search page into the results.
    if (
      typeof filter === 'function' &&
      pageCards.length > (Number(filterMinCards) || 0)
    ) {
      cardsToCollect = [];
      for (const gallery of pageCards) {
        let keep = true;
        try {
          keep = filter(gallery) !== false;
        } catch (error) {
          keep = true;
        }
        if (keep) cardsToCollect.push(gallery);
        else if (stats) stats.filteredOut += 1;
      }
      if (typeof nhdDiag === 'function') {
        nhdDiag('list-cards', {
          query: String(query || '').slice(0, 40),
          page,
          cards: pageCards.length,
          kept: cardsToCollect.length,
        });
      }
    }
    // Rank before the cap: the list page is not ordered by relevance, so a
    // plain cap drops the works we are actually after (same-title uploads by
    // other creators fill the first slots).
    if (typeof rank === 'function' && cardsToCollect.length > 1) {
      const scores = new Map();
      for (const gallery of cardsToCollect) {
        let score = 0;
        try {
          score = Number(rank(gallery)) || 0;
        } catch (error) {
          score = 0;
        }
        scores.set(gallery, score);
      }
      cardsToCollect.sort((a, b) => scores.get(b) - scores.get(a));
    }
    for (const gallery of cardsToCollect) {
      if (isCancelled()) throw makeAbortError();
      if (markAuthorFiltered) gallery.authorFiltered = true;
      seen.add(gallery.id);
      results.push(gallery);
      added++;
      if (stats) stats.parsed += 1;
      if (results.length >= maxCandidates) break;
    }

    onProgress(
      `Zeri ${pageLabel}第 ${page} 页解析完成：新增 ${added} 个候选，累计 ${results.length} 个`,
    );
    if (!added || results.length >= maxCandidates) break;
    await sleep(180);
  }
  return results;
}

function zeriMagazineIssue(gallery) {
  const title = oneLine(gallery?.englishTitle || gallery?.japaneseTitle || '');
  const match =
    /^(COMIC\s*[^()\[\]]+?)\s*(?:vol\.?\s*(\d+)|((?:19|20)\d{2})[-年](\d{1,2}))\s*$/i.exec(
      title,
    );
  if (!match) return null;
  const base = match[1].replace(/\s+/g, ' ').trim();
  const issue = match[2]
    ? `vol.${match[2]}`
    : `${match[3]}-${String(match[4]).padStart(2, '0')}`;
  return {
    base,
    key: `${base.toLowerCase().replace(/\s+/g, '')}|${issue}`,
    baseKey: base.toLowerCase().replace(/\s+/g, ''),
    issue,
  };
}

function groupVariantEntries(list) {
  const groups = new Map();
  for (const gallery of list || []) {
    const key =
      gallery && gallery.seriesPart
        ? `series:${gallery.seriesBaseKey || ''}:${gallery.seriesPart}`
        : normKey(coreTitle(gallery.japaneseTitle || gallery.englishTitle || ''));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(gallery);
  }
  const reps = [];
  for (const group of groups.values()) {
    group.sort(
      (a, b) =>
        languageRank(a) - languageRank(b) ||
        (Number(b.pages) || 0) - (Number(a.pages) || 0) ||
        (hasUncensored(a) || a.uncensored ? -1 : 1) -
          (hasUncensored(b) || b.uncensored ? -1 : 1),
    );
    const representative = group[0];
    const variants = group.slice(1);
    reps.push(variants.length ? { ...representative, seriesVariants: variants } : representative);
  }
  reps.sort(
    (a, b) =>
      (Number(b.similarity) || 0) - (Number(a.similarity) || 0) ||
      (Number(b.pages) || 0) - (Number(a.pages) || 0),
  );
  return reps;
}

/** Strip compilation/complete-edition markers while keeping short Japanese
 * bases ("蝶子-総集編-" -> "蝶子"), which {@link stripCompilationSuffix}
 * rejects because it requires 3+ characters. */
function zeriCompilationBase(value) {
  const core = coreTitle(value || '');
  if (!core) return '';
  const stripped = core.replace(
    /[\s　\-–—~〜:：]*(?:総集編|総集篇|総集编|完全版|合本|合集|合订本|complete edition|compilation|omnibus|soushuuhen|soushuu-hen)[\s　\-–—~〜:：]*$/iu,
    '',
  );
  const text = oneLine(stripped);
  if (!text || text === oneLine(core) || charLength(text) < 2) return '';
  return text;
}

/** Remove only the *leading* decorations (author/group/event brackets) while
 * keeping trailing markers such as 【完全版】, so series membership can be
 * judged on the real title text. */
function zeriStripLeadingDecorations(value) {
  let text = oneLine(String(value || ''));
  for (let i = 0; i < 4; i += 1) {
    const next = text.replace(
      /^(?:\[[^\]]{1,80}\]|\([^()]{1,80}\)|【[^】]{1,80}】)\s*/u,
      '',
    );
    if (next === text) break;
    text = next;
  }
  return text;
}

/** Does a same-author related work belong to the compilation's series? A work
 * whose title starts with the series base ("蝶子"/"Chouko") is a sibling entry
 * (蝶子II/III/IV/V, 蝶子-性倫理…(1)(2)(3), 蝶子杂图整合, 蝶子 完全版 …). */
function zeriMatchesCompilationSeries(gallery, bases) {
  if (!bases.length) return false;
  const titles = [gallery?.englishTitle, gallery?.japaneseTitle].filter(Boolean);
  for (const rawTitle of titles) {
    const key = normKey(zeriStripLeadingDecorations(rawTitle || ''));
    if (!key) continue;
    for (const base of bases) {
      const baseKey = normKey(base);
      if (!baseKey || baseKey.length < 2 || !key.startsWith(baseKey)) continue;
      const rest = key.slice(baseKey.length);
      if (!rest) continue;
      return true;
    }
  }
  return false;
}

function buildZeriResult(current, collected) {
  const result = classifyBridgeResults(current, [...collected.values()], {
    maxRelated: 60,
    // Zeri list cards often carry a creator guessed from the title; a clearly
    // different guessed creator must not turn a same-title work into a
    // translation ("[772ya] Secret Garden" vs "[Homunculus] Secret Garden").
    guessedCreatorConflict: true,
  });
  const currentKeys = [
    normKey(coreTitle(current.englishTitle || '')),
    normKey(coreTitle(current.japaneseTitle || '')),
  ].filter((key) => key.length >= 2);
  const currentRawNorm = normKey(
    `${current.englishTitle || ''} ${current.japaneseTitle || ''}`,
  );
  const simpleBase = (value) =>
    normKey(
      String(value || '')
        .replace(/\[[^\]]+\]/g, ' ')
        .replace(/[\(（][^\)）]*[\)）]/g, ' ')
        .replace(/\s+(?:第\s*\d+\s*話|ch(?:apter)?\.?\s*\d+).*$/i, ' ')
        .trim(),
    );
  const currentSimpleBaseKeys = [
    simpleBase(current.englishTitle),
    simpleBase(current.japaneseTitle),
  ].filter((key) => key.length >= 2);
  const creatorNameKeys = (gallery) => {
    const keys = new Set();
    const add = (value) => {
      const key = normKey(value || '');
      if (key) keys.add(key);
    };
    for (const name of gallery.artists || []) {
      // Keep the original (often Japanese) name too: title annotations such as
      // "(蝶子)" must match the artist even when only the romanized alias is
      // known to the title parser.
      add(name);
      for (const alias of artistAliases(name)) add(alias);
    }
    for (const tag of gallery.tags || []) {
      if (tag && (tag.type === 'artist' || tag.type === 'group')) {
        add(tag.name);
        add(tag.slug);
      }
    }
    return keys;
  };
  const currentCreatorKeys = creatorNameKeys(current);
  const parentheticalMatch = (gallery) => {
    // Same-creator entries are already classified reliably (series/translation
    // rules); a "(creator)" annotation must not demote them into related.
    if (sharesArtist(current, gallery) || sharesGroup(current, gallery)) return false;
    const candidateCreatorKeys = creatorNameKeys(gallery);
    const candidateRaw = String(
      `${gallery.englishTitle || ''} ${gallery.japaneseTitle || ''}`,
    );
    for (const match of candidateRaw.matchAll(/[\(（]([^\)）]+)[\)）]/g)) {
      const raw = match[1];
      if (isNonSeriesParenthetical(raw)) continue;
      const key = normKey(raw);
      // "Group (Artist)" annotations refer to the creator, not to a series;
      // never let them demote same-creator series entries into related.
      if (currentCreatorKeys.has(key) || candidateCreatorKeys.has(key)) continue;
      if (key.length >= 2 && currentRawNorm.includes(key)) return true;
    }
    return false;
  };
  const sameAuthor = [];
  const titleOnly = [];
  const assignedIds = new Set(
    [...(result.translations || []), ...(result.series || [])].map(
      (gallery) => `${gallery.source || 'nhentai'}:${gallery.id}`,
    ),
  );
  const allCollected = [...collected.values()];
  // When the current work is a 総集編/完全版, its series base ("蝶子"/"Chouko")
  // identifies related entries. A candidate title that *mentions* the base
  // anywhere (e.g. 「淫棒通信-C106-蝶子ASMR…」) is a related work, not an
  // unrelated same-author title.
  const compilationBaseKeys = [
    zeriCompilationBase(current.englishTitle),
    zeriCompilationBase(current.japaneseTitle),
  ]
    .map((base) => normKey(base))
    .filter((key) => key.length >= 2);
  result.related = allCollected.filter((gallery) => {
    if (String(gallery.id) === String(current.id)) return false;
    if (assignedIds.has(`${gallery.source || 'nhentai'}:${gallery.id}`)) {
      return false;
    }
    const candidateKeys = [
      normKey(coreTitle(gallery.englishTitle || '')),
      normKey(coreTitle(gallery.japaneseTitle || '')),
    ].filter((key) => key.length >= 2);
    const titleMatched = currentKeys.some((currentKey) =>
      candidateKeys.some(
        (candidateKey) =>
          candidateKey.includes(currentKey) ||
          currentKey.includes(candidateKey),
      ),
    );
    const stripChapter = (value) =>
      coreTitle(value)
        .replace(/^(?:\s*\[[^\]]+\]\s*)+/u, '')
        .replace(/(?:\s*\[[^\]]+\]\s*)+$/u, '')
        .replace(/\s+(?:第\s*\d+\s*話|ch(?:apter)?\.?\s*\d+).*$/i, '')
        .trim();
    const currentBaseKeys = [current.englishTitle, current.japaneseTitle]
      .map(stripChapter)
      .filter((value) => value && value.length >= 4)
      .map((value) => normKey(value));
    const candidateBaseKeys = [gallery.englishTitle, gallery.japaneseTitle]
      .map(stripChapter)
      .filter((value) => value && value.length >= 4)
      .map((value) => normKey(value));
    const chapterBaseMatched = currentBaseKeys.some((currentKey) =>
      candidateBaseKeys.some(
        (candidateKey) =>
          candidateKey.includes(currentKey) ||
          currentKey.includes(candidateKey),
      ),
    );
    const parentheticalMatched = parentheticalMatch(gallery);
    const candidateRawTitle = normKey(
      `${gallery.englishTitle || ''} ${gallery.japaneseTitle || ''}`,
    );
    const simpleBaseMatched = currentSimpleBaseKeys.some((key) =>
      candidateRawTitle.includes(key),
    );
    const manyArtists =
      (gallery.artists || []).length > 3 ||
      /comic\s*exe|anthology|アンソロジー/i.test(
        `${gallery.englishTitle || ''} ${gallery.japaneseTitle || ''}`,
      );
    const artistConflict =
      (current.artists || []).length > 0 &&
      (gallery.artists || []).length > 0 &&
      !sharesArtist(current, gallery);
    const candidateTitle = `${gallery.englishTitle || ''} ${
      gallery.japaneseTitle || ''
    }`;
    const compilationBaseMatched =
      compilationBaseKeys.length > 0 &&
      compilationBaseKeys.some((key) => candidateRawTitle.includes(key));
    const chapterMatched =
      /第\s*\d+\s*話|ch(?:apter)?\.?\s*\d+|\bvol\.?\s*\d+/i.test(candidateTitle);
    const titlePass =
      isHighRelevanceMatch(current, gallery) ||
      titleMatched ||
      chapterBaseMatched ||
      parentheticalMatched ||
      simpleBaseMatched ||
      compilationBaseMatched;
    // 「相关作品」要求同作者：作者靠标题猜测（artistGuessed）时不算同作者，
    // 否则不同作者、仅标题沾边的作品会被塞进相关作品。
    // Results of the server-side author+title query are author-confirmed even
    // before hydration (the server already filtered on the artist tag), so a
    // guessed Japanese alias must not demote them into fallback/no-result.
    const sameAuthorMatch =
      !manyArtists &&
      (sharesArtist(current, gallery) ||
        sharesGroup(current, gallery) ||
        gallery.authorFiltered === true);
    if (titlePass && sameAuthorMatch) return true;
    if (titlePass) {
      titleOnly.push(gallery);
      return false;
    }
    if (sameAuthorMatch) {
      sameAuthor.push(gallery);
    }
    return false;
  });

  const sameAuthorIds = new Set();
  result.sameAuthor = sortVariants(
    sameAuthor.filter((gallery) => {
      const id = `${gallery.source || 'nhentai'}:${gallery.id}`;
      if (sameAuthorIds.has(id)) return false;
      sameAuthorIds.add(id);
      return true;
    }),
  );
  // Keep every collected candidate somewhere: previously unmatched entries
  // were dropped silently (81 collected -> 25 shown). Append leftovers to
  // same-author as a best-effort fallback instead of discarding them.
  const assigned = new Set(
    [
      ...(result.translations || []),
      ...(result.series || []),
      ...(result.related || []),
      ...(result.sameAuthor || []),
      // titleOnly items are already low-relevance; do not duplicate them into
      // the sameAuthor/fallback buckets (desktop then hides them from 可能感兴趣).
      ...(titleOnly || []),
    ].map((gallery) => `${gallery.source || 'nhentai'}:${gallery.id}`),
  );
  const fallbackScore = (gallery) =>
    Math.max(
      titleSimilarity(current.englishTitle, gallery.englishTitle),
      titleSimilarity(current.japaneseTitle, gallery.japaneseTitle),
    ) +
    (sharesArtist(current, gallery) ? 0.2 : 0) +
    (sharesGroup(current, gallery) ? 0.1 : 0);
  const leftovers = [];
  for (const gallery of allCollected) {
    if (String(gallery.id) === String(current.id)) continue;
    const key = `${gallery.source || 'nhentai'}:${gallery.id}`;
    if (assigned.has(key)) continue;
    assigned.add(key);
    leftovers.push(gallery);
  }
  leftovers.sort((a, b) => fallbackScore(b) - fallbackScore(a));
  const isReady = (gallery) =>
    (gallery.pageUrls || []).length > 0 || Number(gallery.pages) > 0;
  const leftoverReady = leftovers.filter(isReady);
  const leftoverPending = leftovers.filter((gallery) => !isReady(gallery));
  const leftoverReadyTotal = leftoverReady.length;
  const leftoverPendingTotal = leftoverPending.length;
  for (const gallery of leftoverReady.slice(0, 40)) {
    result.sameAuthor.push({ ...gallery, fallbackKept: true, similarity: fallbackScore(gallery) });
  }
  // Un-hydrated leftovers are rarely relevant and used to bloat the payload
  // (mirrored into lowRelated) and be reprocessed by every desktop enrichment
  // pass. Keep only a count for diagnostics; do not ship or hydrate them.
  result.fallbackPendingSkipped = leftoverPendingTotal;
  result.fallbackReadyAvailable = leftoverReadyTotal;
  // Defensive: stale pending flags can survive reclassify merges from older
  // payloads; never surface them again.
  result.sameAuthor = result.sameAuthor.filter(
    (gallery) => !gallery.fallbackPending,
  );

  result.sameAuthor = result.sameAuthor
    .map((gallery) => ({
      ...gallery,
      similarity: Number.isFinite(gallery.similarity)
        ? gallery.similarity
        : fallbackScore(gallery),
    }))
    .sort((a, b) => b.similarity - a.similarity);

  // A 総集編/完全版 entry carries no series number of its own, so its sibling
  // numbered works would otherwise fall into "related". Derive the compilation
  // base ("蝶子"/"Chouko") and promote matching numbered works into series.
  const compilationBases = [
    zeriCompilationBase(current.englishTitle),
    zeriCompilationBase(current.japaneseTitle),
  ].filter(Boolean);
  if (compilationBases.length) {
    const promotedSeries = [];
    const promote = (list) =>
      (list || []).filter((gallery) => {
        if (!zeriMatchesCompilationSeries(gallery, compilationBases)) {
          return true;
        }
        promotedSeries.push(gallery);
        return false;
      });
    result.related = promote(result.related);
    result.sameAuthor = promote(result.sameAuthor);
    if (promotedSeries.length) result.series.push(...promotedSeries);
  }

  result.series = groupVariantEntries(result.series);

  // Same creator + the current series name appearing as a standalone token in
  // the title (e.g. "淫棒通信﹣C106-蝶子ASMR…") are related short works, not
  // another series entry; flag them for the separate desktop section.
  const stripBrackets = (value) =>
    String(value || '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/[\(（][^\)）]*[\)）]/g, ' ')
      .trim();
  const seriesNameKeys = [
    normKey(coreTitle(stripBrackets(current.japaneseTitle || ''))),
    normKey(coreTitle(stripBrackets(current.englishTitle || ''))),
  ].filter((key) => key.length >= 2);
  const hasSeriesToken = (gallery) => {
    if (!sharesArtist(current, gallery) && !sharesGroup(current, gallery)) return false;
    const texts = [gallery.japaneseTitle, gallery.englishTitle].map((value) =>
      normKey(stripBrackets(value)),
    );
    return seriesNameKeys.some((key) => texts.some((text) => text.includes(key)));
  };
  if (current) delete current.sameAuthorShort;
  for (const gallery of allCollected) {
    if (!gallery || gallery.fallbackKept) continue;
    // The current work is never its own "same-author short work"; leaving the
    // flag on APP.gallery used to leak into the payload's current object.
    if (String(gallery.id) === String(current.id)) continue;
    if (hasSeriesToken(gallery)) gallery.sameAuthorShort = true;
  }
  const confirmedAuthor = result.sameAuthor.filter((gallery) => !gallery.fallbackKept);
  const fallbackItems = result.sameAuthor.filter((gallery) => gallery.fallbackKept);
  result.sameAuthor = [...groupVariantEntries(confirmedAuthor), ...fallbackItems];
  result.related = groupVariantEntries(result.related || []);
  const relatedRank = (gallery) => {
    const candidateKeys = [
      normKey(coreTitle(gallery.englishTitle || '')),
      normKey(coreTitle(gallery.japaneseTitle || '')),
    ].filter((key) => key.length >= 2);
    const titleMatched = currentKeys.some((currentKey) =>
      candidateKeys.some(
        (candidateKey) =>
          candidateKey.includes(currentKey) ||
          currentKey.includes(candidateKey),
      ),
    );
    const chapterMatched =
      /第\s*\d+\s*話|ch(?:apter)?\.?\s*\d+|\bvol\.?\s*\d+/i.test(
        `${gallery.englishTitle || ''} ${gallery.japaneseTitle || ''}`,
      );
    const candidateRawRank = normKey(
      `${gallery.englishTitle || ''} ${gallery.japaneseTitle || ''}`,
    );
    const simpleBaseRank = currentSimpleBaseKeys.some((key) =>
      candidateRawRank.includes(key),
    );
    return (
      (titleMatched ? 100 : 0) +
      (simpleBaseRank ? 80 : 0) +
      (parentheticalMatch(gallery) ? 50 : 0) +
      (chapterMatched ? 20 : 0) +
      (sharesArtist(current, gallery) ? 10 : 0)
    );
  };
  result.related.sort(
    (a, b) =>
      languageRank(a) - languageRank(b) ||
      relatedRank(b) - relatedRank(a) ||
      compareVariants(a, b),
  );

  result.titleOnly = titleOnly;
  result.highRelated = result.related;
  const highIds = new Set(
    result.related.map((gallery) => `${gallery.source || 'nhentai'}:${gallery.id}`),
  );
  const lowRelated = [...result.sameAuthor];
  const lowIds = new Set(
    lowRelated.map((gallery) => `${gallery.source || 'nhentai'}:${gallery.id}`),
  );
  for (const gallery of collected.values()) {
    const key = `${gallery.source || 'nhentai'}:${gallery.id}`;
    if (!gallery.lowRelevance || highIds.has(key) || lowIds.has(key)) continue;
    if (!sharesArtist(current, gallery)) continue;
    lowIds.add(key);
    lowRelated.push(gallery);
  }
  result.lowRelated = lowRelated;
  const currentIssue = zeriMagazineIssue(current);
  const currentArtistKeys = new Set(
    (current.artists || []).map((name) => normKey(name)).filter(Boolean),
  );
  result.magazineIssues = currentIssue
    ? [...collected.values()].filter((gallery) => {
        if (String(gallery.id) === String(current.id)) return false;
        const issue = zeriMagazineIssue(gallery);
        if (!issue || issue.baseKey !== currentIssue.baseKey) return false;
        const sharesCurrentArtist = (gallery.artists || []).some((name) =>
          currentArtistKeys.has(normKey(name)),
        );
        return currentArtistKeys.size > 0 && sharesCurrentArtist;
      })
    : [];
  return result;
}

function zeriSecondaryTitles(gallery) {
  const out = [];
  const add = (value) => {
    const text = oneLine(value);
    if (text.length >= 3 && text.length <= 100 && !out.includes(text)) {
      out.push(text);
    }
  };
  for (const raw of [gallery.englishTitle, gallery.japaneseTitle]) {
    const text = String(raw || '');
    for (const match of text.matchAll(/["「『]([^"」』]{3,100})["」』]/g)) {
      add(match[1]);
    }
    const bar = text.indexOf('|');
    if (bar >= 0) add(text.slice(bar + 1).split(/[\(（]/)[0]);
  }
  return out.slice(0, 4);
}

async function discoverZeriVariants(current, options = {}) {
  const {
    onProgress = () => {},
    onPartial = null,
    isCancelled = () => false,
    deep = false,
  } = options;
  const scanStartedAt = Date.now();
  const zeriProfile = sourceProfile('zeri');
  const scanBudgetMs = zeriProfile.scanBudgetMs[deep ? 'deep' : 'normal'];
  const queries = bridgeQueriesFor('zeri', current);
  const queryStats = [];
  const collected = new Map();
  const errors = [];
  let lastPublish = 0;
  const statsSnapshot = (res) => ({
    collected: collected.size,
    uniqueCollected: collected.size,
    resultCount:
      (res.translations || []).length +
      (res.series || []).length +
      (res.related || []).length +
      (res.sameAuthor || []).length +
      (res.titleOnly || []).length,
    queries: queryStats.slice(0, 6).map((entry) => ({
      label: entry.label,
      cards: entry.cards || 0,
      parsed: entry.parsed || 0,
      filtered: entry.filteredOut || 0,
    })),
  });
  const publish = () => {
    if (typeof onPartial !== 'function' || !collected.size) return;
    const now = Date.now();
    if (now - lastPublish < 1200) return;
    lastPublish = now;
    const partial = buildZeriResult(current, collected);
    partial.zeriStats = statsSnapshot(partial);
    onPartial(partial);
  };

  // Candidate caps are applied after ranking so same-title uploads by other
  // creators cannot fill the quota before the real translations are seen.
  const rankZeriCards = zeriCandidateRank(current);

  await mapLimit(queries, 3, async (query) => {
    if (isCancelled()) throw makeAbortError();
    try {
      const stats = {};
      const found = await searchZeriComics(query, {
        maxCandidates: deep ? 70 : 50,
        maxPages: 2,
        rank: rankZeriCards,
        excludeId: current.id,
        onProgress,
        isCancelled,
        stats,
      });
      queryStats.push({ label: query, ...stats });
      for (const gallery of found) {
        mergeZeriCollected(collected, gallery);
      }
      publish();
    } catch (error) {
      errors.push(`Zeri 搜索「${query}」：${error.message}`);
    }
  });

  // 「作者 + 标题」组合查询：作者标签过滤 + 标题关键字，服务端按 AND 过滤。
  // 登录态 legacy 模板只认加密 gt_id（数字 tag_id 会被静默忽略），所以优先用
  // 当前作品 Artist 标签 URL 里的 gt_id；匿名解析数字 tag_id 仅在没有标签信息
  // 时兜底。
  let authorTitleQueries = zeriAuthorTitleQueries(current);
  if (!authorTitleQueries.length && Date.now() - scanStartedAt < scanBudgetMs) {
    if (isCancelled()) throw makeAbortError();
    try {
      onProgress('Zeri 作者标签：缺少可用标签，正在匿名解析数字 tag_id…');
      const artistTags = await zeriResolveArtistTagIds(current);
      if (isCancelled()) throw makeAbortError();
      if (artistTags.length) {
        authorTitleQueries = zeriAuthorTitleQueries(current, {
          artistTagIds: artistTags.map((tag) => tag.tagId),
        });
      }
    } catch (error) {
      if (error && error.name === 'AbortError') throw error;
      errors.push(`Zeri 作者标签解析：${error.message}`);
    }
  }
  const combinedCardFilter = zeriCombinedCandidateFilter(current);
  authorTitleQueries = authorTitleQueries.slice(0, deep ? 4 : 2);
  for (const item of authorTitleQueries) {
    if (isCancelled()) throw makeAbortError();
    if (Date.now() - scanStartedAt >= scanBudgetMs) break;
    try {
      const stats = {};
      const found = await searchZeriComics(item.keyword, {
        tagId: item.tagId,
        gtId: item.gtId,
        label: item.label,
        maxCandidates: deep ? 60 : 40,
        maxPages: deep ? 2 : 1,
        rank: rankZeriCards,
        filter: combinedCardFilter,
        // A working gt_id/tag_id filter returns ~10-40 cards; a broad search
        // page returns ~100. Only filter the latter.
        filterMinCards: 50,
        markAuthorFiltered: true,
        excludeId: current.id,
        onProgress,
        isCancelled,
        stats,
      });
      queryStats.push({ label: item.label, ...stats });
      if (typeof nhdDiag === 'function') {
        nhdDiag('combined', {
          label: item.label,
          gt: item.gtId ? 1 : 0,
          tag: item.tagId || '',
          cards: stats.cards || 0,
          kept: stats.parsed || 0,
          filtered: stats.filteredOut || 0,
        });
      }
      for (const gallery of found) {
        mergeZeriCollected(collected, gallery);
      }
    } catch (error) {
      errors.push(`Zeri ${item.label}：${error.message}`);
    }
    publish();
    await sleep(220);
  }

  const artistUrls = [
    ...new Set(
      (current.tags || [])
        .filter((tag) => tag.type === 'artist' && tag.url)
        .map((tag) => tag.url),
    ),
  ].slice(0, zeriProfile.authorPages[deep ? 'deep' : 'normal']);
  if (artistUrls.length) {
    onProgress(`Zeri 作者页：开始读取 ${artistUrls.length} 个作者页…`);
  }
  for (const artistUrl of artistUrls) {
    if (isCancelled()) throw makeAbortError();
    if (Date.now() - scanStartedAt >= scanBudgetMs) break;
    try {
      const stats = {};
      const found = await searchZeriComics('作者页', {
        url: artistUrl,
        maxCandidates: deep ? 300 : 80,
        maxPages: deep ? 4 : 2,
        excludeId: current.id,
        onProgress,
        isCancelled,
        stats,
      });
      queryStats.push({ label: '作者页', ...stats });
      for (const gallery of found) {
        mergeZeriCollected(collected, gallery);
      }
    } catch (error) {
      errors.push(`Zeri 作者页：${error.message}`);
    }
    publish();
    await sleep(220);
  }

  const groupUrls = deep
    ? [
        ...new Set(
          (current.tags || [])
            .filter((tag) => tag?.type === 'group' || tag?.type === 'circle')
            .map((tag) => String(tag.url || ''))
            .filter(Boolean),
        ),
      ].slice(0, 2)
    : [];
  for (const groupUrl of groupUrls) {
    if (isCancelled()) throw makeAbortError();
    if (Date.now() - scanStartedAt >= scanBudgetMs) break;
    try {
      const stats = {};
      const found = await searchZeriComics('社团页', {
        url: groupUrl,
        maxCandidates: 100,
        maxPages: 2,
        excludeId: current.id,
        onProgress,
        isCancelled,
        stats,
      });
      queryStats.push({ label: '社团页', ...stats });
      for (const gallery of found) {
        mergeZeriCollected(collected, gallery);
      }
    } catch (error) {
      errors.push(`Zeri 社团页：${error.message}`);
    }
    publish();
    await sleep(220);
  }

  const hydrationLimit =
    Date.now() - scanStartedAt >= scanBudgetMs
      ? 0
      : zeriProfile.hydrationLimit[deep ? 'deep' : 'normal'];
  const currentKeysForRank = [
    normKey(coreTitle(current.englishTitle || '')),
    normKey(coreTitle(current.japaneseTitle || '')),
  ].filter((key) => key.length >= 2);
  const currentRawForRank = normKey(
    `${current.englishTitle || ''} ${current.japaneseTitle || ''}`,
  );
  const rank = (gallery) => {
    const candidateRaw = String(
      `${gallery.englishTitle || ''} ${gallery.japaneseTitle || ''}`,
    );
    const parenthetical = [...candidateRaw.matchAll(/[\(（]([^\)）]+)[\)）]/g)].some(
      (match) => {
        const key = normKey(match[1]);
        return key.length >= 2 && currentRawForRank.includes(key);
      },
    );
    const keys = [
      normKey(coreTitle(gallery.englishTitle || '')),
      normKey(coreTitle(gallery.japaneseTitle || '')),
    ].filter((key) => key.length >= 2);
    const titleMatched = currentKeysForRank.some((currentKey) =>
      keys.some(
        (key) => key.includes(currentKey) || currentKey.includes(key),
      ),
    );
    const chapter = /第\s*\d+\s*話|ch(?:apter)?\.?\s*\d+|\bvol\.?\s*\d+/i.test(
      `${gallery.englishTitle || ''} ${gallery.japaneseTitle || ''}`,
    );
    return (
      (gallery.authorFiltered ? 500 : 0) +
      (titleMatched ? 100 : 0) +
      (parenthetical ? 60 : 0) +
      (chapter ? 20 : 0) +
      (sharesArtist(current, gallery) ? 10 : 0) +
      (sharesGroup(current, gallery) ? 8 : 0) +
      (gallery.artistGuessed ? 25 : 0)
    );
  };
  const pending = [...collected.entries()]
    .filter(
      ([, gallery]) =>
        !(gallery.pageUrls?.length && gallery.artists?.length),
    )
    .sort((a, b) => rank(b[1]) - rank(a[1]))
    .slice(0, hydrationLimit);
  if (pending.length) {
    onProgress(`Zeri 作者页阶段完成，开始补全 ${pending.length} 个候选…`);
  }
  const markHydrateFailure = (gallery) => {
    gallery.hydrateFailures = (gallery.hydrateFailures || 0) + 1;
    if (gallery.hydrateFailures >= 2) gallery.hydrateUnavailable = true;
    const entry = collected.get(String(gallery.id));
    if (entry) {
      entry.hydrateFailures = gallery.hydrateFailures;
      entry.hydrateUnavailable = gallery.hydrateUnavailable;
    }
  };
  let hydrated = 0;
  await mapLimit(pending, 6, async ([id, gallery]) => {
    if (isCancelled()) throw makeAbortError();
    if (Date.now() - scanStartedAt >= scanBudgetMs) return;
    hydrated++;
    onProgress(`正在补全 Zeri 候选 ${hydrated}/${pending.length}…`);
    try {
      const full = await hydrateZeriCandidate(gallery);
      if (full) {
        collected.set(id, {
          ...gallery,
          ...full,
          id: gallery.id,
          url: gallery.url,
          sourceUrl: gallery.sourceUrl,
        });
        publish();
      } else {
        markHydrateFailure(gallery);
      }
    } catch (error) {
      // keep the lightweight card; track repeat failures for a "detail
      // unavailable" hint instead of looping forever.
      markHydrateFailure(gallery);
    }
  });

  const highProbe = buildZeriResult(current, collected);
  const highIds = new Set(
    (highProbe.related || []).map((gallery) => String(gallery.id)),
  );
  const secondaryQueries = [];
  for (const gallery of (highProbe.related || []).slice(0, 10)) {
    for (const rawTitle of zeriSecondaryTitles(gallery)) {
      const title = String(rawTitle || '')
        .replace(/^[\s\-–—:：·・]+/u, '')
        .replace(/[\s\-–—:：·・]+$/u, '')
        .trim();
      if (!title) continue;
      if (!secondaryQueries.includes(title)) secondaryQueries.push(title);
    }
  }
  for (const query of secondaryQueries.slice(0, 12)) {
    if (isCancelled()) throw makeAbortError();
    if (Date.now() - scanStartedAt >= scanBudgetMs) break;
    try {
      const found = await searchZeriComics(query, {
        maxCandidates: 15,
        maxPages: 1,
        excludeId: current.id,
        onProgress,
        isCancelled,
      });
      for (const gallery of found) {
        if (highIds.has(String(gallery.id))) continue;
        gallery.lowRelevance = true;
        mergeZeriCollected(collected, gallery);
      }
    } catch (error) {
      errors.push(`Zeri 低相关搜索「${query}」：${error.message}`);
    }
    await sleep(180);
  }

  const incomplete = [...collected.values()]
    .filter((gallery) => {
      const pages = Number(gallery.pages) || 0;
      const urls = (gallery.pageUrls || []).length;
      // Zeri's detail page only ships ~10 preview thumbnails. If the total
      // page count equals the preview count, the real "length" value was not
      // parsed and the card cannot be sorted/downloaded correctly.
      return !pages || !urls || pages <= urls;
    })
    .slice(0, 24);
  if (incomplete.length) {
    await mapLimit(incomplete, 4, async (gallery) => {
      if (isCancelled()) throw makeAbortError();
      try {
        const full = await hydrateZeriCandidate(gallery, { force: true });
        if (full?.pages) {
          collected.set(gallery.id, {
            ...gallery,
            ...full,
            id: gallery.id,
            url: gallery.url,
            sourceUrl: gallery.sourceUrl,
          });
        }
      } catch (error) {
        /* keep the lightweight card */
      }
    });
  }

  onProgress('Zeri 补全完成，正在整理结果…');
  errors.push(...zeriQueryIssues(queryStats));
  const result = buildZeriResult(current, collected);
  nhdDebugLog('zeri-buckets', {
    collected: collected.size,
    translations: (result.translations || []).length,
    series: (result.series || []).length,
    related: (result.related || []).length,
    sameAuthor: (result.sameAuthor || []).length,
    sameAuthorShort: (result.sameAuthor || []).filter((g) => g.sameAuthorShort).length,
    fallback: (result.sameAuthor || []).filter((g) => g.fallbackKept).length,
    titleOnly: (result.titleOnly || []).length,
  });
  const fallbackReadyItems = (result.sameAuthor || []).filter(
    (gallery) => gallery.fallbackKept && !gallery.fallbackPending,
  );
  result.zeriStats = {
    collected: collected.size,
    uniqueCollected: collected.size,
    fallbackReadyTotal: fallbackReadyItems.length,
    fallbackPendingTotal: 0,
    fallbackSkippedTotal: Number(result.fallbackPendingSkipped) || 0,
    fallbackUnavailable: 0,
    fallbackTruncated: Math.max(
      0,
      (Number(result.fallbackReadyAvailable) || fallbackReadyItems.length) - 40,
    ),
    resultCount:
      (result.translations || []).length +
      (result.series || []).length +
      (result.related || []).length +
      (result.sameAuthor || []).length +
      (result.titleOnly || []).length,
    queries: queryStats.slice(0, 6).map((entry) => ({
      label: entry.label,
      cards: entry.cards || 0,
      parsed: entry.parsed || 0,
      filtered: entry.filteredOut || 0,
    })),
  };
  if (!collected.size) {
    errors.push(`Zeri 搜索没有解析到结果（${queries.join(' / ')}）`);
  }
  result.errors = errors;
  return result;
}

/** Collect every gallery bucket back into an id-keyed map. The background
 * hydration rebuild used to omit `titleOnly` (and other buckets), so candidates
 * classified there vanished from the final payload after the scan completed. */
function zeriCollectedFromResult(result) {
  const collected = new Map();
  const keys = [
    'translations',
    'compilations',
    'series',
    'related',
    'highRelated',
    'lowRelated',
    'sameAuthor',
    'titleOnly',
    'magazineIssues',
    'authorMagazineIssues',
  ];
  for (const key of keys) {
    for (const gallery of result?.[key] || []) {
      if (gallery && gallery.id != null) {
        collected.set(String(gallery.id), gallery);
      }
    }
  }
  return collected;
}

/**
 * Continue the Zeri author crawl after the first result is already visible.
 * This keeps the initial scan fast without permanently dropping author pages.
 */
async function continueZeriBackground(current, result, options = {}) {
  const {
    onProgress = () => {},
    onPartial = null,
    onHydrateProgress = null,
    isCancelled = () => false,
    skipArtistCrawl = false,
    batchSize = 20,
  } = options;
  const collected = zeriCollectedFromResult(result);
  const artistUrls = [
    ...new Set(
      (current.tags || [])
        .filter((tag) => tag.type === 'artist' && tag.url)
        .map((tag) => tag.url),
    ),
  ].slice(0, 3);
  const statsSnapshot = (res) => ({
    collected: collected.size,
    uniqueCollected: collected.size,
    resultCount:
      (res.translations || []).length +
      (res.series || []).length +
      (res.related || []).length +
      (res.sameAuthor || []).length +
      (res.titleOnly || []).length,
    queries: (result.zeriStats && result.zeriStats.queries) || [],
  });
  const publish = () => {
    if (typeof onPartial !== 'function') return;
    try {
      const next = buildZeriResult(current, collected);
      Object.assign(result, next);
      result.zeriStats = statsSnapshot(next);
      onPartial(result);
    } catch (error) {
      nhdDebugLog('onPartial-error', { message: String((error && error.message) || error) });
    }
  };
  if (!skipArtistCrawl) {
    for (const artistUrl of artistUrls) {
      if (isCancelled()) return;
      try {
        onProgress('后台继续读取 Zeri 作者页…');
        const found = await searchZeriComics('作者页', {
          url: artistUrl,
          maxCandidates: 300,
          maxPages: 4,
          excludeId: current.id,
          onProgress,
          isCancelled,
        });
        for (const gallery of found) {
          mergeZeriCollected(collected, gallery);
        }
        publish();
      } catch (error) {
        if (isAbortError(error)) return;
      }
      await sleep(260);
    }
  }

  const pending = [...collected.values()]
    .filter((gallery) => !(gallery.pageUrls?.length && gallery.artists?.length))
    // Server-side author+title matches are the highest-confidence candidates:
    // hydrate them before anything else.
    .sort((a, b) => (b.authorFiltered ? 1 : 0) - (a.authorFiltered ? 1 : 0))
    .slice(0, batchSize);
  nhdDebugLog('continue-pending', { collected: collected.size, pending: pending.length, batchSize });
  let hydrateDone = 0;
  let hydrateFailed = 0;
  let lastFailure = '';
  const reportHydrate = () => {
    nhdDebugLog('continue-progress', { done: hydrateDone, total: pending.length, failed: hydrateFailed });
    try {
      onProgress(
        `正在补全 Zeri 候选 ${hydrateDone}/${pending.length}（失败 ${hydrateFailed}）…`,
      );
    } catch (error) {
      /* status updates must never abort hydration */
    }
    if (typeof onHydrateProgress === 'function') {
      try {
        onHydrateProgress(hydrateDone, pending.length, hydrateFailed);
      } catch (error) {
        nhdDebugLog('onHydrateProgress-error', { message: String((error && error.message) || error) });
      }
    }
    if (hydrateDone % 10 === 0 || hydrateDone >= pending.length) publish();
  };
  reportHydrate();
  const hydrateOnce = async (gallery, timeoutMs) => {
    try {
      const full = await Promise.race([
        hydrateZeriCandidate(gallery),
        sleep(timeoutMs).then(() => null),
      ]);
      if (full) return { full, error: '' };
      return { full: null, error: `超时（${Math.round(timeoutMs / 1000)}s）` };
    } catch (error) {
      return { full: null, error: String((error && error.message) || error) };
    }
  };
  // Hydrate concurrently: the previous serial loop could spend up to 30s on a
  // single failing card, making a 60-card batch feel like minutes.
  await mapLimit(pending, 6, async (gallery) => {
    if (isCancelled()) return;
    let outcome = await hydrateOnce(gallery, 8000);
    if (!outcome.full && !isCancelled()) {
      outcome = await hydrateOnce(gallery, 8000);
    }
    if (isCancelled()) return;
    if (outcome.full) {
      collected.set(String(gallery.id), {
        ...gallery,
        ...outcome.full,
        id: gallery.id,
      });
    } else {
      hydrateFailed += 1;
      lastFailure = outcome.error || lastFailure;
    }
    hydrateDone += 1;
    reportHydrate();
    await sleep(120);
  });
  if (!isCancelled()) {
    if (hydrateFailed > 0) {
      const message = `Zeri 补全失败 ${hydrateFailed} 条（最后错误：${
        lastFailure || '超时'
      }）`;
      result.errors = [...(result.errors || []), message];
      nhdDebugLog('zeri-hydrate-fail', {
        failed: hydrateFailed,
        lastFailure,
      });
    }
    if (typeof onHydrateProgress === 'function') {
      onHydrateProgress(pending.length, pending.length, hydrateFailed);
    }
    publish();
  }
}





