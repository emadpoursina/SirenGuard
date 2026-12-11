import { test, expect, mock, beforeEach } from 'bun:test';

mock.restore();

let lastInstance = null;

class StoreStub {
  constructor(opts = {}) {
    this._data = {};
    this.path =
      '/Users/test/Library/Application Support/siren-guard/config.json';
    if (opts.defaults) {
      for (const k of Object.keys(opts.defaults)) {
        this._data[k] = opts.defaults[k];
      }
    }
    lastInstance = this;
  }
  get(key) {
    return this._data[key];
  }
  set(key, val) {
    this._data[key] = val;
  }
  clear() {
    this._data = {};
  }
}

await mock.module('electron-store', () => ({ default: StoreStub }));

const store = await import('../store.js');

const initialSnapshot = lastInstance
  ? JSON.parse(JSON.stringify(lastInstance._data))
  : {};

function restoreDefaults() {
  lastInstance._data = JSON.parse(JSON.stringify(initialSnapshot));
}

function setRawTriggers(value) {
  lastInstance._data.triggers = value;
}

beforeEach(() => {
  restoreDefaults();
});

test('getStorePath returns a non-empty string path', () => {
  const p = store.getStorePath();
  expect(typeof p).toBe('string');
  expect(p.length).toBeGreaterThan(0);
  expect(p.endsWith('config.json')).toBe(true);
});

test('defaultTriggersArray returns all triggers with required fields', () => {
  const arr = store.defaultTriggersArray();
  expect(Array.isArray(arr)).toBe(true);
  expect(arr.length).toBe(4);
  expect(arr.find((t) => t.id === 'extension-guard')).toBeDefined();
  const idle = arr.find((t) => t.id === 'idle');
  const appDetection = arr.find((t) => t.id === 'app-detection');
  const websiteDetection = arr.find((t) => t.id === 'website-detection');
  expect(idle).toBeDefined();
  expect(idle.name).toBe('Idle-timer');
  expect(typeof idle.enabled).toBe('boolean');
  expect(typeof idle.thresholdSec).toBe('number');
  expect(appDetection).toBeDefined();
  expect(appDetection.name).toBe('App-detection');
  expect(typeof appDetection.enabled).toBe('boolean');
  expect(typeof appDetection.delaySec).toBe('number');
  expect(Array.isArray(appDetection.flaggedApps)).toBe(true);
  expect(websiteDetection).toBeDefined();
  expect(websiteDetection.name).toBe('Website-detection');
  expect(typeof websiteDetection.enabled).toBe('boolean');
  expect(typeof websiteDetection.delaySec).toBe('number');
  expect(Array.isArray(websiteDetection.targets)).toBe(true);
});

test('getTriggerConfig returns the default array shape', () => {
  const triggers = store.getTriggerConfig();
  expect(Array.isArray(triggers)).toBe(true);
  expect(triggers[0].id).toBe('idle');
  expect(triggers[1].id).toBe('app-detection');
  expect(triggers[2].id).toBe('website-detection');
});

test('setTriggerConfig ignores non-array input (guard)', () => {
  const before = store.getTriggerConfig();
  store.setTriggerConfig('not-an-array');
  store.setTriggerConfig({ id: 'idle' });
  store.setTriggerConfig(null);
  const after = store.getTriggerConfig();
  expect(after).toEqual(before);
});

test('getTriggerById returns matching trigger and undefined for unknown', () => {
  expect(store.getTriggerById('idle').id).toBe('idle');
  expect(store.getTriggerById('app-detection').id).toBe('app-detection');
  expect(store.getTriggerById('does-not-exist')).toBeUndefined();
});

test('getTriggerById returns undefined when triggers is not an array', () => {
  setRawTriggers('bad-shape');
  expect(store.getTriggerById('idle')).toBeUndefined();
});

test('setTriggerById merges partial and preserves untouched fields', () => {
  store.setTriggerById('idle', { enabled: true, thresholdSec: 120 });
  const idle = store.getTriggerById('idle');
  expect(idle.enabled).toBe(true);
  expect(idle.thresholdSec).toBe(120);
  expect(idle.name).toBe('Idle-timer');
  expect(idle.id).toBe('idle');
});

