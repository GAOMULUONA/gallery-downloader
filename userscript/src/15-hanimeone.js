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

