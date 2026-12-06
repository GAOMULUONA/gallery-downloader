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
