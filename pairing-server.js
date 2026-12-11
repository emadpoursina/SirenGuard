const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const DEFAULT_PAUSE_MINUTES = [5, 10, 15, 20, 30];
const DEFAULT_MIN_WATCH_SEC = 10;

let storeModule = null;

// electron-store is only needed for the live app, not for contract tests that
// inject their own snapshot/media providers.
function getStore() {
  if (!storeModule) {
    storeModule = require('./store');
  }
  return storeModule;
}

// LAN pairing listen is deliberately separate from the extension loopback
// server (website-server.js, 127.0.0.1:45117).
const BIND = '0.0.0.0';
const DEFAULT_PORT = 45118;
const MAX_MEDIA_BYTES = 16 * 1024 * 1024;
const SCHEMA_VERSION = 1;
const DEFAULT_DELAY_SEC = 10;

const CONTENT_TYPES = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

const ROUTES = {
  '/v1/health': 'GET',
  '/v1/snapshot': 'GET',
  '/v1/reminder-media': 'GET',
};

let server = null;
let boundPort = null;

function normalizeDelay(value) {
  const delay = Number(value);
  if (!Number.isFinite(delay) || delay <= 0) {
    return DEFAULT_DELAY_SEC;
  }
  return delay;
}

function normalizeWebsiteTargets(targets) {
  if (!Array.isArray(targets)) {
    return [];
  }
  return targets
    .filter((target) => typeof target === 'string')
    .map((target) => target.trim())
    .filter(Boolean);
}

function normalizeAndroidApps(apps) {
  if (!Array.isArray(apps)) {
    return [];
  }
  const seen = new Set();
  const result = [];
  for (const entry of apps) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const packageName =
      typeof entry.packageName === 'string' ? entry.packageName.trim() : '';
    if (!packageName || seen.has(packageName)) {
      continue;
    }
    seen.add(packageName);
    const displayName =
      typeof entry.displayName === 'string'
        ? entry.displayName.trim()
        : typeof entry.name === 'string'
          ? entry.name.trim()
          : '';
    result.push({ displayName: displayName || packageName, packageName });
  }
  return result;
}

function secretEquals(expected, provided) {
  if (typeof expected !== 'string' || typeof provided !== 'string') {
    return false;
  }
  if (!expected || !provided) {
    return false;
  }
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  const length = Math.max(a.length, b.length);
  const paddedA = Buffer.alloc(length);
  const paddedB = Buffer.alloc(length);
  a.copy(paddedA);
  b.copy(paddedB);
  const equal = crypto.timingSafeEqual(paddedA, paddedB);
  return equal && a.length === b.length;
}

function bearerToken(req) {
  const header = req.headers?.authorization;
  if (typeof header !== 'string') {
    return null;
  }
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header.trim());
  return match ? match[1] : null;
}

function authorize(req, expectedSecret) {
  return secretEquals(expectedSecret, bearerToken(req));
}

function sendJson(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function readMediaMeta(mediaDir, filename) {
  if (!filename || typeof filename !== 'string') {
    return null;
  }
  const fullPath = path.join(mediaDir, path.basename(filename));
  try {
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) {
      return null;
    }
    const contentType = CONTENT_TYPES[path.extname(fullPath).toLowerCase()];
    if (!contentType) {
      return null;
    }
    return {
      path: fullPath,
      bytes: stat.size,
      contentType,
    };
  } catch {
    return null;
  }
}

function reminderMediaMeta(reminder, mediaDir) {
  const mediaType = reminder?.mediaType;
  if (mediaType !== 'video' && mediaType !== 'image') {
    return { kind: 'none', contentType: null, bytes: null, path: null };
  }

  const primary = readMediaMeta(mediaDir, reminder.mediaPath);
  const primaryIsRightKind =
    primary &&
    ((mediaType === 'video' && primary.contentType.startsWith('video/')) ||
      (mediaType === 'image' && primary.contentType.startsWith('image/')));

  if (primaryIsRightKind && primary.bytes <= MAX_MEDIA_BYTES) {
    return {
      kind: mediaType,
      contentType: primary.contentType,
      bytes: primary.bytes,
      path: primary.path,
    };
  }

  // Oversized or mismatched video: fall back to a still when the reminder has
  // one, otherwise the phone gets caption + minWatchSec only.
  if (mediaType === 'video') {
    const stillName = reminder.stillPath || reminder.imagePath;
    const still = readMediaMeta(mediaDir, stillName);
    if (
      still &&
      still.contentType.startsWith('image/') &&
      still.bytes <= MAX_MEDIA_BYTES
    ) {
      return {
        kind: 'image',
        contentType: still.contentType,
        bytes: still.bytes,
        path: still.path,
      };
    }
  }

  return { kind: 'none', contentType: null, bytes: null, path: null };
}