test('getFlaggedApps returns [] when app-detection has no flaggedApps', () => {
  store.setTriggerConfig([
    {
      id: 'idle',
      name: 'Idle-timer',
      enabled: false,
      thresholdSec: 300,
    },
    {
      id: 'app-detection',
      name: 'App-detection',
      enabled: false,
      delaySec: 10,
    },
  ]);
  expect(store.getFlaggedApps()).toEqual([]);
});

test('getFlaggedApps returns [] when app-detection trigger is missing', () => {
  store.setTriggerConfig([
    { id: 'idle', name: 'Idle-timer', enabled: false, thresholdSec: 300 },
  ]);
  expect(store.getFlaggedApps()).toEqual([]);
});

test('updateSettings merges triggers: updates existing by id, appends new', () => {
  store.updateSettings({
    triggers: [
      { id: 'idle', enabled: true, thresholdSec: 99 },
      { id: 'new-trigger', name: 'New', enabled: false },
    ],
  });
  const result = store.getTriggerConfig();
  expect(result.length).toBe(5);
  const idle = result.find((t) => t.id === 'idle');
  expect(idle.enabled).toBe(true);
  expect(idle.thresholdSec).toBe(99);
  expect(idle.name).toBe('Idle-timer');
  const appDetection = result.find((t) => t.id === 'app-detection');
  expect(appDetection).toBeDefined();
  expect(appDetection.delaySec).toBe(10);
  const newTrigger = result.find((t) => t.id === 'new-trigger');
  expect(newTrigger).toBeDefined();
  expect(newTrigger.name).toBe('New');
});

test('updateSettings ignores non-object partial without throwing', () => {
  const before = store.getTriggerConfig();
  store.updateSettings(null);
  store.updateSettings('string');
  store.updateSettings(undefined);
  expect(store.getTriggerConfig()).toEqual(before);
});

test('migrateTriggersSchema is a no-op when triggers already includes website-detection', () => {
  const before = store.getTriggerConfig();
  store.migrateTriggersSchema();
  expect(store.getTriggerConfig()).toEqual(before);
});

test('migrateTriggersSchema appends website-detection when missing from array', () => {
  store.setTriggerConfig([
    {
      id: 'idle',
      name: 'Idle-timer',
      enabled: false,
      thresholdSec: 300,
    },
    {
      id: 'app-detection',
      name: 'App-detection',
      enabled: false,
      delaySec: 10,
      flaggedApps: [],
    },
  ]);
  store.migrateTriggersSchema();
  const triggers = store.getTriggerConfig();
  expect(triggers.length).toBe(4);
  const website = triggers.find((t) => t.id === 'website-detection');
  expect(website).toBeDefined();
  expect(website.targets).toEqual([]);
  expect(triggers.find((t) => t.id === 'extension-guard').enabled).toBe(false);
  store.migrateTriggersSchema();
  expect(store.getTriggerConfig().length).toBe(4);
});

test('migrateTriggersSchema adds content rules to an older website-detection entry', () => {
  store.setTriggerConfig([
    { id: 'idle', name: 'Idle-timer', enabled: false, thresholdSec: 300 },
    {
      id: 'website-detection',
      name: 'Website-detection',
      enabled: true,
      delaySec: 10,
      targets: ['x.com'],
    },
    { id: 'extension-guard', name: 'Extension-guard', enabled: false },
  ]);
  store.migrateTriggersSchema();
  const website = store.getWebsiteDetectionTrigger();
  expect(website.targets).toEqual(['x.com']);
  expect(website.contentEnabled).toBe(false);
  expect(website.content.adultSignals).toBe(true);
  expect(website.content.keywords).toEqual([]);
  expect(store.getWebsiteContentRules()).toBeNull();
});

test('getWebsiteContentRules returns normalized rules only when both switches are on', () => {
  store.setWebsiteDetectionTrigger({
    enabled: true,
    contentEnabled: true,
    content: { sensitivity: 'high', keywords: [' Porn '] },
  });
  expect(store.getWebsiteContentRules()).toEqual({
    adultSignals: true,
    sensitivity: 'high',
    keywords: [{ term: 'porn', weight: 'weak' }],
    excludeWords: [],
    allowlist: [],
  });
  store.setWebsiteDetectionTrigger({ enabled: false });
  expect(store.getWebsiteContentRules()).toBeNull();
});

test('getWebsiteTargets returns [] when website-detection is missing', () => {
  store.setTriggerConfig([
    { id: 'idle', name: 'Idle-timer', enabled: false, thresholdSec: 300 },
    {
      id: 'app-detection',
      name: 'App-detection',
      enabled: false,
      delaySec: 10,
      flaggedApps: [],
    },
  ]);
  expect(store.getWebsiteTargets()).toEqual([]);
});

