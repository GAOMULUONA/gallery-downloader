/* ------------------------------------------------------------------ *
 * 18comic (jmcomic) source adapter.
 *
 * Uses the 18comic mobile API (JSON + AES-256-ECB), which avoids the
 * Cloudflare challenge on the HTML site. Protocol constants, the request
 * signing scheme and the image de-scramble algorithm are ported from
 * lanyeeee/jmcomic-downloader (MIT):
 *   https://github.com/lanyeeee/jmcomic-downloader
 *   - src-tauri/src/jm_client.rs
 *   - src-tauri/src/downloader/download_img_task.rs
 * Copyright (c) lanyeeee, used under the MIT License.
 * ------------------------------------------------------------------ */

const JM_SOURCE = '18comic';
const JM_SITE_FALLBACK = 'https://18comic.vip';
const JM_API_DOMAINS = [
  // Current APP API domains (2025/2026); old mirrors kept as fallbacks.
  'www.cdngwc.net',
  'www.cdngwc.club',
  'www.cdnutc.cc',
  'www.cdnbtd.cc',
  'www.cdnbea.net',
  'www.cdnzack.cc',
];
const JM_TOKEN_SECRET = '18comicAPP';
const JM_TOKEN_SECRET_2 = '18comicAPPContent';
const JM_DATA_SECRET = '185Hcomic3PAPP7R';
const JM_APP_VERSION = '2.0.13';
const JM_DEFAULT_SCRAMBLE_ID = 220980;
const JM_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';
const JM_IMAGE_DOMAINS = [
  'cdn-msp2.jmdanjonproxy.vip',
  'cdn-msp.jmdanjonproxy.vip',
  'cdn-msp.jmapiproxy3.cc',
  'cdn-msp2.jmapiproxy2.cc',
  'cdn-msp3.18comic.vip',
];
const JM_COVER_DOMAINS = [
  'cdn-msp.jmdanjonproxy.vip',
  'cdn-msp2.jmdanjonproxy.vip',
  'cdn-msp.jmapiproxy3.cc',
  'cdn-msp2.jmapiproxy2.cc',
  'cdn-msp3.18comic.vip',
];
const JM_DOMAIN_SERVER_URLS = [
  'https://rup4a04-c01.tos-ap-southeast-1.bytepluses.com/newsvr-2025.txt',
  'https://rup4a04-c02.tos-cn-hongkong.bytepluses.com/newsvr-2025.txt',
  'https://rup4a04-c03.tos-cn-beijing.bytepluses.com.cn/newsvr-2025.txt',
];
const JM_DOMAIN_SERVER_SECRET = 'diosfjckwpqpdfjkvnqQjsik';
const JM_DOMAIN_CACHE_KEY = 'nhd-jm-api-domains-v1';
const JM_DOMAIN_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const JM_MANUAL_DOMAIN_KEY = 'nhd-jm-api-domain-manual';
const JM_MANUAL_COOKIE_KEY = 'nhd-jm-cookie-manual';
const JM_IMAGE_FORMAT_KEY = 'nhd-jm-image-format';
let jmApiPreferredDomain = '';
let jmPreferredImageDomain = '';
let jmDynamicApiDomains = [];
let jmDomainRefreshPromise = null;
let jmCookieCache = { at: 0, value: '' };

function jmStorageGet(key, fallback) {
  try {
    return typeof GM_getValue === 'function' ? GM_getValue(key, fallback) : fallback;
  } catch (error) {
    return fallback;
  }
}

function jmStorageSet(key, value) {
  try {
    if (typeof GM_setValue === 'function') GM_setValue(key, value);
  } catch (error) {
    /* storage is optional */
  }
}

function jmNormDomain(value) {
  let text = String(value || '').trim().toLowerCase();
  if (!text) return '';
  text = text.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(text) ? text : '';
}

function jmManualApiDomain() {
  return jmNormDomain(jmStorageGet(JM_MANUAL_DOMAIN_KEY, ''));
}

function jmSetManualApiDomain(value) {
  const domain = jmNormDomain(value);
  jmStorageSet(JM_MANUAL_DOMAIN_KEY, domain);
  return domain;
}

function jmLoadCachedApiDomains() {
  const cache = jmStorageGet(JM_DOMAIN_CACHE_KEY, null);
  if (!cache || typeof cache !== 'object') return;
  const domains = Array.isArray(cache.domains)
    ? cache.domains.map(jmNormDomain).filter(Boolean)
    : [];
  if (domains.length) jmDynamicApiDomains = domains;
}

/** Decrypt the official domain-server payload (AES-256-ECB, key=md5(secret)). */
function jmDecryptDomainServerText(text) {
  const clean = String(text || '').trim().replace(/^\uFEFF/, '');
  if (!clean) return [];
  const cipher = jmBase64Decode(clean);
  if (!cipher || !cipher.length) return [];
  const keyHex = jmMd5Hex(JM_DOMAIN_SERVER_SECRET);
  const plain = jmAesEcbDecrypt(cipher, jmUtf8Bytes(keyHex));
  let bytes = plain;
  const padding = plain[plain.length - 1];
  if (padding >= 1 && padding <= 16 && padding <= plain.length) {
    bytes = plain.subarray(0, plain.length - padding);
  }
  const json = JSON.parse(jmUtf8Decode(bytes));
  const domains = [];
  for (const key of ['Setting', 'Server']) {
    for (const item of json[key] || []) {
      const domain = jmNormDomain(item);
      if (domain) domains.push(domain);
    }
  }
  for (const item of json.jm3_Server || []) {
    const domain = jmNormDomain(Array.isArray(item) ? item[0] : item);
    if (domain) domains.push(domain);
  }
  return [...new Set(domains)];
}