function buildSnapshot(deps = {}) {
  const getAppTrigger =
    deps.getAppDetectionTrigger || (() => getStore().getAppDetectionTrigger());
  const getWebsiteTrigger =
    deps.getWebsiteDetectionTrigger || (() => getStore().getWebsiteDetectionTrigger());
  const getAndroidApps =
    deps.getFlaggedAndroidApps || (() => getStore().getFlaggedAndroidApps());
  const getReminder = deps.getReminder || (() => getStore().getReminder());
  const getPhrase =
    deps.getConfirmationPhrase || (() => getStore().getConfirmationPhrase());
  const getMediaDir =
    deps.getReminderMediaDir || (() => getStore().getReminderMediaDir());

  const appTrigger = getAppTrigger() || {};
  const websiteTrigger = getWebsiteTrigger() || {};
  const reminder = getReminder() || {};
  const media = reminderMediaMeta(reminder, getMediaDir());

  const minWatchSec = Number(reminder.minWatchSec);
  const caption = typeof reminder.caption === 'string' ? reminder.caption : '';

  return {
    schemaVersion: SCHEMA_VERSION,
    syncedAt: new Date().toISOString(),
    appDetectionEnabled: Boolean(appTrigger.enabled),
    websiteDetectionEnabled: Boolean(websiteTrigger.enabled),
    appDelaySec: normalizeDelay(appTrigger.delaySec),
    websiteDelaySec: normalizeDelay(websiteTrigger.delaySec),
    androidApps: normalizeAndroidApps(getAndroidApps()),
    websiteTargets: normalizeWebsiteTargets(websiteTrigger.targets),
    confirmationPhrase: typeof getPhrase() === 'string' ? getPhrase() : '',
    pauseMinutesAllowed: [...(deps.pauseMinutesAllowed || DEFAULT_PAUSE_MINUTES)],
    reminder: {
      caption,
      minWatchSec:
        Number.isFinite(minWatchSec) && minWatchSec > 0
          ? minWatchSec
          : deps.minWatchSec || DEFAULT_MIN_WATCH_SEC,
      mediaKind: media.kind,
      mediaContentType: media.contentType,
      mediaBytes: media.bytes,
      mediaSha256: null,
    },
  };
}

function defaultMediaResult(reminder) {
  const currentReminder = reminder || getStore().getReminder();
  const media = reminderMediaMeta(currentReminder, getStore().getReminderMediaDir());
  if (media.kind === 'none' || !media.path) {
    return null;
  }
  try {
    const bytes = fs.readFileSync(media.path);
    if (bytes.length > MAX_MEDIA_BYTES) {
      return null;
    }
    return {
      bytes,
      contentType: media.contentType,
    };
  } catch {
    return null;
  }
}

function toBuffer(value) {
  if (Buffer.isBuffer(value)) {
    return value;
  }
  if (value instanceof Uint8Array) {
    return Buffer.from(value);
  }
  if (Array.isArray(value)) {
    return Buffer.from(value);
  }
  return null;
}