test('setWebsiteTargets persists targets on website-detection trigger', () => {
  store.setWebsiteTargets(['*.youtube.com', 'instagram.com']);
  expect(store.getWebsiteTargets()).toEqual(['*.youtube.com', 'instagram.com']);
});

test('getAllSettings includes websiteServerPort', () => {
  const all = store.getAllSettings();
  expect(all).toHaveProperty('websiteServerPort');
  expect(typeof all.websiteServerPort).toBe('number');
});

test('migrateTriggersSchema converts legacy object shape to array', () => {
  setRawTriggers({
    idle: { enabled: true, thresholdSec: 120 },
    appDetection: {
      enabled: true,
      delaySec: 5,
      flaggedApps: [{ name: 'X', bundleId: 'com.x' }],
    },
  });
  store.migrateTriggersSchema();
  const triggers = store.getTriggerConfig();
  expect(Array.isArray(triggers)).toBe(true);
  expect(triggers.length).toBe(2);
  expect(triggers[0].id).toBe('idle');
  expect(triggers[0].enabled).toBe(true);
  expect(triggers[0].thresholdSec).toBe(120);
  expect(triggers[0].name).toBe('Idle-timer');
  expect(triggers[1].id).toBe('app-detection');
  expect(triggers[1].enabled).toBe(true);
  expect(triggers[1].delaySec).toBe(5);
  expect(triggers[1].flaggedApps).toEqual([{ name: 'X', bundleId: 'com.x' }]);
});

test('migrateTriggersSchema applies defaults for falsy legacy fields', () => {
  setRawTriggers({
    idle: {},
    appDetection: { flaggedApps: 'not-an-array' },
  });
  store.migrateTriggersSchema();
  const triggers = store.getTriggerConfig();
  expect(triggers[0].enabled).toBe(false);
  expect(triggers[0].thresholdSec).toBe(300);
  expect(triggers[1].enabled).toBe(false);
  expect(triggers[1].delaySec).toBe(10);
  expect(Array.isArray(triggers[1].flaggedApps)).toBe(true);
  expect(triggers[1].flaggedApps).toEqual([]);
});

test('migrateTriggersSchema resets to defaults for object without idle/appDetection', () => {
  setRawTriggers({ foo: 'bar' });
  store.migrateTriggersSchema();
  const triggers = store.getTriggerConfig();
  expect(Array.isArray(triggers)).toBe(true);
  expect(triggers.length).toBe(4);
  expect(triggers[0].id).toBe('idle');
  expect(triggers[1].id).toBe('app-detection');
  expect(triggers[2].id).toBe('website-detection');
});

test('migrateTriggersSchema resets to defaults for non-object shape', () => {
  setRawTriggers('bad-string');
  store.migrateTriggersSchema();
  let triggers = store.getTriggerConfig();
  expect(Array.isArray(triggers)).toBe(true);
  expect(triggers.length).toBe(4);

  setRawTriggers(null);
  store.migrateTriggersSchema();
  triggers = store.getTriggerConfig();
  expect(Array.isArray(triggers)).toBe(true);
  expect(triggers.length).toBe(4);
});

test('getAllSettings returns object with all expected keys', () => {
  const all = store.getAllSettings();
  expect(all).toBeDefined();
  expect(all).toHaveProperty('buttonPosition');
  expect(all).toHaveProperty('launchAtLogin');
  expect(all).toHaveProperty('startMinimized');
  expect(all).toHaveProperty('cancelWindowSeconds');
  expect(all).toHaveProperty('buttonOpacity');
  expect(all).toHaveProperty('buttonColor');
  expect(all).toHaveProperty('triggers');
  expect(Array.isArray(all.triggers)).toBe(true);
});

test('resetSettings clears the store so triggers become undefined', () => {
  store.resetSettings();
  expect(store.getTriggerConfig()).toBeUndefined();
  expect(store.getButtonColor()).toBeUndefined();
});

test('default reminder and safeApp shapes match break-the-loop spec', () => {
  const reminder = store.getReminder();
  expect(reminder.mediaType).toBeNull();
  expect(reminder.mediaPath).toBeNull();
  expect(reminder.caption).toBe('');
  expect(reminder.minWatchSec).toBe(store.MIN_WATCH_SEC);

  const safeApp = store.getSafeApp();
  expect(safeApp.name).toBeNull();
  expect(safeApp.bundleId).toBeNull();
  expect(store.getConfirmationPhrase()).toBe('');
  expect(store.getOverrideLog()).toEqual([]);
});

