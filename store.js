const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Store = require('electron-store').default;
const { websiteServerPort } = require('./config');
const {
  defaultContentRules,
  normalizeContentRules,
} = require('./siren-guard-extension/content-match');

const RE_ENTRY_BLOCK_SEC = 5 * 60;
const ESCALATION_WINDOW_SEC = 15 * 60;
const MIN_WATCH_SEC = 10;
const PAUSE_OPTIONS_MIN = [5, 10, 15, 20, 30];
const MAX_PAUSE_MS = Math.max(...PAUSE_OPTIONS_MIN) * 60 * 1000;
const PAIRING_LAN_PORT_DEFAULT = 45118;
const PAIRING_SECRET_RE = /^[0-9a-f]{32}$/;

function defaultReminder() {
  return {
    mediaType: null,
    mediaPath: null,
    caption: '',
    minWatchSec: MIN_WATCH_SEC,
  };
}

function defaultSafeApp() {
  return {
    name: null,
    bundleId: null,
  };
}

function defaultExtensionGuardTrigger() {
  return {
    id: 'extension-guard',
    name: 'Extension-guard',
    enabled: false,
    graceSec: 90,
    browsers: [{ name: 'Google Chrome', bundleId: 'com.google.Chrome' }],
  };
}

function defaultTriggersArray() {
  return [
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
    {
      id: 'website-detection',
      name: 'Website-detection',
      enabled: false,
      delaySec: 10,
      targets: [],
      contentEnabled: false,
      content: defaultContentRules(),
    },
    defaultExtensionGuardTrigger(),
  ];
}

const store = new Store({
  defaults: {
    buttonPosition: { x: 100, y: 100 },
    launchAtLogin: false,
    startMinimized: false,
    cancelWindowSeconds: 2,
    buttonOpacity: 0.4,
    buttonColor: '#D9534F',
    triggers: defaultTriggersArray(),
    reminder: defaultReminder(),
    safeApp: defaultSafeApp(),
    confirmationPhrase: '',
    overrideLog: [],
    pausedUntil: null,
    pairingLanEnabled: false,
    pairingSecret: '',
    pairingLanPort: PAIRING_LAN_PORT_DEFAULT,
    flaggedAndroidApps: [],
  },
});

function getButtonPosition() {
  return store.get('buttonPosition');
}

function setButtonPosition(position) {
  store.set('buttonPosition', position);
}

function getLaunchAtLogin() {
  return store.get('launchAtLogin');
}

function setLaunchAtLogin(enabled) {
  store.set('launchAtLogin', enabled);
}

function getStartMinimized() {
  return store.get('startMinimized');
}

function setStartMinimized(enabled) {
  store.set('startMinimized', enabled);
}

function getCancelWindowSeconds() {
  return store.get('cancelWindowSeconds');
}

function setCancelWindowSeconds(seconds) {
  store.set('cancelWindowSeconds', seconds);
}

function getButtonOpacity() {
  return store.get('buttonOpacity');
}

function setButtonOpacity(opacity) {
  store.set('buttonOpacity', opacity);
}

function getButtonColor() {
  return store.get('buttonColor');
}

function setButtonColor(color) {
  store.set('buttonColor', color);
}

function getTriggerConfig() {
  return store.get('triggers');
}

function setTriggerConfig(config) {
  if (!Array.isArray(config)) {
    console.warn('siren-guard: setTriggerConfig expected array, ignoring');
    return;
  }
  store.set('triggers', config);
}

function getTriggerById(id) {
  const triggers = store.get('triggers');
  if (!Array.isArray(triggers)) {
    return undefined;
  }
  return triggers.find((t) => t.id === id);
}

function setTriggerById(id, partial) {
  const triggers = store.get('triggers');
  if (!Array.isArray(triggers)) {
    return;
  }
  const next = triggers.map((t) => (t.id === id ? { ...t, ...partial } : t));
  store.set('triggers', next);
}

function getIdleTrigger() {
  return getTriggerById('idle');
}

function setIdleTrigger(config) {
  setTriggerById('idle', config);
}

function getAppDetectionTrigger() {
  return getTriggerById('app-detection');
}

function setAppDetectionTrigger(config) {
  setTriggerById('app-detection', config);
}

function getFlaggedApps() {
  const trigger = getAppDetectionTrigger();
  return trigger?.flaggedApps ?? [];
}

function setFlaggedApps(apps) {
  setTriggerById('app-detection', { flaggedApps: apps });
}

