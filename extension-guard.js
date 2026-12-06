// Extension guard: a browser extension cannot stop the user from disabling it,
// so the app enforces it instead. The extension sends a heartbeat; if a guarded
// browser is running and no heartbeat has arrived within the grace period, the
// browser is treated as unprotected and goes through the lock pipeline (which
// ends by quitting that browser).
const { exec: defaultExec } = require('child_process');

const TICK_MS = 10 * 1000;
const MIN_GRACE_SEC = 45;
const MAX_GRACE_SEC = 300;
const DEFAULT_GRACE_SEC = 90;
// If our own timer was late by this much, the Mac was asleep (or the app was
// stalled); heartbeats could not have arrived, so restart the grace period.
const SLEEP_GAP_MS = 60 * 1000;

function escapeAppleScriptString(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function defaultIsBrowserRunning(bundleId) {
  if (!bundleId) {
    return Promise.resolve(false);
  }
  const script = `tell application "System Events" to exists (processes where bundle identifier is "${escapeAppleScriptString(bundleId)}")`;
  return new Promise((resolve) => {
    defaultExec(`osascript -e '${script}'`, (err, stdout) => {
      if (err) {
        resolve(false);
        return;
      }
      resolve(String(stdout).trim().toLowerCase() === 'true');
    });
  });
}

function createExtensionGuard(deps = {}) {
  const now = deps.now || (() => Date.now());
  const isBrowserRunning = deps.isBrowserRunning || defaultIsBrowserRunning;
  const getConfig =
    deps.getConfig || (() => require('./store').getExtensionGuardTrigger());
  const isPaused =
    deps.isPaused || (() => require('./store').isMonitoringPaused());
  const lock = deps.lockOrchestration || require('./lock-orchestration');

  let lastHeartbeat = null; // { at, incognitoAllowed, browser }
  let lastTickAt = null;
  // Per browser bundleId: when we first saw it running in this stretch.
  const runningSince = new Map();
  let weArmed = false;
  let interval = null;

  function graceMs(config) {
    const sec = Number(config?.graceSec);
    const safe = Number.isFinite(sec)
      ? Math.min(MAX_GRACE_SEC, Math.max(MIN_GRACE_SEC, sec))
      : DEFAULT_GRACE_SEC;
    return safe * 1000;
  }

  function recordHeartbeat(info = {}) {
    lastHeartbeat = {
      at: now(),
      incognitoAllowed: info.incognitoAllowed !== false,
      browser: typeof info.browser === 'string' ? info.browser : null,
    };
  }

  function restartGrace() {
    const t = now();
    for (const key of runningSince.keys()) {
      runningSince.set(key, t);
    }
  }

  function disarm() {
    if (weArmed) {
      lock.cancel();
      weArmed = false;
    }
  }

  function heartbeatProtects(config) {
    if (!lastHeartbeat) {
      return false;
    }
    if (!lastHeartbeat.incognitoAllowed) {
      // Extension is on but incognito windows are unmonitored.
      return false;
    }
    return now() - lastHeartbeat.at <= graceMs(config);
  }

  async function tick() {
    const t = now();
    if (lastTickAt !== null && t - lastTickAt > SLEEP_GAP_MS) {
      restartGrace();
    }
    lastTickAt = t;
    if (weArmed && !lock.isArmed()) {
      weArmed = false;
    }

    const config = getConfig();
    if (!config || !config.enabled || isPaused()) {
      runningSince.clear();
      disarm();
      return;
    }

    const browsers = Array.isArray(config.browsers) ? config.browsers : [];
    for (const browser of browsers) {
      if (!browser?.bundleId) continue;
      const running = await isBrowserRunning(browser.bundleId);
      if (!running) {
        runningSince.delete(browser.bundleId);
        continue;
      }
      if (!runningSince.has(browser.bundleId)) {
        runningSince.set(browser.bundleId, now());
      }
      const since = runningSince.get(browser.bundleId);
      // Grace period after the browser starts, before we expect a heartbeat.
      if (now() - since < graceMs(config)) {
        continue;
      }
      if (heartbeatProtects(config)) {
        continue;
      }
      if (!weArmed && !lock.isArmed()) {
        lock.arm({
          triggerKind: 'extension-guard',
          context: { app: { name: browser.name, bundleId: browser.bundleId } },
        });
        weArmed = true;
        // Next stretch starts fresh once the browser has been quit.
        runningSince.delete(browser.bundleId);
      }
      return;
    }
  }

  function getStatus() {
    return {
      lastHeartbeatAt: lastHeartbeat?.at ?? null,
      incognitoAllowed: lastHeartbeat ? lastHeartbeat.incognitoAllowed : null,
      browser: lastHeartbeat?.browser ?? null,
    };
  }

  function onPauseEnded() {
    // Give the extension a fresh window to check in after a pause.
    restartGrace();
  }

  function onSystemResume() {
    restartGrace();
  }

  function start() {
    if (interval) return;
    lastTickAt = now();
    interval = setInterval(() => {
      tick().catch((err) => {
        console.error('siren-guard: extension guard tick failed', err.message);
      });
    }, TICK_MS);
  }

  function stop() {
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
    runningSince.clear();
    weArmed = false;
  }

  return {
    start,
    stop,
    tick,
    recordHeartbeat,
    getStatus,
    onPauseEnded,
    onSystemResume,
  };
}

let defaultGuard = null;
function getDefaultGuard() {
  if (!defaultGuard) {
    defaultGuard = createExtensionGuard();
  }
  return defaultGuard;
}

module.exports = {
  createExtensionGuard,
  MIN_GRACE_SEC,
  DEFAULT_GRACE_SEC,
  start: () => getDefaultGuard().start(),
  stop: () => getDefaultGuard().stop(),
  recordHeartbeat: (info) => getDefaultGuard().recordHeartbeat(info),
  getStatus: () => getDefaultGuard().getStatus(),
  onPauseEnded: () => getDefaultGuard().onPauseEnded(),
  onSystemResume: () => getDefaultGuard().onSystemResume(),
};