async function jmRefreshApiDomains(force = false) {
  jmLoadCachedApiDomains();
  const cache = jmStorageGet(JM_DOMAIN_CACHE_KEY, null);
  const fresh =
    cache &&
    Number(cache.at) > 0 &&
    Date.now() - Number(cache.at) < JM_DOMAIN_CACHE_TTL_MS;
  if (fresh && !force && jmDynamicApiDomains.length) return jmDynamicApiDomains;
  if (jmDomainRefreshPromise) return jmDomainRefreshPromise;
  jmDomainRefreshPromise = (async () => {
    for (const url of JM_DOMAIN_SERVER_URLS) {
      try {
        const text = await gmRequest(url, { responseType: 'text', timeout: 8000 });
        const domains = jmDecryptDomainServerText(text);
        if (domains.length) {
          jmDynamicApiDomains = domains;
          jmStorageSet(JM_DOMAIN_CACHE_KEY, { at: Date.now(), domains });
          return domains;
        }
      } catch (error) {
        /* try the next domain server */
      }
    }
    return jmDynamicApiDomains;
  })();
  try {
    return await jmDomainRefreshPromise;
  } finally {
    jmDomainRefreshPromise = null;
  }
}

function jmAllApiDomains() {
  const list = [
    ...new Set(
      [jmManualApiDomain(), ...jmDynamicApiDomains, ...JM_API_DOMAINS]
        .map(jmNormDomain)
        .filter(Boolean),
    ),
  ];
  return list.length ? list : ['www.cdngwc.net'];
}
jmLoadCachedApiDomains();

function jmManualCookie() {
  return String(jmStorageGet(JM_MANUAL_COOKIE_KEY, '') || '').trim();
}

function jmSetManualCookie(value) {
  const text = String(value || '').trim();
  jmStorageSet(JM_MANUAL_COOKIE_KEY, text);
  jmCookieCache = { at: 0, value: '' };
  return text;
}

function jmNormalizeCookie(text) {
  return [
    ...new Set(
      String(text || '')
        .split(/;\s*/)
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  ].join('; ');
}

async function jmCollectBrowserCookie() {
  const parts = [];
  try {
    if (typeof document !== 'undefined' && document.cookie) parts.push(document.cookie);
  } catch (error) {
    /* ignore */
  }
  if (typeof GM_cookie === 'function') {
    for (const domain of ['.18comic.vip', '18comic.vip', '.18comic.org', '18comic.org']) {
      try {
        const list = await new Promise((resolve) => {
          try {
            GM_cookie.list({ domain }, (cookies) =>
              resolve(Array.isArray(cookies) ? cookies : []),
            );
          } catch (error) {
            resolve([]);
          }
        });
        for (const cookie of list) {
          if (cookie && cookie.name) parts.push(`${cookie.name}=${cookie.value}`);
        }
      } catch (error) {
        /* ignore one domain */
      }
    }
  }
  return jmNormalizeCookie(parts.join('; '));
}

async function jmAuthCookieHeader() {
  const manual = jmManualCookie();
  if (manual) return manual;
  if (Date.now() - jmCookieCache.at < 5 * 60 * 1000) return jmCookieCache.value;
  const value = await jmCollectBrowserCookie();
  jmCookieCache = { at: Date.now(), value };
  return value;
}

function isJmHost() {
  return /(^|\.)(18comic|jmcomic)\.(vip|org|mobi|cc|art|net|pw)$/i.test(
    typeof location !== 'undefined' ? location.hostname : '',
  );
}

function jmSiteBase() {
  try {
    if (isJmHost()) return String(location.origin || JM_SITE_FALLBACK);
  } catch (error) {
    /* fall through */
  }
  return JM_SITE_FALLBACK;
}

function jmSearchUrl(keyword) {
  return `${jmSiteBase()}/search/photos?search_query=${encodeURIComponent(String(keyword || ''))}`;
}

/* --------------------------- MD5 / AES / base64 --------------------------- */

function jmMd5Hex(input) {
  const bytes = typeof input === 'string' ? jmUtf8Bytes(input) : new Uint8Array(input);
  const bitLength = bytes.length * 8;
  const paddedLength = (((bytes.length + 8) >> 6) + 1) << 6;
  const buffer = new Uint8Array(paddedLength);
  buffer.set(bytes);
  buffer[bytes.length] = 0x80;
  const view = new DataView(buffer.buffer);
  view.setUint32(paddedLength - 8, bitLength >>> 0, true);
  view.setUint32(paddedLength - 4, Math.floor(bitLength / 0x100000000), true);

  let aa = 0x67452301;
  let bb = 0xefcdab89;
  let cc = 0x98badcfe;
  let dd = 0x10325476;
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4,
    11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6,
    10, 15, 21,
  ];
  const k = new Uint32Array(64);
  for (let i = 0; i < 64; i += 1) {
    k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }
  const words = new Uint32Array(16);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) words[i] = view.getUint32(offset + i * 4, true);
    let [a, b, c, d] = [aa, bb, cc, dd];
    for (let i = 0; i < 64; i += 1) {
      let f;
      let g;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const tmp = d;
      d = c;
      c = b;
      const sum = (a + f + k[i] + words[g]) >>> 0;
      b = (b + ((sum << s[i]) | (sum >>> (32 - s[i])))) >>> 0;
      a = tmp;
    }
    aa = (aa + a) >>> 0;
    bb = (bb + b) >>> 0;
    cc = (cc + c) >>> 0;
    dd = (dd + d) >>> 0;
  }
  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, aa, true);
  outView.setUint32(4, bb, true);
  outView.setUint32(8, cc, true);
  outView.setUint32(12, dd, true);
  return Array.from(out, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function jmUtf8Bytes(text) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(text);
  const out = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code < 0x80) out.push(code);
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0xd800 || code >= 0xe000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      const next = text.charCodeAt((i += 1));
      const point = 0x10000 + ((code & 0x3ff) << 10) + (next & 0x3ff);
      out.push(
        0xf0 | (point >> 18),
        0x80 | ((point >> 12) & 0x3f),
        0x80 | ((point >> 6) & 0x3f),
        0x80 | (point & 0x3f),
      );
    }
  }
  return new Uint8Array(out);
}