function getWebsiteDetectionTrigger() {
  return getTriggerById('website-detection');
}

function setWebsiteDetectionTrigger(config) {
  setTriggerById('website-detection', config);
}

function getWebsiteTargets() {
  const trigger = getWebsiteDetectionTrigger();
  return trigger?.targets ?? [];
}

function setWebsiteTargets(targets) {
  setTriggerById('website-detection', { targets });
}

// Content rules for the page-content trigger, or null when it is off.
function getWebsiteContentRules() {
  const trigger = getWebsiteDetectionTrigger();
  if (!trigger || !trigger.enabled || !trigger.contentEnabled) {
    return null;
  }
  return normalizeContentRules(trigger.content);
}

function getExtensionGuardTrigger() {
  return getTriggerById('extension-guard');
}

function getWebsiteServerPort() {
  const port = Number(websiteServerPort);
  return Number.isFinite(port) && port > 0 ? port : null;
}

function getReminder() {
  const reminder = store.get('reminder');
  if (!reminder || typeof reminder !== 'object') {
    return defaultReminder();
  }
  return { ...defaultReminder(), ...reminder };
}

function setReminder(reminder) {
  if (!reminder || typeof reminder !== 'object') {
    return;
  }
  store.set('reminder', { ...getReminder(), ...reminder });
}

function getSafeApp() {
  const safeApp = store.get('safeApp');
  if (!safeApp || typeof safeApp !== 'object') {
    return defaultSafeApp();
  }
  return { ...defaultSafeApp(), ...safeApp };
}

function setSafeApp(safeApp) {
  if (!safeApp || typeof safeApp !== 'object') {
    return;
  }
  store.set('safeApp', { ...getSafeApp(), ...safeApp });
}

function getConfirmationPhrase() {
  const phrase = store.get('confirmationPhrase');
  return typeof phrase === 'string' ? phrase : '';
}

function setConfirmationPhrase(phrase) {
  store.set('confirmationPhrase', typeof phrase === 'string' ? phrase : '');
}

function generatePairingSecret() {
  return crypto.randomBytes(16).toString('hex');
}

function getPairingLanEnabled() {
  return Boolean(store.get('pairingLanEnabled'));
}

function ensurePairingSecret() {
  const current = store.get('pairingSecret');
  if (typeof current === 'string' && PAIRING_SECRET_RE.test(current)) {
    return current;
  }
  const next = generatePairingSecret();
  store.set('pairingSecret', next);
  return next;
}

function setPairingLanEnabled(enabled) {
  store.set('pairingLanEnabled', Boolean(enabled));
  if (enabled) {
    ensurePairingSecret();
  }
}

function getPairingSecret() {
  const value = store.get('pairingSecret');
  return typeof value === 'string' && PAIRING_SECRET_RE.test(value) ? value : '';
}

function setPairingSecret(value) {
  if (typeof value !== 'string' || !PAIRING_SECRET_RE.test(value)) {
    return;
  }
  store.set('pairingSecret', value);
}

function regeneratePairingSecret() {
  const next = generatePairingSecret();
  store.set('pairingSecret', next);
  return next;
}

function getPairingLanPort() {
  const port = Number(store.get('pairingLanPort'));
  const websitePort = getWebsiteServerPort();
  // The LAN listen must never collide with the extension loopback port, even
  // if someone moved the loopback server onto the default pairing port.
  const fallback =
    websitePort === PAIRING_LAN_PORT_DEFAULT
      ? PAIRING_LAN_PORT_DEFAULT + 1
      : PAIRING_LAN_PORT_DEFAULT;
  if (
    !Number.isInteger(port) ||
    port <= 0 ||
    port > 65535 ||
    port === websitePort
  ) {
    return fallback;
  }
  return port;
}

function setPairingLanPort(value) {
  const port = Number(value);
  const websitePort = getWebsiteServerPort();
  if (
    !Number.isInteger(port) ||
    port <= 0 ||
    port > 65535 ||
    port === websitePort
  ) {
    return;
  }
  store.set('pairingLanPort', port);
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
    if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/.test(packageName)) {
      continue;
    }
    seen.add(packageName);
    const displayName =
      typeof entry.displayName === 'string'
        ? entry.displayName.trim()
        : typeof entry.name === 'string'
          ? entry.name.trim()
          : '';
    result.push({
      displayName: displayName || packageName,
      packageName,
    });
  }
  return result;
}

function getFlaggedAndroidApps() {
  return normalizeAndroidApps(store.get('flaggedAndroidApps'));
}

