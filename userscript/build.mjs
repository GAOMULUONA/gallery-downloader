import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const parts = [
  'src/00-core.js',
  'src/05-source-adapters.js',
  'src/10-api.js',
  'src/15-hanimeone.js',
  'src/17-zeri.js',
  'src/18-hentaizap.js',
  'src/19-jmcomic.js',
  'src/20-ui.js',
  'src/30-download.js',
  'src/35-resume.js',
  'src/90-main.js',
];

const header = `// ==UserScript==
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
`;

const body = parts
  .map((part) => {
    const source = readFileSync(join(here, part), 'utf8').replace(/\s+$/u, '');
    return `\n/* ===== ${part} ===== */\n${source}\n`;
  })
  .join('\n');

const output = `${header}\n(function () {\n'use strict';\n${body}\n})();\n`;

// Scan-cache algorithm version: a short hash of the sources that decide scan
// classification/merge results. Changing them rotates the cache key, so stale
// classification caches cannot survive a classifier change unnoticed.
const ALGO_SOURCES = [
  'src/00-core.js',
  'src/05-source-adapters.js',
  'src/10-api.js',
  'src/15-hanimeone.js',
  'src/17-zeri.js',
  'src/20-ui.js',
];
const algoHash = createHash('sha256');
for (const part of ALGO_SOURCES) {
  algoHash.update(readFileSync(join(here, part)));
}
const scanCacheAlgo = algoHash.digest('hex').slice(0, 8);

if (!output.includes('__NHD_SCAN_ALGO__')) {
  throw new Error('build: __NHD_SCAN_ALGO__ token missing from the bundle');
}
const finalOutput = output.replaceAll('__NHD_SCAN_ALGO__', scanCacheAlgo);

writeFileSync(join(here, 'nhentai-downloader.user.js'), finalOutput, 'utf8');
console.log(
  `built nhentai-downloader.user.js (${finalOutput.length} chars, ${
    finalOutput.split('\n').length
  } lines, scan cache algo ${scanCacheAlgo})`,
);