function jmUtf8Decode(bytes) {
  if (typeof TextDecoder === 'function') return new TextDecoder().decode(bytes);
  let text = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i];
    if (byte < 0x80) text += String.fromCharCode(byte);
    else if (byte < 0xe0) {
      text += String.fromCharCode(((byte & 0x1f) << 6) | (bytes[(i += 1)] & 0x3f));
    } else if (byte < 0xf0) {
      text += String.fromCharCode(
        ((byte & 0x0f) << 12) | ((bytes[(i += 1)] & 0x3f) << 6) | (bytes[(i += 1)] & 0x3f),
      );
    } else {
      const point =
        ((byte & 0x07) << 18) |
        ((bytes[(i += 1)] & 0x3f) << 12) |
        ((bytes[(i += 1)] & 0x3f) << 6) |
        (bytes[(i += 1)] & 0x3f);
      const offset = point - 0x10000;
      text += String.fromCharCode(0xd800 + (offset >> 10), 0xdc00 + (offset & 0x3ff));
    }
  }
  return text;
}

const JM_BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function jmBase64Decode(input) {
  const clean = String(input).replace(/[^A-Za-z0-9+/=]/g, '');
  const out = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    if (char === '=') break;
    const value = JM_BASE64_CHARS.indexOf(char);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

/** Generate AES S-box deterministically (FIPS-197 affine transform). */
function jmBuildAesSbox() {
  const sbox = new Uint8Array(256);
  const rotl = (value, shift) => ((value << shift) | (value >>> (8 - shift))) & 0xff;
  let p = 1;
  let q = 1;
  do {
    p = (p ^ (p << 1) ^ ((p & 0x80) ? 0x1b : 0)) & 0xff;
    q = (q ^ (q << 1)) & 0xff;
    q = (q ^ (q << 2)) & 0xff;
    q = (q ^ (q << 4)) & 0xff;
    if (q & 0x80) q = (q ^ 0x09) & 0xff;
    const x = (q ^ rotl(q, 1) ^ rotl(q, 2) ^ rotl(q, 3) ^ rotl(q, 4)) & 0xff;
    sbox[p] = (x ^ 0x63) & 0xff;
  } while (p !== 1);
  sbox[0] = 0x63;
  return sbox;
}

const JM_AES_SBOX = jmBuildAesSbox();
const JM_AES_INV_SBOX = (() => {
  const out = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) out[JM_AES_SBOX[i]] = i;
  return out;
})();

function jmGmul(a, b) {
  let result = 0;
  let value = a;
  let factor = b;
  for (let i = 0; i < 8; i += 1) {
    if (factor & 1) result ^= value;
    const high = value & 0x80;
    value = (value << 1) & 0xff;
    if (high) value ^= 0x1b;
    factor >>= 1;
  }
  return result;
}

function jmAesExpandKey(key) {
  const nk = key.length / 4;
  const nr = nk + 6;
  const words = 4 * (nr + 1);
  const w = new Uint8Array(words * 4);
  w.set(key);
  let rcon = 1;
  for (let i = nk; i < words; i += 1) {
    const temp = Array.from(w.subarray((i - 1) * 4, i * 4));
    if (i % nk === 0) {
      const first = temp[0];
      temp[0] = JM_AES_SBOX[temp[1]] ^ rcon;
      temp[1] = JM_AES_SBOX[temp[2]];
      temp[2] = JM_AES_SBOX[temp[3]];
      temp[3] = JM_AES_SBOX[first];
      rcon = jmGmul(rcon, 2);
    } else if (nk > 6 && i % nk === 4) {
      for (let j = 0; j < 4; j += 1) temp[j] = JM_AES_SBOX[temp[j]];
    }
    for (let j = 0; j < 4; j += 1) {
      w[i * 4 + j] = w[(i - nk) * 4 + j] ^ temp[j];
    }
  }
  return { words, w, nr };
}

function jmAesAddRoundKey(state, w, round) {
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      state[column * 4 + row] ^= w[(round * 4 + column) * 4 + row];
    }
  }
}

function jmAesInvShiftRows(state) {
  for (let row = 1; row < 4; row += 1) {
    const values = [0, 1, 2, 3].map((column) => state[column * 4 + row]);
    for (let column = 0; column < 4; column += 1) {
      state[((column + row) % 4) * 4 + row] = values[column];
    }
  }
}

function jmAesInvSubBytes(state) {
  for (let i = 0; i < 16; i += 1) state[i] = JM_AES_INV_SBOX[state[i]];
}

function jmAesInvMixColumns(state) {
  for (let column = 0; column < 4; column += 1) {
    const a0 = state[column * 4];
    const a1 = state[column * 4 + 1];
    const a2 = state[column * 4 + 2];
    const a3 = state[column * 4 + 3];
    state[column * 4] = jmGmul(a0, 14) ^ jmGmul(a1, 11) ^ jmGmul(a2, 13) ^ jmGmul(a3, 9);
    state[column * 4 + 1] = jmGmul(a0, 9) ^ jmGmul(a1, 14) ^ jmGmul(a2, 11) ^ jmGmul(a3, 13);
    state[column * 4 + 2] = jmGmul(a0, 13) ^ jmGmul(a1, 9) ^ jmGmul(a2, 14) ^ jmGmul(a3, 11);
    state[column * 4 + 3] = jmGmul(a0, 11) ^ jmGmul(a1, 13) ^ jmGmul(a2, 9) ^ jmGmul(a3, 14);
  }
}

function jmAesDecryptBlock(block, keySchedule) {
  const { w, nr } = keySchedule;
  const state = Array.from(block);
  jmAesAddRoundKey(state, w, nr);
  for (let round = nr - 1; round >= 1; round -= 1) {
    jmAesInvShiftRows(state);
    jmAesInvSubBytes(state);
    jmAesAddRoundKey(state, w, round);
    jmAesInvMixColumns(state);
  }
  jmAesInvShiftRows(state);
  jmAesInvSubBytes(state);
  jmAesAddRoundKey(state, w, 0);
  return new Uint8Array(state);
}

