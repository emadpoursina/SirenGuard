import { test, expect, beforeEach, afterEach } from 'bun:test';
import http from 'http';

const SECRET = '0123456789abcdef0123456789abcdef';
const NEXT_SECRET = 'fedcba9876543210fedcba9876543210';
const MEDIA = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

const SNAPSHOT = {
  schemaVersion: 1,
  syncedAt: '2026-12-07T10:00:00.000Z',
  androidApps: [
    { displayName: 'YouTube', packageName: 'com.google.android.youtube' },
  ],
  websiteTargets: ['youtube.com/shorts'],
  appDetectionEnabled: true,
  websiteDetectionEnabled: true,
  appDelaySec: 10,
  websiteDelaySec: 10,
  confirmationPhrase: '',
  pauseMinutesAllowed: [5, 10, 15, 20, 30],
  reminder: {
    caption: '',
    minWatchSec: 10,
    mediaKind: 'none',
    mediaContentType: null,
    mediaBytes: null,
    mediaSha256: null,
  },
};

let enabledFlag = true;
let mediaResult = { bytes: MEDIA, contentType: 'image/jpeg' };

const fs = require('node:fs');
const path = require('node:path');

const pairingServer = require('../pairing-server.js');

let port = 0;

async function startServer(secret = SECRET) {
  pairingServer.stop();
  port = await pairingServer.start({
    port: 0,
    secret,
    enabled: true,
    isEnabled: () => enabledFlag,
    snapshot: () => SNAPSHOT,
    media: () => mediaResult,
  });
  return port;
}

function request(method, path, options = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (options.auth) {
      headers.Authorization = options.auth;
    }
    const req = http.request(
      { hostname: '127.0.0.1', port, path, method, headers },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const raw = Buffer.concat(chunks);
          let body = null;
          const type = res.headers['content-type'] || '';
          if (type.startsWith('application/json') && raw.length) {
            body = JSON.parse(raw.toString('utf8'));
          }
          resolve({ status: res.statusCode, headers: res.headers, body, raw });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

beforeEach(async () => {
  enabledFlag = true;
  mediaResult = { bytes: MEDIA, contentType: 'image/jpeg' };
  await startServer();
});

afterEach(() => {
  pairingServer.stop();
});

test('pairing listen binds every interface and never the loopback port', () => {
  const address = pairingServer.getAddress();
  expect(address.address).toBe('0.0.0.0');
  expect(address.port).toBe(port);
  expect(port).not.toBe(45117);
});

test('missing, malformed and wrong Authorization are 401 with no lists', async () => {
  const cases = [
    undefined,
    'Basic abc',
    'Bearer',
    `Bearer ${'0'.repeat(32)}`,
    `Bearer ${SECRET}extra`,
  ];
  for (const auth of cases) {
    const res = await request('GET', '/v1/snapshot', { auth });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ ok: false, error: 'unauthorized' });
    expect(res.body.androidApps).toBeUndefined();
    expect(res.body.websiteTargets).toBeUndefined();
  }
});

test('secret as a query parameter is rejected', async () => {
  const res = await request('GET', `/v1/snapshot?secret=${SECRET}`);
  expect(res.status).toBe(401);
  expect(res.body.error).toBe('unauthorized');
});

test('health requires auth and returns ok with the bearer secret', async () => {
  const unauthorized = await request('GET', '/v1/health');
  expect(unauthorized.status).toBe(401);

  const ok = await request('GET', '/v1/health', { auth: `Bearer ${SECRET}` });
  expect(ok.status).toBe(200);
  expect(ok.body).toEqual({ ok: true });
});

test('snapshot is served over authenticated GET', async () => {
  const res = await request('GET', '/v1/snapshot', {
    auth: `Bearer ${SECRET}`,
  });
  expect(res.status).toBe(200);
  expect(res.body).toEqual(SNAPSHOT);
});