function setFlaggedAndroidApps(apps) {
  store.set('flaggedAndroidApps', normalizeAndroidApps(apps));
}

function getOverrideLog() {
  const log = store.get('overrideLog');
  return Array.isArray(log) ? log : [];
}

function getPausedUntil(now = Date.now()) {
  const value = store.get('pausedUntil');
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  // Expired, or further out than any allowed pause (hand-edited config): drop it.
  if (value <= now || value - now > MAX_PAUSE_MS) {
    store.set('pausedUntil', null);
    return null;
  }
  return value;
}

function isMonitoringPaused(now = Date.now()) {
  return getPausedUntil(now) !== null;
}

function startPause(minutes, now = Date.now()) {
  const mins = Number(minutes);
  if (!PAUSE_OPTIONS_MIN.includes(mins)) {
    return null;
  }
  const until = now + mins * 60 * 1000;
  store.set('pausedUntil', until);
  return until;
}

function clearPause() {
  store.set('pausedUntil', null);
}

function appendOverrideLog(entry) {
  if (!entry || typeof entry !== 'object' || !entry.kind) {
    return;
  }
  const next = [
    ...getOverrideLog(),
    {
      timestamp: entry.timestamp ?? Date.now(),
      kind: entry.kind,
    },
  ];
  store.set('overrideLog', next);
}

function getReminderMediaDir(userDataPath) {
  const base =
    userDataPath ?? require('electron').app.getPath('userData');
  return path.join(base, 'reminder-media');
}