function jmAesEcbDecrypt(cipherBytes, keyBytes) {
  const schedule = jmAesExpandKey(keyBytes);
  const out = new Uint8Array(cipherBytes.length);
  for (let offset = 0; offset + 16 <= cipherBytes.length; offset += 16) {
    out.set(jmAesDecryptBlock(cipherBytes.subarray(offset, offset + 16), schedule), offset);
  }
  return out;
}

/** AES-256-ECB payload used by the 18comic mobile API. */
function jmDecryptPayload(ts, base64Data) {
  const keyHex = jmMd5Hex(`${ts}${JM_DATA_SECRET}`);
  const key = jmUtf8Bytes(keyHex);
  const plain = jmAesEcbDecrypt(jmBase64Decode(base64Data), key);
  const padding = plain[plain.length - 1];
  if (padding >= 1 && padding <= 16 && padding <= plain.length) {
    return plain.subarray(0, plain.length - padding);
  }
  return plain;
}

/* ------------------------------- API client ------------------------------- */

function jmDomainOrder() {
  const list = jmAllApiDomains();
  const preferred = Math.max(0, list.indexOf(jmApiPreferredDomain));
  return list.slice(preferred).concat(list.slice(0, preferred));
}

function jmRememberDomain(domain) {
  if (jmAllApiDomains().includes(domain)) jmApiPreferredDomain = domain;
}

function jmQueryString(query) {
  return Object.entries(query || {})
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
}

async function jmApiFetch(path, query = {}, options = {}) {
  await jmRefreshApiDomains();
  const ts = Math.floor(Date.now() / 1000);
  const secret = options.secret2 ? JM_TOKEN_SECRET_2 : JM_TOKEN_SECRET;
  const token = jmMd5Hex(`${ts}${secret}`);
  const qs = jmQueryString(query);
  const domains = jmDomainOrder();
  const failures = [];
  let lastError = null;
  const cookie = await jmAuthCookieHeader();
  for (const domain of domains) {
    const url = `https://${domain}${path}${qs ? `?${qs}` : ''}`;
    try {
      const response = await gmRequest(url, {
        method: 'GET',
        responseType: 'text',
        timeout: options.timeout || 25000,
        headers: {
          token,
          tokenparam: `${ts},${JM_APP_VERSION}`,
          'User-Agent': JM_USER_AGENT,
          ...(cookie ? { Cookie: cookie } : {}),
        },
        signal: options.signal || null,
      });
      const text = String(response || '').replace(/^\uFEFF/, '');
      if (options.rawHtml) {
        jmRememberDomain(domain);
        return text;
      }
      const body = JSON.parse(text);
      if (Number(body.code) !== 200) {
        throw new Error(`18comic 接口 ${path} 返回 code=${body.code}`);
      }
      if (typeof body.data !== 'string' || !body.data) {
        throw new Error(`18comic 接口 ${path} 没有数据`);
      }
      const json = JSON.parse(jmUtf8Decode(jmDecryptPayload(ts, body.data)));
      if (json && json.redirect_aid) {
        return jmApiFetch(
          '/album',
          { id: json.redirect_aid },
          { ...options, require: undefined },
        );
      }
      // Some mirrors answer code=200 with an empty/incomplete object (e.g.
      // images: []). Treat that as a failed domain and keep trying.
      if (options.require && !options.require(json)) {
        throw new Error('镜像返回空数据');
      }
      jmRememberDomain(domain);
      return json;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      failures.push(`${domain}: ${reason}`);
      lastError = new Error(`${domain}: ${reason}`);
    }
  }
  const summary = failures.slice(0, 3).join('；');
  throw new Error(
    `18comic 接口连接失败（${failures.length} 个域名）${summary ? `：${summary}` : ''}` +
      '；可在「更多 → 18comic 域名」手动填写当前可用域名',
  );
}

async function jmApiGet(path, query, options) {
  return jmApiFetch(path, query, options);
}

async function jmApiScrambleId(chapterId) {
  try {
    const ts = Math.floor(Date.now() / 1000);
    const html = await jmApiFetch(
      '/chapter_view_template',
      {
        id: chapterId,
        v: ts,
        mode: 'vertical',
        page: 0,
        app_img_shunt: 1,
        express: 'off',
      },
      { secret2: true, rawHtml: true, timeout: 20000 },
    );
    const match = /var\s+scramble_id\s*=\s*(\d+)/.exec(html);
    return match ? Number(match[1]) : JM_DEFAULT_SCRAMBLE_ID;
  } catch (error) {
    return JM_DEFAULT_SCRAMBLE_ID;
  }
}

/* ----------------------------- page / gallery ----------------------------- */

function jmCurrentChapterId() {
  const match = /^\/photo\/(\d+)/.exec(
    typeof location !== 'undefined' ? location.pathname : '',
  );
  return match ? Number(match[1]) : 0;
}

function jmCurrentAlbumId() {
  const match = /^\/album\/(\d+)/.exec(
    typeof location !== 'undefined' ? location.pathname : '',
  );
  return match ? Number(match[1]) : 0;
}

function jmAlbumIdFromPage() {
  try {
    const html = String(document.documentElement?.innerHTML || '');
    const patterns = [
      /var\s+aid\s*=\s*(\d+)/,
      /\baid\s*[:=]\s*(\d+)/,
      /\/album\/(\d+)/,
    ];
    for (const pattern of patterns) {
      const match = pattern.exec(html);
      if (match) return Number(match[1]);
    }
  } catch (error) {
    /* ignore */
  }
  return 0;
}

async function jmLoadAlbumFor(albumId, chapterId) {
  const candidates = [albumId, chapterId].filter((value) => Number(value) > 0);
  for (const candidate of candidates) {
    try {
      const album = await jmApiGet('/album', { id: candidate }, { timeout: 20000 });
      if (album && (album.name || (album.author || []).length)) return album;
    } catch (error) {
      /* try next candidate */
    }
  }
  return null;
}

