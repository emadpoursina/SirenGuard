const { exec, execFile } = require('child_process');
const {
  getCancelWindowSeconds,
  getReminder,
  getReminderMediaDir,
  ESCALATION_WINDOW_SEC,
  MIN_WATCH_SEC,
} = require('./store');
const reminderOverlay = require('./reminder-overlay');
const { executeAppConsequence, quitApp } = require('./app-consequence-action');
const { executeWebsiteConsequence } = require('./website-consequence-action');
const { executeIdleConsequence } = require('./idle-consequence-action');

const DEFAULT_CANCEL_WINDOW_MS = 2000;
const ARMED_EVENT = 'armed-state';
const LOGIN_FRAMEWORK =
  '/System/Library/PrivateFrameworks/login.framework/login';
const PYTHON_LOCK =
  "import ctypes; ctypes.CDLL('" +
  LOGIN_FRAMEWORK +
  "').SACLockScreenImmediate()";
const KEYSTROKE_LOCK =
  'osascript -e \'tell application "System Events" to keystroke "q" using {control down, command down}\'';
const SAVER_LOCK = 'open -a ScreenSaverEngine';

let target = null;
let timer = null;
let phase = 'idle';
let currentTriggerKind = 'manual';
let currentContext = null;
let escalated = false;
let cancelSuppressed = false;
let runToken = 0;
const fallTimestamps = {};

function emitArmed(armed) {
  if (target && !target.isDestroyed()) {
    target.send(ARMED_EVENT, { armed });
  }
}

function clearTimer() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}

function runLock(execFileFn = execFile, execFn = exec) {
  // ScreenSaverEngine is a saver, not a lock — mouse movement dismisses it
  // unless "Require password immediately" is on. SACLockScreenImmediate is
  // the loginwindow lock (same as Control-Command-Q) and still exists on
  // macOS 26 after CGSession was removed.
  execFileFn('/usr/bin/python3', ['-c', PYTHON_LOCK], (pyErr) => {
    if (!pyErr) {
      return;
    }
    execFn(KEYSTROKE_LOCK, (osaErr) => {
      if (!osaErr) {
        return;
      }
      execFn(SAVER_LOCK, (err) => {
        if (err) {
          console.error('siren-guard: lock failed', err.message);
        }
      });
    });
  });
}

function lockScreen() {
  runLock();
}

function getCancelWindowMs() {
  const seconds = Number(getCancelWindowSeconds());
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return DEFAULT_CANCEL_WINDOW_MS;
  }
  return seconds * 1000;
}

function checkEscalation(triggerKind) {
  const last = fallTimestamps[triggerKind];
  if (!last) {
    return false;
  }
  return Date.now() - last < ESCALATION_WINDOW_SEC * 1000;
}

function recordFall(triggerKind) {
  fallTimestamps[triggerKind] = Date.now();
}

function buildReminderPayload() {
  const reminder = getReminder();
  return {
    mediaType: reminder.mediaType,
    mediaPath: reminder.mediaPath,
    caption: reminder.caption || '',
    minWatchSec: reminder.minWatchSec || MIN_WATCH_SEC,
    mediaDir: getReminderMediaDir(),
  };
}

async function runConsequence(triggerKind, context) {
  if (triggerKind === 'app') {
    await executeAppConsequence(context?.app);
    return;
  }
  if (triggerKind === 'website') {
    await executeWebsiteConsequence(context?.hostname, context?.target, {
      browser: context?.browser,
    });
    return;
  }
  if (triggerKind === 'extension-guard') {
    // Quit only: no re-entry block, so the user can reopen the browser and
    // turn the extension back on.
    await quitApp(context?.app);
    return;
  }
  if (triggerKind === 'idle') {
    await executeIdleConsequence();
    return;
  }
}

function finishFlow() {
  clearTimer();
  phase = 'idle';
  currentContext = null;
  currentTriggerKind = 'manual';
  escalated = false;
  cancelSuppressed = false;
  emitArmed(false);
}

async function startAutomaticPipeline(token) {
  if (token !== runToken || phase !== 'cancel-window') {
    return;
  }

  const triggerKind = currentTriggerKind;
  const context = currentContext;

  phase = 'action';
  const consequencePromise = runConsequence(triggerKind, context).catch(
    (err) => {
      console.error('siren-guard: consequence action failed', err.message);
    },
  );

  phase = 'reminder';
  try {
    await reminderOverlay.show(buildReminderPayload());
  } catch (err) {
    console.error('siren-guard: reminder overlay failed', err.message);
  }

  if (token !== runToken) {
    return;
  }

  await consequencePromise;

  if (token !== runToken) {
    return;
  }

  module.exports.lockScreen();
  finishFlow();
}

function arm(options = {}) {
  const triggerKind = options.triggerKind || 'manual';
  const suppressCancel = Boolean(options.suppressCancel);
  const context = options.context || null;
  const token = ++runToken;

  clearTimer();
  phase = 'cancel-window';
  currentTriggerKind = triggerKind;
  currentContext = context;
  cancelSuppressed = suppressCancel;
  escalated = checkEscalation(triggerKind);

  recordFall(triggerKind);

  emitArmed(true);

  const skipCancelWindow = suppressCancel || escalated;
  if (skipCancelWindow) {
    cancelSuppressed = true;
    startAutomaticPipeline(token);
    return;
  }

  timer = setTimeout(() => {
    if (token !== runToken) {
      return;
    }
    timer = null;
    startAutomaticPipeline(token);
  }, getCancelWindowMs());
}

function cancel() {
  if (
    cancelSuppressed ||
    escalated ||
    phase === 'reminder' ||
    phase === 'action'
  ) {
    return;
  }
  if (phase !== 'cancel-window') {
    return;
  }
  runToken += 1;
  finishFlow();
}

function isArmed() {
  return phase !== 'idle';
}

function attach(webContents) {
  target = webContents;
}

function resetEscalationForTests() {
  Object.keys(fallTimestamps).forEach((key) => {
    delete fallTimestamps[key];
  });
}

module.exports = {
  attach,
  arm,
  cancel,
  isArmed,
  lockScreen,
  runLock,
  resetEscalationForTests,
};