function handleRequest(req, res, options) {
  let url;
  try {
    url = new URL(req.url || '/', 'http://localhost');
  } catch {
    sendJson(res, 400, { ok: false, error: 'bad request' });
    return;
  }

  const routeMethod = ROUTES[url.pathname];
  if (!routeMethod) {
    sendJson(res, 404, { ok: false, error: 'not found' });
    return;
  }

  if (!options.isEnabled()) {
    sendJson(res, 503, { ok: false, error: 'pairing disabled' });
    return;
  }

  if (!authorize(req, options.getSecret())) {
    sendJson(res, 401, { ok: false, error: 'unauthorized' });
    return;
  }

  if (req.method !== routeMethod) {
    sendJson(res, 405, { ok: false, error: 'method not allowed' });
    return;
  }

  if (url.pathname === '/v1/health') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (url.pathname === '/v1/snapshot') {
    try {
      const snapshot = options.getSnapshot();
      sendJson(res, 200, snapshot);
    } catch (err) {
      console.error('siren-guard: pairing snapshot failed', err.message);
      sendJson(res, 500, { ok: false, error: 'snapshot failed' });
    }
    return;
  }

  // /v1/reminder-media
  let media = null;
  try {
    media = options.getMedia();
  } catch {
    media = null;
  }
  if (!media) {
    sendJson(res, 404, { ok: false, error: 'no media' });
    return;
  }

  const bytes =
    toBuffer(media.bytes) ||
    (typeof media.path === 'string' ? fs.readFileSync(media.path) : null);
  if (!bytes || bytes.length === 0 || bytes.length > MAX_MEDIA_BYTES) {
    sendJson(res, 404, { ok: false, error: 'no media' });
    return;
  }

  res.writeHead(200, {
    'Content-Type': media.contentType || 'application/octet-stream',
    'Content-Length': bytes.length,
    'Cache-Control': 'no-store',
  });
  res.end(bytes);
}

function createServer(options = {}) {
  const explicitSecret =
    typeof options.secret === 'string' ? options.secret : null;
  const isEnabled =
    typeof options.isEnabled === 'function'
      ? options.isEnabled
      : explicitSecret !== null
        ? () => true
        : () => getStore().getPairingLanEnabled();
  const getSecret =
    explicitSecret !== null
      ? () => explicitSecret
      : () => getStore().getPairingSecret();
  const getSnapshot =
    typeof options.snapshot === 'function'
      ? options.snapshot
      : typeof options.snapshot === 'object' && options.snapshot !== null
        ? () => options.snapshot
        : () => buildSnapshot();
  const getMedia =
    typeof options.media === 'function'
      ? options.media
      : options.media === null
        ? () => null
        : () => defaultMediaResult();

  return http.createServer((req, res) => {
    try {
      handleRequest(req, res, { isEnabled, getSecret, getSnapshot, getMedia });
    } catch (err) {
      console.error('siren-guard: pairing-server request error', err.message);
      if (!res.writableEnded) {
        sendJson(res, 500, { ok: false, error: 'server error' });
      }
    }
  });
}

function resolvePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    return null;
  }
  if (port !== 0 && port === getStore().getWebsiteServerPort()) {
    return null;
  }
  return port;
}

async function start(options = {}) {
  if (server) {
    return boundPort;
  }

  const enabled =
    options.enabled !== undefined
      ? Boolean(options.enabled)
      : options.secret
        ? true
        : getStore().getPairingLanEnabled();
  if (!enabled) {
    return null;
  }

  const port = resolvePort(
    options.port !== undefined ? options.port : getStore().getPairingLanPort()
  );
  if (port === null) {
    console.error('siren-guard: pairing-server invalid port');
    return null;
  }

  if (!options.secret && !getStore().getPairingSecret()) {
    getStore().ensurePairingSecret();
  }

  const nextServer = createServer(options);

  await new Promise((resolve, reject) => {
    const onError = (err) => {
      nextServer.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      nextServer.removeListener('error', onError);
      resolve();
    };
    nextServer.once('error', onError);
    nextServer.once('listening', onListening);
    nextServer.listen(port, BIND);
  });

  server = nextServer;
  const address = server.address();
  boundPort =
    address && typeof address === 'object' ? address.port : Number(port);
  return boundPort;
}

function stop() {
  if (!server) {
    boundPort = null;
    return;
  }
  try {
    server.close();
  } catch {
    // already closed
  }
  server = null;
  boundPort = null;
}

function isRunning() {
  return Boolean(server);
}

function getPort() {
  return boundPort;
}

function getAddress() {
  return server ? server.address() : null;
}

module.exports = {
  BIND,
  DEFAULT_PORT,
  MAX_MEDIA_BYTES,
  SCHEMA_VERSION,
  buildSnapshot,
  createServer,
  start,
  stop,
  isRunning,
  getPort,
  getAddress,
  secretEquals,
};