function jmFileExt(file) {
  const match = /\.([a-z0-9]{2,5})$/i.exec(String(file || ''));
  return match ? match[1].toLowerCase() : 'jpg';
}

function jmFileStem(file) {
  return String(file || '').replace(/\.[a-z0-9]{2,5}$/i, '');
}

/** Ported from download_img_task.rs (MIT, lanyeeee/jmcomic-downloader). */
function jmBlockNum(scrambleId, chapterId, filenameNoExt) {
  const id = Number(chapterId) || 0;
  const scramble = Number(scrambleId) || 0;
  if (!scramble || id < scramble) return 0;
  if (id < 268850) return 10;
  const modulo = id < 421926 ? 10 : 8;
  const hex = jmMd5Hex(`${id}${filenameNoExt}`);
  const code = hex.charCodeAt(hex.length - 1);
  return (code % modulo) * 2 + 2;
}

/**
 * Reorder scrambled strips. Pure pixel version of stitch_img(): source strips
 * are stored bottom-up, target writes them top-down with the remainder rows
 * attached to the first strip.
 */
function jmStitchRgba(width, height, blockNum, rgba) {
  const blocks = Number(blockNum) || 0;
  if (blocks < 2 || width <= 0 || height <= 0) return rgba;
  const out = new Uint8ClampedArray(rgba.length);
  const rowBytes = width * 4;
  const remainder = height % blocks;
  for (let index = 0; index < blocks; index += 1) {
    let blockHeight = Math.floor(height / blocks);
    const srcYStart = height - blockHeight * (index + 1) - remainder;
    let dstYStart = blockHeight * index;
    if (index === 0) blockHeight += remainder;
    else dstYStart += remainder;
    for (let row = 0; row < blockHeight; row += 1) {
      const srcOffset = (srcYStart + row) * rowBytes;
      const dstOffset = (dstYStart + row) * rowBytes;
      out.set(rgba.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
    }
  }
  return out;
}

function jmTagList(value) {
  if (Array.isArray(value)) {
    return value.map((item) => oneLine(String(item))).filter(Boolean);
  }
  return String(value || '')
    .split(/[,，、\s]+/)
    .map((item) => oneLine(item))
    .filter(Boolean);
}

function jmLanguagesFromText(text) {
  const value = String(text || '');
  const out = [];
  if (/中文|漢化|汉化|繁中|繁體|翻译|翻譯|简中/i.test(value)) out.push('chinese');
  if (/日文|日本語|raw|生肉/i.test(value)) out.push('japanese');
  if (/\benglish\b|英文/i.test(value)) out.push('english');
  return out;
}

function jmImageUrl(chapterId, file) {
  const host = jmPreferredImageDomain || JM_IMAGE_DOMAINS[0];
  return `https://${host}/media/photos/${chapterId}/${encodeURIComponent(file)}`;
}

function jmCoverUrl(albumId) {
  return albumId
    ? `https://${JM_COVER_DOMAINS[0]}/media/albums/${albumId}.jpg`
    : '';
}

function jmBuildGallery(album, chapter, scrambleId, chapterIdHint) {
  if (!chapter || !Array.isArray(chapter.images) || !chapter.images.length) return null;
  const chapterId = Number(chapter.id) || Number(chapterIdHint) || 0;
  const albumId = Number(album?.id) || Number(chapter.series_id) || 0;
  const name = oneLine(String(album?.name || chapter.name || ''));
  if (!name || !chapterId) return null;

  const files = chapter.images.map((file) => String(file)).filter(Boolean);
  const authors = (album?.author || [])
    .map((author) => oneLine(String(author)))
    .filter(Boolean);
  const tags = authors.map((author) => ({
    id: 0,
    type: 'artist',
    name: author,
    slug: '',
    url: jmSearchUrl(author),
  }));
  for (const work of album?.works || []) {
    const value = oneLine(String(work));
    if (value) tags.push({ id: 0, type: 'parody', name: value, slug: '', url: jmSearchUrl(value) });
  }
  for (const tag of album?.tags || []) {
    const value = oneLine(String(tag));
    if (value) tags.push({ id: 0, type: 'tag', name: value, slug: '', url: jmSearchUrl(value) });
  }
  const languages = jmLanguagesFromText(
    `${name} ${jmTagList(album?.tags).join(' ')} ${jmTagList(chapter.tags).join(' ')}`,
  );
  if (languages.length) {
    tags.push({
      id: 0,
      type: 'language',
      name: languages[0] === 'chinese' ? '中文' : languages[0] === 'japanese' ? '日文' : '英文',
      slug: '',
      url: '',
    });
  }
  const site = jmSiteBase();
  const pageUrls = files.map((file) => jmImageUrl(chapterId, file));
  const blockNums = files.map((file) => jmBlockNum(scrambleId, chapterId, jmFileStem(file)));
  const pageExts = files.map((file) => (jmFileExt(file) === 'gif' ? 'gif' : 'jpg'));
  const cover = jmCoverUrl(albumId);

  return {
    id: chapterId,
    source: JM_SOURCE,
    media_id: '',
    sourceUrl: `${site}/photo/${chapterId}/`,
    url: `${site}/photo/${chapterId}/`,
    webUrl: `${site}/photo/${chapterId}/`,
    englishTitle: name,
    japaneseTitle: name,
    title: { english: name, japanese: name, pretty: name },
    pages: files.length,
    pageUrls,
    images: {
      pages: files.map(() => ({ t: 'jpg' })),
      cover: { t: 'jpg' },
    },
    tags,
    groups: [],
    artists: authors,
    artistGuessed: false,
    languages,
    coverUrl: cover,
    thumbUrl: cover,
    uncensored: /無修正|无修正|decensored|無碼|无码/i.test(name),
    isFavorite: !!chapter.is_favorite,
    jm: {
      chapterId,
      albumId,
      scrambleId: Number(scrambleId) || JM_DEFAULT_SCRAMBLE_ID,
      files,
      blockNums,
      pageExts,
    },
  };
}

async function jmFetchChapterData(chapterId) {
  try {
    return await jmApiGet(
      '/chapter',
      { id: chapterId },
      {
        timeout: 20000,
        require: (data) => Array.isArray(data?.images) && data.images.length > 0,
      },
    );
  } catch (error) {
    throw new Error(
      '18comic 章节信息读取失败：所有镜像都没有返回图片；该章节可能需要登录/购买，或暂不可用。' +
        '（如需登录，可在「更多 → 18comic 登录」填入 Cookie）',
    );
  }
}

async function loadJmGallery(id) {
  const albumPageId = jmCurrentAlbumId();
  if (albumPageId) {
    const album = await jmApiGet('/album', { id: albumPageId }, { timeout: 20000 });
    const chapters = Array.isArray(album?.series) ? album.series : [];
    const chapterIds = chapters
      .map((item) => Number(item?.id))
      .filter(Boolean)
      .slice(0, 3);
    const candidates = chapterIds.length ? chapterIds : [albumPageId];
    let chapter = null;
    let chapterId = 0;
    for (const candidate of candidates) {
      try {
        chapter = await jmFetchChapterData(candidate);
        chapterId = candidate;
        break;
      } catch (error) {
        /* try the next chapter: paid albums sometimes lock the first one */
      }
    }
    if (!chapter) throw new Error('18comic 专辑章节都不可用；可能需要登录/购买。');
    const scrambleId = await jmApiScrambleId(chapterId);
    const gallery = jmBuildGallery(album, chapter, scrambleId, chapterId);
    if (!gallery) throw new Error('18comic 专辑信息解析失败。');
    gallery.jm.albumId = albumPageId;
    gallery.jm.albumPage = true;
    gallery.jm.chapterIds = chapters
      .map((item) => Number(item?.id))
      .filter(Boolean);
    return gallery;
  }
  const chapterId = Number(id) || jmCurrentChapterId();
  if (!chapterId) {
    throw new Error('18comic 页面识别失败：请在作品章节页打开。');
  }
  const chapter = await jmFetchChapterData(chapterId);
  const album = await jmLoadAlbumFor(jmAlbumIdFromPage(), chapterId);
  const scrambleId = await jmApiScrambleId(chapterId);
  const gallery = jmBuildGallery(album, chapter, scrambleId, chapterId);
  if (!gallery) throw new Error('18comic 作品信息解析失败。');
  return gallery;
}

function jmSearchResultGallery(item) {
  const id = Number(item?.id) || 0;
  if (!id) return null;
  const name = oneLine(String(item?.name || ''));
  if (!name) return null;
  const artists = String(item?.author || '')
    .split(/\s*[,，、]\s*/)
    .map((value) => oneLine(value))
    .filter(Boolean);
  const image = String(item?.image || '');
  const cover =
    image && /^https?:\/\//i.test(image)
      ? image
      : image
        ? `https://${JM_COVER_DOMAINS[0]}/${image.replace(/^\/+/, '')}`
        : jmCoverUrl(id);
  return {
    id,
    source: JM_SOURCE,
    englishTitle: name,
    japaneseTitle: name,
    title: { english: name, japanese: name, pretty: name },
    pages: 0,
    pageUrls: [],
    images: { pages: [] },
    tags: artists.map((artist) => ({
      id: 0,
      type: 'artist',
      name: artist,
      slug: '',
      url: jmSearchUrl(artist),
    })),
    groups: [],
    artists,
    languages: jmLanguagesFromText(name),
    coverUrl: cover,
    thumbUrl: cover,
    url: `${jmSiteBase()}/photo/${id}/`,
    sourceUrl: `${jmSiteBase()}/photo/${id}/`,
    lightweight: true,
    jm: { albumId: id },
  };
}

function jmRelatedGallery(item) {
  return jmSearchResultGallery(item);
}

function jmChapterGallery(chapter, albumId = 0) {
  const id = Number(chapter?.id) || 0;
  if (!id) return null;
  const name = oneLine(String(chapter.name || `第 ${id} 章`));
  return {
    id,
    source: JM_SOURCE,
    englishTitle: name,
    japaneseTitle: name,
    title: { english: name, japanese: name, pretty: name },
    pages: 0,
    pageUrls: [],
    images: { pages: [] },
    tags: [],
    groups: [],
    artists: [],
    languages: jmLanguagesFromText(name),
    coverUrl: '',
    thumbUrl: '',
    url: `${jmSiteBase()}/photo/${id}/`,
    sourceUrl: `${jmSiteBase()}/photo/${id}/`,
    lightweight: true,
    jm: { chapterId: id, albumId: Number(albumId) || 0 },
  };
}

/** Resolve one lightweight 18comic candidate (chapter / album / search hit). */
async function jmHydrateGallery(gallery) {
  if (!gallery) throw new Error('缺少 18comic 作品信息');
  let albumId = Number(gallery.jm?.albumId) || 0;
  let chapterId = Number(gallery.jm?.chapterId) || 0;
  let album = null;
  if (albumId) {
    album = await jmApiGet('/album', { id: albumId }, { timeout: 20000 }).catch(() => null);
  }
  if (!chapterId) {
    let albumData = album;
    if (!albumData) {
      albumData = await jmApiGet('/album', { id: gallery.id }, { timeout: 20000 }).catch(() => null);
    }
    if (albumData) {
      album = albumData;
      albumId = Number(albumData.id) || albumId || Number(gallery.id);
      const chapters = Array.isArray(albumData.series) ? albumData.series : [];
      chapterId = Number(chapters[0]?.id) || albumId || Number(gallery.id);
    } else {
      chapterId = Number(gallery.id);
    }
  }
  return jmHydrateChapter(album, chapterId, albumId);
}

async function jmHydrateChapter(album, chapterId, albumId = 0) {
  const chapter = await jmFetchChapterData(chapterId);
  const scrambleId = await jmApiScrambleId(chapterId);
  const full = jmBuildGallery(album, chapter, scrambleId, chapterId);
  if (!full) throw new Error('18comic 作品信息解析失败。');
  full.jm.albumId = Number(album?.id) || albumId || full.jm.albumId;
  return full;
}

/** Merge several chapter galleries into one downloadable album gallery. */
function jmCombineChapterGalleries(album, entries) {
  if (!Array.isArray(entries) || !entries.length) return null;
  const built = entries
    .map((entry) =>
      jmBuildGallery(album, entry.chapter, entry.scrambleId, entry.chapter?.id),
    )
    .filter(Boolean);
  if (!built.length) return null;
  const first = built[0];
  const files = [];
  const blockNums = [];
  const pageExts = [];
  const pageUrls = [];
  const chapterIds = [];
  for (const gallery of built) {
    const pageCount = (gallery.pageUrls || []).length;
    files.push(...(gallery.jm.files || []));
    blockNums.push(...(gallery.jm.blockNums || []));
    pageExts.push(...(gallery.jm.pageExts || []));
    pageUrls.push(...(gallery.pageUrls || []));
    for (let index = 0; index < pageCount; index += 1) {
      chapterIds.push(gallery.jm.chapterId);
    }
  }
  const name = oneLine(String(album?.name || first.englishTitle || '18comic album'));
  return {
    ...first,
    id: Number(album?.id) || first.id,
    englishTitle: name,
    japaneseTitle: name,
    title: { english: name, japanese: name, pretty: name },
    pages: files.length,
    pageUrls,
    images: {
      pages: files.map(() => ({ t: 'jpg' })),
      cover: { t: 'jpg' },
    },
    jm: {
      ...first.jm,
      albumId: Number(album?.id) || first.jm.albumId,
      chapterIds,
      files,
      blockNums,
      pageExts,
      combined: true,
      albumPage: true,
    },
  };
}

/** Fetch every available chapter of an album and merge them into one gallery. */
async function jmBuildAlbumCombinedGallery(albumId) {
  const album = await jmApiGet('/album', { id: albumId }, { timeout: 20000 });
  const chapters = Array.isArray(album?.series) ? album.series : [];
  if (!chapters.length) throw new Error('18comic 专辑没有章节列表。');
  const entries = [];
  for (const item of chapters) {
    const chapterId = Number(item?.id);
    if (!chapterId) continue;
    try {
      const chapter = await jmFetchChapterData(chapterId);
      const scrambleId = await jmApiScrambleId(chapterId);
      entries.push({ chapter, scrambleId });
    } catch (error) {
      /* locked/paid chapter: skip, keep the rest */
    }
  }
  if (!entries.length) {
    throw new Error('18comic 专辑没有可用章节（可能需要登录/购买）。');
  }
  const combined = jmCombineChapterGalleries(album, entries);
  if (!combined) throw new Error('18comic 专辑合并失败。');
  return combined;
}

async function jmSearchGalleries(terms, limit = 2) {
  const found = new Map();
  const unique = [...new Set((terms || []).map((term) => oneLine(String(term || ''))).filter((term) => charLength(term) >= 2))].slice(0, limit);
  for (const term of unique) {
    try {
      const data = await jmApiGet(
        '/search',
        { main_tag: 0, search_query: term, page: 1, o: 'mr' },
        { timeout: 25000 },
      );
      for (const item of data?.content || []) {
        const gallery = jmSearchResultGallery(item);
        if (gallery) found.set(String(gallery.id), gallery);
      }
    } catch (error) {
      /* one keyword can fail; keep the others */
    }
  }
  return [...found.values()];
}

function jmAuthorKey(value) {
  return oneLine(String(value || ''))
    .toLowerCase()
    .replace(/[^0-9a-z\u3040-\u30ff\u4e00-\u9fff]/g, '');
}

/** True when the result's author field really names the searched author. */
function jmGalleryMatchesAuthor(gallery, author) {
  const current = jmAuthorKey(author);
  if (!current) return false;
  const names = (gallery?.artists || []).map(jmAuthorKey).filter(Boolean);
  if (!names.length) return false;
  // 18comic often writes authors as "group (artist)" or "circle(artist)";
  // after punctuation stripping that becomes "...artist", so an endsWith
  // match is the reliable signal (and rejects "だんちょねこ" vs "だんちょ").
  return names.some((name) => name === current || name.endsWith(current));
}

function jmTitleKey(value) {
  return oneLine(String(value || ''))
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^0-9a-z\u3040-\u30ff\u4e00-\u9fff]/g, '');
}

