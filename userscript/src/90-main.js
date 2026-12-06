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





