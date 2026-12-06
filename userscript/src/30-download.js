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