function jmTitlesLikelySame(left, right) {
  const a = jmTitleKey(left);
  const b = jmTitleKey(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const short = a.length <= b.length ? a : b;
  const long = a.length <= b.length ? b : a;
  return short.length >= 8 && short.length / long.length >= 0.7 && long.includes(short);
}

async function discoverJmVariants(current, options = {}) {
  const onProgress = options.onProgress || (() => {});
  const isJmCurrent = current?.source === JM_SOURCE;
  const albumId = Number(current?.jm?.albumId) || 0;
  if (!isJmCurrent) {
    // Searching from another source: use the 18comic API search directly.
    const terms = buildTitleSearchTerms(current);
    onProgress('18comic：搜索标题与作者…');
    const keywords = [
      terms.japaneseCore,
      terms.englishCore,
      terms.group,
      (current?.artists || [])[0],
    ].filter(Boolean);
    const found = await jmSearchGalleries(keywords, 3);
    onProgress(`18comic：找到 ${found.length} 个候选`);
    return {
      translations: [],
      compilations: [],
      series: [],
      related: [],
      highRelated: [],
      lowRelated: [],
      sameAuthor: [],
      titleOnly: found,
      magazineIssues: [],
      authorMagazineIssues: [],
      seriesBase: '',
      errors: [],
    };
  }
  onProgress('18comic：读取同系列、相关作品与同作者…');
  let album = null;
  if (albumId) {
    album = await jmApiGet('/album', { id: albumId }, { timeout: 20000 }).catch(() => null);
  }
  const series = (album?.series || [])
    .map((chapter) => jmChapterGallery(chapter, albumId))
    .filter((gallery) => gallery && String(gallery.id) !== String(current?.id));
  const related = (album?.related_list || []).map(jmRelatedGallery).filter(Boolean);
  let sameAuthor = [];
  let translations = [];
  const authors = (current?.artists || []).slice(0, 2);
  if (authors.length) {
    const found = await jmSearchGalleries(authors, 2);
    const seen = new Set();
    for (const gallery of found) {
      const id = String(gallery.id);
      if (id === String(current?.id) || seen.has(id)) continue;
      seen.add(id);
      const sameTitle =
        jmTitlesLikelySame(current?.englishTitle, gallery.englishTitle) ||
        jmTitlesLikelySame(current?.japaneseTitle, gallery.japaneseTitle);
      if (sameTitle) translations.push(gallery);
      else if (authors.some((author) => jmGalleryMatchesAuthor(gallery, author))) {
        sameAuthor.push(gallery);
      }
    }
  }
  onProgress(
    `18comic：同系列 ${series.length} 章、相关 ${related.length} 个、同作者 ${sameAuthor.length} 个、其他版本 ${translations.length} 个`,
  );
  return {
    translations,
    compilations: [],
    series,
    related: [],
    highRelated: [],
    lowRelated: [],
    sameAuthor,
    titleOnly: related,
    magazineIssues: [],
    authorMagazineIssues: [],
    seriesBase: '',
    errors: [],
  };
}

/* ------------------------------ image download ----------------------------- */

function jmLoadImageElement(blob) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(blob);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('18comic 图片解码失败'));
    };
    image.src = url;
  });
}

