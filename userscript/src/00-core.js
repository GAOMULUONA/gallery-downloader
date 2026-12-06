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
