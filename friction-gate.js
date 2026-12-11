const path = require('path');
const { BrowserWindow, ipcMain } = require('electron');
const {
  getConfirmationPhrase,
  appendOverrideLog,
} = require('./store');

const FRICTION_COUNTDOWN_SEC = 30;

function countdownSecForAction(kind, payload = {}) {
  if (kind !== 'pause-monitoring') {
    return FRICTION_COUNTDOWN_SEC;
  }
  const minutes = Number(payload.minutes);
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return FRICTION_COUNTDOWN_SEC;
  }
  // One wait-second per pause-minute, never longer than the full 30s gate.
  return Math.min(FRICTION_COUNTDOWN_SEC, Math.max(1, Math.round(minutes)));
}

function describeAction(kind, payload = {}) {
  switch (kind) {
    case 'quit':
      return 'Quit Siren Guard';
    case 'disable-trigger':
      return payload.field === 'contentEnabled'
        ? 'Turn off page-content scanning'
        : 'Turn off a trigger';
    case 'pause-monitoring':
      return `Pause monitoring for ${Number(payload.minutes) || '?'} minutes`;
    case 'disable-launch-at-login':
      return 'Stop launching Siren Guard at login';
    default:
      return 'Confirm this action';
  }
}

let frictionWindow = null;
let pendingAction = null;
let ipcRegistered = false;

function closeFrictionWindow() {
  if (frictionWindow && !frictionWindow.isDestroyed()) {
    frictionWindow.close();
  }
  frictionWindow = null;
}

function showFrictionWindow(action) {
  closeFrictionWindow();

  const win = new BrowserWindow({
    width: 420,
    height: 320,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    frame: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'friction-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  frictionWindow = win;

  win.loadFile(path.join(__dirname, 'renderer', 'friction.html'));
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) {
      win.show();
      win.webContents.send('friction:init', {
        kind: action.kind,
        title: describeAction(action.kind, action.payload),
        countdownSec: countdownSecForAction(action.kind, action.payload),
        phraseRequired: Boolean(getConfirmationPhrase()),
        confirmationPhrase: getConfirmationPhrase(),
      });
    }
  });

  win.on('closed', () => {
    // A newer request may already own the gate; only clean up our own.
    if (frictionWindow !== win) {
      return;
    }
    frictionWindow = null;
    if (pendingAction && pendingAction.resolve) {
      const resolve = pendingAction.resolve;
      pendingAction = null;
      resolve(false);
    }
  });
}

function registerFrictionIpc(executeAction) {
  if (ipcRegistered) {
    return;
  }
  ipcRegistered = true;

  ipcMain.handle('friction:confirm', async (_event, payload) => {
    if (!pendingAction) {
      return { ok: false, error: 'no pending action' };
    }

    const phrase = getConfirmationPhrase();
    if (!phrase) {
      return { ok: false, error: 'phrase not configured' };
    }
    if (payload?.phrase !== phrase) {
      return { ok: false, error: 'phrase mismatch' };
    }

    const action = pendingAction;
    pendingAction = null;
    closeFrictionWindow();

    appendOverrideLog({
      kind: action.kind,
      timestamp: Date.now(),
    });

    await executeAction(action);
    if (action.resolve) {
      action.resolve(true);
    }
    return { ok: true };
  });

  ipcMain.handle('friction:cancel', () => {
    if (pendingAction && pendingAction.resolve) {
      pendingAction.resolve(false);
    }
    pendingAction = null;
    closeFrictionWindow();
    return { ok: true };
  });
}

function requestFriction(kind, payload = {}) {
  // A new request replaces any open gate; the old one resolves as cancelled.
  if (pendingAction && pendingAction.resolve) {
    const previous = pendingAction.resolve;
    pendingAction = null;
    previous(false);
  }
  return new Promise((resolve) => {
    pendingAction = { kind, payload, resolve };
    showFrictionWindow({ kind, payload });
  });
}

async function executeFrictionAction(action, helpers = {}) {
  if (action.kind === 'quit') {
    const { app } = require('electron');
    const { allowQuit } = require('./quit-guard');
    allowQuit();
    app.quit();
    return;
  }
  if (action.kind === 'pause-monitoring') {
    const until = helpers.startPause?.(action.payload?.minutes);
    if (until) {
      helpers.onPauseStarted?.(until);
    }
    return;
  }
  if (action.kind === 'disable-launch-at-login') {
    helpers.disableLaunchAtLogin?.();
    return;
  }
  if (action.kind === 'disable-trigger') {
    const triggerId = action.payload?.triggerId;
    // Only these switches may be turned off through the gate.
    const field = action.payload?.field === 'contentEnabled' ? 'contentEnabled' : 'enabled';
    if (triggerId && helpers.setTriggerById) {
      helpers.setTriggerById(triggerId, { [field]: false });
      helpers.broadcastSettingsChanged?.();
    }
  }
}

module.exports = {
  registerFrictionIpc,
  requestFriction,
  executeFrictionAction,
  FRICTION_COUNTDOWN_SEC,
  countdownSecForAction,
  describeAction,
};
