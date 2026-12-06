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