async function jmCanvasToImage(canvas, format = 'jpeg') {
  const type = format === 'png' ? 'image/png' : 'image/jpeg';
  const options = type === 'image/jpeg' ? { type, quality: 0.92 } : { type };
  if (typeof canvas.convertToBlob === 'function') {
    const blob = await canvas.convertToBlob(options);
    return new Uint8Array(await blob.arrayBuffer());
  }
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error('18comic 图片编码失败'))),
      type,
      type === 'image/jpeg' ? 0.92 : undefined,
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function jmDescrambleToImage(bytes, blockNum, format = 'jpeg') {
  const blob = new Blob([bytes], { type: 'image/webp' });
  const source =
    typeof createImageBitmap === 'function'
      ? await createImageBitmap(blob)
      : await jmLoadImageElement(blob);
  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  if (!width || !height) throw new Error('18comic 图片尺寸读取失败');
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0);
  if (typeof source.close === 'function') source.close();
  const imageData = context.getImageData(0, 0, width, height);
  const stitched = jmStitchRgba(width, height, blockNum, imageData.data);
  context.putImageData(new ImageData(stitched, width, height), 0, 0);
  return jmCanvasToImage(canvas, format);
}

async function jmDescrambleToJpeg(bytes, blockNum) {
  return jmDescrambleToImage(bytes, blockNum, 'jpeg');
}

