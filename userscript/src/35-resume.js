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
