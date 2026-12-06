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
const SCAN_CACHE_ALGO = '__NHD_SCAN_ALGO__';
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