function jmImageOutputFormat() {
  try {
    const value = String(
      typeof GM_getValue === 'function'
        ? GM_getValue(JM_IMAGE_FORMAT_KEY, 'jpeg')
        : 'jpeg',
    );
    return value === 'png' ? 'png' : 'jpeg';
  } catch (error) {
    return 'jpeg';
  }
}

function jmSetImageOutputFormat(value) {
  const format = String(value) === 'png' ? 'png' : 'jpeg';
  try {
    if (typeof GM_setValue === 'function') GM_setValue(JM_IMAGE_FORMAT_KEY, format);
  } catch (error) {
    /* storage is optional */
  }
  return format;
}

async function jmFetchPageBytes(gallery, index, ctrl) {
  const jm = gallery?.jm || {};
  const files = Array.isArray(jm.files) ? jm.files : [];
  const file = files[index];
  if (!file) throw new Error(`18comic 缺少第 ${index + 1} 页地址`);
  const chapterId = Number(jm.chapterId) || 0;
  const primary = String(gallery.pageUrls?.[index] || '');
  const pageChapterId = Number(jm.chapterIds?.[index]) || chapterId;
  const urls = [];
  if (primary) urls.push(primary);
  if (pageChapterId) {
    for (const host of [jmPreferredImageDomain, ...JM_IMAGE_DOMAINS].filter(Boolean)) {
      const url = `https://${host}/media/photos/${pageChapterId}/${encodeURIComponent(file)}`;
      if (!urls.includes(url)) urls.push(url);
    }
  }
  let bytes = null;
  let lastError = null;
  for (const url of urls) {
    try {
      const buffer = await withRateLimitRetry(
        () =>
          gmRequest(url, {
            responseType: 'arraybuffer',
            timeout: 30000,
            signal: ctrl,
            headers: {
              Accept: 'image/webp,image/apng,image/*,*/*;q=0.8',
              'User-Agent': JM_USER_AGENT,
            },
          }),
        { ctrl },
      );
      let candidate = toUint8Array(buffer);
      if (!candidate && buffer && typeof buffer.arrayBuffer === 'function') {
        candidate = toUint8Array(await buffer.arrayBuffer());
      }
      if (!candidate || !candidate.byteLength) throw new Error('18comic 图片响应为空');
      bytes = candidate;
      try {
        const host = new URL(url).hostname;
        if (JM_IMAGE_DOMAINS.includes(host)) jmPreferredImageDomain = host;
      } catch (error) {
        /* keep the default image host */
      }
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!bytes) throw lastError || new Error('18comic 图片响应为空');
  if (jmFileExt(file) === 'gif') return bytes;
  const blockNum = Number(jm.blockNums?.[index]) || 0;
  const outputFormat = jmImageOutputFormat();
  if (!blockNum) {
    if (outputFormat === 'png') {
      try {
        return await jmDescrambleToImage(bytes, 0, outputFormat);
      } catch (error) {
        return bytes;
      }
    }
    return bytes;
  }
  return jmDescrambleToImage(bytes, blockNum, outputFormat);
}
