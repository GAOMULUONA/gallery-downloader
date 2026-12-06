// ==UserScript==
// @name         Multi-Source Gallery Downloader
// @name:zh-CN   多源作品下载器
// @namespace    https://github.com/GAOMULUONA/gallery-downloader
// @version      1.0.0
// @description  Multi-source gallery downloader for nhentai, HanimeOne and Zeri: translations, uncensored variants, numbered series, cross-source search and direct ZIP downloads.
// @description:zh-CN  多源作品下载器，支持 nhentai、HanimeOne、Zeri：自动匹配翻译版本、未修正与同系列作品，支持跨源搜索和直接 ZIP 下载
// @author       GAOMULUONA
// @license      MIT
// @match        https://nhentai.net/g/*
// @match        https://nhentai.net/search*
// @match        https://hanimeone.me/comic/*
// @match        https://hanimeone.me/comics/search*
// @match        https://www.hanimeone.me/comic/*
// @match        https://www.hanimeone.me/comics/search*
// @match        https://zeri-m.monster/*
// @match        https://18comic.vip/*
// @match        https://*.18comic.vip/*
// @match        https://18comic.org/*
// @match        https://*.18comic.org/*
// @match        https://jmcomic.mobi/*
// @match        https://*.jmcomic.mobi/*
// @updateURL    https://raw.githubusercontent.com/GAOMULUONA/gallery-downloader/main/userscript/nhentai-downloader.user.js
// @downloadURL  https://raw.githubusercontent.com/GAOMULUONA/gallery-downloader/main/userscript/nhentai-downloader.user.js
// @run-at       document-idle
// @noframes
// @grant        GM_xmlhttpRequest
// @grant        GM_info
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_openInTab
// @grant        GM_cookie
// @grant        unsafeWindow
// @connect      nhentai.net
// @connect      hanimeone.me
// @connect      zeri-m.monster
// @connect      i.nhentai.net
// @connect      i2.nhentai.net
// @connect      i3.nhentai.net
// @connect      i5.nhentai.net
// @connect      i7.nhentai.net
// @connect      *
// ==/UserScript==

(function () {
'use strict';

/* ===== src/00-core.js ===== */
/* ------------------------------------------------------------------ *
 * Core helpers: titles, tags, sorting, paths, CBZ (ZIP) writer.
 * This file is concatenated into the userscript by build.mjs.
 * ------------------------------------------------------------------ */

const IMAGE_HOSTS = [
  'i.nhentai.net',
  'i2.nhentai.net',
  'i3.nhentai.net',
  'i5.nhentai.net',
  'i7.nhentai.net',
];

const IMAGE_EXT = {
  j: 'jpg',
  jpg: 'jpg',
  jpeg: 'jpg',
  p: 'png',
  png: 'png',
  g: 'gif',
  gif: 'gif',
  w: 'webp',
  webp: 'webp',
};

const LANGUAGE_LABELS = {
  chinese: '中文',
  japanese: '日文',
  english: '英文',
  korean: '韩文',
  spanish: '西班牙文',
  french: '法文',
  german: '德文',
  portuguese: '葡萄牙文',
  russian: '俄文',
  italian: '意大利文',
  vietnamese: '越南文',
  thai: '泰文',
  indonesian: '印尼文',
  polish: '波兰文',
  turkish: '土耳其文',
  dutch: '荷兰文',
  hungarian: '匈牙利文',
  czech: '捷克文',
  ukrainian: '乌克兰文',
  arabic: '阿拉伯文',
};

const LANGUAGE_ALIASES = {
  zh: 'chinese',
  中文: 'chinese',
  汉语: 'chinese',
  漢語: 'chinese',
  汉化: 'chinese',
  漢化: 'chinese',
  简体中文: 'chinese',
  繁體中文: 'chinese',
  'simplified chinese': 'chinese',
  'traditional chinese': 'chinese',
  'chinese (simplified)': 'chinese',
  'chinese (traditional)': 'chinese',
  en: 'english',
  英文: 'english',
  英语: 'english',
  英語: 'english',
  ja: 'japanese',
  jp: 'japanese',
  日文: 'japanese',
  日语: 'japanese',
  日本語: 'japanese',
  ko: 'korean',
  kr: 'korean',
  韩文: 'korean',
  韩语: 'korean',
  韓文: 'korean',
  한국어: 'korean',
  es: 'spanish',
  西班牙文: 'spanish',
  西班牙语: 'spanish',
  fr: 'french',
  法文: 'french',
  法语: 'french',
  de: 'german',
  德文: 'german',
  德语: 'german',
  pt: 'portuguese',
  葡萄牙文: 'portuguese',
  葡萄牙语: 'portuguese',
  ru: 'russian',
  俄文: 'russian',
  俄语: 'russian',
  it: 'italian',
  意大利文: 'italian',
  意大利语: 'italian',
  vi: 'vietnamese',
  越南文: 'vietnamese',
  越南语: 'vietnamese',
  th: 'thai',
  泰文: 'thai',
  泰语: 'thai',
  id: 'indonesian',
  印尼文: 'indonesian',
  印尼语: 'indonesian',
  pl: 'polish',
  波兰文: 'polish',
  波兰语: 'polish',
  tr: 'turkish',
  土耳其文: 'turkish',
  土耳其语: 'turkish',
  nl: 'dutch',
  荷兰文: 'dutch',
  荷兰语: 'dutch',
  hu: 'hungarian',
  匈牙利文: 'hungarian',
  匈牙利语: 'hungarian',
  cs: 'czech',
  捷克文: 'czech',
  捷克语: 'czech',
  uk: 'ukrainian',
  乌克兰文: 'ukrainian',
  乌克兰语: 'ukrainian',
  ar: 'arabic',
  阿拉伯文: 'arabic',
  阿拉伯语: 'arabic',
};

const LANGUAGE_ISO = {
  chinese: 'zh',
  japanese: 'ja',
  english: 'en',
  korean: 'ko',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  portuguese: 'pt',
  russian: 'ru',
  italian: 'it',
  vietnamese: 'vi',
  thai: 'th',
  indonesian: 'id',
  polish: 'pl',
  turkish: 'tr',
  dutch: 'nl',
  hungarian: 'hu',
  czech: 'cs',
  ukrainian: 'uk',
  arabic: 'ar',
};

const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

function cleanText(value) {
  return String(value == null ? '' : value)
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();
}

function oneLine(value) {
  return cleanText(value).replace(/\s+/g, ' ').trim();
}

/**
 * Translation uploads sometimes mangle the leading decoration into a stray
 * closing bracket, e.g. "][Artist] Title" instead of "[Artist] Title".
 * A leading "]" is never meaningful and breaks every decoration-stripping
 * rule, so remove it (and its siblings) before anything else.
 */
function stripLeadingTitleJunk(value) {
  return oneLine(value)
    .replace(/^[\s\]］）)】」』〕｝}]+/u, '')
    .trim();
}

/** Normalised key used for comparing titles across translations. */
function normKey(value) {
  return oneLine(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

function charLength(value) {
  return Array.from(value).length;
}

function truncateChars(value, max) {
  const chars = Array.from(value);
  return chars.length <= max ? value : chars.slice(0, max).join('');
}

/**
 * Make one filesystem path segment safe on Windows, macOS and Linux.
 * We deliberately replace illegal characters instead of dropping them so
 * two different titles do not silently collapse into the same directory.
 */
function sanitizeSegment(value, fallback = 'Untitled', max = 80) {
  let text = oneLine(value)
    .normalize('NFC')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '');

  text = truncateChars(text, max).replace(/[.\s]+$/g, '');

  if (!text || text === '.' || text === '..') text = fallback;
  if (RESERVED_WINDOWS_NAMES.test(text)) text = `_${text}`;
  return text;
}

function sanitizeFileBase(value, fallback = 'Untitled', max = 100) {
  let text = sanitizeSegment(value, fallback, max);
  text = text.replace(/[.\s]+$/g, '');
  if (!text) text = fallback;
  return text;
}

/**
 * Best-effort series splitter.
 *   "Test 1"          -> { base: "Test",  index: 1 }
 *   "Test Vol. 2"     -> { base: "Test",  index: 2 }
 *   "Test (3)"        -> { base: "Test",  index: 3 }
 *   "テスト 第4話"     -> { base: "テスト", index: 4 }
 *   "Metamorphosis"   -> null
 */
function parseSeries(title) {
  const text = oneLine(title);
  if (!text) return null;

  let match = null;

  // Chapter / volume / part / episode / #123 (explicit marker, up to 4 digits).
  match = /^(.*?)(?:\s*[-–—:]\s*)?(?:ch(?:apter)?|vol(?:ume)?|part|ep(?:isode)?|#)\.?\s*[\(\[]?\s*(\d{1,4})(?:\.\d+)?\s*[\)\]]?\s*$/i.exec(
    text,
  );
  // The marker above is mandatory; otherwise "Room 101" would be a series.

  // "Test - 2" / "Test: 2" (1-2 digits, to avoid years like 2049).
  if (!match) {
    match = /^(.*?)[\s\-–—:]+\s*[\(\[]?\s*(\d{1,2})(?:\.\d+)?\s*[\)\]]?\s*$/.exec(text);
  }

  // "Test (2)" / "Test [2]"
  if (!match) {
    match = /^(.*?)\s*[\(\[]\s*(\d{1,3})(?:\.\d+)?\s*[\)\]]\s*$/.exec(text);
  }

  // Ellipsis-numbered parts: "…ので…2", "node...2".
  if (!match) {
    match = /^(.*?)(?:…|\.{2,})\s*(\d{1,3})(?:\.\d+)?\s*$/u.exec(text);
  }

  // Japanese "第3話" / "3話" / "3巻" / "5人目" / "2日目"
  if (!match) {
    match = /^(.*?)[\s　]*(?:第\s*)?(\d{1,4})\s*(?:話|话|章|巻|卷|人目|日目|回|号|作目)\s*$/u.exec(text);
  }

  // English counter: "Rinjin wa Yuumei Haishinsha 5-ninme"
  if (!match) {
    match = /^(.*?)[\s\-–—]+(\d{1,3})\s*[- ]?(?:ninme|nime)$/iu.exec(text);
  }

  // Japanese numbered works often omit the 話/巻 suffix: "人間操作リモコン3".
  // Only allow this when the base actually contains kana/kanji, so titles such
  // as "Room 2049" are not turned into series entries. Closing punctuation
  // between the base and the number is common ("…聞いてない!3") and must not
  // hide the series index, otherwise part 1 and part 3 compare as the same work.
  if (!match) {
    match =
      /^(.*[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\s　!！?？。、,，.…・:：~〜\-–—]*(\d{1,3})$/u.exec(
        text,
      );
  }

  if (!match) return null;

  const base = match[1]
    .replace(/[\s\-–—:：!！?？。、,，.…・~〜([{（【「『"“]+$/g, '')
    .trim();
  const index = Number(match[2]);
  if (!base || charLength(base) < 3) return null;
  if (!Number.isFinite(index) || index < 0 || index > 999) return null;
  return { base, index };
}

/** Does `title` look like `base` plus a series/chapter number? */
function partSeriesInfo(title) {
  const core = coreTitle(title || '');
  const match =
    /^(.*?)\s*(前編|後編|中編|前篇|後篇|中篇|上巻|下巻|Zenpen|Kouhen|Part\s*(?:1|2|I{1,2}))\s*$/i.exec(
      core,
    );
  if (!match) return null;
  const base = match[1].trim();
  if (charLength(base) < 3) return null;
  return { base, part: normKey(match[2]) };
}

function isPartSeriesPair(current, candidate) {
  const currentPart = partSeriesInfo(
    current?.englishTitle || current?.japaneseTitle || '',
  ) || partSeriesInfo(current?.japaneseTitle || '');
  const candidatePart = partSeriesInfo(
    candidate?.englishTitle || candidate?.japaneseTitle || '',
  ) || partSeriesInfo(candidate?.japaneseTitle || '');
  if (!currentPart || !candidatePart) return false;
  return (
    normKey(currentPart.base) === normKey(candidatePart.base) &&
    currentPart.part !== candidatePart.part
  );
}

function partSeriesBase(title) {
  return partSeriesInfo(title)?.base || '';
}

/**
 * If a numbered title ("Sister Contrast 2: ...") has a base that prefixes the
 * current work ("Sister Contrast ..."), treat it as the same series even when
 * the current title itself has no explicit number.
 */
function sharesNumberedSeriesBase(current, candidate) {
  const currentTexts = [
    current?.englishTitle,
    current?.japaneseTitle,
    current?.title?.pretty,
  ]
    .map((value) => normKey(searchTitleBase(value || '')))
    .filter(Boolean);
  if (!currentTexts.length) return false;

  const numberedBase = (value) => {
    const core = searchTitleBase(value || '');
    const match = /^(.{3,}?)\s*(\d{1,3}(?:\.\d+)?)(?=\D|$)/u.exec(core);
    return match ? normKey(match[1].replace(/[\s:：\-–—~〜]+$/u, '')) : '';
  };
  const currentBases = currentTexts
    .map((text) => numberedBase(text))
    .filter((base) => base.length >= 3);

  const candidateTexts = [
    candidate?.englishTitle,
    candidate?.japaneseTitle,
    candidate?.title?.pretty,
  ].filter(Boolean);
  for (const raw of candidateTexts) {
    const core = searchTitleBase(raw);
    const text = normKey(core);
    if (!text) continue;

    // Candidate starts with a numbered base, e.g. current "Sister Contrast ..."
    // vs candidate "Sister Contrast 2 ...".
    const candidateBase = numberedBase(raw);
    if (
      candidateBase &&
      currentTexts.some((currentText) => currentText.startsWith(candidateBase))
    ) {
      return true;
    }

    // Current starts with an unnumbered base and candidate adds the number.
    if (currentTexts.some((currentText) => text.startsWith(currentText))) {
      return true;
    }

    // The series marker can be at the end of the candidate title, e.g.
    // "... - Gal Yuina-chan to Ecchi 7".
    for (const base of currentBases) {
      if (text.startsWith(base) || text === base || text.endsWith(base)) return true;
      let from = 0;
      while (from < text.length) {
        const at = text.indexOf(base, from);
        if (at < 0) break;
        const after = text.slice(at + base.length);
        if (/^(?:第)?\d{1,3}(?:\.\d+)?/u.test(after)) return true;
        from = at + base.length;
      }
    }
  }
  return false;
}

/**
 * Detect a multi-work compilation such as "Title 1 + Title 2" or
 * "Title 1-3 / 総集編". Requires both a title marker and a substantially
 * larger page count than the current entry.
 */
function isCompilationCandidate(current, candidate, options = {}) {
  if (!current || !candidate) return false;
  if (String(current.id) === String(candidate.id)) return false;
  const currentPages = Number(current.pages) || 0;
  const candidatePages = Number(candidate.pages) || 0;

  // A different *known* creator means this is another work that merely reuses
  // words from the current title (e.g. "[Daiki Fuun] That Won't Fit...! All
  // Night Sex with the Biggest Cock Vol.1-5" vs "[Kakisoba] All Night Sex").
  const sameCreator =
    sharesArtist(current, candidate) || sharesGroup(current, candidate);
  if (
    (current.artists || []).length > 0 &&
    (candidate.artists || []).length > 0 &&
    !sameCreator
  ) {
    return false;
  }

  const titles = [
    candidate.englishTitle,
    candidate.japaneseTitle,
    candidate.title?.pretty,
  ].filter(Boolean);
  const currentCores = [
    searchTitleBase(current.englishTitle || ''),
    searchTitleBase(current.japaneseTitle || ''),
  ]
    .map((value) => stripNhentaiVolumeSuffix(value))
    .map((value) => normKey(value))
    .filter(Boolean);
  // Detect markers from the *raw* title before coreTitle() strips them:
  // coreTitle("…【総集編】") becomes the plain base, and
  // coreTitle("… 1-3") can collapse to "… 1".
  const rawTexts = titles.map((value) => normKey(value));
  const rawBases = titles.map((value) => normKey(searchTitleBase(value)));
  const referencesCurrentRaw = currentCores.some((currentCore) =>
    rawBases.some((text) => text.startsWith(currentCore)),
  );
  const rawCompilationMarker = titles.some((value) =>
    /(?:総集編?|總集篇?|总集篇?|合集|合本|soushuu-?hen|omnibus|complete\s+(?:edition|collection)|compilation|incomplete|ページ欠落|ページ抜け|缺页|残缺|missing\s+pages?)/iu.test(
      value,
    ),
  );
  const rawNumericRange = titles.some((value) =>
    /\d{1,3}\s*[-~～〜–—+＋]\s*\d{1,3}/u.test(value),
  );
  if (referencesCurrentRaw && (rawCompilationMarker || rawNumericRange)) {
    return true;
  }
  // Preferred path: a known same-series version (with a Japanese title) gives
  // us the series base; match collections against that before falling back to
  // the looser same-creator/page-count rule.
  const knownSeriesBases =
    options && options.knownSeriesBases instanceof Set
      ? options.knownSeriesBases
      : null;
  if (
    knownSeriesBases &&
    knownSeriesBases.size &&
    (rawCompilationMarker || rawNumericRange) &&
    currentPages &&
    candidatePages >= Math.ceil(currentPages * 1.3)
  ) {
    const candidateBases = titles.map((value) =>
      normKey(searchTitleBase(value)),
    );
    const matchesKnownSeriesBase = candidateBases.some((candidateBase) =>
      [...knownSeriesBases].some(
        (knownBase) =>
          knownBase &&
          candidateBase.length >= knownBase.length &&
          candidateBase.includes(knownBase),
      ),
    );
    if (matchesKnownSeriesBase) return true;
  }
  // Chinese-only uploads often have no Japanese title; collections of the same
  // series can then reference neither the current English nor Japanese base.
  // Same creator + an explicit range/collection marker + a much larger page
  // count is still strong enough to route them to compilations.
  if (
    sameCreator &&
    !String(current.japaneseTitle || '').trim() &&
    (rawCompilationMarker || rawNumericRange) &&
    currentPages &&
    candidatePages >= Math.ceil(currentPages * 1.3)
  ) {
    return true;
  }
  if (!currentPages || !candidatePages) return false;
  if (candidatePages < Math.ceil(currentPages * 1.3)) return false;

  for (const raw of titles) {
    const core = coreTitle(raw);
    if (!core) continue;
    const text = normKey(core);
    const baseText = normKey(searchTitleBase(raw));
    const referencesCurrent = currentCores.some((currentCore) => {
      if (currentCore.length < 3) return false;
      // The current title must be the base of the candidate title, not just a
      // coincidental substring. Unknown creators must satisfy the stricter
      // prefix rule because there is no creator evidence to fall back on.
      if (baseText.startsWith(currentCore)) return true;
      return sameCreator && text.includes(currentCore);
    });
    if (!referencesCurrent) continue;

    const plusJoin = /[+＋&＆]\s*\S+|(?:\+|＋|&|＆)\s*/u.test(core);
    const numericRange = /\d{1,3}\s*[-~〜～]\s*\d{1,3}/u.test(core);
    const explicitCompilation =
      /(?:総集編|合集|合訂|合订|omnibus|complete\s+collection)/iu.test(core);
    if (plusJoin || numericRange || explicitCompilation) return true;
  }
  return false;
}

/** True when a compilation title is marked as incomplete/missing pages. */
/** Normalize romanized Japanese titles enough to compare spelling variants. */
function normalizedRomajiTokens(value) {
  let text = String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/gu, '');
  text = text
    .replace(/gyaru/gu, 'gal')
    .replace(/meido/gu, 'maid')
    .replace(/syu/gu, 'shu')
    .replace(/uu/gu, 'u')
    .replace(/[^a-z0-9]+/gu, ' ');
  const stop = new Set([
    'the',
    'a',
    'an',
    'of',
    'to',
    'and',
    'in',
    'on',
    'my',
    'her',
    'his',
    'with',
    'is',
    'that',
    'this',
    'it',
    'for',
    'o',
    'wo',
    'no',
  ]);
  return new Set(
    text
      .split(/\s+/u)
      .map((token) => token.trim())
      .filter(
        (token) =>
          token.length >= 2 && !stop.has(token) && !/^\d+$/u.test(token),
      ),
  );
}

function sharedRomajiTokenCount(left, right) {
  const leftTokens = normalizedRomajiTokens(left);
  const rightTokens = normalizedRomajiTokens(right);
  if (!leftTokens.size || !rightTokens.size) return 0;
  let count = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) count += 1;
  }
  return count;
}

function isIncompleteCompilationTitle(value) {
  return /(?:incomplete|missing\s+pages?|ページ欠落|ページ抜け|缺页|残缺|未完成)/iu.test(
    String(value || ''),
  );
}

function groupSlugFromName(value) {
  return oneLine(value)
    .toLowerCase()
    .replace(/\s*[|｜]\s*/g, '-')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function groupRecords(gallery) {
  const records = [];
  const seen = new Set();
  const add = (record) => {
    const name = oneLine(record?.name || record?.slug || '');
    const slug = oneLine(record?.slug || '').toLowerCase();
    const id = Number(record?.id) || 0;
    const key = `${id}|${slug}|${normKey(name)}`;
    if (!name || seen.has(key)) return;
    seen.add(key);
    records.push({
      id,
      name,
      slug: slug || groupSlugFromName(name) || sanitizeSegment(name, 'Group', 80),
    });
  };
  for (const raw of gallery?.groups || []) {
    if (typeof raw === 'string') add({ name: raw });
    else add(raw);
  }
  for (const tag of gallery?.tags || []) {
    if (tag && tag.type === 'group') add(tag);
  }
  return records;
}

function groupSlugs(gallery) {
  return [...new Set(groupRecords(gallery).map((record) => record.slug).filter(Boolean))];
}

function groupFolderName(gallery) {
  return groupSlugs(gallery).join(' & ');
}

function sharesGroup(a, b) {
  const left = groupRecords(a);
  if (!left.length) return false;
  const right = groupRecords(b);
  const leftIds = new Set(left.map((group) => group.id).filter((id) => id > 0));
  const rightIds = new Set([
    ...right.map((group) => group.id).filter((id) => id > 0),
    ...((b && b.tagIds) || []).map(Number).filter(Boolean),
  ]);
  if ([...leftIds].some((id) => rightIds.has(id))) {
    return true;
  }
  return left.some((leftGroup) =>
    right.some(
      (rightGroup) =>
        (leftGroup.id > 0 &&
          rightGroup.id > 0 &&
          leftGroup.id === rightGroup.id) ||
        (leftGroup.slug &&
          rightGroup.slug &&
          leftGroup.slug === rightGroup.slug),
    ),
  );
}

function isPartSeriesCompilation(current, candidate) {
  const currentEnglish = partSeriesInfo(current?.englishTitle || '');
  const currentJapanese = partSeriesInfo(current?.japaneseTitle || '');
  if (!currentEnglish && !currentJapanese) return false;
  if (
    partSeriesInfo(candidate?.englishTitle || '') ||
    partSeriesInfo(candidate?.japaneseTitle || '')
  ) {
    return false;
  }
  const currentPages = Number(current?.pages) || 0;
  const candidatePages = Number(candidate?.pages) || 0;
  if (currentPages > 0 && candidatePages > 0 && candidatePages < currentPages) {
    return false;
  }

  // Japanese base is the strongest signal and avoids romanisation differences
  // such as Jima / Shima.
  if (currentJapanese) {
    const candidateJapanese = coreTitle(candidate?.japaneseTitle || '');
    if (
      candidateJapanese &&
      charLength(candidateJapanese) >= 3 &&
      isSameCoreTitle(currentJapanese.base, candidateJapanese)
    ) {
      return true;
    }
  }

  if (currentEnglish) {
    const candidateEnglish = coreTitle(candidate?.englishTitle || '');
    if (
      candidateEnglish &&
      charLength(candidateEnglish) >= 3 &&
      titleSimilarity(currentEnglish.base, candidateEnglish) >= 0.9 &&
      (sharesArtist(current, candidate) || sharesGroup(current, candidate))
    ) {
      return true;
    }
  }
  return false;
}

function matchesSeriesBase(title, base) {
  const t = normKey(title);
  const b = normKey(base);
  if (!t || !b || !t.startsWith(b)) return false;
  const rest = t.slice(b.length);
  return rest === '' || /^\d/.test(rest);
}

/**
 * Strip common upload decorations:
 *   "[MM] Title [English] [AI-Translated] [Digital]" -> "Title"
 * Leading circle/group brackets and trailing language/format brackets are
 * removed, but meaningful punctuation inside the title is kept.
 */
function coreTitle(value) {
  let text = stripLeadingTitleJunk(value);
  if (!text) return '';

  // Leading [group] / (group) / 【group】, at most twice.
  text = text.replace(
    /^(?:\s*(?:\[[^\]]{1,80}\]|\([^)]{1,80}\)|【[^】]{1,80}】)){1,2}\s*/u,
    '',
  );

  // Cut at the first title separator: "Original | English", "Title: Subtitle",
  // "Title - Subtitle", "Title ~ Subtitle". A hyphen inside a word (K-ON!) and
  // "Re:Zero" are intentionally left alone.
  const parts = text.split(
    /\s*[|｜]\s*|\s*[：]\s*|\s*[~～]\s*|\s+[-–—]\s+|:\s+/u,
  );
  if (parts[0] && parts[0].trim()) text = parts[0];

  // Trailing [English] [AI-Translated] [Digital] ... groups.
  text = text.replace(
    /(?:\s*(?:\[[^\]]{1,80}\]|\([^)]{1,80}\)|【[^】]{1,80}】))+\s*$/u,
    '',
  );

  // Trailing "- English" / ": Chinese" style suffixes.
  text = text.replace(
    /\s*[-–—:]\s*(?:english|japanese|chinese|translated|ai[\s-]*translated|digital|uncensored|decensored|colorized|colored|ongoing|complete)\s*$/iu,
    '',
  );

  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Search-friendly title base. nhentai's search index does not match leading
 * decoration such as "[artist] 『NTR』..." as ordinary title text, so queries
 * built from coreTitle alone can return zero even when the visible titles match.
 * Strip leading wrapped tokens (『…』, 「…」, “…” etc.) after coreTitle.
 */
function searchTitleBase(value) {
  let text = coreTitle(value);
  for (let i = 0; i < 4; i += 1) {
    const next = text.replace(
      /^(?:[『「【（(][^』」】）)]{1,80}[』」】）)]|[“"‘][^”"’]{1,80}[”"’])\s*/u,
      '',
    );
    if (next === text) break;
    text = next;
  }
  return text.replace(/^[\s、,。．.・:：\-–—]+/u, '').trim();
}

const TITLE_LEADING_DECORATION =
  /^\s*(?:\[[^\]]{1,80}\]|［[^］]{1,80}］|【[^】]{1,80}】|\([^)]{1,80}\)|（[^）]{1,80}）)\s*/u;
const TITLE_TRAILING_DECORATION =
  /\s*(?:\[[^\]]{1,80}\]|［[^］]{1,80}］|【[^】]{1,80}】|\([^)]{1,80}\)|（[^）]{1,80}）)\s*$/u;

/**
 * Strip upload decorations for *identity comparison* without truncating the
 * title at subtitle separators. Unlike {@link coreTitle} this keeps the whole
 * meaningful title, so "魔法少女が終わる日 後編:絶望" and
 * "魔法少女が終わる日~後編：絶望~" normalise to the same key once punctuation
 * is removed.
 */
function stripTitleDecorations(value) {
  let text = stripLeadingTitleJunk(value);
  for (let i = 0; i < 4; i += 1) {
    const next = text.replace(TITLE_LEADING_DECORATION, '');
    if (next === text) break;
    text = next;
  }
  for (let i = 0; i < 4; i += 1) {
    const next = text.replace(TITLE_TRAILING_DECORATION, '');
    if (next === text) break;
    text = next;
  }
  return text.trim();
}

/** Punctuation-insensitive identity keys for one title string. */
function titleIdentityKeys(value) {
  const keys = new Set();
  const add = (text) => {
    const key = normKey(text);
    if (charLength(key) >= 4) keys.add(key);
  };
  const cleaned = stripTitleDecorations(value);
  if (!cleaned) return keys;
  add(cleaned);
  // Translations often append the translated title after "|".
  for (const part of cleaned.split(/\s*[|｜]\s*/u)) add(part);
  return keys;
}

/**
 * Do two uploads name the same work (original vs translation)?
 * Ignores decorations, translation tags, the leading "][" junk and wide/half
 * width punctuation, but never merges numbered series entries.
 */
function isSameWorkTitle(titleA, titleB) {
  const cleanA = stripTitleDecorations(titleA);
  const cleanB = stripTitleDecorations(titleB);
  if (!cleanA || !cleanB) return false;

  const seriesA = parseSeries(cleanA);
  const seriesB = parseSeries(cleanB);
  if (!!seriesA !== !!seriesB) return false;
  if (seriesA && seriesB && seriesA.index !== seriesB.index) return false;

  const keysA = titleIdentityKeys(titleA);
  const keysB = titleIdentityKeys(titleB);
  for (const left of keysA) {
    for (const right of keysB) {
      if (left === right) return true;
      const shorter = Math.min(left.length, right.length);
      const longer = Math.max(left.length, right.length);
      if (shorter / longer >= 0.85 && (left.includes(right) || right.includes(left))) {
        return true;
      }
    }
  }
  return false;
}

/** Best-effort creator name from a leading [bracketed] title prefix. */
function titleCreatorName(englishTitle, japaneseTitle, prettyTitle) {
  const candidates = [englishTitle, japaneseTitle, prettyTitle].filter(Boolean);
  for (const value of candidates) {
    const text = oneLine(value);
    const match = /^\s*[[［【]([^\]］】]{2,70})[\]］】]\s*/u.exec(text);
    if (!match) continue;
    let name = oneLine(match[1]);
    if (!name) continue;
    if (
      /^(?:ai[\s-]*generated|english|japanese|chinese|translated|digital|dl版|無修正|无修正|decensored|uncensored|中国翻訳|中国翻译|英訳|英译|漢化|汉化|漫画|manga|comic)$/iu.test(
        name,
      )
    ) {
      continue;
    }
    name = name.replace(/\s*\[[^\]]*\]\s*$/u, '').trim();
    if (name) return name;
  }
  return '';
}

/** Extract the "(artist)" half of a leading "[group (artist)]" decoration. */
function titleBracketPair(value) {
  const text = oneLine(value);
  const match = /^\s*[[［【]([^\]］】]{1,80}?)\s*[\(（]\s*([^\)）]{1,80}?)\s*[\)）]\s*[\]］】]/u.exec(
    text,
  );
  if (!match) return null;
  return {
    group: oneLine(match[1]),
    artist: oneLine(match[2]),
  };
}

function leadingJapaneseBracketName(value) {
  const text = oneLine(value);
  const match = /^\s*[[［【]([^\]］】]{1,80})[\]］】]\s*/u.exec(text);
  if (!match) return '';
  const name = oneLine(match[1]);
  if (!/[\u3040-\u30ff\u3400-\u9fff]/u.test(name)) return '';
  if (
    /^(?:chinese|english|japanese|中国翻訳|中国翻译|漢化|汉化|英訳|英译|dl版|digital|無修正|无修正)$/iu.test(
      name,
    )
  )
    return '';
  return name;
}

function bilingualSegment(english, japanese) {
  const left = oneLine(english);
  const right = oneLine(japanese);
  if (left && right && normKey(left) !== normKey(right)) {
    return `${left}（${right}）`;
  }
  return left || right;
}

/** Jaccard overlap of content tags; metadata tag types are excluded. */
function tagOverlapScore(a, b) {
  const setOf = (gallery) => {
    const out = new Set();
    for (const tag of gallery?.tags || []) {
      if (!tag || tag.type !== 'tag') continue;
      const key = normKey(tag.slug || tag.name || '');
      if (key) out.add(key);
    }
    return out;
  };
  const left = setOf(a);
  const right = setOf(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const key of left) if (right.has(key)) shared += 1;
  return shared / (left.size + right.size - shared);
}

/** Page counts of translations can differ slightly (credits/ads/padding). */
function pageCountClose(a, b) {
  const left = Number(a?.pages ?? a?.num_pages ?? 0);
  const right = Number(b?.pages ?? b?.num_pages ?? 0);
  if (!left || !right) return false;
  const diff = Math.abs(left - right);
  return diff <= Math.max(3, Math.ceil(Math.max(left, right) * 0.2));
}

/** First few words of the cleaned title, used as a broader search query. */
function titlePrefix(value, words = 4) {
  const core = coreTitle(value);
  const tokens = core.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (tokens.length <= words) return core;
  return tokens.slice(0, words).join(' ');
}

/** Japanese/Korean ideographs, kana and hangul: only these need a character cut. */
const CJK_TEXT_PATTERN = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/u;

/**
 * Character cut used for Japanese titles, which usually have no spaces.
 * Latin/word-based titles must not be cut mid-word ("Secret Garden" -> "Secret
 * Garde"); callers already have englishPrefix for those, so return '' and let
 * them skip the query.
 */
function japanesePrefix(value, chars = 12) {
  const core = coreTitle(value);
  if (!CJK_TEXT_PATTERN.test(core)) return '';
  const characters = Array.from(core);
  if (characters.length <= chars) return core;
  return characters
    .slice(0, chars)
    .join('')
    .replace(/[、,。．.\s]+$/u, '');
}

const ARTIST_NAME_ALIASES = {
  砂漠: 'sabaku',
};

function artistMatchKey(name) {
  const key = normKey(name);
  return ARTIST_NAME_ALIASES[key] || key;
}

function artistAliases(name) {
  return [
    ...new Set(
      String(name || '')
        .split(/[|｜]/)
        .map((part) => oneLine(part))
        .filter(Boolean),
    ),
  ];
}

function uniqueNonEmpty(list) {
  return [...new Set((list || []).map((value) => oneLine(value)).filter(Boolean))];
}

function artistMatchKeys(name) {
  return String(name || '')
    .split(/[|｜]/)
    .map((part) => artistMatchKey(part.trim()))
    .filter(Boolean);
}

/**
 * What do we know about a gallery's creator?
 * infoComplete: the page carried enough tags to trust the absence of tags.
 */
function creatorPresence(gallery) {
  const tags = (gallery && gallery.tags) || [];
  const hasTaggedCreator = tags.some(
    (tag) => tag && (tag.type === 'artist' || tag.type === 'group'),
  );
  const infoComplete = tags.length >= 3 && !gallery?.lightweight;
  return { hasTaggedCreator, infoComplete };
}

function sharesArtist(a, b) {
  const left = new Set(
    (a && a.artists ? a.artists : []).flatMap((name) => artistMatchKeys(name)),
  );
  if (
    left.size &&
    (b && b.artists ? b.artists : []).some((name) =>
      artistMatchKeys(name).some((key) => left.has(key)),
    )
  ) {
    return true;
  }
  const leftIds = new Set(
    ((a && a.tags) || [])
      .filter((tag) => tag && tag.type === 'artist' && tag.id)
      .map((tag) => Number(tag.id)),
  );
  if (!leftIds.size) return false;
  const rightIds = new Set([
    ...((b && b.tagIds) || []).map(Number),
    ...(((b && b.tags) || [])
      .filter((tag) => tag && tag.type === 'artist' && tag.id)
      .map((tag) => Number(tag.id))),
  ]);
  return [...rightIds].some((id) => leftIds.has(id));
}

function titleTokens(value) {
  return new Set(
    coreTitle(value)
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .map((token) => token.trim())
      .filter((token) => token.length >= 3),
  );
}

/**
 * 0..1 similarity for "same work, different language upload" detection.
 * Series numbers are deliberately excluded: "Test" and "Test 2" are not the
 * same work, they are series entries handled separately.
 */
function titleSimilarity(titleA, titleB) {
  const a = coreTitle(titleA);
  const b = coreTitle(titleB);
  const keyA = normKey(a);
  const keyB = normKey(b);
  if (!keyA || !keyB) return 0;

  // Use the original title first so "Test - 1" vs "Test - 2" keeps its index
  // even though coreTitle truncates at the separator.
  const seriesA = parseSeries(titleA) || parseSeries(a);
  const seriesB = parseSeries(titleB) || parseSeries(b);
  if (!!seriesA !== !!seriesB) return 0;
  if (seriesA && seriesB && seriesA.index !== seriesB.index) return 0;

  if (keyA === keyB) return 1;

  const shorter = Math.min(keyA.length, keyB.length);
  const longer = Math.max(keyA.length, keyB.length);
  if ((keyA.includes(keyB) || keyB.includes(keyA)) && shorter / longer >= 0.8) {
    return shorter / longer;
  }

  const tokensA = titleTokens(a);
  const tokensB = titleTokens(b);
  if (!tokensA.size || !tokensB.size) return 0;
  let intersection = 0;
  for (const token of tokensA) if (tokensB.has(token)) intersection++;
  const tokenScore = intersection / (tokensA.size + tokensB.size - intersection);

  // Long titles with one misspelled/abbreviated word (NetsuChushou vs
  // NeCHUshou) still get a high character-trigram overlap.
  const gramsA = new Set();
  const gramsB = new Set();
  for (let i = 0; i + 3 <= keyA.length; i++) gramsA.add(keyA.slice(i, i + 3));
  for (let i = 0; i + 3 <= keyB.length; i++) gramsB.add(keyB.slice(i, i + 3));
  if (!gramsA.size || !gramsB.size) return tokenScore;
  let gramIntersection = 0;
  for (const gram of gramsA) if (gramsB.has(gram)) gramIntersection++;
  const gramScore = gramIntersection / (gramsA.size + gramsB.size - gramIntersection);

  return Math.max(tokenScore, gramScore);
}

/** Stronger check used before promoting a candidate to "translation". */
function isSameCoreTitle(titleA, titleB) {
  const a = normKey(searchTitleBase(titleA));
  const b = normKey(searchTitleBase(titleB));
  return !!a && a === b;
}

function tagNames(gallery, type) {
  return (gallery && Array.isArray(gallery.tags) ? gallery.tags : [])
    .filter((tag) => tag && tag.type === type && tag.name)
    .map((tag) => String(tag.name).trim())
    .filter(Boolean);
}

/** Merge freshly parsed tags (desktop meta usually has no url/slug/id) with the
 * existing browser-parsed tags so known tag URLs, slugs and ids survive the
 * update — otherwise Zeri group/artist chips lose their clickable links. */
function mergeTagDetails(previous, next) {
  if (!Array.isArray(next)) return next;
  const index = new Map();
  for (const tag of previous || []) {
    if (!tag || !tag.name) continue;
    index.set(`${tag.type || 'tag'}|${tag.name}`, tag);
  }
  return next.map((tag) => {
    if (!tag || !tag.name) return tag;
    const old = index.get(`${tag.type || 'tag'}|${tag.name}`);
    if (!old) return tag;
    const merged = { ...tag };
    if (!merged.url && old.url) merged.url = old.url;
    if (!merged.slug && old.slug) merged.slug = old.slug;
    if (!merged.id && old.id) merged.id = old.id;
    return merged;
  });
}

function canonicalLanguage(name) {
  const key = String(name || '').trim().toLowerCase();
  return LANGUAGE_ALIASES[key] || key;
}

function getLanguages(gallery) {
  let source = tagNames(gallery, 'language');
  if (!source.length && Array.isArray(gallery?.languages)) {
    source = gallery.languages;
  }
  const names = [
    ...new Set(source.map(canonicalLanguage).filter(Boolean)),
  ];
  return names.length ? names : ['unknown'];
}

function languageLabel(name) {
  if (!name) return '未知';
  const key = canonicalLanguage(name);
  return LANGUAGE_LABELS[key] || name;
}

function languageRank(gallery) {
  const langs = getLanguages(gallery).map(canonicalLanguage);
  if (langs.includes('chinese')) return 0;
  if (langs.includes('japanese')) return 1;
  if (langs.includes('english')) return 2;
  if (langs.includes('unknown')) return 4;
  return 3;
}

function hasUncensored(gallery) {
  return (gallery && Array.isArray(gallery.tags) ? gallery.tags : []).some(
    (tag) => tag && String(tag.name).trim().toLowerCase() === 'uncensored',
  );
}

function pageCount(gallery) {
  const n = Number(gallery && gallery.num_pages);
  if (Number.isFinite(n) && n > 0) return n;
  return gallery && gallery.images && Array.isArray(gallery.images.pages)
    ? gallery.images.pages.length
    : 0;
}

function mediaId(gallery) {
  return String((gallery && (gallery.media_id || gallery.mediaId)) || '');
}

function imageExtension(image) {
  const t = String((image && (image.t || image.type)) || 'j').toLowerCase();
  return IMAGE_EXT[t] || 'jpg';
}

function firstPage(gallery) {
  const pages = gallery && gallery.images && Array.isArray(gallery.images.pages)
    ? gallery.images.pages
    : [];
  return pages.find(Boolean) || null;
}

function coverUrl(gallery) {
  const mid = mediaId(gallery);
  if (!mid) return '';
  const cover = gallery.images && gallery.images.cover;
  const ext = cover ? imageExtension(cover) : imageExtension(firstPage(gallery));
  return `https://t.nhentai.net/galleries/${mid}/cover.${ext}`;
}

/**
 * Always-available thumbnail. Prefer the dedicated thumb.webp: search results
 * already use it, so keeping the same URL across hydration lets the browser
 * and the desktop image proxy reuse the already-loaded cover instead of
 * switching to 1t.webp and showing a gray card if that request fails.
 */
function thumbUrl(gallery) {
  const mid = mediaId(gallery);
  if (!mid) return '';
  return `https://t.nhentai.net/galleries/${mid}/thumb.webp`;
}

/** Keep an already working search thumbnail instead of switching to 1t. */
function preferStableThumb(previous, next) {
  const before = String(previous || '');
  const after = String(next || '');
  if (/\/thumb\./i.test(before) && (!after || /\/1t\./i.test(after))) return before;
  return after || before;
}

function englishTitle(gallery) {
  const t = gallery && gallery.title ? gallery.title : {};
  return stripLeadingTitleJunk(t.english || t.pretty || t.japanese || '');
}

function japaneseTitle(gallery) {
  return stripLeadingTitleJunk(
    gallery && gallery.title ? gallery.title.japanese || '' : '',
  );
}

/** Normalise the several shapes returned by the API / page globals / mirrors. */
function normalizeGallery(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('作品数据为空');

  const title = raw.title && typeof raw.title === 'object' ? raw.title : {};
  const images = raw.images && typeof raw.images === 'object' ? raw.images : {};
  const pages = Array.isArray(images.pages)
    ? images.pages
    : images.pages && typeof images.pages === 'object'
      ? Object.values(images.pages)
      : [];

  const gallery = {
    id: Number(raw.id || raw.gallery_id || 0),
    media_id: String(raw.media_id || raw.mediaId || ''),
    title: {
      english: stripLeadingTitleJunk(
        title.english || raw.english_title || raw.englishTitle || '',
      ),
      japanese: stripLeadingTitleJunk(
        title.japanese || raw.japanese_title || raw.japaneseTitle || '',
      ),
      pretty: stripLeadingTitleJunk(
        title.pretty || raw.pretty_title || raw.prettyTitle || '',
      ),
    },
    images: {
      pages: pages.map((page) => ({
        t: (page && (page.t || page.type)) || 'j',
        w: Number(page && page.w) || 0,
        h: Number(page && page.h) || 0,
      })),
      cover: images.cover || null,
      thumbnail: images.thumbnail || null,
    },
    tags: (Array.isArray(raw.tags) ? raw.tags : [])
      .filter((tag) => tag && tag.name)
      .map((tag) => ({
        id: Number(tag.id) || 0,
        type: String(tag.type || 'tag'),
        name: String(tag.name).trim(),
        slug: String(tag.slug || ''),
        url: tag.url || '',
      })),
    num_pages:
      Number(
        raw.num_pages ||
          raw.page_count ||
          (typeof raw.pages === 'number' ? raw.pages : 0),
      ) || pages.length,
    num_favorites: Number(raw.num_favorites) || 0,
    scanlator: oneLine(raw.scanlator || ''),
    upload_date: Number(raw.upload_date || 0),
    tagIds: (
      Array.isArray(raw.tag_ids)
        ? raw.tag_ids
        : (Array.isArray(raw.tags) ? raw.tags : []).map((tag) => tag && tag.id)
    )
      .map((id) => Number(id))
      .filter(Boolean),
  };

  gallery.pages = pageCount(gallery);
  gallery.artists = uniqueNonEmpty(tagNames(gallery, 'artist'));
  gallery.languages = getLanguages(gallery);
  const titlePair =
    titleBracketPair(gallery.japaneseTitle) ||
    titleBracketPair(gallery.englishTitle) ||
    titleBracketPair(gallery.title.pretty);
  if (titlePair) {
    if (
      gallery.artists.length === 1 &&
      titlePair.artist &&
      /[\u3040-\u30ff\u3400-\u9fff]/u.test(titlePair.artist)
    ) {
      gallery.artistJapanese = titlePair.artist;
    }
    if (
      tagNames(gallery, 'group').length === 1 &&
      titlePair.group &&
      /[\u3040-\u30ff\u3400-\u9fff]/u.test(titlePair.group)
    ) {
      gallery.groupJapanese = titlePair.group;
    }
  }
  if (
    !gallery.artistJapanese &&
    gallery.artists.length === 1 &&
    !tagNames(gallery, 'group').length
  ) {
    const single = leadingJapaneseBracketName(gallery.japaneseTitle);
    if (single) gallery.artistJapanese = single;
  }
  if (
    !gallery.artists.length &&
    !tagNames(gallery, 'group').length
  ) {
    const guessed = titleCreatorName(
      gallery.englishTitle,
      gallery.japaneseTitle,
      gallery.title.pretty,
    );
    if (guessed) gallery.titleCreator = guessed;
  }
  gallery.uncensored = hasUncensored(gallery);
  // Zeri/Zeri-parsed galleries are already normalized before entering the
  // shared classifier. Do not drop their page URLs, page count, artists or
  // source when normalizeGallery runs a second time.
  if (Array.isArray(raw.pageUrls) && raw.pageUrls.length) {
    gallery.pageUrls = raw.pageUrls;
  }
  if (Number(raw.pages) > 0) gallery.pages = Number(raw.pages);
  if (Array.isArray(raw.artists) && raw.artists.length) {
    gallery.artists = uniqueNonEmpty(raw.artists);
  }
  if (Array.isArray(raw.languages) && raw.languages.length) {
    gallery.languages = raw.languages;
  }
  if (raw.source) gallery.source = raw.source;
  if (raw.artistGuessed) gallery.artistGuessed = true;
  if (raw.artistJapanese) gallery.artistJapanese = raw.artistJapanese;
  if (raw.groupJapanese) gallery.groupJapanese = raw.groupJapanese;
  if (raw.url) gallery.url = raw.url;
  if (raw.webUrl) gallery.webUrl = raw.webUrl;
  if (raw.sourceUrl) gallery.sourceUrl = raw.sourceUrl;
  gallery.coverUrl = coverUrl(gallery);
  gallery.thumbUrl = thumbUrl(gallery);
  if (!gallery.thumbUrl && gallery.media_id) {
    gallery.thumbUrl = `https://t.nhentai.net/galleries/${gallery.media_id}/thumb.webp`;
  }
  if (!gallery.coverUrl && gallery.media_id) {
    gallery.coverUrl = `https://t.nhentai.net/galleries/${gallery.media_id}/cover.webp`;
  }

  const rawThumb =
    (raw.thumbnail && (raw.thumbnail.path || raw.thumbnail.url)) ||
    (typeof raw.thumbnail === 'string' ? raw.thumbnail : '');
  if (rawThumb) {
    gallery.thumbUrl = /^https?:/i.test(rawThumb)
      ? rawThumb
      : `https://t.nhentai.net/${String(rawThumb).replace(/^\/+/, '')}`;
  }

  const rawCover =
    (raw.cover && (raw.cover.path || raw.cover.url)) ||
    (typeof raw.cover === 'string' ? raw.cover : '');
  if (rawCover) {
    const normalized = /^https?:/i.test(rawCover)
      ? rawCover
      : `https://t.nhentai.net/${String(rawCover).replace(/^\/+/, '')}`;
    // Some v2 payloads expose "cover.webp.webp"; fall back to the thumb then.
    if (!/\.webp\.webp$/i.test(normalized)) gallery.coverUrl = normalized;
  }
  // addAll() may normalize an already normalized gallery a second time. Keep
  // the cover fields from the first pass instead of losing them.
  if (raw.thumbUrl) gallery.thumbUrl = raw.thumbUrl;
  if (raw.coverUrl) gallery.coverUrl = raw.coverUrl;

  gallery.englishTitle = englishTitle(gallery);
  gallery.japaneseTitle = japaneseTitle(gallery);
  const titlePairAfter =
    titleBracketPair(gallery.japaneseTitle) ||
    titleBracketPair(gallery.englishTitle) ||
    titleBracketPair(gallery.title.pretty);
  if (titlePairAfter) {
    if (
      gallery.artists.length === 1 &&
      titlePairAfter.artist &&
      /[\u3040-\u30ff\u3400-\u9fff]/u.test(titlePairAfter.artist)
    ) {
      gallery.artistJapanese = titlePairAfter.artist;
    }
    if (
      tagNames(gallery, 'group').length === 1 &&
      titlePairAfter.group &&
      /[\u3040-\u30ff\u3400-\u9fff]/u.test(titlePairAfter.group)
    ) {
      gallery.groupJapanese = titlePairAfter.group;
    }
  }
  if (
    !gallery.titleCreator &&
    !gallery.artists.length &&
    !tagNames(gallery, 'group').length
  ) {
    const guessed = titleCreatorName(
      gallery.englishTitle,
      gallery.japaneseTitle,
      gallery.title.pretty,
    );
    if (guessed) gallery.titleCreator = guessed;
  }
  gallery.source = raw.source || 'nhentai';
  gallery.url =
    raw.url ||
    raw.webUrl ||
    (gallery.source === 'hanimeone'
      ? `https://hanimeone.me/comic/${gallery.id}`
      : gallery.source === '18comic'
        ? `https://18comic.vip/photo/${gallery.id}/`
        : `https://nhentai.net/g/${gallery.id}/`);
  return gallery;
}

/**
 * Display order required by the user:
 *   Chinese first, Japanese second  ->  UNCENSORED first  ->  more pages first.
 * Change the order here if you prefer pages before the uncensored flag.
 */
function compareVariants(a, b) {
  const lr = languageRank(a) - languageRank(b);
  if (lr !== 0) return lr;
  if (a.pages !== b.pages) return b.pages - a.pages;
  if (a.uncensored !== b.uncensored) return a.uncensored ? -1 : 1;
  return a.id - b.id;
}

function sortVariants(list) {
  return list.slice().sort(compareVariants);
}

/**
 * Build the artist / Japanese-title / English-filename plan and the warnings
 * requested by the user (missing levels, multiple artists, missing Japanese).
 */
/** Build AND-style Japanese keyword queries (nhentai treats spaces as AND). */
function japaneseKeywordQueries(title) {
  const core = String(searchTitleBase(title) || '')
    .replace(/[♥♡★☆!！?？。、,.…~〜]/g, ' ')
    .trim();
  if (!core || charLength(core) < 4) return null;
  const parts = String(core)
    .split(/[のをにがは]/)
    .map((part) => part.trim())
    .filter((part) => charLength(part) >= 2);
  if (!parts.length) return null;
  const scored = parts
    .map((text, index) => ({ text, index, length: charLength(text) }))
    .sort((a, b) => b.length - a.length || a.index - b.index);
  const picked = scored
    .slice(0, 3)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.text);
  const andQuery = picked.join(' ');
  const longestItem = scored[0];
  const and =
    picked.length >= 2 &&
    charLength(andQuery) >= 4 &&
    normKey(andQuery) !== normKey(core)
      ? andQuery
      : '';
  const longest =
    longestItem && longestItem.length >= 3 && normKey(longestItem.text) !== normKey(core)
      ? longestItem.text
      : '';
  if (!and && !longest) return null;
  return { core, andQuery: and, longest };
}

function magazineIssueInfo(gallery) {
  const texts = [
    gallery?.englishTitle,
    gallery?.japaneseTitle,
    gallery?.title?.pretty,
  ].filter(Boolean);
  const pattern =
    /[\(（]([^()（）]*(?:COMIC|雑誌|magazine)[^()（）]*(?:(?:19|20)\d{2}\s*[-/年.]\s*\d{1,2}|vol\.?\s*\d+)[^()（）]*)[\)）]/gi;
  for (const text of texts) {
    for (const match of String(text).matchAll(pattern)) {
      const display = oneLine(match[1]);
      if (!display) continue;
      return {
        display,
        query: display,
        magazine: display.replace(
          /\s*(?:(?:19|20)\d{2}\s*[-/年.]\s*\d{1,2}|vol\.?\s*\d+).*$/i,
          '',
        ).trim(),
      };
    }
  }
  return null;
}

function magazineFileBase(gallery) {
  const title = oneLine(
    `${gallery?.englishTitle || ''} ${gallery?.japaneseTitle || ''} ${
      gallery?.title?.pretty || ''
    }`,
  );
  const english = oneLine(gallery?.englishTitle || '');
  let issue = '';
  const yearMonth = /(?:19|20)\d{2}\s*[-/年.]\s*\d{1,2}/.exec(title);
  if (yearMonth) {
    const parts = /((?:19|20)\d{2})\s*[-/年.]\s*(\d{1,2})/.exec(yearMonth[0]);
    issue = `${parts[1]}-${String(parts[2]).padStart(2, '0')}`;
  } else {
    const volume =
      /vol(?:ume)?\.?\s*(\d{1,3})/i.exec(title) ||
      /第?\s*(\d{1,3})\s*巻/.exec(title) ||
      /#\s*(\d{1,3})/.exec(title);
    const issueNumber = /(?:^|[\s_])no\.?\s*(\d{1,3})/i.exec(title);
    if (volume) {
      issue = `Vol.${volume[1]}`;
    } else if (issueNumber) {
      const year = /((?:19|20)\d{2})/.exec(title);
      issue = `${year ? year[1] + ' ' : ''}No.${String(issueNumber[1]).padStart(2, '0')}`;
    } else {
      const bare = /(?:^|[\s_])(\d{1,3})(?=[\s_\[]|$)/.exec(title);
      if (bare) issue = `Vol.${bare[1]}`;
    }
  }
  if (!issue) return english || 'magazine';
  const beast = /(?:^|[\s_])BEAST(?:[\s_\[]|$)/i.test(title) ? 'BEAST ' : '';
  const languageMap = {
    chinese: 'Chinese',
    english: 'English',
    korean: 'Korean',
    spanish: 'Spanish',
    french: 'French',
    german: 'German',
    russian: 'Russian',
    portuguese: 'Portuguese',
    italian: 'Italian',
  };
  const language = (gallery?.languages || [])
    .map((value) => languageMap[String(value || '').toLowerCase()])
    .find(Boolean);
  const bracketLanguage = /\[(Chinese|English|Korean|Spanish|French|German|Russian)\]/i.exec(
    title,
  )?.[1];
  const tags = [];
  if (language) tags.push(`[${language}]`);
  else if (bracketLanguage) tags.push(`[${bracketLanguage}]`);
  if (/decensored/i.test(title)) tags.push('[Decensored]');
  else if (/uncensored|無修正/i.test(title)) tags.push('[Uncensored]');
  if (/\[MTL\]/i.test(title)) tags.push('[MTL]');
  if (/digital|dl版/i.test(title)) tags.push('[Digital]');
  return `${beast}${issue}${tags.length ? ' ' + tags.join(' ') : ''}`.trim();
}

function magazineFolderFor(gallery) {
  const title = `${gallery.englishTitle || ''} ${gallery.japaneseTitle || ''}`.trim();
  if (!/^COMIC\s+/i.test(title)) return '';
  const hasDateOrVolume = /(?:19|20)\d{2}\s*[-/年.]\s*\d{1,2}|vol\.?\s*\d+/i.test(
    title,
  );
  const known = [
    [/COMIC\s+Kairakuten/i, 'Kairakuten'],
    [/COMIC\s+HOTMILK/i, 'HOTMILK'],
    [/COMIC\s+Grape/i, 'Grape'],
    [/COMIC\s+X-EROS/i, 'X-EROS'],
    [/COMIC\s+Anthurium/i, 'Anthurium'],
    [/COMIC\s+ExE/i, 'ExE'],
    [/COMIC\s+BAVEL/i, 'BAVEL'],
    [/COMIC\s+SIGMA/i, 'SIGMA'],
    [/COMIC\s+Shingeki/i, 'Shingeki'],
    [/COMIC\s+Shitsurakuten/i, 'Shitsurakuten'],
    [/COMIC\s+快艶/i, 'KAIEN'],
    [/WEEKLY\s*快楽天/i, 'WEEKLY Kairakuten'],
    [/COMIC\s+AUN/i, 'AUN'],
  ];
  for (const [pattern, folder] of known) {
    if (!pattern.test(title)) continue;
    if (hasDateOrVolume) return folder;
    // Some magazines only print an issue number ("COMIC ExE 75"). Those are
    // whole-issue anthologies, so a page-count sanity check keeps similarly
    // named small doujinshi from being treated as magazine issues.
    if (
      Number(gallery?.pages) >= 300 &&
      /\s(\d{1,3})(?=\s*(?:\[|\(|（|$))/u.test(title)
    ) {
      return folder;
    }
    return '';
  }
  if (!hasDateOrVolume) return '';
  const match = /^(COMIC\s+[^([\]]+?)(?=\s+(?:vol\.?\s*\d+|(?:19|20)\d{2}[-年]))/i.exec(
    title,
  );
  return match ? match[1].replace(/^COMIC\s+/i, '').trim() : '';
}

function titleSearchAliases(gallery) {
  const out = [];
  const add = (value) => {
    const text = oneLine(value);
    if (text.length >= 3 && !out.includes(text)) out.push(text);
  };
  for (const raw of [
    gallery?.englishTitle,
    gallery?.japaneseTitle,
    gallery?.title?.pretty,
  ]) {
    const parts = String(raw || '').split('|');
    for (const part of parts) add(coreTitle(part));
  }
  return out.slice(0, 6);
}

function isNonSeriesParenthetical(value) {
  const text = String(value || '').trim();
  if (!text) return true;
  return (
    /\b(?:comic|magazine|anthology|issue)\b/i.test(text) ||
    /\bvol\.?\s*\d+/i.test(text) ||
    /(?:19|20)\d{2}\s*[-/年.]\s*\d{1,2}/u.test(text) ||
    /(?:第\s*)?\d{1,3}\s*号/u.test(text)
  );
}

/** Creator/group name keys of a gallery, used to keep author brackets from
 * being treated as title words ("(IN-KA of the Dead)" is the group, not a
 * title qualifier). */
function creatorIdentityNameKeys(gallery) {
  const keys = new Set();
  const add = (value) => {
    const text = oneLine(value || '');
    if (!text) return;
    for (const part of String(text).split(/[|｜]/)) {
      const key = normKey(part);
      if (key) keys.add(key);
    }
  };
  for (const name of gallery?.artists || []) add(name);
  for (const tag of gallery?.tags || []) {
    if (tag && (tag.type === 'artist' || tag.type === 'group')) add(tag.name);
  }
  return keys;
}

function relatedSearchTerms(gallery, excludeCreatorKeys = null) {
  const terms = [];
  const add = (value) => {
    const text = coreTitle(value);
    const key = normKey(text);
    if (key.length >= 4 && !terms.includes(key)) terms.push(key);
  };
  const isCreatorParenthetical = (value) => {
    if (!excludeCreatorKeys || !excludeCreatorKeys.size) return false;
    const key = normKey(value);
    if (!key) return false;
    for (const creatorKey of excludeCreatorKeys) {
      if (!creatorKey) continue;
      if (key === creatorKey) return true;
      const shorter = Math.min(key.length, creatorKey.length);
      if (shorter >= 4 && (key.includes(creatorKey) || creatorKey.includes(key))) {
        return true;
      }
    }
    return false;
  };
  for (const raw of [
    gallery?.englishTitle,
    gallery?.japaneseTitle,
    gallery?.title?.pretty,
  ]) {
    const text = String(raw || '');
    for (const part of text.split('|')) add(part);
    for (const match of text.matchAll(/["「『]([^"」』]{3,100})["」』]/g)) {
      add(match[1]);
    }
    // Scan parentheticals only after removing the leading creator/event
    // decorations: "[Kyapefuro (Furokkorii)] Title" must not make the Latin
    // artist name look like a title term (the same artist is written in kana
    // elsewhere, so creator-key exclusion alone cannot catch it).
    const titleText = text.replace(
      /^(?:\s*(?:\[[^\]]{1,80}\]|\([^)]{1,80}\)|【[^】]{1,80}】)){1,4}\s*/u,
      '',
    );
    for (const match of titleText.matchAll(/[\(（]([^\)）]{3,100})[\)）]/g)) {
      if (isNonSeriesParenthetical(match[1])) continue;
      if (isCreatorParenthetical(match[1])) continue;
      add(match[1]);
    }
  }
  return terms;
}

function isHighRelevanceMatch(current, gallery) {
  const currentKeys = relatedSearchTerms(
    current,
    creatorIdentityNameKeys(current),
  );
  if (!currentKeys.length) return false;
  const candidateKeys = relatedSearchTerms(
    gallery,
    creatorIdentityNameKeys(gallery),
  );
  if (!candidateKeys.length) return false;
  return currentKeys.some((currentKey) =>
    candidateKeys.some(
      (candidateKey) =>
        candidateKey.includes(currentKey) ||
        currentKey.includes(candidateKey),
    ),
  );
}

/**
 * Remove compilation/complete-edition markers so a collection title can be
 * searched for its original works, e.g. "おもいでせっくす総集編" -> "おもいでせっくす".
 * Returns '' when the title does not look like a compilation.
 */
function stripCompilationSuffix(title) {
  const raw = oneLine(title || '');
  const core = coreTitle(title || '');
  if (!core) return '';
  // coreTitle() may already remove the marker; use the raw title to confirm
  // that this was really a compilation.
  if (
    /(?:総集編?|總集篇?|总集篇?|合集|合本|soushuu-?hen|omnibus|complete\s+(?:edition|collection)|compilation)/iu.test(
      raw,
    )
  ) {
    const inlineStripped = oneLine(
      core.replace(
        /[\s　\-–—|｜:：]*(?:総集編|總集篇|总集篇|合集|合本|完全版|合訂本|soushuu-?hen|complete edition|compilation|omnibus)\s*$/iu,
        '',
      ),
    );
    return inlineStripped && inlineStripped !== oneLine(core)
      ? inlineStripped
      : core;
  }
  const stripped = core.replace(
    /[\s　\-–—~〜:：]*(?:総集編|総集篇|総集编|総集編|完全版|合本|合集|合订本|complete edition|compilation|omnibus|soushuuhen|soushuu-hen)\s*$/iu,
    '',
  );
  const cleaned = oneLine(stripped);
  if (!cleaned || cleaned === oneLine(core)) return '';
  if (charLength(cleaned) < 3) return '';
  return cleaned;
}

function splitRelatedTiers(current, related) {
  const high = [];
  const low = [];
  const titleOnly = [];
  for (const gallery of related || []) {
    const sameCreator =
      gallery.groupQuery ||
      sharesArtist(current, gallery) ||
      sharesGroup(current, gallery);
    const titleMatched = isHighRelevanceMatch(current, gallery);
    if (sameCreator && titleMatched) high.push(gallery);
    else if (sameCreator) low.push(gallery);
    else titleOnly.push(gallery);
  }
  return { high, low, titleOnly };
}

function pathSeriesInfo(gallery) {
  // English title is the primary identity for filesystem naming. Do not let a
  // bare Japanese trailing number turn an English non-series title such as
  // "Room 101" into a series.
  const englishClean = oneLine(searchTitleBase(gallery?.englishTitle || ''));
  if (englishClean) {
    const englishParsed = parseSeries(englishClean);
    if (
      englishParsed &&
      englishParsed.base &&
      charLength(englishParsed.base) >= 3
    ) {
      return {
        base: oneLine(englishParsed.base),
        index: Number(englishParsed.index),
      };
    }
    const englishNumbered =
      /^(.{3,}?)\s*(\d{1,3}(?:\.\d+)?)(?=\s*[-–—:：|｜~〜（(])/u.exec(
        englishClean,
      );
    if (englishNumbered) {
      const base = oneLine(englishNumbered[1]).replace(
        /[\s:：\-–—~〜]+$/u,
        '',
      );
      if (charLength(base) >= 3) {
        return { base, index: Number(englishNumbered[2]) };
      }
    }
    return { base: englishClean, index: null };
  }

  const sources = [gallery?.japaneseTitle, gallery?.title?.pretty];
  let firstClean = '';
  for (const raw of sources) {
    const clean = oneLine(searchTitleBase(raw || ''));
    if (!clean) continue;
    if (!firstClean) firstClean = clean;
    const parsed = parseSeries(clean);
    if (parsed && parsed.base && charLength(parsed.base) >= 3) {
      return { base: oneLine(parsed.base), index: Number(parsed.index) };
    }
    const numbered = /^(.{3,}?)\s*(\d{1,3}(?:\.\d+)?)(?=\s*[-–—:：|｜~〜（(])/u.exec(clean);
    if (numbered) {
      const base = oneLine(numbered[1]).replace(/[\s:：\-–—~〜]+$/u, '');
      if (charLength(base) >= 3) {
        return { base, index: Number(numbered[2]) };
      }
    }
  }
  return { base: firstClean, index: null };
}

function pathLanguageTag(gallery) {
  const languages = (getLanguages(gallery) || []).map((value) =>
    String(value || '').toLowerCase(),
  );
  const labels = {
    chinese: 'Chinese',
    japanese: 'Japanese',
    english: 'English',
  };
  for (const key of ['chinese', 'japanese', 'english']) {
    if (languages.includes(key)) return ` [${labels[key]}]`;
  }
  const first = oneLine(languages[0] || '');
  return first ? ` [${first[0].toUpperCase()}${first.slice(1)}]` : '';
}

function pathSeriesBaseFromTitle(value) {
  const clean = oneLine(searchTitleBase(value || ''));
  if (!clean) return '';
  const parsed = parseSeries(clean);
  if (parsed && parsed.base && charLength(parsed.base) >= 3) {
    return oneLine(parsed.base);
  }
  const numbered = /^(.{3,}?)\s*(\d{1,3}(?:\.\d+)?)(?=\D|$)/u.exec(clean);
  if (numbered) {
    const base = oneLine(numbered[1]).replace(/[\s:：\-–—~〜]+$/u, '');
    if (charLength(base) >= 3) return base;
  }
  return clean;
}

/** Keep only language / Uncensored tags in a generated file name. */
function normalizeFileNameTags(value) {
  const text = oneLine(value);
  const match = /((?:\s*(?:[&＆、,，/]\s*)?\[[^\]]{1,80}\])+\s*)$/u.exec(text);
  if (!match) return text;
  const title = text
    .slice(0, match.index)
    .replace(/[\s&＆、,，/\-–—:._]+$/u, '')
    .trim();
  const tags = [...match[1].matchAll(/\[([^\]]{1,80})\]/gu)].map((m) =>
    oneLine(m[1]),
  );
  let language = '';
  let uncensored = false;
  for (const tag of tags) {
    const low = tag.toLowerCase();
    if (/^(?:chinese|english|japanese|中文|中国翻訳|中国翻译|漢化|汉化|英訳|英译|日本語|日文)$/iu.test(tag)) {
      if (!language) {
        language = /^(?:chinese|中文|中国翻訳|中国翻译|漢化|汉化)$/iu.test(tag)
          ? 'Chinese'
          : /^(?:english|英訳|英译)$/iu.test(tag)
            ? 'English'
            : 'Japanese';
      }
      continue;
    }
    if (/^(?:decensored|uncensored|無修正|无修正)$/iu.test(tag)) {
      uncensored = true;
      continue;
    }
  }
  const kept = [];
  if (language) kept.push(language);
  if (uncensored) kept.push('Uncensored');
  return `${title}${kept.map((tag) => ` [${tag}]`).join('')}`.trim();
}

function pathSeriesFolderName(gallery, seriesInfo) {
  const english = oneLine(
    (seriesInfo && seriesInfo.base) ||
      pathSeriesBaseFromTitle(gallery.englishTitle || ''),
  );
  const japanese = oneLine(
    seriesInfo && seriesInfo.index == null
      ? searchTitleBase(gallery.japaneseTitle || '')
      : pathSeriesBaseFromTitle(gallery.japaneseTitle || ''),
  );
  if (english && japanese && normKey(english) !== normKey(japanese)) {
    return `${english}（${japanese}）`;
  }
  return english || japanese;
}

function stableHash5(value) {
  let hash = 2166136261;
  for (const ch of String(value || '')) {
    hash ^= ch.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 5);
}

function lastBoundaryIndex(text, limit) {
  const boundaries = ' -–—:：、。！？，,.；;·)]}】》」』/';
  const start = Math.max(3, Math.floor(limit / 5));
  for (let i = limit - 1; i >= start; i -= 1) {
    if (boundaries.includes(text[i])) return i + 1;
  }
  return -1;
}

function smartCut(text, max) {
  const value = oneLine(text);
  if (max <= 0) return '';
  if (value.length <= max) return value;
  const boundary = lastBoundaryIndex(value, max);
  const end = boundary > 0 ? boundary : max;
  return value
    .slice(0, end)
    .replace(/[\s\-–—:：、。！？，,.;；·/]+$/u, '')
    .trim();
}

function splitTitleClauses(text) {
  return (String(text || '').match(/[^,，.。!！?？;；、:：]+[,，.。!！?？;；、:：]?/gu) || [])
    .map((part) => part.trim())
    .filter(Boolean);
}

function truncateWithHash(value, max) {
  const text = oneLine(value);
  if (max <= 0) return '';
  if (text.length <= max) return text;
  const suffix = `~${stableHash5(text)}`;
  if (max <= suffix.length + 3) return text.slice(0, max);
  const budget = max - suffix.length;
  const open = text.indexOf('（');
  const close = text.lastIndexOf('）');
  if (open > 2 && close > open + 1) {
    const en = text.slice(0, open).trim();
    const jp = text.slice(open + 1, close).trim();
    if (en && jp) {
      const enParts = splitTitleClauses(en);
      const jpParts = splitTitleClauses(jp);
      let aligned = '';
      for (let k = 1; k <= Math.min(enParts.length, jpParts.length); k += 1) {
        const enCut = enParts.slice(0, k).join('').replace(/[\s,，.。、;；:：]+$/u, '');
        const jpCut = jpParts.slice(0, k).join('').replace(/[\s,，.。、;；:：]+$/u, '');
        const candidate = `${enCut}（${jpCut}）`;
        if (candidate.length > budget) break;
        aligned = candidate;
      }
      if (aligned) return aligned + suffix;
      const inner = Math.max(6, budget - 2);
      const enBudget = Math.max(3, Math.floor((inner * 3) / 5));
      const jpBudget = Math.max(3, inner - enBudget);
      const enCut = smartCut(en, enBudget);
      const jpCut = smartCut(jp, jpBudget);
      const candidate = `${enCut}（${jpCut}）`;
      return (candidate.length > budget ? smartCut(candidate, budget) : candidate) + suffix;
    }
  }
  return smartCut(text, budget) + suffix;
}

function shortenFileName(name, max) {
  const text = oneLine(name);
  if (text.length <= max || max <= 8) return truncateWithHash(text, max);
  const extMatch = /\.(zip|cbz)$/i.exec(text);
  const ext = extMatch ? extMatch[0].toLowerCase() : '';
  const stem = ext ? text.slice(0, -ext.length) : text;
  const tagMatch = /((?:\s*\[[^\]]{1,80}\])+)\s*$/u.exec(stem);
  const tags = tagMatch ? tagMatch[1] : '';
  const withoutTags = tagMatch ? stem.slice(0, tagMatch.index) : stem;
  const numberMatch = /(\s+\d{1,3}(?:\.\d+)?)\s*$/u.exec(withoutTags);
  const number = numberMatch ? numberMatch[1] : '';
  const title = numberMatch ? withoutTags.slice(0, numberMatch.index) : withoutTags;
  const suffix = number + tags;
  const titleLimit = max - ext.length - suffix.length;
  if (titleLimit >= 6) return truncateWithHash(title.trimEnd(), titleLimit) + suffix + ext;
  if (max - ext.length - suffix.length >= 0) return stableHash5(title) + suffix + ext;
  return truncateWithHash(stem, Math.max(4, max - ext.length)) + ext;
}

function fitPathLength(rootName, segments, fileName, limit = 240) {
  const parts = [...segments, fileName];
  const budget = Math.max(32, limit - (oneLine(rootName) ? oneLine(rootName).length + 1 : 0));
  const build = () => parts.join('/');
  let full = build();
  let guard = 0;
  while (full.length > budget && guard < 32) {
    let index = -1;
    let longest = 0;
    for (let i = 1; i < parts.length; i += 1) {
      const isFile = i === parts.length - 1;
      const target = Math.max(8, parts[i].length - Math.max(8, Math.floor(parts[i].length / 5)));
      if (isFile && target < 40 && parts.length > 2) continue;
      if (parts[i].length <= longest) continue;
      index = i;
      longest = parts[i].length;
    }
    if (index < 0) index = parts.length - 1;
    const target = Math.max(8, parts[index].length - Math.max(8, Math.floor(parts[index].length / 5)));
    parts[index] =
      index === parts.length - 1
        ? shortenFileName(parts[index], target)
        : truncateWithHash(parts[index], target);
    full = build();
  }
  return { segments: parts.slice(0, -1), fileName: parts[parts.length - 1] };
}

function buildPathPlan(gallery, rootName = '', extension = 'zip') {
  const warnings = [];
  const categorizedRoot = true;
  const artists = (gallery.artists || []).map(oneLine).filter(Boolean);
  const groupRaw = groupFolderName(gallery);
  const groupFolder =
    groupRaw && gallery.groupJapanese && !groupRaw.includes(' & ')
      ? bilingualSegment(groupRaw, gallery.groupJapanese)
      : groupRaw;
  const magazine = categorizedRoot ? magazineFolderFor(gallery) : '';

  let artistSegment;
  if (!artists.length) {
    artistSegment = 'Unknown Artist';
    if (!magazine) {
      warnings.push({
        code: 'no-artist',
        level: 'warn',
        text: categorizedRoot
          ? groupFolder
            ? `未找到 artist 标签：作品将放入 “Groups/${groupFolder}”。`
            : '未找到 artist 标签：作品将放入 “Others”。'
          : '未找到 artist 标签：一级目录将使用 “Unknown Artist”。',
      });
    }
  } else {
    const parts = artists.map((name) => sanitizeSegment(name, 'Unknown Artist', 40));
    artistSegment = sanitizeSegment(parts.join(' & '), 'Unknown Artist', 80);
    if (artists.length === 1 && gallery.artistJapanese) {
      artistSegment = sanitizeSegment(
        bilingualSegment(artists[0], gallery.artistJapanese),
        'Unknown Artist',
        80,
      );
    }
    if (artists.length > 1 && !magazine) {
      warnings.push({
        code: 'multi-artist',
        level: 'warn',
        text: `该作品有 ${artists.length} 位作者：${artists.join(
          '、',
        )}。一级目录将合并为 “${artistSegment}”。`,
      });
    }
  }

  const seriesInfo = pathSeriesInfo(gallery);
  const englishClean =
    oneLine(searchTitleBase(gallery.englishTitle || '')) ||
    oneLine(gallery.title?.pretty || '');
  const japaneseClean = oneLine(searchTitleBase(gallery.japaneseTitle || ''));

  let jpSegment;
  if (!japaneseClean) {
    jpSegment = sanitizeSegment(englishClean, `gallery-${gallery.id}`, 80);
    if (!magazine) {
      warnings.push({
        code: 'no-japanese',
        level: 'warn',
        text: `未找到日文标题：目录将使用 “${jpSegment}”。`,
      });
    }
  } else {
    jpSegment = sanitizeSegment(japaneseClean, `gallery-${gallery.id}`, 80);
  }

  const seriesFolderName =
    pathSeriesFolderName(gallery, seriesInfo) ||
    japaneseClean ||
    englishClean ||
    `gallery-${gallery.id}`;
  const seriesSegment = sanitizeSegment(
    seriesFolderName,
    `gallery-${gallery.id}`,
    80,
  );

  let base;
  if (magazine) {
    base = magazineFileBase(gallery);
  } else if (seriesInfo.index != null && seriesInfo.base) {
    base = `${seriesInfo.base} ${String(seriesInfo.index).padStart(2, '0')}`;
  } else {
    base = englishClean || seriesInfo.base || `gallery-${gallery.id}`;
  }
  if (!magazine && base) {
    base += pathLanguageTag(gallery);
    if (gallery.uncensored) base += ' [Uncensored]';
  }
  if (!oneLine(base)) {
    base = `gallery-${gallery.id}`;
    warnings.push({
      code: 'no-english',
      level: 'warn',
      text: `未找到英文标题：文件将命名为 “gallery-${gallery.id}.cbz”。`,
    });
  }

  const fileBase = sanitizeFileBase(
    normalizeFileNameTags(base),
    `gallery-${gallery.id}`,
    100,
  );
  const ext = String(extension || 'zip').toLowerCase() === 'cbz' ? 'cbz' : 'zip';
  const fileName = `${fileBase}.${ext}`;
  let segments;
  if (categorizedRoot) {
    if (magazine) {
      segments = ['COMIC', sanitizeSegment(magazine, 'COMIC', 80)];
    } else if (!artists.length) {
      segments = groupFolder
        ? [
            'Groups',
            sanitizeSegment(groupFolder, 'Groups', 80),
            seriesSegment,
          ]
        : ['Others', seriesSegment];
    } else {
      segments = [
        'Artist',
        sanitizeSegment(artistSegment.toLowerCase(), 'Unknown Artist', 80),
        seriesSegment,
      ];
    }
  } else {
    segments = [artistSegment, seriesSegment];
  }

  let finalSegments = segments;
  let finalFileName = fileName;
  const originalRelPath = [...segments, fileName].join('/');
  const originalFullLength =
    originalRelPath.length + (oneLine(rootName) ? oneLine(rootName).length + 1 : 0);
  const fitted = fitPathLength(rootName, segments, fileName);
  finalSegments = fitted.segments;
  finalFileName = fitted.fileName;
  const relPath = [...finalSegments, finalFileName].join('/');
  const fullLength =
    relPath.length + (oneLine(rootName) ? oneLine(rootName).length + 1 : 0);
  if (originalFullLength > 240) {
    warnings.push({
      code: 'path-too-long',
      level: 'warn',
      text:
        fullLength > 240
          ? `完整路径约 ${fullLength} 个字符，仍然偏长；已尽量缩短标题。`
          : `路径过长，已自动缩短为约 ${fullLength} 个字符。`,
    });
  }

  return {
    rootName: rootName || '',
    artists,
    artistSegment,
    jpSegment,
    seriesFolder: finalSegments[finalSegments.length - 1],
    seriesBase: seriesInfo.base || '',
    partIndex: seriesInfo.index == null ? null : seriesInfo.index,
    fileBase: finalFileName.replace(/\.(?:zip|cbz)$/iu, ''),
    fileName: finalFileName,
    segments: finalSegments,
    relPath,
    warnings,
  };
}

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildComicInfo(gallery, plan) {
  const langs = getLanguages(gallery);
  // nhentai lists the meta tag "translated" alongside the real language, so
  // pick the first language that actually maps to an ISO code instead of
  // trusting langs[0].
  const iso =
    langs
      .map((name) => canonicalLanguage(name))
      .map((key) => LANGUAGE_ISO[key] || '')
      .find(Boolean) || '';
  const tags = (gallery.tags || [])
    .map((tag) => tag.name)
    .filter(Boolean)
    .slice(0, 80)
    .join(', ');
  const magazine = magazineFolderFor(gallery);
  let title = gallery.englishTitle || plan.fileBase;
  let series = plan.seriesBase || title;
  let number = plan.partIndex == null ? '' : String(plan.partIndex);
  let publisher = '';
  let manga = 'Yes';
  if (magazine) {
    const issue = oneLine(plan.fileBase).replace(/(?:\s*\[[^\]]{1,80}\])+\s*$/u, '').trim();
    title = issue || title;
    series = /^BEAST\s/i.test(issue) && /^Kairakuten$/i.test(magazine)
      ? `${magazine} BEAST`
      : magazine;
    number = issue;
    publisher = magazine;
    manga = 'YesAndRightToLeft';
  }

  return (
    '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<ComicInfo xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ' +
    'xmlns:xsd="http://www.w3.org/2001/XMLSchema">\n' +
    `  <Title>${escapeXml(title)}</Title>\n` +
    `  <Series>${escapeXml(series)}</Series>\n` +
    `  <Number>${escapeXml(number)}</Number>\n` +
    `  <Writer>${escapeXml((gallery.artists || []).join(', '))}</Writer>\n` +
    `  <Publisher>${escapeXml(publisher)}</Publisher>\n` +
    `  <PageCount>${gallery.pages}</PageCount>\n` +
    `  <LanguageISO>${escapeXml(iso || (magazine ? 'ja' : ''))}</LanguageISO>\n` +
    `  <Manga>${manga}</Manga>\n` +
    `  <AgeRating>Adults Only 18+</AgeRating>\n` +
    `  <Tags>${escapeXml(tags)}</Tags>\n` +
    `  <Web>${
      gallery.webUrl ||
      gallery.url ||
      (gallery.source === 'hanimeone'
        ? `https://hanimeone.me/comic/${gallery.id}`
        : `https://nhentai.net/g/${gallery.id}/`)
    }</Web>\n` +
    `  <Notes>${escapeXml(
      [gallery.japaneseTitle, gallery.scanlator ? `Scanlator: ${gallery.scanlator}` : '']
        .filter(Boolean)
        .join('\n'),
    )}</Notes>\n` +
    '</ComicInfo>\n'
  );
}

/* ------------------------------ ZIP / CBZ ------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = (c >>> 8) ^ CRC_TABLE[(c ^ bytes[i]) & 0xff];
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const year = Math.max(1980, d.getFullYear());
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dateValue = ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time: time & 0xffff, date: dateValue & 0xffff };
}

const TEXT_ENCODER = new TextEncoder();

/**
 * Minimal streaming ZIP writer (store method, UTF-8 names).
 * JPEG/PNG data does not benefit from deflate, so store keeps CPU and memory
 * low and lets us write the .cbz progressively while pages are downloaded.
 */
class ZipWriter {
  constructor(write, options = {}) {
    if (typeof write !== 'function') throw new Error('ZipWriter requires a write function');
    this._write = write;
    this._entries = [];
    this._offset = 0;
    this._now = options.now instanceof Date ? options.now : new Date();
    this._closed = false;
  }

  get offset() {
    return this._offset;
  }

  async _emit(chunk) {
    await this._write(chunk);
    this._offset += chunk.byteLength;
  }

  async add(name, data) {
    if (this._closed) throw new Error('ZIP 已结束');
    const nameBytes = TEXT_ENCODER.encode(String(name));
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    const crc = crc32(bytes);
    const { time, date } = dosDateTime(this._now);
    const local = new Uint8Array(30 + nameBytes.length);
    const view = new DataView(local.buffer);

    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true); // version needed
    view.setUint16(6, 0x0800, true); // UTF-8 names
    view.setUint16(8, 0, true); // store
    view.setUint16(10, time, true);
    view.setUint16(12, date, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, bytes.byteLength, true);
    view.setUint32(22, bytes.byteLength, true);
    view.setUint16(26, nameBytes.length, true);
    view.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const entryOffset = this._offset;
    await this._emit(local);
    await this._emit(bytes);

    this._entries.push({
      nameBytes,
      crc,
      size: bytes.byteLength,
      offset: entryOffset,
      time,
      date,
    });
  }

  async finish() {
    if (this._closed) return { size: this._offset, entries: this._entries.length };
    this._closed = true;
    const centralStart = this._offset;

    for (const entry of this._entries) {
      const header = new Uint8Array(46 + entry.nameBytes.length);
      const view = new DataView(header.buffer);
      view.setUint32(0, 0x02014b50, true);
      view.setUint16(4, 20, true); // version made by
      view.setUint16(6, 20, true); // version needed
      view.setUint16(8, 0x0800, true);
      view.setUint16(10, 0, true);
      view.setUint16(12, entry.time, true);
      view.setUint16(14, entry.date, true);
      view.setUint32(16, entry.crc, true);
      view.setUint32(20, entry.size, true);
      view.setUint32(24, entry.size, true);
      view.setUint16(28, entry.nameBytes.length, true);
      view.setUint16(30, 0, true); // extra
      view.setUint16(32, 0, true); // comment
      view.setUint16(34, 0, true); // disk
      view.setUint16(36, 0, true); // internal attrs
      view.setUint32(38, 0, true); // external attrs
      view.setUint32(42, entry.offset, true);
      header.set(entry.nameBytes, 46);
      await this._emit(header);
    }

    const centralSize = this._offset - centralStart;
    const eocd = new Uint8Array(22);
    const view = new DataView(eocd.buffer);
    view.setUint32(0, 0x06054b50, true);
    view.setUint16(4, 0, true);
    view.setUint16(6, 0, true);
    view.setUint16(8, this._entries.length, true);
    view.setUint16(10, this._entries.length, true);
    view.setUint32(12, centralSize, true);
    view.setUint32(16, centralStart, true);
    view.setUint16(20, 0, true);
    await this._emit(eocd);

    return { size: this._offset, entries: this._entries.length };
  }
}

/* ------------------------------- misc -------------------------------- */

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = n / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[i]}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function mapLimit(items, limit, worker) {
  const list = [...items];
  const results = new Array(list.length);
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(Math.max(1, limit), list.length) },
    async () => {
      while (true) {
        const index = cursor++;
        if (index >= list.length) return;
        results[index] = await worker(list[index], index);
      }
    },
  );
  await Promise.all(runners);
  return results;
}

function uniqueById(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function makeAbortError(message = '已取消') {
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

function isAbortError(error) {
  return !!error && (error.name === 'AbortError' || error.code === 20);
}

function cleanSearchTerm(value) {
  return oneLine(value).replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

/**
 * nhentai's search analyzer has two quirks that make exact-title queries miss
 * otherwise valid uploads:
 *  - Latin possessives ("Assistant's") break the query parser;
 *  - a digit glued to Japanese text ("です2") is treated as one broken token.
 * Build a small set of normalized variants instead of relying on one raw query.
 */
function nhentaiTitleQueryVariants(title) {
  const raw = cleanSearchTerm(title);
  if (!raw) return [];
  const hasJapanese = /[\u3040-\u30ff\u3400-\u9fff]/u.test(raw);
  const variants = [];
  const add = (value, label) => {
    const text = cleanSearchTerm(value);
    if (!text) return;
    const query = `"${text}"`;
    if (!variants.some((item) => item.query === query)) {
      variants.push({ query, label });
    }
  };
  add(raw, '原文');
  const noApostrophe = raw
    .replace(/[’']s\b/giu, '')
    .replace(/[’']/gu, '');
  add(noApostrophe, '去所有格');
  // Keep Japanese placeholders like ×××; they are part of the real title and
  // removing them turns the phrase into noise. Only strip Latin mask tokens.
  const noMask = hasJapanese
    ? noApostrophe
    : noApostrophe.replace(/[×✕✖]{2,}|(?:\b[Xx]{2,}\b)/gu, ' ');
  add(noMask, '去伏字');
  const spaced = noMask
    .replace(/([\u3040-\u30ff\u3400-\u9fff])(?=[0-9A-Za-z])/gu, '$1 ')
    .replace(/([0-9A-Za-z])(?=[\u3040-\u30ff\u3400-\u9fff])/gu, '$1 ');
  add(spaced, '日文数字加空格');
  const base = spaced.replace(/\s+\d{1,3}\s*$/u, '');
  if (base && base !== spaced) add(base, '去卷号基名');
  return variants;
}

/** Script of a title fragment, based on content (field names are unreliable). */
function detectTitleScript(value) {
  const text = String(value || '');
  if (/[\u3040-\u30ff]/u.test(text)) return 'japanese';
  if (/[\u4e00-\u9fff]/u.test(text)) {
    if (/[這為錯這麼們個與說時會來對開關還將讓從沒]/.test(text)) return 'chinese';
    return 'han';
  }
  if (/[A-Za-z]/.test(text)) return 'latin';
  return 'unknown';
}

function isShortTitle(value, script) {
  const compact = String(value || '').replace(/\s+/gu, '');
  if (!compact) return true;
  if (script === 'latin') return compact.length < 8;
  if (script === 'japanese') return charLength(compact) < 5;
  if (script === 'chinese' || script === 'han') return charLength(compact) < 4;
  return compact.length < 4;
}

/** Normalize one search alias before it is sent to nhentai. */
function normalizeNhentaiQueryText(value, script) {
  let text = cleanSearchTerm(value);
  if (script === 'japanese' || script === 'chinese' || script === 'han') {
    text = text
      .replace(
        /([\u3040-\u30ff\u3400-\u9fff])(?=[0-9A-Za-z])/gu,
        '$1 ',
      )
      .replace(
        /([A-Za-z])(?=[\u3040-\u30ff\u3400-\u9fff])/gu,
        '$1 ',
      );
  } else {
    text = text
      .replace(/[’']s\b/giu, '')
      .replace(/[’']/gu, '');
  }
  return cleanSearchTerm(text);
}

/** Remove a trailing volume number for artist+keyword queries. */
function stripNhentaiVolumeSuffix(value) {
  let text = cleanSearchTerm(value);
  text = text
    .replace(
      /[\s,，、|]+(?:vol(?:ume)?\.?|v)\s*\.?\s*\d{1,3}\s*[.!?。！？]*$/iu,
      '',
    )
    .replace(
      /[\s,，、|]+(?:vol(?:ume)?\.?)\s*[.!?。！？]*$/iu,
      '',
    )
    .replace(/\s*\d{1,3}\s*[.!?。！？]*$/u, '');
  return cleanSearchTerm(text);
}

/** Split "romaji title 4 English translation 4" when no separator exists. */
function splitDualTitleText(value) {
  const text = oneLine(value);
  const match =
    /^(.+?)\s+(\d{1,3})\s+([A-Z][A-Za-z0-9'’.,!?&\- ]{15,}?)\s+\2$/u.exec(
      text,
    );
  if (!match) return [text];
  return [
    `${match[1].trim()} ${match[2]}`,
    `${match[3].trim()} ${match[2]}`,
  ];
}
/** Extract every leading [..] / ［..］ / 【..】 bracket, in order. */
function splitLeadingBracketTexts(value) {
  const brackets = [];
  let rest = oneLine(value);
  const re = /^\s*[\[［【]([^\]］】]{1,80})[\]］】]\s*/u;
  while (true) {
    const match = re.exec(rest);
    if (!match) break;
    brackets.push(oneLine(match[1]));
    rest = rest.slice(match[0].length);
  }
  return { brackets, rest };
}

function classifyTitleBrackets(brackets, tags) {
  const artistKeys = new Set();
  const groupKeys = new Set();
  for (const tag of tags || []) {
    if (!tag || !tag.name) continue;
    if (tag.type === 'artist') {
      artistKeys.add(normKey(tag.name));
      if (tag.slug) artistKeys.add(normKey(tag.slug));
    } else if (tag.type === 'group') {
      groupKeys.add(normKey(tag.name));
      if (tag.slug) groupKeys.add(normKey(tag.slug));
    }
  }
  const out = [];
  for (const raw of brackets) {
    const pair = /^(.+?)\s*[\(（]\s*(.+?)\s*[\)）]$/u.exec(raw);
    if (pair) {
      out.push({
        text: oneLine(pair[1]),
        script: detectTitleScript(pair[1]),
        role: 'bracketPrefix',
      });
      out.push({
        text: oneLine(pair[2]),
        script: detectTitleScript(pair[2]),
        role: 'bracketCreator',
      });
      continue;
    }
    const key = normKey(raw);
    out.push({
      text: raw,
      script: detectTitleScript(raw),
      role: artistKeys.has(key)
        ? 'bracketCreator'
        : groupKeys.has(key)
          ? 'bracketGroup'
          : 'bracketHint',
    });
  }
  return out;
}

function stripTitleDecorationsDetailed(value) {
  let rest = oneLine(value);
  const decorations = [];
  const re = /[\[［【]([^\]］】]{1,60})[\]］】]\s*$/u;
  while (true) {
    const match = re.exec(rest);
    if (!match || match.index === 0) break;
    decorations.unshift(oneLine(match[1]));
    rest = rest.slice(0, match.index).trim();
  }
  return { core: rest, decorations };
}

function detectMaskedTokens(value) {
  const text = String(value || '');
  const tokens = [];
  for (const match of text.matchAll(/[×✕✖]{2,}|(?:\b[Xx]{2,}\b)/gu)) {
    tokens.push(match[0]);
  }
  return [...new Set(tokens)];
}

function splitTitleAliasTexts(value) {
  const out = [];
  const seen = new Set();
  for (const part of oneLine(value).split(/[|｜]/u)) {
    for (const text of splitDualTitleText(part.trim())) {
      const trimmed = text.trim();
      if (!trimmed) continue;
      const key = normKey(trimmed);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

/** Parse one nhentai title field into segments / decorations / aliases / volume. */
function purifyTitleField(fieldText, tags) {
  const leading = splitLeadingBracketTexts(fieldText);
  const segments = classifyTitleBrackets(leading.brackets, tags);
  const stripped = stripTitleDecorationsDetailed(leading.rest);
  const aliasTexts = splitTitleAliasTexts(stripped.core);
  for (const text of aliasTexts) {
    segments.push({
      text,
      script: detectTitleScript(text),
      role: 'core',
    });
  }
  let base = '';
  let volume = null;
  for (const text of aliasTexts) {
    const parsed = parseSeries(coreTitle(text));
    if (parsed && Number.isFinite(Number(parsed.index))) {
      base = parsed.base;
      volume = Number(parsed.index);
      break;
    }
  }
  // Unnumbered works still need a base for same-work matching.
  if (!base) base = aliasTexts[0] || stripped.core;
  return {
    raw: oneLine(fieldText),
    segments,
    decorations: stripped.decorations,
    aliases: aliasTexts.map((text) => ({
      text,
      script: detectTitleScript(text),
      short: isShortTitle(text, detectTitleScript(text)),
    })),
    base,
    volume,
    masked: detectMaskedTokens(stripped.core),
  };
}

function purifyGalleryTitle(gallery) {
  const tags = (gallery && gallery.tags) || [];
  const title = (gallery && gallery.title) || {};
  const englishText =
    title.english || (gallery && gallery.englishTitle) || '';
  const japaneseText =
    title.japanese || (gallery && gallery.japaneseTitle) || '';
  const prettyText = title.pretty || '';
  return {
    english: purifyTitleField(englishText, tags),
    japanese: purifyTitleField(japaneseText, tags),
    pretty: prettyText,
    tagArtist: tags
      .filter((tag) => tag && tag.type === 'artist' && tag.name)
      .map((tag) => tag.name),
    tagGroup: tags
      .filter((tag) => tag && tag.type === 'group' && tag.name)
      .map((tag) => tag.name),
  };
}

/** Search aliases derived from the purified title (core + volume-less base). */
function buildTitleSearchAliases(gallery) {
  const purified = purifyGalleryTitle(gallery);
  const out = [];
  const seen = new Set();
  const add = (text, script, kind, volume) => {
    const value = cleanSearchTerm(text);
    if (!value) return;
    const key = `${script}:${normKey(value)}:${kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ text: value, script, kind, volume });
  };
  for (const field of ['english', 'japanese']) {
    const parsed = purified[field];
    if (!parsed || !parsed.aliases.length) continue;
    for (const alias of parsed.aliases) {
      add(alias.text, alias.script, 'core', parsed.volume);
      if (parsed.base && normKey(parsed.base) !== normKey(alias.text)) {
        add(parsed.base, alias.script, 'base', null);
      }
    }
  }
  if (!purified.english.aliases.length && purified.pretty) {
    const script = detectTitleScript(purified.pretty);
    add(purified.pretty, script, 'core', null);
  }
  return out;
}


/* ===== src/05-source-adapters.js ===== */
/**
 * Shared source adapter layer.
 *
 * Source-specific search rules stay in the individual adapters; this file
 * centralises labels, timeouts, depth limits and the dispatch entry point so
 * the UI does not branch on source names.
 */
const SOURCE_PROFILES = {
  nhentai: {
    label: 'nhentai',
    scanTimeoutMs: { normal: 35000, deep: 90000 },
    scanBudgetMs: { normal: 12000, deep: 45000 },
    hydrationLimit: { normal: 60, deep: 120 },
    authorPages: { normal: 0, deep: 3 },
  },
  hanimeone: {
    label: 'HanimeOne',
    scanTimeoutMs: { normal: 45000, deep: 90000 },
    scanBudgetMs: { normal: 20000, deep: 45000 },
    hydrationLimit: { normal: 30, deep: 60 },
    authorPages: { normal: 3, deep: 3 },
  },
  zeri: {
    label: 'Zeri',
    scanTimeoutMs: { normal: 100000, deep: 150000 },
    scanBudgetMs: { normal: 60000, deep: 120000 },
    hydrationLimit: { normal: 20, deep: 100 },
    authorPages: { normal: 2, deep: 3 },
  },
  hentaizap: {
    label: 'HentaiZap',
    scanTimeoutMs: { normal: 45000, deep: 90000 },
    scanBudgetMs: { normal: 20000, deep: 45000 },
    hydrationLimit: { normal: 30, deep: 60 },
    authorPages: { normal: 1, deep: 2 },
  },
  '18comic': {
    label: '18comic',
    scanTimeoutMs: { normal: 60000, deep: 120000 },
    scanBudgetMs: { normal: 40000, deep: 90000 },
    hydrationLimit: { normal: 0, deep: 0 },
    authorPages: { normal: 1, deep: 2 },
  },
};

function sourceProfile(source) {
  return SOURCE_PROFILES[source] || SOURCE_PROFILES.nhentai;
}

function sourceScanTimeoutMs(source, deep = false) {
  const profile = sourceProfile(source);
  return profile.scanTimeoutMs[deep ? 'deep' : 'normal'];
}

/**
 * Canonical search terms shared by every source. Sources still decide which
 * terms to use and in what order; they should not re-implement title cleanup.
 */
function buildTitleSearchTerms(current) {
  const english = current?.englishTitle || '';
  const japanese = current?.japaneseTitle || '';
  const englishCore = coreTitle(english);
  const japaneseCore = coreTitle(japanese);
  const stripTrailingParen = (value) =>
    String(value || '')
      .replace(/\s*[\(（][^()（）]*[\)）]\s*$/u, '')
      .trim();
  const base = japaneseCore
    .replace(/\s*\d{1,3}\s*[-–—]\s*\d{1,3}\s*$/u, '')
    .trim();
  const artistTag = (current?.tags || []).find((tag) => tag.type === 'artist');
  const artist =
    artistTag?.slug ||
    artistTag?.name ||
    (current?.artists && current.artists[0]) ||
    '';
  const group = groupSlugs(current)[0] || '';
  const cleanKeyword = (value) =>
    stripTitleDecorations(value)
      .replace(/^[\s\-–—:：·・]+/u, '')
      .replace(/[\s\-–—:：·・]+$/u, '')
      .trim();
  return {
    english,
    japanese,
    englishCore,
    japaneseCore,
    englishClean: stripTrailingParen(englishCore),
    japaneseClean: stripTrailingParen(japaneseCore),
    englishPrefix: titlePrefix(english, 4),
    japanesePrefix: japanesePrefix(japanese, 12),
    englishKeyword: cleanKeyword(englishCore),
    japaneseKeyword: cleanKeyword(japaneseCore),
    base,
    aliases: titleSearchAliases(current),
    artist,
    group,
  };
}

function shortSeriesKeyword(current) {
  const raw = coreTitle(current?.japaneseTitle || current?.englishTitle || '');
  const compact = oneLine(raw).replace(/[^\p{L}\p{N}]/gu, '');
  if (charLength(compact) < 2 || charLength(compact) > 6) return '';
  if (/[0-9]/u.test(compact)) return '';
  return compact;
}

function stripLeadingDecorations(value) {
  let text = oneLine(value || '');
  for (let i = 0; i < 3; i += 1) {
    const next = text.replace(
      /^\s*(?:\[[^\]]*\]|［[^］]*］|【[^】]*】|\([^)]*\)|（[^）]*）)\s*/u,
      '',
    );
    if (next === text) break;
    text = next;
  }
  return text;
}

/**
 * Split an upload title into a shared series base and an arc/part subtitle:
 *   "Tanetsuke Nikki ~Inaka Hen~"          -> base "Tanetsuke Nikki", part "Inaka Hen"
 *   "[もふまんじゅう] 種付け日記〜田舎編〜"   -> base "種付け日記", part "田舎編"
 *   "種付け日記 学園編"                     -> base "種付け日記", part "学園編"
 *   "種付け日記 〜政府公認で好きな子に…〜"   -> base "種付け日記", part "政府公認…"
 * Series that only differ by such subtitles have no trailing number, so the
 * numeric parseSeries() rule cannot group them.
 */
function seriesArcPart(value) {
  let text = oneLine(stripLeadingDecorations(value || ''));
  if (!text) return null;
  text = text.replace(/(?:\s*\[[^\]]{1,40}\])+\s*$/gu, '').trim();
  if (!text) return null;
  const tidy = (part) =>
    oneLine(String(part || ''))
      .replace(/^[\s\-–—:：·・~～〜]+/u, '')
      .replace(/[\s\-–—:：·・~～〜]+$/u, '')
      .trim();
  // Alias tails ("… ~ subtitle ~ | 中文别名") would stop the subtitle regex
  // from matching, so parse the part before the first "|".
  const beforeAlias = text.split(/\s*[|｜]\s*/)[0].trim();
  const arcText = beforeAlias || text;
  const candidates = [];
  const tilde = /^(.{2,}?)\s*[~～〜]\s*(.{2,80}?)(?:\s*[~～〜])?\s*$/u.exec(arcText);
  if (tilde) candidates.push([tilde[1], tilde[2]]);
  const japanesePart = /^(.{2,}?)[\s　]+(.{1,40}?(?:編|篇|話|章|巻|版))$/u.exec(arcText);
  if (japanesePart) candidates.push([japanesePart[1], japanesePart[2]]);
  const compactJapanesePart = /^(.{3,}?)(.{2,30}(?:編|篇|話|章|巻))$/u.exec(arcText);
  if (compactJapanesePart) candidates.push([compactJapanesePart[1], compactJapanesePart[2]]);
  // Romaji part markers ("... Hanashi Zenpen", "... Kouhen | Alias",
  // "... Chuuhen") used by English titles for 前編/後編/中編/後日談.
  const romajiPart =
    /^(.{3,}?)[\s_\-:：]+(zenpen|kouhen|chuu?hen|gojitsudan|kanzenban|complete\s+edition)$/i.exec(
      beforeAlias,
    );
  if (romajiPart) candidates.push([romajiPart[1], romajiPart[2]]);
  for (const [rawBase, rawPart] of candidates) {
    const base = tidy(rawBase);
    const part = tidy(rawPart);
    if (charLength(base) < 3 || !part) continue;
    // Romaji and Japanese markers describe the same part: keep one canonical
    // key so English/Chinese/Japanese editions of 後編 group together.
    const romanized = String(part)
      .toLowerCase()
      .replace(/[\s_]+/g, '');
    const canonicalPart =
      {
        zenpen: '前編',
        kouhen: '後編',
        chuhen: '中編',
        chuuhen: '中編',
        gojitsudan: '後日談',
        kanzenban: '完全版',
        completeedition: '完全版',
      }[romanized] || part;
    const baseKey = compactTitleText(base);
    const partKey = compactTitleText(canonicalPart);
    if (charLength(baseKey) < 3 || !partKey || partKey === baseKey) continue;
    return { base, part, baseKey, partKey };
  }
  return null;
}

/** Compact base key for a title that has no arc/part marker (the full work). */
function seriesFullBaseKey(value) {
  let text = oneLine(stripLeadingDecorations(value || ''));
  if (!text) return '';
  text = text.replace(/(?:\s*\[[^\]]{1,40}\])+\s*$/gu, '').trim();
  text = text.split(/\s*[|｜]\s*/)[0].trim();
  const key = compactTitleText(text);
  return charLength(key) >= 3 ? key : '';
}

/** True when both uploads share the same series base but a different arc/part. */
function sharesSeriesArc(current, candidate) {
  const pairs = [
    [current?.japaneseTitle, candidate?.japaneseTitle],
    [current?.englishTitle, candidate?.englishTitle],
    [current?.title?.pretty, candidate?.title?.pretty],
  ];
  for (const [left, right] of pairs) {
    const infoA = seriesArcPart(left);
    const infoB = seriesArcPart(right);
    if (infoA && infoB) {
      if (
        infoA.baseKey === infoB.baseKey &&
        charLength(infoA.baseKey) >= 3 &&
        infoA.partKey !== infoB.partKey
      ) {
        return true;
      }
      continue;
    }
    // Part vs full work: "… Hanashi Zenpen" belongs to "… Hanashi"; a full
    // edition without the part marker is the containing work, so the part is
    // a series entry (translations of the full work have no marker and are
    // therefore unaffected).
    if (infoA && !infoB && seriesFullBaseKey(right) === infoA.baseKey) return true;
    if (infoB && !infoA && seriesFullBaseKey(left) === infoB.baseKey) return true;
  }
  return false;
}

function numberedAfterKeyword(candidate, keyword) {
  if (!keyword) return false;
  const titles = [candidate?.japaneseTitle, candidate?.englishTitle, candidate?.title?.pretty].filter(Boolean);
  for (const raw of titles) {
    const compact = oneLine(stripLeadingDecorations(raw)).replace(/[^\p{L}\p{N}]/gu, '');
    if (!compact.startsWith(keyword)) continue;
    const rest = compact.slice(keyword.length);
    if (!rest) continue;
    if (/^(?:[0-9]+|[IVXLCDM]+)(?:[0-9]+)?$/u.test(rest)) return true;
    if (/^(?:第[0-9一二三四五六七八九十百]+話?|前編|後編|前後編|上巻|下巻)$/u.test(rest)) return true;
  }
  return false;
}

function titleHasSeriesKeyword(candidate, keyword) {
  if (!keyword) return false;
  const titles = [candidate?.japaneseTitle, candidate?.englishTitle, candidate?.title?.pretty].filter(Boolean);
  return titles.some((raw) => {
    const compact = oneLine(stripLeadingDecorations(raw)).replace(/[^\p{L}\p{N}]/gu, '');
    return compact.includes(keyword);
  });
}

function classifyGalleryRelation(current, candidate, seriesBase, options = {}) {
  if (!current || !candidate) return null;
  if (candidate.source === current.source && String(candidate.id) === String(current.id))
    return null;

  const hasCreator = (item) => {
    if (!item) return false;
    // A guessed author (from the title) is not confirmed creator data; do not
    // let it create a false "different author" conflict.
    if (!item.artistGuessed && (item.artists || []).some(Boolean)) return true;
    return (item.tags || []).some(
      (tag) => tag && tag.type === 'group' && (tag.id || tag.slug || tag.name),
    );
  };
  const sameArtist = sharesArtist(current, candidate);
  const sameGroup = sharesGroup(current, candidate);
  const sameCreator = sameArtist || sameGroup;
  const creatorKeysOf = (item) => {
    const keys = new Set();
    const add = (value) => {
      for (const key of artistMatchKeys(value)) keys.add(key);
    };
    for (const name of item?.artists || []) add(name);
    for (const tag of item?.tags || []) {
      if (tag && (tag.type === 'artist' || tag.type === 'group')) add(tag.name);
    }
    return keys;
  };
  // A guessed creator is normally treated as unknown, but when it clearly
  // differs from every current creator it must not upgrade a same-title upload
  // into a translation ("[772ya] Secret Garden" vs "[Homunculus] Secret
  // Garden"). The extra key check keeps genuine variants whose title only
  // carries the Japanese alias (e.g. "[ホムンクルス] …") working.
  let guessedCreatorConflict = false;
  if (options.guessedCreatorConflict) {
    const currentKeys = creatorKeysOf(current);
    const candidateKeys = creatorKeysOf(candidate);
    if (currentKeys.size && candidateKeys.size && !sameCreator) {
      guessedCreatorConflict = ![...candidateKeys].some((key) =>
        currentKeys.has(key),
      );
    }
  }
  const bothHaveCreator = hasCreator(current) && hasCreator(candidate);
  const creatorConflict = bothHaveCreator && !sameCreator;

  // Same creator + shared series base + a different arc/part subtitle means
  // another entry of the same series (種付け日記 田舎編/学園編/リゾート編…), not a
  // translation of the current upload. This must run before the token-overlap
  // translation rules, which otherwise treat the shared base as "same work".
  if (!creatorConflict && !guessedCreatorConflict && sameCreator && sharesSeriesArc(current, candidate)) {
    return 'series';
  }

  const currentJp = normKey(current.japaneseTitle);
  const candidateJp = normKey(candidate.japaneseTitle);
  if (
    currentJp &&
    candidateJp &&
    currentJp === candidateJp &&
    !guessedCreatorConflict
  ) {
    return 'translation';
  }

  // Decoration-stripped identity. Translation uploads append tags such as
  // "[中国翻訳]", wrap subtitles in "~" and may even prefix the whole title
  // with "]["; comparing raw normalised titles misses all of that. Keep the
  // creator-conflict guard so two unrelated works that happen to share a
  // title are not merged.
  if (
    !creatorConflict &&
    !guessedCreatorConflict &&
    isSameWorkTitle(current.japaneseTitle, candidate.japaneseTitle)
  ) {
    return 'translation';
  }

  if (options.englishTranslation) {
    const sameEnglish =
      isSameCoreTitle(current.englishTitle, candidate.englishTitle) ||
      isSameCoreTitle(current.japaneseTitle, candidate.japaneseTitle) ||
      isSameWorkTitle(current.englishTitle, candidate.englishTitle) ||
      isSameWorkTitle(current.japaneseTitle, candidate.japaneseTitle);
    if (
      sameEnglish &&
      !guessedCreatorConflict &&
      (!options.translationNeedsCreator ||
        sameCreator ||
        candidate.artistGuessed ||
        current.artistGuessed)
    ) {
      return 'translation';
    }
  }

  const currentCreatorPresence = creatorPresence(current);
  const currentCoreKey = normKey(
    coreTitle(current.englishTitle || current.japaneseTitle || ''),
  );
  const shortTitleCore = currentCoreKey.length > 0 && currentCoreKey.length < 4;
  const suppressTitleSeries =
    guessedCreatorConflict ||
    (currentCreatorPresence.infoComplete &&
      !currentCreatorPresence.hasTaggedCreator) ||
    (shortTitleCore && !sameCreator && !hasCreator(candidate) && !seriesBase);

  if (
    !suppressTitleSeries &&
    !creatorConflict &&
    (sharesNumberedSeriesBase(current, candidate) ||
      isPartSeriesPair(current, candidate) ||
      isPartSeriesCompilation(current, candidate))
  ) {
    return 'series';
  }

  const rangeOf = (title) => {
    const core = coreTitle(title || '');
    const match = /^(.*?)(\d{1,3})\s*[-–—]\s*(\d{1,3})\s*$/u.exec(core);
    return match ? match[1].trim() : '';
  };
  const currentRangeBase = rangeOf(current.japaneseTitle || current.englishTitle);
  const candidateRangeBase = rangeOf(candidate.japaneseTitle || candidate.englishTitle);
  if (
    !suppressTitleSeries &&
    !creatorConflict &&
    currentRangeBase &&
    (isSameCoreTitle(candidate.japaneseTitle, currentRangeBase) ||
      isSameCoreTitle(candidate.englishTitle, currentRangeBase))
  ) {
    return 'series';
  }
  if (
    !suppressTitleSeries &&
    !creatorConflict &&
    candidateRangeBase &&
    (isSameCoreTitle(current.japaneseTitle, candidateRangeBase) ||
      isSameCoreTitle(current.englishTitle, candidateRangeBase))
  ) {
    return 'series';
  }

  const currentSeriesBases = [
    seriesBase,
    parseSeries(coreTitle(current.title?.pretty || ''))?.base || '',
    parseSeries(coreTitle(current.englishTitle || ''))?.base || '',
    parseSeries(coreTitle(current.japaneseTitle || ''))?.base || '',
  ].filter(Boolean);
  if (!suppressTitleSeries && !creatorConflict && currentSeriesBases.length) {
    const titles = [
      candidate.englishTitle,
      candidate.title?.pretty,
      candidate.japaneseTitle,
    ].filter(Boolean);
    if (
      titles.some((title) =>
        currentSeriesBases.some((base) => matchesSeriesBase(coreTitle(title), base)),
      )
    ) {
      return 'series';
    }
  }

  return 'related';
}

function recommendedNextAction({ errors = [], hydrateRemaining = 0, hasCandidates = true } = {}) {
  if (!hasCandidates) return '深度扫描';
  const text = errors.join(' ');
  if (/扫描|搜索|超时|限流|429|未加载|部分结果/i.test(text)) return '请求浏览器收集';
  if (hydrateRemaining > 0 || /补全|详情/i.test(text)) return '继续补全';
  return '';
}

function formatScanIssue(errors = [], options = {}) {
  const list = (errors || []).filter(Boolean);
  if (!list.length) return '';
  const action = recommendedNextAction({ ...options, errors: list });
  const label = action ? (options.actionLabels?.[action] || action) : '';
  const text = `部分结果未加载：${list.slice(0, 2).join('；')}`;
  return label ? `${text}。建议点「${label}」。` : `${text}。`;
}

async function discoverSourceVariants(source, current, options = {}) {
  if (!source) throw new Error('没有指定搜索源');
  if (source === '18comic') return discoverJmVariants(current, options);
  if (source !== current?.source) {
    return discoverViaBridge(source, current, options);
  }
  if (source === 'hanimeone') return discoverHanimeoneVariants(current, options);
  if (source === 'zeri') return discoverZeriVariants(current, options);
  return discoverVariants(current, {
    ...options,
    searchOnly: current?.source === 'hanimeone',
  });
}


/* ===== src/10-api.js ===== */
/* ------------------------------------------------------------------ *
 * nhentai API access + variant discovery.
 * ------------------------------------------------------------------ */

function pageWindowObject() {
  try {
    return typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  } catch (error) {
    return window;
  }
}

function gmAvailable() {
  return typeof GM_xmlhttpRequest === 'function';
}

/**
 * Prefer the page's own fetch. Tampermonkey's sandbox fetch can carry an
 * extension origin and some Cloudflare rules reject that with 403.
 */
function nativeFetch() {
  try {
    const pageWindow = pageWindowObject();
    if (pageWindow && typeof pageWindow.fetch === 'function') {
      return pageWindow.fetch.bind(pageWindow);
    }
  } catch (error) {
    /* ignore */
  }
  return fetch;
}

const AJAX_HEADERS = {
  Accept: 'application/json, text/plain, */*',
  'X-Requested-With': 'XMLHttpRequest',
};

/**
 * Cross-origin binary request through Tampermonkey. Falls back to fetch()
 * (useful for testing / browsers where GM_xmlhttpRequest is unavailable).
 */
function gmRequest(url, options = {}) {
  const {
    method = 'GET',
    data = null,
    responseType = 'arraybuffer',
    timeout = 30000,
    headers = {},
    signal = null,
    onProgress = null,
    anonymous = false,
  } = options;

  if (!gmAvailable()) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const abort = () => controller.abort();
    if (signal) signal.aborts.add(abort);
    return fetch(url, {
      method,
      body: data,
      credentials: 'omit',
      signal: controller.signal,
      headers,
    })
      .then(async (res) => {
        if (!res.ok) {
          const error = new Error(`HTTP ${res.status}`);
          error.status = res.status;
          error.responseHeaders = res.headers;
          throw error;
        }
        return responseType === 'arraybuffer' ? res.arrayBuffer() : res.text();
      })
      .finally(() => {
        clearTimeout(timer);
        if (signal) signal.aborts.delete(abort);
      });
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let request = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (signal) signal.aborts.delete(onAbort);
      fn(value);
    };
    const onAbort = () => {
      try {
        request?.abort();
      } catch (error) {
        /* ignore */
      }
      finish(reject, makeAbortError());
    };
    if (signal) signal.aborts.add(onAbort);

    try {
      request = GM_xmlhttpRequest({
        method,
        url,
        data,
        responseType,
        timeout,
        anonymous,
        headers: {
          Referer: 'https://nhentai.net/',
          ...headers,
        },
        onload(response) {
          if (response.status >= 200 && response.status < 300) {
            const body = response.response;
            if (body == null) {
              finish(reject, new Error('响应为空'));
            } else {
              finish(resolve, body);
            }
          } else {
            const error = new Error(`HTTP ${response.status}`);
            error.status = Number(response.status) || 0;
            error.responseHeaders = response.responseHeaders || '';
            finish(reject, error);
          }
        },
        onprogress(event) {
          if (typeof onProgress !== 'function') return;
          const loaded = Math.max(0, Number(event?.loaded) || 0);
          const total = Math.max(0, Number(event?.total) || 0);
          onProgress({ loaded, total });
        },
        onerror() {
          finish(reject, new Error('网络错误'));
        },
        ontimeout() {
          finish(reject, new Error('请求超时'));
        },
        onabort() {
          finish(reject, makeAbortError());
        },
      });
    } catch (error) {
      finish(reject, error instanceof Error ? error : new Error(String(error)));
    }
  });
}

async function fetchJsonWithFetch(url, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await nativeFetch()(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: AJAX_HEADERS,
      signal: controller.signal,
    });
    if (!response.ok) {
      let detail = '';
      try {
        detail = String(await response.text())
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 160);
      } catch (readError) {
        /* ignore */
      }
      const blocked = /just a moment|cloudflare|attention required|enable javascript/i.test(
        detail,
      );
      const suffix = detail
        ? `（${blocked ? 'Cloudflare 验证/限流' : detail.slice(0, 100)}）`
        : '';
      const error = new Error(`HTTP ${response.status}${suffix}`);
      error.status = response.status;
      error.detail = detail;
      throw error;
    }
    const contentType = response.headers.get('content-type') || '';
    if (!/json/i.test(contentType)) {
      throw new Error('返回内容不是 JSON（可能被 Cloudflare 拦截）');
    }
    return await response.json();
  } catch (error) {
    if (error && error.name === 'AbortError') throw new Error('请求超时');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function apiGet(path, options = {}) {
  const { timeout = 20000 } = options;
  const url = path.startsWith('http') ? path : `https://nhentai.net${path}`;
  let firstError = null;

  try {
    return await fetchJsonWithFetch(url, timeout);
  } catch (error) {
    firstError = error;
    if (error && error.status === 404) throw error;
  }

  // Tampermonkey's XHR still has the site cookies and is not subject to CORS.
  if (gmAvailable()) {
    try {
      const text = await gmRequest(url, {
        responseType: 'text',
        timeout,
        headers: AJAX_HEADERS,
      });
      return JSON.parse(String(text).replace(/^\uFEFF/, ''));
    } catch (error) {
      throw new Error(
        `${firstError?.message || '请求失败'} / ${error?.message || 'GM 请求失败'}`,
      );
    }
  }

  throw firstError || new Error('请求失败');
}

function currentGalleryId() {
  if (isHanimeoneHost()) return hanimeoneComicId();
  if (isZeriHost()) return zeriComicId();
  if (typeof isJmHost === 'function' && isJmHost()) {
    return (
      (typeof jmCurrentAlbumId === 'function' ? jmCurrentAlbumId() : 0) ||
      jmCurrentChapterId()
    );
  }
  const match = /^\/g\/(\d+)/.exec(location.pathname);
  return match ? Number(match[1]) : 0;
}

function pageGalleryObject() {
  try {
    const pageWindow = pageWindowObject();
    return pageWindow._gallery || pageWindow.gallery || null;
  } catch (error) {
    return null;
  }
}

/** Parse a server-rendered gallery document (current page or fetched HTML). */
function parseGalleryDocument(doc, id) {
  const info = doc.querySelector('#info');
  if (!info) return null;
  const english = oneLine(info.querySelector('h1')?.textContent || '');
  const japanese = oneLine(info.querySelector('h2')?.textContent || '');
  if (!english && !japanese) return null;

  const tags = [];
  const seenTags = new Set();
  for (const anchor of doc.querySelectorAll('#tags a[href], #tags .tag')) {
    const href = anchor.getAttribute?.('href') || anchor.querySelector?.('a[href]')?.getAttribute('href') || '';
    const typeMatch = /^\/(artist|language|tag|parody|character|group|category)\//.exec(href);
    if (!typeMatch) continue;
    const name = oneLine(anchor.querySelector?.('.name')?.textContent || anchor.textContent || '');
    const key = `${typeMatch[1]}:${name}`;
    if (!name || seenTags.has(key)) continue;
    seenTags.add(key);
    tags.push({ type: typeMatch[1], name, url: href });
  }

  const pages = [];
  let media = '';
  for (const img of doc.querySelectorAll('#thumbnail-container img')) {
    const src = img.getAttribute('data-src') || img.getAttribute('src') || '';
    const match = /\/(\d+)\/(\d+)t?\.(\w+)/.exec(src);
    if (!match) continue;
    if (!media) media = match[1];
    const index = Number(match[2]);
    const ext = IMAGE_EXT[match[3].toLowerCase()] ? match[3].toLowerCase() : 'j';
    pages[index - 1] = { t: ext };
  }

  const cleanPages = pages.filter(Boolean);
  const gallery = normalizeGallery({
    id,
    media_id: media,
    title: { english, japanese, pretty: english },
    images: { pages: cleanPages, cover: cleanPages[0] || null },
    tags,
    num_pages: cleanPages.length,
  });

  if (!gallery.media_id || !gallery.pages) return null;
  return gallery;
}

function parseDomGallery(id) {
  return parseGalleryDocument(document, id);
}

function mergeTags(primary, secondary) {
  const out = [];
  const seen = new Set();
  for (const tag of [...(primary || []), ...(secondary || [])]) {
    const key = `${tag.type}:${tag.name}`;
    if (!tag.name || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

/** Fill missing tags/media/pages from the server-rendered DOM. */
function ensureGalleryMetadata(gallery, id) {
  if (!gallery) return gallery;
  if (gallery.tags.length && gallery.media_id && gallery.pages) return gallery;

  let dom = null;
  try {
    dom = parseDomGallery(id);
  } catch (error) {
    /* ignore */
  }
  if (!dom) return gallery;

  return normalizeGallery({
    ...gallery,
    media_id: gallery.media_id || dom.media_id,
    title: {
      english: gallery.title.english || dom.title.english,
      japanese: gallery.title.japanese || dom.title.japanese,
      pretty: gallery.title.pretty || dom.title.pretty,
    },
    images: {
      pages: gallery.images.pages.length ? gallery.images.pages : dom.images.pages,
      cover: gallery.images.cover || dom.images.cover,
    },
    tags: mergeTags(gallery.tags, dom.tags),
    num_pages: gallery.pages || dom.pages,
  });
}

async function loadCurrentGallery(id) {
  if (isHanimeoneHost()) {
    return loadHanimeoneGallery(id);
  }
  if (isZeriHost()) {
    return loadZeriGallery();
  }
  if (typeof isJmHost === 'function' && isJmHost()) {
    return loadJmGallery(id);
  }

  let apiError = null;
  try {
    return ensureGalleryMetadata(
      normalizeGallery(await apiV2Get(`/api/v2/galleries/${id}`, { timeout: 15000 })),
      id,
    );
  } catch (v2Error) {
    apiError = v2Error;
  }

  try {
    return ensureGalleryMetadata(normalizeGallery(await apiGet(`/api/gallery/${id}`)), id);
  } catch (error) {
    apiError = new Error(`${apiError?.message || 'v2 失败'} / ${error.message}`);
  }

  const fromPage = pageGalleryObject();
  if (fromPage) {
    try {
      return ensureGalleryMetadata(normalizeGallery({ ...fromPage, id }), id);
    } catch (error) {
      /* try DOM next */
    }
  }

  try {
    const dom = parseDomGallery(id);
    if (dom) return dom;
  } catch (error) {
    /* ignore */
  }

  throw new Error(`无法读取作品信息：${apiError?.message || '未知错误'}`);
}

function isGalleryLike(item) {
  if (!item || typeof item !== 'object') return false;
  if (item.gallery && typeof item.gallery === 'object') return isGalleryLike(item.gallery);
  return !!(item.id || item.gallery_id);
}

function extractGalleryArray(data) {
  if (Array.isArray(data)) return data.filter(isGalleryLike);
  if (!data || typeof data !== 'object') return [];
  for (const key of ['result', 'results', 'galleries', 'related', 'items', 'data']) {
    const value = data[key];
    if (Array.isArray(value) && value.some(isGalleryLike)) return value;
  }
  return [];
}

let nhentaiNextRequestAt = 0;
let nhentaiRateLimitUntil = 0;
let nhentaiAbortController =
  typeof AbortController === 'function' ? new AbortController() : null;

function nhentaiRateLimitActive() {
  return Date.now() < nhentaiRateLimitUntil;
}

function noteNhentaiRateLimit(ms = 30000) {
  nhentaiRateLimitUntil = Math.max(nhentaiRateLimitUntil, Date.now() + ms);
  nhentaiNextRequestAt = Math.max(nhentaiNextRequestAt, nhentaiRateLimitUntil);
  try {
    if (nhentaiAbortController) nhentaiAbortController.abort();
  } catch (error) {
    /* ignore */
  }
  nhentaiAbortController =
    typeof AbortController === 'function' ? new AbortController() : null;
}

function abortNhentaiRequests() {
  try {
    if (nhentaiAbortController) nhentaiAbortController.abort();
  } catch (error) {
    /* ignore */
  }
  nhentaiAbortController =
    typeof AbortController === 'function' ? new AbortController() : null;
}

async function waitNhentaiGate() {
  const now = Date.now();
  if (now < nhentaiNextRequestAt) {
    await sleep(nhentaiNextRequestAt - now);
  }
  nhentaiNextRequestAt = Date.now() + 320;
}

async function apiV2Get(path, options = {}) {
  if (nhentaiRateLimitActive()) {
    const error = new Error('v2 请求过于频繁，已进入冷却');
    error.status = 429;
    throw error;
  }
  await waitNhentaiGate();
  const { timeout = 20000 } = options;
  const url = path.startsWith('http') ? path : `https://nhentai.net${path}`;
  const headers = {
    Accept: 'application/json, text/plain, */*',
    'X-Requested-With': 'XMLHttpRequest',
  };
  try {
    const token = typeof getAccessToken === 'function' ? getAccessToken() : '';
    if (token) headers.Authorization = `User ${token}`;
  } catch (error) {
    /* no token */
  }

  let firstError = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let signal = controller.signal;
    try {
      if (
        nhentaiAbortController &&
        typeof AbortSignal !== 'undefined' &&
        typeof AbortSignal.any === 'function'
      ) {
        signal = AbortSignal.any([signal, nhentaiAbortController.signal]);
      } else if (nhentaiAbortController) {
        nhentaiAbortController.signal.addEventListener(
          'abort',
          () => controller.abort(),
          { once: true },
        );
      }
    } catch (error) {
      /* keep local timeout signal */
    }
    let response;
    try {
      response = await nativeFetch()(url, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers,
        signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      let detail = '';
      try {
        detail = String(await response.text()).replace(/\s+/g, ' ').slice(0, 160);
      } catch (readError) {
        /* ignore */
      }
      const rateLimited =
        response.status === 429 || /rate limited/i.test(detail);
      if (rateLimited) {
        noteNhentaiRateLimit(30000);
      }
      const error = new Error(
        rateLimited
          ? `v2 请求过于频繁（${response.status}），已暂停 nhentai 请求 30 秒`
          : `v2 HTTP ${response.status}${detail ? `（${detail}）` : ''}`,
      );
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } catch (error) {
    firstError = error;
    if (error && (error.status === 401 || error.status === 429)) throw error;
  }

  if (gmAvailable()) {
    try {
      const text = await gmRequest(url, {
        responseType: 'text',
        timeout,
        headers,
      });
      return JSON.parse(String(text).replace(/^\uFEFF/, ''));
    } catch (error) {
      throw new Error(
        `${firstError?.message || 'v2 请求失败'} / ${error?.message || 'GM 请求失败'}`,
      );
    }
  }

  throw firstError || new Error('v2 请求失败');
}

async function getRelatedV2(id) {
  const data = await apiV2Get(`/api/v2/galleries/${id}/related`, { timeout: 15000 });
  return extractGalleryArray(data);
}

async function searchGalleriesV2(query, options = {}) {
  const { maxPages = 2, maxItems = 100 } = options;
  const out = [];
  // v2 search is free-text; the quoted form used by the legacy API can
  // return zero results.
  const cleanQuery = String(query).replace(/^["']|["']$/g, '').trim();
  if (!cleanQuery) return [];

  const cached = readCachedQuery(cleanQuery, { maxPages, maxItems, force: options.force });
  if (cached) return cached;

  // nhentai's total can include filtered/duplicate items (e.g. total=64 while
  // only 62 galleries are returned), so page counts and short pages are not
  // reliable stop conditions. Keep fetching until an empty page or the cap.
  for (let page = 1; page <= maxPages; page++) {
    const data = await apiV2Get(
      `/api/v2/search?query=${encodeURIComponent(cleanQuery)}&page=${page}`,
      { timeout: 20000 },
    );
    const result = extractGalleryArray(data);
    if (!result.length) break;
    out.push(...result);
    if (out.length >= maxItems) break;
    if (page < maxPages) await sleep(260);
  }

  const result = out.slice(0, maxItems);
  cacheQuery(cleanQuery, { maxPages, maxItems, force: options.force }, result);
  return result;
}

async function getRelated(id) {
  try {
    return await getRelatedV2(id);
  } catch (v2Error) {
    // Fall back to the legacy endpoint if it still responds.
    try {
      const data = await apiGet(`/api/gallery/${id}/related`, { timeout: 15000 });
      return Array.isArray(data.result) ? data.result : [];
    } catch (error) {
      if (error && (error.status === 404 || /HTTP 404/.test(error.message))) return [];
      throw new Error(`${v2Error.message} / ${error.message}`);
    }
  }
}

async function searchGalleriesLegacy(query, options = {}) {
  const { maxPages = 2, maxItems = 100, onPage = null } = options;
  const out = [];
  let totalPages = 1;

  for (let page = 1; page <= Math.min(maxPages, totalPages); page++) {
    const data = await apiGet(
      `/api/galleries/search?query=${encodeURIComponent(query)}&page=${page}`,
      { timeout: 20000 },
    );
    const result = Array.isArray(data.result) ? data.result : [];
    out.push(...result);
    totalPages = Number(data.num_pages) || 1;
    if (onPage) onPage(page, totalPages);
    if (!result.length || out.length >= maxItems) break;
    if (page < maxPages) await sleep(280);
  }

  return out.slice(0, maxItems);
}

async function searchGalleries(query, options = {}) {
  // v2 search is authoritative: an empty array means "no results", not a
  // failure. The legacy endpoint is permanently 403 now, so falling back on
  // empty results would turn "no such gallery" into a misleading HTTP error.
  const fetchV2 =
    typeof options.apiV2 === 'function' ? options.apiV2 : searchGalleriesV2;
  const fetchLegacy =
    typeof options.apiLegacy === 'function'
      ? options.apiLegacy
      : searchGalleriesLegacy;
  try {
    return await fetchV2(query, options);
  } catch (v2Error) {
    try {
      return await fetchLegacy(query, options);
    } catch (legacyError) {
      const status =
        Number(v2Error?.status) || Number(legacyError?.status) || 0;
      const error = new Error(
        `${v2Error ? `${v2Error.message} / ` : ''}${legacyError.message}`,
      );
      if (status) error.status = status;
      throw error;
    }
  }
}

/**
 * Same as fetchText but without cookies. Some sites serve a legacy template
 * to logged-in sessions; anonymous requests get the new markup (with the
 * comic_id links the new detail pages need).
 */
/**
 * Extension-level text fetch. Page fetch requests are served the legacy
 * Zeri template (no comic_id); GM requests look like normal navigations.
 */
/** GM request without cookies: gets the new Zeri template even when the
 * logged-in session is served the legacy one. */
async function fetchTextGMAnon(url, timeout = 20000) {
  if (typeof GM_xmlhttpRequest !== 'function') throw new Error('GM 不可用');
  const response = await gmRequest(url, {
    responseType: 'text',
    timeout,
    anonymous: true,
    headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
  });
  const text =
    typeof response === 'string'
      ? response
      : response?.responseText || String(response || '');
  if (!text) throw new Error('响应为空');
  return text;
}

async function fetchTextGM(url, timeout = 20000) {
  if (typeof GM_xmlhttpRequest !== 'function') throw new Error('GM 不可用');
  const response = await gmRequest(url, {
    responseType: 'text',
    timeout,
    headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
  });
  const text =
    typeof response === 'string'
      ? response
      : response?.responseText || String(response || '');
  if (!text) throw new Error('响应为空');
  return text;
}

async function fetchTextAnon(url, timeout = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await nativeFetch()(url, {
      credentials: 'omit',
      cache: 'no-store',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, timeout = 20000) {
  if (/nhentai\.net/i.test(url)) await waitNhentaiGate();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let firstError = null;

  try {
    const response = await nativeFetch()(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      if (/nhentai\.net/i.test(url)) {
        nhentaiNextRequestAt = Date.now() + 8000;
      }
      const error = new Error(`HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return await response.text();
  } catch (error) {
    firstError = error;
    if (error && error.name === 'AbortError') throw new Error('请求超时');
  } finally {
    clearTimeout(timer);
  }

  if (gmAvailable()) {
    try {
      return String(
        await gmRequest(url, {
          responseType: 'text',
          timeout,
          headers: {
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
        }),
      );
    } catch (error) {
      throw new Error(
        `${firstError?.message || '请求失败'} / ${error?.message || 'GM 请求失败'}`,
      );
    }
  }

  throw firstError || new Error('请求失败');
}

function extractGalleryIds(doc) {
  const ids = [];
  const seen = new Set();
  for (const anchor of doc.querySelectorAll('a[href]')) {
    const href = anchor.getAttribute('href') || '';
    let path = href;
    try {
      path = new URL(href, 'https://nhentai.net').pathname;
    } catch (error) {
      /* keep raw */
    }
    if (/\/download\/?$/.test(path)) continue;
    const match = /^\/g\/(\d+)(?:\/[^/]+)?\/?$/.exec(path);
    if (!match) continue;
    const id = Number(match[1]);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

async function fetchGalleryFromHtml(id) {
  const html = await fetchText(`https://nhentai.net/g/${id}/`);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return parseGalleryDocument(doc, id);
}

const nhentaiHydrationInFlight = new Map();

async function hydrateGalleryCandidate(gallery, options = {}) {
  const cacheKey = `nhentai:${gallery.id}`;
  const previousThumb = gallery.thumbUrl || '';
  const cached = readCachedDetail(cacheKey);
  if (cached && !options.force) {
    if (cached.needsRefresh) {
      scheduleDetailRefresh(cacheKey, () =>
        hydrateGalleryCandidate(gallery, { force: true }),
      );
    }
    cached.data.thumbUrl = preferStableThumb(previousThumb, cached.data.thumbUrl);
    return cached.data;
  }

  const inFlight = nhentaiHydrationInFlight.get(cacheKey);
  if (inFlight) return inFlight;

  const task = (async () => {
    // Retry the v2 endpoint before falling back to the HTML page. Search
    // result cards that fail this step are silently left without artist/group
    // tags, which used to surface as "未知作者" in 其他版本.
    for (let attempt = 0; attempt < 3; attempt++) {
      if (nhentaiRateLimitActive()) break;
      try {
        const full = normalizeGallery(
          await apiV2Get(`/api/v2/galleries/${gallery.id}`, {
            timeout: 20000,
          }),
        );
        if (full.englishTitle || full.japaneseTitle) {
          full.thumbUrl = preferStableThumb(previousThumb, full.thumbUrl);
          if (
            (full.artists || []).some(Boolean) ||
            (full.tags || []).some((tag) => tag.type === 'artist' || tag.type === 'group') ||
            attempt === 2
          ) {
            cacheDetail(cacheKey, full);
            return full;
          }
        }
      } catch (error) {
        /* retry, then fall back to the HTML page */
      }
      if (attempt < 2) await sleep(500 * (attempt + 1));
    }

    if (nhentaiRateLimitActive()) return null;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (nhentaiRateLimitActive()) return null;
      try {
        const fromHtml = await fetchGalleryFromHtml(gallery.id);
        if (fromHtml && (fromHtml.englishTitle || fromHtml.japaneseTitle)) {
          fromHtml.thumbUrl = preferStableThumb(previousThumb, fromHtml.thumbUrl);
          cacheDetail(cacheKey, fromHtml);
          return fromHtml;
        }
      } catch (error) {
        /* give up on this candidate */
      }
      if (attempt === 0) await sleep(600);
    }

    return null;
  })();

  nhentaiHydrationInFlight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    nhentaiHydrationInFlight.delete(cacheKey);
  }
}

/**
 * Fallback when /api/* is rejected (403). The normal search page is a
 * server-rendered document; parse its links, then parse each gallery page.
 */
async function searchGalleriesHtml(query, options = {}) {
  const {
    maxCandidates = 10,
    maxPages = 1,
    excludeId = 0,
    onProgress = () => {},
    isCancelled = () => false,
  } = options;

  const ids = [];
  const seen = new Set();
  for (let page = 1; page <= maxPages; page++) {
    if (isCancelled()) throw makeAbortError();
    const html = await fetchText(
      `https://nhentai.net/search?q=${encodeURIComponent(query)}&page=${page}`,
    );
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const pageIds = extractGalleryIds(doc);
    for (const id of pageIds) {
      if (id === excludeId || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    if (pageIds.length === 0) break;
    if (page < maxPages) await sleep(220);
  }

  const candidates = ids.slice(0, maxCandidates);
  if (!candidates.length) return [];

  const out = [];
  for (let index = 0; index < candidates.length; index++) {
    if (isCancelled()) throw makeAbortError();
    onProgress('搜索中（备用通道）…');
    try {
      const gallery = await fetchGalleryFromHtml(candidates[index]);
      if (gallery) out.push(gallery);
    } catch (error) {
      /* a single candidate can fail; keep going */
    }
    await sleep(180);
  }
  return out;
}

function classifyCandidate(current, candidate, seriesBase) {
  return classifyGalleryRelation(current, candidate, seriesBase);
}

const ARTIST_WORKS_CACHE_TTL = 10 * 60 * 1000;
const artistWorksCache = new Map();

function creatorTitleAffinity(current, candidate) {
  const parse = (value) => {
    const text = oneLine(value).normalize('NFKC').toLowerCase();
    return text.replace(/[\s\p{P}\p{S}]+/gu, '');
  };
  const looseJapanese = (value) =>
    parse(coreTitle(value)).replace(/[はがをにへでと]/gu, '');
  const gramScore = (a, b) => {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const shorter = Math.min(a.length, b.length);
    const longer = Math.max(a.length, b.length);
    if ((a.includes(b) || b.includes(a)) && shorter / longer >= 0.8)
      return shorter / longer;
    const grams = (text) => {
      const set = new Set();
      for (let i = 0; i + 3 <= text.length; i += 1) set.add(text.slice(i, i + 3));
      return set;
    };
    const ga = grams(a);
    const gb = grams(b);
    if (!ga.size || !gb.size) return 0;
    let common = 0;
    for (const gram of ga) if (gb.has(gram)) common += 1;
    return common / (ga.size + gb.size - common);
  };
  const english = Math.max(
    gramScore(parse(coreTitle(current.englishTitle)), parse(coreTitle(candidate.englishTitle))),
    gramScore(parse(coreTitle(current.title?.pretty || '')), parse(coreTitle(candidate.title?.pretty || ''))),
  );
  const japanese = gramScore(
    looseJapanese(current.japaneseTitle),
    looseJapanese(candidate.japaneseTitle),
  );
  let score = Math.max(english, japanese);
  const currentSeries = parseSeries(coreTitle(current.englishTitle || current.japaneseTitle)) ||
    parseSeries(coreTitle(current.japaneseTitle));
  const candidateSeries = parseSeries(coreTitle(candidate.englishTitle || candidate.japaneseTitle)) ||
    parseSeries(coreTitle(candidate.japaneseTitle));
  if (
    currentSeries?.base &&
    candidateSeries?.base &&
    normKey(currentSeries.base) === normKey(candidateSeries.base)
  )
    score += 0.15;
  if (sharesArtist(current, candidate)) score += 0.1;
  else if (sharesGroup(current, candidate)) score += 0.04;
  return Math.min(1, score);
}

function rankCreatorCandidates(current, rawList, limit, options = {}) {
  const scored = [];
  for (const raw of rawList || []) {
    try {
      const gallery = normalizeGallery(raw && raw.gallery ? raw.gallery : raw);
      if (!gallery.id) continue;
      if (String(gallery.id) === String(current.id)) continue;
      // Search-result rows often omit artist tags. Results from an artist
      // query still belong to the queried artist, so carry that identity over;
      // otherwise they fail sharesArtist() later and get dropped from the
      // same-author tier.
      if (options.inheritArtist && (current.artists || []).length) {
        if (!(gallery.artists || []).length) {
          gallery.artists = [...current.artists];
        }
      }
      scored.push({ gallery, score: creatorTitleAffinity(current, gallery) });
    } catch (error) {
      /* ignore malformed */
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.gallery);
}

async function fetchSameAuthorWorks(current, options = {}) {
  const {
    limit = 20,
    maxPages = 1,
    onProgress = () => {},
    isCancelled = () => false,
  } = options;
  if (!current) throw new Error('当前作品不存在');
  const artistTag = (current.tags || []).find(
    (tag) => tag && tag.type === 'artist' && (tag.slug || tag.name),
  );
  const artist = String(
    artistTag?.slug ||
      artistTag?.name ||
      (current.artists || []).find(Boolean) ||
      current.inferredCreator ||
      '',
  ).trim();
  if (!artist) {
    throw new Error('当前作品没有 artist 标签或可用的推断作者，无法加载同作者作品');
  }
  onProgress('搜索中…');
  const batch = await searchGalleries(`artist:"${artist}"`, {
    maxPages,
    maxItems: Math.max(30, limit * 3),
  });
  const out = [];
  const seen = new Set();
  for (const raw of batch) {
    if (out.length >= limit) break;
    if (isCancelled()) throw makeAbortError();
    let gallery;
    try {
      gallery = normalizeGallery(raw && raw.gallery ? raw.gallery : raw);
    } catch (error) {
      continue;
    }
    if (!gallery || !gallery.id) continue;
    if (String(gallery.id) === String(current.id)) continue;
    const key = String(gallery.id);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!nhentaiItemHasCreator(gallery)) {
      onProgress(`正在补全同作者作品 ${out.length + 1}/${limit}…`);
      gallery = await hydrateGalleryCandidate(gallery, { force: false });
      if (!gallery) continue;
      await new Promise((resolve) => setTimeout(resolve, 180));
    }
    if (sharesArtist(current, gallery) || sharesGroup(current, gallery)) {
      out.push(gallery);
    }
    if (nhentaiRateLimitActive()) break;
  }
  return out;
}

async function fetchArtistWorks(current, options = {}) {
  const {
    onProgress = () => {},
    isCancelled = () => false,
    deep = false,
  } = options;
  const tag = (current.tags || []).find((item) => item.type === 'artist');
  const artist = tag?.slug || tag?.name || (current.artists && current.artists[0]) || '';
  if (!artist) return [];
  const cacheKey = `${artist}:${deep ? 'deep' : 'normal'}`;
  const cached = artistWorksCache.get(cacheKey);
  if (cached && Date.now() - cached.at < ARTIST_WORKS_CACHE_TTL) {
    return cached.data.map((gallery) => ({ ...gallery }));
  }

  const titles = new Map();
  const ids = [];
  const seen = new Set();

  const artistPages = deep ? 4 : 1;
  for (let page = 1; page <= artistPages; page++) {
    if (isCancelled()) throw makeAbortError();
    onProgress('搜索中…');
    let doc;
    try {
      const html = await fetchText(
        `https://nhentai.net/artist/${encodeURIComponent(artist)}/?page=${page}`,
      );
      doc = new DOMParser().parseFromString(html, 'text/html');
    } catch (error) {
      break;
    }

    const pageIds = extractGalleryIds(doc);
    if (!pageIds.length) break;

    for (const card of doc.querySelectorAll('.gallery, .gallery-card')) {
      const anchor = card.querySelector('a[href*="/g/"]');
      const match = anchor && /\/g\/(\d+)/.exec(anchor.getAttribute('href') || '');
      if (!match) continue;
      const title = String(
        card.querySelector('.caption')?.textContent ||
          anchor.getAttribute('title') ||
          anchor.textContent ||
          '',
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (title) titles.set(Number(match[1]), title);
    }

    for (const id of pageIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    await sleep(160);
  }

  try {
    const works = await searchGalleriesV2(`artist:${artist}`, {
      maxPages: deep ? 8 : 2,
      maxItems: deep ? 220 : 60,
    });
    for (const raw of works) {
      try {
        const gallery = normalizeGallery(raw);
        if (!gallery.id || seen.has(gallery.id)) continue;
        seen.add(gallery.id);
        ids.push(gallery.id);
        if (gallery.englishTitle) {
          titles.set(gallery.id, gallery.englishTitle);
        }
      } catch (error) {
        /* skip */
      }
    }
  } catch (error) {
    /* keep HTML results if the API is unavailable */
  }
  if (!ids.length) return [];
  const score = (id) =>
    Math.max(
      titleSimilarity(current.englishTitle, titles.get(id) || ''),
      titleSimilarity(current.japaneseTitle, titles.get(id) || ''),
    );
  ids.sort((a, b) => score(b) - score(a));

  const titleMatchedIds = ids.filter((id) =>
    isHighRelevanceMatch(current, {
      englishTitle: titles.get(id) || '',
      japaneseTitle: '',
    }),
  );
  const picked = [
    ...new Set([
      ...titleMatchedIds,
      ...ids.slice(0, deep ? 24 : 10),
    ]),
  ].slice(0, deep ? 40 : 16);
  const out = await mapLimit(picked, 3, async (id) => {
    if (isCancelled()) throw makeAbortError();
    try {
      return ensureGalleryMetadata(
        normalizeGallery(
          await apiV2Get(`/api/v2/galleries/${id}`, { timeout: 15000 }),
        ),
        id,
      );
    } catch (error) {
      try {
        return await fetchGalleryFromHtml(id);
      } catch (htmlError) {
        return null;
      }
    }
  });
  const result = out.filter(Boolean);
  artistWorksCache.set(cacheKey, {
    at: Date.now(),
    data: result.map((gallery) => ({ ...gallery })),
  });
  while (artistWorksCache.size > 12) {
    artistWorksCache.delete(artistWorksCache.keys().next().value);
  }
  return result;
}

/**
 * Find other language versions and numbered entries of the same series.
 * Sources, in order: /related, exact Japanese title search, series-base search.
 * The search is heuristic; the UI labels the groups so the user can verify.
 */
const SCAN_JOB_TTL = 30 * 60 * 1000;
const SCAN_JOB_KEY = 'nhd-scan-jobs-v1';
// Bump whenever the search/classification semantics change. Old scan jobs must
// not be resumed: a Tampermonkey update can report the new GM_info version
// while the page is still running the previous code, so a job saved under the
// old query rules would otherwise be stamped with the new version.
const NHD_SEARCH_ALGO_REVISION = 'title-purify-search-19';
let activeNhentaiScanJob = null;

function scanJobVersion() {
  let base = 'dev';
  try {
    base =
      (typeof GM_info !== 'undefined' && GM_info?.script?.version) || 'dev';
  } catch (error) {
    /* ignore */
  }
  let classifierAlgo = '';
  try {
    if (typeof SCAN_CACHE_ALGO !== 'undefined' && SCAN_CACHE_ALGO) {
      classifierAlgo = String(SCAN_CACHE_ALGO);
    }
  } catch (error) {
    /* ignore */
  }
  return `${base}:${NHD_SEARCH_ALGO_REVISION}${classifierAlgo ? `:${classifierAlgo}` : ''}`;
}

function readScanJobMap() {
  try {
    if (typeof GM_getValue !== 'function') return {};
    const raw = GM_getValue(SCAN_JOB_KEY, '');
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && parsed.jobs ? parsed.jobs : {};
  } catch (error) {
    return {};
  }
}

function writeScanJobMap(jobs) {
  try {
    if (typeof GM_setValue !== 'function') return;
    GM_setValue(SCAN_JOB_KEY, JSON.stringify({ jobs }));
  } catch (error) {
    /* best effort */
  }
}

function scanJobKey(current, deep) {
  return `${current?.source || 'nhentai'}:${current?.id || 0}:${deep ? 'deep' : 'normal'}`;
}

function loadScanJob(current, deep) {
  const key = scanJobKey(current, deep);
  const jobs = readScanJobMap();
  const job = jobs[key];
  if (!job) return null;
  if (
    Date.now() - Number(job.at || 0) > SCAN_JOB_TTL ||
    job.version !== scanJobVersion()
  ) {
    delete jobs[key];
    writeScanJobMap(jobs);
    return null;
  }
  return job;
}

function saveScanJob(job) {
  if (!job || !job.key) return;
  job.at = Date.now();
  const jobs = readScanJobMap();
  jobs[job.key] = job;
  const keys = Object.keys(jobs);
  while (keys.length > 8) {
    delete jobs[keys.shift()];
  }
  writeScanJobMap(jobs);
}

function dropScanJob(key) {
  const jobs = readScanJobMap();
  if (!jobs[key]) return;
  delete jobs[key];
  writeScanJobMap(jobs);
}

function checkpointNhentaiScanJob() {
  if (activeNhentaiScanJob) saveScanJob(activeNhentaiScanJob);
}

function serializeScanCollected(collected) {
  return [...collected.entries()].map(([id, entry]) => ({
    id: String(id),
    source: entry.source,
    gallery: entry.gallery,
  }));
}

function restoreScanCollected(list) {
  const map = new Map();
  for (const entry of list || []) {
    if (!entry || !entry.gallery) continue;
    map.set(entry.gallery.id || entry.id, entry);
  }
  return map;
}

function candidateTitleFollowUpQueries(current, collected, seenQueries, limit) {
  const currentPurified = purifyGalleryTitle(current);
  const currentBases = new Set(
    [currentPurified.english.base, currentPurified.japanese.base]
      .map((base) => normKey(base))
      .filter(Boolean),
  );
  const currentAliasKeys = new Set(
    buildTitleSearchAliases(current).map((alias) =>
      normKey(normalizeNhentaiQueryText(alias.text, alias.script)),
    ),
  );
  const currentVolume =
    currentPurified.english.volume ?? currentPurified.japanese.volume ?? null;
  if (!currentBases.size) return [];
  const languageNames = (gallery) =>
    new Set(
      ((gallery && gallery.tags) || [])
        .filter((tag) => tag && tag.type === 'language' && tag.name)
        .map((tag) => String(tag.name).toLowerCase()),
    );
  const decorationText = (purified) =>
    `${purified.english.decorations.join(' ')} ${purified.japanese.decorations.join(' ')}`.toLowerCase();
  const sources = [];
  for (const entry of collected.values()) {
    const gallery = entry && entry.gallery;
    if (!gallery || String(gallery.id) === String(current.id)) continue;
    const currentBracketKeys = bracketCreatorKeys(current);
    const candidateBracketKeys = bracketCreatorKeys(gallery);
    const artistMatch =
      sharesArtist(current, gallery) || sharesGroup(current, gallery);
    const bracketMatch = currentBracketKeys.some((key) =>
      candidateBracketKeys.includes(key),
    );
    if (!artistMatch && !bracketMatch) continue;
    const purified = purifyGalleryTitle(gallery);
    const candidateBases = [
      purified.english.base,
      purified.japanese.base,
    ]
      .map((base) => normKey(base))
      .filter(Boolean);
    // Only versions of the same work/series: same base title, different
    // language/scan release. Same-author unrelated works must not leak in.
    if (!candidateBases.some((base) => currentBases.has(base))) continue;
    const languages = languageNames(gallery);
    const decorations = decorationText(purified);
    let score = artistMatch ? 2 : 0;
    if (bracketMatch) score += 1;
    // A version explicitly marked English/英訳 carries the translated English
    // title that the romanized current page is missing.
    if (
      languages.has('english') ||
      /english|英訳|英译|translated/.test(decorations)
    ) {
      score += 4;
    }
    sources.push({ gallery, purified, score });
  }
  sources.sort((a, b) => b.score - a.score);
  const cleanFollowUpAliasText = (value) => {
    let text = oneLine(value || '');
    for (let index = 0; index < 3; index += 1) {
      const next = text
        .replace(/^\([^)]{1,24}\)\s*/u, '')
        .replace(/^\[[^\]]{1,80}\]\s*/u, '')
        .replace(/\s*\([^)]{1,24}\)\s*$/u, '')
        .trim();
      if (next === text) break;
      text = next;
    }
    return text;
  };
  const aliases = [];
  const aliasKeys = new Set();
  for (const source of sources) {
    const creator =
      (source.purified.tagArtist || [])[0] ||
      (source.purified.tagGroup || [])[0] ||
      '';
    const fields = [
      { field: 'english', data: source.purified.english },
      { field: 'japanese', data: source.purified.japanese },
    ];
    for (const { field, data } of fields) {
      for (const alias of data.aliases || []) {
        if (alias.short) continue;
        if (!['latin', 'japanese', 'chinese', 'han'].includes(alias.script)) continue;
        const normalized = normalizeNhentaiQueryText(
          cleanFollowUpAliasText(alias.text),
          alias.script,
        );
        if (!normalized) continue;
        // A "1-3" / "1~3" range is a collection marker, not a useful title
        // alias; the fixed series/compilation queries already cover it.
        if (/\d{1,3}\s*[-~～〜–—]\s*\d{1,3}/u.test(normalized)) continue;
        const base = stripNhentaiVolumeSuffix(normalized) || normalized;
        if (
          currentAliasKeys.has(normKey(normalized)) ||
          currentAliasKeys.has(normKey(base))
        ) {
          continue;
        }
        // One primary query per distinct alias. Same-language volume/punctuation
        // forms are fallbacks, so they do not consume the shared quota unless
        // the primary query returns nothing.
        const primary = base;
        const fallbackTexts = [];
        const addFallback = (value) => {
          const text = cleanSearchTerm(value);
          if (!text || text === primary) return;
          if (currentAliasKeys.has(normKey(text))) return;
          if (!fallbackTexts.includes(text)) fallbackTexts.push(text);
        };
        addFallback(normalized);
        if (currentVolume != null) addFallback(`${base} ${currentVolume}`);
        if (data.volume != null && data.volume !== currentVolume) {
          addFallback(`${base} ${data.volume}`);
        }
        if (creator) {
          fallbackTexts.push(
            `artist:"${String(creator).replace(/"/g, '')}" ${base}`,
          );
        }
        const key = `${alias.script}:${normKey(primary)}`;
        if (aliasKeys.has(key)) continue;
        aliasKeys.add(key);
        aliases.push({
          primary,
          fallbackTexts,
          script: alias.script,
          field,
          score: source.score,
        });
      }
    }
  }
  aliases.sort((left, right) => right.score - left.score);
  const selected = [];
  const selectedKeys = new Set();
  const take = (candidate) => {
    if (!candidate || selected.length >= limit) return;
    const key = candidate.primary.toLowerCase();
    if (selectedKeys.has(key) || seenQueries.has(key)) return;
    selectedKeys.add(key);
    selected.push(candidate);
  };
  // Reserve one slot per script before filling the rest, so an English alias
  // cannot consume all four follow-ups and hide the Chinese/Japanese version.
  for (const script of ['latin', 'chinese', 'han', 'japanese']) {
    take(aliases.find((candidate) => candidate.script === script));
  }
  for (const candidate of aliases) {
    if (selected.length >= limit) break;
    take(candidate);
  }
  const out = [];
  for (const candidate of selected) {
    const fallbackQueries = [];
    for (const text of candidate.fallbackTexts) {
      const key = text.toLowerCase();
      if (seenQueries.has(key)) continue;
      if (fallbackQueries.some((item) => item.query.toLowerCase() === key)) {
        continue;
      }
      fallbackQueries.push({
        query: text,
        label: `候选别名回查·${candidate.script}·${candidate.field}·fallback`,
        kind: 'followup',
        maxPages: 1,
      });
    }
    out.push({
      query: candidate.primary,
      label: `候选别名回查·${candidate.script}·${candidate.field}·primary`,
      kind: 'followup',
      maxPages: 1,
      ...(fallbackQueries.length ? { fallbackQueries } : {}),
    });
  }
  return out;
}

async function discoverVariants(current, options = {}) {
  const {
    onProgress = () => {},
    onPartial = null,
    isCancelled = () => false,
    deep = false,
    searchOnly = false,
    fresh = false,
  } = options;
  const jobKey = searchOnly ? '' : scanJobKey(current, deep);
  let job = !fresh && jobKey ? loadScanJob(current, deep) : null;
  const resumed = !!job;
  if (!job) {
    job = {
      key: jobKey,
      at: Date.now(),
      version: scanJobVersion(),
      deep,
      phase: 'related',
      queryIndex: 0,
      relatedDone: false,
      artistDone: false,
      hydratedIds: [],
      collected: [],
      usedHtmlFallback: false,
    };
  }
  activeNhentaiScanJob = jobKey ? job : null;
  const collected = restoreScanCollected(job.collected);
  const hydratedIds = new Set((job.hydratedIds || []).map(String));
  const errors = [];
  const queryStats = [];
  let apiBlocked = false;
  let usedHtmlFallback = !!job.usedHtmlFallback;
  if (fresh) {
    onProgress('搜索中…');
  } else if (resumed) {
    onProgress('搜索中…');
  }

  const addAll = (rawList, source) => {
    for (const raw of rawList || []) {
      try {
        const gallery = normalizeGallery(raw && raw.gallery ? raw.gallery : raw);
        if (!gallery.id) continue;
        if (source === 'group') gallery.groupQuery = true;
        const previous = collected.get(gallery.id);
        if (!previous) {
          collected.set(gallery.id, { gallery, source });
        } else if (previous.source === 'related' && source !== 'related') {
          // The related endpoint often returns the same uploads as searches;
          // a search hit must keep its normal hydration/classification path.
          previous.source = source;
        }
      } catch (error) {
        /* skip malformed result */
      }
    }
  };

  const persistJob = (phase = job.phase) => {
    if (!jobKey) return;
    job.phase = phase;
    job.collected = serializeScanCollected(collected);
    job.hydratedIds = [...hydratedIds];
    job.usedHtmlFallback = usedHtmlFallback;
    saveScanJob(job);
  };

  if (!searchOnly && options.includeRelated) {
    if (job.relatedDone) {
      onProgress('关联作品已缓存，跳过…');
    } else {
      onProgress('搜索中…');
      try {
        addAll(await getRelated(current.id), 'related');
        job.relatedDone = true;
      } catch (error) {
        errors.push(`关联作品：${error.message}`);
        if (/\b403\b/.test(error.message)) apiBlocked = true;
      }
      persistJob('queries');
    }
    if (isCancelled()) throw makeAbortError();
  }

  const queries = [];
  const artistName = current.artists[0];
  const seriesSource =
    parseSeries(coreTitle(current.englishTitle)) ||
    parseSeries(coreTitle(current.title.pretty)) ||
    parseSeries(coreTitle(current.japaneseTitle));
  const seriesBase = seriesSource ? seriesSource.base : '';

  // The series base is much more precise than the numbered title. In
  // particular "隣人は有名配信者5人目" makes nhentai return 1000+ token-OR
  // matches, while "隣人は有名配信者" returns the actual series.
  if (seriesBase) {
    queries.push({
      query: normalizeNhentaiQueryText(seriesBase, detectTitleScript(seriesBase)),
      label: `英文系列基础名 “${seriesBase}”`,
    });
  }
  const japaneseSeriesSource = parseSeries(coreTitle(current.japaneseTitle));
  const japaneseSeriesBase = japaneseSeriesSource?.base || '';
  if (
    japaneseSeriesBase &&
    normKey(japaneseSeriesBase) !== normKey(seriesBase)
  ) {
    queries.push({
      query: normalizeNhentaiQueryText(
        japaneseSeriesBase,
        detectTitleScript(japaneseSeriesBase),
      ),
      label: `日文系列基础名 “${japaneseSeriesBase}”`,
    });
  }
  const artistTagsForQuery = (current.tags || []).filter(
    (tag) => tag && tag.type === 'artist' && (tag.slug || tag.name),
  );
  const groupTagForQuery = (current.tags || []).find(
    (tag) => tag && tag.type === 'group' && (tag.slug || tag.name),
  );
  const groupQueryValue = String(
    groupTagForQuery?.slug || groupTagForQuery?.name || '',
  )
    .trim()
    .replace(/"/g, '');
  const bracketKeysForCreator = bracketCreatorKeys(current);
  const artistQueryValues = artistTagsForQuery
    .map((tag) => String(tag.slug || tag.name || '').trim().replace(/"/g, ''))
    .filter(Boolean);
  const bracketMatchedArtistValue = artistQueryValues.find((value) =>
    bracketKeysForCreator.includes(normKey(value)),
  );
  const preferredArtistValue =
    bracketMatchedArtistValue || artistQueryValues[0] || '';
  // When several artists share one circle, the group is the more stable
  // creator key; the bracket-matched/first artist becomes the fallback.
  const useGroupCreator =
    !!groupQueryValue && artistQueryValues.length > 1;
  const creatorPrimary = useGroupCreator
    ? { kind: 'group', value: groupQueryValue }
    : preferredArtistValue
      ? { kind: 'artist', value: preferredArtistValue }
      : groupQueryValue
        ? { kind: 'group', value: groupQueryValue }
        : null;
  const creatorFallback = useGroupCreator
    ? preferredArtistValue
      ? { kind: 'artist', value: preferredArtistValue }
      : null
    : creatorPrimary && creatorPrimary.kind === 'artist' && groupQueryValue
      ? { kind: 'group', value: groupQueryValue }
      : null;
  const combinedKeywords = [];
  const addCombinedKeyword = (value) => {
    const keyword = stripNhentaiVolumeSuffix(
      normalizeNhentaiQueryText(value, detectTitleScript(value)),
    );
    if (!keyword || keyword.length < 2) return;
    if (combinedKeywords.some((item) => normKey(item) === normKey(keyword))) return;
    combinedKeywords.push(keyword);
  };
  addCombinedKeyword(seriesBase);
  addCombinedKeyword(searchTitleBase(current.japaneseTitle));
  addCombinedKeyword(coreTitle(current.englishTitle));
  addCombinedKeyword(coreTitle(current.japaneseTitle));
  if (creatorPrimary && combinedKeywords.length) {
    for (const keyword of combinedKeywords.slice(0, 4)) {
      const item = {
        query: `${creatorPrimary.kind}:"${creatorPrimary.value}" ${keyword}`,
        label: `${creatorPrimary.kind === 'group' ? '社团' : '作者'}+标题（${creatorPrimary.value} / ${keyword}）`,
        kind: creatorPrimary.kind,
      };
      if (creatorFallback) {
        item.fallbackQuery = `${creatorFallback.kind}:"${creatorFallback.value}" ${keyword}`;
        item.fallbackLabel = `${creatorFallback.kind === 'group' ? '社团' : '作者'}+标题（回退：${creatorFallback.value} / ${keyword}）`;
      }
      queries.push(item);
    }
  }
  // No artist/group tags: the leading title bracket is the only creator hint.
  // Use it only as a low-confidence discovery query; such candidates will be
  // kept in "可能感兴趣", never promoted to sameAuthor/series/translation.
  if (!creatorPrimary && combinedKeywords.length) {
    const purifiedForHints = purifyGalleryTitle(current);
    const weakHints = [];
    const rejectedBracket = /^(?:C\d{2,3}|FF\d+|DL版|Digital|Chinese|中国翻訳|英訳|無修正|Uncensored|Soushuuhen|総集編|合本|Incomplete|missing pages?|汉化|漢化|翻译|翻譯|translation|translated)$/iu;
    for (const field of [purifiedForHints.japanese, purifiedForHints.english]) {
      for (const segment of field.segments || []) {
        if (
          !['bracketCreator', 'bracketGroup', 'bracketPrefix', 'bracketHint'].includes(
            segment.role,
          )
        ) {
          continue;
        }
        const value = cleanSearchTerm(segment.text);
        if (!value || value.length > 60 || rejectedBracket.test(value)) continue;
        const kind =
          segment.role === 'bracketPrefix' || segment.role === 'bracketGroup'
            ? 'group'
            : 'artist';
        if (weakHints.some((hint) => hint.kind === kind && hint.value === value)) {
          continue;
        }
        weakHints.push({ kind, value });
      }
    }
    for (const hint of weakHints.slice(0, 2)) {
      queries.push({
        query: `${hint.kind}:"${hint.value}" ${combinedKeywords[0]}`,
        label: `弱线索·括号${hint.kind === 'group' ? '社团' : '作者'}（${hint.value}）`,
        kind: 'weak',
        maxPages: 1,
      });
    }
  }

  // Purified title aliases: script-aware, bracket-free, volume-aware. This is
  // the only place raw title text should become a search query.
  const titleAliases =
    typeof buildTitleSearchAliases === 'function'
      ? buildTitleSearchAliases(current)
      : [];
  const aliasQueryKeys = new Set(queries.map((item) => item.query));
  let aliasQueryCount = 0;
  for (const alias of titleAliases) {
    if (aliasQueryCount >= 8) break;
    if (!['latin', 'japanese', 'chinese', 'han'].includes(alias.script)) continue;
    const short = isShortTitle(alias.text, alias.script);
    const queryText = normalizeNhentaiQueryText(alias.text, alias.script);
    if (!queryText) continue;
    if (short) {
      // A short Latin/Japanese/Chinese fragment alone floods nhentai. Keep it
      // only when a validated artist/group tag can narrow the query.
      let narrowed = '';
      if (creatorPrimary) {
        narrowed = `${creatorPrimary.kind}:"${creatorPrimary.value}" ${queryText}`;
      } else if (creatorFallback) {
        narrowed = `${creatorFallback.kind}:"${creatorFallback.value}" ${queryText}`;
      }
      if (!narrowed || aliasQueryKeys.has(narrowed)) continue;
      aliasQueryKeys.add(narrowed);
      queries.push({
        query: narrowed,
        label: `短标题+标签（${alias.kind}）`,
        kind: creatorPrimary ? creatorPrimary.kind : 'artist',
        maxPages: 1,
      });
      aliasQueryCount += 1;
      continue;
    }
    const query = queryText;
    if (aliasQueryKeys.has(query)) continue;
    aliasQueryKeys.add(query);
    const fallbackQuery =
      alias.kind === 'core' &&
      alias.volume != null &&
      ['japanese', 'chinese', 'han'].includes(alias.script)
        ? stripNhentaiVolumeSuffix(queryText)
        : '';
    queries.push({
      query,
      label: `提纯标题·${alias.script}·${alias.kind}`,
      maxPages: 1,
      ...(fallbackQuery && fallbackQuery !== query
        ? {
            fallbackQuery,
            fallbackLabel: `提纯标题·${alias.script}·base（回退）`,
          }
        : {}),
    });
    aliasQueryCount += 1;
  }

  // Compilations/complete editions often hide the original works behind a
  // longer title ("…総集編"); search the stripped title too so those works can
  // be collected. Only triggers when a compilation suffix is present.
  for (const [title, label] of [
    [current.japaneseTitle, '日文'],
    [current.englishTitle, '英文'],
    [current.title?.pretty, '标题'],
  ]) {
    const stripped = stripCompilationSuffix(title);
    if (!stripped) continue;
    const queryText = normalizeNhentaiQueryText(
      stripped,
      detectTitleScript(stripped),
    );
    if (queries.some((entry) => entry.query === queryText)) continue;
    queries.push({
      query: queryText,
      label: `合集去后缀（${label}：${stripped}）`,
      maxPages: 1,
    });
  }

  // Legacy broad title queries (prefixes, raw variants, guessed creators,
  // author/group catalogues) were removed: only purified title aliases,
  // validated artist+keyword queries, series base and compilation-stripped
  // titles may enter the candidate pool.

  let lastPublish = 0;
  const publish = () => {
    if (typeof onPartial !== 'function' || !collected.size) return;
    const now = Date.now();
    if (now - lastPublish < 250) return;
    lastPublish = now;
    onPartial(buildNhentaiResult(current, collected, seriesBase));
  };
  const seenQueries = new Set();
  const targetCandidates = deep ? 50 : 40;
  const scanStartedAt = Date.now();
  const searchBudgetMs = deep ? 45000 : 20000;
  let rateLimited = false;
  let quotaLimited = false;
  let rateLimitNoticeAdded = false;
  let queryStart = 0;
  let followUpCount = 0;
  const MAX_TITLE_FOLLOW_UPS = 4;
  if (resumed) {
    if (job.phase === 'queries') {
      queryStart = Math.min(Number(job.queryIndex) || 0, queries.length);
    } else if (['artist', 'hydrate', 'second'].includes(job.phase)) {
      queryStart = queries.length;
    }
  }
  for (let qi = queryStart; qi < queries.length; qi += 1) {
    const item = queries[qi];
    const key = item.query.toLowerCase();
    if (seenQueries.has(key)) {
      job.queryIndex = qi + 1;
      persistJob('queries');
      continue;
    }
    seenQueries.add(key);
    if (isCancelled()) throw makeAbortError();
    onProgress('搜索中…');
    const maxPages = item.maxPages || (deep ? 3 : 2);
    const runQuery = () =>
      searchGalleries(item.query, { maxPages, maxItems: deep ? 120 : 80 });
    try {
      const batch = await runQuery();
      // If the current gallery has a validated creator, reject search results
      // that share neither that creator nor its title signature. This keeps
      // nhentai's fuzzy matches from flooding titleOnly/hydration.
      const currentTagArtistKeys = new Set(
        (current.tags || [])
          .filter((tag) => tag && tag.type === 'artist' && (tag.name || tag.slug))
          .map((tag) => normKey(tag.name || tag.slug)),
      );
      const currentTagGroupKeys = new Set(
        (current.tags || [])
          .filter((tag) => tag && tag.type === 'group' && (tag.name || tag.slug))
          .map((tag) => normKey(tag.name || tag.slug)),
      );
      const currentBracketKeys = bracketCreatorKeys(current);
      const hasValidatedCreator =
        currentTagArtistKeys.size > 0 ||
        currentTagGroupKeys.size > 0 ||
        (current.artists || []).some(Boolean);
      const acceptsGallery = (gallery) => {
        if (!hasValidatedCreator) return true;
        if (!gallery) return false;
        if (sharesArtist(current, gallery) || sharesGroup(current, gallery)) {
          return true;
        }
        const candidateBracketKeys = bracketCreatorKeys(gallery);
        if (
          currentBracketKeys.some((key) => candidateBracketKeys.includes(key))
        ) {
          return true;
        }
        // A lightweight row may not carry creator tags yet. Keep it for
        // hydration instead of dropping a possibly genuine cross-language
        // version before its details are known; the final pass re-checks it.
        return !nhentaiItemHasCreator(gallery);
      };
      const acceptsSearchResult = (raw) => {
        let gallery;
        try {
          gallery = normalizeGallery(raw && raw.gallery ? raw.gallery : raw);
        } catch (error) {
          return false;
        }
        return acceptsGallery(gallery);
      };
      const filteredBatch = batch.filter(acceptsSearchResult);
      const acceptedIds = filteredBatch
        .map((gallery) => (gallery && gallery.id != null ? String(gallery.id) : ''))
        .filter(Boolean)
        .slice(0, 50);
      if (item.kind === 'group') {
        addAll(
          rankCreatorCandidates(current, filteredBatch, deep ? 30 : 20),
          'group',
        );
      } else if (item.kind === 'artist') {
        // Artist rows may omit tags; rank/inherit first, then enforce the same
        // admission rule so unrelated rows cannot bypass it.
        const ranked = rankCreatorCandidates(current, batch, deep ? 30 : 20, {
          inheritArtist: true,
        }).filter(acceptsGallery);
        addAll(ranked, 'artist');
      } else if (item.kind === 'weak') {
        addAll(filteredBatch, 'weak');
      } else {
        addAll(filteredBatch, 'search');
      }
      if (typeof nhdDebugLog === 'function') {
        nhdDebugLog('nh-query', {
          label: item.label,
          query: item.query,
          kind: item.kind || 'search',
          got: batch.length,
          accepted: filteredBatch.length,
          collected: collected.size,
        });
      }
      queryStats.push({
        label: item.label,
        query: item.query,
        kind: item.kind || 'search',
        got: batch.length,
        accepted: filteredBatch.length,
        broad: batch.length > 30,
        collected: collected.size,
        acceptedIds,
      });
      if (queryStats.length > 200) queryStats.shift();
      if (!rateLimited && item.fallbackQuery && batch.length === 0) {
        const fallbackKey = String(item.fallbackQuery).toLowerCase();
        const alreadyQueued = queries.some(
          (query) => String(query.query || '').toLowerCase() === fallbackKey,
        );
        if (!seenQueries.has(fallbackKey) && !alreadyQueued) {
          queries.splice(qi + 1, 0, {
            query: item.fallbackQuery,
            label: item.fallbackLabel || '标题查询回退',
            maxPages: 1,
          });
        }
      }
      if (
        !rateLimited &&
        batch.length === 0 &&
        Array.isArray(item.fallbackQueries) &&
        item.fallbackQueries.length
      ) {
        const [nextFallback, ...restFallbacks] = item.fallbackQueries;
        const fallbackKey = String(nextFallback.query || '').toLowerCase();
        const alreadyQueued = queries.some(
          (query) => String(query.query || '').toLowerCase() === fallbackKey,
        );
        if (!seenQueries.has(fallbackKey) && !alreadyQueued) {
          queries.splice(qi + 1, 0, {
            ...nextFallback,
            fallbackQueries: restFallbacks,
          });
        }
      }
      if (!rateLimited && followUpCount < MAX_TITLE_FOLLOW_UPS) {
        // One version may only be reachable through another version's title:
        // e.g. 646471 carries the translated English title while 658838 keeps
        // the same translated title but a different Japanese title form.
        const queuedKeys = new Set(
          queries.map((query) => String(query.query || '').toLowerCase()),
        );
        const followUps = candidateTitleFollowUpQueries(
          current,
          collected,
          new Set([...seenQueries, ...queuedKeys]),
          MAX_TITLE_FOLLOW_UPS - followUpCount,
        );
        for (const followUp of followUps) {
          // Fixed queries must all run before follow-ups: append instead of
          // splicing ahead, otherwise a broad early query can consume the
          // candidate budget and skip artist/core queries entirely.
          queries.push(followUp);
          followUpCount += 1;
        }
      }
    } catch (error) {
      const message = error?.message || String(error);
      const isRateLimit = /\b(?:429|403)\b/.test(message);
      if (error?.status === 429 || /\b429\b/.test(message)) quotaLimited = true;
      if (isRateLimit) {
        apiBlocked = true;
        rateLimited = true;
        if (!rateLimitNoticeAdded) {
          rateLimitNoticeAdded = true;
          errors.push('nhentai 请求过于频繁，部分结果未获取，请稍后重试。');
        }
        onProgress('nhentai 限流：暂停后续请求，先保留已有结果…');
      } else {
        errors.push(`${item.label}：${message}`);
      }
    }
    job.queryIndex = rateLimited ? qi : qi + 1;
    persistJob('queries');
    publish();
    if (rateLimited) break;
    const hasPendingFixedQuery = queries.slice(qi + 1).some(
      (query) =>
        query.kind !== 'followup' &&
        !seenQueries.has(String(query.query || '').toLowerCase()),
    );
    if (Date.now() - scanStartedAt >= searchBudgetMs && !hasPendingFixedQuery) {
      onProgress('搜索时间预算已用完，优先补全已有候选…');
      break;
    }
    let relevantHits = 0;
    for (const entry of collected.values()) {
      const countedGallery = entry && entry.gallery ? entry.gallery : entry;
      if (!countedGallery) continue;
      if (
        entry &&
        (entry.source === 'related' ||
          entry.source === 'artist' ||
          entry.source === 'group')
      )
        continue;
      try {
        const countedKind = classifyCandidate(current, countedGallery, seriesBase);
        if (countedKind === 'series' || countedKind === 'translation') relevantHits += 1;
      } catch (error) {
        /* ignore */
      }
    }
    if (relevantHits >= targetCandidates) {
      const pendingFixedQuery = queries
        .slice(qi + 1)
        .some(
          (query) =>
            query.kind !== 'followup' &&
            !seenQueries.has(String(query.query || '').toLowerCase()),
        );
      const pendingFollowUp = queries
        .slice(qi + 1)
        .some(
          (query) =>
            query.kind === 'followup' &&
            !seenQueries.has(String(query.query || '').toLowerCase()),
        );
      if (!pendingFixedQuery && !pendingFollowUp) break;
    }
    if (qi < queries.length - 1) await sleep(260);
  }

  dropUnrelatedCollected(current, collected);

  // A 429 means nhentai is refusing the rest of this burst. Return the partial
  // candidates immediately instead of spending a long time retrying every
  // hydration/HTML request; the UI can show what was already found.
  if (quotaLimited || nhentaiRateLimitActive()) {
    persistJob('queries');
    const partialResult = buildNhentaiResult(current, collected, seriesBase);
    partialResult.queryStats = queryStats.slice();
    return {
      ...partialResult,
      errors: errors.length ? errors : ['nhentai 请求过于频繁，部分结果未获取，请稍后重试。'],
      usedHtmlFallback: false,
      rateLimited: true,
    };
  }

  // Same artist + similar base title (including "1-3" compilations) is more
  // reliable than title search alone, especially for Japanese-only entries.
  // Normal scans intentionally skip the full artist crawl so the first result
  // stays fast; the user can press "深度扫描" to load same-author extras.
  if (!searchOnly && deep && !job.artistDone && options.includeArtistWorks) {
    job.phase = 'artist';
    persistJob('artist');
    try {
      onProgress('搜索中…');
      addAll(
        await fetchArtistWorks(current, { onProgress, isCancelled, deep }),
        'artist',
      );
      job.artistDone = true;
    } catch (error) {
      if (isAbortError(error)) throw error;
      errors.push(`同作者作品：${error.message}`);
    }
    publish();
  }
  persistJob('hydrate');

  // Cloudflare sometimes rejects /api/* with 403 while normal search and
  // gallery documents still load. Fall back to parsing those documents.
  if (!quotaLimited && (apiBlocked || collected.size === 0) && queries.length) {
    onProgress('搜索中（备用通道）…');
    for (const item of queries) {
      if (isCancelled()) throw makeAbortError();
      onProgress('搜索中（备用通道）…');
      try {
        const before = collected.size;
        addAll(
          await searchGalleriesHtml(item.query, {
            maxCandidates: deep ? 40 : 20,
            maxPages: deep ? 4 : 3,
            excludeId: current.id,
            onProgress,
            isCancelled,
          }),
          'html',
        );
        if (collected.size > before) usedHtmlFallback = true;
      } catch (error) {
        errors.push(`${item.label}（网页备用）：${error.message}`);
      }
      publish();
      await sleep(220);
    }
  }

  if (isCancelled()) throw makeAbortError();

  // HTML fallback / opt-in artist crawl can add rows after the first pass.
  // Filter again BEFORE hydration so only evidence-backed candidates spend
  // detail requests.
  dropUnrelatedCollected(current, collected);

  // v2 search/related often return lightweight objects (id + page count only).
  // Fetch the full gallery for those, otherwise titles/artists/covers are lost.
  const hydrateScore = (gallery) => {
    let score = 0;
    try {
      const kind = classifyCandidate(current, gallery, seriesBase);
      if (kind === 'translation') score += 200;
      else if (kind === 'series') score += 100;
    } catch (error) {
      /* ignore */
    }
    if (gallery.groupQuery) score += 30;
    if (isHighRelevanceMatch(current, gallery)) score += 20;
    return score;
  };
  const pendingAll = [...collected.values()]
    .filter((entry) => {
      const gallery = entry.gallery;
      if (!gallery.id) return false;
      // nhentai /related recommendations stay lightweight: they are shown in
      // the dedicated nhentai-related section and must not cost detail calls.
      if (entry.source === 'related') return false;
      if (hydratedIds.has(String(gallery.id))) return false;
      const hasArtist =
        (gallery.artists || []).some(Boolean) ||
        (gallery.tags || []).some((tag) => tag.type === 'artist');
      // Candidates that only have a guessed/known artist but no detail tags
      // still need hydration; otherwise they render as "标签待补全" forever.
      if (!hasArtist || candidateNeedsDetails(gallery)) return true;
      return (
        isHighRelevanceMatch(current, gallery) &&
        !(gallery.pageUrls || []).length
      );
    })
    .sort((a, b) => hydrateScore(b.gallery) - hydrateScore(a.gallery));
  const priorityPending = pendingAll
    .filter(
      (entry) =>
        hydrateScore(entry.gallery) >= 100 ||
        isHighRelevanceMatch(current, entry.gallery),
    )
    .slice(0, deep ? 60 : 36);
  const secondaryPending = pendingAll
    .filter((entry) => !priorityPending.includes(entry))
    .slice(0, deep ? 30 : 14);
  let hydrated = 0;
  const totalToHydrate = priorityPending.length + secondaryPending.length;
  const hydrateEntries = async (entries) => {
    await mapLimit(entries, 3, async (entry) => {
      const gallery = entry.gallery;
      if (isCancelled()) throw makeAbortError();
      hydrated += 1;
      onProgress(`正在补全作品信息 ${hydrated}/${totalToHydrate}…`);
      const full = await hydrateGalleryCandidate(gallery);
      if (full) {
        if (entry.source === 'group') full.groupQuery = true;
        collected.set(full.id, { ...entry, gallery: full });
        hydratedIds.add(String(full.id));
        persistJob('hydrate');
        publish();
      } else if (!gallery.englishTitle && !gallery.japaneseTitle) {
        // Never render "gallery-123456 / 未知作者" placeholder cards.
        collected.delete(gallery.id);
      }
    });
  };

  // Core versions first; low-relevance cards use the title-creator fallback and
  // are hydrated in a later scan/deep scan instead of blocking the first result.
  await hydrateEntries(priorityPending);
  if (
    secondaryPending.length &&
    Date.now() - scanStartedAt < (deep ? 80000 : 30000)
  ) {
    await hydrateEntries(secondaryPending);
  }

  persistJob('second');

  // Translation cards are the most visible ones, but lightweight search
  // results can lose title/artist hydration after a transient 429. Give any
  // still-unhydrated translation a dedicated second pass before building the
  // sections, otherwise it renders with "未知作者" even though nhentai has
  // the artist/group tags.
  const missingTranslationDetails = [...collected.values()].filter((entry) => {
    const gallery = entry.gallery;
    if (!gallery || !gallery.id) return false;
    const hasCreator =
      (gallery.artists || []).some(Boolean) ||
      (gallery.tags || []).some(
        (tag) => tag.type === 'artist' || tag.type === 'group',
      );
    if (hasCreator) return false;
    try {
      return classifyCandidate(current, gallery, seriesBase) === 'translation';
    } catch (error) {
      return false;
    }
  });
  if (missingTranslationDetails.length) {
    let retried = 0;
    onProgress(
      `正在补全其他版本信息 0/${missingTranslationDetails.length}…`,
    );
    await mapLimit(missingTranslationDetails, 2, async (entry) => {
      if (isCancelled()) throw makeAbortError();
      retried++;
      onProgress(
        `正在补全其他版本信息 ${retried}/${missingTranslationDetails.length}…`,
      );
      const full = await hydrateGalleryCandidate(entry.gallery, { force: true });
      if (full) {
        if (entry.source === 'group') full.groupQuery = true;
        collected.set(full.id, { ...entry, gallery: full });
        publish();
      }
    });
    const unresolved = [...collected.values()].filter((entry) => {
      const gallery = entry.gallery;
      if (!gallery || !gallery.id) return false;
      const hasCreator =
        (gallery.artists || []).some(Boolean) ||
        (gallery.tags || []).some(
          (tag) => tag.type === 'artist' || tag.type === 'group',
        );
      if (hasCreator) return false;
      try {
        return classifyCandidate(current, gallery, seriesBase) === 'translation';
      } catch (error) {
        return false;
      }
    }).length;
    if (unresolved) {
      errors.push(`${unresolved} 个其他版本详情未补全`);
    }
  }



  if (!isCancelled() && jobKey) {
    dropScanJob(jobKey);
    activeNhentaiScanJob = null;
  } else if (jobKey) {
    persistJob(job.phase);
  }

  dropUnrelatedCollected(current, collected);
  const result = buildNhentaiResult(current, collected, seriesBase);
  result.queryStats = queryStats.slice();
  if (typeof nhdDebugLog === 'function') {
    nhdDebugLog('nh-buckets', {
      collected: collected.size,
      translations: (result.translations || []).length,
      series: (result.series || []).length,
      related: (result.related || []).length,
      sameAuthor: (result.sameAuthor || []).length,
      lowRelated: (result.lowRelated || []).length,
      titleOnly: (result.titleOnly || []).length,
      keywordIds: (result.series || [])
        .concat(result.lowRelated || [])
        .map((gallery) => String(gallery.id))
        .slice(0, 40),
    });
  }
  const hasResults =
    result.translations.length + result.series.length + result.related.length > 0;
  return {
    ...result,
    // If the HTML fallback found results, do not scare the user with the API
    // 403 that triggered it. Keep rate-limit warnings because they mean the
    // current result list may be incomplete.
    errors: hasResults && (!rateLimited || usedHtmlFallback) ? [] : errors,
    usedHtmlFallback,
    rateLimited,
  };
}

function compactTitleText(value) {
  return oneLine(String(value || ''))
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();
}

function bracketCreatorKeys(gallery) {
  if (!gallery) return [];
  const keys = new Set();
  const addKey = (value) => {
    const key = normKey(value || '');
    if (charLength(key) >= 3) keys.add(key);
  };
  for (const title of [
    gallery.englishTitle,
    gallery.japaneseTitle,
    gallery.title?.pretty,
  ].filter(Boolean)) {
    const pair = titleBracketPair(title);
    if (pair?.group) addKey(pair.group);
    if (pair?.artist) addKey(pair.artist);
    addKey(titleCreatorName(title, '', ''));
  }
  return [...keys];
}

function seriesPartNumberOf(gallery) {
  if (!gallery) return null;
  const titles = [
    gallery.japaneseTitle,
    gallery.englishTitle,
    gallery.title?.pretty,
  ].filter(Boolean);
  for (const title of titles) {
    const core = coreTitle(title);
    if (!core) continue;
    const parsed = parseSeries(core);
    if (parsed && Number.isFinite(Number(parsed.index))) return Number(parsed.index);
  }
  for (const title of titles) {
    const stripped = oneLine(
      String(title)
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/[（(][^）)]*[）)]/g, ' '),
    );
    const match = /(?:^|[\s\-–—_~〜:：・])(\d{1,3})\s*$/u.exec(stripped);
    if (match) return Number(match[1]);
  }
  return null;
}

function nhentaiItemHasCreator(gallery) {
  if (!gallery) return false;
  if ((gallery.artists || []).some(Boolean)) return true;
  return (gallery.tags || []).some(
    (tag) => tag && (tag.type === 'artist' || tag.type === 'group') && (tag.name || tag.slug),
  );
}

/**
 * The current gallery may have no artist tag while a related upload of the same
 * work names the creator in its title bracket and carries a proper artist tag.
 * Use that pair as evidence to infer the site's artist tag for the current work
 * (e.g. むら茶木 -> murasaki) without overwriting the real artists array.
 */
function inferNhentaiCreator(current, currentBracketKeys, collected) {
  if (!current || !currentBracketKeys || !currentBracketKeys.length) return null;
  if (nhentaiItemHasCreator(current)) return null;
  const counts = new Map();
  for (const entry of collected.values()) {
    const gallery = entry && entry.gallery;
    if (!gallery || String(gallery.id) === String(current.id)) continue;
    const keys = bracketCreatorKeys(gallery);
    if (!currentBracketKeys.some((key) => keys.includes(key))) continue;
    const names = new Set();
    for (const name of gallery.artists || []) if (name) names.add(String(name));
    for (const tag of gallery.tags || []) {
      if (tag && (tag.type === 'artist' || tag.type === 'group') && tag.name) {
        names.add(String(tag.name));
      }
    }
    for (const name of names) {
      const record = counts.get(name) || { name, count: 0 };
      record.count += 1;
      counts.set(name, record);
    }
  }
  let best = null;
  for (const record of counts.values()) {
    if (!best || record.count > best.count) best = record;
  }
  if (!best) return null;
  const pair =
    titleBracketPair(current.japaneseTitle) ||
    titleBracketPair(current.englishTitle) ||
    titleBracketPair(current.title?.pretty);
  const source =
    pair?.artist ||
    pair?.group ||
    titleCreatorName(
      current.japaneseTitle,
      current.englishTitle,
      current.title?.pretty,
    ) ||
    '';
  return { creator: best.name, source, confidence: best.count };
}

function nhentaiTitleSignature(gallery) {
  if (!gallery) return '';
  const pair =
    titleBracketPair(gallery.japaneseTitle) ||
    titleBracketPair(gallery.englishTitle) ||
    titleBracketPair(gallery.title?.pretty);
  return (
    pair?.artist ||
    pair?.group ||
    titleCreatorName(
      gallery.japaneseTitle,
      gallery.englishTitle,
      gallery.title?.pretty,
    ) ||
    ''
  );
}

function promoteCrossLanguageAliasMatches(
  current,
  translations,
  series,
  related,
) {
  const aliasBases = new Set();
  const englishMarkerBases = new Set();
  const baseCounts = new Map();
  for (const gallery of [...translations, ...series]) {
    const purified = purifyGalleryTitle(gallery);
    const base = purified.english.base;
    if (!base) continue;
    const key = normKey(base);
    aliasBases.add(key);
    baseCounts.set(key, (baseCounts.get(key) || 0) + 1);
    const languages = new Set(
      ((gallery && gallery.tags) || [])
        .filter((tag) => tag && tag.type === 'language' && tag.name)
        .map((tag) => String(tag.name).toLowerCase()),
    );
    const decorations = `${purified.english.decorations.join(' ')} ${purified.japanese.decorations.join(' ')}`.toLowerCase();
    if (
      languages.has('english') ||
      /english|英訳|英译|translated/.test(decorations)
    ) {
      englishMarkerBases.add(key);
    }
  }
  if (!aliasBases.size || (!related.length && !series.length)) return;
  const currentVolume = seriesPartNumberOf(current);
  const currentPurified = purifyGalleryTitle(current);
  const currentJpBase = currentPurified.japanese.base;
  const currentEnBase = currentPurified.english.base;
  const hasAliasAdditionalEvidence = (gallery, purified) => {
    const candidateJpBase = purified.japanese.base;
    const candidateEnBase = purified.english.base;
    // A romanized Japanese field that matches the current English field (or the
    // reverse) is the bridge that lets the translated upload join the series.
    if (
      candidateJpBase &&
      currentEnBase &&
      normKey(candidateJpBase) === normKey(currentEnBase)
    ) {
      return true;
    }
    if (
      candidateEnBase &&
      currentJpBase &&
      normKey(candidateEnBase) === normKey(currentJpBase)
    ) {
      return true;
    }
    if (
      candidateJpBase &&
      currentJpBase &&
      normKey(candidateJpBase) === normKey(currentJpBase) &&
      (sharesArtist(current, gallery) || sharesGroup(current, gallery))
    ) {
      return true;
    }
    return (
      pageCountClose(current, gallery) &&
      tagOverlapScore(current, gallery) >= 0.5
    );
  };
  const currentVolumeOf = (purified) =>
    purified.english.volume ?? purified.japanese.volume ?? null;
  // A series entry can still be a same-volume language/scan version (e.g. the
  // English MTL release of the current volume). Only promote it when a
  // translated English alias is shared by at least two known versions, so a
  // lone English-titled series part cannot promote itself.
  if (currentVolume != null) {
    for (let index = series.length - 1; index >= 0; index -= 1) {
      const gallery = series[index];
      if (!sharesArtist(current, gallery) && !sharesGroup(current, gallery)) {
        continue;
      }
      const purified = purifyGalleryTitle(gallery);
      const base = normKey(purified.english.base);
      if (
        !base ||
        !englishMarkerBases.has(base) ||
        (baseCounts.get(base) || 0) < 2
      ) {
        continue;
      }
      const volume = currentVolumeOf(purified);
      if (volume == null || volume !== currentVolume) continue;
      if (!hasAliasAdditionalEvidence(gallery, purified)) continue;
      gallery.kind = 'translation';
      translations.push(gallery);
      series.splice(index, 1);
    }
  }
  for (let index = related.length - 1; index >= 0; index -= 1) {
    const gallery = related[index];
    if (!sharesArtist(current, gallery) && !sharesGroup(current, gallery)) {
      continue;
    }
    const purified = purifyGalleryTitle(gallery);
    const base = normKey(purified.english.base);
    if (!base || !aliasBases.has(base)) continue;
    if (!hasAliasAdditionalEvidence(gallery, purified)) continue;
    const candidateVolume = seriesPartNumberOf(gallery);
    const sameVolume =
      (currentVolume == null && candidateVolume == null) ||
      (currentVolume != null &&
        candidateVolume != null &&
        currentVolume === candidateVolume);
    gallery.kind = sameVolume ? 'translation' : 'series';
    if (sameVolume) translations.push(gallery);
    else series.push(gallery);
    related.splice(index, 1);
  }
}

function maskedSeriesBaseKey(value) {
  // Keep the masked placeholder in the grouping key, but normalize every mask
  // spelling (××× / XXX / xxx) to the same token.
  const text = String(value || '').replace(
    /[×✕✖]{2,}|(?:\b[Xx]{2,}\b)/gu,
    ' MASK ',
  );
  return compactTitleText(text);
}

function stampSeriesMetadata(current, series) {
  const currentVolume = seriesPartNumberOf(current);
  const currentPurifiedForStamp = purifyGalleryTitle(current || {});
  const currentSeriesBase =
    currentPurifiedForStamp.japanese.base ||
    currentPurifiedForStamp.english.base ||
    '';
  for (const gallery of series) {
    const purified = purifyGalleryTitle(gallery);
    const base =
      purified.japanese.base ||
      // English-only uploads of the current series have no Japanese title;
      // use the current series base so all volumes share one grouping key.
      currentSeriesBase ||
      purified.english.base ||
      '';
    if (base) {
      const unmaskedKey = compactTitleText(base);
      const maskedKey = maskedSeriesBaseKey(base);
      // Upgrade keys produced by the old mask-stripping compaction; preserve
      // arc-part keys already set by the series-arc classifier.
      if (!gallery.seriesBaseKey || gallery.seriesBaseKey === unmaskedKey) {
        gallery.seriesBaseKey = maskedKey;
      }
    }
    let volume = purified.english.volume ?? purified.japanese.volume ?? null;
    // The current page has a numbered volume but this same-base version has no
    // number: it is the unnumbered first part of the series.
    if (volume == null && currentVolume != null && currentVolume > 1) {
      volume = 1;
    }
    if (volume != null) {
      gallery.seriesPart = `vol${volume}`;
      gallery.seriesPartLabel = `Vol.${volume}`;
    }
  }
}

function stampTranslationMetadata(current, translations) {
  const purified = purifyGalleryTitle(current);
  const base = purified.japanese.base || purified.english.base || '';
  if (!base) return;
  const baseKey = maskedSeriesBaseKey(base);
  const currentVolume =
    purified.japanese.volume ?? purified.english.volume ?? null;
  for (const gallery of translations) {
    if (!gallery.seriesBaseKey) gallery.seriesBaseKey = baseKey;
    if (gallery.seriesPart) continue;
    const candidate = purifyGalleryTitle(gallery);
    const volume =
      candidate.english.volume ?? candidate.japanese.volume ?? currentVolume;
    if (volume != null) {
      gallery.seriesPart = `vol${volume}`;
      gallery.seriesPartLabel = `Vol.${volume}`;
    }
  }
}

function dropUnrelatedCollected(current, collected) {
  if (!collected || !collected.size) return [];
  const artistKeys = new Set();
  const groupKeys = new Set();
  for (const tag of current.tags || []) {
    if (!tag || (tag.type !== 'artist' && tag.type !== 'group')) continue;
    const key = normKey(tag.name || tag.slug || '');
    if (!key) continue;
    if (tag.type === 'artist') artistKeys.add(key);
    else groupKeys.add(key);
  }
  const hasValidatedCreator =
    artistKeys.size > 0 ||
    groupKeys.size > 0 ||
    (current.artists || []).some(Boolean);
  if (!hasValidatedCreator) return [];
  const currentBracketKeys = bracketCreatorKeys(current);
  const currentTitleKeys = new Set();
  for (const alias of buildTitleSearchAliases(current)) {
    const key = normKey(alias.text);
    if (key) currentTitleKeys.add(key);
  }
  // English/Japanese aliases of already-collected same-work versions (bridge
  // versions such as the translated upload of the other volume). Creator-less
  // rows are only hydrated when they match one of those aliases.
  const knownAliasKeys = new Set(currentTitleKeys);
  for (const entry of collected.values()) {
    const gallery = entry && entry.gallery;
    if (!gallery || String(gallery.id) === String(current.id)) continue;
    const sameCreator =
      sharesArtist(current, gallery) || sharesGroup(current, gallery);
    const bridgeBracketKeys = bracketCreatorKeys(gallery);
    const bracketMatch = currentBracketKeys.some((key) =>
      bridgeBracketKeys.includes(key),
    );
    if (!sameCreator && !bracketMatch) continue;
    const purified = purifyGalleryTitle(gallery);
    for (const value of [
      purified.english.base,
      purified.japanese.base,
      ...purified.english.aliases.map((alias) => alias.text),
      ...purified.japanese.aliases.map((alias) => alias.text),
    ]) {
      const key = normKey(value);
      if (key) knownAliasKeys.add(key);
    }
  }
  const dropped = [];
  for (const [id, entry] of [...collected.entries()]) {
    const gallery = entry && entry.gallery;
    if (!gallery) continue;
    if (entry.source === 'related') continue;
    if (sharesArtist(current, gallery) || sharesGroup(current, gallery)) continue;
    const hasAnyTitle = Boolean(
      gallery.englishTitle ||
        gallery.japaneseTitle ||
        (gallery.title && (gallery.title.english || gallery.title.japanese)),
    );
    // id-only search rows carry no title/creator at all; they must be hydrated
    // before they can be judged, otherwise every v2 search result would be
    // discarded before its details are fetched.
    if (!hasAnyTitle) continue;
    const candidateBracketKeys = bracketCreatorKeys(gallery);
    if (
      currentBracketKeys.some((key) => candidateBracketKeys.includes(key))
    ) {
      continue;
    }
    const purified = purifyGalleryTitle(gallery);
    const candidateTitles = [
      purified.english.base,
      purified.japanese.base,
      ...purified.english.aliases.map((alias) => alias.text),
      ...purified.japanese.aliases.map((alias) => alias.text),
    ]
      .map((value) => normKey(value))
      .filter(Boolean);
    if (candidateTitles.some((key) => currentTitleKeys.has(key))) continue;
    if (
      !nhentaiItemHasCreator(gallery) &&
      candidateTitles.some((key) => knownAliasKeys.has(key))
    ) {
      // A creator-less lightweight row that matches a known version alias
      // (e.g. the translated title carried by a bridge upload) is worth
      // hydrating; it can reveal the creator.
      continue;
    }
    collected.delete(id);
    dropped.push(String(id));
  }
  if (dropped.length) {
    if (typeof nhdDiag === 'function') {
      nhdDiag('drop-unrelated', { count: dropped.length, ids: dropped.slice(0, 20) });
    }
    if (typeof nhdDebugLog === 'function') {
      nhdDebugLog('drop-unrelated', { count: dropped.length, ids: dropped.slice(0, 20) });
    }
  }
  return dropped;
}

function buildNhentaiResult(current, collected, seriesBase) {
  const currentBracketCreatorKeys = bracketCreatorKeys(current);
  const currentPartNumber = seriesPartNumberOf(current);
  const currentHasCreator = nhentaiItemHasCreator(current);
  if (!currentHasCreator) {
    const inferred = inferNhentaiCreator(
      current,
      currentBracketCreatorKeys,
      collected,
    );
    if (inferred) {
      current.inferredCreator = inferred.creator;
      current.inferredCreatorSource = inferred.source;
      current.inferredCreatorConfidence = inferred.confidence;
    }
  }
  // Classification-only clone: use the inferred artist tag for same-creator
  // checks but never write it into current.artists.
  const matchCurrent =
    currentHasCreator || !current.inferredCreator
      ? current
      : { ...current, artists: [current.inferredCreator] };
  const currentCreatorForCandidates = (() => {
    if ((current.artists || []).some(Boolean)) return current.artists.find(Boolean);
    const tag = (current.tags || []).find(
      (entry) => entry && (entry.type === 'artist' || entry.type === 'group') && entry.name,
    );
    return tag?.name || current.inferredCreator || '';
  })();
  // Cross-language series key: the current Japanese core prefix (>=6 chars)
  // is distinctive enough to match works whose English/Japanese title fields
  // are missing (their title text may sit in englishTitle only).
  const seriesPrefixKeys = [
    searchTitleBase(current.japaneseTitle || ''),
    searchTitleBase(current.englishTitle || ''),
  ]
    .map((core) => compactTitleText(core))
    .filter((key) => charLength(key) >= 6)
    .map((key) => key.slice(0, Math.min(8, key.length)));

  const translations = [];
  const series = [];
  const related = [];
  const authorMagazineIssues = [];
  const compilations = [];
  const weakCandidates = [];
  const seenVariants = new Set();
  // Infer the Japanese series base from a same-creator version whose English
  // title is similar to the current one. Current Chinese/English-only uploads
  // have no Japanese title, but their siblings usually do; that base is a much
  // stronger key for matching collections than creator+page-count alone.
  const currentRomajiBase =
    purifyGalleryTitle(matchCurrent).english.base ||
    matchCurrent.englishTitle ||
    '';
  const inferredSeriesBaseKeys = new Set();
  for (const entry of collected.values()) {
    const gallery = entry && entry.gallery;
    if (!gallery || String(gallery.id) === String(current.id)) continue;
    if (
      !sharesArtist(matchCurrent, gallery) &&
      !sharesGroup(matchCurrent, gallery)
    ) {
      continue;
    }
    const purified = purifyGalleryTitle(gallery);
    const japaneseBase = purified.japanese.base;
    if (!japaneseBase) continue;
    const overlap = sharedRomajiTokenCount(
      currentRomajiBase,
      purified.english.base || gallery.englishTitle || '',
    );
    // Two shared generic words are not enough ("made no Hanashi"); require at
    // least three distinctive tokens before trusting the Japanese base.
    if (overlap < 3) continue;
    const key = normKey(japaneseBase);
    if (charLength(key) >= 6) inferredSeriesBaseKeys.add(key);
  }

  for (const entry of collected.values()) {
    const gallery = entry.gallery;
    if (!gallery || !gallery.title) continue;
    if (entry.source === 'related') gallery.relatedSource = true;
    if (!gallery.title.english && !gallery.title.japanese) continue;
    // Weak bracket-hint queries are discovery-only: never let them claim the
    // current creator/series/translation relationship.
    if (entry.source === 'weak') {
      gallery.weakCreatorQuery = true;
      weakCandidates.push(gallery);
      continue;
    }
    const variantKey = String(gallery.id);
    if (seenVariants.has(variantKey)) continue;
    seenVariants.add(variantKey);
    // Full magazine issues containing the current author are a stable
    // category of their own. Decide this before hydration-dependent
    // translation/series/related classification so it cannot disappear from
    // partial to final results.
    if (
      String(gallery.id) !== String(current.id) &&
      magazineFolderFor(gallery) &&
      (sharesArtist(matchCurrent, gallery) || sharesGroup(matchCurrent, gallery))
    ) {
      gallery.kind = 'magazine';
      authorMagazineIssues.push(gallery);
      continue;
    }
    if (isCompilationCandidate(current, gallery, { knownSeriesBases: inferredSeriesBaseKeys })) {
      gallery.kind = 'compilation';
      const compilationTitles = [
        gallery.englishTitle,
        gallery.japaneseTitle,
        gallery.title?.pretty,
      ].filter(Boolean);
      gallery.compilationIncomplete = compilationTitles.some((title) =>
        isIncompleteCompilationTitle(title),
      );
      compilations.push(gallery);
      continue;
    }

    let kind = classifyCandidate(matchCurrent, gallery, seriesBase);
    if (!kind) continue;
    if (kind === 'series' && typeof seriesArcPart === 'function') {
      // Remember the arc/part so renderers do not fold 学園編/リゾート編/田舎編
      // into one "language variant" card.
      const arc =
        seriesArcPart(gallery.japaneseTitle) ||
        seriesArcPart(gallery.englishTitle) ||
        seriesArcPart(gallery.title?.pretty);
      if (arc) {
        gallery.seriesBaseKey = arc.baseKey;
        gallery.seriesPart = arc.partKey;
        gallery.seriesPartLabel = arc.part;
      }
    }
    const candidatePartNumber = seriesPartNumberOf(gallery);
    const candidateBracketCreatorKeys = bracketCreatorKeys(gallery);
    const bracketCreatorMatched =
      currentBracketCreatorKeys.length > 0 &&
      candidateBracketCreatorKeys.some((key) =>
        currentBracketCreatorKeys.includes(key),
      );
    const partConflict =
      (currentPartNumber == null) !== (candidatePartNumber == null) ||
      (currentPartNumber != null &&
        candidatePartNumber != null &&
        currentPartNumber !== candidatePartNumber);
    // Current work has no numeric part while the candidate is a numbered
    // sequel ("... 2") with the same title base and the same bracket creator.
    if (
      kind !== 'translation' &&
      kind !== 'series' &&
      currentPartNumber == null &&
      candidatePartNumber != null
    ) {
      const candidateBase = [
        gallery.japaneseTitle,
        gallery.englishTitle,
        gallery.title?.pretty,
      ]
        .filter(Boolean)
        .map((title) => coreTitle(title))
        .map((core) =>
          compactTitleText(String(core).replace(/\s*\d{1,3}\s*$/u, '')),
        )
        .find((key) => key.length >= 6);
      const currentTitleKey = compactTitleText(
        current.japaneseTitle || current.englishTitle || '',
      );
      const creatorMatch =
        bracketCreatorMatched ||
        sharesArtist(matchCurrent, gallery) ||
        sharesGroup(matchCurrent, gallery);
      if (
        candidateBase &&
        currentTitleKey.includes(candidateBase) &&
        creatorMatch
      ) {
        kind = 'series';
        gallery.seriesBaseKey = candidateBase;
        gallery.seriesPart = `vol${candidatePartNumber}`;
        gallery.seriesPartLabel = `Vol.${candidatePartNumber}`;
      }
    }
    // A series candidate that was already classified by classifyCandidate (e.g.
    // same creator + numbered title) still needs the part marker so both UIs
    // group its language variants into one card.
    if (
      kind === 'series' &&
      currentPartNumber == null &&
      candidatePartNumber != null &&
      !gallery.seriesPart
    ) {
      const seriesBase = [
        gallery.japaneseTitle,
        gallery.englishTitle,
        gallery.title?.pretty,
      ]
        .filter(Boolean)
        .map((title) => coreTitle(title))
        .map((core) =>
          compactTitleText(String(core).replace(/\s*\d{1,3}\s*$/u, '')),
        )
        .find((key) => key.length >= 6);
      if (seriesBase) gallery.seriesBaseKey = seriesBase;
      gallery.seriesPart = `vol${candidatePartNumber}`;
      gallery.seriesPartLabel = `Vol.${candidatePartNumber}`;
    }
    if (kind === 'related' && seriesPrefixKeys.length) {
      const prefixCreatorMatch =
        sharesArtist(matchCurrent, gallery) || sharesGroup(matchCurrent, gallery);
      if (prefixCreatorMatch) {
        const candidateTexts = [
          gallery.englishTitle,
          gallery.japaneseTitle,
          gallery.title?.pretty,
        ].filter(Boolean);
        if (
          seriesPrefixKeys.some((prefixKey) =>
            candidateTexts.some((titleText) =>
              compactTitleText(titleText).includes(prefixKey),
            ),
          )
        ) {
          kind = 'series';
        }
      }
    }
    // Romanized English titles can spell the same Japanese series differently
    // (Kuro Gal Maid vs kuro gyaru meido). Same creator + adjacent volume +
    // close page count + several shared distinctive tokens is enough to keep it
    // in the series bucket instead of sameAuthor.
    if (
      kind === 'related' &&
      (sharesArtist(matchCurrent, gallery) || sharesGroup(matchCurrent, gallery)) &&
      pageCountClose(current, gallery) &&
      sharedRomajiTokenCount(
        currentRomajiBase,
        purifyGalleryTitle(gallery).english.base || gallery.englishTitle || '',
      ) >= 3
    ) {
      const currentPart = seriesPartNumberOf(current);
      const candidatePart = seriesPartNumberOf(gallery);
      if (currentPart != null && candidatePart != null) kind = 'series';
    }
    if (
      kind === 'related' &&
      inferredSeriesBaseKeys.size &&
      (sharesArtist(matchCurrent, gallery) || sharesGroup(matchCurrent, gallery))
    ) {
      const candidateBases = [
        gallery.japaneseTitle,
        gallery.englishTitle,
        gallery.title?.pretty,
      ]
        .filter(Boolean)
        .map((value) => normKey(searchTitleBase(value)));
      if (
        candidateBases.some((candidateBase) =>
          [...inferredSeriesBaseKeys].some(
            (knownBase) =>
              candidateBase.length >= knownBase.length &&
              candidateBase.includes(knownBase),
          ),
        )
      ) {
        kind = 'series';
      }
    }

    // Same artist + *exactly* the same cleaned title = another language/scan
    // version. High similarity alone is not enough: event editions such as
    // "(C106) ... NetsuChushou" and "(FF45) ... NeCHUshou" are different
    // releases and belong in "可能相关".
    //
    // Translation identity outranks the numbered-series rule. Otherwise a
    // numbered work such as "RemoCon 3 [Digital]" is classified as series
    // before the translation check and never reaches "其他版本 / 翻译".
    const sameArtist = sharesArtist(matchCurrent, gallery);
    const sameGroup = sharesGroup(matchCurrent, gallery);
    const sameCreator = sameArtist || sameGroup;
    const hasCreator = (item) =>
      (item.artists || []).some(Boolean) ||
      (item.tags || []).some(
        (tag) => tag && tag.type === 'group' && (tag.id || tag.slug || tag.name),
      );
    const bothHaveCreator = hasCreator(matchCurrent) && hasCreator(gallery);
    const creatorConflict = bothHaveCreator && !sameCreator;
    const sameName =
      isSameCoreTitle(current.englishTitle, gallery.englishTitle) ||
      isSameCoreTitle(current.japaneseTitle, gallery.japaneseTitle) ||
      isSameWorkTitle(current.englishTitle, gallery.englishTitle) ||
      isSameWorkTitle(current.japaneseTitle, gallery.japaneseTitle);
    // English titles can collide across different works. If both Japanese
    // titles exist and disagree, English-only equality is not enough to call
    // it a translation unless the Japanese field is a romanized form of the
    // current English title or pages/tags corroborate it.
    let japaneseTitleConflict = false;
    if (
      current.japaneseTitle &&
      gallery.japaneseTitle &&
      !isSameCoreTitle(current.japaneseTitle, gallery.japaneseTitle) &&
      !isSameWorkTitle(current.japaneseTitle, gallery.japaneseTitle)
    ) {
      const candidateJpBase = purifyGalleryTitle(gallery).japanese.base;
      const currentEnBase = purifyGalleryTitle(matchCurrent).english.base;
      const romanizedBridge =
        candidateJpBase &&
        currentEnBase &&
        normKey(candidateJpBase) === normKey(currentEnBase);
      const pageTagEvidence =
        pageCountClose(current, gallery) &&
        tagOverlapScore(current, gallery) >= 0.5;
      if (!romanizedBridge && !pageTagEvidence) japaneseTitleConflict = true;
    }
    const currentTitleForCompare = purifyGalleryTitle(current);
    const candidateTitleForCompare = purifyGalleryTitle(gallery);
    const identicalTitle = ['english', 'japanese'].some((field) => {
      const left = currentTitleForCompare[field]?.aliases || [];
      const right = candidateTitleForCompare[field]?.aliases || [];
      return left.some((a) =>
        right.some((b) => normKey(a.text) === normKey(b.text)),
      );
    });
    // Arc/part series (same base, different subtitle) must stay in "同系列";
    // the shared base makes sameName() look like a translation.
    const arcSeries =
      kind === 'series' &&
      !identicalTitle &&
      typeof sharesSeriesArc === 'function' &&
      sharesSeriesArc(current, gallery);
    if (sameName && !creatorConflict && !arcSeries) {
      const strongEvidence = sameCreator;
      const titleSpecific =
        charLength(searchTitleBase(current.japaneseTitle)) >= 12 ||
        (!searchTitleBase(current.japaneseTitle) &&
          charLength(searchTitleBase(current.englishTitle)) >= 18);
      const mediumEvidence =
        !bothHaveCreator &&
        pageCountClose(current, gallery) &&
        (tagOverlapScore(current, gallery) >= 0.5 || titleSpecific);
      const bracketCreatorEvidence =
        bracketCreatorMatched &&
        !bothHaveCreator &&
        pageCountClose(current, gallery);
      if ((strongEvidence || mediumEvidence || bracketCreatorEvidence) && !partConflict) {
        kind = 'translation';
      } else if (kind === 'translation') {
        // Different series parts are not translations: same creator -> series.
        kind = partConflict && sameCreator ? 'series' : 'related';
      }
    }
    if (creatorConflict && kind === 'translation') kind = 'related';
    if (partConflict && kind === 'translation') {
      kind = sameCreator ? 'series' : 'related';
    }
    if (kind === 'translation' && japaneseTitleConflict) kind = 'related';

    gallery.kind = kind;
    // Same work / same creator candidates whose own artist tags are missing
    // inherit the current work's (possibly inferred) creator for display only.
    if (
      !nhentaiItemHasCreator(gallery) &&
      currentCreatorForCandidates &&
      (kind === 'translation' || kind === 'series' || kind === 'related')
    ) {
      const candidateBracketCreatorKeys = bracketCreatorKeys(gallery);
      const creatorEvidence =
        currentBracketCreatorKeys.some((key) =>
          candidateBracketCreatorKeys.includes(key),
        ) ||
        sharesArtist(matchCurrent, gallery) ||
        sharesGroup(matchCurrent, gallery);
      if (creatorEvidence) {
        gallery.inferredCreator = currentCreatorForCandidates;
        gallery.inferredCreatorSource =
          nhentaiTitleSignature(gallery) ||
          current.inferredCreatorSource ||
          nhentaiTitleSignature(current);
      }
    }
    if (kind === 'translation') translations.push(gallery);
    else if (kind === 'series') series.push(gallery);
    else {
      gallery.similarity = Math.max(
        titleSimilarity(current.englishTitle, gallery.englishTitle),
        titleSimilarity(current.japaneseTitle, gallery.japaneseTitle),
      );
      related.push(gallery);
    }
  }

  promoteCrossLanguageAliasMatches(
    matchCurrent,
    translations,
    series,
    related,
  );
  stampSeriesMetadata(matchCurrent, series);
  stampTranslationMetadata(matchCurrent, translations);
  const tiers = splitRelatedTiers(matchCurrent, related);
  for (const gallery of weakCandidates) {
    if (String(gallery.id) === String(current.id)) continue;
    gallery.kind = 'titleOnly';
    tiers.titleOnly.push(gallery);
  }

  // Creator-less works (notably AI-generated galleries) have no artist/group
  // signal, so the strict creator/title tiers above can drop every item even
  // though nhentai's own /related endpoint returned useful suggestions. Only
  // use those as a low-relevance fallback when no strict match was found.
  const relatedFallbackAllowed =
    !tiers.high.length && !translations.length && !series.length;
  if (relatedFallbackAllowed) {
    const assigned = new Set(
      [...translations, ...series, ...tiers.low].map((gallery) =>
        String(gallery.id),
      ),
    );
    for (const entry of collected.values()) {
      if (entry.source !== 'related') continue;
      const gallery = entry.gallery;
      if (!gallery || !gallery.title) continue;
      if (!gallery.title.english && !gallery.title.japanese) continue;
      if (String(gallery.id) === String(current.id)) continue;
      if (assigned.has(String(gallery.id))) {
        // Already sorted into a bucket; still remember that nhentai's related
        // endpoint suggested it so the "nhentai 关联" section can show it.
        if (
          gallery.kind === 'related' &&
          tagOverlapScore(current, gallery) > 0
        ) {
          gallery.relatedFallback = true;
        }
        continue;
      }
      if (tagOverlapScore(current, gallery) <= 0) continue;
      gallery.relatedFallback = true;
      tiers.low.push(gallery);
      assigned.add(String(gallery.id));
    }
  }

  const sortBySimilarity = (items) =>
    items
      .slice()
      .sort(
        (a, b) =>
          (Number(b.similarity) || 0) - (Number(a.similarity) || 0) ||
          compareVariants(a, b),
      );
  const fallbackRelated = tiers.low.filter((gallery) => gallery.relatedFallback);
  // Same creator + title mentions the current series name but is not a
  // numbered entry (omake/short): move to the collapsed "关联短篇" bucket so
  // it neither gets dropped by the 12-item cap nor pollutes normal author works.
  const keyword = shortSeriesKeyword(current);
  const shortWorks = keyword
    ? tiers.low.filter(
        (gallery) =>
          !gallery.relatedFallback &&
          (sharesArtist(matchCurrent, gallery) || sharesGroup(matchCurrent, gallery)) &&
          titleHasSeriesKeyword(gallery, keyword) &&
          !numberedAfterKeyword(gallery, keyword),
      )
    : [];
  const shortIds = new Set(shortWorks.map((gallery) => String(gallery.id)));
  for (const gallery of shortWorks) gallery.sameAuthorShort = true;
  const sameAuthorLow = tiers.low
    .filter(
      (gallery) => !gallery.relatedFallback && !shortIds.has(String(gallery.id)),
    )
    .sort(
      (a, b) =>
        creatorTitleAffinity(current, b) - creatorTitleAffinity(current, a) ||
        compareVariants(a, b),
    )
    .slice(0, 12);
  const lowRelated = [
    ...sameAuthorLow,
    ...sortVariants(shortWorks),
    ...fallbackRelated,
  ];

  const seriesIndexValue = (gallery) => {
    for (const title of [
      gallery.englishTitle,
      gallery.japaneseTitle,
      gallery.title?.pretty,
    ].filter(Boolean)) {
      const parsed = parseSeries(coreTitle(title));
      if (parsed && Number.isFinite(Number(parsed.index))) {
        return Number(parsed.index);
      }
    }
    return null;
  };
  const sortedSeries = sortVariants(series);
  sortedSeries.sort((left, right) => {
    const leftIndex = seriesIndexValue(left);
    const rightIndex = seriesIndexValue(right);
    if (leftIndex == null && rightIndex == null) return 0;
    if (leftIndex == null) return 1;
    if (rightIndex == null) return -1;
    return leftIndex - rightIndex;
  });

  return {
    translations: sortVariants(translations),
    compilations: sortVariants(compilations),
    series: sortedSeries,
    related: sortBySimilarity(tiers.high).slice(0, 24),
    highRelated: tiers.high,
    lowRelated,
    sameAuthor: sameAuthorLow,
    authorMagazineIssues: sortVariants(authorMagazineIssues),
    titleOnly: tiers.titleOnly,
    seriesBase,
    errors: [],
    usedHtmlFallback: false,
  };
}


/* ===== src/15-hanimeone.js ===== */
/* ------------------------------------------------------------------ *
 * HanimeOne (hanimeone.me) source adapter.
 * HanimeOne mirrors nhentai metadata/images but its download button points
 * at nhentai's retired /download endpoint. We read the reader page and use
 * nhentai's image CDN directly.
 * ------------------------------------------------------------------ */

function isHanimeoneHost() {
  return /(^|\.)hanimeone\.me$/i.test(location.hostname);
}

function hanimeoneComicId() {
  const match = /^\/comic\/(\d+)/.exec(location.pathname);
  return match ? Number(match[1]) : 0;
}

function hanimeoneTitleText() {
  let title = String(document.title || '')
    .replace(/^第\s*\d+\s*頁\s*[-–—]\s*/u, '')
    .replace(/\s*-\s*H動漫[\s\S]*$/u, '')
    .replace(/\s*-\s*Hanime1\.me[\s\S]*$/iu, '')
    .trim();

  const headings = [...document.querySelectorAll('h1')]
    .map((node) => String(node.textContent || '').replace(/\s+/g, ' ').trim())
    .filter((text) => text.length > 3 && !/hanime/i.test(text));
  if (headings[0]) title = headings[0];

  if (!title) {
    title = String(
      document.querySelector('meta[property="og:title"]')?.content || '',
    ).trim();
  }
  return title;
}

function hanimeoneMediaId() {
  let html = '';
  try {
    html = document.documentElement.innerHTML;
  } catch (error) {
    /* ignore */
  }
  const match =
    /(?:i\d*\.)?nhentai\.net\/galleries\/(\d+)\//i.exec(html) ||
    /\/galleries\/(\d+)\//i.exec(html);
  return match ? match[1] : '';
}

function hanimeonePageCount(comicId) {
  let max = 0;
  for (const anchor of document.querySelectorAll('a[href*="/comic/"]')) {
    try {
      const url = new URL(anchor.href, location.href);
      const match = new RegExp(`/comic/${comicId}/(\\d+)`).exec(url.pathname);
      if (match) max = Math.max(max, Number(match[1]) || 0);
    } catch (error) {
      /* ignore */
    }
  }

  if (!max) {
    const media = hanimeoneMediaId();
    if (media) {
      const regex = new RegExp(`/galleries/${media}/(\\d+)t?\\.(?:jpe?g|png|webp|gif)`, 'i');
      for (const image of document.images) {
        const match = regex.exec(image.src || image.currentSrc || '');
        if (match) max = Math.max(max, Number(match[1]) || 0);
      }
    }
  }

  return Math.max(0, Math.min(2000, max));
}

function hanimeoneArtistData(title) {
  const anchors = [];
  for (const anchor of document.querySelectorAll('a[href*="/artists/"]')) {
    let href = '';
    let slug = '';
    try {
      href = new URL(anchor.href, location.href).href;
      slug = decodeURIComponent(
        new URL(href).pathname.split('/').filter(Boolean).pop() || '',
      );
    } catch (error) {
      /* ignore */
    }
    const text = String(anchor.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text && !slug) continue;
    anchors.push({ href, slug, text });
  }

  // The title is usually "[group (artist)] ..."; prefer the matching artist
  // anchor so footer/sidebar artist links cannot pollute the path.
  const preferred = /\(([^()]+)\)\s*\]/u.exec(title);
  const preferredName = preferred ? preferred[1].trim() : '';
  let chosen = anchors;
  if (preferredName) {
    const match = anchors.filter(
      (item) =>
        item.text === preferredName ||
        item.text.includes(preferredName) ||
        preferredName.includes(item.text),
    );
    if (match.length) chosen = match;
  }
  if (!chosen.length && anchors.length) chosen = [anchors[0]];

  const names = new Set();
  const tags = [];
  for (const item of chosen) {
    const name = /^[\x00-\x7f]+$/.test(item.slug)
      ? item.slug
      : item.text || item.slug;
    if (!name || names.has(name)) continue;
    names.add(name);
    tags.push({ id: 0, type: 'artist', name, slug: item.slug, url: item.href });
  }

  if (!names.size) {
    const group = /^\s*\[([^\]]+)\]/u.exec(title);
    if (group) {
      const inner = /\(([^()]+)\)\s*$/u.exec(group[1]);
      const name = (inner ? inner[1] : group[1]).trim();
      if (name) {
        names.add(name);
        tags.push({ id: 0, type: 'artist', name, slug: '', url: '' });
      }
    }
  }

  return { names: [...names].filter(Boolean), tags };
}

function hanimeoneLanguages(title) {
  const out = [];
  if (/中国翻訳|中文|\[Chinese\]|chinese/i.test(title)) out.push('chinese');
  if (/日本語|\[Japanese\]|japanese/i.test(title)) out.push('japanese');
  if (/\[English\]|english|英訳/i.test(title)) out.push('english');
  return out.length ? out : ['unknown'];
}

function hanimeonePageGallery() {
  const id = hanimeoneComicId();
  if (!id) return null;
  const title = hanimeoneTitleText();
  const media = hanimeoneMediaId();
  const pages = hanimeonePageCount(id);
  if (!title && !media) return null;

  const artistData = hanimeoneArtistData(title);
  const artists = artistData.names;
  const cover =
    document.querySelector('meta[property="og:image"]')?.content ||
    (media
      ? `https://t2.nhentai.net/galleries/${media}/cover.jpg`
      : '');

  const tags = artistData.tags;

  return {
    id,
    source: 'hanimeone',
    sourceUrl: `https://hanimeone.me/comic/${id}`,
    url: `https://hanimeone.me/comic/${id}`,
    webUrl: `https://hanimeone.me/comic/${id}`,
    media_id: media,
    englishTitle: title,
    japaneseTitle: title,
    title: { english: title, japanese: title, pretty: title },
    pages,
    images: {
      pages: Array.from({ length: pages }, () => ({ t: 'j' })),
    },
    tags,
    artists,
    languages: hanimeoneLanguages(title),
    uncensored: /無修正|uncensored|decensored/i.test(title),
    coverUrl: cover,
    thumbUrl: cover,
    scanlator: '',
  };
}

async function loadHanimeoneGallery(id) {
  const gallery = hanimeonePageGallery();
  if (!gallery) throw new Error('无法从当前 HanimeOne 页面读取作品信息。');
  if (id && gallery.id !== id) gallery.id = id;
  return gallery;
}

function hanimeoneImageSource(image) {
  if (!image) return '';
  const candidates = [
    image.getAttribute?.('data-src'),
    image.getAttribute?.('data-original'),
    image.getAttribute?.('data-lazy-src'),
    image.currentSrc,
    image.getAttribute?.('srcset')?.split(/\s+/)[0],
    image.getAttribute?.('src'),
    image.src,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const url = new URL(String(raw), location.href).href;
      if (/^data:/i.test(url)) continue;
      if (/placeholder|loading|blank|spacer/i.test(url)) continue;
      return url;
    } catch (error) {
      /* ignore */
    }
  }
  const style = image.getAttribute?.('style') || '';
  const match = /background(?:-image)?\s*:\s*url\(['"]?([^'")]+)/i.exec(style);
  return match ? new URL(match[1], location.href).href : '';
}

function hanimeoneDocTitle(doc) {
  let title = String(doc.title || '')
    .replace(/^第\s*\d+\s*頁\s*[-–—]\s*/u, '')
    .replace(/\s*-\s*H動漫[\s\S]*$/u, '')
    .replace(/\s*-\s*Hanime1\.me[\s\S]*$/iu, '')
    .trim();
  const heading = [...doc.querySelectorAll('h1')]
    .map((node) => String(node.textContent || '').replace(/\s+/g, ' ').trim())
    .find((text) => text.length > 3 && !/hanime/i.test(text));
  if (heading) title = heading;
  return (
    title ||
    String(doc.querySelector('meta[property="og:title"]')?.content || '').trim()
  );
}

function hanimeoneDocArtistData(doc, title) {
  const anchors = [];
  for (const anchor of doc.querySelectorAll('a[href*="/artists/"]')) {
    let href = '';
    let slug = '';
    try {
      href = new URL(anchor.getAttribute('href') || '', 'https://hanimeone.me/').href;
      slug = decodeURIComponent(
        new URL(href).pathname.split('/').filter(Boolean).pop() || '',
      );
    } catch (error) {
      /* ignore */
    }
    const text = String(anchor.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text && !slug) continue;
    anchors.push({ href, slug, text });
  }

  const preferred = /\(([^()]+)\)\s*\]/u.exec(title);
  const preferredName = preferred ? preferred[1].trim() : '';
  let chosen = anchors;
  if (preferredName) {
    const match = anchors.filter(
      (item) =>
        item.text === preferredName ||
        item.text.includes(preferredName) ||
        preferredName.includes(item.text),
    );
    if (match.length) chosen = match;
  }
  if (!chosen.length && anchors.length) chosen = [anchors[0]];

  const names = new Set();
  const tags = [];
  for (const item of chosen) {
    const name = /^[\x00-\x7f]+$/.test(item.slug)
      ? item.slug
      : item.text || item.slug;
    if (!name || names.has(name)) continue;
    names.add(name);
    tags.push({ id: 0, type: 'artist', name, slug: item.slug, url: item.href });
  }

  if (!names.size) {
    const group = /^\s*\[([^\]]+)\]/u.exec(title);
    if (group) {
      const inner = /\(([^()]+)\)\s*$/u.exec(group[1]);
      const name = (inner ? inner[1] : group[1]).trim();
      if (name) {
        names.add(name);
        tags.push({ id: 0, type: 'artist', name, slug: '', url: '' });
      }
    }
  }
  return { names: [...names], tags };
}

async function hydrateHanimeoneCandidate(gallery, options = {}) {
  const cacheKey = `hanimeone:${gallery.id}`;
  const cached = readCachedDetail(cacheKey);
  if (cached && !options.force) {
    if (cached.needsRefresh) {
      scheduleDetailRefresh(cacheKey, () =>
        hydrateHanimeoneCandidate(gallery, { force: true }),
      );
    }
    return cached.data;
  }

  const html = await fetchText(`https://hanimeone.me/comic/${gallery.id}`);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const title = hanimeoneDocTitle(doc);
  const mediaMatch =
    /(?:i\d*\.)?nhentai\.net\/galleries\/(\d+)\//i.exec(html) ||
    /\/galleries\/(\d+)\//i.exec(html);
  const media = mediaMatch ? mediaMatch[1] : gallery.media_id || '';

  let pages = 0;
  for (const anchor of doc.querySelectorAll('a[href*="/comic/"]')) {
    try {
      const url = new URL(anchor.getAttribute('href') || '', 'https://hanimeone.me/');
      const match = new RegExp(`/comic/${gallery.id}/(\\d+)`).exec(url.pathname);
      if (match) pages = Math.max(pages, Number(match[1]) || 0);
    } catch (error) {
      /* ignore */
    }
  }
  if (!pages) {
    const mediaRegex = new RegExp(
      `/galleries/${media}/(\\d+)t?\\.(?:jpe?g|png|webp|gif)`,
      'i',
    );
    for (const image of doc.images) {
      const match = mediaRegex.exec(image.getAttribute('src') || image.src || '');
      if (match) pages = Math.max(pages, Number(match[1]) || 0);
    }
  }

  const artistData = hanimeoneDocArtistData(doc, title);
  const cover =
    doc.querySelector('meta[property="og:image"]')?.content ||
    (media ? `https://t2.nhentai.net/galleries/${media}/cover.jpg` : '') ||
    gallery.coverUrl ||
    '';

  const full = {
    ...gallery,
    title: {
      english: gallery.englishTitle || title,
      japanese: title || gallery.japaneseTitle || '',
      pretty: gallery.englishTitle || title,
    },
    englishTitle: gallery.englishTitle || title,
    japaneseTitle: title || gallery.japaneseTitle || '',
    media_id: media,
    pages: pages || gallery.pages || 0,
    images: {
      pages: Array.from({ length: pages || gallery.pages || 0 }, () => ({ t: 'j' })),
    },
    tags: artistData.tags.length ? artistData.tags : gallery.tags,
    artists: artistData.names.length ? artistData.names : gallery.artists,
    languages: hanimeoneLanguages(`${gallery.englishTitle || ''} ${title}`),
    uncensored:
      gallery.uncensored || /無修正|uncensored|decensored/i.test(`${gallery.englishTitle || ''} ${title}`),
    coverUrl: cover,
    thumbUrl: cover,
  };
  cacheDetail(cacheKey, full);
  return full;
}

function parseHanimeoneCards(doc, excludeId = 0, maxCandidates = 30) {
  const results = [];
  const seen = new Set();
  for (const anchor of doc.querySelectorAll('a[href*="/comic/"]')) {
    const match = /\/comic\/(\d+)/.exec(anchor.href || '');
    if (!match) continue;
    const id = Number(match[1]);
    if (!id || id === excludeId || seen.has(id)) continue;
    const card =
      anchor.closest('.comic-card, .comic-item, .card, article, li, .item') ||
      anchor.parentElement;
    const image = card?.querySelector?.('img') || anchor.querySelector?.('img');
    let title = String(
      anchor.getAttribute('title') ||
        image?.getAttribute?.('alt') ||
        anchor.textContent ||
        '',
    )
      .replace(/\s+/g, ' ')
      .trim();
    if (!title && card) {
      title = String(card.textContent || '').replace(/\s+/g, ' ').trim();
    }
    if (!title || title.length < 2) continue;
    const cardText = String(card?.textContent || '');
    const pagesMatch = /(?:^|\s)(\d+)\s*(?:P|頁|页)(?:\s|$)/i.exec(cardText);
    const pages = pagesMatch ? Number(pagesMatch[1]) || 0 : 0;
    const cover = hanimeoneImageSource(image);
    seen.add(id);
    results.push({
      id,
      source: 'hanimeone',
      sourceUrl: `https://hanimeone.me/comic/${id}`,
      url: `https://hanimeone.me/comic/${id}`,
      webUrl: `https://hanimeone.me/comic/${id}`,
      media_id: '',
      englishTitle: title,
      japaneseTitle: '',
      title: { english: title, japanese: '', pretty: title },
      pages,
      images: { pages: [] },
      tags: [],
      artists: [],
      languages: [],
      uncensored: /無修正|uncensored|decensored/i.test(title),
      coverUrl: cover,
      thumbUrl: cover,
      scanlator: '',
    });
    if (results.length >= maxCandidates) break;
  }
  return results;
}

async function searchHanimeoneComics(query, options = {}) {
  const {
    maxCandidates = 30,
    maxPages = 1,
    excludeId = 0,
    onProgress = () => {},
    isCancelled = () => false,
  } = options;

  const results = [];
  const seen = new Set();

  for (let page = 1; page <= maxPages; page++) {
    if (isCancelled()) throw makeAbortError();
    onProgress(`HanimeOne 搜索：${query}（第 ${page} 页）…`);
    const url = `https://hanimeone.me/comics/search?query=${encodeURIComponent(
      query,
    )}${page > 1 ? `&page=${page}` : ''}`;
    const html = await fetchText(url);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    let added = 0;

    for (const anchor of doc.querySelectorAll('a[href*="/comic/"]')) {
      if (isCancelled()) throw makeAbortError();
      const match = /\/comic\/(\d+)/.exec(anchor.href || '');
      if (!match) continue;
      const id = Number(match[1]);
      if (!id || id === excludeId || seen.has(id)) continue;

      const card =
        anchor.closest('.comic-card, .comic-item, .card, article, li, .item') ||
        anchor.parentElement;
      const image = card?.querySelector?.('img') || anchor.querySelector?.('img');
      let title = String(
        anchor.getAttribute('title') ||
          image?.getAttribute?.('alt') ||
          anchor.textContent ||
          '',
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (!title && card) {
        title = String(card.textContent || '').replace(/\s+/g, ' ').trim();
      }
      if (!title || title.length < 2) continue;

      const cardText = String(card?.textContent || '');
      const pagesMatch = /(?:^|\s)(\d+)\s*(?:P|頁|页)(?:\s|$)/i.exec(cardText);
      const pages = pagesMatch ? Number(pagesMatch[1]) || 0 : 0;
      const cover = hanimeoneImageSource(image);

      seen.add(id);
      results.push({
        id,
        source: 'hanimeone',
        sourceUrl: `https://hanimeone.me/comic/${id}`,
        url: `https://hanimeone.me/comic/${id}`,
        webUrl: `https://hanimeone.me/comic/${id}`,
        media_id: '',
        englishTitle: title,
        japaneseTitle: '',
        title: { english: title, japanese: '', pretty: title },
        pages,
        images: { pages: [] },
        tags: [],
        artists: [],
        languages: [],
        uncensored: /無修正|uncensored|decensored/i.test(title),
        coverUrl: cover,
        thumbUrl: cover,
        scanlator: '',
      });
      added++;
      if (results.length >= maxCandidates) break;
    }

    if (!added || results.length >= maxCandidates) break;
    await sleep(180);
  }

  return results;
}

function classifyHanimeoneCandidate(current, candidate, seriesBase) {
  return classifyGalleryRelation(current, candidate, seriesBase, {
    englishTranslation: true,
    translationNeedsCreator: false,
  });
}

const BRIDGE_SOURCES = {
  nhentai: {
    label: 'nhentai',
    url(queries, requestId) {
      const params = new URLSearchParams({
        q: queries[0],
        nhd_bridge: requestId,
      });
      if (queries.length > 1) {
        params.set('nhd_queries', JSON.stringify(queries.slice(1)));
      }
      return `https://nhentai.net/search?${params.toString()}`;
    },
  },
  hanimeone: {
    label: 'HanimeOne',
    url(queries, requestId) {
      const params = new URLSearchParams({
        query: queries[0],
        nhd_bridge: requestId,
      });
      if (queries.length > 1) {
        params.set('nhd_queries', JSON.stringify(queries.slice(1)));
      }
      return `https://hanimeone.me/comics/search?${params.toString()}`;
    },
  },
  zeri: {
    label: 'Zeri',
    url(queries, requestId) {
      const params = new URLSearchParams({
        search_key: queries[0],
        category_id: '0',
        only_favorite: '0',
        nhd_bridge: requestId,
      });
      if (queries.length > 1) {
        params.set('nhd_queries', JSON.stringify(queries.slice(1)));
      }
      return `https://zeri-m.monster/index.php?route=comic/list&${params.toString()}`;
    },
  },
};

function bridgeQueriesFor(source, current) {
  const terms = buildTitleSearchTerms(current);
  const englishCore = terms.englishCore;
  const english = /[A-Za-z]{3}/.test(englishCore) ? englishCore : '';
  const japanese = terms.japaneseCore;
  const englishClean = terms.englishClean;
  const japaneseClean = terms.japaneseClean;
  const base = terms.base;
  const out = [];

  // Both sources prefer the Latin/romanized title first; HanimeOne indexes
  // "COMIC BAVEL 2025-04" while nhentai indexes the same English title.
  if (englishClean) out.push(englishClean);
  if (japaneseClean && japaneseClean !== englishClean) out.push(japaneseClean);
  if (english) out.push(english);
  if (japanese && japanese !== english) out.push(japanese);
  if (base && base !== japanese && base !== english) out.push(base);
  for (const alias of terms.aliases) {
    const key = normKey(alias);
    if (out.some((value) => normKey(value) === key)) continue;
    out.push(alias);
  }

  if (source === 'zeri') {
    // Zeri's list search matches title substrings: searching the decorated
    // full title ("蝶子【完全版】") misses most of the series, while the bare
    // keyword ("蝶子") returns the whole list page (observed 39 vs 6).
    const keywordQueries = [];
    for (const keyword of [terms.japaneseKeyword, terms.englishKeyword]) {
      const value = oneLine(keyword || '');
      if (!value || charLength(value) < 2) continue;
      const existingIndex = out.findIndex(
        (item) => normKey(item) === normKey(value),
      );
      if (existingIndex >= 0) {
        // Replace a decorated variant ("- 蝶子") with the clean keyword.
        if (out[existingIndex] !== value) out[existingIndex] = value;
        continue;
      }
      if (keywordQueries.some((item) => normKey(item) === normKey(value))) continue;
      keywordQueries.push(value);
    }
    if (keywordQueries.length) {
      const stripEdge = (item) =>
        String(item || '')
          .replace(/^[\s\-–—:：·・]+/u, '')
          .replace(/[\s\-–—:：·・]+$/u, '')
          .trim();
      for (let i = out.length - 1; i >= 0; i -= 1) {
        if (keywordQueries.includes(stripEdge(out[i]))) out.splice(i, 1);
      }
      out.unshift(...keywordQueries);
    }
  }

  if (source === 'zeri' && english) {
    // Zeri's search is much more reliable for the concise Latin title
    // ("Tooi Hoshi o Miru") than for the full magazine/parenthesized title.
    const concise = titlePrefix(english, 4);
    if (concise && concise !== english) out.unshift(concise);
  }

  const jpPrefix = terms.japanesePrefix;
  if (jpPrefix && !out.includes(jpPrefix)) out.push(jpPrefix);

  const artist = terms.artist;

  if (source === 'nhentai' && artist) {
    if (base) out.push(`artist:${artist} ${base}`);
    out.push(`artist:${artist}`);
  } else if (source === 'zeri' && artist) {
    for (const alias of artistAliases(artist)) {
      if (!out.some((value) => normKey(value) === normKey(alias))) out.push(alias);
    }
  } else if (source === 'hanimeone' && artist) {
    out.push(artist);
    if (base) out.push(`${artist} ${base}`);
  }

  const primary = out[0] || japanese || english;
  if (primary) {
    const words = primary.split(/\s+/).filter(Boolean);
    if (words.length > 3) out.push(words.slice(0, 3).join(' '));
    if (words.length > 2) out.push(words.slice(0, 2).join(' '));
  }

  const normalized = [];
  const seenKeys = new Set();
  for (const raw of out) {
    const value = String(raw || '')
      .replace(/^[\s\-–—:：·・]+/u, '')
      .replace(/[\s\-–—:：·・]+$/u, '')
      .trim();
    if (!value) continue;
    const key = normKey(value);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    normalized.push(value);
  }
  return normalized.slice(0, 6);
}

function classifyBridgeResults(current, galleries, options = {}) {
  const maxRelated = Number.isFinite(options.maxRelated)
    ? Number(options.maxRelated)
    : 24;
  const seriesSource =
    parseSeries(current.englishTitle) ||
    parseSeries(current.title?.pretty) ||
    parseSeries(current.japaneseTitle);
  const seriesBase = seriesSource ? seriesSource.base : '';
  const translations = [];
  const series = [];
  const related = [];

  for (const raw of galleries) {
    let gallery = raw;
    if (!gallery || typeof gallery !== 'object') continue;
    if (!gallery.title) {
      try {
        gallery = normalizeGallery(gallery);
      } catch (error) {
        continue;
      }
    }
    if (!gallery.source) gallery.source = 'nhentai';
    if (
      gallery.source === current.source &&
      String(gallery.id) === String(current.id)
    ) {
      continue;
    }

    let kind = classifyGalleryRelation(current, gallery, seriesBase, {
      englishTranslation: true,
      translationNeedsCreator: true,
      guessedCreatorConflict: options.guessedCreatorConflict === true,
    }) || 'related';

    if (kind === 'series' && typeof seriesArcPart === 'function') {
      // Same arc/part tagging as the nhentai builder, so both renderers can
      // keep 学園編/リゾート編/田舎編 separate instead of folding them into one
      // "language variant" card.
      const arc =
        seriesArcPart(gallery.japaneseTitle) ||
        seriesArcPart(gallery.englishTitle) ||
        seriesArcPart(gallery.title?.pretty);
      if (arc) {
        gallery.seriesBaseKey = arc.baseKey;
        gallery.seriesPart = arc.partKey;
        gallery.seriesPartLabel = arc.part;
      }
    }

    if (kind === 'translation') translations.push(gallery);
    else if (kind === 'series') series.push(gallery);
    else related.push(gallery);
  }

  const tiers = splitRelatedTiers(current, related);
  return {
    translations: sortVariants(translations),
    series: sortVariants(series),
    related: sortVariants(tiers.high).slice(0, maxRelated),
    highRelated: sortVariants(tiers.high),
    lowRelated: sortVariants(tiers.low),
    sameAuthor: sortVariants(tiers.low),
    titleOnly: sortVariants(tiers.titleOnly),
    seriesBase,
    errors: [],
    usedHtmlFallback: false,
  };
}

/**
 * Cross-source search bridge. The target site is opened in a background tab,
 * where the same userscript reads its same-origin search results and hands
 * them back through GM storage. Adding a new source only needs:
 *  - an entry in BRIDGE_SOURCES;
 *  - a bridge reader in 90-main;
 *  - a local discovery/download adapter.
 */
async function hydrateBridgeCandidate(source, gallery, options = {}) {
  if (source === 'zeri') {
    return hydrateZeriCandidate(gallery, options);
  }
  if (source === 'hanimeone') {
    return hydrateHanimeoneCandidate(gallery, options);
  }
  return hydrateGalleryCandidate(gallery, options);
}

async function discoverViaBridge(source, current, options = {}) {
  const { onProgress = () => {}, isCancelled = () => false } = options;
  const config = BRIDGE_SOURCES[source];
  if (!config) throw new Error(`未知搜索源：${source}`);
  if (
    typeof GM_openInTab !== 'function' ||
    typeof GM_getValue !== 'function' ||
    typeof GM_deleteValue !== 'function'
  ) {
    throw new Error('当前脚本管理器不支持跨标签页搜索');
  }

  const queries = bridgeQueriesFor(source, current);
  if (!queries.length) throw new Error('没有可搜索的标题');

  const requestId = `nhd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const key = `nhd-bridge-${requestId}`;
  try {
    GM_deleteValue(key);
  } catch (error) {
    /* ignore */
  }

  onProgress(`正在后台打开 ${config.label} 搜索：${queries[0]}`);
  const tab = GM_openInTab(config.url(queries, requestId), {
    active: false,
    insert: true,
    setParent: true,
  });
  const closeTab = () => {
    try {
      tab?.close?.();
    } catch (error) {
      /* ignore */
    }
  };

  try {
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      if (isCancelled()) {
        closeTab();
        throw makeAbortError();
      }
      let raw = '';
      try {
        raw = GM_getValue(key, '');
      } catch (error) {
        /* ignore */
      }
      if (raw) {
        try {
          GM_deleteValue(key);
        } catch (error) {
          /* ignore */
        }
        const data = JSON.parse(raw);
        if (!data || !data.ok) {
          throw new Error(data?.error || `${config.label} 后台搜索失败`);
        }
        closeTab();
        onProgress(`已从 ${config.label} 后台标签页取回结果`);
        const galleries = (data.galleries || []).filter(Boolean);
        for (const gallery of galleries) {
          if (!gallery.source) gallery.source = source;
        }
        const initial = classifyBridgeResults(current, galleries);
        const selected = [];
        const selectedKeys = new Set();
        const addSelected = (list, limit) => {
          for (const gallery of list.slice(0, limit)) {
            const key = `${gallery.source || source}:${gallery.id}`;
            if (selectedKeys.has(key)) continue;
            selectedKeys.add(key);
            selected.push(gallery);
          }
        };
        addSelected(initial.translations || [], 12);
        addSelected(initial.series || [], 8);
        addSelected(initial.related || [], 8);
        const targets = selected.slice(0, 20);
        const hydrated = new Map();
        if (targets.length) {
          let done = 0;
          await mapLimit(targets, 3, async (gallery) => {
            if (isCancelled()) throw makeAbortError();
            done++;
            onProgress(
              `正在补全 ${config.label} 候选 ${done}/${targets.length}…`,
            );
            try {
              const full = await hydrateBridgeCandidate(source, gallery);
              if (full) {
                hydrated.set(`${gallery.source || source}:${gallery.id}`, full);
              }
            } catch (error) {
              /* keep lightweight result */
            }
          });
        }
        const merged = galleries.map((gallery) => {
          const full = hydrated.get(`${gallery.source || source}:${gallery.id}`);
          return full || gallery;
        });
        for (const gallery of merged) {
          const key = `${gallery.source || source}:${gallery.id}`;
          if (!hydrated.has(key)) gallery.lightweight = true;
        }
        return classifyBridgeResults(current, merged);
      }
      await sleep(500);
    }
    closeTab();
    throw new Error(`${config.label} 后台搜索超时（60 秒）`);
  } catch (error) {
    closeTab();
    throw error;
  }
}

async function discoverHanimeoneVariants(current, options = {}) {
  const {
    onProgress = () => {},
    onPartial = null,
    isCancelled = () => false,
    deep = false,
  } = options;
  const collected = new Map();
  const errors = [];
  const seriesSource =
    parseSeries(current.englishTitle) ||
    parseSeries(current.title?.pretty) ||
    parseSeries(current.japaneseTitle);
  const seriesBase = seriesSource ? seriesSource.base : '';
  let lastPublish = 0;
  const publish = () => {
    if (typeof onPartial !== 'function' || !collected.size) return;
    const now = Date.now();
    if (now - lastPublish < 250) return;
    lastPublish = now;
    onPartial(buildHanimeoneResult(current, collected, seriesBase));
  };

  const terms = buildTitleSearchTerms(current);
  const queries = [];
  if (terms.englishCore && charLength(terms.englishCore) >= 3) {
    queries.push(terms.englishCore);
  }
  if (
    terms.englishPrefix &&
    terms.englishPrefix !== terms.englishCore &&
    charLength(terms.englishPrefix) >= 6
  ) {
    queries.push(terms.englishPrefix);
  }
  if (
    terms.japaneseCore &&
    terms.japaneseCore !== terms.englishCore &&
    charLength(terms.japaneseCore) >= 3
  ) {
    queries.push(terms.japaneseCore);
  }
  const jpPrefix = terms.japanesePrefix;
  if (
    jpPrefix &&
    jpPrefix !== terms.japaneseCore &&
    charLength(jpPrefix) >= 4
  ) {
    queries.push(jpPrefix);
  }

  for (const query of [...new Set(queries)].slice(0, 4)) {
    if (isCancelled()) throw makeAbortError();
    try {
      const found = await searchHanimeoneComics(query, {
        maxCandidates: deep ? 40 : 30,
        maxPages: deep ? 2 : 1,
        excludeId: current.id,
        onProgress,
        isCancelled,
      });
      for (const gallery of found) {
        if (!collected.has(gallery.id)) collected.set(gallery.id, gallery);
      }
    } catch (error) {
      errors.push(`HanimeOne 搜索「${query}」：${error.message}`);
    }
    publish();
    await sleep(220);
  }

  // HanimeOne's search endpoint is often Cloudflare-challenged. The current
  // page and its author page still expose valid /comic/ links, so use them
  // as a same-site fallback instead of showing an empty result.
  try {
    for (const gallery of parseHanimeoneCards(document, current.id, 30)) {
      if (!collected.has(gallery.id)) collected.set(gallery.id, gallery);
    }
    const authorUrls = [
      ...new Set(
        [...document.querySelectorAll('a[href*="/artists/"]')]
          .map((anchor) => {
            try {
              return new URL(anchor.getAttribute('href') || '', location.href).href;
            } catch (error) {
              return '';
            }
          })
          .filter(Boolean),
      ),
    ].slice(0, 3);
    for (const authorUrl of authorUrls) {
      for (let page = 1; page <= 3; page++) {
        if (isCancelled()) throw makeAbortError();
        try {
          const pageUrl =
            page === 1
              ? authorUrl
              : `${authorUrl}${authorUrl.includes('?') ? '&' : '?'}page=${page}`;
          const html = await fetchText(pageUrl);
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const found = parseHanimeoneCards(doc, current.id, 100);
          if (!found.length && page > 1) break;
          for (const gallery of found) {
            if (!collected.has(gallery.id)) collected.set(gallery.id, gallery);
          }
        } catch (error) {
          break;
        }
        publish();
        await sleep(180);
      }
    }
  } catch (error) {
    /* keep the search results */
  }

  const hydrateLimit = deep ? 30 : 20;
  const pending = [...collected.entries()]
    .filter(
      ([, gallery]) =>
        !(
          gallery.media_id &&
          gallery.japaneseTitle &&
          gallery.coverUrl &&
          gallery.pages
        ),
    )
    .slice(0, hydrateLimit);
  let hydrated = 0;
  await mapLimit(pending, 6, async ([id, gallery]) => {
    if (isCancelled()) throw makeAbortError();
    hydrated++;
    onProgress(`正在补全 HanimeOne 候选 ${hydrated}/${pending.length}…`);
    try {
      const full = await hydrateHanimeoneCandidate(gallery);
      if (full) {
        collected.set(id, full);
        publish();
      }
    } catch (error) {
      /* keep the lightweight card */
    }
  });

  return {
    ...buildHanimeoneResult(current, collected, seriesBase),
    errors,
    usedHtmlFallback: false,
  };
}

function buildHanimeoneResult(current, collected, seriesBase) {
  const translations = [];
  const series = [];
  const related = [];

  for (const gallery of collected.values()) {
    const kind = classifyHanimeoneCandidate(current, gallery, seriesBase);
    if (kind === 'translation') translations.push(gallery);
    else if (kind === 'series') series.push(gallery);
    else if (kind === 'related') related.push(gallery);
  }

  return {
    translations: sortVariants(translations),
    series: sortVariants(series),
    related: sortVariants(related).slice(0, 24),
    seriesBase,
    errors: [],
    usedHtmlFallback: false,
  };
}


/* ===== src/17-zeri.js ===== */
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


/* ===== src/18-hentaizap.js ===== */
/**
 * HentaiZap is a magazine lookup helper, not a primary download source.
 * It is only used from the app's magazine page to find other language
 * versions of the currently open work.
 */
async function fetchHentaiZapText(url, timeout = 25000) {
  if (typeof GM_xmlhttpRequest === 'function') {
    const text = await new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        timeout,
        headers: {
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          Referer: 'https://hentaizap.com/',
        },
        onload(response) {
          if (response.status >= 200 && response.status < 300) {
            resolve(String(response.responseText || ''));
          } else {
            reject(new Error(`HentaiZap HTTP ${response.status}`));
          }
        },
        onerror() {
          reject(new Error('HentaiZap 请求失败'));
        },
        ontimeout() {
          reject(new Error('HentaiZap 请求超时'));
        },
      });
    });
    return text;
  }
  return fetchText(url, timeout);
}

function parseHentaiZapCards(html, baseUrl) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const results = new Map();
  for (const anchor of doc.querySelectorAll('a[href*="/gallery/"]')) {
    let parsed;
    try {
      parsed = new URL(anchor.getAttribute('href') || '', baseUrl);
    } catch (error) {
      continue;
    }
    const match = /\/gallery\/(\d+)\//.exec(parsed.pathname);
    if (!match) continue;
    const id = match[1];
    const card =
      anchor.closest('.gallery-card, .card, article, li, .gallery') ||
      anchor.parentElement;
    const image =
      card?.querySelector?.(
        '.hz-gallery-card__cover img, .hz-gallery-card__media img, img[src*="/thumb"], img[src*="/cover."]',
      ) || card?.querySelector?.('img');
    const title = oneLine(
      anchor.getAttribute('title') ||
        anchor.textContent ||
        image?.getAttribute('alt') ||
        '',
    );
    if (!title || /^(?:read|download|favorite)$/i.test(title)) continue;
    const previous = results.get(id);
    if (previous && charLength(previous.englishTitle) >= charLength(title)) {
      continue;
    }
    const cover = image
      ? image.getAttribute('data-src') ||
        image.getAttribute('data-original') ||
        image.currentSrc ||
        image.src ||
        ''
      : '';
    const text = String(card?.textContent || '');
    const pagesMatch = /(\d+)\s*(?:Pages?|P)\b/i.exec(text);
    const artists = zeriArtistData(title);
    results.set(id, {
      id: Number(id),
      source: 'hentaizap',
      sourceUrl: parsed.href,
      url: parsed.href,
      webUrl: parsed.href,
      media_id: '',
      englishTitle: title,
      japaneseTitle: /[ぁ-んァ-ヶ一-龠]/u.test(title) ? title : '',
      title: {
        english: title,
        japanese: /[ぁ-んァ-ヶ一-龠]/u.test(title) ? title : '',
        pretty: title,
      },
      pages: pagesMatch ? Number(pagesMatch[1]) || 0 : 0,
      pageUrls: [],
      images: { pages: [] },
      tags: artists.map((name) => ({
        id: 0,
        type: 'artist',
        name,
        slug: '',
        url: '',
      })),
      artists,
      languages: zeriLanguages(title),
      uncensored: /無修正|uncensored|decensored/i.test(title),
      coverUrl: zeriAbsolute(cover, baseUrl),
      thumbUrl: zeriAbsolute(cover, baseUrl),
      scanlator: '',
    });
  }
  return [...results.values()];
}

function parseHentaiZapDetailHtml(html, card) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const heading = oneLine(doc.querySelector('h1')?.textContent || '');
  // HentaiZap shows the nhentai alt (Japanese) title as the small description
  // line under the h1; the gallery detail used to drop it.
  const description = oneLine(
    doc.querySelector('.hz-gallery-description')?.textContent || '',
  );
  const japaneseTitle =
    card?.japaneseTitle ||
    (/[\u3040-\u30ff\u3400-\u9fff]/u.test(description) ? description : '');
  const text = String(doc.body?.textContent || '');
  const pagesMatch = /Pages?\s*:\s*(\d+)/i.exec(text);
  const cover =
    doc.querySelector('meta[property="og:image"]')?.content ||
    doc.querySelector('img[alt$=" cover"]')?.src ||
    doc.querySelector('img[src*="/cover."]')?.src ||
    '';
  const coverUrl = cover
    ? zeriAbsolute(cover, card.url)
    : card.coverUrl || card.thumbUrl || '';
  const pages = pagesMatch ? Number(pagesMatch[1]) || 0 : card.pages;
  let pageUrls = [];
  if (pages > 0 && coverUrl) {
    const stem = coverUrl.replace(/\/cover\.[a-z0-9]+$/i, '/');
    if (stem !== coverUrl) {
      pageUrls = Array.from(
        { length: pages },
        (_, index) => `${stem}${index + 1}.webp`,
      );
    }
  }
  const artists = [
    ...new Set(
      [...doc.querySelectorAll('a[href*="/artist/"]')]
        .map((a) => oneLine(a.textContent || ''))
        .filter(Boolean),
    ),
  ].slice(0, 4);
  // A magazine issue gallery lists every artist in the issue. That is not a
  // single author, so do not render a misleading four-name subset.
  const singleArtists = artists.length > 0 && artists.length <= 3 ? artists : [];
  const englishTitle = card.englishTitle || heading;
  return {
    ...card,
    englishTitle,
    japaneseTitle,
    title: {
      ...(card.title || {}),
      english: englishTitle,
      japanese: japaneseTitle,
      pretty: card.title?.pretty || englishTitle,
    },
    pages,
    pageUrls,
    media_id: stemToMediaId(pageUrls[0] || ''),
    images: { pages: pageUrls.map(() => ({ t: 'j' })) },
    coverUrl,
    thumbUrl: coverUrl || card.thumbUrl,
    artists: singleArtists.length ? singleArtists : card.artists,
    languages: zeriLanguages(
      `${card.englishTitle} ${japaneseTitle} ${singleArtists.join(' ')}`,
    ),
  };
}

async function parseHentaiZapGalleryDetail(card) {
  try {
    const html = await fetchHentaiZapText(card.url);
    return parseHentaiZapDetailHtml(html, card);
  } catch (error) {
    return card;
  }
}

function stemToMediaId(url) {
  const match = /\/([^/]+)\/\d+\.webp$/i.exec(String(url || ''));
  return match ? match[1] : '';
}

/** Normalize a pasted HentaiZap gallery link or numeric id. */
function hentaiZapGalleryUrl(value) {
  const text = String(value || '').trim();
  if (!text) throw new Error('请输入 HentaiZap 作品链接或 ID');
  const match = /(?:gallery\/)?(\d+)/i.exec(text);
  if (!match) throw new Error('不是有效的 HentaiZap 作品链接或 ID');
  const id = match[1];
  return { id, url: `https://hentaizap.com/gallery/${id}/` };
}

async function fetchHentaiZapGalleryByUrl(value) {
  const { id, url } = hentaiZapGalleryUrl(value);
  const detail = await parseHentaiZapGalleryDetail({
    id,
    url,
    source: 'hentaizap',
  });
  if (!detail || !detail.pages || !(detail.pageUrls || []).length) {
    throw new Error('没有解析到 HentaiZap 页面列表（可能需要登录或页面结构变化）');
  }
  const gallery = normalizeGallery({
    ...detail,
    id,
    source: 'hentaizap',
    url,
  });
  gallery.pageUrls = detail.pageUrls;
  gallery.pages = detail.pages;
  gallery.media_id = detail.media_id || gallery.media_id;
  gallery.images = detail.images || gallery.images;
  return gallery;
}

async function hentaiZapJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: options.method || 'GET',
      url,
      timeout: options.timeout || 20000,
      withCredentials: true,
      headers: {
        Accept: 'application/json',
        Referer: 'https://hentaizap.com/',
        'X-Requested-With': 'XMLHttpRequest',
        ...(options.headers || {}),
      },
      data: options.body,
      onload(response) {
        let data = {};
        try {
          data = JSON.parse(response.responseText || '{}');
        } catch (error) {
          data = {};
        }
        if (response.status === 401 || response.status === 403) {
          reject(new Error('HentaiZap 官方下载需要登录，请先登录 HentaiZap'));
          return;
        }
        if (response.status < 200 || response.status >= 300) {
          reject(
            new Error(
              data?.message || `HentaiZap 官方接口 HTTP ${response.status}`,
            ),
          );
          return;
        }
        resolve(data);
      },
      onerror() {
        reject(new Error('HentaiZap 官方接口请求失败'));
      },
      ontimeout() {
        reject(new Error('HentaiZap 官方接口请求超时'));
      },
    });
  });
}

async function requestHentaiZapOfficial(galleryId) {
  const base = `https://hentaizap.com/api/gallery/${galleryId}/download`;
  const tokenData = await hentaiZapJson('https://hentaizap.com/api/csrf-token', {
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  const token = tokenData?.data?.token || '';
  if (!token) throw new Error('HentaiZap 安全令牌获取失败');
  const started = await hentaiZapJson(`${base}/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': token,
    },
    body: '{}',
  });
  const payload = started?.data && typeof started.data === 'object'
    ? started.data.data || started.data
    : {};
  let downloadUrl = payload.download_url || '';
  if (downloadUrl) return new URL(downloadUrl, 'https://hentaizap.com/').href;
  const session = payload.session_token || '';
  if (!session) throw new Error('HentaiZap 没有返回下载会话');
  if (payload.download_mode === 'legacy_browser_zip') {
    throw new Error('HentaiZap 返回了旧版浏览器打包模式，请改用本地下载');
  }
  const deadline = Date.now() + 80000;
  while (Date.now() < deadline) {
    await sleep(1500);
    const status = await hentaiZapJson(
      `${base}/status?session=${encodeURIComponent(session)}`,
    );
    const statusPayload =
      status?.data && typeof status.data === 'object'
        ? status.data.data || status.data
        : {};
    downloadUrl = statusPayload.download_url || '';
    if (downloadUrl) {
      return new URL(downloadUrl, 'https://hentaizap.com/').href;
    }
    const state = statusPayload.status || '';
    if (state === 'failed' || state === 'expired' || state === 'cancelled') {
      throw new Error('HentaiZap 官方下载任务失败：' + state);
    }
  }
  throw new Error('HentaiZap 官方下载超时');
}

const HENTAIZAP_ISSUE_CACHE = new Map();
const HENTAIZAP_CACHE_KEY = 'nhd-hz-magazine-cache-v2';
const HENTAIZAP_CACHE_TTL = 6 * 60 * 60 * 1000;
let hentaiZapCacheLoaded = false;

function loadHentaiZapCache() {
  if (hentaiZapCacheLoaded) return;
  hentaiZapCacheLoaded = true;
  try {
    const raw =
      typeof GM_getValue === 'function'
        ? GM_getValue(HENTAIZAP_CACHE_KEY, '')
        : '';
    const parsed = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw;
    const now = Date.now();
    for (const [issue, entry] of Object.entries(parsed || {})) {
      if (!entry || now - Number(entry.at || 0) > HENTAIZAP_CACHE_TTL) continue;
      if (Array.isArray(entry.results) && entry.results.length) {
        HENTAIZAP_ISSUE_CACHE.set(issue, entry.results);
      }
    }
  } catch (error) {
    /* ignore broken cache */
  }
}

function persistHentaiZapCache() {
  if (typeof GM_setValue !== 'function') return;
  const now = Date.now();
  const payload = {};
  for (const [issue, results] of HENTAIZAP_ISSUE_CACHE) {
    payload[issue] = { at: now, results };
  }
  try {
    GM_setValue(HENTAIZAP_CACHE_KEY, JSON.stringify(payload));
  } catch (error) {
    /* quota or unavailable */
  }
}

async function searchHentaiZapIssue(issue, current, options = {}) {
  const { onProgress = () => {} } = options;
  const query = String(issue || '').trim();
  if (!query) return [];
  loadHentaiZapCache();
  if (HENTAIZAP_ISSUE_CACHE.has(query)) {
    return HENTAIZAP_ISSUE_CACHE.get(query).map((item) => ({
      ...item,
      sourceUrl: 'https://hentaizap.com/',
    }));
  }
  // HentaiZap's search form uses ?key=, not ?q=. The key page includes both
  // individual works and the magazine issue gallery itself; keep only the
  // exact issue gallery.
  const url = `https://hentaizap.com/search/?key=${encodeURIComponent(query)}`;
  onProgress(`正在搜索 HentaiZap：${query}`);
  const html = await fetchHentaiZapText(url);
  const cards = parseHentaiZapCards(html, url);
  const exact = cards.filter((card) =>
    [card.englishTitle, card.japaneseTitle, card.title.pretty]
      .filter(Boolean)
      .some((title) => isSameCoreTitle(title, query)),
  );
  const fallback = exact.length
    ? []
    : cards
        .filter((card) =>
          [card.englishTitle, card.japaneseTitle]
            .filter(Boolean)
            .some((title) => /^COMIC\b/i.test(coreTitle(title))),
        )
        .slice(0, 5);
  const picked = exact.length ? exact.slice(0, 3) : fallback;
  const detailed = [];
  for (const card of picked) {
    const detail = await parseHentaiZapGalleryDetail(card);
    detailed.push({
      ...detail,
      sourceUrl: 'https://hentaizap.com/',
      fallback: exact.length === 0,
    });
  }
  if (detailed.length) {
    if (HENTAIZAP_ISSUE_CACHE.size >= 20) {
      const oldest = HENTAIZAP_ISSUE_CACHE.keys().next().value;
      HENTAIZAP_ISSUE_CACHE.delete(oldest);
    }
    HENTAIZAP_ISSUE_CACHE.set(query, detailed);
    persistHentaiZapCache();
  }
  return detailed;
}

function magazineIssueMonth(issue) {
  const match = /((?:19|20)\d{2})\D+(\d{1,2})/u.exec(String(issue || ''));
  return match
    ? `${match[1]}-${String(Number(match[2])).padStart(2, '0')}`
    : '';
}

function isMagazineIssueResult(gallery, issue) {
  if (!magazineFolderFor(gallery)) return false;
  const month = magazineIssueMonth(issue);
  if (!month) return true;
  return magazineFileBase(gallery).includes(month);
}

async function searchNhentaiMagazineIssue(issue) {
  const found = await searchGalleries(issue, {
    maxPages: 2,
    maxItems: 80,
  });
  const out = [];
  for (const raw of found || []) {
    try {
      const gallery = normalizeGallery(raw);
      if (!isMagazineIssueResult(gallery, issue)) continue;
      gallery.source = 'nhentai';
      out.push(gallery);
    } catch (error) {
      /* skip malformed */
    }
  }
  return out;
}

async function searchZeriMagazineIssue(issue) {
  const found = await searchZeriComics(issue, {
    maxCandidates: 30,
    maxPages: 1,
  });
  return (found || [])
    .filter((gallery) => isMagazineIssueResult(gallery, issue))
    .map((gallery) => ({ ...gallery, source: 'zeri' }));
}

async function hydrateMagazineSourceResults(source, results) {
  return mapLimit(results, 3, async (gallery) => {
    try {
      const full =
        source === 'zeri'
          ? await hydrateZeriCandidate(gallery, {
              // Magazine issues embed every page preview (several MB / ~20s),
              // so the default gallery timeout would abort before the page
              // finishes downloading.
              timeout: 60000,
              gmTimeout: 45000,
            })
          : await hydrateGalleryCandidate(gallery);
      if (full) {
        return source === 'nhentai'
          ? withCandidatePageUrls({ ...gallery, ...full, source })
          : { ...gallery, ...full, source };
      }
    } catch (error) {
      /* keep lightweight result */
    }
    return gallery;
  });
}

function magazineSearchRetryable(error) {
  const message = String(error?.message || '');
  const status =
    Number(error?.status) || Number((/HTTP (\d{3})/.exec(message) || [])[1] || 0);
  if (status === 403 || status === 429) return true;
  return /Failed to fetch|HTTP 40[34]|429|限流|超时|timed out|timeout/i.test(message);
}

function magazineSearchErrorText(error) {
  const message = String(error?.message || '请求失败');
  if (magazineSearchRetryable(error)) {
    if (/429|限流/.test(message)) return '被 nhentai 限流，可稍后重试';
    return '被 nhentai 拦截或网络异常，可稍后重试';
  }
  return message;
}

async function runMagazineSource(job) {
  try {
    return await job.run();
  } catch (error) {
    if (!magazineSearchRetryable(error)) throw error;
    await sleep(1500);
    return await job.run();
  }
}

async function searchMagazineMultiSource(issue, current, options = {}) {
  const { onProgress = () => {}, onPartial = null, sources: onlySources = null } =
    options;
  const sources = [];
  const results = [];
  const addResults = (source, list) => {
    const seen = new Set();
    for (const gallery of list || []) {
      const key = `${source}:${gallery.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({ ...gallery, source });
    }
  };
  const jobs = [
    {
      source: 'nhentai',
      label: 'nhentai',
      run: () => searchNhentaiMagazineIssue(issue),
    },
    {
      source: 'hentaizap',
      label: 'HentaiZap',
      run: async () => {
        const list = await searchHentaiZapIssue(issue, current, { onProgress });
        return (list || []).map((gallery) => ({
          ...gallery,
          source: 'hentaizap',
        }));
      },
    },
    {
      source: 'zeri',
      label: 'Zeri',
      run: () => searchZeriMagazineIssue(issue),
    },
  ].filter(
    (job) =>
      !Array.isArray(onlySources) ||
      !onlySources.length ||
      onlySources.includes(job.source),
  );
  await Promise.all(
    jobs.map(async (job) => {
      try {
        onProgress(`正在搜索 ${job.label} 杂志期号…`);
        const list = await runMagazineSource(job);
        sources.push({
          source: job.source,
          label: job.label,
          status: list.length ? 'ok' : 'empty',
          count: list.length,
          error: '',
        });
        addResults(job.source, list);
      } catch (error) {
        sources.push({
          source: job.source,
          label: job.label,
          status: 'error',
          count: 0,
          error: magazineSearchErrorText(error),
          retryable: magazineSearchRetryable(error),
        });
      }
    }),
  );

  // Show the quick search results first; heavy Zeri / nhentai detail pages are
  // hydrated afterwards and sent as a second update.
  const pendingSources = sources
    .filter(
      (source) =>
        (source.source === 'nhentai' || source.source === 'zeri') &&
        source.status === 'ok' &&
        source.count > 0,
    )
    .map((source) => source.source);
  for (const source of sources) {
    if (pendingSources.includes(source.source)) {
      source.status = 'loading';
      source.pending = true;
    }
  }
  if (pendingSources.length && typeof onPartial === 'function') {
    onPartial({
      results: results.map((gallery) => ({ ...gallery })),
      sources: sources.map((source) => ({ ...source })),
    });
  }

  if (pendingSources.length) {
    await Promise.all(
      pendingSources.map(async (source) => {
        const list = results.filter((gallery) => gallery.source === source);
        onProgress(`正在补全 ${source} 杂志详情…`);
        const hydrated = await hydrateMagazineSourceResults(source, list);
        const others = results.filter((gallery) => gallery.source !== source);
        results.length = 0;
        results.push(...others, ...hydrated);
        const sourceState = sources.find((item) => item.source === source);
        if (sourceState) {
          const complete = hydrated.some(
            (gallery) => gallery.pages > 0 && (gallery.pageUrls || []).length,
          );
          sourceState.status = complete ? 'ok' : 'error';
          sourceState.count = hydrated.length;
          sourceState.pending = false;
          sourceState.error = complete
            ? ''
            : '详情补全失败：未获取到页数或页面地址';
        }
        if (typeof onPartial === 'function') {
          onPartial({
            results: results.map((gallery) => ({ ...gallery })),
            sources: sources.map((source) => ({ ...source })),
          });
        }
      }),
    );
  }
  return { results, sources };
}


/* ===== src/19-jmcomic.js ===== */
/* ------------------------------------------------------------------ *
 * 18comic (jmcomic) source adapter.
 *
 * Uses the 18comic mobile API (JSON + AES-256-ECB), which avoids the
 * Cloudflare challenge on the HTML site. Protocol constants, the request
 * signing scheme and the image de-scramble algorithm are ported from
 * lanyeeee/jmcomic-downloader (MIT):
 *   https://github.com/lanyeeee/jmcomic-downloader
 *   - src-tauri/src/jm_client.rs
 *   - src-tauri/src/downloader/download_img_task.rs
 * Copyright (c) lanyeeee, used under the MIT License.
 * ------------------------------------------------------------------ */

const JM_SOURCE = '18comic';
const JM_SITE_FALLBACK = 'https://18comic.vip';
const JM_API_DOMAINS = [
  // Current APP API domains (2025/2026); old mirrors kept as fallbacks.
  'www.cdngwc.net',
  'www.cdngwc.club',
  'www.cdnutc.cc',
  'www.cdnbtd.cc',
  'www.cdnbea.net',
  'www.cdnzack.cc',
];
const JM_TOKEN_SECRET = '18comicAPP';
const JM_TOKEN_SECRET_2 = '18comicAPPContent';
const JM_DATA_SECRET = '185Hcomic3PAPP7R';
const JM_APP_VERSION = '2.0.13';
const JM_DEFAULT_SCRAMBLE_ID = 220980;
const JM_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';
const JM_IMAGE_DOMAINS = [
  'cdn-msp2.jmdanjonproxy.vip',
  'cdn-msp.jmdanjonproxy.vip',
  'cdn-msp.jmapiproxy3.cc',
  'cdn-msp2.jmapiproxy2.cc',
  'cdn-msp3.18comic.vip',
];
const JM_COVER_DOMAINS = [
  'cdn-msp.jmdanjonproxy.vip',
  'cdn-msp2.jmdanjonproxy.vip',
  'cdn-msp.jmapiproxy3.cc',
  'cdn-msp2.jmapiproxy2.cc',
  'cdn-msp3.18comic.vip',
];
const JM_DOMAIN_SERVER_URLS = [
  'https://rup4a04-c01.tos-ap-southeast-1.bytepluses.com/newsvr-2025.txt',
  'https://rup4a04-c02.tos-cn-hongkong.bytepluses.com/newsvr-2025.txt',
  'https://rup4a04-c03.tos-cn-beijing.bytepluses.com.cn/newsvr-2025.txt',
];
const JM_DOMAIN_SERVER_SECRET = 'diosfjckwpqpdfjkvnqQjsik';
const JM_DOMAIN_CACHE_KEY = 'nhd-jm-api-domains-v1';
const JM_DOMAIN_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const JM_MANUAL_DOMAIN_KEY = 'nhd-jm-api-domain-manual';
const JM_MANUAL_COOKIE_KEY = 'nhd-jm-cookie-manual';
const JM_IMAGE_FORMAT_KEY = 'nhd-jm-image-format';
let jmApiPreferredDomain = '';
let jmPreferredImageDomain = '';
let jmDynamicApiDomains = [];
let jmDomainRefreshPromise = null;
let jmCookieCache = { at: 0, value: '' };

function jmStorageGet(key, fallback) {
  try {
    return typeof GM_getValue === 'function' ? GM_getValue(key, fallback) : fallback;
  } catch (error) {
    return fallback;
  }
}

function jmStorageSet(key, value) {
  try {
    if (typeof GM_setValue === 'function') GM_setValue(key, value);
  } catch (error) {
    /* storage is optional */
  }
}

function jmNormDomain(value) {
  let text = String(value || '').trim().toLowerCase();
  if (!text) return '';
  text = text.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(text) ? text : '';
}

function jmManualApiDomain() {
  return jmNormDomain(jmStorageGet(JM_MANUAL_DOMAIN_KEY, ''));
}

function jmSetManualApiDomain(value) {
  const domain = jmNormDomain(value);
  jmStorageSet(JM_MANUAL_DOMAIN_KEY, domain);
  return domain;
}

function jmLoadCachedApiDomains() {
  const cache = jmStorageGet(JM_DOMAIN_CACHE_KEY, null);
  if (!cache || typeof cache !== 'object') return;
  const domains = Array.isArray(cache.domains)
    ? cache.domains.map(jmNormDomain).filter(Boolean)
    : [];
  if (domains.length) jmDynamicApiDomains = domains;
}

/** Decrypt the official domain-server payload (AES-256-ECB, key=md5(secret)). */
function jmDecryptDomainServerText(text) {
  const clean = String(text || '').trim().replace(/^\uFEFF/, '');
  if (!clean) return [];
  const cipher = jmBase64Decode(clean);
  if (!cipher || !cipher.length) return [];
  const keyHex = jmMd5Hex(JM_DOMAIN_SERVER_SECRET);
  const plain = jmAesEcbDecrypt(cipher, jmUtf8Bytes(keyHex));
  let bytes = plain;
  const padding = plain[plain.length - 1];
  if (padding >= 1 && padding <= 16 && padding <= plain.length) {
    bytes = plain.subarray(0, plain.length - padding);
  }
  const json = JSON.parse(jmUtf8Decode(bytes));
  const domains = [];
  for (const key of ['Setting', 'Server']) {
    for (const item of json[key] || []) {
      const domain = jmNormDomain(item);
      if (domain) domains.push(domain);
    }
  }
  for (const item of json.jm3_Server || []) {
    const domain = jmNormDomain(Array.isArray(item) ? item[0] : item);
    if (domain) domains.push(domain);
  }
  return [...new Set(domains)];
}

async function jmRefreshApiDomains(force = false) {
  jmLoadCachedApiDomains();
  const cache = jmStorageGet(JM_DOMAIN_CACHE_KEY, null);
  const fresh =
    cache &&
    Number(cache.at) > 0 &&
    Date.now() - Number(cache.at) < JM_DOMAIN_CACHE_TTL_MS;
  if (fresh && !force && jmDynamicApiDomains.length) return jmDynamicApiDomains;
  if (jmDomainRefreshPromise) return jmDomainRefreshPromise;
  jmDomainRefreshPromise = (async () => {
    for (const url of JM_DOMAIN_SERVER_URLS) {
      try {
        const text = await gmRequest(url, { responseType: 'text', timeout: 8000 });
        const domains = jmDecryptDomainServerText(text);
        if (domains.length) {
          jmDynamicApiDomains = domains;
          jmStorageSet(JM_DOMAIN_CACHE_KEY, { at: Date.now(), domains });
          return domains;
        }
      } catch (error) {
        /* try the next domain server */
      }
    }
    return jmDynamicApiDomains;
  })();
  try {
    return await jmDomainRefreshPromise;
  } finally {
    jmDomainRefreshPromise = null;
  }
}

function jmAllApiDomains() {
  const list = [
    ...new Set(
      [jmManualApiDomain(), ...jmDynamicApiDomains, ...JM_API_DOMAINS]
        .map(jmNormDomain)
        .filter(Boolean),
    ),
  ];
  return list.length ? list : ['www.cdngwc.net'];
}
jmLoadCachedApiDomains();

function jmManualCookie() {
  return String(jmStorageGet(JM_MANUAL_COOKIE_KEY, '') || '').trim();
}

function jmSetManualCookie(value) {
  const text = String(value || '').trim();
  jmStorageSet(JM_MANUAL_COOKIE_KEY, text);
  jmCookieCache = { at: 0, value: '' };
  return text;
}

function jmNormalizeCookie(text) {
  return [
    ...new Set(
      String(text || '')
        .split(/;\s*/)
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  ].join('; ');
}

async function jmCollectBrowserCookie() {
  const parts = [];
  try {
    if (typeof document !== 'undefined' && document.cookie) parts.push(document.cookie);
  } catch (error) {
    /* ignore */
  }
  if (typeof GM_cookie === 'function') {
    for (const domain of ['.18comic.vip', '18comic.vip', '.18comic.org', '18comic.org']) {
      try {
        const list = await new Promise((resolve) => {
          try {
            GM_cookie.list({ domain }, (cookies) =>
              resolve(Array.isArray(cookies) ? cookies : []),
            );
          } catch (error) {
            resolve([]);
          }
        });
        for (const cookie of list) {
          if (cookie && cookie.name) parts.push(`${cookie.name}=${cookie.value}`);
        }
      } catch (error) {
        /* ignore one domain */
      }
    }
  }
  return jmNormalizeCookie(parts.join('; '));
}

async function jmAuthCookieHeader() {
  const manual = jmManualCookie();
  if (manual) return manual;
  if (Date.now() - jmCookieCache.at < 5 * 60 * 1000) return jmCookieCache.value;
  const value = await jmCollectBrowserCookie();
  jmCookieCache = { at: Date.now(), value };
  return value;
}

function isJmHost() {
  return /(^|\.)(18comic|jmcomic)\.(vip|org|mobi|cc|art|net|pw)$/i.test(
    typeof location !== 'undefined' ? location.hostname : '',
  );
}

function jmSiteBase() {
  try {
    if (isJmHost()) return String(location.origin || JM_SITE_FALLBACK);
  } catch (error) {
    /* fall through */
  }
  return JM_SITE_FALLBACK;
}

function jmSearchUrl(keyword) {
  return `${jmSiteBase()}/search/photos?search_query=${encodeURIComponent(String(keyword || ''))}`;
}

/* --------------------------- MD5 / AES / base64 --------------------------- */

function jmMd5Hex(input) {
  const bytes = typeof input === 'string' ? jmUtf8Bytes(input) : new Uint8Array(input);
  const bitLength = bytes.length * 8;
  const paddedLength = (((bytes.length + 8) >> 6) + 1) << 6;
  const buffer = new Uint8Array(paddedLength);
  buffer.set(bytes);
  buffer[bytes.length] = 0x80;
  const view = new DataView(buffer.buffer);
  view.setUint32(paddedLength - 8, bitLength >>> 0, true);
  view.setUint32(paddedLength - 4, Math.floor(bitLength / 0x100000000), true);

  let aa = 0x67452301;
  let bb = 0xefcdab89;
  let cc = 0x98badcfe;
  let dd = 0x10325476;
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4,
    11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6,
    10, 15, 21,
  ];
  const k = new Uint32Array(64);
  for (let i = 0; i < 64; i += 1) {
    k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }
  const words = new Uint32Array(16);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) words[i] = view.getUint32(offset + i * 4, true);
    let [a, b, c, d] = [aa, bb, cc, dd];
    for (let i = 0; i < 64; i += 1) {
      let f;
      let g;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const tmp = d;
      d = c;
      c = b;
      const sum = (a + f + k[i] + words[g]) >>> 0;
      b = (b + ((sum << s[i]) | (sum >>> (32 - s[i])))) >>> 0;
      a = tmp;
    }
    aa = (aa + a) >>> 0;
    bb = (bb + b) >>> 0;
    cc = (cc + c) >>> 0;
    dd = (dd + d) >>> 0;
  }
  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, aa, true);
  outView.setUint32(4, bb, true);
  outView.setUint32(8, cc, true);
  outView.setUint32(12, dd, true);
  return Array.from(out, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function jmUtf8Bytes(text) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(text);
  const out = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code < 0x80) out.push(code);
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0xd800 || code >= 0xe000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      const next = text.charCodeAt((i += 1));
      const point = 0x10000 + ((code & 0x3ff) << 10) + (next & 0x3ff);
      out.push(
        0xf0 | (point >> 18),
        0x80 | ((point >> 12) & 0x3f),
        0x80 | ((point >> 6) & 0x3f),
        0x80 | (point & 0x3f),
      );
    }
  }
  return new Uint8Array(out);
}

function jmUtf8Decode(bytes) {
  if (typeof TextDecoder === 'function') return new TextDecoder().decode(bytes);
  let text = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i];
    if (byte < 0x80) text += String.fromCharCode(byte);
    else if (byte < 0xe0) {
      text += String.fromCharCode(((byte & 0x1f) << 6) | (bytes[(i += 1)] & 0x3f));
    } else if (byte < 0xf0) {
      text += String.fromCharCode(
        ((byte & 0x0f) << 12) | ((bytes[(i += 1)] & 0x3f) << 6) | (bytes[(i += 1)] & 0x3f),
      );
    } else {
      const point =
        ((byte & 0x07) << 18) |
        ((bytes[(i += 1)] & 0x3f) << 12) |
        ((bytes[(i += 1)] & 0x3f) << 6) |
        (bytes[(i += 1)] & 0x3f);
      const offset = point - 0x10000;
      text += String.fromCharCode(0xd800 + (offset >> 10), 0xdc00 + (offset & 0x3ff));
    }
  }
  return text;
}

const JM_BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function jmBase64Decode(input) {
  const clean = String(input).replace(/[^A-Za-z0-9+/=]/g, '');
  const out = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    if (char === '=') break;
    const value = JM_BASE64_CHARS.indexOf(char);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

/** Generate AES S-box deterministically (FIPS-197 affine transform). */
function jmBuildAesSbox() {
  const sbox = new Uint8Array(256);
  const rotl = (value, shift) => ((value << shift) | (value >>> (8 - shift))) & 0xff;
  let p = 1;
  let q = 1;
  do {
    p = (p ^ (p << 1) ^ ((p & 0x80) ? 0x1b : 0)) & 0xff;
    q = (q ^ (q << 1)) & 0xff;
    q = (q ^ (q << 2)) & 0xff;
    q = (q ^ (q << 4)) & 0xff;
    if (q & 0x80) q = (q ^ 0x09) & 0xff;
    const x = (q ^ rotl(q, 1) ^ rotl(q, 2) ^ rotl(q, 3) ^ rotl(q, 4)) & 0xff;
    sbox[p] = (x ^ 0x63) & 0xff;
  } while (p !== 1);
  sbox[0] = 0x63;
  return sbox;
}

const JM_AES_SBOX = jmBuildAesSbox();
const JM_AES_INV_SBOX = (() => {
  const out = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) out[JM_AES_SBOX[i]] = i;
  return out;
})();

function jmGmul(a, b) {
  let result = 0;
  let value = a;
  let factor = b;
  for (let i = 0; i < 8; i += 1) {
    if (factor & 1) result ^= value;
    const high = value & 0x80;
    value = (value << 1) & 0xff;
    if (high) value ^= 0x1b;
    factor >>= 1;
  }
  return result;
}

function jmAesExpandKey(key) {
  const nk = key.length / 4;
  const nr = nk + 6;
  const words = 4 * (nr + 1);
  const w = new Uint8Array(words * 4);
  w.set(key);
  let rcon = 1;
  for (let i = nk; i < words; i += 1) {
    const temp = Array.from(w.subarray((i - 1) * 4, i * 4));
    if (i % nk === 0) {
      const first = temp[0];
      temp[0] = JM_AES_SBOX[temp[1]] ^ rcon;
      temp[1] = JM_AES_SBOX[temp[2]];
      temp[2] = JM_AES_SBOX[temp[3]];
      temp[3] = JM_AES_SBOX[first];
      rcon = jmGmul(rcon, 2);
    } else if (nk > 6 && i % nk === 4) {
      for (let j = 0; j < 4; j += 1) temp[j] = JM_AES_SBOX[temp[j]];
    }
    for (let j = 0; j < 4; j += 1) {
      w[i * 4 + j] = w[(i - nk) * 4 + j] ^ temp[j];
    }
  }
  return { words, w, nr };
}

function jmAesAddRoundKey(state, w, round) {
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      state[column * 4 + row] ^= w[(round * 4 + column) * 4 + row];
    }
  }
}

function jmAesInvShiftRows(state) {
  for (let row = 1; row < 4; row += 1) {
    const values = [0, 1, 2, 3].map((column) => state[column * 4 + row]);
    for (let column = 0; column < 4; column += 1) {
      state[((column + row) % 4) * 4 + row] = values[column];
    }
  }
}

function jmAesInvSubBytes(state) {
  for (let i = 0; i < 16; i += 1) state[i] = JM_AES_INV_SBOX[state[i]];
}

function jmAesInvMixColumns(state) {
  for (let column = 0; column < 4; column += 1) {
    const a0 = state[column * 4];
    const a1 = state[column * 4 + 1];
    const a2 = state[column * 4 + 2];
    const a3 = state[column * 4 + 3];
    state[column * 4] = jmGmul(a0, 14) ^ jmGmul(a1, 11) ^ jmGmul(a2, 13) ^ jmGmul(a3, 9);
    state[column * 4 + 1] = jmGmul(a0, 9) ^ jmGmul(a1, 14) ^ jmGmul(a2, 11) ^ jmGmul(a3, 13);
    state[column * 4 + 2] = jmGmul(a0, 13) ^ jmGmul(a1, 9) ^ jmGmul(a2, 14) ^ jmGmul(a3, 11);
    state[column * 4 + 3] = jmGmul(a0, 11) ^ jmGmul(a1, 13) ^ jmGmul(a2, 9) ^ jmGmul(a3, 14);
  }
}

function jmAesDecryptBlock(block, keySchedule) {
  const { w, nr } = keySchedule;
  const state = Array.from(block);
  jmAesAddRoundKey(state, w, nr);
  for (let round = nr - 1; round >= 1; round -= 1) {
    jmAesInvShiftRows(state);
    jmAesInvSubBytes(state);
    jmAesAddRoundKey(state, w, round);
    jmAesInvMixColumns(state);
  }
  jmAesInvShiftRows(state);
  jmAesInvSubBytes(state);
  jmAesAddRoundKey(state, w, 0);
  return new Uint8Array(state);
}

function jmAesEcbDecrypt(cipherBytes, keyBytes) {
  const schedule = jmAesExpandKey(keyBytes);
  const out = new Uint8Array(cipherBytes.length);
  for (let offset = 0; offset + 16 <= cipherBytes.length; offset += 16) {
    out.set(jmAesDecryptBlock(cipherBytes.subarray(offset, offset + 16), schedule), offset);
  }
  return out;
}

/** AES-256-ECB payload used by the 18comic mobile API. */
function jmDecryptPayload(ts, base64Data) {
  const keyHex = jmMd5Hex(`${ts}${JM_DATA_SECRET}`);
  const key = jmUtf8Bytes(keyHex);
  const plain = jmAesEcbDecrypt(jmBase64Decode(base64Data), key);
  const padding = plain[plain.length - 1];
  if (padding >= 1 && padding <= 16 && padding <= plain.length) {
    return plain.subarray(0, plain.length - padding);
  }
  return plain;
}

/* ------------------------------- API client ------------------------------- */

function jmDomainOrder() {
  const list = jmAllApiDomains();
  const preferred = Math.max(0, list.indexOf(jmApiPreferredDomain));
  return list.slice(preferred).concat(list.slice(0, preferred));
}

function jmRememberDomain(domain) {
  if (jmAllApiDomains().includes(domain)) jmApiPreferredDomain = domain;
}

function jmQueryString(query) {
  return Object.entries(query || {})
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
}

async function jmApiFetch(path, query = {}, options = {}) {
  await jmRefreshApiDomains();
  const ts = Math.floor(Date.now() / 1000);
  const secret = options.secret2 ? JM_TOKEN_SECRET_2 : JM_TOKEN_SECRET;
  const token = jmMd5Hex(`${ts}${secret}`);
  const qs = jmQueryString(query);
  const domains = jmDomainOrder();
  const failures = [];
  let lastError = null;
  const cookie = await jmAuthCookieHeader();
  for (const domain of domains) {
    const url = `https://${domain}${path}${qs ? `?${qs}` : ''}`;
    try {
      const response = await gmRequest(url, {
        method: 'GET',
        responseType: 'text',
        timeout: options.timeout || 25000,
        headers: {
          token,
          tokenparam: `${ts},${JM_APP_VERSION}`,
          'User-Agent': JM_USER_AGENT,
          ...(cookie ? { Cookie: cookie } : {}),
        },
        signal: options.signal || null,
      });
      const text = String(response || '').replace(/^\uFEFF/, '');
      if (options.rawHtml) {
        jmRememberDomain(domain);
        return text;
      }
      const body = JSON.parse(text);
      if (Number(body.code) !== 200) {
        throw new Error(`18comic 接口 ${path} 返回 code=${body.code}`);
      }
      if (typeof body.data !== 'string' || !body.data) {
        throw new Error(`18comic 接口 ${path} 没有数据`);
      }
      const json = JSON.parse(jmUtf8Decode(jmDecryptPayload(ts, body.data)));
      if (json && json.redirect_aid) {
        return jmApiFetch(
          '/album',
          { id: json.redirect_aid },
          { ...options, require: undefined },
        );
      }
      // Some mirrors answer code=200 with an empty/incomplete object (e.g.
      // images: []). Treat that as a failed domain and keep trying.
      if (options.require && !options.require(json)) {
        throw new Error('镜像返回空数据');
      }
      jmRememberDomain(domain);
      return json;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      failures.push(`${domain}: ${reason}`);
      lastError = new Error(`${domain}: ${reason}`);
    }
  }
  const summary = failures.slice(0, 3).join('；');
  throw new Error(
    `18comic 接口连接失败（${failures.length} 个域名）${summary ? `：${summary}` : ''}` +
      '；可在「更多 → 18comic 域名」手动填写当前可用域名',
  );
}

async function jmApiGet(path, query, options) {
  return jmApiFetch(path, query, options);
}

async function jmApiScrambleId(chapterId) {
  try {
    const ts = Math.floor(Date.now() / 1000);
    const html = await jmApiFetch(
      '/chapter_view_template',
      {
        id: chapterId,
        v: ts,
        mode: 'vertical',
        page: 0,
        app_img_shunt: 1,
        express: 'off',
      },
      { secret2: true, rawHtml: true, timeout: 20000 },
    );
    const match = /var\s+scramble_id\s*=\s*(\d+)/.exec(html);
    return match ? Number(match[1]) : JM_DEFAULT_SCRAMBLE_ID;
  } catch (error) {
    return JM_DEFAULT_SCRAMBLE_ID;
  }
}

/* ----------------------------- page / gallery ----------------------------- */

function jmCurrentChapterId() {
  const match = /^\/photo\/(\d+)/.exec(
    typeof location !== 'undefined' ? location.pathname : '',
  );
  return match ? Number(match[1]) : 0;
}

function jmCurrentAlbumId() {
  const match = /^\/album\/(\d+)/.exec(
    typeof location !== 'undefined' ? location.pathname : '',
  );
  return match ? Number(match[1]) : 0;
}

function jmAlbumIdFromPage() {
  try {
    const html = String(document.documentElement?.innerHTML || '');
    const patterns = [
      /var\s+aid\s*=\s*(\d+)/,
      /\baid\s*[:=]\s*(\d+)/,
      /\/album\/(\d+)/,
    ];
    for (const pattern of patterns) {
      const match = pattern.exec(html);
      if (match) return Number(match[1]);
    }
  } catch (error) {
    /* ignore */
  }
  return 0;
}

async function jmLoadAlbumFor(albumId, chapterId) {
  const candidates = [albumId, chapterId].filter((value) => Number(value) > 0);
  for (const candidate of candidates) {
    try {
      const album = await jmApiGet('/album', { id: candidate }, { timeout: 20000 });
      if (album && (album.name || (album.author || []).length)) return album;
    } catch (error) {
      /* try next candidate */
    }
  }
  return null;
}

function jmFileExt(file) {
  const match = /\.([a-z0-9]{2,5})$/i.exec(String(file || ''));
  return match ? match[1].toLowerCase() : 'jpg';
}

function jmFileStem(file) {
  return String(file || '').replace(/\.[a-z0-9]{2,5}$/i, '');
}

/** Ported from download_img_task.rs (MIT, lanyeeee/jmcomic-downloader). */
function jmBlockNum(scrambleId, chapterId, filenameNoExt) {
  const id = Number(chapterId) || 0;
  const scramble = Number(scrambleId) || 0;
  if (!scramble || id < scramble) return 0;
  if (id < 268850) return 10;
  const modulo = id < 421926 ? 10 : 8;
  const hex = jmMd5Hex(`${id}${filenameNoExt}`);
  const code = hex.charCodeAt(hex.length - 1);
  return (code % modulo) * 2 + 2;
}

/**
 * Reorder scrambled strips. Pure pixel version of stitch_img(): source strips
 * are stored bottom-up, target writes them top-down with the remainder rows
 * attached to the first strip.
 */
function jmStitchRgba(width, height, blockNum, rgba) {
  const blocks = Number(blockNum) || 0;
  if (blocks < 2 || width <= 0 || height <= 0) return rgba;
  const out = new Uint8ClampedArray(rgba.length);
  const rowBytes = width * 4;
  const remainder = height % blocks;
  for (let index = 0; index < blocks; index += 1) {
    let blockHeight = Math.floor(height / blocks);
    const srcYStart = height - blockHeight * (index + 1) - remainder;
    let dstYStart = blockHeight * index;
    if (index === 0) blockHeight += remainder;
    else dstYStart += remainder;
    for (let row = 0; row < blockHeight; row += 1) {
      const srcOffset = (srcYStart + row) * rowBytes;
      const dstOffset = (dstYStart + row) * rowBytes;
      out.set(rgba.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
    }
  }
  return out;
}

function jmTagList(value) {
  if (Array.isArray(value)) {
    return value.map((item) => oneLine(String(item))).filter(Boolean);
  }
  return String(value || '')
    .split(/[,，、\s]+/)
    .map((item) => oneLine(item))
    .filter(Boolean);
}

function jmLanguagesFromText(text) {
  const value = String(text || '');
  const out = [];
  if (/中文|漢化|汉化|繁中|繁體|翻译|翻譯|简中/i.test(value)) out.push('chinese');
  if (/日文|日本語|raw|生肉/i.test(value)) out.push('japanese');
  if (/\benglish\b|英文/i.test(value)) out.push('english');
  return out;
}

function jmImageUrl(chapterId, file) {
  const host = jmPreferredImageDomain || JM_IMAGE_DOMAINS[0];
  return `https://${host}/media/photos/${chapterId}/${encodeURIComponent(file)}`;
}

function jmCoverUrl(albumId) {
  return albumId
    ? `https://${JM_COVER_DOMAINS[0]}/media/albums/${albumId}.jpg`
    : '';
}

function jmBuildGallery(album, chapter, scrambleId, chapterIdHint) {
  if (!chapter || !Array.isArray(chapter.images) || !chapter.images.length) return null;
  const chapterId = Number(chapter.id) || Number(chapterIdHint) || 0;
  const albumId = Number(album?.id) || Number(chapter.series_id) || 0;
  const name = oneLine(String(album?.name || chapter.name || ''));
  if (!name || !chapterId) return null;

  const files = chapter.images.map((file) => String(file)).filter(Boolean);
  const authors = (album?.author || [])
    .map((author) => oneLine(String(author)))
    .filter(Boolean);
  const tags = authors.map((author) => ({
    id: 0,
    type: 'artist',
    name: author,
    slug: '',
    url: jmSearchUrl(author),
  }));
  for (const work of album?.works || []) {
    const value = oneLine(String(work));
    if (value) tags.push({ id: 0, type: 'parody', name: value, slug: '', url: jmSearchUrl(value) });
  }
  for (const tag of album?.tags || []) {
    const value = oneLine(String(tag));
    if (value) tags.push({ id: 0, type: 'tag', name: value, slug: '', url: jmSearchUrl(value) });
  }
  const languages = jmLanguagesFromText(
    `${name} ${jmTagList(album?.tags).join(' ')} ${jmTagList(chapter.tags).join(' ')}`,
  );
  if (languages.length) {
    tags.push({
      id: 0,
      type: 'language',
      name: languages[0] === 'chinese' ? '中文' : languages[0] === 'japanese' ? '日文' : '英文',
      slug: '',
      url: '',
    });
  }
  const site = jmSiteBase();
  const pageUrls = files.map((file) => jmImageUrl(chapterId, file));
  const blockNums = files.map((file) => jmBlockNum(scrambleId, chapterId, jmFileStem(file)));
  const pageExts = files.map((file) => (jmFileExt(file) === 'gif' ? 'gif' : 'jpg'));
  const cover = jmCoverUrl(albumId);

  return {
    id: chapterId,
    source: JM_SOURCE,
    media_id: '',
    sourceUrl: `${site}/photo/${chapterId}/`,
    url: `${site}/photo/${chapterId}/`,
    webUrl: `${site}/photo/${chapterId}/`,
    englishTitle: name,
    japaneseTitle: name,
    title: { english: name, japanese: name, pretty: name },
    pages: files.length,
    pageUrls,
    images: {
      pages: files.map(() => ({ t: 'jpg' })),
      cover: { t: 'jpg' },
    },
    tags,
    groups: [],
    artists: authors,
    artistGuessed: false,
    languages,
    coverUrl: cover,
    thumbUrl: cover,
    uncensored: /無修正|无修正|decensored|無碼|无码/i.test(name),
    isFavorite: !!chapter.is_favorite,
    jm: {
      chapterId,
      albumId,
      scrambleId: Number(scrambleId) || JM_DEFAULT_SCRAMBLE_ID,
      files,
      blockNums,
      pageExts,
    },
  };
}

async function jmFetchChapterData(chapterId) {
  try {
    return await jmApiGet(
      '/chapter',
      { id: chapterId },
      {
        timeout: 20000,
        require: (data) => Array.isArray(data?.images) && data.images.length > 0,
      },
    );
  } catch (error) {
    throw new Error(
      '18comic 章节信息读取失败：所有镜像都没有返回图片；该章节可能需要登录/购买，或暂不可用。' +
        '（如需登录，可在「更多 → 18comic 登录」填入 Cookie）',
    );
  }
}

async function loadJmGallery(id) {
  const albumPageId = jmCurrentAlbumId();
  if (albumPageId) {
    const album = await jmApiGet('/album', { id: albumPageId }, { timeout: 20000 });
    const chapters = Array.isArray(album?.series) ? album.series : [];
    const chapterIds = chapters
      .map((item) => Number(item?.id))
      .filter(Boolean)
      .slice(0, 3);
    const candidates = chapterIds.length ? chapterIds : [albumPageId];
    let chapter = null;
    let chapterId = 0;
    for (const candidate of candidates) {
      try {
        chapter = await jmFetchChapterData(candidate);
        chapterId = candidate;
        break;
      } catch (error) {
        /* try the next chapter: paid albums sometimes lock the first one */
      }
    }
    if (!chapter) throw new Error('18comic 专辑章节都不可用；可能需要登录/购买。');
    const scrambleId = await jmApiScrambleId(chapterId);
    const gallery = jmBuildGallery(album, chapter, scrambleId, chapterId);
    if (!gallery) throw new Error('18comic 专辑信息解析失败。');
    gallery.jm.albumId = albumPageId;
    gallery.jm.albumPage = true;
    gallery.jm.chapterIds = chapters
      .map((item) => Number(item?.id))
      .filter(Boolean);
    return gallery;
  }
  const chapterId = Number(id) || jmCurrentChapterId();
  if (!chapterId) {
    throw new Error('18comic 页面识别失败：请在作品章节页打开。');
  }
  const chapter = await jmFetchChapterData(chapterId);
  const album = await jmLoadAlbumFor(jmAlbumIdFromPage(), chapterId);
  const scrambleId = await jmApiScrambleId(chapterId);
  const gallery = jmBuildGallery(album, chapter, scrambleId, chapterId);
  if (!gallery) throw new Error('18comic 作品信息解析失败。');
  return gallery;
}

function jmSearchResultGallery(item) {
  const id = Number(item?.id) || 0;
  if (!id) return null;
  const name = oneLine(String(item?.name || ''));
  if (!name) return null;
  const artists = String(item?.author || '')
    .split(/\s*[,，、]\s*/)
    .map((value) => oneLine(value))
    .filter(Boolean);
  const image = String(item?.image || '');
  const cover =
    image && /^https?:\/\//i.test(image)
      ? image
      : image
        ? `https://${JM_COVER_DOMAINS[0]}/${image.replace(/^\/+/, '')}`
        : jmCoverUrl(id);
  return {
    id,
    source: JM_SOURCE,
    englishTitle: name,
    japaneseTitle: name,
    title: { english: name, japanese: name, pretty: name },
    pages: 0,
    pageUrls: [],
    images: { pages: [] },
    tags: artists.map((artist) => ({
      id: 0,
      type: 'artist',
      name: artist,
      slug: '',
      url: jmSearchUrl(artist),
    })),
    groups: [],
    artists,
    languages: jmLanguagesFromText(name),
    coverUrl: cover,
    thumbUrl: cover,
    url: `${jmSiteBase()}/photo/${id}/`,
    sourceUrl: `${jmSiteBase()}/photo/${id}/`,
    lightweight: true,
    jm: { albumId: id },
  };
}

function jmRelatedGallery(item) {
  return jmSearchResultGallery(item);
}

function jmChapterGallery(chapter, albumId = 0) {
  const id = Number(chapter?.id) || 0;
  if (!id) return null;
  const name = oneLine(String(chapter.name || `第 ${id} 章`));
  return {
    id,
    source: JM_SOURCE,
    englishTitle: name,
    japaneseTitle: name,
    title: { english: name, japanese: name, pretty: name },
    pages: 0,
    pageUrls: [],
    images: { pages: [] },
    tags: [],
    groups: [],
    artists: [],
    languages: jmLanguagesFromText(name),
    coverUrl: '',
    thumbUrl: '',
    url: `${jmSiteBase()}/photo/${id}/`,
    sourceUrl: `${jmSiteBase()}/photo/${id}/`,
    lightweight: true,
    jm: { chapterId: id, albumId: Number(albumId) || 0 },
  };
}

/** Resolve one lightweight 18comic candidate (chapter / album / search hit). */
async function jmHydrateGallery(gallery) {
  if (!gallery) throw new Error('缺少 18comic 作品信息');
  let albumId = Number(gallery.jm?.albumId) || 0;
  let chapterId = Number(gallery.jm?.chapterId) || 0;
  let album = null;
  if (albumId) {
    album = await jmApiGet('/album', { id: albumId }, { timeout: 20000 }).catch(() => null);
  }
  if (!chapterId) {
    let albumData = album;
    if (!albumData) {
      albumData = await jmApiGet('/album', { id: gallery.id }, { timeout: 20000 }).catch(() => null);
    }
    if (albumData) {
      album = albumData;
      albumId = Number(albumData.id) || albumId || Number(gallery.id);
      const chapters = Array.isArray(albumData.series) ? albumData.series : [];
      chapterId = Number(chapters[0]?.id) || albumId || Number(gallery.id);
    } else {
      chapterId = Number(gallery.id);
    }
  }
  return jmHydrateChapter(album, chapterId, albumId);
}

async function jmHydrateChapter(album, chapterId, albumId = 0) {
  const chapter = await jmFetchChapterData(chapterId);
  const scrambleId = await jmApiScrambleId(chapterId);
  const full = jmBuildGallery(album, chapter, scrambleId, chapterId);
  if (!full) throw new Error('18comic 作品信息解析失败。');
  full.jm.albumId = Number(album?.id) || albumId || full.jm.albumId;
  return full;
}

/** Merge several chapter galleries into one downloadable album gallery. */
function jmCombineChapterGalleries(album, entries) {
  if (!Array.isArray(entries) || !entries.length) return null;
  const built = entries
    .map((entry) =>
      jmBuildGallery(album, entry.chapter, entry.scrambleId, entry.chapter?.id),
    )
    .filter(Boolean);
  if (!built.length) return null;
  const first = built[0];
  const files = [];
  const blockNums = [];
  const pageExts = [];
  const pageUrls = [];
  const chapterIds = [];
  for (const gallery of built) {
    const pageCount = (gallery.pageUrls || []).length;
    files.push(...(gallery.jm.files || []));
    blockNums.push(...(gallery.jm.blockNums || []));
    pageExts.push(...(gallery.jm.pageExts || []));
    pageUrls.push(...(gallery.pageUrls || []));
    for (let index = 0; index < pageCount; index += 1) {
      chapterIds.push(gallery.jm.chapterId);
    }
  }
  const name = oneLine(String(album?.name || first.englishTitle || '18comic album'));
  return {
    ...first,
    id: Number(album?.id) || first.id,
    englishTitle: name,
    japaneseTitle: name,
    title: { english: name, japanese: name, pretty: name },
    pages: files.length,
    pageUrls,
    images: {
      pages: files.map(() => ({ t: 'jpg' })),
      cover: { t: 'jpg' },
    },
    jm: {
      ...first.jm,
      albumId: Number(album?.id) || first.jm.albumId,
      chapterIds,
      files,
      blockNums,
      pageExts,
      combined: true,
      albumPage: true,
    },
  };
}

/** Fetch every available chapter of an album and merge them into one gallery. */
async function jmBuildAlbumCombinedGallery(albumId) {
  const album = await jmApiGet('/album', { id: albumId }, { timeout: 20000 });
  const chapters = Array.isArray(album?.series) ? album.series : [];
  if (!chapters.length) throw new Error('18comic 专辑没有章节列表。');
  const entries = [];
  for (const item of chapters) {
    const chapterId = Number(item?.id);
    if (!chapterId) continue;
    try {
      const chapter = await jmFetchChapterData(chapterId);
      const scrambleId = await jmApiScrambleId(chapterId);
      entries.push({ chapter, scrambleId });
    } catch (error) {
      /* locked/paid chapter: skip, keep the rest */
    }
  }
  if (!entries.length) {
    throw new Error('18comic 专辑没有可用章节（可能需要登录/购买）。');
  }
  const combined = jmCombineChapterGalleries(album, entries);
  if (!combined) throw new Error('18comic 专辑合并失败。');
  return combined;
}

async function jmSearchGalleries(terms, limit = 2) {
  const found = new Map();
  const unique = [...new Set((terms || []).map((term) => oneLine(String(term || ''))).filter((term) => charLength(term) >= 2))].slice(0, limit);
  for (const term of unique) {
    try {
      const data = await jmApiGet(
        '/search',
        { main_tag: 0, search_query: term, page: 1, o: 'mr' },
        { timeout: 25000 },
      );
      for (const item of data?.content || []) {
        const gallery = jmSearchResultGallery(item);
        if (gallery) found.set(String(gallery.id), gallery);
      }
    } catch (error) {
      /* one keyword can fail; keep the others */
    }
  }
  return [...found.values()];
}

function jmAuthorKey(value) {
  return oneLine(String(value || ''))
    .toLowerCase()
    .replace(/[^0-9a-z\u3040-\u30ff\u4e00-\u9fff]/g, '');
}

/** True when the result's author field really names the searched author. */
function jmGalleryMatchesAuthor(gallery, author) {
  const current = jmAuthorKey(author);
  if (!current) return false;
  const names = (gallery?.artists || []).map(jmAuthorKey).filter(Boolean);
  if (!names.length) return false;
  // 18comic often writes authors as "group (artist)" or "circle(artist)";
  // after punctuation stripping that becomes "...artist", so an endsWith
  // match is the reliable signal (and rejects "だんちょねこ" vs "だんちょ").
  return names.some((name) => name === current || name.endsWith(current));
}

function jmTitleKey(value) {
  return oneLine(String(value || ''))
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^0-9a-z\u3040-\u30ff\u4e00-\u9fff]/g, '');
}

function jmTitlesLikelySame(left, right) {
  const a = jmTitleKey(left);
  const b = jmTitleKey(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const short = a.length <= b.length ? a : b;
  const long = a.length <= b.length ? b : a;
  return short.length >= 8 && short.length / long.length >= 0.7 && long.includes(short);
}

async function discoverJmVariants(current, options = {}) {
  const onProgress = options.onProgress || (() => {});
  const isJmCurrent = current?.source === JM_SOURCE;
  const albumId = Number(current?.jm?.albumId) || 0;
  if (!isJmCurrent) {
    // Searching from another source: use the 18comic API search directly.
    const terms = buildTitleSearchTerms(current);
    onProgress('18comic：搜索标题与作者…');
    const keywords = [
      terms.japaneseCore,
      terms.englishCore,
      terms.group,
      (current?.artists || [])[0],
    ].filter(Boolean);
    const found = await jmSearchGalleries(keywords, 3);
    onProgress(`18comic：找到 ${found.length} 个候选`);
    return {
      translations: [],
      compilations: [],
      series: [],
      related: [],
      highRelated: [],
      lowRelated: [],
      sameAuthor: [],
      titleOnly: found,
      magazineIssues: [],
      authorMagazineIssues: [],
      seriesBase: '',
      errors: [],
    };
  }
  onProgress('18comic：读取同系列、相关作品与同作者…');
  let album = null;
  if (albumId) {
    album = await jmApiGet('/album', { id: albumId }, { timeout: 20000 }).catch(() => null);
  }
  const series = (album?.series || [])
    .map((chapter) => jmChapterGallery(chapter, albumId))
    .filter((gallery) => gallery && String(gallery.id) !== String(current?.id));
  const related = (album?.related_list || []).map(jmRelatedGallery).filter(Boolean);
  let sameAuthor = [];
  let translations = [];
  const authors = (current?.artists || []).slice(0, 2);
  if (authors.length) {
    const found = await jmSearchGalleries(authors, 2);
    const seen = new Set();
    for (const gallery of found) {
      const id = String(gallery.id);
      if (id === String(current?.id) || seen.has(id)) continue;
      seen.add(id);
      const sameTitle =
        jmTitlesLikelySame(current?.englishTitle, gallery.englishTitle) ||
        jmTitlesLikelySame(current?.japaneseTitle, gallery.japaneseTitle);
      if (sameTitle) translations.push(gallery);
      else if (authors.some((author) => jmGalleryMatchesAuthor(gallery, author))) {
        sameAuthor.push(gallery);
      }
    }
  }
  onProgress(
    `18comic：同系列 ${series.length} 章、相关 ${related.length} 个、同作者 ${sameAuthor.length} 个、其他版本 ${translations.length} 个`,
  );
  return {
    translations,
    compilations: [],
    series,
    related: [],
    highRelated: [],
    lowRelated: [],
    sameAuthor,
    titleOnly: related,
    magazineIssues: [],
    authorMagazineIssues: [],
    seriesBase: '',
    errors: [],
  };
}

/* ------------------------------ image download ----------------------------- */

function jmLoadImageElement(blob) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(blob);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('18comic 图片解码失败'));
    };
    image.src = url;
  });
}

async function jmCanvasToImage(canvas, format = 'jpeg') {
  const type = format === 'png' ? 'image/png' : 'image/jpeg';
  const options = type === 'image/jpeg' ? { type, quality: 0.92 } : { type };
  if (typeof canvas.convertToBlob === 'function') {
    const blob = await canvas.convertToBlob(options);
    return new Uint8Array(await blob.arrayBuffer());
  }
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error('18comic 图片编码失败'))),
      type,
      type === 'image/jpeg' ? 0.92 : undefined,
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function jmDescrambleToImage(bytes, blockNum, format = 'jpeg') {
  const blob = new Blob([bytes], { type: 'image/webp' });
  const source =
    typeof createImageBitmap === 'function'
      ? await createImageBitmap(blob)
      : await jmLoadImageElement(blob);
  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  if (!width || !height) throw new Error('18comic 图片尺寸读取失败');
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0);
  if (typeof source.close === 'function') source.close();
  const imageData = context.getImageData(0, 0, width, height);
  const stitched = jmStitchRgba(width, height, blockNum, imageData.data);
  context.putImageData(new ImageData(stitched, width, height), 0, 0);
  return jmCanvasToImage(canvas, format);
}

async function jmDescrambleToJpeg(bytes, blockNum) {
  return jmDescrambleToImage(bytes, blockNum, 'jpeg');
}

function jmImageOutputFormat() {
  try {
    const value = String(
      typeof GM_getValue === 'function'
        ? GM_getValue(JM_IMAGE_FORMAT_KEY, 'jpeg')
        : 'jpeg',
    );
    return value === 'png' ? 'png' : 'jpeg';
  } catch (error) {
    return 'jpeg';
  }
}

function jmSetImageOutputFormat(value) {
  const format = String(value) === 'png' ? 'png' : 'jpeg';
  try {
    if (typeof GM_setValue === 'function') GM_setValue(JM_IMAGE_FORMAT_KEY, format);
  } catch (error) {
    /* storage is optional */
  }
  return format;
}

async function jmFetchPageBytes(gallery, index, ctrl) {
  const jm = gallery?.jm || {};
  const files = Array.isArray(jm.files) ? jm.files : [];
  const file = files[index];
  if (!file) throw new Error(`18comic 缺少第 ${index + 1} 页地址`);
  const chapterId = Number(jm.chapterId) || 0;
  const primary = String(gallery.pageUrls?.[index] || '');
  const pageChapterId = Number(jm.chapterIds?.[index]) || chapterId;
  const urls = [];
  if (primary) urls.push(primary);
  if (pageChapterId) {
    for (const host of [jmPreferredImageDomain, ...JM_IMAGE_DOMAINS].filter(Boolean)) {
      const url = `https://${host}/media/photos/${pageChapterId}/${encodeURIComponent(file)}`;
      if (!urls.includes(url)) urls.push(url);
    }
  }
  let bytes = null;
  let lastError = null;
  for (const url of urls) {
    try {
      const buffer = await withRateLimitRetry(
        () =>
          gmRequest(url, {
            responseType: 'arraybuffer',
            timeout: 30000,
            signal: ctrl,
            headers: {
              Accept: 'image/webp,image/apng,image/*,*/*;q=0.8',
              'User-Agent': JM_USER_AGENT,
            },
          }),
        { ctrl },
      );
      let candidate = toUint8Array(buffer);
      if (!candidate && buffer && typeof buffer.arrayBuffer === 'function') {
        candidate = toUint8Array(await buffer.arrayBuffer());
      }
      if (!candidate || !candidate.byteLength) throw new Error('18comic 图片响应为空');
      bytes = candidate;
      try {
        const host = new URL(url).hostname;
        if (JM_IMAGE_DOMAINS.includes(host)) jmPreferredImageDomain = host;
      } catch (error) {
        /* keep the default image host */
      }
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!bytes) throw lastError || new Error('18comic 图片响应为空');
  if (jmFileExt(file) === 'gif') return bytes;
  const blockNum = Number(jm.blockNums?.[index]) || 0;
  const outputFormat = jmImageOutputFormat();
  if (!blockNum) {
    if (outputFormat === 'png') {
      try {
        return await jmDescrambleToImage(bytes, 0, outputFormat);
      } catch (error) {
        return bytes;
      }
    }
    return bytes;
  }
  return jmDescrambleToImage(bytes, blockNum, outputFormat);
}


/* ===== src/20-ui.js ===== */
/* ------------------------------------------------------------------ *
 * Shadow-DOM UI: trigger button, variant panel, toasts.
 * ------------------------------------------------------------------ */

const DESKTOP_APP_URL = 'http://127.0.0.1:8790/';
function setPanelStatus(message) {
  try {
    if (typeof window.setStatus === 'function') {
      setPanelStatus(message);
      return;
    }
  } catch (error) {
    /* ignore */
  }
  try {
    if (typeof setStatus === 'function') setStatus(message);
  } catch (error) {
    /* ignore */
  }
}

function nhdDebugLog(step, data) {
  try {
    const key = 'nhd-debug-log';
    const log = (typeof GM_getValue === 'function' && GM_getValue(key, [])) || [];
    log.push({ at: Date.now(), step: step, data: data || null });
    while (log.length > 80) log.shift();
    if (typeof GM_setValue === 'function') GM_setValue(key, log);
  } catch (error) {
    /* diagnostics must never break the script */
  }
}

const DETAIL_CACHE_TTL = 4 * 60 * 60 * 1000;
const DETAIL_CACHE_REFRESH_AFTER = 60 * 60 * 1000;
const QUERY_CACHE_TTL = 30 * 60 * 1000;
const QUERY_CACHE_MAX = 30;

// The scan cache key embeds a hash of the classifier sources, injected by
// build.mjs. When classification/merge code changes, the key changes and old
// classification results are ignored automatically instead of needing a manual
// version bump.
const SCAN_CACHE_ALGO = 'dac86dd0';
const SCAN_CACHE_KEY = `nhd-scan-cache-${SCAN_CACHE_ALGO}`;
const SCAN_CACHE_META_KEY = 'nhd-scan-cache-meta-v1';

const APP = {
  gallery: null,
  currentSource: 'nhentai',
  searchSource: 'nhentai',
  clientId: (() => {
    try {
      return crypto.randomUUID();
    } catch (error) {
      return `nhd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
  })(),
  loadError: '',
  scan: {
    status: 'idle',
    running: false,
    message: '',
    errors: [],
    result: { translations: [], series: [], related: [], seriesBase: '' },
  },
  scanToken: 0,
  expiredIds: new Set(),
  expiredCount: 0,
  scanCache: (() => {
    try {
      if (typeof GM_getValue !== 'function') return new Map();
      const raw = GM_getValue(SCAN_CACHE_KEY, '');
      const entries = raw ? JSON.parse(raw).entries || {} : {};
      return new Map(Object.entries(entries));
    } catch (error) {
      return new Map();
    }
  })(),
  libraryIndex: null,
  detailCache: (() => {
    try {
      if (typeof GM_getValue !== 'function') return new Map();
      const raw = GM_getValue('nhd-detail-cache-v8', '');
      const parsed = raw ? JSON.parse(raw) : {};
      const entries = parsed && parsed.entries ? parsed.entries : {};
      const now = Date.now();
      const map = new Map();
      for (const [key, entry] of Object.entries(entries)) {
        const at = Number(entry && entry.at);
        if (!at || !entry.data || now - at > DETAIL_CACHE_TTL) continue;
        map.set(key, { at, data: entry.data });
      }
      return map;
    } catch (error) {
      return new Map();
    }
  })(),
  queryCache: (() => {
    try {
      if (typeof GM_getValue !== 'function') return new Map();
      const raw = GM_getValue('nhd-query-cache-v2', '');
      const parsed = raw ? JSON.parse(raw) : {};
      const entries = parsed && parsed.entries ? parsed.entries : {};
      const now = Date.now();
      const map = new Map();
      for (const [key, entry] of Object.entries(entries)) {
        const at = Number(entry && entry.at);
        if (!at || !Array.isArray(entry.data) || now - at > QUERY_CACHE_TTL) continue;
        map.set(key, { at, data: entry.data });
      }
      return map;
    } catch (error) {
      return new Map();
    }
  })(),
  panelOpen: false,
  panelMinimized: false,
  magazine: null,
  downloadOpen: false,
  rootHandle: null,
  rootName: '',
  nativeZipBlockedOrigins: new Set(),
  rangeUnsupportedOrigins: new Set(),
  gmStreamUnsupported: false,
  rootReady: false,
  format: (() => {
    try {
      return localStorage.getItem('nhd-format-v2') === 'zip' ? 'zip' : 'cbz';
    } catch (error) {
      return 'cbz';
    }
  })(),
  download: null,
  downloadQueue: [],
  queueRunning: false,
  queueCurrent: null,
  overlay: null,
  downloadOverlay: null,
  triggerHost: null,
  toastHost: null,
  triggerButton: null,
  panelFocusDone: false,
};

// Drop the previous classifier version's scan cache when the injected hash
// changes. Only one hashed cache key is kept at a time.
(function rotateScanCacheKey() {
  try {
    if (typeof GM_getValue !== 'function') return;
    const raw = GM_getValue(SCAN_CACHE_META_KEY, '');
    const meta = raw ? JSON.parse(raw) : null;
    if (
      meta &&
      meta.key &&
      meta.key !== SCAN_CACHE_KEY &&
      typeof GM_deleteValue === 'function'
    ) {
      GM_deleteValue(meta.key);
    }
    if (typeof GM_setValue === 'function') {
      GM_setValue(
        SCAN_CACHE_META_KEY,
        JSON.stringify({ key: SCAN_CACHE_KEY, algo: SCAN_CACHE_ALGO }),
      );
    }
  } catch (error) {
    /* ignore */
  }
})();

let detailCachePersistTimer = null;
let queryCachePersistTimer = null;
const detailRefreshQueue = [];
const detailRefreshKeys = new Set();
let detailRefreshActive = 0;

function readCachedDetail(key) {
  const entry = APP.detailCache.get(key);
  if (!entry || !entry.at) {
    APP.detailCache.delete(key);
    return null;
  }
  const age = Date.now() - entry.at;
  if (age > DETAIL_CACHE_TTL) {
    APP.detailCache.delete(key);
    return null;
  }
  return {
    data: entry.data,
    needsRefresh: age > DETAIL_CACHE_REFRESH_AFTER,
  };
}

function cacheDetail(key, value) {
  APP.detailCache.set(key, { at: Date.now(), data: value });
  while (APP.detailCache.size > 120) {
    APP.detailCache.delete(APP.detailCache.keys().next().value);
  }
  if (detailCachePersistTimer) clearTimeout(detailCachePersistTimer);
  detailCachePersistTimer = setTimeout(() => {
    try {
      if (typeof GM_setValue !== 'function') return;
      const entries = {};
      for (const [cacheKey, entry] of APP.detailCache) {
        entries[cacheKey] = entry;
      }
      const json = JSON.stringify({ entries });
      if (json.length > 2000000) return;
      GM_setValue('nhd-detail-cache-v8', json);
    } catch (error) {
      /* cache is best-effort */
    }
  }, 1200);
}

function queryCacheKey(query, maxPages, maxItems) {
  const clean = String(query || '')
    .replace(/^["']|["']$/g, '')
    .trim()
    .toLowerCase();
  return `${clean}|p${Number(maxPages) || 0}|i${Number(maxItems) || 0}`;
}

function readCachedQuery(query, options = {}) {
  const { maxPages = 2, maxItems = 100, force = false } = options;
  if (force) return null;
  const key = queryCacheKey(query, maxPages, maxItems);
  const entry = APP.queryCache.get(key);
  if (!entry || !entry.at) {
    APP.queryCache.delete(key);
    return null;
  }
  if (Date.now() - entry.at > QUERY_CACHE_TTL) {
    APP.queryCache.delete(key);
    return null;
  }
  return entry.data.map((item) => item);
}

function cacheQuery(query, options, data) {
  const { maxPages = 2, maxItems = 100, force = false } = options;
  if (force) return;
  const key = queryCacheKey(query, maxPages, maxItems);
  APP.queryCache.set(key, { at: Date.now(), data: data.map((item) => item) });
  while (APP.queryCache.size > QUERY_CACHE_MAX) {
    APP.queryCache.delete(APP.queryCache.keys().next().value);
  }
  if (queryCachePersistTimer) clearTimeout(queryCachePersistTimer);
  queryCachePersistTimer = setTimeout(() => {
    try {
      if (typeof GM_setValue !== 'function') return;
      const entries = {};
      for (const [cacheKey, entry] of APP.queryCache) {
        entries[cacheKey] = entry;
      }
      const json = JSON.stringify({ entries });
      if (json.length > 2000000) return;
      GM_setValue('nhd-query-cache-v2', json);
    } catch (error) {
      /* cache is best-effort */
    }
  }, 1200);
}

function pumpDetailRefresh() {
  while (detailRefreshActive < 2 && detailRefreshQueue.length) {
    const job = detailRefreshQueue.shift();
    detailRefreshActive++;
    Promise.resolve()
      .then(job.worker)
      .catch(() => {})
      .finally(() => {
        detailRefreshActive--;
        detailRefreshKeys.delete(job.key);
        pumpDetailRefresh();
      });
  }
}

function scheduleDetailRefresh(key, worker) {
  if (detailRefreshKeys.has(key)) return;
  detailRefreshKeys.add(key);
  detailRefreshQueue.push({ key, worker });
  pumpDetailRefresh();
}

function clearDetailCache() {
  APP.detailCache.clear();
  APP.scanCache.clear();
  if (detailCachePersistTimer) clearTimeout(detailCachePersistTimer);
  try {
    if (typeof GM_deleteValue === 'function') {
      GM_deleteValue(SCAN_CACHE_KEY);
      GM_deleteValue(SCAN_CACHE_META_KEY);
      GM_deleteValue('nhd-detail-cache-v1');
      GM_deleteValue('nhd-detail-cache-v2');
      GM_deleteValue('nhd-detail-cache-v3');
      GM_deleteValue('nhd-detail-cache-v4');
      GM_deleteValue('nhd-detail-cache-v5');
      GM_deleteValue('nhd-detail-cache-v6');
      GM_deleteValue('nhd-detail-cache-v7');
      GM_deleteValue('nhd-detail-cache-v8');
      GM_deleteValue('nhd-scan-cache-v1');
      GM_deleteValue('nhd-scan-cache-v2');
      GM_deleteValue('nhd-scan-cache-v3');
      GM_deleteValue('nhd-scan-cache-v4');
      GM_deleteValue('nhd-scan-cache-v5');
      GM_deleteValue('nhd-scan-cache-v6');
      GM_deleteValue('nhd-scan-cache-v7');
      GM_deleteValue('nhd-scan-cache-v8');
      GM_deleteValue('nhd-scan-cache-v9');
      GM_deleteValue('nhd-scan-cache-v10');
      GM_deleteValue('nhd-scan-cache-v11');
      GM_deleteValue('nhd-scan-cache-v12');
      GM_deleteValue('nhd-scan-cache-v13');
      GM_deleteValue('nhd-scan-cache-v14');
      GM_deleteValue('nhd-scan-cache-v15');
      GM_deleteValue('nhd-scan-cache-v16');
      GM_deleteValue('nhd-scan-cache-v17');
      GM_deleteValue('nhd-scan-cache-v18');
      GM_deleteValue('nhd-scan-cache-v19');
      GM_deleteValue('nhd-scan-cache-v20');
      GM_deleteValue('nhd-scan-cache-v21');
      GM_deleteValue('nhd-scan-cache-v22');
      GM_deleteValue('nhd-scan-cache-v23');
      GM_deleteValue('nhd-scan-cache-v24');
      GM_deleteValue('nhd-scan-cache-v25');
      GM_deleteValue('nhd-scan-cache-v26');
      GM_deleteValue('nhd-scan-cache-v27');
      GM_deleteValue('nhd-scan-cache-v28');
      GM_deleteValue('nhd-scan-cache-v29');
      GM_deleteValue('nhd-scan-cache-v30');
      GM_deleteValue('nhd-scan-cache-v31');
      GM_deleteValue('nhd-scan-cache-v32');
    }
  } catch (error) {
    /* ignore */
  }
}

const ICONS = {
  download:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1.5"/></svg>',
  folder:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>',
  refresh:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.7M20 5v6h-6"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  external:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
  check:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12.5 5 5L20 6.5"/></svg>',
  warning:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5m0 3h.01"/></svg>',
};

const CSS = `
:host(.nhd-overlay-host) {
  position: fixed; inset: 0; z-index: 2147483000; pointer-events: none;
}
:host(.nhd-trigger-slot) {
  display: inline-block; vertical-align: middle; margin-left: 4px;
}
:host(.nhd-trigger-slot.nhd-floating),
:host(.nhd-trigger-slot.nhd-floating-host) {
  position: fixed; right: 18px; bottom: 82px; z-index: 2147482000; margin: 0;
}
:host(.nhd-fab-host) {
  position: fixed; left: auto; right: 14px; top: 42%; z-index: 2147482000;
  margin: 0; width: 66px; height: 66px; touch-action: none;
}
:host([hidden]) { display: none !important; }
:host(.nhd-toast-host) {
  position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%);
  z-index: 2147483600; pointer-events: none;
  display: flex; flex-direction: column; gap: 8px; align-items: center;
}
*, *::before, *::after { box-sizing: border-box; }
button { font: inherit; color: inherit; }
svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; display: block; }

.nhd-overlay-host {
  position: fixed; inset: 0; z-index: 2147483000;
  pointer-events: none;
}
.nhd-backdrop {
  position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
  padding: 20px; background: rgba(5, 5, 9, .76);
  -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px);
  pointer-events: auto; animation: nhd-fade .14s ease-out;
}
.nhd-backdrop[hidden] { display: none; }
.nhd-backdrop.nhd-floating {
  display: block; padding: 0; background: transparent;
  -webkit-backdrop-filter: none; backdrop-filter: none;
  pointer-events: none; animation: none;
}
.nhd-backdrop.nhd-floating[hidden] { display: none; }
.nhd-backdrop.nhd-floating .nhd-dialog {
  position: fixed; left: auto; right: 20px; top: 76px;
  transform: none; pointer-events: auto;
  max-height: min(84vh, 920px);
}
.nhd-dialog.nhd-panel-window { width: min(940px, calc(100vw - 24px)); }
.nhd-dialog.nhd-download-window { width: min(580px, calc(100vw - 24px)); }
.nhd-dialog.is-dragging { transition: none; user-select: none; }
.nhd-resize { position: absolute; z-index: 40; touch-action: none; }
.nhd-resize.n { top: 0; left: 12px; right: 12px; height: 7px; cursor: n-resize; }
.nhd-resize.s { bottom: 0; left: 12px; right: 12px; height: 7px; cursor: s-resize; }
.nhd-resize.e { right: 0; top: 12px; bottom: 12px; width: 7px; cursor: e-resize; }
.nhd-resize.w { left: 0; top: 12px; bottom: 12px; width: 7px; cursor: w-resize; }
.nhd-resize.ne { right: 0; top: 0; width: 14px; height: 14px; cursor: ne-resize; }
.nhd-resize.nw { left: 0; top: 0; width: 14px; height: 14px; cursor: nw-resize; }
.nhd-resize.se { right: 0; bottom: 0; width: 14px; height: 14px; cursor: se-resize; }
.nhd-resize.se::after {
  content: ''; position: absolute; right: 3px; bottom: 3px; width: 7px; height: 7px;
  border-right: 2px solid #5a5a6c; border-bottom: 2px solid #5a5a6c;
}

.nhd-resize.sw { left: 0; bottom: 0; width: 14px; height: 14px; cursor: sw-resize; }
@keyframes nhd-fade { from { opacity: 0 } to { opacity: 1 } }

.nhd-dialog {
  position: relative;
  width: min(960px, 100%); max-height: min(88vh, 900px);
  display: flex; flex-direction: column; min-height: 0;
  color: #ececf1; background: #15151c;
  border: 1px solid #30303c; border-radius: 16px;
  box-shadow: 0 24px 80px rgba(0, 0, 0, .6), 0 0 0 1px rgba(255,255,255,.03) inset;
  font-family: "Segoe UI", "Microsoft YaHei", "PingFang SC", system-ui, -apple-system, sans-serif;
  font-size: 14px; line-height: 1.5;
  overflow: hidden; animation: nhd-rise .16s ease-out;
}
.nhd-download-dialog { width: min(580px, 100%); }
.nhd-dl-close {
  position: absolute; top: 12px; right: 12px; width: 30px; height: 30px;
  display: grid; place-items: center; border-radius: 8px; border: 1px solid transparent;
  background: transparent; color: #9494a6; cursor: pointer; z-index: 50;
}
.nhd-dl-close:hover { background: #25252f; color: #fff; border-color: #353542; }
@keyframes nhd-rise { from { opacity: 0; transform: translateY(8px) scale(.99) } to { opacity: 1; transform: none } }

.nhd-panel { display: flex; flex-direction: column; min-height: 0; max-height: inherit; height: 100%; }
.nhd-head {
  display: flex; gap: 16px; align-items: flex-start;
  padding: 20px 20px 14px; border-bottom: 1px solid #282832;
  background: radial-gradient(120% 140% at 0% 0%, rgba(224,86,122,.14), transparent 55%), #17171f;
  position: relative; cursor: grab;
}
.nhd-head:active { cursor: grabbing; }
.nhd-cover {
  width: 112px; height: 158px; flex: 0 0 auto; object-fit: cover;
  border-radius: 8px; background: #26262f; border: 1px solid #353542;
  box-shadow: 0 6px 18px rgba(0,0,0,.35);
}
.nhd-headmain { min-width: 0; flex: 1 1 auto; padding-right: 84px; }
.nhd-eyebrow { font-size: 10px; letter-spacing: .18em; text-transform: uppercase; color: #e0567a; font-weight: 700; margin-bottom: 4px; }
.nhd-title { margin: 0; font-size: 20px; line-height: 1.3; font-weight: 650; color: #fff; overflow-wrap: anywhere; }
.nhd-jp { margin-top: 3px; color: #a9a9b8; font-size: 13px; overflow-wrap: anywhere; }
.nhd-meta { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.nhd-close {
  position: absolute; top: 14px; right: 14px; width: 32px; height: 32px;
  display: grid; place-items: center; border-radius: 8px; border: 1px solid transparent;
  background: transparent; color: #9494a6; cursor: pointer; z-index: 50;
}
.nhd-close:hover { background: #25252f; color: #fff; border-color: #353542; }
.nhd-minimize { right: 52px; font-size: 20px; line-height: 1; padding-bottom: 3px; }

.nhd-toolbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  padding: 10px 20px; border-bottom: 1px solid #252530; background: #17171f;
}
.nhd-dir { display: flex; align-items: center; gap: 6px; min-width: 0; color: #9b9bad; font-size: 12px; flex: 1 1 280px; }
.nhd-dir b { color: #e7e7ee; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 320px; }
.nhd-dir .nhd-icon { color: #e0567a; }
.nhd-select {
  height: 27px; padding: 0 6px; border-radius: 6px; border: 1px solid #3b3b4a;
  background: #25252f; color: #dcdce6; font-size: 11px; outline: none; cursor: pointer;
}
.nhd-select:focus { border-color: #e0567a; }
.nhd-select option { background: #25252f; color: #dcdce6; }
.nhd-note {
  padding: 8px 20px; color: #8e8ea0; font-size: 12px;
  background: #14141b; border-bottom: 1px solid #23232d;
}
.nhd-note b { color: #c9c9d6; font-weight: 600; }

.nhd-body { padding: 6px 20px 18px; overflow: auto; overscroll-behavior: contain; flex: 1 1 auto; min-height: 0; }
.nhd-body::-webkit-scrollbar { width: 10px; }
.nhd-body::-webkit-scrollbar-thumb { background: #353542; border-radius: 8px; border: 3px solid #15151c; }

.nhd-scanline { display: flex; align-items: center; gap: 8px; padding: 12px 0 6px; color: #a7a7b8; font-size: 12px; }
.nhd-spinner {
  width: 13px; height: 13px; border-radius: 50%;
  border: 2px solid #3a3a48; border-top-color: #e0567a;
  animation: nhd-spin .7s linear infinite; flex: 0 0 auto;
}
@keyframes nhd-spin { to { transform: rotate(360deg) } }

.nhd-section { margin-top: 12px; }
.nhd-group-title {
  margin-top: 18px; padding-bottom: 6px; border-bottom: 1px solid #343442;
  color: #fff; font-size: 17px; font-weight: 700; letter-spacing: .02em;
}
.nhd-group-title small { margin-left: 8px; color: #85859a; font-size: 11px; font-weight: 400; }
.nhd-section-head { display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px; }
.nhd-section-head h3 { margin: 0; font-size: 13px; font-weight: 650; color: #dcdce6; letter-spacing: .02em; }
.nhd-count { font-size: 11px; color: #7f7f93; }
.nhd-hint { color: #85859a; font-size: 12px; padding: 2px 0 8px; }

.nhd-list { display: flex; flex-direction: column; gap: 8px; }
.nhd-card {
  display: grid; grid-template-columns: 84px minmax(0, 1fr) auto; gap: 12px;
  padding: 9px; border: 1px solid #2a2a35; border-radius: 10px;
  background: #1a1a22; cursor: pointer; transition: background .12s, border-color .12s;
}
.nhd-card:hover { background: #20202a; border-color: #424253; }
.nhd-card.is-current { border-color: rgba(224,86,122,.55); background: linear-gradient(100deg, rgba(224,86,122,.10), #1a1a22 60%); }
.nhd-thumb { width: 84px; height: 118px; border-radius: 6px; overflow: hidden; background: #272731; display: block; flex: 0 0 auto; }
.nhd-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.nhd-thumb-empty { display: block; width: 100%; height: 100%; background: linear-gradient(135deg, #272731, #1e1e27); }
.nhd-cardmain { min-width: 0; align-self: center; }
.nhd-cardtitle { color: #f1f1f6; font-weight: 600; font-size: 14px; text-decoration: none; overflow-wrap: anywhere; }
.nhd-cardtitle:hover { color: #f07c9b; text-decoration: underline; text-underline-offset: 2px; }
.nhd-cardjp { color: #9d9dae; font-size: 12px; margin-top: 1px; overflow-wrap: anywhere; }
.nhd-artists { color: #b9b9c8; font-size: 12px; margin-top: 3px; overflow-wrap: anywhere; }
.nhd-source-line {
  display: flex; align-items: center; gap: 5px;
  color: #85859a; font-size: 11px; margin-top: 5px;
}
.nhd-source-dot { width: 6px; height: 6px; border-radius: 50%; background: #e0567a; flex: 0 0 auto; }
.nhd-source-line.source-hanimeone .nhd-source-dot { background: #5bc0be; }
.nhd-source-line.source-zeri .nhd-source-dot { background: #b58bff; }
.nhd-artist-link { color: #e8a6ba; text-decoration: none; border-bottom: 1px dotted rgba(232,166,186,.45); cursor: pointer; }
.nhd-artist-link:hover { color: #ff9fbd; border-bottom-color: #ff9fbd; }
.nhd-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
.nhd-chip {
  display: inline-flex; align-items: center; gap: 3px;
  padding: 1px 7px; border-radius: 999px; border: 1px solid #353542;
  background: #23232d; color: #b6b6c6; font-size: 10.5px; line-height: 1.6; white-space: nowrap;
}
.nhd-chip.lang-zh { color: #ffc0d1; border-color: #6b3044; background: #2a1a21; }
.nhd-chip.lang-ja { color: #bcd6ff; border-color: #314c72; background: #1a2230; }
.nhd-chip.uncensored { color: #ffd08a; border-color: #6b4c22; background: #2a2115; font-weight: 700; letter-spacing: .03em; }
.nhd-chip.current { color: #ffd0dd; border-color: #743449; background: #2d1a22; font-weight: 700; }
.nhd-cardactions { display: flex; flex-direction: column; justify-content: center; gap: 6px; }
.nhd-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  height: 32px; padding: 0 12px; border-radius: 7px; border: 1px solid #3b3b4a;
  background: #25252f; color: #dcdce6; font-size: 12px; font-weight: 600;
  cursor: pointer; white-space: nowrap;
}
.nhd-btn:hover { background: #2e2e3a; border-color: #4b4b5d; }
.nhd-btn:disabled { opacity: .5; cursor: not-allowed; }
.nhd-btn.primary { background: #e0567a; border-color: #e0567a; color: #fff; }
.nhd-btn.primary:hover { background: #ec6a8d; border-color: #ec6a8d; }
.nhd-btn.ghost { background: transparent; border-color: #343442; color: #b8b8c8; }
.nhd-btn.ghost:hover { background: #22222c; color: #fff; }
.nhd-btn.small { height: 27px; padding: 0 10px; font-size: 11px; }
.nhd-btn.danger { background: #5a2333; border-color: #7a3046; color: #ffd9e1; }
.nhd-btn.danger:hover { background: #6d2a3d; }

.nhd-empty {
  padding: 28px 16px; text-align: center; color: #8d8da2; font-size: 13px;
  border: 1px dashed #333341; border-radius: 10px; margin-top: 10px;
}
.nhd-error {
  display: flex; gap: 8px; padding: 10px 12px; margin-top: 10px;
  color: #ffc3b8; background: #2a1817; border: 1px solid #5c2d28; border-radius: 8px; font-size: 12px;
}
.nhd-error .nhd-icon { flex: 0 0 auto; color: #ff8d7a; margin-top: 1px; }

.nhd-skeleton { display: grid; grid-template-columns: 52px 1fr; gap: 12px; padding: 10px; border: 1px solid #252530; border-radius: 10px; }
.nhd-sk { border-radius: 5px; background: linear-gradient(90deg, #22222c 25%, #2c2c38 37%, #22222c 63%); background-size: 400% 100%; animation: nhd-shimmer 1.4s ease infinite; }
.nhd-sk.thumb { width: 84px; height: 118px; }
.nhd-sk.line { height: 12px; margin-bottom: 8px; }
.nhd-sk.line.short { width: 45%; }
@keyframes nhd-shimmer { 0% { background-position: 100% 50% } 100% { background-position: 0 50% } }

.nhd-foot {
  padding: 9px 20px; border-top: 1px solid #252530; background: #14141b; cursor: grab;
  color: #7f7f93; font-size: 11px; display: flex; flex-wrap: wrap; gap: 6px 14px;
}
.nhd-foot code { color: #b9b9c8; background: #20202a; border: 1px solid #2e2e3a; border-radius: 4px; padding: 1px 5px; font-family: ui-monospace, Consolas, monospace; }
.nhd-footlink { border: 0; background: none; padding: 0; color: #8b8b9f; font: inherit; cursor: pointer; }
.nhd-footlink:hover { color: #fff; }

/* download dialog */
.nhd-dl-panel { padding: 20px 22px 16px; display: flex; flex-direction: column; gap: 14px; overflow: auto; cursor: grab; height: 100%; }
.nhd-dl-panel:active { cursor: grabbing; }
.nhd-dl-title { margin: 0; font-size: 18px; font-weight: 650; color: #fff; padding-right: 24px; overflow-wrap: anywhere; }
.nhd-dl-sub { color: #9c9cae; font-size: 12px; margin-top: -9px; overflow-wrap: anywhere; }
.nhd-dl-path { padding: 10px 12px; border-radius: 8px; background: #101017; border: 1px solid #2b2b37; color: #c9c9d8; font-size: 12px; overflow-wrap: anywhere; }
.nhd-dl-path .sep { color: #5f5f73; padding: 0 4px; }
.nhd-dl-path .file { color: #ffd0dd; }
.nhd-dl-mode { color: #b7b7c8; font-size: 12px; margin: 8px 0 0; }
.nhd-dl-path-label { display: block; color: #7f7f93; font-size: 10px; letter-spacing: .12em; text-transform: uppercase; margin-bottom: 4px; }
.nhd-warns { display: flex; flex-direction: column; gap: 7px; }
.nhd-warn { display: flex; gap: 8px; padding: 8px 10px; border-radius: 7px; font-size: 12px; line-height: 1.55; }
.nhd-warn.warn { color: #f4d7a4; background: #292315; border: 1px solid #574523; }
.nhd-warn.info { color: #bfd3ef; background: #19222f; border: 1px solid #2d4462; }
.nhd-warn.error { color: #ffc4ba; background: #2b1917; border: 1px solid #5b2e28; }
.nhd-warn .nhd-icon { flex: 0 0 auto; margin-top: 1px; }
.nhd-progress-wrap { display: flex; flex-direction: column; gap: 7px; }
.nhd-progress-top { display: flex; justify-content: space-between; gap: 10px; color: #b9b9c8; font-size: 12px; }
.nhd-range-line { color: #85859a; font-size: 11px; line-height: 1.5; }
.nhd-range-line[data-state="supported"] { color: #9ee6b8; }
.nhd-range-line[data-state="unsupported"], .nhd-range-line[data-state="cached"] { color: #d8a26a; }
.nhd-range-line[data-state="unknown"] { color: #e08a8a; }
.nhd-progress-top .pct { color: #fff; font-weight: 700; font-variant-numeric: tabular-nums; }
.nhd-bar { height: 8px; border-radius: 999px; background: #272732; overflow: hidden; }
.nhd-bar > i { display: block; height: 100%; width: 0; border-radius: inherit; background: linear-gradient(90deg, #c84467, #f07c9b); transition: width .18s ease; }
.nhd-bar > i.indeterminate { width: 35% !important; animation: nhd-slide 1.1s ease-in-out infinite; }
@keyframes nhd-slide { 0% { transform: translateX(-100%) } 100% { transform: translateX(300%) } }
.nhd-dl-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding-top: 2px; }
.nhd-done-mark { display: flex; align-items: center; gap: 8px; color: #9ee6b8; font-weight: 650; }
.nhd-done-mark .nhd-icon { width: 22px; height: 22px; }

.nhd-toast-host { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 2147483600; pointer-events: none; display: flex; flex-direction: column; gap: 8px; align-items: center; }
.nhd-toast {
  max-width: min(460px, calc(100vw - 32px)); padding: 9px 14px; border-radius: 8px;
  background: #22222c; border: 1px solid #3a3a48; color: #eee; font-size: 12.5px;
  box-shadow: 0 10px 30px rgba(0,0,0,.45); animation: nhd-toast-in .16s ease-out;
  font-family: "Segoe UI", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
}
.nhd-toast.error { border-color: #6b302a; background: #2c1b19; color: #ffc8c0; }
.nhd-toast.ok { border-color: #2f5c42; background: #16261d; color: #b9f0cd; }
@keyframes nhd-toast-in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }

.nhd-trigger-slot { display: inline-block; vertical-align: middle; margin-left: 4px; }
.nhd-trigger {
  display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px;
  border: 1px solid #e0567a; border-radius: 4px; background: #e0567a; color: #fff;
  font: 600 13px/1 "Segoe UI", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  cursor: pointer; white-space: nowrap;
}
.nhd-trigger:hover { background: #ec6a8d; border-color: #ec6a8d; }
.nhd-trigger:active { transform: translateY(1px); }
.nhd-trigger svg { width: 15px; height: 15px; }
.nhd-floating { position: fixed; right: 18px; bottom: 82px; z-index: 2147482000; }
.nhd-fab-button {
  width: 66px; height: 66px; padding: 0; border-radius: 50%;
  justify-content: center; align-items: center; gap: 0;
  font-size: 15px; font-weight: 700; line-height: 1;
  box-shadow: 0 10px 28px rgba(0,0,0,.4), 0 0 0 4px rgba(224,86,122,.14);
}
.nhd-fab-button .nhd-icon { display: none; }
.nhd-fab-button:active { transform: scale(.96); }

@media (max-width: 640px) {
  .nhd-backdrop { padding: 0; }
  .nhd-dialog { width: 100%; max-height: 100dvh; border-radius: 0; border-left: 0; border-right: 0; }
  .nhd-backdrop.nhd-floating .nhd-dialog {
    width: calc(100vw - 16px); max-height: 82dvh;
    left: 8px; right: 8px; top: 64px; border: 1px solid #30303c; border-radius: 12px;
  }
  .nhd-panel { max-height: 100dvh; }
  .nhd-head { padding: 14px 14px 10px; gap: 11px; }
  .nhd-cover { width: 78px; height: 110px; }
  .nhd-title { font-size: 16px; }
  .nhd-toolbar, .nhd-note, .nhd-body, .nhd-foot { padding-left: 14px; padding-right: 14px; }
  .nhd-card { grid-template-columns: 64px minmax(0, 1fr); }
  .nhd-thumb { width: 64px; height: 90px; }
  .nhd-cardactions { grid-column: 2; flex-direction: row; justify-content: flex-start; }
  .nhd-dl-panel { padding: 16px 14px 12px; }
}
`;

const NHD_DIAG = [];
function nhdDiag(kind, data) {
  try {
    NHD_DIAG.push({ t: Date.now(), kind, data });
    if (NHD_DIAG.length > 400) NHD_DIAG.splice(0, NHD_DIAG.length - 400);
  } catch (error) {
    /* diagnostics must never break the script */
  }
}

function h(tag, props, ...children) {
  const element = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class') element.className = value;
      else if (key === 'text') element.textContent = value;
      else if (key === 'html') element.innerHTML = value;
      else if (key === 'dataset') Object.assign(element.dataset, value);
      else if (key.startsWith('on') && typeof value === 'function') {
        element.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (value === true) element.setAttribute(key, '');
      else element.setAttribute(key, String(value));
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    element.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return element;
}

function icon(name) {
  return h('span', { class: 'nhd-icon', html: ICONS[name] || '' });
}

function languageChipClass(name) {
  const lower = String(name).toLowerCase();
  if (lower === 'chinese') return 'nhd-chip lang-zh';
  if (lower === 'japanese') return 'nhd-chip lang-ja';
  return 'nhd-chip';
}

function createOverlay(floating = false) {
  const host = document.createElement('div');
  host.className = 'nhd-overlay-host';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = CSS;
  const backdrop = h('div', {
    class: `nhd-backdrop${floating ? ' nhd-floating' : ''}`,
    hidden: true,
  });
  const dialog = h('div', {
    class: 'nhd-dialog',
    role: 'dialog',
    'aria-modal': floating ? 'false' : 'true',
  });
  backdrop.append(dialog);
  shadow.append(style, backdrop);
  (document.body || document.documentElement).append(host);
  return {
    host,
    shadow,
    backdrop,
    dialog,
    open() {
      backdrop.hidden = false;
      dialog.__nhdApplyPosition?.();
    },
    close() {
      backdrop.hidden = true;
    },
    isOpen() {
      return !backdrop.hidden;
    },
  };
}

function readStoredPosition(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value && typeof value === 'object' ? value : null;
  } catch (error) {
    return null;
  }
}

function storePosition(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    /* ignore */
  }
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function makeDraggable(
  dialog,
  handleSelector,
  storageKey,
  defaultTop = 76,
  defaultAlign = 'right',
  allowOverhang = false,
) {
  const storage = `nhd-pos-${storageKey}`;
  let saved = readStoredPosition(storage);

  const apply = () => {
    if (!dialog.offsetWidth && !dialog.offsetHeight) return;
    const stored = readStoredPosition(storage);
    if (stored) saved = stored;
    const rect = dialog.getBoundingClientRect();
    const width = rect.width || dialog.offsetWidth || 600;
    const height = rect.height || dialog.offsetHeight || 400;
    const minVisible = 64;
    const maxLeft = allowOverhang
      ? window.innerWidth - minVisible
      : Math.max(8, window.innerWidth - width - 8);
    const minLeft = allowOverhang ? -(width - minVisible) : 8;
    const minTop = allowOverhang ? -(height - minVisible) : 8;
    const maxTop = allowOverhang
      ? window.innerHeight - minVisible
      : Math.max(8, window.innerHeight - Math.min(height, window.innerHeight) - 8);
    let left = Number(saved?.left);
    let top = Number(saved?.top);

    if (!Number.isFinite(left)) {
      left = defaultAlign === 'left' ? 20 : window.innerWidth - width - 20;
    }
    if (!Number.isFinite(top)) top = defaultTop;

    left = clamp(left, minLeft, maxLeft);
    top = clamp(top, minTop, maxTop);
    dialog.style.position = 'fixed';
    dialog.style.left = `${left}px`;
    dialog.style.top = `${top}px`;
    dialog.style.right = 'auto';
    dialog.style.bottom = 'auto';
    dialog.classList.remove('is-docked');
    dialog.dataset.dock = '';
    saved = { left, top };
  };

  dialog.__nhdApplyPosition = apply;

  dialog.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || !target.closest(handleSelector)) return;
    if (target.closest('button, a, input, select, textarea, label')) return;

    const rect = dialog.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = rect.left;
    const startTop = rect.top;
    let moved = false;

    dialog.classList.remove('is-docked');
    dialog.dataset.dock = '';
    dialog.classList.add('is-dragging');
    dialog.style.position = 'fixed';
    dialog.style.left = `${startLeft}px`;
    dialog.style.top = `${startTop}px`;
    dialog.style.right = 'auto';
    dialog.style.bottom = 'auto';

    const onMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
      const minVisible = 64;
      const maxLeft = allowOverhang
        ? window.innerWidth - minVisible
        : Math.max(8, window.innerWidth - rect.width - 8);
      const minLeft = allowOverhang ? -(rect.width - minVisible) : 8;
      const minTop = allowOverhang ? -(rect.height - minVisible) : 8;
      const maxTop = allowOverhang
        ? window.innerHeight - minVisible
        : Math.max(8, window.innerHeight - Math.min(rect.height, window.innerHeight) - 8);
      const left = clamp(startLeft + dx, minLeft, maxLeft);
      const top = clamp(startTop + dy, minTop, maxTop);
      dialog.style.left = `${left}px`;
      dialog.style.top = `${top}px`;
    };

    const onUp = () => {
      dialog.classList.remove('is-dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (moved) {
        const current = dialog.getBoundingClientRect();
        let left = Number.parseFloat(dialog.style.left) || startLeft;
        let top = Number.parseFloat(dialog.style.top) || startTop;
        const minVisible = 64;
        const maxLeft = allowOverhang
          ? window.innerWidth - minVisible
          : Math.max(8, window.innerWidth - current.width - 8);
        const minLeft = allowOverhang ? -(current.width - minVisible) : 8;
        const minTop = allowOverhang ? -(current.height - minVisible) : 8;
        const maxTop = allowOverhang
          ? window.innerHeight - minVisible
          : Math.max(8, window.innerHeight - current.height - 8);
        left = clamp(left, minLeft, maxLeft);
        top = clamp(top, minTop, maxTop);
        dialog.style.left = `${left}px`;
        dialog.style.top = `${top}px`;
        dialog.classList.remove('is-docked');
        dialog.dataset.dock = '';
        saved = { left, top };
        storePosition(storage, saved);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    event.preventDefault();
  });

  window.addEventListener('resize', () => {
    if (!dialog.parentElement || !dialog.parentElement.hidden) apply();
  });

  return { apply };
}

function ensureResizeHandles(dialog) {
  if (dialog.querySelector('.nhd-resize')) return;
  for (const direction of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
    const handle = document.createElement('div');
    handle.className = `nhd-resize ${direction}`;
    handle.dataset.direction = direction;
    dialog.append(handle);
  }
}



function makeResizable(dialog, storageKey, options = {}) {
  const { minWidth = 360, minHeight = 220 } = options;
  const storage = `nhd-size-${storageKey}`;
  let saved = readStoredPosition(storage);

  const apply = () => {
    if (!dialog.offsetWidth && !dialog.offsetHeight) return;
    if (!saved) return;
    const width = clamp(Number(saved.width) || minWidth, minWidth, window.innerWidth - 16);
    const height = clamp(Number(saved.height) || minHeight, minHeight, window.innerHeight - 16);
    dialog.style.width = `${width}px`;
    if (!dialog.classList.contains('is-docked')) {
      dialog.style.height = `${height}px`;
    }
  };
  dialog.__nhdApplySize = apply;
  window.addEventListener('resize', apply);

  dialog.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    const handle = target?.closest('.nhd-resize');
    if (!handle) return;

    const direction = handle.dataset.direction || '';
    const dock = dialog.dataset.dock;
    if (dock && /[ns]/.test(direction)) return;
    if (dock === 'right' && direction.includes('e')) return;
    if (dock === 'left' && direction.includes('w')) return;
    const rect = dialog.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = rect.left;
    const startTop = rect.top;
    const startWidth = rect.width;
    const startHeight = rect.height;
    const right = startLeft + startWidth;
    const bottom = startTop + startHeight;

    const onMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      let width = startWidth;
      let height = startHeight;
      let left = startLeft;
      let top = startTop;

      if (direction.includes('e')) {
        width = clamp(startWidth + dx, minWidth, window.innerWidth - startLeft - 8);
      }
      if (direction.includes('w')) {
        width = clamp(startWidth - dx, minWidth, right - 8);
        left = right - width;
      }
      if (direction.includes('s')) {
        height = clamp(startHeight + dy, minHeight, window.innerHeight - startTop - 8);
      }
      if (direction.includes('n')) {
        height = clamp(startHeight - dy, minHeight, bottom - 8);
        top = bottom - height;
      }

      if (dialog.classList.contains('is-docked')) {
        height = window.innerHeight;
        top = 0;
        left = dialog.dataset.dock === 'right' ? Math.max(0, window.innerWidth - width) : 0;
      }

      dialog.style.width = `${width}px`;
      dialog.style.height = `${height}px`;
      dialog.style.left = `${left}px`;
      dialog.style.top = `${top}px`;
      dialog.style.right = 'auto';
      dialog.style.bottom = 'auto';
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      const width = Number.parseFloat(dialog.style.width) || startWidth;
      let height = Number.parseFloat(dialog.style.height) || startHeight;
      const left = Number.parseFloat(dialog.style.left) || startLeft;
      const top = Number.parseFloat(dialog.style.top) || startTop;
      if (dialog.classList.contains('is-docked')) {
        height =
          Number(dialog.dataset.preDockHeight) ||
          Math.max(minHeight, Math.min(window.innerHeight - 16, window.innerHeight * 0.7));
      }
      saved = { width, height };
      storePosition(storage, saved);
      storePosition(`nhd-pos-${storageKey}`, { left, top });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    event.preventDefault();
    event.stopPropagation();
  });
}

function initFabDrag(host, button) {
  const storage = 'nhd-fab-pos';
  let saved = readStoredPosition(storage);

  const apply = () => {
    const width = 66;
    const height = 66;
    const side = saved?.side === 'left' ? 'left' : 'right';
    let top = Number(saved?.top);
    if (!Number.isFinite(top)) top = window.innerHeight * 0.42;
    top = clamp(top, 12, window.innerHeight - height - 12);
    const left = side === 'left' ? 14 : Math.max(14, window.innerWidth - width - 14);
    host.style.left = `${left}px`;
    host.style.top = `${top}px`;
    host.style.right = 'auto';
    host.style.bottom = 'auto';
    saved = { side, top };
  };

  apply();
  window.addEventListener('resize', apply);

  button.addEventListener(
    'click',
    (event) => {
      if (button.dataset.dragged === '1') {
        delete button.dataset.dragged;
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const rect = host.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = rect.left;
    const startTop = rect.top;
    let moved = false;

    const onMove = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      const left = clamp(startLeft + dx, 8, window.innerWidth - 74);
      const top = clamp(startTop + dy, 8, window.innerHeight - 74);
      host.style.left = `${left}px`;
      host.style.top = `${top}px`;
      host.style.right = 'auto';
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (!moved) return;
      button.dataset.dragged = '1';
      setTimeout(() => {
        delete button.dataset.dragged;
      }, 350);
      const currentLeft = Number.parseFloat(host.style.left) || startLeft;
      const currentTop = Number.parseFloat(host.style.top) || startTop;
      const side = currentLeft + 33 < window.innerWidth / 2 ? 'left' : 'right';
      const top = clamp(currentTop, 12, window.innerHeight - 78);
      const left = side === 'left' ? 14 : Math.max(14, window.innerWidth - 80);
      host.style.left = `${left}px`;
      host.style.top = `${top}px`;
      saved = { side, top };
      storePosition(storage, saved);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  });
}

function toast(message, type = 'info') {
  if (!APP.toastHost) return;
  const item = h('div', { class: `nhd-toast ${type}`, text: message });
  APP.toastHost.append(item);
  setTimeout(() => {
    item.style.opacity = '0';
    item.style.transition = 'opacity .2s';
    setTimeout(() => item.remove(), 220);
  }, 3400);
}

function triggerMarkup(onClick) {
  const button = h(
    'button',
    {
      class: 'nhd-trigger',
      type: 'button',
      title: '收集页面数据并发送到桌面应用',
      'aria-label': '发送到桌面应用',
      onclick: onClick,
    },
    icon('download'),
    h('span', { text: '下载' }),
  );
  return button;
}

function buildTriggerHost(extraClass = '') {
  const host = document.createElement('span');
  host.className = `nhd-trigger-slot${extraClass ? ` ${extraClass}` : ''}`;
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = CSS;
  const trigger = () => {
    try {
      // 18comic images must be descrambled in the page; the desktop app can't
      // download them, so open the in-page panel instead of handing off.
      if (typeof isJmHost === 'function' && isJmHost()) {
        togglePanel();
        return;
      }
    } catch (error) {
      /* fall through to the desktop handoff */
    }
    openLocalApp();
  };
  const button = triggerMarkup(trigger);
  try {
    if (typeof isJmHost === 'function' && isJmHost()) {
      button.title = '打开多源下载面板（18comic 在浏览器内解密下载）';
      button.setAttribute('aria-label', '打开多源下载面板');
    }
  } catch (error) {
    /* keep the default labels */
  }
  shadow.append(style, button);
  return { host, button };
}

function openLocalApp() {
  const fallback = () => {
    togglePanel();
    toast('桌面应用未启动，已切换为页面内面板。', 'warn');
  };
  if (/jsdom/i.test(navigator.userAgent || '')) {
    fallback();
    return;
  }
  if (typeof GM_xmlhttpRequest !== 'function') {
    fallback();
    return;
  }

  const withPageUrls = (gallery) => {
    if (!gallery) return gallery;
    const accessToken =
      gallery.accessToken ||
      (gallery.source === 'nhentai' && typeof getAccessToken === 'function'
        ? getAccessToken()
        : '');
    if (gallery.pageUrls?.length) {
      return accessToken ? { ...gallery, accessToken } : gallery;
    }
    if (!gallery.media_id || !gallery.pages) return gallery;
    if (gallery.source === 'nhentai') {
      const pages = gallery.images?.pages || [];
      return {
        ...gallery,
        accessToken,
        pageUrls: Array.from({ length: gallery.pages }, (_, index) =>
          `https://i.nhentai.net/galleries/${gallery.media_id}/${index + 1}.${imageExtension(
            pages[index] || { t: 'j' },
          )}`,
        ),
      };
    }
    if (gallery.source === 'hanimeone') {
      return {
        ...gallery,
        pageUrls: Array.from(
          { length: gallery.pages },
          (_, index) =>
            `https://i.nhentai.net/galleries/${gallery.media_id}/${index + 1}.jpg`,
        ),
      };
    }
    return gallery;
  };

  const probeExpired = async (gallery) => {
    const url = gallery?.thumbUrl || gallery?.coverUrl;
    if (!url || typeof GM_xmlhttpRequest !== 'function') return false;
    const statusOf = (method) =>
      new Promise((resolve) => {
        GM_xmlhttpRequest({
          method,
          url,
          timeout: 4000,
          onload: (response) => resolve(Number(response.status) || 0),
          onerror: () => resolve(0),
          ontimeout: () => resolve(0),
        });
      });
    const head = await statusOf('HEAD');
    if (head !== 404 && head !== 410) return false;
    const get = await statusOf('GET');
    return get === 404 || get === 410;
  };

  const collect = async () => {
    if (!APP.gallery) {
      APP.gallery = await loadCurrentGallery(currentGalleryId());
    }
    if (!APP.gallery) throw new Error('当前页面没有作品数据');
    if (!APP.scan.result || APP.scan.status === 'idle') {
      // Open the desktop app immediately with the current gallery, then let
      // the full scan replace it when the candidates are ready.
      GM_xmlhttpRequest({
        method: 'POST',
        url: `${DESKTOP_APP_URL}api/load`,
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify({
          clientId: APP.clientId,
          scriptVersion:
            (typeof GM_info !== 'undefined' && GM_info?.script?.version) || '',
          source: APP.searchSource,
          partial: true,
          seq: nextScanPayloadSeq(),
          scanToken: APP.scanToken,
          workKey: galleryWorkKey(APP.gallery),
          current: withPageUrls(APP.gallery),
          magazineIssue: magazineIssueInfo(APP.gallery),
          translations: [],
          series: [],
          highRelated: [],
          lowRelated: [],
          related: [],
          sameAuthor: [],
          titleOnly: [],
          magazineIssues: [],
          expiredCount: 0,
        }),
        timeout: 5000,
        onload() {},
        onerror() {},
        ontimeout() {},
      });
      toast('正在收集页面数据，请稍等…');
      await scanVariants(true);
    }
    const result = APP.scan.result || {
      translations: [],
      series: [],
      related: [],
    };
    const current = withPageUrls(APP.gallery);
    const translations = (result.translations || []).map(withPageUrls);
    const compilations = (result.compilations || []).map(withPageUrls);
    const series = (result.series || []).map(withPageUrls);
    const highRelated = (result.highRelated || result.related || []).map(
      withPageUrls,
    );
    const lowRelated = (result.lowRelated || result.sameAuthor || []).map(
      withPageUrls,
    );
    const related = highRelated;
    const sameAuthor = lowRelated;
    const titleOnly = (result.titleOnly || []).map(withPageUrls);
    const magazineIssues = (result.magazineIssues || []).map(withPageUrls);
    const allCandidates = [
      current,
      ...translations,
      ...compilations,
      ...series,
      ...related,
      ...sameAuthor,
      ...titleOnly,
      ...magazineIssues,
    ].filter(Boolean);
    toast('正在检查候选封面是否失效…');
    // Only verify the current page. Probing every candidate produced false
    // 404s on rotating CDN hosts and silently removed valid chapters.
    const checked = await mapLimit([current], 1, async (gallery) => ({
      gallery,
      expired: await probeExpired(gallery),
    }));
    const expiredIds = new Set(
      checked
        .filter((item) => item.expired)
        .map((item) => String(item.gallery.id)),
    );
    APP.expiredIds = expiredIds;
    APP.expiredCount = expiredIds.size;
    if (APP.panelOpen || APP.panelMinimized) renderPanel();
    const mark = (gallery) =>
      gallery && expiredIds.has(String(gallery.id))
        ? { ...gallery, expired: true }
        : gallery;
    const payload = buildScanPayload(APP.scan.result || result, false);
    const markList = (list) =>
      (list || []).map(mark).filter((item) => item && !item.expired);
    payload.current = mark(payload.current);
    payload.translations = markList(payload.translations);
    payload.compilations = markList(payload.compilations);
    payload.series = markList(payload.series);
    payload.highRelated = markList(payload.highRelated);
    payload.lowRelated = markList(payload.lowRelated);
    payload.related = markList(payload.related);
    payload.sameAuthor = markList(payload.sameAuthor);
    payload.titleOnly = markList(payload.titleOnly);
    payload.magazineIssues = markList(payload.magazineIssues);
    payload.authorMagazineIssues = markList(payload.authorMagazineIssues);
    payload.expiredCount = expiredIds.size;
    return payload;
  };

  collect()
    .then((payload) => {
      GM_xmlhttpRequest({
        method: 'POST',
        url: `${DESKTOP_APP_URL}api/load`,
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify(payload),
        timeout: 20000,
        onload(response) {
          if (response.status >= 200 && response.status < 300) {
            toast('已发送到桌面应用', 'success');
            startDesktopCommandPoll();
          } else {
            fallback();
          }
        },
        onerror: fallback,
        ontimeout: fallback,
      });
    })
    .catch(() => fallback());
}

let desktopCommandTimer = null;

function reportMagazineResults(requestId, issue, results, error, sources, partial) {
  // nhentai's official CBZ endpoint requires the browser session token; magazine
  // search runs on an nhentai page, so attach it for desktop downloads.
  const accessToken =
    typeof getAccessToken === 'function' ? getAccessToken() : '';
  const enriched = (results || []).map((gallery) => {
    if (!gallery || gallery.accessToken || !accessToken) return gallery;
    if (gallery.source !== 'nhentai') return gallery;
    return { ...gallery, accessToken };
  });
  GM_xmlhttpRequest({
    method: 'POST',
    url: `${DESKTOP_APP_URL}api/magazine-result`,
    headers: { 'Content-Type': 'application/json' },
    data: JSON.stringify({
      requestId: requestId || '',
      issue: issue || '',
      results: enriched,
      sources: sources || [],
      partial: !!partial,
      error: error || '',
    }),
    timeout: 10000,
    onload() {},
    onerror() {},
    ontimeout() {},
  });
}

function reportMagazineAck(requestId) {
  if (!requestId) return;
  GM_xmlhttpRequest({
    method: 'POST',
    url: `${DESKTOP_APP_URL}api/magazine-ack`,
    headers: { 'Content-Type': 'application/json' },
    data: JSON.stringify({ requestId }),
    timeout: 5000,
    onload() {},
    onerror() {},
    ontimeout() {},
  });
}

function reportHydratedResult(requestId, gallery, error) {
  GM_xmlhttpRequest({
    method: 'POST',
    url: `${DESKTOP_APP_URL}api/hydrate-result`,
    headers: { 'Content-Type': 'application/json' },
    data: JSON.stringify({
      requestId: requestId || '',
      id: gallery?.id || '',
      gallery: gallery || null,
      error: error || '',
    }),
    timeout: 10000,
    onload() {},
    onerror() {},
    ontimeout() {},
  });
}

function reportOfficialResult(requestId, url, error) {
  if (!requestId) return;
  GM_xmlhttpRequest({
    method: 'POST',
    url: 'http://127.0.0.1:8790/api/official-url',
    headers: { 'Content-Type': 'application/json' },
    data: JSON.stringify({ requestId, url: url || '', error: error || '' }),
    timeout: 5000,
    onload() {},
    onerror() {},
    ontimeout() {},
  });
}

function zeriReclassifyMergeScore(gallery) {
  if (!gallery) return 0;
  return (
    (gallery.artists || []).length * 4 +
    (gallery.tags || []).length +
    (gallery.pageUrls || []).length +
    (gallery.pages ? 2 : 0) +
    (gallery.hydrated ? 3 : 0)
  );
}

function countResultItems(result) {
  let total = 0;
  for (const key of [
    'translations',
    'compilations',
    'series',
    'related',
    'lowRelated',
    'sameAuthor',
    'titleOnly',
    'magazineIssues',
    'authorMagazineIssues',
  ]) {
    total += ((result && result[key]) || []).length;
  }
  return total;
}

function runDeferredZeriReclassify() {
  try {
    if (APP.lastFullReclassifyToken === APP.scanToken) {
      nhdDiag('reclassify-all-skip', { reason: 'token-done' });
      return;
    }
    if (APP.searchSource !== 'zeri' || !APP.scan.result || !APP.gallery) return;
    const collected = new Map();
    const add = (gallery) => {
      if (!gallery || gallery.id == null) return;
      const id = String(gallery.id);
      delete gallery.fallbackKept;
      delete gallery.fallbackPending;
      delete gallery.sameAuthorShort;
      delete gallery.relatedFallback;
      const previousCopy = collected.get(id);
      if (
        !previousCopy ||
        zeriReclassifyMergeScore(gallery) > zeriReclassifyMergeScore(previousCopy)
      ) {
        collected.set(id, gallery);
      }
    };
    for (const key of [
      'translations',
      'compilations',
      'series',
      'highRelated',
      'related',
      'lowRelated',
      'sameAuthor',
      'titleOnly',
      'magazineIssues',
      'authorMagazineIssues',
    ]) {
      for (const gallery of APP.scan.result[key] || []) {
        add(gallery);
        for (const variant of gallery.seriesVariants || []) add(variant);
      }
    }
    if (!collected.size) return;
    const previous = APP.scan.result;
    const next = buildZeriResult(APP.gallery, collected);
    const beforeCount = countResultItems(previous);
    const afterCount = countResultItems(next);
    if (beforeCount >= 5 && afterCount < beforeCount * 0.5) {
      nhdDiag('reclassify-all-skip', {
        reason: 'result-shrunk',
        before: beforeCount,
        after: afterCount,
      });
      return;
    }
    for (const key of [
      'partial',
      'message',
      'errors',
      'hydrateRemaining',
      'hydrateFinished',
      'scanToken',
    ]) {
      if (previous[key] !== undefined) next[key] = previous[key];
    }
    APP.scan.result = next;
    APP.hydrateRemaining = 0;
    APP.hydrateFinished = true;
    APP.lastFullReclassifyToken = APP.scanToken;
    renderPanel();
    postScanPayload(next, false);
    nhdDiag('reclassify-all-done', {
      reason: 'deferred-after-scan',
      collected: collected.size,
      translations: (next.translations || []).length,
      series: (next.series || []).length,
      related: (next.related || []).length,
      sameAuthor: (next.sameAuthor || []).length,
    });
  } catch (error) {
    nhdDiag('reclassify-all-error', {
      reason: 'deferred-after-scan',
      message: String((error && error.message) || error),
    });
    try {
      postScanPayload(APP.scan.result || {}, false);
    } catch (flushError) {
      /* ignore */
    }
  }
}

function scheduleDeferredZeriReclassify(delay) {
  if (!APP.pendingZeriReclassifyAll || APP.searchSource !== 'zeri') return;
  APP.pendingZeriReclassifyAll = false;
  setTimeout(() => {
    try {
      runDeferredZeriReclassify();
    } catch (error) {
      /* ignore */
    }
  }, Number(delay) || 400);
}

async function loadSameAuthorWorks() {
  if (!APP.gallery || !APP.scan.result || APP.sameAuthorLoading) return;
  APP.sameAuthorLoading = true;
  setPanelStatus('正在加载同作者作品…');
  renderPanel();
  const token = APP.scanToken;
  try {
    const works = await fetchSameAuthorWorks(APP.gallery, {
      limit: 20,
      maxPages: 1,
      onProgress: (message) => setPanelStatus(message),
      isCancelled: () => token !== APP.scanToken,
    });
    if (token !== APP.scanToken) return;
    const result = APP.scan.result;
    const existing = new Set();
    for (const key of [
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
    ]) {
      for (const gallery of result[key] || []) {
        if (gallery && gallery.id != null) existing.add(String(gallery.id));
      }
    }
    const added = works.filter((gallery) => !existing.has(String(gallery.id)));
    result.sameAuthor = [...(result.sameAuthor || []), ...added];
    APP.scan.result = result;
    toast(
      added.length
        ? `已加载 ${added.length} 个同作者作品`
        : '没有新的同作者作品',
    );
    renderPanel();
    postScanPayload(result, false);
  } catch (error) {
    toast(error?.message || String(error), 'error');
  } finally {
    APP.sameAuthorLoading = false;
    renderPanel();
  }
}

function startDesktopCommandPoll() {
  if (desktopCommandTimer || typeof GM_xmlhttpRequest !== 'function') return;
  const pollDesktopCommand = () => {
    GM_xmlhttpRequest({
      method: 'GET',
      url: `${DESKTOP_APP_URL}api/command?clientId=${encodeURIComponent(APP.clientId)}`,
      timeout: 2000,
      onload(response) {
        if (response.status < 200 || response.status >= 300) return;
        let command = null;
        try {
          command = JSON.parse(response.responseText).command;
        } catch (error) {
          return;
        }
        if (!command) return;
        if (command.action === 'zeri-reclassify' && Array.isArray(command.galleries)) {
          try {
            nhdDiag('reclassify-enter', { updates: command.galleries.length });
            if (APP.searchSource === 'zeri' && APP.scan.result && APP.gallery) {
              const collected = new Map();
              const collectList = (list) => {
                for (const gallery of list || []) {
                  if (gallery && gallery.id != null) collected.set(String(gallery.id), gallery);
                }
              };
              const previous = APP.scan.result || {};
              collectList(previous.translations);
              collectList(previous.compilations);
              collectList(previous.series);
              collectList(previous.related);
              collectList(previous.highRelated);
              collectList(previous.lowRelated);
              collectList(previous.sameAuthor);
              collectList(previous.titleOnly);
              collectList(previous.magazineIssues);
              if (APP.gallery.id != null) collected.set(String(APP.gallery.id), APP.gallery);
              for (const update of command.galleries) {
                if (!update || update.id == null) continue;
                const target = collected.get(String(update.id));
                if (!target) continue;
                const merged = { ...target };
                for (const key of [
                  'pages',
                  'pageUrls',
                  'media_id',
                  'artists',
                  'tags',
                  'languages',
                  'cId',
                  'comicId',
                  'url',
                  'webUrl',
                  'sourceUrl',
                ]) {
                  if (update[key] == null) continue;
                  if (key === 'tags') {
                    merged.tags = mergeTagDetails(target.tags, update.tags);
                    continue;
                  }
                  merged[key] = update[key];
                }
                merged.artistGuessed = false;
                merged.hydrated = true;
                collected.set(String(update.id), merged);
              }
              const previousStats = previous.zeriStats;
              const next = buildZeriResult(APP.gallery, collected);
            const beforeCount = countResultItems(previous);
            const afterCount = countResultItems(next);
            if (beforeCount >= 5 && afterCount < beforeCount * 0.5) {
              nhdDiag('reclassify-all-skip', {
                reason: 'result-shrunk',
                before: beforeCount,
                after: afterCount,
              });
              return;
            }
              if (previousStats) next.zeriStats = previousStats;
              APP.scan.result = next;
              APP.hydrateRemaining = 0;
              renderPanel();
              postScanPayload(next, false);
              nhdDiag('reclassify', {
                updates: command.galleries.length,
                collected: collected.size,
                series: (next.series || []).length,
                related: (next.related || []).length,
                sameAuthor: (next.sameAuthor || []).length,
              });
              nhdDebugLog('reclassify-done', {
                updates: command.galleries.length,
                collected: collected.size,
                series: (next.series || []).length,
                related: (next.related || []).length,
                sameAuthor: (next.sameAuthor || []).length,
              });
            }
          } catch (error) {
            nhdDiag('reclassify-error', {
              message: String((error && error.message) || error),
            });
            nhdDebugLog('reclassify-error', {
              message: String((error && error.message) || error),
            });
            try { postScanPayload(APP.scan.result || {}, false); } catch (flushError) { }
          }
          return;
        }
        if (command.action === 'official-gm' && command.galleryId) {
          const requestId = command.requestId || '';
          const fallbackTab = (error) => {
            reportOfficialResult(requestId, '', error || '官方申请失败');
          };
          if (command.source === 'hentaizap') {
            requestHentaiZapOfficial(command.galleryId)
              .then((url) => reportOfficialResult(requestId, url, ''))
              .catch((error) =>
                fallbackTab(error?.message || 'HentaiZap 官方下载失败'),
              );
            return;
          }
          GM_xmlhttpRequest({
            method: 'POST',
            url: `https://nhentai.net/api/v2/galleries/${command.galleryId}/download?format=cbz`,
            headers: {
              Accept: 'application/json',
              Authorization: `User ${command.accessToken || ''}`,
            },
            timeout: 6000,
            onload(response) {
              try {
                if (response.status < 200 || response.status >= 300) {
                  fallbackTab();
                  return;
                }
                const data = JSON.parse(response.responseText);
                const url = data?.url ? new URL(String(data.url), location.href).href : '';
                if (!url) {
                  fallbackTab();
                  return;
                }
                reportOfficialResult(requestId, url, '');
              } catch (error) {
                fallbackTab();
              }
            },
            onerror() {
              fallbackTab();
            },
            ontimeout() {
              fallbackTab();
            },
          });
          return;
        }
        if (command.action === 'official-url' && command.url) {
          try {
            const tab = GM_openInTab(command.url, { active: false, insert: true });
            setTimeout(() => {
              try {
                tab?.close?.();
              } catch (error) {
                /* ignore */
              }
            }, 15000);
          } catch (error) {
            window.open(command.url, '_blank', 'noopener');
          }
          return;
        }
        if (command.action === 'magazine-search' && command.issue) {
          const requestId = command.requestId || '';
          const issue = command.issue;
          reportMagazineAck(requestId);
          (async () => {
            try {
              const aggregate = await searchMagazineMultiSource(
                issue,
                command.gallery,
                {
                  onProgress() {},
                  onPartial(partial) {
                    reportMagazineResults(
                      requestId,
                      issue,
                      partial.results,
                      '',
                      partial.sources,
                      true,
                    );
                  },
                },
              );
              reportMagazineResults(
                requestId,
                issue,
                aggregate.results,
                '',
                aggregate.sources,
              );
            } catch (error) {
              reportMagazineResults(
                requestId,
                issue,
                [],
                error?.message || '杂志搜索失败',
                [],
              );
            }
          })();
          return;
        }
        if (command.action === 'hydrate-gallery' && command.gallery) {
          const requestId = command.requestId || '';
          const gallery = command.gallery;
          (async () => {
            try {
              const source = gallery.source || APP.searchSource;
              let full = null;
              if (source === 'zeri') {
                full = await hydrateZeriCandidate(gallery, { force: true });
              } else if (source === 'hanimeone') {
                full = await hydrateHanimeoneCandidate(gallery, {
                  force: true,
                });
              } else if (source === '18comic') {
                full = await jmHydrateGallery(gallery);
              } else {
                full = await hydrateGalleryCandidate(gallery, {
                  force: true,
                });
              }
              if (!full) throw new Error('没有拿到作品详情');
              reportHydratedResult(requestId, full, '');
            } catch (error) {
              reportHydratedResult(
                requestId,
                null,
                error?.message || '补全失败',
              );
            }
          })();
          return;
        }
        if (command.action === 'hentaizap-gallery' && command.url) {
          const requestId = command.requestId || '';
          (async () => {
            try {
              const gallery = await fetchHentaiZapGalleryByUrl(command.url);
              reportHydratedResult(requestId, gallery, '');
            } catch (error) {
              reportHydratedResult(
                requestId,
                null,
                error?.message || 'HentaiZap 链接解析失败',
              );
            }
          })();
          return;
        }
        if (APP.scan.status === 'loading') {
          if (command.action === 'zeri-reclassify-all') {
            APP.pendingZeriReclassifyAll = true;
            nhdDiag('reclassify-all-deferred', {});
          }
          return;
        }
        if (command.action === 'hydrate-rest') {
          nhdDiag('hydrate-rest-command', {
            hasResult: !!APP.scan.result,
            hasGallery: !!APP.gallery,
            source: APP.searchSource,
            hidden: !!document.hidden,
          });
          sendCommandAck('hydrate-rest');
          // Manual click should try immediately, but keep the backoff level so
          // repeated clicks do not keep restarting at 30s.
          clearHydrateRetry();
          if (!APP.scan.result && APP.gallery) {
            scanVariants(true, false);
            return;
          }
          const restSource = (APP.gallery && APP.gallery.source) || APP.searchSource;
          if (restSource === 'zeri' && APP.gallery && APP.scan.result) {
            try {
              APP.scanToken += 1;
              const hydrateToken = APP.scanToken;
              const pending = zeriPendingCandidates(APP.scan.result).length;
              APP.hydrateTotal = pending;
              APP.hydrateDone = 0;
              APP.hydrateFailed = 0;
              APP.hydrateSuccess = 0;
              APP.hydrateTimeout = 0;
              APP.hydrateStopped = '';
              APP.hydrateRemaining = pending;
              APP.hydrateFinished = false;
              window.setStatus(`开始补全 Zeri 候选（共 ${pending} 个）…`);
              renderPanel();
              postScanPayload(APP.scan.result, false);
              continueZeriBackground(APP.gallery, APP.scan.result, {
                isCancelled: () => hydrateToken !== APP.scanToken,
                skipArtistCrawl: true,
                batchSize: 60,
                onProgress: (message) => {
                  if (hydrateToken === APP.scanToken) setPanelStatus(message);
                },
                onHydrateProgress: (done, total, failed) => {
                  if (hydrateToken !== APP.scanToken) return;
                  APP.hydrateDone = done;
                  APP.hydrateTotal = total;
                  APP.hydrateFailed = Number(failed) || 0;
                  APP.hydrateSuccess = Math.max(
                    0,
                    (Number(done) || 0) - (Number(failed) || 0),
                  );
                  APP.hydrateRemaining = Math.max(0, total - done);
                  APP.hydrateFinished = done >= total;
                  renderPanel();
                },
                onPartial: (next) => {
                  if (hydrateToken !== APP.scanToken) return;
                  renderPanel();
                  postScanPayload(next, false);
                },
              })
                .then(() => {
                  if (hydrateToken !== APP.scanToken) return;
                  APP.hydrateFinished = true;
                  APP.hydrateRemaining = 0;
                  renderPanel();
                  postScanPayload(APP.scan.result, false);
                })
                .catch((error) => {
                  if (hydrateToken !== APP.scanToken) return;
                  const message = `Zeri 继续补全失败：${error?.message || error}`;
                  APP.scan.errors = [...(APP.scan.errors || []), message];
                  APP.hydrateStopped = 'error';
                  renderPanel();
                  postScanPayload(APP.scan.result, false);
                });
            } catch (error) {
              const message = `Zeri 继续补全失败：${error?.message || error}`;
              APP.scan.errors = [...(APP.scan.errors || []), message];
              renderPanel();
              postScanPayload(APP.scan.result, false);
            }
            return;
          }
          if (APP.scan.result) {
            APP.scanToken += 1;
            const hydrateToken = APP.scanToken;
            hydrateVisibleCandidates(APP.scan.result, hydrateToken)
              .then(() => {
                if (hydrateToken !== APP.scanToken) return;
                try {
                  postScanPayload(APP.scan.result, false);
                } catch (error) {
                  /* ignore */
                }
              })
              .catch(() => {
                if (hydrateToken !== APP.scanToken) return;
                try {
                  postScanPayload(APP.scan.result, false);
                } catch (error) {
                  /* ignore */
                }
              });
          }
          return;
        }
        if (command.action === 'artist-works') {
          sendCommandAck('artist-works');
          loadSameAuthorWorks();
          return;
        }
        if (command.action === 'sync-hydrated' && Array.isArray(command.galleries)) {
          try {
            const result = APP.scan.result;
            if (result) {
              let nextResult = result;
              for (const item of command.galleries) {
                const meta = item && (item.gallery || item.meta);
                if (!meta) continue;
                const id = item.id != null ? item.id : meta.id;
                if (id == null) continue;
                replaceCandidateEverywhere(nextResult, {
                  ...meta,
                  id,
                  hydrated: true,
                });
              }
              APP.hydrateRemaining = lightweightCandidateIds(nextResult).length;
              if (APP.hydrateRemaining === 0) {
                APP.hydrateFinished = true;
                APP.hydrateStopped = '';
                APP.hydrateDone = APP.hydrateTotal || APP.hydrateDone;
                APP.hydrateRetryAttempt = 0;
                clearHydrateRetry();
                // Desktop enrichment may have supplied creator/title/page data
                // that arrived after the browser's own final reclassification.
                const reclassified = reclassifyAfterHydration(nextResult, {
                  desktop: true,
                });
                if (reclassified !== nextResult) {
                  nextResult = reclassified;
                  APP.scan.result = nextResult;
                }
              }
              if (APP.panelOpen || APP.panelMinimized) renderPanel();
              if (typeof nhdDiag === 'function') {
                nhdDiag('sync-hydrated', {
                  count: command.galleries.length,
                  remaining: APP.hydrateRemaining,
                });
              }
              postScanPayload(nextResult, false);
            }
          } catch (error) {
            /* ignore malformed sync payloads */
          }
          sendCommandAck('sync-hydrated');
          return;
        }
        if (command.action === 'zeri-reclassify-all') {
          if (APP.lastFullReclassifyToken === APP.scanToken) {
            nhdDiag('reclassify-all-skip', { reason: 'token-done' });
            return;
          }
          try {
            const now = Date.now();
            if (APP.lastZeriReclassifyAllAt && now - APP.lastZeriReclassifyAllAt < 1500) {
              nhdDiag('reclassify-all-skip', { reason: 'debounce' });
              return;
            }
            APP.lastZeriReclassifyAllAt = now;
            nhdDiag('reclassify-all-enter', {
              source: APP.searchSource,
              hasResult: !!APP.scan.result,
              hasGallery: !!APP.gallery,
            });
            if (APP.searchSource !== 'zeri' || !APP.scan.result || !APP.gallery) {
              return;
            }
            const collected = new Map();
            const add = (gallery) => {
              if (!gallery || gallery.id == null) return;
              const id = String(gallery.id);
              delete gallery.fallbackKept;
              delete gallery.fallbackPending;
              delete gallery.sameAuthorShort;
              delete gallery.relatedFallback;
              const previousCopy = collected.get(id);
              if (
                !previousCopy ||
                zeriReclassifyMergeScore(gallery) > zeriReclassifyMergeScore(previousCopy)
              ) {
                collected.set(id, gallery);
              }
            };
            for (const key of [
              'translations',
              'compilations',
              'series',
              'highRelated',
              'related',
              'lowRelated',
              'sameAuthor',
              'titleOnly',
              'magazineIssues',
              'authorMagazineIssues',
            ]) {
              for (const gallery of APP.scan.result[key] || []) {
                add(gallery);
                for (const variant of gallery.seriesVariants || []) add(variant);
              }
            }
            if (!collected.size) return;
            const previous = APP.scan.result;
            const next = buildZeriResult(APP.gallery, collected);
            const allBefore = countResultItems(previous);
            const allAfter = countResultItems(next);
            if (allBefore >= 5 && allAfter < allBefore * 0.5) {
              nhdDiag('reclassify-all-skip', { reason: 'result-shrunk', before: allBefore, after: allAfter });
              return;
            }
            for (const key of [
              'partial',
              'message',
              'errors',
              'hydrateRemaining',
              'hydrateFinished',
              'scanToken',
              'zeriStats',
            ]) {
              if (previous[key] !== undefined) next[key] = previous[key];
            }
            APP.scan.result = next;
            APP.hydrateRemaining = 0;
            APP.hydrateFinished = true;
            APP.lastFullReclassifyToken = APP.scanToken;
            renderPanel();
            postScanPayload(next, false);
            nhdDiag('reclassify-all-done', {
              collected: collected.size,
              translations: (next.translations || []).length,
              series: (next.series || []).length,
              related: (next.related || []).length,
              sameAuthor: (next.sameAuthor || []).length,
            });
            nhdDebugLog('reclassify-all-done', {
              collected: collected.size,
              series: (next.series || []).length,
              related: (next.related || []).length,
            });
          } catch (error) {
            nhdDiag('reclassify-all-error', {
              message: String((error && error.message) || error),
            });
            nhdDebugLog('reclassify-all-error', {
              message: String((error && error.message) || error),
            });
            try {
              postScanPayload(APP.scan.result || {}, false);
            } catch (flushError) {
              /* ignore */
            }
          }
          return;
        }
        if (command.action === 'clear-cache') {
          clearDetailCache();
          sendCommandAck('clear-cache');
          toast('详情缓存已清空', 'success');
          return;
        }
        if (command.source) APP.searchSource = command.source;
        scanVariants(true, !!command.deep, !!command.fresh)
          .then(() => openLocalApp())
          .catch(() => {});
      },
      onerror() {},
      ontimeout() {},
    });
  };
  desktopCommandTimer = setInterval(pollDesktopCommand, 1500);
  pollDesktopCommand();
  document.addEventListener(
    'visibilitychange',
    () => {
      if (!document.hidden) pollDesktopCommand();
    },
    { passive: true },
  );
}

function togglePanel() {
  if (APP.panelMinimized) restorePanel();
  else if (APP.panelOpen) minimizePanel();
  else openPanel();
}

function maybeOpenPanelFromHash() {
  try {
    if (!/nhd-open/i.test(String(location.hash || ''))) return;
    if (APP.panelOpen) return;
    openPanel();
  } catch (error) {
    /* ignore */
  }
}

function initUi() {
  if (APP.overlay) return;

  try {
    const saved = JSON.parse(localStorage.getItem('nhd-range-unsupported') || '[]');
    if (Array.isArray(saved)) APP.rangeUnsupportedOrigins = new Set(saved);
  } catch (error) {
    /* ignore */
  }

  APP.overlay = createOverlay(true);
  APP.overlay.dialog.classList.add('nhd-panel-window');
  makeDraggable(APP.overlay.dialog, '.nhd-head, .nhd-foot', 'panel', 76, 'left', true);
  makeResizable(APP.overlay.dialog, 'panel', { minWidth: 520, minHeight: 280 });

  APP.downloadOverlay = createOverlay(true);
  APP.downloadOverlay.dialog.classList.add('nhd-download-dialog', 'nhd-download-window');
  APP.downloadOverlay.host.style.zIndex = '2147483100';
  makeDraggable(APP.downloadOverlay.dialog, '.nhd-dl-panel', 'download', 120);
  makeResizable(APP.downloadOverlay.dialog, 'download', {
    minWidth: 360,
    minHeight: 220,
  });

  const toastHost = document.createElement('div');
  toastHost.className = 'nhd-toast-host';
  const toastShadow = toastHost.attachShadow({ mode: 'open' });
  const toastStyle = document.createElement('style');
  toastStyle.textContent = CSS;
  toastShadow.append(toastStyle);
  (document.body || document.documentElement).append(toastHost);
  APP.toastHost = toastShadow;

  const fab = buildTriggerHost('nhd-fab-host');
  fab.button.classList.add('nhd-fab-button');
  APP.triggerHost = fab.host;
  APP.triggerButton = fab.button;
  (document.body || document.documentElement).append(fab.host);
  initFabDrag(fab.host, fab.button);

  window.addEventListener('beforeunload', (event) => {
    if (!APP.download?.running) return;
    event.preventDefault();
    event.returnValue = '';
  });

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      if (APP.downloadOpen) {
        if (APP.download?.running) {
          toast('下载进行中，请先取消下载。');
        } else {
          closeDownloadDialog();
        }
        event.stopPropagation();
      } else if (APP.panelOpen) {
        closePanel();
        event.stopPropagation();
      }
    },
    true,
  );
}

function openPanel() {
  if (APP.panelMinimized) {
    restorePanel();
    return;
  }
  if (APP.panelOpen) {
    APP.overlay.dialog.__nhdApplyPosition?.();
    return;
  }
  APP.panelOpen = true;
  APP.panelMinimized = false;
  APP.overlay.open();
  renderPanel();

  const id = currentGalleryId();
  if (!id) {
    APP.loadError = '无法从当前网址识别作品 ID。';
    renderPanel();
    return;
  }

  if (APP.gallery && APP.gallery.id === id) {
    if (APP.scan.status === 'done' || (APP.scan.status === 'loading' && APP.scan.running)) {
      renderPanel();
    } else {
      // A scan may have been aborted by closing the panel; restart it.
      scanVariants();
    }
    return;
  }

  // Show whatever the page already exposes while the API request is in flight.
  const pageGallery = pageGalleryObject();
  if (pageGallery) {
    try {
      APP.gallery = normalizeGallery({ ...pageGallery, id });
      renderPanel();
    } catch (error) {
      /* ignored */
    }
  }

  loadPanel(id);
}

async function loadPanel(id) {
  APP.loadError = '';
  try {
    const gallery = await loadCurrentGallery(id);
    if (!APP.panelOpen && !APP.panelMinimized) return;
    APP.gallery = gallery;
    APP.scan = {
      status: 'idle',
      running: false,
      message: '',
      errors: [],
      result: { translations: [], series: [], related: [], seriesBase: '' },
    };
    renderPanel();
    scanVariants();
  } catch (error) {
    if (!APP.panelOpen && !APP.panelMinimized) return;
    APP.loadError = error?.message || String(error);
    renderPanel();
  }
}

function scanCacheKey() {
  return `${APP.gallery?.source || 'nhentai'}:${APP.gallery?.id || 0}:${APP.searchSource}`;
}

function galleryKey(gallery) {
  return `${gallery.source || 'nhentai'}:${gallery.id}`;
}

function mergeScanCache(result) {
  const key = scanCacheKey();
  const previous = APP.scanCache.get(key) || {
    translations: [],
    series: [],
    related: [],
    sameAuthor: [],
    magazineIssues: [],
    authorMagazineIssues: [],
    seriesBase: result.seriesBase || '',
  };

  const categories = [
    'translations',
    'compilations',
    'series',
    'related',
    'sameAuthor',
    'magazineIssues',
    'authorMagazineIssues',
  ];
  const kindOf = new Map();
  for (const category of categories) {
    for (const gallery of result[category] || []) {
      kindOf.set(galleryKey(gallery), category);
    }
  }

  const merged = {
    ...result,
    translations: [...(result.translations || [])],
    series: [...(result.series || [])],
    related: [...(result.related || [])],
    sameAuthor: [...(result.sameAuthor || [])],
    magazineIssues: [...(result.magazineIssues || [])],
    authorMagazineIssues: [...(result.authorMagazineIssues || [])],
  };

  for (const category of categories) {
    for (const gallery of previous[category] || []) {
      const id = galleryKey(gallery);
      if (kindOf.has(id)) continue;
      kindOf.set(id, category);
      merged[category].push(gallery);
    }
  }

  APP.scanCache.set(key, {
    translations: merged.translations,
    compilations: merged.compilations || [],
    series: merged.series,
    related: merged.related,
    sameAuthor: merged.sameAuthor || [],
    magazineIssues: merged.magazineIssues || [],
    authorMagazineIssues: merged.authorMagazineIssues || [],
    seriesBase: merged.seriesBase || previous.seriesBase || '',
  });
  try {
    if (typeof GM_setValue === 'function') {
      GM_setValue(
        SCAN_CACHE_KEY,
        JSON.stringify({ entries: Object.fromEntries(APP.scanCache) }),
      );
    }
  } catch (error) {
    /* ignore */
  }
  return merged;
}

function withResultPageUrls(result) {
  const copy = { ...result };
  for (const key of [
    'translations',
    'compilations',
    'series',
    'highRelated',
    'lowRelated',
    'related',
    'sameAuthor',
    'titleOnly',
    'magazineIssues',
  ]) {
    if (Array.isArray(result[key])) {
      copy[key] = result[key].map(withCandidatePageUrls);
    }
  }
  return copy;
}

function galleryWorkKey(gallery = APP.gallery) {
  return `${gallery?.source || 'nhentai'}:${gallery?.id ?? 0}`;
}

function nextScanPayloadSeq() {
  APP.scanPayloadSeq = Math.max(
    Date.now() * 1000,
    (APP.scanPayloadSeq || 0) + 1,
  );
  return APP.scanPayloadSeq;
}

function zeriPendingCandidates(result) {
  const pending = [];
  const seen = new Set();
  for (const key of [
    'translations',
    'series',
    'related',
    'highRelated',
    'lowRelated',
    'sameAuthor',
    'titleOnly',
  ]) {
    for (const gallery of result[key] || []) {
      if (!gallery || gallery.id == null) continue;
      // nhentai /related recommendations stay lightweight on purpose.
      if (gallery.relatedSource) continue;
      const id = String(gallery.id);
      if (seen.has(id)) continue;
      seen.add(id);
      const hasPages = (gallery.pageUrls || []).length > 0;
      const hasCreator = (gallery.artists || []).some(Boolean);
      if (!hasPages || !hasCreator) pending.push(gallery);
    }
  }
  return pending;
}

function setZeriHydrationStats(result) {
  const pending = zeriPendingCandidates(result).length;
  APP.hydrateTotal = pending;
  APP.hydrateDone = 0;
  APP.hydrateRemaining = pending;
  APP.hydrateFinished = pending === 0;
  APP.hydrateFinishedTotal = pending === 0 ? 0 : pending;
}

function sendCommandAck(action) {
  try {
    if (typeof GM_xmlhttpRequest !== 'function') return;
    const payload = {
      clientId: APP.clientId,
      scriptVersion:
        (typeof GM_info !== 'undefined' && GM_info?.script?.version) || '',
      source: APP.searchSource || 'nhentai',
      partial: false,
      seq: nextScanPayloadSeq(),
      scanToken: APP.scanToken,
      workKey: APP.gallery ? galleryWorkKey(APP.gallery) : '',
      commandAck: action,
      current: APP.gallery || {},
    };
    GM_xmlhttpRequest({
      method: 'POST',
      url: `${DESKTOP_APP_URL}api/load`,
      headers: { 'Content-Type': 'application/json' },
      data: JSON.stringify(payload),
      timeout: 4000,
      onload() {},
      onerror() {},
      ontimeout() {},
    });
  } catch (error) {
    /* ack is best-effort */
  }
}

function buildScanPayload(result, partial = true) {
  result = withResultPageUrls(result);
  const token = typeof getAccessToken === 'function' ? getAccessToken() : '';
  if (token) {
    const attach = (gallery) =>
      gallery
        ? {
            ...gallery,
            accessToken: token,
            ...(Array.isArray(gallery.seriesVariants)
              ? {
                  seriesVariants: gallery.seriesVariants.map((variant) =>
                    variant ? { ...variant, accessToken: token } : variant,
                  ),
                }
              : {}),
          }
        : gallery;
    if (APP.gallery) APP.gallery = { ...APP.gallery, accessToken: token };
    for (const key of [
      'translations',
      'compilations',
      'series',
      'highRelated',
      'lowRelated',
      'related',
      'sameAuthor',
      'titleOnly',
      'magazineIssues',
      'authorMagazineIssues',
    ]) {
      if (Array.isArray(result[key])) result[key] = result[key].map(attach);
    }
  }
  const hydrationStats = hydrationCardStats(result);
  const sameAuthorList = result.sameAuthor || [];
  const sameAuthorIds = new Set(
    sameAuthorList.filter(Boolean).map((gallery) => String(gallery.id)),
  );
  const lowRelatedList = (result.lowRelated || result.sameAuthor || []).filter(
    (gallery) => gallery && !sameAuthorIds.has(String(gallery.id)),
  );
  const payload = {
      clientId: APP.clientId,
      seq: nextScanPayloadSeq(),
      workKey: galleryWorkKey(APP.gallery),
      scriptVersion:
        (typeof GM_info !== 'undefined' && GM_info?.script?.version) || '',
      partial,
      scanToken: APP.scanToken,
      message: APP.scan.message || '',
      nextAction: recommendedNextAction({
        errors: partial ? [] : result.errors || APP.scan.errors || [],
        hydrateRemaining: Number(APP.hydrateRemaining) || 0,
        hasCandidates: ['translations', 'compilations', 'series', 'related', 'sameAuthor', 'titleOnly']
          .some((key) => Array.isArray(result[key]) && result[key].length > 0),
      }),
      source: APP.searchSource,
      current: withCandidatePageUrls(APP.gallery),
      magazineIssue: magazineIssueInfo(APP.gallery),
      translations: result.translations || [],
      compilations: result.compilations || [],
      series: result.series || [],
      highRelated: result.highRelated || result.related || [],
      // For Zeri the desktop UI renders sameAuthor and the payload only mirrored
      // it into lowRelated, which doubled the payload size on every post.
      // For nhentai, lowRelated mirrors sameAuthor; drop the duplicated ids so
      // the desktop does not re-hydrate the same work twice.
      lowRelated: APP.searchSource === 'zeri' ? [] : lowRelatedList,
      related: result.related || [],
      sameAuthor: sameAuthorList,
      titleOnly: result.titleOnly || [],
      magazineIssues: result.magazineIssues || [],
      authorMagazineIssues: result.authorMagazineIssues || [],
      errors: partial ? [] : result.errors || APP.scan.errors || [],
      hydrateRemaining: Number(APP.hydrateRemaining) || 0,
      hydrateDone: Number(APP.hydrateDone) || 0,
      hydrateTotal: Number(APP.hydrateTotal) || 0,
      hydrateFinished: !!APP.hydrateFinished,
      hydrateFinishedTotal: Number(APP.hydrateFinishedTotal) || 0,
      hydrateSuccess: Number(APP.hydrateSuccess) || 0,
      hydrateFailed: Number(APP.hydrateFailed) || 0,
      hydrateTimeout: Number(APP.hydrateTimeout) || 0,
      hydrateStopped: APP.hydrateStopped || '',
      hydrateRetryAt: Number(APP.hydrateRetryAt) || 0,
      hydrateRetryAttempt: Number(APP.hydrateRetryAttempt) || 0,
      expiredCount: 0,
      hydratePendingCards: hydrationStats.missing,
      hydratePendingIds: lightweightCandidateIds(result).slice(0, 80),
      hydrateMissingCreatorCards: hydrationStats.missing,
      hydrateMissingTagCards: hydrationStats.missingTags,
      hydrateUnlabeledCards: hydrationStats.unlabeled,
      zeriStats: result.zeriStats || null,
      diag: NHD_DIAG.slice(-160),
      queryStats: Array.isArray(result.queryStats)
        ? result.queryStats.slice(-200)
        : [],
      searchSource: APP.searchSource,
      hydrateDebug: {
        remaining: Number(APP.hydrateRemaining) || 0,
        done: Number(APP.hydrateDone) || 0,
        total: Number(APP.hydrateTotal) || 0,
        failed: Number(APP.hydrateFailed) || 0,
        finished: !!APP.hydrateFinished,
      },
  };
  return payload;
}

function postScanPayload(result, partial = true) {
  if (typeof GM_xmlhttpRequest !== 'function') return;
  const payload = buildScanPayload(result, partial);
  APP.lastScanPayload = payload;
  sendScanPayload(payload);
}

let scanPayloadRetryTimer = null;
let scanPayloadRetryAttempt = 0;

function sendScanPayload(payload) {
  if (typeof GM_xmlhttpRequest !== 'function') return;
  GM_xmlhttpRequest({
    method: 'POST',
    url: `${DESKTOP_APP_URL}api/load`,
    headers: { 'Content-Type': 'application/json' },
    data: JSON.stringify(payload),
    timeout: 4000,
    onload(response) {
      if (response.status >= 200 && response.status < 300) {
        scanPayloadRetryAttempt = 0;
        if (scanPayloadRetryTimer) {
          clearTimeout(scanPayloadRetryTimer);
          scanPayloadRetryTimer = null;
        }
        return;
      }
      scheduleScanPayloadRetry();
    },
    onerror: scheduleScanPayloadRetry,
    ontimeout: scheduleScanPayloadRetry,
  });
}

function scheduleScanPayloadRetry() {
  if (scanPayloadRetryTimer) return;
  if (scanPayloadRetryAttempt >= 5) {
    scanPayloadRetryAttempt = 0;
    return;
  }
  scanPayloadRetryAttempt += 1;
  const delay = Math.min(30000, 2000 * Math.pow(2, scanPayloadRetryAttempt - 1));
  scanPayloadRetryTimer = setTimeout(() => {
    scanPayloadRetryTimer = null;
    if (APP.lastScanPayload) sendScanPayload(APP.lastScanPayload);
  }, delay);
}

function replaceCandidateEverywhere(result, full) {
  const id = String(full.id);
  for (const key of Object.keys(result)) {
    if (!Array.isArray(result[key])) continue;
    result[key] = result[key].map((item) => {
      if (!item || String(item.id) !== id) return item;
      // Keep display-only flags (source markers) when hydrated details replace
      // the lightweight candidate object.
      const replacement = { ...full };
      for (const flag of [
        'relatedSource',
        'relatedFallback',
        'fallbackKept',
        'fallbackPending',
        'sameAuthorShort',
        'hydrateUnavailable',
        'artistGuessed',
        'authorFiltered',
        'lightweight',
        'kind',
        'seriesBaseKey',
        'seriesPart',
        'seriesPartLabel',
        'similarity',
        'groupQuery',
      ]) {
        if (item[flag]) replacement[flag] = item[flag];
      }
      return replacement;
    });
  }
}

function withCandidatePageUrls(gallery) {
  if (!gallery || !gallery.media_id || !gallery.pages) return gallery;
  if ((gallery.pageUrls || []).length) return gallery;
  if (gallery.source !== 'nhentai') return gallery;
  const pages = gallery.images?.pages || [];
  return {
    ...gallery,
    pageUrls: Array.from({ length: gallery.pages }, (_, index) =>
      `https://i.nhentai.net/galleries/${gallery.media_id}/${index + 1}.${imageExtension(
        pages[index] || { t: 'j' },
      )}`,
    ),
  };
}

const HYDRATE_PENDING_KEY = 'nhd-hydrate-pending-v1';

function hydratePendingStorageKey() {
  return `${APP.gallery?.source || 'nhentai'}:${APP.gallery?.id || 0}`;
}

function saveHydratePending(ids) {
  APP.hydratePendingIds = (ids || []).map(String);
  try {
    if (typeof GM_getValue !== 'function' || typeof GM_setValue !== 'function') return;
    const raw = GM_getValue(HYDRATE_PENDING_KEY, '');
    const map = raw ? JSON.parse(raw) : {};
    map[hydratePendingStorageKey()] = { at: Date.now(), ids: APP.hydratePendingIds };
    GM_setValue(HYDRATE_PENDING_KEY, JSON.stringify(map));
  } catch (error) {
    /* best effort */
  }
}

/** Retry hydration for still-lightweight candidates once the page is visible again. */
function installHydrationRecovery() {
  if (typeof document === 'undefined' || !document.addEventListener) return;
  if (APP.hydrationRecoveryInstalled) return;
  APP.hydrationRecoveryInstalled = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!APP.scan || !APP.scan.result || APP.scan.status === 'loading') return;
    // Respect the rate-limit backoff: a pending retry timer already owns the
    // next attempt; firing another pass here just hits 429 again.
    if (APP.hydrateRetryTimer || Number(APP.hydrateRetryAt) > Date.now()) return;
    const pending = lightweightCandidateIds(APP.scan.result).length;
    if (!pending) return;
    if (typeof nhdDiag === 'function') {
      nhdDiag('hydrate-recovery', { pending, hidden: !!document.hidden });
    }
    hydrateVisibleCandidates(APP.scan.result, APP.scanToken).catch(() => {});
  });
}

function markHydrateFailure(gallery, result) {
  if (!gallery) return;
  gallery.hydrateFailures = (Number(gallery.hydrateFailures) || 0) + 1;
  if (gallery.hydrateFailures >= 2) gallery.hydrateUnavailable = true;
  if (typeof replaceCandidateEverywhere === 'function') {
    replaceCandidateEverywhere(result, { ...gallery });
  }
}

function hydrateRetryDelay(attempt) {
  const level = Math.max(1, Math.min(5, Number(attempt) || 1));
  return Math.min(5 * 60 * 1000, 30000 * Math.pow(2, level - 1));
}

function clearHydrateRetry() {
  if (APP.hydrateRetryTimer) {
    clearTimeout(APP.hydrateRetryTimer);
    APP.hydrateRetryTimer = null;
  }
  APP.hydrateRetryAt = 0;
}

function scheduleHydrateRetry(result, token) {
  if (APP.hydrateRetryTimer) return;
  const attempt = Math.min(3, (Number(APP.hydrateRetryAttempt) || 0) + 1);
  if (attempt > 3) return;
  APP.hydrateRetryAttempt = attempt;
  const delay = hydrateRetryDelay(attempt);
  APP.hydrateRetryAt = Date.now() + delay;
  if (typeof nhdDiag === 'function') {
    nhdDiag('hydrate-retry-scheduled', { attempt, delay });
  }
  try {
    setPanelStatus(`被 nhentai 限流，约 ${Math.round(delay / 1000)} 秒后自动重试…`);
  } catch (error) {
    /* ignore */
  }
  if (APP.panelOpen || APP.panelMinimized) renderPanel();
  try {
    postScanPayload(result, false);
  } catch (error) {
    /* ignore */
  }
  APP.hydrateRetryTimer = setTimeout(() => {
    APP.hydrateRetryTimer = null;
    APP.hydrateRetryAt = 0;
    if (token !== APP.scanToken) return;
    if (typeof nhdDiag === 'function') nhdDiag('hydrate-retry-start', { attempt });
    hydrateVisibleCandidates(APP.scan.result, APP.scanToken).catch(() => {});
  }, delay);
}

function reclassifyAfterHydration(result, options = {}) {
  if (!APP.gallery || !result) return result;
  const guardKey = options.desktop
    ? 'reclassifiedDesktopToken'
    : 'reclassifiedToken';
  if (APP.scan[guardKey] === APP.scanToken) return result;
  const collected = new Map();
  const add = (gallery) => {
    if (!gallery || gallery.id == null) return;
    const key = String(gallery.id);
    if (!collected.has(key)) {
      collected.set(key, {
        gallery,
        source: gallery.relatedSource ? 'related' : 'search',
      });
    }
    for (const variant of gallery.seriesVariants || []) add(variant);
  };
  for (const key of [
    'translations',
    'compilations',
    'series',
    'highRelated',
    'lowRelated',
    'related',
    'sameAuthor',
    'titleOnly',
    'magazineIssues',
    'authorMagazineIssues',
  ]) {
    for (const gallery of result[key] || []) add(gallery);
  }
  if (!collected.size) return result;
  try {
    const next = buildNhentaiResult(
      APP.gallery,
      collected,
      result.seriesBase || '',
    );
    next.queryStats = result.queryStats;
    next.zeriStats = result.zeriStats;
    next.usedHtmlFallback = result.usedHtmlFallback;
    APP.scan[guardKey] = APP.scanToken;
    return next;
  } catch (error) {
    return result;
  }
}

async function hydrateVisibleCandidates(result, token) {
  if (!result || APP.searchSource !== 'nhentai') return;
  // Scan-complete hydration, visibility recovery and "继续补全" can overlap;
  // only one pass may own APP.hydrate* counters, and a later request is queued.
  if (APP.hydrateRunning) {
    APP.hydrateRerun = true;
    return;
  }
  APP.hydrateRunning = true;
  try {
    return await hydrateVisibleCandidatesInner(result, token);
  } finally {
    APP.hydrateRunning = false;
    if (APP.hydrateRerun) {
      APP.hydrateRerun = false;
      setTimeout(() => {
        hydrateVisibleCandidates(APP.scan.result, APP.scanToken).catch(() => {});
      }, 0);
    }
  }
}

function pruneUnrelatedScanResult(result) {
  if (!result || !APP.gallery) return [];
  if (typeof dropUnrelatedCollected !== 'function') return [];
  const categories = [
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
  const map = new Map();
  for (const category of categories) {
    for (const gallery of result[category] || []) {
      if (gallery && gallery.id != null) {
        map.set(String(gallery.id), { gallery, source: 'search' });
      }
    }
  }
  const dropped = dropUnrelatedCollected(APP.gallery, map);
  if (!dropped.length) return [];
  const droppedIds = new Set(dropped.map(String));
  for (const category of categories) {
    if (!Array.isArray(result[category])) continue;
    result[category] = result[category].filter(
      (gallery) => !gallery || !droppedIds.has(String(gallery.id)),
    );
  }
  if (typeof nhdDiag === 'function') {
    nhdDiag('prune-unrelated-result', {
      count: dropped.length,
      ids: dropped.slice(0, 20),
    });
  }
  return dropped;
}

async function hydrateVisibleCandidatesInner(result, token) {
  if (!result || APP.searchSource !== 'nhentai') return;
  const categories = [
    'translations',
    'compilations',
    'series',
    'highRelated',
    'related',
    'lowRelated',
    'sameAuthor',
    'titleOnly',
    'magazineIssues',
    'authorMagazineIssues',
  ];
  const queue = [];
  const seen = new Set();
  for (const key of categories) {
    for (const gallery of result[key] || []) {
      if (!gallery || gallery.id == null) continue;
      const id = String(gallery.id);
      if (seen.has(id)) continue;
      seen.add(id);
      const hasCreator =
        (gallery.artists || []).some(Boolean) ||
        (gallery.tags || []).some(
          (tag) => tag && (tag.type === 'artist' || tag.type === 'group'),
        );
      if (
        hasCreator &&
        !gallery.lightweight &&
        !candidateNeedsDetails(gallery) &&
        !gallery.artistGuessed
      )
        continue;
      if (!hasCreator && candidateUnlabeledAuthor(gallery)) continue;
      queue.push(gallery);
    }
  }
  if (!queue.length) {
    // Nothing to hydrate: mark the state complete instead of leaving
    // finished=false with total=0 in diagnostics/status.
    APP.hydrateFinished = true;
    APP.hydrateFinishedTotal = APP.hydrateTotal || 0;
    APP.hydrateRemaining = 0;
    APP.hydrateStopped = '';
    clearHydrateRetry();
    APP.hydrateRetryAttempt = 0;
    if (APP.panelOpen || APP.panelMinimized) renderPanel();
    if (token === APP.scanToken) postScanPayload(result, false);
    return;
  }
  if (typeof nhdDiag === 'function') nhdDiag('hydrate-start', { queue: queue.length });
  APP.hydrateFinished = false;
  APP.hydrateFinishedTotal = 0;
  APP.hydrateSuccess = 0;
  APP.hydrateFailed = 0;
  APP.hydrateTimeout = 0;
  APP.hydrateStopped = '';
  APP.hydrateTotal = queue.length;
  APP.hydrateDone = 0;
  APP.hydrateRemaining = queue.length;
  const pendingIds = new Set(queue.map((gallery) => String(gallery.id)));
  saveHydratePending([...pendingIds]);
  for (let index = 0; index < queue.length; index += 1) {
    if (token !== APP.scanToken) return;
    const gallery = queue[index];
    try {
      const outcome = await Promise.race([
        hydrateGalleryCandidate(gallery, { force: true }).then((full) => ({
          full,
          timeout: false,
        })),
        sleep(10000).then(() => ({ full: null, timeout: true })),
      ]);
      if (token !== APP.scanToken) return;
      APP.hydrateDone = index + 1;
      APP.hydrateRemaining = queue.length - index - 1;
      if (outcome.full) {
        APP.hydrateSuccess += 1;
        replaceCandidateEverywhere(result, withCandidatePageUrls(outcome.full));
        pendingIds.delete(String(gallery.id));
        APP.scan.result = result;
      } else if (outcome.timeout) {
        APP.hydrateTimeout += 1;
        markHydrateFailure(gallery, result);
      } else {
        APP.hydrateFailed += 1;
        markHydrateFailure(gallery, result);
      }
      if (APP.panelOpen || APP.panelMinimized) renderPanel();
      if (token !== APP.scanToken) return;
      postScanPayload(result, false);
      if (!outcome.full && nhentaiRateLimitActive()) {
        APP.hydrateStopped = 'rate-limit';
        break;
      }
    } catch (error) {
      APP.hydrateDone = index + 1;
      APP.hydrateFailed += 1;
      APP.hydrateRemaining = queue.length - index - 1;
      if (APP.panelOpen || APP.panelMinimized) renderPanel();
      if (token !== APP.scanToken) return;
      postScanPayload(result, false);
      if (nhentaiRateLimitActive()) {
        APP.hydrateStopped = 'rate-limit';
        break;
      }
    }
    await sleep(180);
    saveHydratePending([...pendingIds]);
  }
  saveHydratePending([...pendingIds]);
  // Details are now known for the hydrated rows; drop anything that turned out
  // to have a conflicting creator and no title evidence. This is also the
  // safety net for lightweight rows that were only kept because they had no
  // details before hydration.
  const pruned = pruneUnrelatedScanResult(result);
  if (pruned.length) {
    for (const id of pruned) pendingIds.delete(String(id));
    saveHydratePending([...pendingIds]);
  }
  const stoppedByRateLimit = APP.hydrateStopped === 'rate-limit';
  APP.hydrateFinished = true;
  APP.hydrateFinishedTotal = APP.hydrateTotal;
  if (APP.hydrateStopped) {
    // Failed/timeout entries stay in pendingIds, so the true remaining count
    // is the pending set (the old total-success-failed formula reported 0
    // while the UI still had a pending card).
    APP.hydrateRemaining = pendingIds.size;
  } else {
    APP.hydrateRemaining = 0;
  }
  APP.hydrateDone = APP.hydrateSuccess + APP.hydrateFailed + APP.hydrateTimeout;
  if (stoppedByRateLimit) {
    scheduleHydrateRetry(result, token);
  } else {
    clearHydrateRetry();
    APP.hydrateRetryAttempt = 0;
  }
  // All visible details are now available: rebuild the classification once so
  // cards that were classified while still lightweight can move to the right
  // bucket. Guarded by scanToken so later desktop enrichment does not cause a
  // second, jittery reclassification.
  if (
    !stoppedByRateLimit &&
    !APP.hydrateStopped &&
    pendingIds.size === 0
  ) {
    const reclassified = reclassifyAfterHydration(result);
    if (reclassified !== result) {
      result = reclassified;
      APP.scan.result = result;
    }
  }
  if (APP.panelOpen || APP.panelMinimized) renderPanel();
  if (token !== APP.scanToken) return;
  postScanPayload(result, false);
}

async function scanVariants(force = false, deep = false, fresh = false) {
  if (!APP.gallery) return;
  if (APP.scan.status === 'loading' && !force) return;

  const token = ++APP.scanToken;
  clearHydrateRetry();
  APP.hydrateRetryAttempt = 0;
  APP.hydrateRemaining = 0;
  APP.hydrateDone = 0;
  APP.hydrateTotal = 0;
  APP.hydrateFinished = false;
  APP.hydrateFinishedTotal = 0;
  APP.hydrateSuccess = 0;
  APP.hydrateFailed = 0;
  APP.hydrateTimeout = 0;
  APP.hydrateStopped = '';
  APP.scan = {
    ...APP.scan,
    status: 'loading',
    running: true,
    deep,
    message: deep ? '深度扫描：准备…' : '准备扫描…',
    errors: [],
    result: { translations: [], series: [], related: [], seriesBase: '' },
  };
  renderPanel();

  // Never let a rate-limited scan block the panel/app indefinitely. Finalize
  // the partial result on a hard deadline; completed queries/details are
  // cached and will be reused by the next scan.
  const scanTimeoutMs = sourceScanTimeoutMs(APP.searchSource, deep);
  const scanTimer = setTimeout(() => {
    if (token !== APP.scanToken) return;
    const partial = mergeScanCache(APP.scan.result || {});
    fillCandidatesFromDetailCache(partial);
    APP.scanToken += 1;
    checkpointNhentaiScanJob();
    abortNhentaiRequests();
    APP.scan = {
      status: 'done',
      running: false,
      deep,
      message: '',
      errors: [
        ...(APP.scan.errors || []),
        '扫描超时，已显示部分结果；再次扫描会从上次进度继续。',
      ],
      result: partial,
    };
    renderPanel();
    postScanPayload(partial, false);
    scheduleDeferredZeriReclassify(600);
  }, scanTimeoutMs);

  try {
    const progress = {
      deep,
      fresh,
      onProgress(message) {
        if (token !== APP.scanToken) return;
        APP.scan.message = message;
        updateScanMessage(message);
        const now = Date.now();
        const currentResult = APP.scan.result || {};
        const hasAny =
          ['translations', 'compilations', 'series', 'related'].some(
            (key) => Array.isArray(currentResult[key]) && currentResult[key].length > 0,
          );
        if (hasAny && now - (APP.scan.lastProgressPayloadAt || 0) >= 1200) {
          APP.scan.lastProgressPayloadAt = now;
          postScanPayload(currentResult, true);
        }
      },
      isCancelled: () => token !== APP.scanToken,
      onPartial(partial) {
        if (token !== APP.scanToken || !partial) return;
        APP.scan.result = partial;
        if (APP.panelOpen || APP.panelMinimized) renderPanel();
        const now = Date.now();
        if (now - (APP.scan.lastPartialSentAt || 0) < 900) return;
        APP.scan.lastPartialSentAt = now;
        postScanPayload(partial, true);
      },
    };
    let result;
    result = await discoverSourceVariants(APP.searchSource, APP.gallery, progress);
    if (token !== APP.scanToken) return;
    result = mergeScanCache(result);
    fillCandidatesFromDetailCache(result);

    // HanimeOne pages often expose only the Japanese title. If a translation
    // of the same work has an English title, use it for the header/file name
    // while keeping the Japanese title as the subtitle.
    if (
      APP.gallery?.source === 'hanimeone' &&
      !/[A-Za-z]{3}/.test(APP.gallery.englishTitle || '')
    ) {
      const candidates = [
        ...(result.translations || []),
        ...(result.series || []),
        ...(result.related || []),
      ];
      const currentJp = normKey(APP.gallery.japaneseTitle);
      const alias = candidates.find(
        (item) =>
          /[A-Za-z]{3}/.test(item.englishTitle || '') &&
          currentJp &&
          normKey(item.japaneseTitle) === currentJp,
      );
      if (alias) {
        APP.gallery.englishTitle = alias.englishTitle;
        APP.gallery.title.english = alias.englishTitle;
        APP.gallery.title.pretty = alias.englishTitle;
      }
    }

    clearTimeout(scanTimer);
    APP.scan = {
      status: 'done',
      running: false,
      message: '',
      errors: result.errors || [],
      result,
    };
    renderPanel();
    if (APP.searchSource === 'zeri') setZeriHydrationStats(result);
    postScanPayload(result, false);
    scheduleDeferredZeriReclassify(400);
    hydrateVisibleCandidates(result, token).catch(() => {});
    if (APP.searchSource === 'zeri') {
      nhdDebugLog('auto-call', { source: APP.searchSource, gallery: !!APP.gallery, series: (result.series || []).length, pending: zeriPendingCandidates(result).length });
      continueZeriBackground(APP.gallery, result, {
        isCancelled: () => token !== APP.scanToken,
        skipArtistCrawl: true,
        batchSize: 60,
        onProgress: (message) => {
          if (token === APP.scanToken) setPanelStatus(message);
        },
        onHydrateProgress: (done, total, failed) => {
          if (token !== APP.scanToken) return;
          APP.hydrateDone = done;
          APP.hydrateTotal = total;
          APP.hydrateFailed = Number(failed) || 0;
          APP.hydrateSuccess = Math.max(
            0,
            (Number(done) || 0) - (Number(failed) || 0),
          );
          APP.hydrateRemaining = Math.max(0, total - done);
          APP.hydrateFinished = done >= total;
          if (APP.panelOpen || APP.panelMinimized) renderPanel();
        },
        onPartial: () => {
          if (token !== APP.scanToken) return;
          APP.scan.result = result;
          if (APP.panelOpen || APP.panelMinimized) renderPanel();
          postScanPayload(result, false);
        },
      }).then(() => {
        nhdDebugLog('auto-done', { done: APP.hydrateDone, total: APP.hydrateTotal });
      }).catch((error) => {
        nhdDebugLog('auto-error', { message: String((error && error.message) || error) });
        if (token !== APP.scanToken) return;
        APP.scan.errors = [
          ...(APP.scan.errors || []),
          'Zeri 后台补全失败：' + ((error && error.message) || error),
        ];
        if (APP.panelOpen || APP.panelMinimized) renderPanel();
        postScanPayload(result, false);
      });
    }
  } catch (error) {
    clearTimeout(scanTimer);
    if (token !== APP.scanToken || isAbortError(error)) return;
    APP.scan = {
      ...APP.scan,
      status: 'error',
      running: false,
      message: error?.message || String(error),
    };
    renderPanel();
    postScanPayload(APP.scan.result || {}, false);
  }
}

function minimizePanel() {
  if (!APP.panelOpen) return;
  APP.panelMinimized = true;
  APP.panelOpen = false;
  APP.overlay.close();
}

function restorePanel() {
  APP.panelMinimized = false;
  APP.panelOpen = true;
  APP.overlay.open();
  renderPanel();
  APP.overlay.dialog.__nhdApplySize?.();
  APP.overlay.dialog.__nhdApplyPosition?.();
  try {
    APP.triggerButton?.blur();
  } catch (error) {
    /* ignore */
  }
}

function closePanel() {
  if (!APP.panelOpen && !APP.panelMinimized) return;
  APP.panelOpen = false;
  APP.panelMinimized = false;
  APP.panelFocusDone = false;
  APP.magazine = null;
  APP.scanToken++;
  if (APP.scan.status === 'loading') {
    APP.scan = { ...APP.scan, status: 'idle', running: false, message: '' };
  }
  APP.overlay.close();
  try {
    APP.triggerButton?.focus();
  } catch (error) {
    /* ignore */
  }
}

function updateScanMessage(message) {
  const node = APP.overlay?.shadow.querySelector('#nhd-scan-status');
  if (node) node.textContent = message;
}

function previewImage(gallery, className) {
  const img = h('img', {
    class: className,
    src: gallery.coverUrl || gallery.thumbUrl || '',
    alt: '',
    loading: 'lazy',
    decoding: 'async',
  });
  img.addEventListener('error', () => {
    if (gallery.thumbUrl && img.getAttribute('src') !== gallery.thumbUrl) {
      img.src = gallery.thumbUrl;
      return;
    }
    img.style.display = 'none';
    if (img.parentElement) img.parentElement.classList.add('nhd-no-image');
  });
  return img;
}

function sourceLabel(gallery) {
  if (gallery?.source === 'hanimeone') return 'HanimeOne';
  if (gallery?.source === 'zeri') return 'Zeri';
  if (gallery?.source === 'hentaizap') return 'HentaiZap';
  if (gallery?.source === '18comic') return '18comic';
  return 'nhentai';
}

function sourceLine(gallery) {
  const source =
    gallery?.source === 'hanimeone'
      ? 'hanimeone'
      : gallery?.source === 'zeri'
        ? 'zeri'
        : gallery?.source === '18comic'
          ? '18comic'
          : 'nhentai';
  return h(
    'div',
    { class: `nhd-source-line source-${source}` },
    h('span', { class: 'nhd-source-dot' }),
    h('span', { text: `源：${sourceLabel(gallery)}` }),
  );
}

function metaChips(gallery, extra = []) {
  const chips = [];
  const placeholders = new Set([
    'unknown',
    'other',
    'mixed',
    'translated',
    'raw',
    'textless',
  ]);
  for (const language of gallery.languages || []) {
    if (!language || placeholders.has(String(language).toLowerCase())) continue;
    chips.push(h('span', { class: languageChipClass(language), text: languageLabel(language) }));
  }
  if (gallery.pages > 0) {
    chips.push(h('span', { class: 'nhd-chip', text: `${gallery.pages} 页` }));
  }
  if (gallery.uncensored) {
    chips.push(h('span', { class: 'nhd-chip uncensored', text: '未修正' }));
  }
  for (const item of extra) chips.push(item);
  return chips;
}

function artistLink(tag) {
  const name = tag.name || '';
  const hanimeone = APP.currentSource === 'hanimeone';
  const zeri = APP.currentSource === 'zeri';
  const jmcomic = APP.currentSource === '18comic';
  let href = tag.url || '';
  if (!href && zeri) {
    href = `https://zeri-m.monster/index.php?route=comic/list&search_key=${encodeURIComponent(
      name,
    )}&category_id=0&only_favorite=0`;
  }
  if (!href && jmcomic && typeof jmSearchUrl === 'function') {
    href = jmSearchUrl(name);
  }
  if (!href && !zeri && tag.slug) {
    href = hanimeone
      ? `https://hanimeone.me/artists/${encodeURIComponent(tag.slug)}/`
      : `/artist/${encodeURIComponent(tag.slug)}/`;
  }
  if (!href && /^[\x00-\x7f]+$/.test(name)) {
    const slug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (slug) {
      href = hanimeone
        ? `https://hanimeone.me/artists/${encodeURIComponent(slug)}/`
        : `/artist/${encodeURIComponent(slug)}/`;
    }
  }
  if (!href) {
    href = hanimeone
      ? `https://hanimeone.me/comics/search?query=${encodeURIComponent(name)}`
      : `/search?q=${encodeURIComponent(`artist:"${name}"`)}`;
  }
  return h('a', {
    class: 'nhd-artist-link',
    href,
    target: '_blank',
    rel: 'noopener noreferrer',
    title: `查看 ${name} 的作品`,
    text: name,
  });
}

function artistLine(gallery) {
  let artistTags =
    gallery.artists && gallery.artists.length
      ? gallery.artists.map((name) => ({ type: 'artist', name }))
      : (gallery.tags || []).filter(
          (tag) => tag.type === 'artist' && tag.name,
        );
  if (!artistTags.length) {
    const groups = [];
    const seenGroups = new Set();
    for (const tag of gallery.tags || []) {
      if (!tag || tag.type !== 'group' || !tag.name) continue;
      const key = String(tag.id || tag.slug || tag.name);
      if (seenGroups.has(key)) continue;
      seenGroups.add(key);
      let href = '';
      if (/^https?:\/\//i.test(tag.url || '')) href = tag.url;
      else if (gallery.source === 'nhentai' && tag.slug) {
        href = `https://nhentai.net/group/${encodeURIComponent(tag.slug)}/`;
      } else if (gallery.source === 'zeri') {
        href = `https://zeri-m.monster/index.php?route=comic/list&search_key=${encodeURIComponent(tag.name)}&category_id=0&only_favorite=0`;
      }
      groups.push({ name: tag.name, href });
    }
    if (groups.length) {
      const children = [];
      groups.forEach((group, index) => {
        if (index) children.push(' / ');
        children.push(
          group.href
            ? h(
                'a',
                {
                  class: 'nhd-artist-link',
                  href: group.href,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                },
                group.name,
              )
            : group.name,
        );
      });
      return h('div', { class: 'nhd-artists' }, ['社团：', ...children]);
    }
    if (gallery.inferredCreator && !artistTags.length) {
      const source = gallery.inferredCreatorSource || gallery.titleCreator || '';
      return h('div', { class: 'nhd-artists' }, [
        '作者：',
        h(
          'span',
          {
            class: 'nhd-artist-link',
            text: `${gallery.inferredCreator}（推断）`,
            title: `该作品没有 artist 标签，作者由标题署名「${source}」推断，仅供分类参考`,
          },
        ),
      ]);
    }
    if (gallery.titleCreator) {
      return h('div', { class: 'nhd-artists' }, [
        h('span', { text: '作者：未知' }),
        h('span', { class: 'nhd-chip', text: `标题署名：${gallery.titleCreator}` }),
      ]);
    }
    return h('div', { class: 'nhd-artists', text: '作者：未知' });
  }

  const children = [];
  artistTags.forEach((tag, index) => {
    if (index) children.push(' / ');
    children.push(artistLink(tag));
  });
  if (gallery.artistGuessed) {
    children.push(h('span', { class: 'nhd-chip', text: '作者未知' }));
  }
  return h('div', { class: 'nhd-artists' }, children);
}

const CANDIDATE_CATEGORY_KEYS = [
  'translations',
  'compilations',
  'series',
  'highRelated',
  'lowRelated',
  'related',
  'sameAuthor',
  'titleOnly',
  'magazineIssues',
  'authorMagazineIssues',
];

function hasCreatorSignal(gallery) {
  if (!gallery) return false;
  if ((gallery.artists || []).some(Boolean)) return true;
  return (gallery.tags || []).some(
    (tag) => tag && (tag.type === 'artist' || tag.type === 'group'),
  );
}

/** True when a nhentai candidate still only has search-result data. */
function candidateNeedsHydration(gallery) {
  if (!gallery || gallery.id == null) return false;
  if (gallery.source && gallery.source !== 'nhentai') return false;
  if (hasCreatorSignal(gallery)) return false;
  if ((gallery.tags || []).length > 0) return false; // details already fetched
  return !!(
    gallery.englishTitle ||
    gallery.japaneseTitle ||
    (gallery.title && (gallery.title.english || gallery.title.japanese))
  );
}

/** Details fetched, but nhentai itself has no artist/group tag for it. */
function candidateUnlabeledAuthor(gallery) {
  if (!gallery || gallery.id == null) return false;
  if (gallery.source && gallery.source !== 'nhentai') return false;
  if (hasCreatorSignal(gallery)) return false;
  return (gallery.tags || []).length > 0;
}

/** True when the candidate still has no detail tags (search-result level data). */
function candidateNeedsDetails(gallery) {
  if (!gallery || gallery.id == null) return false;
  if (gallery.source && gallery.source !== 'nhentai') return false;
  return (gallery.tags || []).length === 0;
}

/** Count hydration states so UI numbers and card badges agree. */
function hydrationCardStats(result) {
  const seen = new Set();
  const stats = { missing: 0, unlabeled: 0, missingTags: 0 };
  for (const key of CANDIDATE_CATEGORY_KEYS) {
    for (const gallery of result?.[key] || []) {
      if (!gallery || gallery.id == null) continue;
      const id = String(gallery.id);
      if (seen.has(id)) continue;
      seen.add(id);
      if (candidateNeedsHydration(gallery)) {
        stats.missing += 1;
      } else if (candidateUnlabeledAuthor(gallery)) {
        stats.unlabeled += 1;
      } else if (
        !(gallery.languages || []).some((lang) => lang && lang !== 'unknown')
      ) {
        stats.missingTags += 1;
      }
    }
  }
  return stats;
}

function lightweightCandidateIds(result) {
  const ids = new Set();
  for (const key of CANDIDATE_CATEGORY_KEYS) {
    for (const gallery of result?.[key] || []) {
      if (candidateNeedsHydration(gallery)) ids.add(String(gallery.id));
    }
  }
  return [...ids];
}

/** Replace still-lightweight candidates with full data from the detail cache. */
function fillCandidatesFromDetailCache(result) {
  if (!result) return 0;
  let filled = 0;
  for (const key of CANDIDATE_CATEGORY_KEYS) {
    const list = result[key];
    if (!Array.isArray(list)) continue;
    for (const gallery of list) {
      if (!candidateNeedsHydration(gallery)) continue;
      let cached = null;
      try {
        cached = readCachedDetail(`nhentai:${gallery.id}`);
      } catch (error) {
        cached = null;
      }
      const full = cached && cached.data;
      if (!full || !hasCreatorSignal(full)) continue;
      replaceCandidateEverywhere(result, withCandidatePageUrls(full));
      filled += 1;
    }
  }
  return filled;
}

function variantCard(gallery, options = {}) {
  const isCurrent = !!options.isCurrent;
  const href =
    gallery.url ||
    (gallery.source === 'hanimeone'
      ? `https://hanimeone.me/comic/${gallery.id}`
      : `/g/${gallery.id}/`);
  const openPage = (event) => {
    if (event.target.closest('button, a')) return;
    try {
      pageWindowObject().open(href, '_blank', 'noopener');
    } catch (error) {
      window.open(href, '_blank', 'noopener');
    }
  };

  const card = h('article', {
    class: `nhd-card${isCurrent ? ' is-current' : ''}`,
    dataset: { id: String(gallery.id) },
    onclick: openPage,
    title: `点击打开 ${sourceLabel(gallery)} 作品页`,
  });

  const thumbLink = h(
    'a',
    { class: 'nhd-thumb', href, target: '_blank', rel: 'noopener noreferrer' },
    gallery.coverUrl || gallery.thumbUrl
      ? previewImage(gallery, '')
      : h('span', { class: 'nhd-thumb-empty' }),
  );

  const chips = metaChips(gallery);
  if (isCurrent) chips.unshift(h('span', { class: 'nhd-chip current', text: '当前页面' }));
  if (gallery.scanlator) {
    chips.push(h('span', { class: 'nhd-chip', text: `翻译：${gallery.scanlator}` }));
  }
  if (gallery.relatedFallback) {
    chips.push(h('span', { class: 'nhd-chip', text: 'nhentai 关联' }));
  }
  if (candidateNeedsHydration(gallery)) {
    chips.push(h('span', { class: 'nhd-chip', text: '详情未补全' }));
  } else if (candidateUnlabeledAuthor(gallery)) {
    chips.push(h('span', { class: 'nhd-chip', text: '无作者标签' }));
  } else if (!(gallery.languages || []).some((lang) => lang && lang !== 'unknown')) {
    chips.push(h('span', { class: 'nhd-chip', text: '标签待补全' }));
  }
  if (gallery.lightweight) {
    chips.push(h('span', { class: 'nhd-chip', text: '轻量结果' }));
  }

  const main = h(
    'div',
    { class: 'nhd-cardmain' },
    h(
      'a',
      {
        class: 'nhd-cardtitle',
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
        text: gallery.englishTitle || gallery.title.pretty || `gallery-${gallery.id}`,
      },
      h('span', { text: ' ' }),
      icon('external'),
    ),
    gallery.japaneseTitle
      ? h('div', { class: 'nhd-cardjp', text: gallery.japaneseTitle })
      : null,
    gallery.source === 'hentaizap' ? null : artistLine(gallery),
    h('div', { class: 'nhd-chips' }, chips),
    sourceLine(gallery),
  );

  const canDownload =
    gallery.source === 'zeri'
      ? !!(gallery.pageUrls && gallery.pageUrls.length && gallery.pages > 0)
      : gallery.source !== 'hanimeone' ||
        (!!gallery.media_id && gallery.pages > 0);
  const action = canDownload
    ? h(
        'button',
        {
          class: 'nhd-btn primary small nhd-dl',
          type: 'button',
          title: '下载此版本',
          onclick: (event) => {
            event.stopPropagation();
            handleDownloadClick(gallery);
          },
        },
        icon('download'),
        h('span', { text: '下载' }),
      )
    : h(
        'a',
        {
          class: 'nhd-btn ghost small',
          href,
          target: '_blank',
          rel: 'noopener noreferrer',
          title: '打开 HanimeOne 页面后下载',
        },
        icon('external'),
        h('span', { text: '打开' }),
      );

  card.append(thumbLink, main, h('div', { class: 'nhd-cardactions' }, action));
  return card;
}

function normWorkKey(g) {
  if (g && g.seriesPart)
    return 'series:' + String(g.seriesBaseKey || '') + ':' + String(g.seriesPart);
  const text = String(
    (g && (g.japaneseTitle || g.englishTitle || (g.title && g.title.pretty))) || '',
  ).toLowerCase();
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[\(\（][^\)\）]*[\)\）]/g, ' ')
    .replace(/\s*[~～].*$/, '')
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]/g, '');
}

function workLangRank(g) {
  const langs = (g && g.languages) || [];
  if (langs.includes('chinese')) return 0;
  if (langs.includes('japanese')) return 1;
  if (langs.includes('english')) return 2;
  return 3;
}

function groupWorkVariants(list) {
  const groups = new Map();
  for (const gallery of list || []) {
    const key = normWorkKey(gallery) || 'id:' + gallery.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(gallery);
  }
  const out = [];
  for (const group of groups.values()) {
    if (group.length === 1) { out.push(group[0]); continue; }
    group.sort(
      (a, b) =>
        workLangRank(a) - workLangRank(b) ||
        (Number(b.pages) || 0) - (Number(a.pages) || 0),
    );
    const representative = group[0];
    const existing = Array.isArray(representative.seriesVariants)
      ? representative.seriesVariants
      : [];
    out.push({ ...representative, seriesVariants: [...existing, ...group.slice(1)] });
  }
  return out;
}

function variantsBlock(gallery) {
  const list = gallery && Array.isArray(gallery.seriesVariants) ? gallery.seriesVariants : [];
  if (!list.length) return null;
  return h(
    'details',
    { class: 'nhd-variants' },
    h('summary', { text: `＋${list.length} 个语言版本（点击展开）` }),
    h(
      'div',
      { class: 'nhd-list' },
      list.map((item) => variantCard(item, { isCurrent: false })),
    ),
  );
}

function cardRow(gallery) {
  return h(
    'div',
    { class: 'nhd-variant-group' },
    variantCard(gallery, { isCurrent: gallery.id === APP.gallery?.id }),
    variantsBlock(gallery),
  );
}

function section(title, items, options = {}) {
  options = options || {};
  if (!items.length && !options.showEmpty) return null;
  if (options.collapsed && items.length) {
    return h(
      'details',
      { class: 'nhd-section nhd-collapsed' },
      h(
        'summary',
        { class: 'nhd-section-head' },
        h('h3', { text: title }),
        h('span', { class: 'nhd-count', text: options.countText || `${items.length} 部` }),
      ),
      options.hint ? h('div', { class: 'nhd-hint', text: options.hint }) : null,
      h(
        'div',
        { class: 'nhd-list' },
        items.map((gallery) => cardRow(gallery)),
      ),
    );
  }
  return h(
    'section',
    { class: 'nhd-section' },
    h(
      'div',
      { class: 'nhd-section-head' },
      h('h3', { text: title }),
      h('span', { class: 'nhd-count', text: options.countText || `${items.length}` }),
    ),
    options.hint ? h('div', { class: 'nhd-hint', text: options.hint }) : null,
    items.length
      ? h(
          'div',
          { class: 'nhd-list' },
          items.map((gallery) =>
            cardRow(gallery),
          ),
        )
      : h('div', { class: 'nhd-empty', text: '无' }),
  );
}

function groupSection(title, items, options = {}) {
  options = options || {};
  return h(
    'section',
    { class: 'nhd-section' },
    h(
      'div',
      { class: 'nhd-group-title' },
      title,
      h('small', { text: `${items.length} 个` }),
    ),
    options.hint ? h('div', { class: 'nhd-hint', text: options.hint }) : null,
    items.length
      ? h(
          'div',
          { class: 'nhd-list' },
          items.map((gallery) =>
            cardRow(gallery),
          ),
        )
      : h('div', { class: 'nhd-empty', text: '无' }),
  );
}

function skeletonList(count = 3) {
  const rows = [];
  for (let i = 0; i < count; i++) {
    rows.push(
      h(
        'div',
        { class: 'nhd-skeleton' },
        h('div', { class: 'nhd-sk thumb' }),
        h(
          'div',
          {},
          h('div', { class: 'nhd-sk line' }),
          h('div', { class: 'nhd-sk line short' }),
          h('div', { class: 'nhd-sk line short' }),
        ),
      ),
    );
  }
  return h('div', { class: 'nhd-list' }, rows);
}

function renderBody() {
  if (APP.loadError && !APP.gallery) {
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'nhd-error' },
        icon('warning'),
        h('div', { text: `读取作品信息失败：${APP.loadError}` }),
      ),
      h(
        'div',
        { class: 'nhd-empty' },
        h('button', {
          class: 'nhd-btn',
          type: 'button',
          text: '重试',
          onclick: () => loadPanel(currentGalleryId()),
        }),
      ),
    );
  }

  if (!APP.gallery) {
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'nhd-scanline' },
        h('span', { class: 'nhd-spinner' }),
        h('span', { id: 'nhd-scan-status', text: '正在读取作品信息…' }),
      ),
      skeletonList(3),
    );
  }

  const result = APP.scan.result || { translations: [], series: [], related: [] };
  const alive = (gallery) => !APP.expiredIds?.has(String(gallery.id));
  const crossSource = APP.searchSource !== APP.currentSource;
  const resultTranslations = (result.translations || [])
    .filter(alive)
    .filter(
      (gallery) =>
        !crossSource ||
        galleryKey(gallery) !== galleryKey(APP.gallery),
    );
  const translations = uniqueById([
    ...(crossSource ? [] : [APP.gallery]),
    ...resultTranslations,
  ]).sort(compareVariants);
  const series = sortVariants((result.series || []).filter(alive));
  const compilations = sortVariants(
    (result.compilations || []).filter(alive),
  );
  const related = sortVariants(
    (result.highRelated || result.related || []).filter(alive),
  );
  const knownIds = new Set(
    [...translations, ...compilations, ...series, ...related].map((item) =>
      galleryKey(item),
    ),
  );
  const magazineIssues = sortVariants(
    (result.magazineIssues || []).filter(
      (item) => alive(item) && !knownIds.has(galleryKey(item)),
    ),
  );
  const sameAuthor = sortVariants(
    (APP.searchSource === 'zeri'
      ? (result.sameAuthor || [])
      : ((result.lowRelated && result.lowRelated.length)
          ? result.lowRelated
          : (result.sameAuthor || []))).filter(
      (item) => alive(item) && !knownIds.has(galleryKey(item)),
    ),
  );
  const titleOnly = sortVariants(
    (result.titleOnly || []).filter(
      (item) => alive(item) && !knownIds.has(galleryKey(item)),
    ),
  );

  const nodes = [];

  if (APP.scan.status === 'loading') {
    nodes.push(
      h(
        'div',
        { class: 'nhd-scanline' },
        h('span', { class: 'nhd-spinner' }),
        h('span', { id: 'nhd-scan-status', text: APP.scan.message || '正在扫描…' }),
      ),
    );
  } else if (APP.scan.status === 'idle') {
    nodes.push(h('div', { class: 'nhd-hint', text: '准备扫描其他版本…' }));
  } else if (APP.scan.status === 'error') {
    nodes.push(
      h(
        'div',
        { class: 'nhd-error' },
        icon('warning'),
        h('div', { text: `扫描失败：${APP.scan.message}` }),
      ),
    );
  }

  if (
    APP.scan.status === 'loading' &&
    !translations.length &&
    !series.length &&
    !related.length &&
    !magazineIssues.length &&
    !sameAuthor.length &&
    !titleOnly.length
  ) {
    nodes.push(skeletonList(3));
  }

  if (APP.scan.errors.length) {
    nodes.push(
      h(
        'div',
        { class: 'nhd-error' },
        icon('warning'),
        h('div', {
          text: formatScanIssue(APP.scan.errors, {
            hydrateRemaining: Number(APP.hydrateRemaining) || 0,
            hasCandidates: !!(translations.length || series.length || related.length),
            actionLabels: { '请求浏览器收集': '重新扫描' },
          }),
        }),
      ),
    );
  }

  if (result.usedHtmlFallback) {
    nodes.push(
      h(
        'div',
        { class: 'nhd-warn info' },
        icon('check'),
        h('div', {
          text: 'nhentai 旧 API 被限制（403），已自动改用网页搜索备用通道；结果可能略少，可点「深度扫描」扩大范围。',
        }),
      ),
    );
  }

  if (APP.expiredCount > 0) {
    nodes.push(
      h('div', {
        class: 'nhd-warn warn',
        text: `可能已失效数量：${APP.expiredCount}`,
      }),
    );
  }

  if (APP.scan.status === 'done' && !APP.scan.deep) {
    nodes.push(
      h('div', {
        class: 'nhd-hint',
        text: '普通扫描已跳过同作者全量作品；需要更多同作者结果请点「深度扫描」。',
      }),
    );
  }

  if (Number(APP.hydrateRemaining) > 0 && !(APP.hydrateFinished && APP.hydrateStopped)) {
    const done = Number(APP.hydrateDone) || 0;
    const total = Number(APP.hydrateTotal) || 0;
    nodes.push(
      h('div', {
        class: 'nhd-hint',
        text: `正在后台补全候选详情 ${done}/${total}，剩余 ${APP.hydrateRemaining} 个；卡片会自动更新。`,
      }),
    );
  } else if (APP.hydrateFinished && Number(APP.hydrateFinishedTotal) > 0) {
    const success = Number(APP.hydrateSuccess) || 0;
    const failed = Number(APP.hydrateFailed) || 0;
    const timeout = Number(APP.hydrateTimeout) || 0;
    const remaining = Number(APP.hydrateRemaining) || 0;
    let text = `候选详情补全完成，共 ${APP.hydrateFinishedTotal} 个。`;
    if (APP.hydrateStopped === 'rate-limit') {
      text = `补全因 nhentai 限流中止：成功 ${success}，失败 ${failed}，超时 ${timeout}，剩余 ${remaining}。`;
    } else if (failed || timeout) {
      text = `补全结束：成功 ${success}，失败 ${failed}，超时 ${timeout}。`;
    }
    nodes.push(h('div', { class: 'nhd-hint', text }));
  }

  const currentGallery =
    translations.find(
      (gallery) => galleryKey(gallery) === galleryKey(APP.gallery),
    ) || APP.gallery;
  const otherTranslations = translations.filter(
    (gallery) => galleryKey(gallery) !== galleryKey(currentGallery),
  );
  nodes.push(
    section('当前作品', [currentGallery], {
      hint: `当前页面来自 ${sourceLabel(currentGallery)}。`,
    }),
  );

  const translationSection = section(
    '其他版本 / 翻译',
    otherTranslations,
    {
      showEmpty: APP.scan.status === 'done',
      hint:
        APP.scan.status === 'done' && !otherTranslations.length
          ? '未找到当前作品的其他语言或同作品版本。'
          : '按 中文 → 日文 → 页数多 → 未修正 排序。',
    },
  );
  if (translationSection) nodes.push(translationSection);

  const incompleteCompilations = compilations.filter(
    (gallery) => gallery && gallery.compilationIncomplete,
  ).length;
  const compilationSection = section('合集 / 合订本', compilations, {
    hint: incompleteCompilations
      ? `其中 ${incompleteCompilations} 个为缺页 / Incomplete 残缺合集；已单独标记，但仍归入合集区。`
      : '标题包含当前作品和另一部作品的合集；页数通常明显多于单话。',
  });
  if (compilationSection) nodes.push(compilationSection);

  const seriesGrouped = groupWorkVariants(series);
  const seriesVariantTotal = seriesGrouped.reduce(
    (count, gallery) => count + 1 + ((gallery.seriesVariants || []).length),
    0,
  );
  const seriesSection = section(
    '同系列作品',
    seriesGrouped,
    series.length
      ? {
          countText:
            seriesVariantTotal > seriesGrouped.length
              ? `${seriesGrouped.length} 部 · 共 ${seriesVariantTotal} 个版本`
              : '',
        }
      : APP.scan.status === 'done'
        ? { hint: '未发现同系列编号作品（标题需形如 “Test 1 / Test 2”）。' }
        : null,
  );
  if (seriesSection) nodes.push(seriesSection);

  if (magazineIssues.length) {
    nodes.push(
      section('同杂志期号', magazineIssues, {
        hint: '同一杂志、且包含当前作者的其他期号；整本内容可能与当前作品不同。',
      }),
    );
  }

  const scanSettled = APP.scan.status === 'done';
  const mergedRelated = uniqueById([...related, ...sameAuthor]).filter(alive);
  const nhentaiRelated = mergedRelated.filter((gallery) => gallery.relatedFallback);
  const fallbackAll = sameAuthor.filter((gallery) => gallery.fallbackKept);
  const fallbackReady = fallbackAll.filter((gallery) => !gallery.fallbackPending);
  const fallbackPending = fallbackAll.filter((gallery) => gallery.fallbackPending);
  const shortWorks = sameAuthor.filter(
    (gallery) => !gallery.fallbackKept && gallery.sameAuthorShort,
  );
  const authorWorks = sameAuthor.filter(
    (gallery) => !gallery.fallbackKept && !gallery.sameAuthorShort,
  );
  const relatedWorks = mergedRelated.filter(
    (gallery) => !gallery.relatedFallback && !gallery.fallbackKept && !gallery.sameAuthorShort,
  );

  if (relatedWorks.length) {
    nodes.push(
      section('相关作品', groupWorkVariants(relatedWorks), {
        hint: '同作者且标题/系列沾边的作品；语言版本已合并。',
      }),
    );
  }
  if (authorWorks.length) {
    nodes.push(
      section('同作者相关作品', groupWorkVariants(authorWorks), {
        collapsed: true,
        countText: `${authorWorks.length} 部`,
        hint: '仅同作者、与当前作品标题无关；点击展开。',
      }),
    );
  }
  if (shortWorks.length) {
    nodes.push(
      section('同作者关联短篇', groupWorkVariants(shortWorks), {
        }),
    );
  }
  if (nhentaiRelated.length) {
    nodes.push(
      section('nhentai 关联', nhentaiRelated, {
        hint: 'nhentai 关联接口返回的推荐结果，不一定是同一作品。',
      }),
    );
  }
  if (fallbackReady.length || fallbackPending.length) {
    const stats = result.zeriStats || {};
    const pendingTotal = Number(stats.fallbackPendingTotal) || fallbackPending.length;
    const unavailable = Number(stats.fallbackUnavailable) || 0;
    const truncated = Number(stats.fallbackTruncated) || 0;
    const extras = [];
    if (pendingTotal) extras.push(`另有 ${pendingTotal} 条详情未补全`);
    if (unavailable) extras.push(`其中 ${unavailable} 条详情不可用`);
    if (truncated) extras.push(`已截断 ${truncated} 条`);
    nodes.push(
      section('相关作品（未确认）', fallbackReady, {
        hint:
          '来自搜索/作者页的兜底结果，作者或标题关联较弱；已按相似度取前 40。' +
          (extras.length ? `（${extras.join('，')}）` : ''),
      }),
    );
  }
  if (titleOnly.length) {
    nodes.push(
      groupSection('可能感兴趣', groupWorkVariants(titleOnly), {
        hint: '标题相同或高度相似，但作者与当前作品不同或未知；可能不是同一作品。',
      }),
    );
  }

  return h('div', {}, nodes);
}

function openMagazine(issue) {
  const query = String(issue || '').trim();
  if (!query) return;
  if (!APP.panelOpen && !APP.panelMinimized) openPanel();
  APP.magazine = { issue: query, status: 'loading', message: '', results: [], sources: [], error: '' };
  renderPanel();
  runMagazineSearch(query);
}

function retryMagazine() {
  if (!APP.magazine) return;
  const query = APP.magazine.issue;
  APP.magazine.status = 'loading';
  APP.magazine.error = '';
  APP.magazine.message = '重新搜索杂志期号…';
  renderPanel();
  runMagazineSearch(query);
}

async function runMagazineSearch(query) {
  try {
    const aggregate = await searchMagazineMultiSource(query, APP.gallery, {
      onProgress(message) {
        if (!APP.magazine || APP.magazine.issue !== query) return;
        APP.magazine.message = message || '';
        renderPanel();
      },
      onPartial(partial) {
        if (!APP.magazine || APP.magazine.issue !== query) return;
        APP.magazine.results = partial.results || [];
        APP.magazine.sources = partial.sources || [];
        renderPanel();
      },
    });
    if (!APP.magazine || APP.magazine.issue !== query) return;
    APP.magazine.status = 'done';
    APP.magazine.results = aggregate.results || [];
    APP.magazine.sources = aggregate.sources || [];
    APP.magazine.message = '';
    renderPanel();
  } catch (error) {
    if (!APP.magazine || APP.magazine.issue !== query) return;
    APP.magazine.status = 'error';
    APP.magazine.error = error?.message || '杂志搜索失败';
    renderPanel();
  }
}

function closeMagazine() {
  APP.magazine = null;
  renderPanel();
}

function renderMagazinePanel() {
  if (!APP.overlay || !APP.magazine) return;
  const m = APP.magazine;
  const older = APP.overlay.shadow.querySelector('.nhd-body');
  const scrollTop = older ? older.scrollTop : 0;
  const bar = h(
    'div',
    { class: 'nhd-toolbar' },
    h(
      'button',
      {
        class: 'nhd-btn ghost small',
        type: 'button',
        text: '← 返回作品',
        onclick: closeMagazine,
      },
    ),
    h('b', { text: `杂志：${m.issue}` }),
    h('span', { class: 'nhd-hint', text: '搜索源：多源' }),
    h('button', {
      class: 'nhd-btn ghost small',
      type: 'button',
      text: '重新搜索',
      onclick: retryMagazine,
    }),
  );
  const nodes = [];
  if (m.status === 'loading') {
    nodes.push(
      h(
        'div',
        { class: 'nhd-scanline' },
        h('span', { class: 'nhd-spinner' }),
        h('span', { text: m.message || '正在搜索多源杂志…' }),
      ),
    );
  } else if (m.status === 'error') {
    nodes.push(
      h('div', { class: 'nhd-error' }, icon('warning'), h('div', { text: m.error })),
    );
  } else {
    const sourceText = (m.sources || [])
      .map((source) => {
        const state =
          source.status === 'error'
            ? `失败${source.error ? `：${source.error}` : ''}`
            : source.status === 'empty'
              ? '无结果'
              : `${source.count || 0} 个`;
        return `${source.label || source.source} ${state}`;
      })
      .join(' · ');
    if (sourceText) nodes.push(h('div', { class: 'nhd-hint', text: sourceText }));
    if (!m.results.length) {
      nodes.push(h('div', { class: 'nhd-hint', text: '没有找到该期号。' }));
    } else {
      nodes.push(
        section('杂志结果（多源）', m.results, {
          hint: '不同来源会分别显示；默认下载为本地 CBZ，官方下载请使用桌面应用。',
        }),
      );
    }
  }
  const body = h('div', { class: 'nhd-body' }, nodes);
  const panel = h(
    'div',
    { class: 'nhd-panel' },
    bar,
    body,
    h(
      'div',
      { class: 'nhd-foot' },
      h('span', { text: '杂志检索：多源' }),
      h('span', { text: '只显示完整期号结果' }),
    ),
  );
  APP.overlay.dialog.replaceChildren(panel);
  body.scrollTop = scrollTop;
  ensureResizeHandles(APP.overlay.dialog);
  APP.overlay.dialog.__nhdApplySize?.();
  APP.overlay.dialog.__nhdApplyPosition?.();
}

function renderPanel() {
  if (!APP.overlay) return;
  if (APP.magazine) {
    renderMagazinePanel();
    return;
  }
  const oldBody = APP.overlay.shadow.querySelector('.nhd-body');
  const scrollTop = oldBody ? oldBody.scrollTop : 0;
  const gallery = APP.gallery;

  const header = gallery
    ? h(
        'div',
        { class: 'nhd-head' },
        gallery.coverUrl || gallery.thumbUrl
          ? previewImage(gallery, 'nhd-cover')
          : h('div', { class: 'nhd-cover' }),
        h(
          'div',
          { class: 'nhd-headmain' },
          h('div', {
            class: 'nhd-eyebrow',
            text: `多源作品下载器 · 搜索源：${sourceLabel({ source: APP.searchSource })}`,
          }),
          h('h2', {
            class: 'nhd-title',
            text: gallery.englishTitle || gallery.title.pretty || `gallery-${gallery.id}`,
          }),
          gallery.japaneseTitle ? h('div', { class: 'nhd-jp', text: gallery.japaneseTitle }) : null,
          h('div', { class: 'nhd-meta' }, metaChips(gallery)),
          sourceLine(gallery),
          magazineIssueInfo(gallery)
            ? h(
                'button',
                {
                  class: 'nhd-footlink',
                  type: 'button',
                  title: '在 HentaiZap 搜索同一杂志期号',
                  text: `查看杂志期号：${magazineIssueInfo(gallery).display} →`,
                  onclick: () => openMagazine(magazineIssueInfo(gallery).display),
                },
              )
            : null,
        ),
        h(
          'button',
          {
            class: 'nhd-close nhd-minimize',
            type: 'button',
            title: '缩小到悬浮按钮',
            'aria-label': '缩小到悬浮按钮',
            onclick: minimizePanel,
          },
          h('span', { text: '−' }),
        ),
        h(
          'button',
          {
            class: 'nhd-close',
            type: 'button',
            title: '关闭',
            'aria-label': '关闭',
            onclick: closePanel,
          },
          icon('close'),
        ),
      )
    : h(
        'div',
        { class: 'nhd-head' },
        h('div', { class: 'nhd-cover' }),
        h(
          'div',
          { class: 'nhd-headmain' },
          h('div', {
            class: 'nhd-eyebrow',
            text: `多源作品下载器 · 搜索源：${sourceLabel({ source: APP.searchSource })}`,
          }),
          h('h2', { class: 'nhd-title', text: '正在读取作品信息…' }),
        ),
        h(
          'button',
          {
            class: 'nhd-close nhd-minimize',
            type: 'button',
            title: '缩小到悬浮按钮',
            'aria-label': '缩小到悬浮按钮',
            onclick: minimizePanel,
          },
          h('span', { text: '−' }),
        ),
        h(
          'button',
          {
            class: 'nhd-close',
            type: 'button',
            title: '关闭',
            'aria-label': '关闭',
            onclick: closePanel,
          },
          icon('close'),
        ),
      );

  const toolbar = h(
    'div',
    { class: 'nhd-toolbar' },
    h(
      'select',
      {
        class: 'nhd-select',
        title: '选择搜索其他版本使用的来源',
        'aria-label': '搜索源',
        onchange: (event) => {
          const value = event.target.value;
          const next =
            value === 'hanimeone'
              ? 'hanimeone'
              : value === 'zeri'
                ? 'zeri'
                : value === '18comic'
                  ? '18comic'
                  : 'nhentai';
          if (next === APP.searchSource) return;
          APP.searchSource = next;
          APP.scanToken++;
          APP.scan = {
            status: 'idle',
            running: false,
            message: '',
            errors: [],
            result: { translations: [], series: [], related: [], seriesBase: '' },
          };
          renderPanel();
          scanVariants(true);
        },
      },
      h('option', {
        value: 'nhentai',
        text: 'nhentai 源',
        title:
          APP.currentSource === 'hanimeone'
            ? '会打开一个后台 nhentai 搜索标签页'
            : '',
        selected: APP.searchSource === 'nhentai',
      }),
      h('option', {
        value: 'hanimeone',
        text: 'hanimeone 源',
        title:
          APP.currentSource === 'nhentai'
            ? '会打开一个后台 HanimeOne 搜索标签页'
            : '',
        selected: APP.searchSource === 'hanimeone',
      }),
      h('option', {
        value: 'zeri',
        text: 'zeri 源',
        title:
          APP.currentSource !== 'zeri'
            ? '会打开一个后台 Zeri 搜索标签页'
            : '',
        selected: APP.searchSource === 'zeri',
      }),
      h('option', {
        value: '18comic',
        text: '18comic 源',
        title:
          APP.currentSource !== '18comic'
            ? '用当前作品标题/作者搜索 18comic'
            : '读取同系列、相关作品与同作者',
        selected: APP.searchSource === '18comic',
      }),
    ),
    h(
      'div',
      { class: 'nhd-dir' },
      icon('folder'),
      h('span', { text: '下载目录：' }),
      h('b', { text: APP.rootName || '未设置（首次下载时选择）' }),
    ),
    h(
      'button',
      {
        class: 'nhd-btn ghost small',
        type: 'button',
        text: APP.rootName ? '更改目录' : '选择目录',
        onclick: () => chooseRootFromUi(),
      },
    ),
    h(
      'select',
      {
        class: 'nhd-select',
        title: '下载格式',
        'aria-label': '下载格式',
        onchange: (event) => {
          APP.format = event.target.value === 'cbz' ? 'cbz' : 'zip';
          try {
            localStorage.setItem('nhd-format-v2', APP.format);
          } catch (error) {
            /* ignore */
          }
          renderPanel();
        },
      },
      [
        h('option', {
          value: 'cbz',
          text: 'CBZ（推荐）',
          selected: APP.format !== 'zip',
        }),
        h('option', {
          value: 'zip',
          text: 'ZIP',
          selected: APP.format === 'zip',
        }),
      ],
    ),
    APP.currentSource === '18comic'
      ? h(
          'select',
          {
            class: 'nhd-select',
            title: '18comic 图片输出格式',
            'aria-label': '18comic 图片输出格式',
            onchange: (event) => {
              const saved =
                typeof jmSetImageOutputFormat === 'function'
                  ? jmSetImageOutputFormat(event.target.value)
                  : 'jpeg';
              toast(
                saved === 'png'
                  ? '18comic 图片将保存为 PNG（无损，体积更大）'
                  : '18comic 图片将保存为 JPEG（体积更小）',
              );
              renderPanel();
            },
          },
          [
            h('option', {
              value: 'jpeg',
              text: '18comic：JPEG（小）',
              selected:
                typeof jmImageOutputFormat === 'function'
                  ? jmImageOutputFormat() !== 'png'
                  : true,
            }),
            h('option', {
              value: 'png',
              text: '18comic：PNG（无损）',
              selected:
                typeof jmImageOutputFormat === 'function' &&
                jmImageOutputFormat() === 'png',
            }),
          ],
        )
      : null,
    h(
      'button',
      {
        class: 'nhd-btn ghost small',
        type: 'button',
        disabled: APP.scan.status === 'loading' || !APP.gallery,
        onclick: () => scanVariants(true),
      },
      icon('refresh'),
      h('span', { text: '重新扫描' }),
    ),
    h(
      'button',
      {
        class: 'nhd-btn ghost small',
        type: 'button',
        title: '搜索更多页、读取更多候选，耗时更长',
        disabled: APP.scan.status === 'loading' || !APP.gallery,
        onclick: () => scanVariants(true, true),
      },
      h('span', { text: '深度扫描' }),
    ),
    APP.searchSource === 'nhentai'
      ? h(
          'button',
          {
            class: 'nhd-btn ghost small',
            type: 'button',
            title: '按需加载同作者作品（不自动执行）',
            disabled:
              APP.scan.status === 'loading' ||
              !APP.gallery ||
              APP.sameAuthorLoading,
            onclick: () => loadSameAuthorWorks(),
          },
          h('span', {
            text: APP.sameAuthorLoading ? '加载中…' : '加载同作者',
          }),
        )
      : null,
    APP.currentSource === '18comic' &&
    APP.gallery?.jm?.albumPage &&
    (APP.gallery.jm.chapterIds || []).length > 1
      ? h(
          'button',
          {
            class: 'nhd-btn primary small',
            type: 'button',
            title: '依次读取专辑全部章节并合并成一个文件下载',
            disabled: APP.download?.running || APP.queueRunning,
            onclick: () => downloadJmAlbum(APP.gallery),
          },
          icon('download'),
          h('span', { text: '整本下载' }),
        )
      : null,
  );

  const note = h(
    'div',
    { class: 'nhd-note' },
    `${sourceLabel({ source: APP.searchSource })} 源自动匹配翻译、同系列与未修正；结果可能不完整，请核对标题。`,
  );

  const body = h('div', { class: 'nhd-body' }, renderBody());

  const foot = h(
    'div',
    { class: 'nhd-foot' },
    h(
      'span',
      {},
      '保存结构：',
      h('code', { text: `作者 / 日文标题 / 英文标题.${APP.format}` }),
    ),
    h('span', {}, '排序：中文 → 日文 → 页数 → 未修正'),
    h('button', {
      class: 'nhd-footlink',
      type: 'button',
      text: '清缓存',
      title: '清空作品详情缓存（4 小时过期）',
      onpointerdown: (event) => event.stopPropagation(),
      onclick: () => {
        clearDetailCache();
        toast('详情缓存已清空', 'success');
      },
    }),
    h('button', {
      class: 'nhd-footlink',
      type: 'button',
      text: '18comic 域名',
      title: '手动指定 18comic APP API 域名；留空恢复自动获取',
      onpointerdown: (event) => event.stopPropagation(),
      onclick: () => {
        const current =
          typeof jmManualApiDomain === 'function' ? jmManualApiDomain() : '';
        const value = window.prompt(
          '18comic API 域名（例如 www.cdngwc.net，留空恢复自动）',
          current,
        );
        if (value === null) return;
        if (typeof jmSetManualApiDomain !== 'function') return;
        const saved = jmSetManualApiDomain(value);
        toast(
          saved ? '已保存 18comic 域名：' + saved : '已恢复自动获取 18comic 域名',
          'success',
        );
      },
    }),
    h('button', {
      class: 'nhd-footlink',
      type: 'button',
      text: '18comic 登录',
      title: '粘贴 18comic Cookie；留空时自动使用浏览器登录态',
      onpointerdown: (event) => event.stopPropagation(),
      onclick: () => {
        const current =
          typeof jmManualCookie === 'function' ? jmManualCookie() : '';
        const value = window.prompt(
          '粘贴 18comic Cookie（如 AVS=...；留空恢复自动使用浏览器登录态）',
          current,
        );
        if (value === null) return;
        if (typeof jmSetManualCookie !== 'function') return;
        const saved = jmSetManualCookie(value);
        toast(
          saved
            ? '已保存 18comic 登录 Cookie'
            : '已恢复自动读取浏览器登录态',
          'success',
        );
      },
    }),
    h('button', {
      class: 'nhd-footlink',
      type: 'button',
      text: '重建索引',
      title: '扫描下载目录并重建库索引（只读，用于查重）',
      onpointerdown: (event) => event.stopPropagation(),
      onclick: () => rebuildLibraryIndexFromUi(),
    }),
  );

  const panel = h('div', { class: 'nhd-panel' }, header, toolbar, note, body, foot);
  APP.overlay.dialog.replaceChildren(panel);
  body.scrollTop = scrollTop;
  ensureResizeHandles(APP.overlay.dialog);
  APP.overlay.dialog.__nhdApplySize?.();
  APP.overlay.dialog.__nhdApplyPosition?.();

  if (!APP.panelFocusDone && APP.panelOpen) {
    APP.panelFocusDone = true;
    try {
      APP.overlay.shadow
        .querySelector('.nhd-close:not(.nhd-minimize)')
        ?.focus({ preventScroll: true });
    } catch (error) {
      /* ignore */
    }
  }
}

async function chooseRootFromUi() {
  try {
    await chooseRoot();
    renderPanel();
    toast(`下载目录：${APP.rootName}`, 'ok');
  } catch (error) {
    if (isAbortError(error)) return;
    toast(error?.message || String(error), 'error');
  }
}


/* ===== src/30-download.js ===== */
/* ------------------------------------------------------------------ *
 * File System Access directory, path checks, streaming CBZ download.
 * ------------------------------------------------------------------ */

const IDB_NAME = 'nhd-downloader';
const IDB_STORE = 'handles';
const IDB_KEY = 'root-directory';

function openHandleDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB 不可用'));
      return;
    }
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB 打开失败'));
  });
}

async function idbGet(key) {
  const db = await openHandleDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const request = tx.objectStore(IDB_STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

async function idbSet(key, value) {
  const db = await openHandleDb();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB 写入中止'));
    });
  } finally {
    db.close();
  }
}

async function loadRootHandle() {
  try {
    const handle = await idbGet(IDB_KEY);
    if (!handle || typeof handle.getDirectoryHandle !== 'function') return;
    if (APP.rootHandle) return; // the user already chose one while IDB was loading
    APP.rootHandle = handle;
    APP.rootName = handle.name || '';
    if (typeof handle.queryPermission === 'function') {
      const permission = await handle.queryPermission({ mode: 'readwrite' });
      APP.rootReady = permission === 'granted';
    } else {
      APP.rootReady = true;
    }
  } catch (error) {
    /* no stored handle, or IDB is blocked */
  }
}

function getDirectoryPicker() {
  try {
    const pageWindow = pageWindowObject();
    if (typeof pageWindow.showDirectoryPicker === 'function') {
      return pageWindow.showDirectoryPicker.bind(pageWindow);
    }
    if (typeof window.showDirectoryPicker === 'function') {
      return window.showDirectoryPicker.bind(window);
    }
  } catch (error) {
    /* ignore */
  }
  return null;
}

async function pickRootDirectory() {
  const picker = getDirectoryPicker();
  if (!picker) {
    throw new Error(
      '当前浏览器不支持“选择文件夹”写入。请使用 Chrome / Edge（Chromium 111+）并安装 Tampermonkey。',
    );
  }
  let handle;
  try {
    handle = await picker({
      id: 'nhd-root',
      mode: 'readwrite',
    });
  } catch (error) {
    if (error && (error.name === 'AbortError' || error.name === 'NotAllowedError')) {
      throw makeAbortError('未选择下载目录');
    }
    throw new Error(`无法选择目录：${error?.message || error}`);
  }
  APP.rootHandle = handle;
  APP.rootName = handle.name || '下载目录';
  APP.rootReady = true;
  await idbSet(IDB_KEY, handle).catch(() => {});
  return handle;
}

async function chooseRoot() {
  if (APP.download?.running) {
    toast('下载进行中，暂时无法更改目录。');
    return;
  }
  await pickRootDirectory();
}

async function ensureRootPermission() {
  let handle = APP.rootHandle;
  if (!handle) handle = await pickRootDirectory();

  let permission = 'granted';
  try {
    if (typeof handle.queryPermission === 'function') {
      permission = await handle.queryPermission({ mode: 'readwrite' });
      if (permission !== 'granted' && typeof handle.requestPermission === 'function') {
        permission = await handle.requestPermission({ mode: 'readwrite' });
      }
    }
  } catch (error) {
    throw new Error(
      `无法获得目录写入权限（${error?.message || error}）。请点击“更改目录”重新选择。`,
    );
  }

  if (permission !== 'granted') {
    throw new Error('未获得下载目录的写入权限，请点击“更改目录”重新选择。');
  }

  APP.rootName = handle.name || APP.rootName || '下载目录';
  APP.rootReady = true;
  await idbSet(IDB_KEY, handle).catch(() => {});
  return handle;
}

async function probePath(root, plan) {
  let dir = root;
  for (let i = 0; i < plan.segments.length; i++) {
    try {
      dir = await dir.getDirectoryHandle(plan.segments[i]);
    } catch (error) {
      if (error && error.name === 'NotFoundError') return { exists: false, missing: i };
      if (error && error.name === 'TypeMismatchError') {
        throw new Error(`路径中的 “${plan.segments[i]}” 已存在且不是文件夹。`);
      }
      throw error;
    }
  }
  try {
    await dir.getFileHandle(plan.fileName);
    return { exists: true, missing: -1 };
  } catch (error) {
    if (error && error.name === 'NotFoundError') return { exists: false, missing: -1 };
    if (error && error.name === 'TypeMismatchError') {
      throw new Error(`目标文件名 “${plan.fileName}” 已被一个文件夹占用。`);
    }
    throw error;
  }
}

const LIBRARY_INDEX_KEY = 'nhd-library-index-v1';
const LIBRARY_INDEX_MAX = 5000;

function libraryIndexEntryKey(gallery) {
  if (!gallery || gallery.id == null) return '';
  const source = gallery.source || 'nhentai';
  return `${source}:${gallery.id}`;
}

function deserializeLibraryIndex(raw) {
  const index = new Map();
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];
    for (const entry of entries) {
      if (!entry || !entry.key || !entry.relPath) continue;
      index.set(entry.key, entry);
    }
  } catch (error) {
    /* ignore corrupt storage */
  }
  return index;
}

function serializeLibraryIndex(index) {
  try {
    return JSON.stringify({
      version: 1,
      entries: [...(index ? index.values() : [])],
    });
  } catch (error) {
    return JSON.stringify({ version: 1, entries: [] });
  }
}

function loadLibraryIndex() {
  try {
    if (typeof GM_getValue !== 'function') return new Map();
    return deserializeLibraryIndex(GM_getValue(LIBRARY_INDEX_KEY, ''));
  } catch (error) {
    return new Map();
  }
}

function persistLibraryIndex(index) {
  try {
    if (typeof GM_setValue !== 'function' || !index) return;
    GM_setValue(LIBRARY_INDEX_KEY, serializeLibraryIndex(index));
  } catch (error) {
    /* ignore quota/disabled storage */
  }
}

function libraryIndexEntryFor(index, gallery) {
  const key = libraryIndexEntryKey(gallery);
  if (!key || !index) return null;
  return index.get(key) || null;
}

/** Insert/refresh one library entry, keeping the newest LIBRARY_INDEX_MAX. */
function recordLibraryEntry(index, gallery, plan, meta = {}) {
  if (!index || !gallery) return null;
  const key = libraryIndexEntryKey(gallery);
  if (!key || !plan) return null;
  const entry = {
    key,
    id: gallery.id,
    source: gallery.source || 'nhentai',
    web: normalizeComicInfoUrl(gallery.webUrl || gallery.url || ''),
    relPath: plan.relPath || '',
    fileName: plan.fileName || '',
    series: meta.series || '',
    number: meta.number || '',
    language: meta.language || '',
    at: Date.now(),
  };
  index.set(key, entry);
  if (index.size > LIBRARY_INDEX_MAX) {
    const oldest = [...index.values()].sort((a, b) => (a.at || 0) - (b.at || 0));
    const overflow = index.size - LIBRARY_INDEX_MAX;
    for (let i = 0; i < overflow; i += 1) {
      if (oldest[i] && oldest[i].key) index.delete(oldest[i].key);
    }
  }
  return entry;
}

/** Does the recorded archive still exist under the downloaded root? */
async function libraryEntryFileExists(root, entry) {
  if (!root || !entry || !entry.relPath) return false;
  const parts = String(entry.relPath)
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return false;
  try {
    let dir = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      dir = await dir.getDirectoryHandle(parts[i]);
    }
    await dir.getFileHandle(parts[parts.length - 1]);
    return true;
  } catch (error) {
    return false;
  }
}

const DOWNLOAD_QUEUE_MAX = 20;

/** Map the source/format preference onto the download engine format. */
function resolveDownloadFormat(gallery, currentSource, preferredFormat) {
  const source = gallery?.source || 'nhentai';
  const crossSource = !!gallery?.source && gallery.source !== currentSource;
  const base = preferredFormat === 'zip' ? 'zip' : 'cbz';
  if (source === 'hanimeone' || source === 'zeri' || source === 'hentaizap' || source === '18comic') {
    return base;
  }
  if (crossSource) return 'cbz';
  return preferredFormat === 'cbz' ? 'cbz' : 'zip';
}

function createQueueTask(gallery, format) {
  return {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    gallery,
    format,
    status: 'queued',
    error: '',
    note: '',
    size: 0,
    progress: null,
    addedAt: Date.now(),
    startedAt: 0,
    finishedAt: 0,
  };
}

function enqueueQueueTask(queue, task) {
  if (!Array.isArray(queue) || !task) return false;
  if (queue.length >= DOWNLOAD_QUEUE_MAX) return false;
  queue.push(task);
  return true;
}

function nextQueueTask(queue) {
  if (!Array.isArray(queue)) return null;
  return queue.find((task) => task && task.status === 'queued') || null;
}

function pendingQueueCount(queue) {
  if (!Array.isArray(queue)) return 0;
  return queue.filter((task) => task && task.status === 'queued').length;
}

function cancelQueueTasks(queue) {
  if (!Array.isArray(queue)) return 0;
  let cancelled = 0;
  for (const task of queue) {
    if (task && task.status === 'queued') {
      task.status = 'cancelled';
      task.finishedAt = Date.now();
      cancelled += 1;
    }
  }
  return cancelled;
}

/** Keep queued/running tasks and the newest `keep` finished ones. */
function pruneQueueTasks(queue, keep = 20) {
  if (!Array.isArray(queue)) return queue;
  const active = queue.filter((task) => task && (task.status === 'queued' || task.status === 'running'));
  const finished = queue
    .filter((task) => task && task.status !== 'queued' && task.status !== 'running')
    .sort((a, b) => (a.finishedAt || 0) - (b.finishedAt || 0))
    .slice(-Math.max(0, keep));
  queue.splice(0, queue.length, ...active, ...finished);
  return queue;
}

function queueTaskTitle(task) {
  const gallery = task?.gallery;
  return (
    gallery?.englishTitle ||
    gallery?.title?.pretty ||
    gallery?.japaneseTitle ||
    `gallery-${gallery?.id || '?'}`
  );
}

/** Derive source/id from a ComicInfo Web URL, for index rebuilds. */
function workKeyFromWebUrl(url) {
  const normalized = normalizeComicInfoUrl(url);
  if (!normalized) return null;
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;
    const matchOn = (pattern) => pattern.exec(path);
    if (/(^|\.)nhentai\.net$/.test(host)) {
      const match = matchOn(/^\/g\/(\d+)/);
      return match ? { source: 'nhentai', id: Number(match[1]) } : null;
    }
    if (/(^|\.)hanimeone\.me$/.test(host)) {
      const match = matchOn(/^\/comic\/(\d+)/);
      return match ? { source: 'hanimeone', id: Number(match[1]) } : null;
    }
    if (/(^|\.)hentaizap\.com$/.test(host)) {
      const match = matchOn(/^\/gallery\/(\d+)/);
      return match ? { source: 'hentaizap', id: Number(match[1]) } : null;
    }
    if (/(^|\.)zeri-m\.monster$/.test(host)) {
      const match = matchOn(/\/comic\/(\d+)/) || matchOn(/\/g\/(\d+)/);
      return match ? { source: 'zeri', id: Number(match[1]) } : null;
    }
    return null;
  } catch (error) {
    return null;
  }
}

const LIBRARY_REBUILD_MAX_FILES = 5000;
const LIBRARY_REBUILD_MAX_DIRS = 2000;

/**
 * Rebuild the persistent library index by walking the download root and
 * reading ComicInfo.xml from each archive (bounded, best-effort).
 */
async function rebuildLibraryIndex(root, options = {}) {
  const index = options.index || new Map();
  index.clear();
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
  const stats = { files: 0, dirs: 0, entries: 0, skipped: 0 };
  let stopped = false;

  const walk = async (dirHandle, relPath) => {
    if (stopped || !dirHandle || typeof dirHandle.entries !== 'function') return;
    if (stats.dirs >= LIBRARY_REBUILD_MAX_DIRS) {
      stopped = true;
      return;
    }
    stats.dirs += 1;
    let children = [];
    try {
      for await (const entry of dirHandle.entries()) children.push(entry);
    } catch (error) {
      return;
    }
    for (const entry of children) {
      if (stopped) return;
      const name = entry[0];
      const handle = entry[1];
      if (!handle) continue;
      if (handle.kind === 'directory') {
        if (name === RESUME_ROOT_DIR) continue;
        await walk(handle, relPath ? `${relPath}/${name}` : name);
        continue;
      }
      if (handle.kind !== 'file') continue;
      if (!/\.(cbz|zip)$/i.test(name)) continue;
      if (stats.files >= LIBRARY_REBUILD_MAX_FILES) {
        stopped = true;
        return;
      }
      stats.files += 1;
      if (onProgress && stats.files % 100 === 0) onProgress(stats);
      let info = null;
      try {
        info = await readComicInfoFromFileHandle(handle);
      } catch (error) {
        info = null;
      }
      const web = info ? normalizeComicInfoUrl(info.web) : '';
      const work = info ? workKeyFromWebUrl(info.web) : null;
      if (!info || (!web && !work)) {
        stats.skipped += 1;
        continue;
      }
      const rel = relPath ? `${relPath}/${name}` : name;
      const key = work ? `${work.source}:${work.id}` : `web:${web}`;
      index.set(key, {
        key,
        id: work ? work.id : 0,
        source: work ? work.source : '',
        web,
        relPath: rel,
        fileName: name,
        series: info.series || '',
        number: info.number || '',
        language: info.language || '',
        at: Date.now(),
      });
      stats.entries += 1;
    }
  };

  await walk(root, '');
  if (options.persist !== false) {
    APP.libraryIndex = index;
    persistLibraryIndex(index);
  }
  return { ...stats, index };
}

/** Panel action: ask for the download root, rebuild, report stats. */
async function rebuildLibraryIndexFromUi() {
  if (APP.rebuildingIndex) {
    toast('正在重建库索引，请稍候…', 'info');
    return;
  }
  let root;
  try {
    root = await ensureRootPermission();
  } catch (error) {
    if (!isAbortError(error)) toast(error?.message || String(error), 'error');
    return;
  }
  APP.rebuildingIndex = true;
  toast('正在重建库索引，可能需要几分钟…');
  try {
    const result = await rebuildLibraryIndex(root, {
      onProgress: (stats) => {
        if (stats.files % 500 === 0) toast(`重建索引：已扫描 ${stats.files} 个文件…`);
      },
    });
    APP.rebuildingIndex = false;
    toast(
      `库索引已重建：扫描 ${result.files} 个文件，收录 ${result.entries} 条，跳过 ${result.skipped} 条`,
      'success',
    );
    renderPanel();
  } catch (error) {
    APP.rebuildingIndex = false;
    toast(`重建库索引失败：${error?.message || error}`, 'error');
  }
}

function normalizeComicInfoUrl(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\/+$/, '');
}

function decodeComicInfoXml(value) {
  return String(value || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Read the few ComicInfo fields used for duplicate detection. */
function parseComicInfoFields(xml) {
  const read = (tag) => {
    const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i').exec(String(xml || ''));
    return match ? decodeComicInfoXml(match[1]).trim() : '';
  };
  return {
    title: read('Title'),
    series: read('Series'),
    number: read('Number'),
    language: read('LanguageISO'),
    web: read('Web'),
  };
}

/** Locate the ComicInfo.xml entry inside a stored/deflated CBZ buffer. */
function findZipComicInfoEntry(bytes) {
  if (!bytes || bytes.length < 22) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minimum = Math.max(0, bytes.length - 65557);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= minimum; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = view.getUint16(eocd + 10, true);
  const offset = view.getUint32(eocd + 16, true);
  let pointer = offset;
  for (let i = 0; i < count && pointer + 46 <= bytes.length; i += 1) {
    if (view.getUint32(pointer, true) !== 0x02014b50) break;
    const method = view.getUint16(pointer + 10, true);
    const size = view.getUint32(pointer + 20, true);
    const nameLength = view.getUint16(pointer + 28, true);
    const extraLength = view.getUint16(pointer + 30, true);
    const commentLength = view.getUint16(pointer + 32, true);
    const localOffset = view.getUint32(pointer + 42, true);
    const name = new TextDecoder().decode(
      bytes.subarray(pointer + 46, pointer + 46 + nameLength),
    );
    if (/comicinfo\.xml$/i.test(name)) {
      if (
        localOffset + 30 > bytes.length ||
        view.getUint32(localOffset, true) !== 0x04034b50
      ) {
        return null;
      }
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      return { name, method, data: bytes.subarray(start, start + size) };
    }
    pointer += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

/** Decode one located ComicInfo entry (store or deflate). */
async function decodeComicInfoEntry(entry) {
  if (!entry) return null;
  let xmlBytes = entry.data;
  if (entry.method === 8) {
    if (typeof DecompressionStream !== 'function') return null;
    try {
      const stream = new Blob([entry.data])
        .stream()
        .pipeThrough(new DecompressionStream('deflate-raw'));
      xmlBytes = new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (error) {
      return null;
    }
  } else if (entry.method !== 0) {
    return null;
  }
  return parseComicInfoFields(new TextDecoder().decode(xmlBytes));
}

/** Parse ComicInfo.xml from CBZ/ZIP bytes; returns null for unreadable archives. */
async function readComicInfoFromZipBytes(bytes) {
  return decodeComicInfoEntry(findZipComicInfoEntry(bytes));
}

/**
 * Locate ComicInfo.xml with bounded partial reads, so scanning a big library
 * does not load whole archives into memory.
 */
async function findZipComicInfoEntryFromFile(file) {
  if (!file || !file.size) return null;
  const tailSize = Math.min(file.size, 131072);
  const tail = new Uint8Array(await file.slice(file.size - tailSize).arrayBuffer());
  if (tail.length < 22) return null;
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  const cdLength = Math.max(4096, Math.min(cdSize, 8 * 1024 * 1024));
  const cdBytes = new Uint8Array(
    await file.slice(cdOffset, Math.min(file.size, cdOffset + cdLength)).arrayBuffer(),
  );
  if (cdBytes.length < 46) return null;
  const cdView = new DataView(cdBytes.buffer, cdBytes.byteOffset, cdBytes.byteLength);
  let pointer = 0;
  for (let i = 0; i < count && pointer + 46 <= cdBytes.length; i += 1) {
    if (cdView.getUint32(pointer, true) !== 0x02014b50) break;
    const method = cdView.getUint16(pointer + 10, true);
    const compSize = cdView.getUint32(pointer + 20, true);
    const nameLength = cdView.getUint16(pointer + 28, true);
    const extraLength = cdView.getUint16(pointer + 30, true);
    const commentLength = cdView.getUint16(pointer + 32, true);
    const localOffset = cdView.getUint32(pointer + 42, true);
    const name = new TextDecoder().decode(
      cdBytes.subarray(pointer + 46, pointer + 46 + nameLength),
    );
    if (/comicinfo\.xml$/i.test(name)) {
      const localHeader = new Uint8Array(
        await file.slice(localOffset, localOffset + 30).arrayBuffer(),
      );
      if (localHeader.length < 30) return null;
      const localView = new DataView(
        localHeader.buffer,
        localHeader.byteOffset,
        localHeader.byteLength,
      );
      if (localView.getUint32(0, true) !== 0x04034b50) return null;
      const localNameLength = localView.getUint16(26, true);
      const localExtraLength = localView.getUint16(28, true);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const data = new Uint8Array(
        await file.slice(dataStart, dataStart + compSize).arrayBuffer(),
      );
      return { name, method, data };
    }
    pointer += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

async function readComicInfoFromFileHandle(handle, existingFile = null) {
  try {
    const file = existingFile || (await handle?.getFile?.());
    if (!file || !file.size) return null;
    if (typeof file.slice === 'function') {
      const entry = await findZipComicInfoEntryFromFile(file);
      return await decodeComicInfoEntry(entry);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    return await readComicInfoFromZipBytes(bytes);
  } catch (error) {
    return null;
  }
}

/**
 * Decide whether an existing archive is the same work as `gallery`.
 * Web URL is authoritative; series/number/language are a fallback for
 * archives produced by older naming rules or other tools.
 */
function comicInfoMatchesGallery(info, gallery, expected) {
  if (!info) return false;
  const web = normalizeComicInfoUrl(info.web);
  const known = [gallery?.url, gallery?.webUrl, gallery?.sourceUrl]
    .map(normalizeComicInfoUrl)
    .filter(Boolean);
  if (web && known.includes(web)) return true;
  if (!expected) return false;
  const series = normKey(info.series);
  if (!series || series !== normKey(expected.series)) return false;
  if (oneLine(info.number) !== oneLine(expected.number)) return false;
  const language = String(info.language || '').toLowerCase();
  const expectedLanguage = String(expected.language || '').toLowerCase();
  return !language || !expectedLanguage || language === expectedLanguage;
}

/** Build `name (2).ext` style copy names, ignoring an existing suffix. */
function uniqueFileName(fileName, attempt) {
  const match = /^(.*?)(\.[^.]+)$/.exec(String(fileName || ''));
  const base = (match ? match[1] : String(fileName || '')).replace(/\s*\(\d+\)$/, '');
  const ext = match ? match[2] : '';
  const index = Math.max(2, Number(attempt) || 2);
  return `${base || 'gallery'} (${index})${ext}`;
}

/** First copy name that does not exist in `dir` (2..99). */
async function findAvailableFileName(dir, fileName, limit = 99) {
  for (let attempt = 2; attempt <= limit; attempt += 1) {
    const candidate = uniqueFileName(fileName, attempt);
    try {
      await dir.getFileHandle(candidate);
    } catch (error) {
      if (error && error.name === 'NotFoundError') return candidate;
      throw error;
    }
  }
  throw new Error('找不到可用的副本文件名。');
}

/** Switch the pending download to a `(2)` copy instead of overwriting. */
async function saveDownloadAsCopy() {
  const download = APP.download;
  if (!download || download.running) return;
  if (!APP.rootHandle) {
    toast('下载目录尚未选择，请先点击「更改目录」。', 'error');
    return;
  }
  try {
    const dir = await openTargetSeriesDir(APP.rootHandle, download.plan);
    if (!dir) {
      toast('目标目录还不存在，直接下载即可。', 'info');
      return;
    }
    const name = await findAvailableFileName(dir, download.plan.fileName);
    download.plan.fileName = name;
    download.plan.relPath = `${download.plan.segments.join('/')}/${name}`;
    download.probe = { exists: false, missing: -1 };
    download.libraryMatch = null;
    toast(`将另存为：${name}`);
    renderDownloadDialog();
  } catch (error) {
    toast(error?.message || String(error), 'error');
  }
}

async function openTargetSeriesDir(root, plan) {
  let dir = root;
  for (const segment of plan.segments) {
    try {
      dir = await dir.getDirectoryHandle(segment);
    } catch (error) {
      if (error && error.name === 'NotFoundError') return null;
      throw error;
    }
  }
  return dir;
}

/** Index entries can also be matched by work URL when the key differs. */
function libraryIndexWebMatch(index, gallery) {
  if (!index || !gallery) return null;
  const known = [gallery.webUrl, gallery.url, gallery.sourceUrl]
    .map(normalizeComicInfoUrl)
    .filter(Boolean);
  if (!known.length) return null;
  for (const entry of index.values()) {
    const web = normalizeComicInfoUrl(entry && entry.web);
    if (web && known.includes(web)) return entry;
  }
  return null;
}

/** Index-based duplicate lookup with stale-entry cleanup. */
async function resolveIndexedDuplicate(root, gallery) {
  if (!APP.libraryIndex) APP.libraryIndex = loadLibraryIndex();
  const index = APP.libraryIndex;
  let entry = libraryIndexEntryFor(index, gallery);
  if (entry && !(await libraryEntryFileExists(root, entry))) {
    index.delete(entry.key);
    persistLibraryIndex(index);
    entry = null;
  }
  if (!entry) {
    const webEntry = libraryIndexWebMatch(index, gallery);
    if (webEntry && (await libraryEntryFileExists(root, webEntry))) entry = webEntry;
  }
  return entry;
}

/**
 * Directories worth scanning for the same work: the target series directory
 * plus sibling series directories under the same artist/group folder (bounded).
 * Originals saved under an older title/naming rule live there.
 */
async function collectDuplicateCandidateDirs(root, plan) {
  const candidates = [];
  const segments = (plan && plan.segments) || [];
  if (!segments.length) return candidates;
  const targetName = segments[segments.length - 1];
  const parentSegments = segments.slice(0, -1);
  let parent = root;
  try {
    for (const segment of parentSegments) {
      parent = await parent.getDirectoryHandle(segment);
    }
  } catch (error) {
    return candidates;
  }
  try {
    const target = await parent.getDirectoryHandle(targetName);
    candidates.push({ dir: target, base: segments.join('/') });
  } catch (error) {
    /* target directory does not exist yet */
  }
  const artistLayout = segments.length >= 3 && !/^COMIC$/i.test(segments[0] || '');
  if (artistLayout && typeof parent.entries === 'function') {
    let count = 0;
    try {
      for await (const entry of parent.entries()) {
        const name = entry[0];
        const handle = entry[1];
        if (name === targetName) continue;
        if (!handle || handle.kind !== 'directory') continue;
        if (count >= 12) break;
        count += 1;
        candidates.push({ dir: handle, base: [...parentSegments, name].join('/') });
      }
    } catch (error) {
      /* ignore unreadable sibling listing */
    }
  }
  return candidates;
}

/**
 * Look for the same work already stored in the library. Reads only the
 * ComicInfo.xml payload of each .cbz/.zip (bounded count), so detection works
 * across renamed series folders without loading whole archives.
 */
async function findLibraryDuplicate(root, gallery, plan) {
  const candidates = await collectDuplicateCandidateDirs(root, plan);
  if (!candidates.length) return null;
  const expected = parseComicInfoFields(buildComicInfo(gallery, plan));
  let scanned = 0;
  for (const candidate of candidates) {
    const dir = candidate.dir;
    if (!dir || typeof dir.entries !== 'function') continue;
    try {
      for await (const entry of dir.entries()) {
        const name = entry[0];
        const handle = entry[1];
        if (!handle || handle.kind !== 'file') continue;
        if (!/\.(cbz|zip)$/i.test(name)) continue;
        if (scanned >= 200) return null;
        scanned += 1;
        let file = null;
        try {
          file = await handle.getFile();
        } catch (error) {
          continue;
        }
        if (!file || !file.size) continue;
        const info = await readComicInfoFromFileHandle(handle, file);
        if (!comicInfoMatchesGallery(info, gallery, expected)) continue;
        return {
          fileName: name,
          relPath: `${candidate.base}/${name}`,
          reason: normalizeComicInfoUrl(info.web) ? 'web' : 'meta',
          info,
        };
      }
    } catch (error) {
      /* ignore unreadable directory */
    }
  }
  return null;
}

async function ensureDirectory(parent, name) {
  try {
    return { handle: await parent.getDirectoryHandle(name), created: false };
  } catch (error) {
    if (!error || error.name !== 'NotFoundError') {
      if (error && error.name === 'TypeMismatchError') {
        throw new Error(`无法创建目录 “${name}”：该名称已被文件占用。`);
      }
      throw new Error(`无法读取目录 “${name}”：${error?.message || error}`);
    }
  }

  try {
    return { handle: await parent.getDirectoryHandle(name, { create: true }), created: true };
  } catch (error) {
    throw new Error(`无法创建目录 “${name}”：${error?.message || error}`);
  }
}

async function downloadJmAlbum(gallery) {
  const albumId = Number(gallery?.jm?.albumId) || 0;
  if (!albumId) {
    toast('当前页面不是 18comic 专辑', 'warn');
    return;
  }
  if (APP.download?.running || APP.queueRunning) {
    toast('当前有下载任务，请稍后再试', 'warn');
    return;
  }
  toast('正在读取专辑全部章节…');
  try {
    const combined = await jmBuildAlbumCombinedGallery(albumId);
    toast(`专辑共 ${combined.pages} 页，开始整本下载…`);
    await handleDownloadClick(combined);
  } catch (error) {
    toast(error?.message || '整本下载失败', 'error');
  }
}

async function handleDownloadClick(gallery) {
  // 18comic candidates (album chapters / search hits) only carry the comic id;
  // resolve the chapter images before the normal local-CBZ pipeline runs.
  if (
    gallery &&
    gallery.source === '18comic' &&
    !(Array.isArray(gallery.pageUrls) && gallery.pageUrls.length)
  ) {
    if (typeof jmHydrateGallery !== 'function') {
      toast('18comic 补全不可用，请刷新页面', 'error');
      return;
    }
    toast('正在补全 18comic 章节…');
    try {
      const full = await jmHydrateGallery(gallery);
      if (APP.scan?.result && typeof replaceCandidateEverywhere === 'function') {
        replaceCandidateEverywhere(APP.scan.result, full);
        APP.scan.result = APP.scan.result;
      }
      gallery = full;
    } catch (error) {
      toast(error?.message || '18comic 补全失败', 'error');
      return;
    }
  }
  const preferredFormat = APP.format === 'zip' ? 'zip' : 'cbz';
  const format = resolveDownloadFormat(gallery, APP.currentSource, preferredFormat);

  if (APP.download?.running || APP.queueRunning) {
    const task = createQueueTask(gallery, format);
    if (enqueueQueueTask(APP.downloadQueue, task)) {
      const pending = pendingQueueCount(APP.downloadQueue);
      toast(`已加入下载队列（等待 ${pending} 个）。当前任务结束后会自动下载。`);
    } else {
      toast(`下载队列已满（最多 ${DOWNLOAD_QUEUE_MAX} 个），请等待当前任务完成。`, 'warn');
    }
    return;
  }

  let root;
  try {
    root = await ensureRootPermission();
  } catch (error) {
    if (!isAbortError(error)) toast(error?.message || String(error), 'error');
    return;
  }

  const pathFormat = format;
  const plan = buildPathPlan(gallery, root.name, pathFormat);
  let probe;
  try {
    probe = await probePath(root, plan);
  } catch (error) {
    toast(error?.message || String(error), 'error');
    return;
  }

  // Library-level duplicate check: the persistent index answers most cases in
  // O(1) (also by work URL for moved/renamed files). When the index misses,
  // fall back to scanning the target series directory plus sibling series
  // folders, and remember what the scan found.
  let libraryMatch = null;
  const indexed = await resolveIndexedDuplicate(root, gallery);
  if (indexed) {
    libraryMatch = {
      fileName: indexed.fileName,
      relPath: indexed.relPath,
      reason: 'index',
      info: indexed,
    };
  }
  if (!libraryMatch) {
    try {
      libraryMatch = await findLibraryDuplicate(root, gallery, plan);
      if (libraryMatch && APP.libraryIndex) {
        recordLibraryEntry(
          APP.libraryIndex,
          gallery,
          {
            relPath: libraryMatch.relPath,
            fileName: libraryMatch.fileName,
            segments: plan.segments,
          },
          libraryMatch.info || {},
        );
        persistLibraryIndex(APP.libraryIndex);
      }
    } catch (error) {
      libraryMatch = null;
    }
  }

  let resumeInfo = null;
  if (isResumableDownload({ format, source: gallery.source || 'nhentai' })) {
    try {
      resumeInfo = await inspectResumeProgress(root, gallery, plan);
    } catch (error) {
      resumeInfo = null;
    }
    cleanupStaleResumeTasks(root).catch(() => {});
  }

  APP.download = {
    gallery,
    plan,
    format,
    source: gallery.source || 'nhentai',
    probe,
    libraryMatch,
    resumeInfo,
    phase: 'confirm',
    running: false,
    ctrl: null,
    progress: { page: 0, total: gallery.pages, bytes: 0 },
    startedAt: 0,
    size: 0,
    error: '',
    createdDirs: [],
  };
  APP.downloadOpen = true;
  APP.downloadOverlay.open();
  renderDownloadDialog();
}

function closeDownloadDialog() {
  if (!APP.downloadOpen) return;
  if (APP.download?.running) {
    toast('下载进行中，请先取消下载。');
    return;
  }
  APP.downloadOpen = false;
  APP.downloadOverlay.close();
  APP.download = null;
  if (APP.panelOpen) renderPanel();
}

function pathPreview(plan) {
  const parts = [];
  if (plan.rootName) parts.push(plan.rootName);
  parts.push(...plan.segments, plan.fileName);
  const nodes = [];
  parts.forEach((part, index) => {
    if (index) nodes.push(h('span', { class: 'sep', text: '/' }));
    nodes.push(
      h('span', {
        class: index === parts.length - 1 ? 'file' : '',
        text: part,
      }),
    );
  });
  return h(
    'div',
    { class: 'nhd-dl-path' },
    h('span', { class: 'nhd-dl-path-label', text: '保存路径' }),
    nodes,
  );
}

function downloadWarnings() {
  const download = APP.download;
  const nodes = [];

  for (const warning of download.plan.warnings) {
    nodes.push(
      h(
        'div',
        { class: `nhd-warn ${warning.level === 'error' ? 'error' : 'warn'}` },
        icon('warning'),
        h('div', { text: warning.text }),
      ),
    );
  }

  if (download.probe.exists) {
    nodes.push(
      h(
        'div',
        { class: 'nhd-warn error' },
        icon('warning'),
        h('div', {
          text: `目标文件已存在：${download.plan.fileName}。继续会覆盖同名文件。`,
        }),
      ),
    );
  } else if (download.libraryMatch) {
    nodes.push(
      h(
        'div',
        { class: 'nhd-warn warn' },
        icon('warning'),
        h('div', {
          text: `库里已有同一作品：${download.libraryMatch.fileName}（${(() => {
            const reason = download.libraryMatch.reason;
            if (reason === 'index') return '库索引匹配';
            if (reason === 'web') return 'ComicInfo Web 匹配';
            return '系列/编号匹配';
          })()}）。可点「跳过（已存在）」不重复下载。`,
        }),
      ),
    );
  } else if (download.probe.missing >= 0 && download.phase === 'confirm') {
    const firstMissing = download.plan.segments[download.probe.missing] || '';
    nodes.push(
      h(
        'div',
        { class: 'nhd-warn info' },
        icon('folder'),
        h('div', {
          text: firstMissing
            ? `目标目录不存在，将从“${firstMissing}”开始自动创建后续目录。`
            : '目标目录不存在，将自动创建。',
        }),
      ),
    );
  }

  if (download.resumeInfo) {
    nodes.push(
      h(
        'div',
        { class: 'nhd-warn info' },
        icon('refresh'),
        h('div', {
          text: `检测到未完成的下载：已完成 ${download.resumeInfo.done}/${download.resumeInfo.total} 页。点「开始下载」会继续，不会重复下载这些页。`,
        }),
      ),
    );
  }

  return nodes;
}

function downloadModeText(download) {
  if (download.source === 'zeri' || download.source === 'hanimeone') {
    return download.format === 'cbz' ? '本地 CBZ（逐页图片）' : '本地 ZIP（逐页图片）';
  }
  if (download.format === 'official') {
    return typeof getAccessToken === 'function' && getAccessToken()
      ? '官方 ZIP'
      : '本地 ZIP（逐页图片）';
  }
  if (download.format === 'cbz') return '本地 CBZ（逐页图片）';
  return '本地 ZIP（逐页图片）';
}

function progressPercent(progress) {
  if (progress.mode === 'bytes') {
    return Math.max(0, Math.min(100, Number(progress.percent) || 0));
  }
  if (!progress.total) return 0;
  return Math.max(0, Math.min(100, (progress.page / progress.total) * 100));
}

function progressDetail(progress) {
  if (progress.mode === 'bytes') {
    return progress.totalBytes
      ? `${formatBytes(progress.bytes)} / ${formatBytes(progress.totalBytes)}`
      : formatBytes(progress.bytes);
  }
  return `${progress.page} / ${progress.total} 页`;
}

function rangeStatusText(info = {}) {
  const state = info.state || 'idle';
  const detail = info.detail ? `：${info.detail}` : '';
  switch (state) {
    case 'checking':
      return '分段下载：检测中…';
    case 'supported':
      return '分段下载：支持（4 段并行）';
    case 'small':
      return '分段下载：支持，但文件较小（单连接）';
    case 'unsupported':
      return `分段下载：不支持（服务器返回 200，单连接）${detail}`;
    case 'cached':
      return '分段下载：该主机不支持（已记住，单连接）';
    case 'unknown':
      return '分段下载：探测失败（单连接）';
    case 'native':
      return '分段下载：原生流式';
    case 'stream':
      return '分段下载：GM 流式';
    case 'cbz':
      return '';
    default:
      return '分段下载：等待检测';
  }
}

function updateRangeStatus(state, detail = '') {
  const download = APP.download;
  if (!download) return;
  download.rangeStatus = { state, detail };
  const node = APP.downloadOverlay?.shadow.querySelector('#nhd-dl-range');
  if (!node) return;
  node.textContent = rangeStatusText(download.rangeStatus);
  node.dataset.state = state;
}

function renderDownloadDialog() {
  if (!APP.download || !APP.downloadOverlay) return;
  const download = APP.download;
  const { gallery, plan } = download;

  const head = h(
    'div',
    { class: 'nhd-dl-panel' },
    h(
      'button',
      {
        class: 'nhd-dl-close',
        type: 'button',
        title: '关闭',
        'aria-label': '关闭',
        onclick: () => {
          if (download.running) toast('下载进行中，请先取消下载。');
          else closeDownloadDialog();
        },
      },
      icon('close'),
    ),
    h('h2', {
      class: 'nhd-dl-title',
      text: gallery.englishTitle || gallery.title.pretty || `gallery-${gallery.id}`,
    }),
    gallery.japaneseTitle ? h('div', { class: 'nhd-dl-sub', text: gallery.japaneseTitle }) : null,
    pathPreview(plan),
  );

  const warnings = downloadWarnings();
  if (warnings.length) head.append(h('div', { class: 'nhd-warns' }, warnings));

  if (download.phase === 'confirm') {
    head.append(
      h('div', {
        class: 'nhd-warn info',
        text:
          download.source === 'hanimeone' ||
          download.source === 'zeri' ||
          download.source === 'hentaizap'
            ? `${
                download.source === 'zeri'
                  ? 'Zeri'
                  : download.source === 'hentaizap'
                    ? 'HentaiZap'
                    : 'HanimeOne'
              } 源：将逐页下载图片并打包为本地 ZIP。请保持页面在前台。`
            : download.format === 'cbz'
              ? '下载过程中请保持此页面在前台。下载完成后会生成一个本地 CBZ 压缩包。'
              : '下载过程中请保持此页面在前台。脚本会申请官方 ZIP 地址并保存为 .zip。',
      }),
      h(
        'div',
        { class: 'nhd-dl-actions' },
        h('button', {
          class: 'nhd-btn ghost',
          type: 'button',
          text: '取消',
          onclick: closeDownloadDialog,
        }),
        download.libraryMatch
          ? h('button', {
              class: 'nhd-btn ghost',
              type: 'button',
              text: '跳过（已存在）',
              onclick: closeDownloadDialog,
            })
          : '',
        download.probe.exists || download.libraryMatch
          ? h('button', {
              class: 'nhd-btn',
              type: 'button',
              text: '另存为副本',
              onclick: saveDownloadAsCopy,
            })
          : '',
        h(
          'button',
          {
            class: 'nhd-btn primary',
            type: 'button',
            onclick: startDownload,
          },
          icon('download'),
          h('span', { text: download.probe.exists ? '覆盖并下载' : '开始下载' }),
        ),
      ),
    );
  } else if (download.phase === 'running') {
    const progress = download.progress;
    const initialUnknown = progress.mode === 'bytes' && !progress.totalBytes;
    head.append(
      h(
        'div',
        { class: 'nhd-progress-wrap' },
        h(
          'div',
          { class: 'nhd-progress-top' },
          h('span', { id: 'nhd-dl-status', text: '准备下载…' }),
          h('span', {
            id: 'nhd-dl-pct',
            class: 'pct',
            text: initialUnknown ? '未知大小' : `${Math.round(progressPercent(progress))}%`,
          }),
        ),
        h(
          'div',
          { class: `nhd-bar${initialUnknown ? ' indeterminate' : ''}` },
          h('i', { id: 'nhd-dl-bar' }),
        ),
        h(
          'div',
          { class: 'nhd-progress-top' },
          h('span', { id: 'nhd-dl-size', text: `${formatBytes(progress.bytes)}` }),
          h('span', {
            id: 'nhd-dl-pages',
            text: progressDetail(progress),
          }),
        ),
      ),
      h('div', {
        class: 'nhd-dl-mode',
        text: `当前下载：${downloadModeText(download)}`,
      }),
      download.format === 'zip'
        ? h('div', {
            id: 'nhd-dl-range',
            class: 'nhd-range-line',
            'data-state': download.rangeStatus?.state || 'idle',
            text: rangeStatusText(download.rangeStatus),
          })
        : '',
      h(
        'div',
        { class: 'nhd-dl-actions' },
        h('button', {
          class: 'nhd-btn danger',
          type: 'button',
          text: '取消下载',
          onclick: cancelDownload,
        }),
      ),
    );
    // Apply the current values immediately after the nodes are in the DOM.
    queueMicrotask(() => updateDownloadProgress(progress, download.statusMessage || '正在下载…'));
  } else if (download.phase === 'done') {
    const doneNodes = [
      h(
        'div',
        { class: 'nhd-done-mark' },
        icon('check'),
        h('span', { text: '下载完成' }),
      ),
      h('div', {
        class: 'nhd-warn info',
        text: `${plan.relPath}  ·  ${formatBytes(download.size)}`,
      }),
    ];
    if (download.createdDirs.length) {
      doneNodes.push(
        h('div', {
          class: 'nhd-warn info',
          text: `本次创建了目录：${download.createdDirs.join(' / ')}`,
        }),
      );
    }
    const pendingDownloads = pendingQueueCount(APP.downloadQueue);
    if (pendingDownloads) {
      doneNodes.push(
        h('div', {
          class: 'nhd-warn info',
          text: `下载队列：还有 ${pendingDownloads} 个作品等待下载…`,
        }),
      );
    }
    doneNodes.push(
      h(
        'div',
        { class: 'nhd-dl-actions' },
        h('button', {
          class: 'nhd-btn primary',
          type: 'button',
          text: '关闭',
          onclick: closeDownloadDialog,
        }),
      ),
    );
    head.append(...doneNodes);
  } else if (download.phase === 'cancelled') {
    head.append(
      h('div', {
        class: 'nhd-warn warn',
        text: isResumableDownload(download)
          ? '下载已取消。已完成的页面已保留断点，再次下载同一作品会继续。'
          : '下载已取消。未完成的文件已丢弃。',
      }),
      h(
        'div',
        { class: 'nhd-dl-actions' },
        h('button', {
          class: 'nhd-btn',
          type: 'button',
          text: '关闭',
          onclick: closeDownloadDialog,
        }),
      ),
    );
  } else if (download.phase === 'error') {
    head.append(
      h(
        'div',
        { class: 'nhd-warn error' },
        icon('warning'),
        h('div', { text: download.error || '下载失败。' }),
      ),
      isResumableDownload(download)
        ? h('div', {
            class: 'nhd-warn info',
            text: '已完成的页面已保留断点，点「重试」会继续下载。',
          })
        : '',
      h(
        'div',
        { class: 'nhd-dl-actions' },
        h('button', {
          class: 'nhd-btn ghost',
          type: 'button',
          text: '关闭',
          onclick: closeDownloadDialog,
        }),
        h('button', {
          class: 'nhd-btn',
          type: 'button',
          text: '重试',
          onclick: retryDownload,
        }),
      ),
    );
  }

  APP.downloadOverlay.dialog.replaceChildren(head);
  ensureResizeHandles(APP.downloadOverlay.dialog);
  APP.downloadOverlay.dialog.__nhdApplySize?.();
  APP.downloadOverlay.dialog.__nhdApplyPosition?.();
  try {
    APP.downloadOverlay.shadow.querySelector('.nhd-dl-close')?.focus({ preventScroll: true });
  } catch (error) {
    /* ignore */
  }
}

function updateDownloadProgress(progress, message) {
  if (!APP.downloadOverlay) return;
  const pct = progressPercent(progress);
  const bar = APP.downloadOverlay.shadow.querySelector('#nhd-dl-bar');
  const pctNode = APP.downloadOverlay.shadow.querySelector('#nhd-dl-pct');
  const status = APP.downloadOverlay.shadow.querySelector('#nhd-dl-status');
  const size = APP.downloadOverlay.shadow.querySelector('#nhd-dl-size');
  const pages = APP.downloadOverlay.shadow.querySelector('#nhd-dl-pages');
  const indeterminate = progress.mode === 'bytes' && !progress.totalBytes;
  if (bar) {
    bar.classList.toggle('indeterminate', indeterminate);
    if (!indeterminate) bar.style.width = `${pct}%`;
  }
  if (pctNode) pctNode.textContent = indeterminate ? '未知大小' : `${Math.round(pct)}%`;
  if (status && message) status.textContent = message;
  if (size) size.textContent = formatBytes(progress.bytes);
  if (pages) pages.textContent = progressDetail(progress);
}

/** The API v2 uses the access_token cookie as `Authorization: User <token>`. */
let cachedAccessToken = '';
let accessTokenTask = null;

function cookieAccessToken() {
  try {
    for (const raw of document.cookie.split(';')) {
      const item = raw.trim();
      if (!item.startsWith('access_token=')) continue;
      return decodeURIComponent(item.slice('access_token='.length));
    }
  } catch (error) {
    /* ignore */
  }
  return '';
}

function refreshAccessToken() {
  if (accessTokenTask) return accessTokenTask;
  const sync = cookieAccessToken();
  if (sync) {
    cachedAccessToken = sync;
    accessTokenTask = Promise.resolve(sync);
    return accessTokenTask;
  }
  accessTokenTask = new Promise((resolve) => {
    if (typeof GM_cookie === 'undefined' || typeof GM_cookie.list !== 'function') {
      resolve('');
      return;
    }
    try {
      GM_cookie.list(
        { url: 'https://nhentai.net/', name: 'access_token' },
        (cookies, error) => {
          if (error || !Array.isArray(cookies) || !cookies.length) {
            resolve('');
            return;
          }
          const token = String(cookies[0].value || '');
          if (token) cachedAccessToken = token;
          resolve(cachedAccessToken);
        },
      );
    } catch (error) {
      resolve('');
    }
  });
  return accessTokenTask;
}

async function ensureAccessToken() {
  const sync = cookieAccessToken();
  if (sync) {
    cachedAccessToken = sync;
    return sync;
  }
  if (cachedAccessToken) return cachedAccessToken;
  return refreshAccessToken();
}

function getAccessToken() {
  return cookieAccessToken() || cachedAccessToken;
}

const DOWNLOAD_RATE_LIMIT_RETRIES = 3;
const DOWNLOAD_RATE_LIMIT_MAX_WAIT_MS = 5 * 60 * 1000;

/** Parse a Retry-After header (seconds or HTTP date) into milliseconds. */
function parseRetryAfterMs(headers, now = Date.now()) {
  let value = '';
  try {
    if (typeof headers === 'string') {
      const match = /^\s*retry-after:\s*(.+)$/im.exec(headers);
      value = match ? match[1].trim() : '';
    } else if (headers && typeof headers.get === 'function') {
      value = String(headers.get('retry-after') || '').trim();
    }
  } catch (error) {
    value = '';
  }
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, DOWNLOAD_RATE_LIMIT_MAX_WAIT_MS);
  }
  const timestamp = Date.parse(value);
  if (Number.isFinite(timestamp)) {
    const delta = timestamp - now;
    if (delta > 0) return Math.min(delta, DOWNLOAD_RATE_LIMIT_MAX_WAIT_MS);
  }
  return 0;
}

/** Exponential backoff with jitter; a server Retry-After hint wins. */
function rateLimitDelayMs(attempt, retryAfterMs = 0) {
  const base = Math.min(1000 * 2 ** Math.max(0, attempt), DOWNLOAD_RATE_LIMIT_MAX_WAIT_MS);
  const hint = Number(retryAfterMs) || 0;
  if (hint > 0) return Math.min(Math.max(hint, Math.floor(base / 2)), DOWNLOAD_RATE_LIMIT_MAX_WAIT_MS);
  return Math.min(base + Math.floor(Math.random() * 400), DOWNLOAD_RATE_LIMIT_MAX_WAIT_MS);
}

function waitMs(ms, ctrl) {
  return new Promise((resolve, reject) => {
    if (ctrl && ctrl.cancelled) {
      reject(makeAbortError());
      return;
    }
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (ctrl && ctrl.aborts) ctrl.aborts.delete(onAbort);
      fn(value);
    };
    const timer = setTimeout(() => finish(resolve), ms);
    const onAbort = () => finish(reject, makeAbortError());
    if (ctrl && ctrl.aborts) ctrl.aborts.add(onAbort);
  });
}

function noteDownloadRateLimitWait(attempt, delayMs) {
  try {
    if (typeof APP === 'undefined' || !APP.download || !APP.download.running) return;
    const download = APP.download;
    const seconds = Math.max(1, Math.ceil(Number(delayMs) / 1000));
    download.statusMessage = `触发下载限流（HTTP 429），${seconds} 秒后自动重试（第 ${attempt} 次）…`;
    updateDownloadProgress(download.progress, download.statusMessage);
  } catch (error) {
    /* ignore */
  }
}

/**
 * Retry a download operation when the server answers HTTP 429, honoring
 * Retry-After when sent. Non-rate-limit errors surface immediately.
 */
async function withRateLimitRetry(task, options = {}) {
  const {
    ctrl = null,
    maxAttempts = DOWNLOAD_RATE_LIMIT_RETRIES,
    sleep = waitMs,
    onWait = noteDownloadRateLimitWait,
  } = options;
  let attempt = 0;
  for (;;) {
    try {
      return await task();
    } catch (error) {
      if (isAbortError(error) || (ctrl && ctrl.cancelled)) throw error;
      const status = Number(error?.status) || 0;
      const message = String(error?.message || '');
      const rateLimited = status === 429 || /\b429\b/.test(message);
      if (!rateLimited || attempt + 1 >= maxAttempts) throw error;
      attempt += 1;
      const retryAfterMs =
        Number(error?.retryAfterMs) || parseRetryAfterMs(error?.responseHeaders);
      const delayMs = rateLimitDelayMs(attempt - 1, retryAfterMs);
      try {
        if (typeof onWait === 'function') onWait(attempt, delayMs, error);
      } catch (waitError) {
        /* ignore */
      }
      await sleep(delayMs, ctrl);
    }
  }
}

async function requestOfficialDownloadUrl(id, ctrl, onProgress) {
  const token = getAccessToken() || (await ensureAccessToken());
  if (!token) {
    throw new Error('未登录 nhentai（缺少 access_token）：请先在站点登录，再重新下载。');
  }

  const endpoint = `https://nhentai.net/api/v2/galleries/${id}/download?format=cbz`;
  const headers = {
    Accept: 'application/json',
    Authorization: `User ${token}`,
  };
  onProgress(officialProgress(0, 0, '正在申请官方 ZIP 地址…'));

  const controller = new AbortController();
  const abort = () => controller.abort();
  ctrl.aborts.add(abort);
  try {
    const response = await nativeFetch()(endpoint, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      signal: controller.signal,
    });
    if (!response.ok) {
      let detail = '';
      try {
        detail = String(await response.text()).replace(/\s+/g, ' ').slice(0, 200);
      } catch (readError) {
        /* ignore */
      }
      if (response.status === 401 || response.status === 403) {
        throw new Error(
          `官方下载需要登录态（HTTP ${response.status}）。请确认已登录 nhentai 后重试。`,
        );
      }
      if (response.status === 429) {
        const error = new Error('官方下载触发限流（HTTP 429）。');
        error.status = 429;
        error.responseHeaders = response.headers;
        throw error;
      }
      throw new Error(
        `申请官方 ZIP 失败：HTTP ${response.status}${detail ? `（${detail}）` : ''}`,
      );
    }
    const data = await response.json();
    if (!data || !data.url) throw new Error('官方下载接口没有返回 ZIP 地址。');
    return {
      url: new URL(String(data.url), location.href).href,
      expiresAt: Number(data.expires_at) || 0,
      size:
        Number(data.size || data.filesize || data.file_size || data.content_length) || 0,
    };
  } catch (error) {
    if (isAbortError(error) || ctrl.cancelled) throw makeAbortError();
    if (error && /官方下载需要登录态|限流|申请官方/.test(error.message)) throw error;

    // GM fallback for environments where page fetch is blocked.
    let text;
    try {
      text = await gmRequest(endpoint, {
        method: 'POST',
        responseType: 'text',
        timeout: 30000,
        signal: ctrl,
        headers,
      });
    } catch (gmError) {
      if (/HTTP 401|HTTP 403/.test(gmError.message)) {
        throw new Error('官方下载需要登录态（HTTP 401/403）。请确认已登录 nhentai 后重试。');
      }
      if (/HTTP 429/.test(gmError.message)) {
        const error = new Error('官方下载触发限流（HTTP 429）。');
        error.status = Number(gmError.status) || 429;
        error.responseHeaders = gmError.responseHeaders || '';
        throw error;
      }
      throw gmError;
    }
    let data;
    try {
      data = JSON.parse(String(text).replace(/^\uFEFF/, ''));
    } catch (parseError) {
      throw new Error(`官方下载接口返回非 JSON：${String(text).slice(0, 160)}`);
    }
    if (!data || !data.url) throw new Error('官方下载接口没有返回 ZIP 地址。');
    return {
      url: new URL(String(data.url), location.href).href,
      expiresAt: Number(data.expires_at) || 0,
      size:
        Number(data.size || data.filesize || data.file_size || data.content_length) || 0,
    };
  } finally {
    ctrl.aborts.delete(abort);
  }
}

function isZipBytes(bytes) {
  return (
    !!bytes &&
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
  );
}

function isTorrentBytes(bytes) {
  if (!bytes || !bytes.length) return false;
  return /^d\d+:/.test(new TextDecoder().decode(bytes.slice(0, 32)));
}

function isHtmlBytes(bytes) {
  if (!bytes || !bytes.length) return false;
  const head = new TextDecoder().decode(bytes.slice(0, 300)).toLowerCase();
  return head.includes('<!doctype html') || head.includes('<html');
}

function describeOfficialPayload(bytes) {
  if (isTorrentBytes(bytes)) {
    return '官方 Download 返回的是 .torrent，不是 ZIP。请把官方 Download 按钮的实际链接发我，或临时切到「本地 CBZ」。';
  }
  if (isHtmlBytes(bytes)) {
    return '官方 Download 被 Cloudflare 拦截（返回 HTML），请稍后重试。';
  }
  return '官方 Download 返回的内容不是 ZIP 文件。';
}

function officialProgress(bytes, totalBytes, message = '正在下载官方 ZIP…') {
  const safeBytes = Math.max(0, Number(bytes) || 0);
  const safeTotal =
    Number.isFinite(Number(totalBytes)) && Number(totalBytes) > 0
      ? Number(totalBytes)
      : 0;
  const percent = safeTotal
    ? Math.max(0, Math.min(99.5, (safeBytes / safeTotal) * 100))
    : 0;
  return {
    mode: 'bytes',
    stage: 'official',
    bytes: safeBytes,
    totalBytes: safeTotal,
    percent,
    indeterminate: !safeTotal,
    message,
  };
}

async function writeOfficialBytes(dirHandle, plan, bytes, ctrl, onProgress) {
  const fileHandle = await dirHandle.getFileHandle(plan.fileName, { create: true });
  const writable = await fileHandle.createWritable();
  ctrl.writer = writable;
  try {
    await writable.write(bytes);
    await writable.close();
    ctrl.writer = null;
    const file = await fileHandle.getFile();
    onProgress(officialProgress(file.size, file.size, '官方 ZIP 下载完成'));
    return { size: file.size };
  } catch (error) {
    try {
      await writable.abort();
    } catch (abortError) {
      /* ignore */
    }
    throw error;
  }
}

function parseHeaderNumber(headers, name) {
  const match = new RegExp(`^${name}:\\s*(.+)$`, 'im').exec(String(headers || ''));
  const value = match ? Number(match[1].trim()) : 0;
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function gmStreamLikelySupported() {
  if (APP.gmStreamUnsupported) return false;
  try {
    const handler =
      typeof GM_info !== 'undefined' ? String(GM_info?.scriptHandler || '').toLowerCase() : '';
    // Tampermonkey's GM_xmlhttpRequest does not expose response.body streams;
    // asking for one only restarts the whole ZIP download.
    if (handler.includes('tampermonkey')) return false;
  } catch (error) {
    /* unknown handler: try once below */
  }
  return true;
}

function gmStreamRequest(url, options = {}) {
  const { timeout = 120000, headers = {}, signal = null } = options;

  return new Promise((resolve, reject) => {
    let settled = false;
    let request = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (signal) signal.aborts.delete(onAbort);
      fn(value);
    };
    const onAbort = () => {
      try {
        request?.abort();
      } catch (error) {
        /* ignore */
      }
      finish(reject, makeAbortError());
    };
    if (signal) signal.aborts.add(onAbort);

    try {
      request = GM_xmlhttpRequest({
        method: 'GET',
        url,
        responseType: 'stream',
        timeout,
        headers: {
          Referer: 'https://nhentai.net/',
          ...headers,
        },
        onload(response) {
          if (response.status < 200 || response.status >= 300) {
            finish(reject, new Error(`HTTP ${response.status}`));
            return;
          }
          const stream = response.response;
          if (!stream || typeof stream.getReader !== 'function') {
            finish(reject, new Error('GM 不支持流式响应'));
            return;
          }
          finish(resolve, {
            stream,
            totalBytes: parseHeaderNumber(response.responseHeaders, 'content-length'),
          });
        },
        onerror() {
          finish(reject, new Error('网络错误'));
        },
        ontimeout() {
          finish(reject, new Error('请求超时'));
        },
        onabort() {
          finish(reject, makeAbortError());
        },
      });
    } catch (error) {
      finish(reject, error instanceof Error ? error : new Error(String(error)));
    }
  });
}

function parseContentRange(headers) {
  const match = /content-range:\s*bytes\s+(\d+)-(\d+)\/(\d+)/i.exec(String(headers || ''));
  if (!match) return null;
  return {
    start: Number(match[1]),
    end: Number(match[2]),
    total: Number(match[3]),
  };
}

function gmRequestDetailed(url, options = {}) {
  const {
    timeout = 120000,
    headers = {},
    signal = null,
    onProgress = null,
    onHeaders = null,
  } = options;
  if (!gmAvailable()) return Promise.reject(new Error('GM 不可用'));

  return new Promise((resolve, reject) => {
    let settled = false;
    let request = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (signal) signal.aborts.delete(onAbort);
      fn(value);
    };
    const onAbort = () => {
      try {
        request?.abort();
      } catch (error) {
        /* ignore */
      }
      finish(reject, makeAbortError());
    };
    if (signal) signal.aborts.add(onAbort);

    try {
      request = GM_xmlhttpRequest({
        method: 'GET',
        url,
        responseType: 'arraybuffer',
        timeout,
        headers: {
          Referer: 'https://nhentai.net/',
          ...headers,
        },
        onreadystatechange(response) {
          if (response?.readyState !== 2 || typeof onHeaders !== 'function') return;
          try {
            onHeaders({
              status: Number(response.status) || 0,
              headers: response.responseHeaders,
            });
          } catch (error) {
            /* ignore */
          }
        },
        onprogress(event) {
          if (typeof onProgress !== 'function') return;
          onProgress({
            loaded: Math.max(0, Number(event?.loaded) || 0),
            total: Math.max(0, Number(event?.total) || 0),
          });
        },
        onload(response) {
          if (response.status < 200 || response.status >= 300) {
            finish(reject, new Error(`HTTP ${response.status}`));
            return;
          }
          finish(resolve, {
            status: response.status,
            headers: response.responseHeaders,
            body: response.response,
          });
        },
        onerror() {
          finish(reject, new Error('网络错误'));
        },
        ontimeout() {
          finish(reject, new Error('请求超时'));
        },
        onabort() {
          finish(reject, makeAbortError());
        },
      });
    } catch (error) {
      finish(reject, error instanceof Error ? error : new Error(String(error)));
    }
  });
}

async function downloadOfficialZipViaGmRange(
  zipUrl,
  plan,
  dirHandle,
  ctrl,
  onProgress,
  expectedTotal = 0,
) {
  const accept = 'application/zip,application/octet-stream,*/*';
  const origin = zipOrigin(zipUrl);
  updateRangeStatus('checking');
  onProgress(officialProgress(0, expectedTotal, '正在通过 GM 下载官方 ZIP…'));

  const probe = await gmRequestDetailed(zipUrl, {
    timeout: 120000,
    signal: ctrl,
    headers: { Accept: accept, Range: 'bytes=0-0' },
    onHeaders({ status, headers }) {
      const early = parseContentRange(headers);
      if (status === 206 && early && Number.isFinite(early.total)) {
        updateRangeStatus(early.total >= 8 * 1024 * 1024 ? 'supported' : 'small');
      } else if (status === 200) {
        updateRangeStatus('unsupported');
      }
    },
    onProgress({ loaded, total }) {
      onProgress(
        officialProgress(
          loaded,
          total || expectedTotal,
          `正在通过 GM 下载官方 ZIP… ${formatBytes(loaded)}`,
        ),
      );
    },
  });

  if (probe.status === 200) {
    // Server ignored Range and sent the complete ZIP: use it directly.
    updateRangeStatus('unsupported');
    markRangeUnsupported(origin);
    const bytes = toUint8Array(probe.body);
    if (!bytes || !bytes.byteLength) throw new Error('官方 ZIP 响应为空。');
    if (!isZipBytes(bytes)) throw new Error(describeOfficialPayload(bytes));
    return writeOfficialBytes(dirHandle, plan, bytes, ctrl, onProgress);
  }

  const range = parseContentRange(probe.headers);
  try {
    console.info('[nhentai-downloader] ZIP Range probe', {
      status: probe.status,
      range,
    });
  } catch (error) {
    /* ignore */
  }
  if (
    probe.status === 206 &&
    range &&
    Number.isFinite(range.total) &&
    range.total < 8 * 1024 * 1024
  ) {
    updateRangeStatus('small');
    throw new Error('文件较小，不启用分段');
  }
  if (probe.status !== 206 || !range || !Number.isFinite(range.total)) {
    updateRangeStatus('unsupported');
    markRangeUnsupported(origin);
    throw new Error('服务端不支持分段下载');
  }

  const total = range.total;
  updateRangeStatus('supported');
  const count = 4;
  const chunkSize = Math.ceil(total / count);
  const parts = new Array(count);
  const chunkProgress = new Array(count).fill(0);

  const reportChunks = () => {
    const loaded = chunkProgress.reduce((sum, value) => sum + value, 0);
    onProgress(
      officialProgress(
        loaded,
        total,
        `正在分段下载官方 ZIP… ${formatBytes(loaded)} / ${formatBytes(total)}`,
      ),
    );
  };

  onProgress(
    officialProgress(0, total, `正在分段下载官方 ZIP… 0 B / ${formatBytes(total)}`),
  );

  const fetchChunk = async (index) => {
    const start = index * chunkSize;
    const end = Math.min(total - 1, start + chunkSize - 1);
    const expectedBytes = end - start + 1;
    const response = await gmRequestDetailed(zipUrl, {
      timeout: 120000,
      signal: ctrl,
      headers: { Accept: accept, Range: `bytes=${start}-${end}` },
      onProgress({ loaded }) {
        chunkProgress[index] = Math.min(
          expectedBytes,
          Math.max(chunkProgress[index], Number(loaded) || 0),
        );
        reportChunks();
      },
    });

    if (response.status === 200) {
      const bytes = toUint8Array(response.body);
      if (!bytes || !bytes.byteLength) throw new Error('官方 ZIP 响应为空。');
      if (bytes.byteLength !== total) throw new Error('服务端返回了非完整分段内容');
      if (!isZipBytes(bytes)) throw new Error(describeOfficialPayload(bytes));
      return { full: bytes };
    }
    if (response.status !== 206) throw new Error('服务端没有返回分段内容');

    const bytes = toUint8Array(response.body);
    if (!bytes || bytes.byteLength !== expectedBytes) {
      throw new Error('分段内容长度不匹配');
    }
    parts[index] = bytes;
    chunkProgress[index] = bytes.byteLength;
    reportChunks();
    return { full: null };
  };

  // Fetch the first range alone. If the server actually ignores Range and
  // answers 200, that response is the complete ZIP; use it instead of firing
  // three more full downloads.
  const first = await fetchChunk(0);
  if (first.full) {
    markRangeUnsupported(origin);
    return writeOfficialBytes(dirHandle, plan, first.full, ctrl, onProgress);
  }

  const results = await Promise.allSettled(
    Array.from({ length: count - 1 }, (_, offset) => fetchChunk(offset + 1)),
  );

  const failure = results.find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;
  const fullResult = results.find((result) => result.value?.full);
  if (fullResult) {
    markRangeUnsupported(origin);
    return writeOfficialBytes(dirHandle, plan, fullResult.value.full, ctrl, onProgress);
  }

  if (!isZipBytes(parts[0])) throw new Error(describeOfficialPayload(parts[0]));

  APP.rangeUnsupportedOrigins.delete(origin);

  const fileHandle = await dirHandle.getFileHandle(plan.fileName, { create: true });
  const writable = await fileHandle.createWritable();
  ctrl.writer = writable;
  try {
    onProgress(officialProgress(total, total, '正在写入官方 ZIP…'));
    for (const part of parts) await writable.write(part);
    await writable.close();
    ctrl.writer = null;
    const file = await fileHandle.getFile();
    if (file.size !== total) throw new Error('分段下载文件大小不一致');
    onProgress(officialProgress(file.size, file.size, '官方 ZIP 下载完成'));
    return { size: file.size };
  } catch (error) {
    ctrl.writer = null;
    try {
      await writable.abort();
    } catch (abortError) {
      /* ignore */
    }
    throw error;
  }
}

async function writeZipStream(stream, totalBytes, plan, dirHandle, ctrl, onProgress, label) {
  const reader = stream.getReader();
  const first = await reader.read();
  if (first.done || !first.value) throw new Error('官方 ZIP 响应为空。');
  const firstBytes = toUint8Array(first.value) || new Uint8Array(first.value);
  if (!isZipBytes(firstBytes)) {
    try {
      await reader.cancel();
    } catch (cancelError) {
      /* ignore */
    }
    throw new Error(describeOfficialPayload(firstBytes));
  }

  const fileHandle = await dirHandle.getFileHandle(plan.fileName, { create: true });
  const writable = await fileHandle.createWritable();
  ctrl.writer = writable;
  let downloaded = 0;
  let parts = [];
  let partsBytes = 0;

  const flush = async () => {
    if (!partsBytes) return;
    const merged = new Uint8Array(partsBytes);
    let offset = 0;
    for (const part of parts) {
      merged.set(part, offset);
      offset += part.byteLength;
    }
    parts = [];
    partsBytes = 0;
    await writable.write(merged);
  };

  const push = async (bytes) => {
    parts.push(bytes);
    partsBytes += bytes.byteLength;
    downloaded += bytes.byteLength;
    onProgress(officialProgress(downloaded, totalBytes, `${label} ${formatBytes(downloaded)}`));
    if (partsBytes >= 1024 * 1024) await flush();
  };

  try {
    await push(firstBytes);

    while (true) {
      if (ctrl.cancelled) throw makeAbortError();
      const chunk = await reader.read();
      if (chunk.done) break;
      const bytes = toUint8Array(chunk.value) || new Uint8Array(chunk.value);
      if (!bytes.byteLength) continue;
      await push(bytes);
    }

    await flush();
    await writable.close();
    ctrl.writer = null;
    const file = await fileHandle.getFile();
    onProgress(officialProgress(file.size, file.size, '官方 ZIP 下载完成'));
    return { size: file.size };
  } catch (error) {
    ctrl.writer = null;
    try {
      await writable.abort();
    } catch (abortError) {
      /* ignore */
    }
    throw error;
  }
}

async function downloadOfficialZipViaGmStream(
  zipUrl,
  plan,
  dirHandle,
  ctrl,
  onProgress,
  expectedTotal = 0,
) {
  onProgress(officialProgress(0, expectedTotal, '正在通过 GM 流式下载官方 ZIP…'));
  const { stream, totalBytes } = await gmStreamRequest(zipUrl, {
    timeout: 120000,
    signal: ctrl,
    headers: { Accept: 'application/zip,application/octet-stream,*/*' },
  });
  return writeZipStream(
    stream,
    totalBytes || expectedTotal,
    plan,
    dirHandle,
    ctrl,
    onProgress,
    '正在通过 GM 流式下载官方 ZIP…',
  );
}

async function downloadOfficialZipViaGm(
  zipUrl,
  plan,
  dirHandle,
  ctrl,
  onProgress,
  expectedTotal = 0,
) {
  onProgress(officialProgress(0, expectedTotal, '正在通过 GM 下载官方 ZIP…'));
  const buffer = await gmRequest(zipUrl, {
    responseType: 'arraybuffer',
    timeout: 120000,
    signal: ctrl,
    headers: {
      Accept: 'application/zip,application/octet-stream,*/*',
    },
    onProgress({ loaded, total }) {
      const knownTotal = total || expectedTotal;
      onProgress(
        officialProgress(
          loaded,
          knownTotal,
          `正在通过 GM 下载官方 ZIP… ${formatBytes(loaded)}${
            knownTotal ? ` / ${formatBytes(knownTotal)}` : ''
          }`,
        ),
      );
    },
  });
  const bytes = toUint8Array(buffer);
  if (!bytes || !bytes.byteLength) throw new Error('官方 ZIP 响应为空。');
  if (!isZipBytes(bytes)) throw new Error(describeOfficialPayload(bytes));
  return writeOfficialBytes(dirHandle, plan, bytes, ctrl, onProgress);
}

function zipOrigin(url) {
  try {
    return new URL(url, location.href).origin;
  } catch (error) {
    return String(url || '');
  }
}

function markRangeUnsupported(origin) {
  if (!origin) return;
  APP.rangeUnsupportedOrigins.add(origin);
  try {
    localStorage.setItem(
      'nhd-range-unsupported',
      JSON.stringify([...APP.rangeUnsupportedOrigins]),
    );
  } catch (error) {
    /* ignore */
  }
}

async function downloadOfficialZipViaGmFallback(
  zipUrl,
  plan,
  dirHandle,
  ctrl,
  onProgress,
  expectedTotal = 0,
) {
  if (gmStreamLikelySupported()) {
    updateRangeStatus('stream');
    try {
      return await downloadOfficialZipViaGmStream(
        zipUrl,
        plan,
        dirHandle,
        ctrl,
        onProgress,
        expectedTotal,
      );
    } catch (error) {
      if (isAbortError(error) || ctrl.cancelled) throw makeAbortError();
      if (/不支持流式/.test(error?.message || '')) APP.gmStreamUnsupported = true;
    }
  }

  if (!APP.rangeUnsupportedOrigins.has(zipOrigin(zipUrl))) {
    try {
      return await downloadOfficialZipViaGmRange(
        zipUrl,
        plan,
        dirHandle,
        ctrl,
        onProgress,
        expectedTotal,
      );
    } catch (error) {
      if (isAbortError(error) || ctrl.cancelled) throw makeAbortError();
      if (!APP.download?.rangeStatus || APP.download.rangeStatus.state === 'checking') {
        updateRangeStatus('unknown');
      }
      // Range unsupported / probe failed: one normal GM request remains.
    }
  } else {
    updateRangeStatus('cached');
  }

  return downloadOfficialZipViaGm(zipUrl, plan, dirHandle, ctrl, onProgress, expectedTotal);
}

/**
 * Download the file served by the site's own Download button and save it as
 * <English>.zip. The official payload is validated before any file is created.
 */
async function downloadOfficialZip(gallery, plan, dirHandle, ctrl, onProgress) {
  const info = await withRateLimitRetry(
    () => requestOfficialDownloadUrl(gallery.id, ctrl, onProgress),
    { ctrl },
  );
  const zipUrl = info.url;
  const expectedTotal = Number(info.size) || 0;
  const origin = zipOrigin(zipUrl);
  onProgress(officialProgress(0, 0, '正在连接官方 ZIP…'));

  const controller = new AbortController();
  const abort = () => controller.abort();
  let response = null;

  // A signed ZIP URL on another origin cannot be read by the page fetch
  // because of CORS. Trying it anyway makes the browser request the ZIP and
  // then throws it away before GM starts over from zero.
  const canTryNative =
    origin === location.origin && !APP.nativeZipBlockedOrigins.has(origin);
  updateRangeStatus(canTryNative ? 'native' : 'checking');
  if (canTryNative) {
    ctrl.aborts.add(abort);
    try {
      response = await withRateLimitRetry(async () => {
        const res = await nativeFetch()(zipUrl, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: {
            Accept: 'application/zip,application/octet-stream,*/*',
          },
          signal: controller.signal,
        });
        if (res.status === 429) {
          const error = new Error('下载官方 ZIP 触发限流（HTTP 429）。');
          error.status = 429;
          error.responseHeaders = res.headers;
          throw error;
        }
        return res;
      }, { ctrl });
    } catch (error) {
      ctrl.aborts.delete(abort);
      if (isAbortError(error) || ctrl.cancelled) throw makeAbortError();
      if (Number(error?.status) === 429 || /\b429\b/.test(String(error?.message || ''))) {
        throw error;
      }
      // CORS / page-fetch failures are not retryable for this host; remember
      // and go straight to GM on the next download instead of hanging again.
      APP.nativeZipBlockedOrigins.add(origin);
    }
  }

  if (!response) {
    return downloadOfficialZipViaGmFallback(
      zipUrl,
      plan,
      dirHandle,
      ctrl,
      onProgress,
      expectedTotal,
    );
  }

  onProgress(officialProgress(0, expectedTotal, '正在下载官方 ZIP…'));

  try {
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        APP.nativeZipBlockedOrigins.add(origin);
        ctrl.aborts.delete(abort);
        return downloadOfficialZipViaGmFallback(
      zipUrl,
      plan,
      dirHandle,
      ctrl,
      onProgress,
      expectedTotal,
    );
      }
      let detail = '';
      try {
        detail = String(await response.text()).replace(/\s+/g, ' ').slice(0, 160);
      } catch (readError) {
        /* ignore */
      }
      throw new Error(
        `下载官方 ZIP 失败：HTTP ${response.status}${detail ? `（${detail}）` : ''}`,
      );
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const disposition = (response.headers.get('content-disposition') || '').toLowerCase();
    if (contentType.includes('bittorrent') || disposition.includes('.torrent')) {
      throw new Error(describeOfficialPayload(new TextEncoder().encode('d8:announce')));
    }
    if (contentType.includes('text/html')) {
      const text = await response.text();
      throw new Error(describeOfficialPayload(new TextEncoder().encode(text)));
    }

    const totalBytes =
      Number(response.headers.get('content-length')) || expectedTotal || 0;

    if (!response.body || typeof response.body.getReader !== 'function') {
      const buffer = await response.arrayBuffer();
      const bytes = toUint8Array(buffer);
      if (!bytes || !bytes.byteLength) throw new Error('官方 Download 响应为空。');
      if (!isZipBytes(bytes)) throw new Error(describeOfficialPayload(bytes));
      return writeOfficialBytes(dirHandle, plan, bytes, ctrl, onProgress);
    }

    return writeZipStream(
      response.body,
      totalBytes,
      plan,
      dirHandle,
      ctrl,
      onProgress,
      '正在下载官方 ZIP…',
    );
  } finally {
    ctrl.aborts.delete(abort);
  }
}

async function executeDownloadWork(download, ctrl, onProgress) {
  let dir = APP.rootHandle;
  if (!dir) throw new Error('下载目录尚未选择。');

  // Create / reuse each level one by one.
  for (const segment of download.plan.segments) {
    if (ctrl.cancelled) throw makeAbortError();
    download.statusMessage = `正在检查目录：${segment}`;
    updateDownloadProgress(download.progress, download.statusMessage);
    const result = await ensureDirectory(dir, segment);
    dir = result.handle;
    if (result.created) download.createdDirs.push(segment);
  }

  if (ctrl.cancelled) throw makeAbortError();

  return download.format === 'cbz' ||
    download.source === 'hanimeone' ||
    download.source === 'zeri' ||
    download.source === 'hentaizap' ||
    download.source === '18comic'
    ? await writeCbz(download.gallery, download.plan, dir, ctrl, onProgress)
    : await downloadOfficialZip(download.gallery, download.plan, dir, ctrl, onProgress);
}

async function runDownload(download) {
  download.running = true;
  download.phase = 'running';
  download.statusMessage = '正在准备…';
  download.rangeStatus = { state: download.format === 'cbz' ? 'cbz' : 'idle' };
  download.createdDirs = [];
  download.startedAt = Date.now();
  download.progress =
    download.format === 'cbz' ||
    download.source === 'hanimeone' ||
    download.source === 'zeri' ||
    download.source === 'hentaizap' ||
    download.source === '18comic'
      ? { page: 0, total: download.gallery.pages, bytes: 0 }
      : {
          mode: 'bytes',
          page: 0,
          total: download.gallery.pages,
          bytes: 0,
          totalBytes: 0,
          percent: 0,
        };
  const ctrl = {
    cancelled: false,
    aborts: new Set(),
    writer: null,
  };
  download.ctrl = ctrl;
  renderDownloadDialog();

  try {
    const onProgress = (progress) => {
      download.progress = progress;
      const message =
        progress.message ||
        (progress.stage === 'finish'
          ? '正在完成 CBZ 压缩包…'
          : `正在下载 ${progress.page} / ${progress.total} 页`);
      download.statusMessage = message;
      updateDownloadProgress(progress, message);
    };

    const result = await executeDownloadWork(download, ctrl, onProgress);

    download.size = result.size;
    try {
      if (!APP.libraryIndex) APP.libraryIndex = loadLibraryIndex();
      const expected = parseComicInfoFields(buildComicInfo(download.gallery, download.plan));
      recordLibraryEntry(APP.libraryIndex, download.gallery, download.plan, expected);
      persistLibraryIndex(APP.libraryIndex);
    } catch (indexError) {
      /* library index is best-effort */
    }
    download.phase = 'done';
    toast('下载完成', 'ok');
  } catch (error) {
    if (isAbortError(error) || ctrl.cancelled) {
      download.phase = 'cancelled';
    } else {
      download.phase = 'error';
      download.error = error?.message || String(error);
    }
  } finally {
    download.running = false;
    ctrl.writer = null;
    renderDownloadDialog();
    scheduleDownloadQueue();
  }
}

async function startDownload() {
  const download = APP.download;
  if (!download || download.running) return;
  if (!download.probe) return;
  await runDownload(download);
}

function scheduleDownloadQueue() {
  if (APP.queueRunning) return;
  setTimeout(() => {
    pumpDownloadQueue();
  }, 0);
}

/**
 * Run queued works one at a time, reusing the download dialog so progress and
 * the cancel button keep working. Duplicates already in the library are
 * skipped automatically.
 */
async function pumpDownloadQueue() {
  if (APP.queueRunning) return;
  const task = nextQueueTask(APP.downloadQueue);
  if (!task) return;

  APP.queueRunning = true;
  APP.queueCurrent = task;
  task.status = 'running';
  task.startedAt = Date.now();

  try {
    const root = await ensureRootPermission();
    const plan = buildPathPlan(task.gallery, root.name, task.format);
    const probe = await probePath(root, plan);

    if (!APP.libraryIndex) APP.libraryIndex = loadLibraryIndex();
    let duplicate = null;
    const indexedDuplicate = await resolveIndexedDuplicate(root, task.gallery);
    if (indexedDuplicate) duplicate = indexedDuplicate;
    if (!duplicate) {
      try {
        duplicate = await findLibraryDuplicate(root, task.gallery, plan);
      } catch (error) {
        duplicate = null;
      }
    }
    if (duplicate) {
      task.status = 'skipped';
      task.note = `已存在：${duplicate.fileName || duplicate.relPath || ''}`;
      toast(`队列：${queueTaskTitle(task)} 已在库中，跳过`, 'info');
      return;
    }

    const download = {
      gallery: task.gallery,
      plan,
      format: task.format,
      source: task.gallery.source || 'nhentai',
      probe,
      libraryMatch: null,
      phase: 'running',
      running: true,
      ctrl: null,
      progress: { page: 0, total: task.gallery.pages, bytes: 0 },
      startedAt: Date.now(),
      size: 0,
      error: '',
      createdDirs: [],
      fromQueue: true,
    };
    task.download = download;

    // Reuse the download dialog so the user sees progress and can cancel.
    APP.download = download;
    APP.downloadOpen = true;
    if (!APP.downloadOverlay) throw new Error('下载面板尚未就绪，请刷新页面后重试。');
    APP.downloadOverlay.open();
    renderDownloadDialog();

    await runDownload(download);

    task.size = download.size || 0;
    task.error = download.error || '';
    if (download.phase === 'done') {
      task.status = 'done';
      toast(`队列：${queueTaskTitle(task)} 下载完成`, 'ok');
    } else if (download.phase === 'cancelled') {
      task.status = 'cancelled';
      const cancelled = cancelQueueTasks(APP.downloadQueue);
      if (cancelled) toast(`下载已取消，队列中剩余 ${cancelled} 个任务已取消。`, 'warn');
    } else {
      task.status = 'error';
      toast(`队列：${queueTaskTitle(task)} 下载失败：${task.error}`, 'error');
    }
  } catch (error) {
    if (isAbortError(error)) {
      task.status = 'cancelled';
    } else {
      task.status = 'error';
      task.error = error?.message || String(error);
      toast(`队列任务失败：${task.error}`, 'error');
    }
  } finally {
    task.finishedAt = Date.now();
    task.download = null;
    APP.queueCurrent = null;
    APP.queueRunning = false;
    pruneQueueTasks(APP.downloadQueue);
    renderDownloadDialog();
    setTimeout(() => {
      pumpDownloadQueue();
    }, 0);
  }
}

function cancelDownload() {
  const download = APP.download;
  if (!download || !download.running || !download.ctrl) return;
  download.ctrl.cancelled = true;
  for (const abort of [...download.ctrl.aborts]) {
    try {
      abort();
    } catch (error) {
      /* ignore */
    }
  }
  toast('正在取消下载…');
}

async function retryDownload() {
  const download = APP.download;
  if (!download || download.running) return;
  if (!APP.rootHandle) {
    closeDownloadDialog();
    return;
  }
  try {
    download.probe = await probePath(APP.rootHandle, download.plan);
    download.phase = 'confirm';
    download.error = '';
    renderDownloadDialog();
  } catch (error) {
    toast(error?.message || String(error), 'error');
  }
}

function toUint8Array(value) {
  if (value == null) return null;
  const tag = Object.prototype.toString.call(value);
  if (tag === '[object ArrayBuffer]') return new Uint8Array(value);
  if (
    ArrayBuffer.isView(value) ||
    (value.buffer &&
      typeof value.byteOffset === 'number' &&
      typeof value.byteLength === 'number')
  ) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  return null;
}

function looksLikeImage(bytes, ext) {
  if (!bytes || bytes.length < 12) return false;
  const b = bytes;
  if (ext === 'jpg') return b[0] === 0xff && b[1] === 0xd8;
  if (ext === 'png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (ext === 'gif') return b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46;
  if (ext === 'webp') {
    return (
      b[0] === 0x52 &&
      b[1] === 0x49 &&
      b[2] === 0x46 &&
      b[3] === 0x46 &&
      b[8] === 0x57 &&
      b[9] === 0x45 &&
      b[10] === 0x42 &&
      b[11] === 0x50
    );
  }
  return true;
}

async function fetchPageBytes(gallery, index, ctrl) {
  if (gallery.source === '18comic' && typeof jmFetchPageBytes === 'function') {
    return jmFetchPageBytes(gallery, index, ctrl);
  }
  const direct = gallery.pageUrls?.[index];
  if (direct) {
    const urls = [direct];
    try {
      const parsed = new URL(direct);
      const match = /^a\d+-\d+\.(.+)$/.exec(parsed.hostname);
      if (match) {
        for (const host of ['a1-1', 'a1-2', 'a2-1', 'a3-1', 'a3-2', 'a3-3']) {
          const candidate = new URL(direct);
          candidate.hostname = `${host}.${match[1]}`;
          if (candidate.href !== direct) urls.push(candidate.href);
        }
      }
    } catch (error) {
      /* use direct only */
    }

    let lastError = null;
    for (const url of urls) {
      try {
        const buffer = await withRateLimitRetry(
          () =>
            gmRequest(url, {
              responseType: 'arraybuffer',
              timeout: 25000,
              signal: ctrl,
              headers: {
                Referer: gallery.sourceUrl || location.href,
                Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
              },
            }),
          { ctrl },
        );
        const bytes = toUint8Array(buffer);
        if (!bytes || !bytes.byteLength) throw new Error('空响应');
        const isAvif =
          bytes.length > 12 &&
          String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === 'ftyp';
        if (
          !isAvif &&
          !looksLikeImage(bytes, 'jpg') &&
          !looksLikeImage(bytes, 'png') &&
          !looksLikeImage(bytes, 'gif') &&
          !looksLikeImage(bytes, 'webp')
        ) {
          throw new Error('返回内容不是图片');
        }
        return bytes;
      } catch (error) {
        if (isAbortError(error)) throw error;
        lastError = error;
      }
    }
    throw new Error(
      `第 ${index + 1} 页图片下载失败：${lastError?.message || '未知错误'}`,
    );
  }

  const mid = mediaId(gallery);
  if (!mid) throw new Error('缺少 media_id，无法构造图片地址。');
  const pages = gallery.images.pages;
  const ext = imageExtension(pages[index]);
  let lastError = null;

  for (const host of IMAGE_HOSTS) {
    if (ctrl.cancelled) throw makeAbortError();
    const url = `https://${host}/galleries/${mid}/${index + 1}.${ext}`;
    try {
      const buffer = await withRateLimitRetry(
        () =>
          gmRequest(url, {
            responseType: 'arraybuffer',
            timeout: 25000,
            signal: ctrl,
            headers: {
              Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            },
          }),
        { ctrl },
      );
      if (!buffer) throw new Error('空响应');
      let bytes = toUint8Array(buffer);
      if (!bytes && typeof buffer.arrayBuffer === 'function') {
        bytes = toUint8Array(await buffer.arrayBuffer());
      }
      if (!bytes) throw new Error('图片响应格式无法识别');
      if (!bytes.byteLength) throw new Error('空响应');
      if (!looksLikeImage(bytes, ext)) {
        throw new Error('返回内容不是图片（可能被 Cloudflare 拦截）');
      }
      return bytes;
    } catch (error) {
      if (isAbortError(error)) throw error;
      lastError = error;
    }
  }

  throw new Error(
    `第 ${index + 1} 页下载失败（已尝试 ${IMAGE_HOSTS.length} 个图片节点）：${
      lastError?.message || '未知错误'
    }`,
  );
}

function isResumableDownload(download) {
  if (!download) return false;
  return (
    download.format === 'cbz' ||
    download.source === 'hanimeone' ||
    download.source === 'zeri' ||
    download.source === 'hentaizap'
  );
}

async function readResumePageByName(taskDir, name) {
  const pagesDir = await taskDir.getDirectoryHandle(RESUME_PAGES_DIR);
  const handle = await pagesDir.getFileHandle(name);
  const file = await handle.getFile();
  return new Uint8Array(await file.arrayBuffer());
}

async function writeCbz(gallery, plan, dirHandle, ctrl, onProgress) {
  if (!gallery.pages) throw new Error('该作品没有可下载的页面。');
  if (!mediaId(gallery) && !(gallery.pageUrls && gallery.pageUrls.length)) {
    throw new Error('该作品缺少 media_id，无法下载图片。');
  }

  const pages = gallery.images.pages.length
    ? gallery.images.pages
    : Array.from({ length: gallery.pages }, () => ({ t: 'j' }));
  const total = pages.length;
  const pad = Math.max(3, String(total).length);
  const pageExt = (index) => {
    if (gallery.source === '18comic') {
      const original = gallery.jm?.pageExts?.[index];
      if (original === 'gif') return 'gif';
      const format =
        typeof jmImageOutputFormat === 'function' ? jmImageOutputFormat() : 'jpeg';
      return format === 'png' ? 'png' : 'jpg';
    }
    const directUrl = gallery.pageUrls?.[index] || '';
    const directExt = /\.([a-z0-9]{2,5})(?:\?|#|$)/i.exec(directUrl)?.[1];
    return String(directExt || imageExtension(pages[index])).toLowerCase();
  };
  const zipName = (index) => `${String(index + 1).padStart(pad, '0')}.${pageExt(index)}`;

  // Resume support: pages land in the per-work cache first, so a cancelled or
  // failed attempt can continue later without re-downloading finished pages.
  const resume = await prepareResumeDownload(APP.rootHandle, gallery, plan);
  const cached = new Map();
  let cachedBytes = 0;
  for (const [index, entry] of resume.pages.entries()) {
    if (index < 0 || index >= total) continue;
    try {
      const file = await entry.handle.getFile();
      cachedBytes += Number(file.size) || 0;
      cached.set(index, entry);
    } catch (error) {
      /* unreadable cached page: fetch it again */
    }
  }
  if (resume.resumed) {
    onProgress({
      stage: 'pages',
      page: cached.size,
      total,
      bytes: cachedBytes,
      message: `继续下载：已完成 ${cached.size}/${total} 页`,
    });
  }

  const fetchOrder = [];
  for (let index = 0; index < total; index += 1) {
    if (!cached.has(index)) fetchOrder.push(index);
  }

  const concurrency = 4;
  const pending = new Map();
  const writtenPages = new Map();
  const memoryPages = new Map();
  let nextFetch = 0;
  let bytes = cachedBytes;

  const start = (index) => {
    pending.set(
      index,
      fetchPageBytes(gallery, index, ctrl).then(
        (data) => ({ ok: true, data }),
        (error) => ({ ok: false, error }),
      ),
    );
  };
  for (; nextFetch < Math.min(concurrency, fetchOrder.length); nextFetch += 1) {
    start(fetchOrder[nextFetch]);
  }

  for (let index = 0; index < total; index += 1) {
    if (ctrl.cancelled) throw makeAbortError();
    if (cached.has(index)) {
      onProgress({ stage: 'pages', page: index + 1, total, bytes });
      continue;
    }
    const result = await pending.get(index);
    pending.delete(index);
    if (!result || !result.ok) throw result?.error || new Error('下载失败');
    if (ctrl.cancelled) throw makeAbortError();

    const data = result.data;
    const ext = pageExt(index);
    if (resume.taskDir) {
      const name = await writeResumePage(resume.taskDir, index, ext, data);
      writtenPages.set(index, name);
    } else {
      memoryPages.set(index, data);
    }
    bytes += data.byteLength;
    onProgress({ stage: 'pages', page: index + 1, total, bytes });

    if (nextFetch < fetchOrder.length) {
      start(fetchOrder[nextFetch]);
      nextFetch += 1;
    }
  }

  const fileHandle = await dirHandle.getFileHandle(plan.fileName, { create: true });
  const writable = await fileHandle.createWritable();
  ctrl.writer = writable;
  const zip = new ZipWriter(async (chunk) => {
    await writable.write(chunk);
  });

  try {
    onProgress({ stage: 'finish', page: total, total, bytes, message: '正在组装 CBZ…' });
    await zip.add('ComicInfo.xml', new TextEncoder().encode(buildComicInfo(gallery, plan)));
    for (let index = 0; index < total; index += 1) {
      if (ctrl.cancelled) throw makeAbortError();
      let data = null;
      const writtenName = writtenPages.get(index);
      if (writtenName && resume.taskDir) {
        data = await readResumePageByName(resume.taskDir, writtenName);
      } else if (cached.has(index)) {
        data = await readResumePageBytes(cached.get(index));
      } else if (memoryPages.has(index)) {
        data = memoryPages.get(index);
      }
      if (!data) throw new Error('断点页缓存不完整，请重新下载该作品。');
      await zip.add(zipName(index), data);
    }
    await zip.finish();
    await writable.close();
    ctrl.writer = null;
    await clearResumeTask(APP.rootHandle, gallery);

    const file = await fileHandle.getFile();
    return { size: file.size };
  } catch (error) {
    for (const abort of [...ctrl.aborts]) {
      try {
        abort();
      } catch (abortError) {
        /* ignore */
      }
    }
    try {
      await writable.abort();
    } catch (abortError) {
      /* ignore */
    }
    throw error;
  }
}


/* ===== src/35-resume.js ===== */
/**
 * Resumable local downloads.
 *
 * Page-based CBZ/ZIP downloads first persist each page under
 * `<root>/.nhd-resume/<source>-<id>/pages/`, then assemble the archive from
 * the cache. Interrupted or cancelled downloads leave the page cache in place,
 * so a later attempt on the same work skips finished pages. The cache is
 * removed after a successful archive write.
 *
 * The official nhentai ZIP path is a single signed response and therefore not
 * resumable; it is documented in the handoff.
 */
const RESUME_ROOT_DIR = '.nhd-resume';
const RESUME_TASK_FILE = 'task.json';
const RESUME_PAGES_DIR = 'pages';
const RESUME_STATE_VERSION = 1;
const RESUME_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function resumeKeyFor(gallery) {
  const source = String(gallery?.source || 'nhentai');
  const id = String(gallery?.id ?? '');
  return `${source}-${id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function resumePlanSignature(plan) {
  return JSON.stringify({
    segments: (plan && plan.segments) || [],
    fileName: (plan && plan.fileName) || '',
  });
}

function resumeStateCompatible(state, gallery, plan) {
  if (!state || Number(state.version) !== RESUME_STATE_VERSION) return false;
  if (String(state.id ?? '') !== String(gallery?.id ?? '')) return false;
  if (String(state.source || 'nhentai') !== String(gallery?.source || 'nhentai')) {
    return false;
  }
  if (Number(state.pageCount) !== Number(gallery?.pages || 0)) return false;
  return state.signature === resumePlanSignature(plan);
}

async function getResumeRoot(root, create = false) {
  if (!root) return null;
  try {
    return await root.getDirectoryHandle(RESUME_ROOT_DIR, { create });
  } catch (error) {
    return null;
  }
}

async function listResumePages(taskDir) {
  const pages = new Map();
  if (!taskDir) return pages;
  let pagesDir = null;
  try {
    pagesDir = await taskDir.getDirectoryHandle(RESUME_PAGES_DIR);
  } catch (error) {
    return pages;
  }
  if (!pagesDir || typeof pagesDir.entries !== 'function') return pages;
  try {
    for await (const entry of pagesDir.entries()) {
      const name = entry[0];
      const handle = entry[1];
      if (!handle || handle.kind !== 'file') continue;
      const match = /^(\d+)\.([a-zA-Z0-9]{2,5})$/.exec(name);
      if (!match) continue;
      const index = Number(match[1]) - 1;
      if (!Number.isInteger(index) || index < 0) continue;
      pages.set(index, { name, ext: match[2].toLowerCase(), handle });
    }
  } catch (error) {
    /* ignore unreadable cache */
  }
  return pages;
}

async function loadResumeState(root, gallery) {
  const resumeRoot = await getResumeRoot(root, false);
  if (!resumeRoot) return null;
  let taskDir = null;
  try {
    taskDir = await resumeRoot.getDirectoryHandle(resumeKeyFor(gallery));
  } catch (error) {
    return null;
  }
  let state = null;
  try {
    const taskFile = await taskDir.getFileHandle(RESUME_TASK_FILE);
    const file = await taskFile.getFile();
    state = JSON.parse(await file.text());
  } catch (error) {
    return null;
  }
  const pages = await listResumePages(taskDir);
  return { dir: taskDir, state, pages };
}

async function saveResumeTask(root, gallery, plan) {
  const resumeRoot = await getResumeRoot(root, true);
  if (!resumeRoot) return null;
  const taskDir = await resumeRoot.getDirectoryHandle(resumeKeyFor(gallery), {
    create: true,
  });
  await taskDir.getDirectoryHandle(RESUME_PAGES_DIR, { create: true });
  const now = Date.now();
  const state = {
    version: RESUME_STATE_VERSION,
    key: resumeKeyFor(gallery),
    id: gallery.id,
    source: gallery.source || 'nhentai',
    web: normalizeComicInfoUrl(gallery.webUrl || gallery.url || ''),
    pageCount: Number(gallery.pages) || 0,
    signature: resumePlanSignature(plan),
    createdAt: now,
    updatedAt: now,
  };
  const taskFile = await taskDir.getFileHandle(RESUME_TASK_FILE, { create: true });
  const writable = await taskFile.createWritable();
  try {
    await writable.write(JSON.stringify(state));
    await writable.close();
  } catch (error) {
    try {
      await writable.abort();
    } catch (abortError) {
      /* ignore */
    }
    throw error;
  }
  return { dir: taskDir, state };
}

async function writeResumePage(taskDir, index, ext, bytes) {
  const pagesDir = await taskDir.getDirectoryHandle(RESUME_PAGES_DIR, { create: true });
  const name = `${String(index + 1).padStart(4, '0')}.${ext || 'jpg'}`;
  const handle = await pagesDir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(bytes);
    await writable.close();
  } catch (error) {
    try {
      await writable.abort();
    } catch (abortError) {
      /* ignore */
    }
    throw error;
  }
  return name;
}

async function readResumePageBytes(entry) {
  if (!entry || !entry.handle) throw new Error('断点页缓存缺失');
  const file = await entry.handle.getFile();
  return new Uint8Array(await file.arrayBuffer());
}

async function clearResumeTask(root, gallery) {
  try {
    const resumeRoot = await getResumeRoot(root, false);
    if (!resumeRoot) return;
    await resumeRoot.removeEntry(resumeKeyFor(gallery), { recursive: true });
  } catch (error) {
    /* cache cleanup is best-effort */
  }
}

/** Drop caches older than RESUME_MAX_AGE_MS (bounded, best-effort). */
async function cleanupStaleResumeTasks(root, now = Date.now()) {
  const resumeRoot = await getResumeRoot(root, false);
  if (!resumeRoot || typeof resumeRoot.entries !== 'function') return 0;
  let removed = 0;
  let seen = 0;
  try {
    for await (const entry of resumeRoot.entries()) {
      const name = entry[0];
      const handle = entry[1];
      if (!handle || handle.kind !== 'directory') continue;
      seen += 1;
      if (seen > 100) break;
      try {
        const taskFile = await handle.getFileHandle(RESUME_TASK_FILE);
        const file = await taskFile.getFile();
        const state = JSON.parse(await file.text());
        const createdAt = Number(state.createdAt) || 0;
        if (!createdAt || now - createdAt > RESUME_MAX_AGE_MS) {
          await resumeRoot.removeEntry(name, { recursive: true });
          removed += 1;
        }
      } catch (error) {
        try {
          await resumeRoot.removeEntry(name, { recursive: true });
          removed += 1;
        } catch (removeError) {
          /* ignore */
        }
      }
    }
  } catch (error) {
    return removed;
  }
  return removed;
}

/**
 * Open or create the page cache for one download attempt.
 * Incompatible caches (changed plan/page count) are discarded.
 */
async function prepareResumeDownload(root, gallery, plan) {
  const existing = await loadResumeState(root, gallery);
  if (
    existing &&
    resumeStateCompatible(existing.state, gallery, plan) &&
    existing.pages.size > 0
  ) {
    return {
      root,
      taskDir: existing.dir,
      state: existing.state,
      pages: existing.pages,
      resumed: true,
    };
  }
  if (existing) await clearResumeTask(root, gallery);
  const created = await saveResumeTask(root, gallery, plan);
  return {
    root,
    taskDir: created ? created.dir : null,
    state: created ? created.state : null,
    pages: new Map(),
    resumed: false,
  };
}

/** Informational resume state for the download dialog. */
async function inspectResumeProgress(root, gallery, plan) {
  try {
    const existing = await loadResumeState(root, gallery);
    if (!existing || !resumeStateCompatible(existing.state, gallery, plan)) return null;
    const total = Number(gallery?.pages) || 0;
    const done = [...existing.pages.keys()].filter((index) => index < total).length;
    if (!done || !total) return null;
    return { done, total, resumable: true };
  } catch (error) {
    return null;
  }
}


/* ===== src/90-main.js ===== */
/* ------------------------------------------------------------------ *
 * Bootstrap
 * ------------------------------------------------------------------ */

async function runNhentaiSearchBridge(requestId) {
  const key = `nhd-bridge-${requestId}`;
  const params = new URLSearchParams(location.search);
  const query = params.get('q') || '';
  let extraQueries = [];
  try {
    extraQueries = JSON.parse(params.get('nhd_queries') || '[]');
  } catch (error) {
    extraQueries = [];
  }
  const queries = [
    query,
    ...(Array.isArray(extraQueries) ? extraQueries : []),
  ]
    .map((item) => String(item || '').trim())
    .filter((item, index, list) => item && list.indexOf(item) === index)
    .slice(0, 6);

  const write = (payload) => {
    try {
      GM_setValue(key, JSON.stringify(payload));
    } catch (error) {
      /* ignore */
    }
  };

  try {
    const ids = [];
    const seen = new Set();
    const titles = new Map();

    const collectDoc = (doc) => {
      for (const card of doc.querySelectorAll('.gallery, .gallery-card, article, .card')) {
        const anchor = card.querySelector('a[href*="/g/"]');
        const match = anchor && /\/g\/(\d+)/.exec(anchor.getAttribute('href') || '');
        if (!match) continue;
        const id = Number(match[1]);
        const title = String(
          card.querySelector('.caption, .title, h2, h3')?.textContent ||
            anchor.getAttribute('title') ||
            anchor.textContent ||
            '',
        )
          .replace(/\s+/g, ' ')
          .trim();
        if (id && title) titles.set(id, title);
      }
    };

    for (let index = 0; index < queries.length; index++) {
      const exactArtist = /^artist:\s*("[^"]+"|[^\s]+)\s*$/i.exec(queries[index]);
      const baseUrl = exactArtist
        ? `https://nhentai.net/artist/${encodeURIComponent(
            exactArtist[1].replace(/^"|"$/g, ''),
          )}/`
        : `https://nhentai.net/search?q=${encodeURIComponent(queries[index])}`;
      const maxPages = exactArtist ? 4 : 2;

      for (let page = 1; page <= maxPages; page++) {
        const before = ids.length;
        let doc = null;
        if (index === 0 && page === 1) {
          doc = document;
        } else {
          const separator = baseUrl.includes('?') ? '&' : '?';
          const url = `${baseUrl}${page > 1 ? `${separator}page=${page}` : ''}`;
          try {
            const html = await fetchText(url);
            doc = new DOMParser().parseFromString(html, 'text/html');
          } catch (error) {
            break;
          }
        }

        collectDoc(doc);
        for (const anchor of doc.querySelectorAll('a[href]')) {
          const match = /\/g\/(\d+)/.exec(anchor.getAttribute('href') || '');
          if (!match) continue;
          const id = Number(match[1]);
          if (!id || seen.has(id)) continue;
          seen.add(id);
          ids.push(id);
          if (ids.length >= 80) break;
        }
        if (ids.length >= 80 || ids.length === before) break;
        await sleep(140);
      }
      if (ids.length >= 80) break;
    }

    if (!ids.length) {
      write({
        ok: true,
        query,
        galleries: [],
        note: 'nhentai 搜索页没有解析到作品链接，可能被 Cloudflare 拦截。',
      });
      return;
    }

    const score = (id) =>
      Math.max(
        0,
        ...queries.map((item) => titleSimilarity(item, titles.get(id) || '')),
      );
    ids.sort((a, b) => score(b) - score(a));

    const galleries = (
      await mapLimit(ids.slice(0, 40), 5, async (id) => {
        try {
          return await loadCurrentGallery(id);
        } catch (error) {
          try {
            return await fetchGalleryFromHtml(id);
          } catch (htmlError) {
            return null;
          }
        }
      })
    ).filter(Boolean);

    const token = typeof getAccessToken === 'function' ? getAccessToken() : '';
    if (token) {
      for (const gallery of galleries) gallery.accessToken = token;
    }
    write({ ok: true, query, galleries });
  } catch (error) {
    write({ ok: false, error: error?.message || String(error) });
  } finally {
    setTimeout(() => {
      try {
        window.close();
      } catch (error) {
        /* ignore */
      }
    }, 400);
  }
}

async function runHanimeoneSearchBridge(requestId) {
  const key = `nhd-bridge-${requestId}`;
  const params = new URLSearchParams(location.search);
  const query = params.get('query') || '';
  let extraQueries = [];
  try {
    extraQueries = JSON.parse(params.get('nhd_queries') || '[]');
  } catch (error) {
    extraQueries = [];
  }

  const write = (payload) => {
    try {
      GM_setValue(key, JSON.stringify(payload));
    } catch (error) {
      /* ignore */
    }
  };

  try {
    const queries = [
      query,
      ...(Array.isArray(extraQueries) ? extraQueries : []),
    ]
      .map((item) => String(item || '').trim())
      .filter((item, index, list) => item && list.indexOf(item) === index)
      .slice(0, 6);

    const collected = new Map();
    for (const item of queries) {
      try {
        const found = await searchHanimeoneComics(item, {
          maxCandidates: 30,
          maxPages: 1,
          excludeId: 0,
        });
        for (const gallery of found) {
          if (!collected.has(gallery.id)) collected.set(gallery.id, gallery);
        }
      } catch (error) {
        /* try the next broader query */
      }
      await sleep(150);
    }

    const score = (gallery) =>
      Math.max(
        ...queries.map((item) =>
          Math.max(
            titleSimilarity(item, gallery.englishTitle || ''),
            titleSimilarity(item, gallery.japaneseTitle || ''),
          ),
        ),
      );
    const ordered = [...collected.values()].sort((a, b) => score(b) - score(a));

    const top = ordered.slice(0, 30);
    const galleries = await mapLimit(top, 6, async (gallery) => {
      try {
        return await hydrateHanimeoneCandidate(gallery);
      } catch (error) {
        return gallery;
      }
    });
    const added = new Set(galleries.map((gallery) => gallery.id));
    // Keep the rest as lightweight cards instead of dropping them; otherwise a
    // valid related work outside the top-30 hydration window disappears.
    for (const gallery of ordered.slice(30, 40)) {
      if (!added.has(gallery.id)) galleries.push(gallery);
    }
    write({ ok: true, query, galleries });
  } catch (error) {
    write({ ok: false, error: error?.message || String(error) });
  } finally {
    setTimeout(() => {
      try {
        window.close();
      } catch (error) {
        /* ignore */
      }
    }, 400);
  }
}

async function runZeriSearchBridge(requestId) {
  const key = `nhd-bridge-${requestId}`;
  const params = new URLSearchParams(location.search);
  const query = params.get('search_key') || '';
  let extraQueries = [];
  try {
    extraQueries = JSON.parse(params.get('nhd_queries') || '[]');
  } catch (error) {
    extraQueries = [];
  }
  const queries = [
    query,
    ...(Array.isArray(extraQueries) ? extraQueries : []),
  ]
    .map((item) => String(item || '').trim())
    .filter((item, index, list) => item && list.indexOf(item) === index)
    .slice(0, 6);

  const write = (payload) => {
    try {
      GM_setValue(key, JSON.stringify(payload));
    } catch (error) {
      /* ignore */
    }
  };

  try {
    const collected = new Map();
    for (const item of queries) {
      try {
        const found = await searchZeriComics(item, {
          maxCandidates: 30,
          maxPages: 1,
          excludeId: 0,
        });
        for (const gallery of found) {
          if (!collected.has(gallery.id)) collected.set(gallery.id, gallery);
        }
      } catch (error) {
        /* next query */
      }
      await sleep(150);
    }
    const ordered = [...collected.values()].sort(
      (a, b) =>
        Math.max(
          ...queries.map((item) =>
            titleSimilarity(item, b.englishTitle || ''),
          ),
        ) -
        Math.max(
          ...queries.map((item) =>
            titleSimilarity(item, a.englishTitle || ''),
          ),
        ),
    );
    write({ ok: true, query, galleries: ordered.slice(0, 30) });
  } catch (error) {
    write({ ok: false, error: error?.message || String(error) });
  } finally {
    setTimeout(() => {
      try {
        window.close();
      } catch (error) {
        /* ignore */
      }
    }, 400);
  }
}

async function handleOfficialRequest(requestId) {
  try {
    const ctrl = { aborts: new Set(), cancelled: false };
    const info = await requestOfficialDownloadUrl(
      currentGalleryId(),
      ctrl,
      () => {},
    );
    await new Promise((resolve) => {
      GM_xmlhttpRequest({
        method: 'POST',
        url: 'http://127.0.0.1:8790/api/official-url',
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify({
          requestId,
          url: info?.url || '',
        }),
        timeout: 5000,
        onload: resolve,
        onerror: resolve,
        ontimeout: resolve,
      });
    });
  } catch (error) {
    await new Promise((resolve) => {
      GM_xmlhttpRequest({
        method: 'POST',
        url: 'http://127.0.0.1:8790/api/official-url',
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify({
          requestId,
          error: error?.message || String(error),
        }),
        timeout: 5000,
        onload: resolve,
        onerror: resolve,
        ontimeout: resolve,
      });
    });
  }
  setTimeout(() => {
    try {
      window.close();
    } catch (error) {
      /* ignore */
    }
  }, 400);
}

async function init() {
  const officialRequest = new URLSearchParams(location.search).get(
    'nhd_official',
  );
  if (officialRequest && /(^|\.)nhentai\.net$/i.test(location.hostname)) {
    await handleOfficialRequest(officialRequest);
    return;
  }
  const hanimeonePage =
    isHanimeoneHost() && /^\/comic\/\d+/.test(location.pathname);
  const zeriPage =
    isZeriHost() &&
    /route=comic\/(?:article|reader)/.test(location.search);
  const jmcomicPage =
    isJmHost() && /^\/(?:photo|album)\/\d+/.test(location.pathname);
  const nhentaiPage =
    /^\/g\/\d+/.test(location.pathname) && !!document.querySelector('#info');
  if (!hanimeonePage && !zeriPage && !jmcomicPage && !nhentaiPage) return;

  APP.currentSource = hanimeonePage
    ? 'hanimeone'
    : zeriPage
      ? 'zeri'
      : jmcomicPage
        ? '18comic'
        : 'nhentai';
  APP.searchSource = APP.currentSource;
  initUi();
  maybeOpenPanelFromHash();
  window.addEventListener('hashchange', maybeOpenPanelFromHash);
  if (nhentaiPage && typeof refreshAccessToken === 'function')
    refreshAccessToken();
  startDesktopCommandPoll();
  installHydrationRecovery();

  // Restore the previously selected root folder (permission is requested only
  // when the user actually starts a download).
  loadRootHandle().then(() => {
    if (APP.panelOpen) renderPanel();
  });

  // The desktop app receives data on demand when the floating button is clicked.
}

if (typeof document !== 'undefined' && typeof location !== 'undefined') {
  const bridgeId = new URLSearchParams(location.search).get('nhd_bridge');
  if (
    bridgeId &&
    /(^|\.)nhentai\.net$/i.test(location.hostname) &&
    /^\/search/.test(location.pathname)
  ) {
    const start = () => runNhentaiSearchBridge(bridgeId);
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
      start();
    }
  } else if (
    bridgeId &&
    isHanimeoneHost() &&
    /^\/comics\/search/.test(location.pathname)
  ) {
    const start = () => runHanimeoneSearchBridge(bridgeId);
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
      start();
    }
  } else if (
    bridgeId &&
    isZeriHost() &&
    /route=comic\/list/.test(location.search)
  ) {
    const start = () => runZeriSearchBridge(bridgeId);
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
      start();
    }
  } else {
    const supportedPage =
      /^\/g\/\d+/.test(location.pathname) ||
      (isHanimeoneHost() && /^\/comic\/\d+/.test(location.pathname)) ||
      (isZeriHost() && /route=comic\/(?:article|reader)/.test(location.search)) ||
      (isJmHost() && /^\/(?:photo|album)\/\d+/.test(location.pathname));
    if (supportedPage) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
      } else {
        init();
      }
    }
  }
}

// Exposed for the Node test-suite (harmless in the browser sandbox).
if (typeof globalThis !== 'undefined') {
  globalThis.__NHD_TEST_HOOKS__ = {
    APP,
    ZipWriter,
    parseSeries,
    matchesSeriesBase,
    stripCompilationSuffix,
    sanitizeSegment,
    sourceProfile,
    sourceScanTimeoutMs,
    buildTitleSearchTerms,
    seriesArcPart,
    sharesSeriesArc,
    classifyGalleryRelation,
    classifyBridgeResults,
    buildZeriResult,
    zeriListSearchUrl,
    zeriAuthorTitleQueries,
    zeriResolveArtistTagIds,
    zeriCandidateRank,
    zeriCombinedCandidateFilter,
    zeriCollectedFromResult,
    mergeZeriCollected,
    searchZeriComics,
    zeriParseGallery,
    parseZeriListCards,
    zeriArtistData,
    bridgeQueriesFor,
    continueZeriBackground,
    recommendedNextAction,
    formatScanIssue,
    normalizeGallery,
    sortVariants,
    buildPathPlan,
    buildComicInfo,
    languageRank,
    coreTitle,
    searchTitleBase,
    titleCreatorName,
    tagOverlapScore,
    magazineFolderFor,
    magazineFileBase,
    jmMd5Hex,
    jmDecryptPayload,
    jmBuildGallery,
    jmBlockNum,
    jmStitchRgba,
    jmRelatedGallery,
    jmCurrentChapterId,
    jmCurrentAlbumId,
    jmSearchResultGallery,
    jmChapterGallery,
    jmHydrateGallery,
    jmSearchGalleries,
    jmDecryptDomainServerText,
    jmAllApiDomains,
    jmNormDomain,
    jmSetManualApiDomain,
    jmCombineChapterGalleries,
    jmBuildAlbumCombinedGallery,
    jmNormalizeCookie,
    jmGalleryMatchesAuthor,
    jmTitlesLikelySame,
    jmImageOutputFormat,
    jmSetImageOutputFormat,
    hydrateRetryDelay,
    nhentaiTitleQueryVariants,
    normalizeNhentaiQueryText,
    stripNhentaiVolumeSuffix,
    splitDualTitleText,
    candidateTitleFollowUpQueries,
    dropUnrelatedCollected,
    fetchSameAuthorWorks,
    detectTitleScript,
    isShortTitle,
    splitLeadingBracketTexts,
    purifyGalleryTitle,
    buildTitleSearchAliases,
    parseHentaiZapDetailHtml,
    pageCountClose,
    buildNhentaiResult,
    buildScanPayload,
    titlePrefix,
    japanesePrefix,
    isSameCoreTitle,
    splitRelatedTiers,
    isHighRelevanceMatch,
    mergeTagDetails,
    zeriQueryIssues,
    isSameWorkTitle,
    stripLeadingTitleJunk,
    parseComicInfoFields,
    readComicInfoFromZipBytes,
    readComicInfoFromFileHandle,
    comicInfoMatchesGallery,
    libraryIndexWebMatch,
    collectDuplicateCandidateDirs,
    findLibraryDuplicate,
    parseRetryAfterMs,
    rateLimitDelayMs,
    withRateLimitRetry,
    libraryIndexEntryKey,
    deserializeLibraryIndex,
    serializeLibraryIndex,
    recordLibraryEntry,
    libraryIndexEntryFor,
    libraryEntryFileExists,
    LIBRARY_INDEX_MAX,
    workKeyFromWebUrl,
    rebuildLibraryIndex,
    LIBRARY_REBUILD_MAX_FILES,
    candidateNeedsHydration,
    candidateNeedsDetails,
    candidateUnlabeledAuthor,
    artistAliases,
    uniqueNonEmpty,
    hydrationCardStats,
    lightweightCandidateIds,
    galleryWorkKey,
    nextScanPayloadSeq,
    searchGalleries,
    magazineSearchRetryable,
    magazineSearchErrorText,
    hentaiZapGalleryUrl,
    japaneseKeywordQueries,
    resolveDownloadFormat,
    uniqueFileName,
    findAvailableFileName,
    resumeStateCompatible,
    loadResumeState,
    saveResumeTask,
    writeResumePage,
    clearResumeTask,
    cleanupStaleResumeTasks,
    prepareResumeDownload,
    inspectResumeProgress,
    isResumableDownload,
    writeCbz,
    RESUME_MAX_AGE_MS,
    createQueueTask,
    enqueueQueueTask,
    nextQueueTask,
    pendingQueueCount,
    cancelQueueTasks,
    pruneQueueTasks,
    DOWNLOAD_QUEUE_MAX,
    parseGalleryDocument,
    extractGalleryArray,
    isGalleryLike,
    parseHentaiZapCards,
    sharesArtist,
    isZipBytes,
    isTorrentBytes,
    describeOfficialPayload,
    normalizeGallery,
    parseSeries,
    sharesGroup,
    isPartSeriesCompilation,
    isCompilationCandidate,
    isIncompleteCompilationTitle,
    normalizedRomajiTokens,
    sharedRomajiTokenCount,
    sharesNumberedSeriesBase,

  };
}

})();