test('duration constants export fixed defaults in seconds', () => {
  expect(store.RE_ENTRY_BLOCK_SEC).toBe(300);
  expect(store.ESCALATION_WINDOW_SEC).toBe(900);
  expect(store.MIN_WATCH_SEC).toBe(10);
});

test('reminder and safeApp accessors round-trip partial updates', () => {
  store.setReminder({ mediaType: 'image', caption: 'Focus' });
  expect(store.getReminder().mediaType).toBe('image');
  expect(store.getReminder().caption).toBe('Focus');
  expect(store.getReminder().minWatchSec).toBe(10);

  store.setSafeApp({ name: 'Notes', bundleId: 'com.apple.Notes' });
  expect(store.getSafeApp().name).toBe('Notes');
  expect(store.getSafeApp().bundleId).toBe('com.apple.Notes');
});

test('appendOverrideLog appends timestamped entries', () => {
  store.appendOverrideLog({ kind: 'disable-trigger', timestamp: 1000 });
  store.appendOverrideLog({ kind: 'quit-app' });
  const log = store.getOverrideLog();
  expect(log.length).toBe(2);
  expect(log[0]).toEqual({ timestamp: 1000, kind: 'disable-trigger' });
  expect(log[1].kind).toBe('quit-app');
  expect(typeof log[1].timestamp).toBe('number');
});

test('getReminderMediaDir resolves under userData', () => {
  const dir = store.getReminderMediaDir('/tmp/siren-test');
  expect(dir).toBe('/tmp/siren-test/reminder-media');
});

test('ensureReminderMediaDir creates directory', () => {
  const mkdirCalls = [];
  const originalMkdir = require('fs').mkdirSync;
  require('fs').mkdirSync = (dir, opts) => {
    mkdirCalls.push({ dir, opts });
  };
  try {
    const dir = store.ensureReminderMediaDir('/tmp/siren-test');
    expect(dir).toBe('/tmp/siren-test/reminder-media');
    expect(mkdirCalls).toEqual([
      { dir: '/tmp/siren-test/reminder-media', opts: { recursive: true } },
    ]);
  } finally {
    require('fs').mkdirSync = originalMkdir;
  }
});

test('updateSettings merges break-the-loop keys', () => {
  store.updateSettings({
    reminder: { mediaType: 'video', mediaPath: 'clip.mp4' },
    safeApp: { name: 'Safari' },
    confirmationPhrase: 'break the loop',
    overrideLog: [{ timestamp: 1, kind: 'override' }],
  });
  const all = store.getAllSettings();
  expect(all.reminder.mediaType).toBe('video');
  expect(all.reminder.mediaPath).toBe('clip.mp4');
  expect(all.safeApp.name).toBe('Safari');
  expect(all.confirmationPhrase).toBe('break the loop');
  expect(all.overrideLog).toEqual([{ timestamp: 1, kind: 'override' }]);
});

test('getAllSettings includes break-the-loop keys', () => {
  const all = store.getAllSettings();
  expect(all).toHaveProperty('reminder');
  expect(all).toHaveProperty('safeApp');
  expect(all).toHaveProperty('confirmationPhrase');
  expect(all).toHaveProperty('overrideLog');
});

test('startPause accepts only the allowed durations', () => {
  const now = 1_000_000;
  expect(store.PAUSE_OPTIONS_MIN).toEqual([5, 10, 15, 20, 30]);
  expect(store.startPause(45, now)).toBeNull();
  expect(store.startPause(0, now)).toBeNull();
  expect(store.startPause('abc', now)).toBeNull();
  expect(store.isMonitoringPaused(now)).toBe(false);
  for (const mins of [5, 10, 15, 20, 30]) {
    expect(store.startPause(mins, now)).toBe(now + mins * 60_000);
  }
});

test('pause expires and is cleared on read', () => {
  const now = 1_000_000;
  store.startPause(5, now);
  expect(store.isMonitoringPaused(now + 4 * 60_000)).toBe(true);
  expect(store.isMonitoringPaused(now + 5 * 60_000)).toBe(false);
  expect(lastInstance._data.pausedUntil).toBeNull();
});