function ensureReminderMediaDir(userDataPath) {
  const dir = getReminderMediaDir(userDataPath);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getAllSettings() {
  return {
    buttonPosition: getButtonPosition(),
    launchAtLogin: getLaunchAtLogin(),
    startMinimized: getStartMinimized(),
    cancelWindowSeconds: getCancelWindowSeconds(),
    buttonOpacity: getButtonOpacity(),
    buttonColor: getButtonColor(),
    websiteServerPort: getWebsiteServerPort(),
    triggers: getTriggerConfig(),
    reminder: getReminder(),
    safeApp: getSafeApp(),
    confirmationPhrase: getConfirmationPhrase(),
    overrideLog: getOverrideLog(),
    pausedUntil: getPausedUntil(),
    pairingLanEnabled: getPairingLanEnabled(),
    pairingSecret: getPairingSecret(),
    pairingLanPort: getPairingLanPort(),
    flaggedAndroidApps: getFlaggedAndroidApps(),
  };
}

function updateSettings(partial) {
  if (!partial || typeof partial !== 'object') {
    return;
  }

  if (partial.buttonPosition !== undefined) {
    setButtonPosition(partial.buttonPosition);
  }
  if (partial.launchAtLogin !== undefined) {
    setLaunchAtLogin(partial.launchAtLogin);
  }
  if (partial.startMinimized !== undefined) {
    setStartMinimized(partial.startMinimized);
  }
  if (partial.cancelWindowSeconds !== undefined) {
    setCancelWindowSeconds(partial.cancelWindowSeconds);
  }
  if (partial.buttonOpacity !== undefined) {
    setButtonOpacity(partial.buttonOpacity);
  }
  if (partial.buttonColor !== undefined) {
    setButtonColor(partial.buttonColor);
  }
  if (partial.triggers !== undefined && Array.isArray(partial.triggers)) {
    const current = getTriggerConfig();
    if (!Array.isArray(current)) {
      setTriggerConfig(partial.triggers);
      return;
    }

    const merged = current.map((entry) => {
      const update = partial.triggers.find((t) => t.id === entry.id);
      return update ? { ...entry, ...update } : entry;
    });

    partial.triggers.forEach((t) => {
      if (t.id && !merged.some((m) => m.id === t.id)) {
        merged.push(t);
      }
    });

    setTriggerConfig(merged);
  }
  if (partial.reminder !== undefined) {
    setReminder(partial.reminder);
  }
  if (partial.safeApp !== undefined) {
    setSafeApp(partial.safeApp);
  }
  if (partial.confirmationPhrase !== undefined) {
    setConfirmationPhrase(partial.confirmationPhrase);
  }
  if (partial.overrideLog !== undefined && Array.isArray(partial.overrideLog)) {
    store.set('overrideLog', partial.overrideLog);
  }
  if (partial.pairingLanEnabled !== undefined) {
    setPairingLanEnabled(partial.pairingLanEnabled);
  }
  if (partial.pairingLanPort !== undefined) {
    setPairingLanPort(partial.pairingLanPort);
  }
  if (partial.flaggedAndroidApps !== undefined) {
    setFlaggedAndroidApps(partial.flaggedAndroidApps);
  }
}

function resetSettings() {
  store.clear();
}

function getStorePath() {
  return store.path;
}

function migrateTriggersSchema() {
  const current = store.get('triggers');

  if (Array.isArray(current)) {
    const next = [...current];
    if (!next.some((t) => t.id === 'website-detection')) {
      next.push({
        id: 'website-detection',
        name: 'Website-detection',
        enabled: false,
        delaySec: 10,
        targets: [],
        contentEnabled: false,
        content: defaultContentRules(),
      });
    }
    const website = next.find((t) => t.id === 'website-detection');
    const contentMissing =
      typeof website.contentEnabled !== 'boolean' ||
      !website.content ||
      typeof website.content !== 'object';
    if (contentMissing) {
      next[next.indexOf(website)] = {
        ...website,
        contentEnabled: Boolean(website.contentEnabled),
        content: normalizeContentRules(website.content),
      };
    }
    if (!next.some((t) => t.id === 'extension-guard')) {
      next.push(defaultExtensionGuardTrigger());
    }
    if (next.length !== current.length || contentMissing) {
      store.set('triggers', next);
    }
    return;
  }

  let next;
  if (current && typeof current === 'object') {
    if (!current.idle && !current.appDetection) {
      console.warn('siren-guard: unrecognized triggers shape, resetting to defaults');
      next = defaultTriggersArray();
    } else {
      const idle = current.idle || {};
      const appDetection = current.appDetection || {};
      next = [
        {
          id: 'idle',
          name: 'Idle-timer',
          enabled: !!idle.enabled,
          thresholdSec: Number(idle.thresholdSec) || 300,
        },
        {
          id: 'app-detection',
          name: 'App-detection',
          enabled: !!appDetection.enabled,
          delaySec: Number(appDetection.delaySec) || 10,
          flaggedApps: Array.isArray(appDetection.flaggedApps)
            ? appDetection.flaggedApps
            : [],
        },
      ];
    }
  } else {
    console.warn('siren-guard: unrecognized triggers shape, resetting to defaults');
    next = defaultTriggersArray();
  }

  store.set('triggers', next);
}

module.exports = {
  RE_ENTRY_BLOCK_SEC,
  ESCALATION_WINDOW_SEC,
  MIN_WATCH_SEC,
  PAUSE_OPTIONS_MIN,
  MAX_PAUSE_MS,
  PAIRING_LAN_PORT_DEFAULT,
  generatePairingSecret,
  getPairingLanEnabled,
  setPairingLanEnabled,
  ensurePairingSecret,
  getPairingSecret,
  setPairingSecret,
  regeneratePairingSecret,
  getPairingLanPort,
  setPairingLanPort,
  getFlaggedAndroidApps,
  setFlaggedAndroidApps,
  getPausedUntil,
  isMonitoringPaused,
  startPause,
  clearPause,
  defaultReminder,
  defaultSafeApp,
  defaultExtensionGuardTrigger,
  getExtensionGuardTrigger,
  getButtonPosition,
  setButtonPosition,
  getLaunchAtLogin,
  setLaunchAtLogin,
  getStartMinimized,
  setStartMinimized,
  getCancelWindowSeconds,
  setCancelWindowSeconds,
  getButtonOpacity,
  setButtonOpacity,
  getButtonColor,
  setButtonColor,
  getTriggerConfig,
  setTriggerConfig,
  getTriggerById,
  setTriggerById,
  getIdleTrigger,
  setIdleTrigger,
  getAppDetectionTrigger,
  setAppDetectionTrigger,
  getFlaggedApps,
  setFlaggedApps,
  getWebsiteDetectionTrigger,
  setWebsiteDetectionTrigger,
  getWebsiteTargets,
  setWebsiteTargets,
  getWebsiteContentRules,
  getWebsiteServerPort,
  getReminder,
  setReminder,
  getSafeApp,
  setSafeApp,
  getConfirmationPhrase,
  setConfirmationPhrase,
  getOverrideLog,
  appendOverrideLog,
  getReminderMediaDir,
  ensureReminderMediaDir,
  migrateTriggersSchema,
  getAllSettings,
  updateSettings,
  resetSettings,
  getStorePath,
  defaultTriggersArray,
};
