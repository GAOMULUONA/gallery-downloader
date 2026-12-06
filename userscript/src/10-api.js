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