test('a stored pause longer than 30 minutes is rejected', () => {
  const now = Date.now();
  lastInstance._data.pausedUntil = now + 2 * 60 * 60_000;
  expect(store.getPausedUntil(now)).toBeNull();
  expect(store.isMonitoringPaused(now)).toBe(false);
});

test('clearPause resumes monitoring immediately', () => {
  const now = Date.now();
  store.startPause(10, now);
  store.clearPause();
  expect(store.isMonitoringPaused(now)).toBe(false);
});

test('updateSettings cannot set a pause', () => {
  store.updateSettings({ pausedUntil: Date.now() + 10 * 60_000 });
  expect(store.isMonitoringPaused()).toBe(false);
});

test('pairing defaults are off, on port 45118, with no Android apps', () => {
  expect(store.getPairingLanEnabled()).toBe(false);
  expect(store.getPairingSecret()).toBe('');
  expect(store.getPairingLanPort()).toBe(45118);
  expect(store.getPairingLanPort()).not.toBe(store.getWebsiteServerPort());
  expect(store.getFlaggedAndroidApps()).toEqual([]);
  const all = store.getAllSettings();
  expect(all.pairingLanEnabled).toBe(false);
  expect(all.pairingLanPort).toBe(45118);
  expect(Array.isArray(all.flaggedAndroidApps)).toBe(true);
});

test('enabling LAN pairing generates a 32-hex secret', () => {
  store.setPairingLanEnabled(true);
  expect(store.getPairingLanEnabled()).toBe(true);
  expect(store.getPairingSecret()).toMatch(/^[0-9a-f]{32}$/);
});

test('regeneratePairingSecret replaces the previous 32-hex value', () => {
  store.setPairingLanEnabled(true);
  const first = store.getPairingSecret();
  const second = store.regeneratePairingSecret();
  expect(second).toMatch(/^[0-9a-f]{32}$/);
  expect(second).not.toBe(first);
  expect(store.getPairingSecret()).toBe(second);
  expect(store.getPairingLanEnabled()).toBe(true);
});

test('setPairingLanPort refuses the extension loopback port', () => {
  store.setPairingLanPort(store.getWebsiteServerPort());
  expect(store.getPairingLanPort()).toBe(45118);
  store.setPairingLanPort(46000);
  expect(store.getPairingLanPort()).toBe(46000);
});

test('flaggedAndroidApps keeps only package identities and dedupes', () => {
  store.setFlaggedAndroidApps([
    { displayName: 'YouTube', packageName: 'com.google.android.youtube' },
    { name: 'Safari', bundleId: 'com.apple.Safari' },
    { displayName: 'YouTube duplicate', packageName: 'com.google.android.youtube' },
    { displayName: '', packageName: 'com.reddit.frontpage' },
    { displayName: 'Bad', packageName: 'not a package' },
  ]);
  const apps = store.getFlaggedAndroidApps();
  expect(apps.length).toBe(2);
  expect(apps[0]).toEqual({
    displayName: 'YouTube',
    packageName: 'com.google.android.youtube',
  });
  expect(apps[1]).toEqual({
    displayName: 'com.reddit.frontpage',
    packageName: 'com.reddit.frontpage',
  });
  expect(JSON.stringify(apps)).not.toContain('bundleId');
  expect(JSON.stringify(apps)).not.toContain('com.apple.Safari');
});

test('flaggedAndroidApps accepts name as a displayName alias', () => {
  store.setFlaggedAndroidApps([
    { name: 'YouTube', packageName: 'com.google.android.youtube' },
  ]);
  expect(store.getFlaggedAndroidApps()).toEqual([
    { displayName: 'YouTube', packageName: 'com.google.android.youtube' },
  ]);
});

test('updateSettings persists pairing and Android app fields', () => {
  store.updateSettings({
    pairingLanEnabled: true,
    pairingLanPort: 46001,
    flaggedAndroidApps: [
      { displayName: 'TikTok', packageName: 'com.zhiliaoapp.musically' },
    ],
  });
  expect(store.getPairingLanEnabled()).toBe(true);
  expect(store.getPairingSecret()).toMatch(/^[0-9a-f]{32}$/);
  expect(store.getPairingLanPort()).toBe(46001);
  expect(store.getFlaggedAndroidApps()).toEqual([
    { displayName: 'TikTok', packageName: 'com.zhiliaoapp.musically' },
  ]);
});