test('buildSnapshot keeps only Android packages, string targets and safe delays', () => {
  const snapshot = pairingServer.buildSnapshot({
    getAppDetectionTrigger: () => ({ enabled: true, delaySec: 0 }),
    getWebsiteDetectionTrigger: () => ({
      enabled: false,
      delaySec: 'not-a-number',
      targets: ['youtube.com/shorts', { keyword: 'not-a-string' }],
    }),
    getFlaggedAndroidApps: () => [
      { displayName: 'YouTube', packageName: 'com.google.android.youtube' },
      { name: 'Safari', bundleId: 'com.apple.Safari' },
      { name: 'Keep', packageName: 'com.google.android.keep' },
      { displayName: 'YouTube duplicate', packageName: 'com.google.android.youtube' },
    ],
    getReminder: () => ({
      mediaType: null,
      mediaPath: null,
      caption: '',
      minWatchSec: 10,
    }),
    getConfirmationPhrase: () => '',
    getReminderMediaDir: () => '/tmp/siren-guard-test-media',
  });

  expect(snapshot.schemaVersion).toBe(1);
  expect(snapshot.androidApps).toEqual([
    { displayName: 'YouTube', packageName: 'com.google.android.youtube' },
    { displayName: 'Keep', packageName: 'com.google.android.keep' },
  ]);
  expect(snapshot.websiteTargets).toEqual(['youtube.com/shorts']);
  expect(snapshot.appDetectionEnabled).toBe(true);
  expect(snapshot.websiteDetectionEnabled).toBe(false);
  expect(snapshot.appDelaySec).toBe(10);
  expect(snapshot.websiteDelaySec).toBe(10);
  expect(snapshot.confirmationPhrase).toBe('');
  expect(snapshot.pauseMinutesAllowed).toEqual([5, 10, 15, 20, 30]);
  expect(snapshot.reminder.mediaKind).toBe('none');
  expect(snapshot.reminder.minWatchSec).toBe(10);
  expect(JSON.stringify(snapshot)).not.toContain('bundleId');
  expect(JSON.stringify(snapshot)).not.toContain('com.apple.Safari');
});

test('reminder media requires auth and returns raw bytes with content type', async () => {
  const unauthorized = await request('GET', '/v1/reminder-media');
  expect(unauthorized.status).toBe(401);

  const ok = await request('GET', '/v1/reminder-media', {
    auth: `Bearer ${SECRET}`,
  });
  expect(ok.status).toBe(200);
  expect(ok.headers['content-type']).toBe('image/jpeg');
  expect(ok.headers['content-length']).toBe(String(MEDIA.length));
  expect(Buffer.compare(ok.raw, MEDIA)).toBe(0);
});

test('reminder media is 404 when the snapshot has no media', async () => {
  mediaResult = null;
  const res = await request('GET', '/v1/reminder-media', {
    auth: `Bearer ${SECRET}`,
  });
  expect(res.status).toBe(404);
  expect(res.body.error).toBe('no media');
});

test('wrong method on a known route is 405 after auth', async () => {
  const res = await request('POST', '/v1/snapshot', {
    auth: `Bearer ${SECRET}`,
  });
  expect(res.status).toBe(405);
});

test('unknown paths are 404 and extension routes are not served', async () => {
  for (const path of [
    '/v1/nope',
    '/sites',
    '/site-match',
    '/heartbeat',
    '/close-tab',
  ]) {
    const res = await request('GET', path, { auth: `Bearer ${SECRET}` });
    expect(res.status).toBe(404);
  }
});

test('rotating the secret invalidates the previous code', async () => {
  await startServer(NEXT_SECRET);
  const oldCode = await request('GET', '/v1/health', {
    auth: `Bearer ${SECRET}`,
  });
  expect(oldCode.status).toBe(401);

  const newCode = await request('GET', '/v1/health', {
    auth: `Bearer ${NEXT_SECRET}`,
  });
  expect(newCode.status).toBe(200);
});

test('disabling the LAN listen answers 503', async () => {
  enabledFlag = false;
  const res = await request('GET', '/v1/health', {
    auth: `Bearer ${SECRET}`,
  });
  expect(res.status).toBe(503);
});

test('extension server still binds loopback only (regression)', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'website-server.js'),
    'utf8'
  );
  expect(source).toContain("const LOOPBACK = '127.0.0.1'");
  expect(source).toContain('nextServer.listen(port, LOOPBACK');
  expect(source).toContain("address.address !== LOOPBACK");
});

test('pairing-server never imports or stops the loopback extension server', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'pairing-server.js'),
    'utf8'
  );
  expect(source).not.toContain("require('./website-server')");
  expect(source).not.toContain("require(\"./website-server\")");
  expect(source).not.toContain('/sites');
  expect(source).not.toContain('/site-match');
  expect(source).not.toContain('/heartbeat');
  expect(source).not.toContain('/close-tab');
});

test('stop closes only the pairing listen', async () => {
  const oldPort = port;
  pairingServer.stop();
  expect(pairingServer.isRunning()).toBe(false);
  await expect(
    new Promise((resolve, reject) => {
      const req = http.request(
        { hostname: '127.0.0.1', port: oldPort, path: '/v1/health' },
        (res) => resolve(res.statusCode)
      );
      req.on('error', reject);
      req.end();
    })
  ).rejects.toBeDefined();
});
