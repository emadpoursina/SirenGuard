import { test, expect, mock, beforeEach, afterEach } from 'bun:test';

const overlayShows = [];
const consequences = [];
let overlayGate = null;
const storePath = require.resolve('../store.js');
const lockPath = require.resolve('../lock-orchestration.js');

function createStoreMock() {
  return {
    getCancelWindowSeconds: () => 0.01,
    getReminder: () => ({
      mediaType: null,
      mediaPath: null,
      caption: 'Focus',
      minWatchSec: 1,
    }),
    getReminderMediaDir: () => '/tmp/reminder-media',
    ESCALATION_WINDOW_SEC: 900,
    MIN_WATCH_SEC: 10,
  };
}

let lock;
let lockCount = 0;

beforeEach(async () => {
  mock.restore();
  mock.module('../reminder-overlay.js', () => ({
    show: async (payload) => {
      overlayShows.push(payload);
      if (overlayGate) {
        await overlayGate;
      }
    },
  }));
  mock.module('../app-consequence-action.js', () => ({
    executeAppConsequence: async (app) => {
      consequences.push({ kind: 'app', app });
    },
    quitApp: async (app) => {
      consequences.push({ kind: 'quit', app });
    },
  }));
  mock.module('../website-consequence-action.js', () => ({
    executeWebsiteConsequence: async (hostname, target, deps) => {
      const entry = { kind: 'website', hostname };
      if (target !== undefined) {
        entry.target = target;
      }
      if (deps?.browser) {
        entry.browser = deps.browser;
      }
      consequences.push(entry);
    },
  }));
  mock.module('../idle-consequence-action.js', () => ({
    executeIdleConsequence: async () => {
      consequences.push({ kind: 'idle' });
    },
  }));
  mock.module('child_process', () => ({
    exec: (_cmd, cb) => cb(null),
    execFile: (_file, _args, cb) => cb(null),
  }));

  overlayShows.length = 0;
  consequences.length = 0;
  overlayGate = null;
  lockCount = 0;
  delete require.cache[lockPath];
  require.cache[storePath] = {
    id: storePath,
    filename: storePath,
    loaded: true,
    exports: createStoreMock(),
  };
  lock = require('../lock-orchestration.js');
  lock.lockScreen = () => {
    lockCount += 1;
  };
  lock.cancel();
  lock.resetEscalationForTests();
});

afterEach(() => {
  delete require.cache[storePath];
});

test('manual arm shows reminder then locks screen', async () => {
  lock.arm({ triggerKind: 'manual' });
  expect(lock.isArmed()).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(overlayShows.length).toBe(1);
  expect(lockCount).toBe(1);
  expect(lock.isArmed()).toBe(false);
});

test('automatic arm shows reminder then completes pipeline', async () => {
  lock.arm({
    triggerKind: 'website',
    context: { hostname: 'example.com' },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(overlayShows.length).toBe(1);
  expect(consequences[0]).toEqual({ kind: 'website', hostname: 'example.com' });
  expect(lockCount).toBe(1);
  expect(lock.isArmed()).toBe(false);
});

test('website consequence receives the matched path target', async () => {
  lock.arm({
    triggerKind: 'website',
    context: { hostname: 'youtube.com', target: 'youtube.com/shorts' },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(consequences[0]).toEqual({
    kind: 'website',
    hostname: 'youtube.com',
    target: 'youtube.com/shorts',
  });
  expect(lock.isArmed()).toBe(false);
});

test('website consequence receives the browser reported by the extension', async () => {
  lock.arm({
    triggerKind: 'website',
    context: { hostname: 'youtube.com', browser: 'Brave' },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(consequences[0].browser).toBe('Brave');
});

test('escalated automatic arm skips cancel window but still shows reminder', async () => {
  lock.arm({ triggerKind: 'website', context: { hostname: 'a.com' } });
  await new Promise((resolve) => setTimeout(resolve, 20));
  consequences.length = 0;
  overlayShows.length = 0;

  lock.arm({ triggerKind: 'website', context: { hostname: 'b.com' } });
  await new Promise((resolve) => setTimeout(resolve, 5));
  expect(overlayShows.length).toBe(1);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(consequences[0]).toEqual({ kind: 'website', hostname: 'b.com' });
  expect(lock.isArmed()).toBe(false);
});

test('cancel works during automatic cancel window', async () => {
  lock.arm({ triggerKind: 'website', context: { hostname: 'example.com' } });
  expect(lock.isArmed()).toBe(true);
  lock.cancel();
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(overlayShows.length).toBe(0);
  expect(consequences.length).toBe(0);
  expect(lockCount).toBe(0);
});

test('manual arm stays armed until cancel before timeout elapses', () => {
  lock.arm({ triggerKind: 'manual' });
  expect(lock.isArmed()).toBe(true);
  lock.cancel();
});

test('suppressCancel on automatic trigger completes pipeline', async () => {
  lock.arm({ triggerKind: 'website', suppressCancel: true, context: { hostname: 'x.com' } });
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(lock.isArmed()).toBe(false);
  expect(overlayShows.length).toBe(1);
  expect(consequences[0]).toEqual({ kind: 'website', hostname: 'x.com' });
  expect(lockCount).toBe(1);
});


test('consequence runs before reminder continue', async () => {
  let releaseOverlay;
  overlayGate = new Promise((resolve) => {
    releaseOverlay = resolve;
  });

  lock.arm({
    triggerKind: 'website',
    suppressCancel: true,
    context: { hostname: 'x.com' },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(consequences[0]).toEqual({ kind: 'website', hostname: 'x.com' });
  expect(overlayShows.length).toBe(1);
  expect(lockCount).toBe(0);
  expect(lock.isArmed()).toBe(true);

  releaseOverlay();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(lockCount).toBe(1);
  expect(lock.isArmed()).toBe(false);
});

test('extension-guard arm quits the browser without a re-entry block', async () => {
  const browser = { name: 'Google Chrome', bundleId: 'com.google.Chrome' };
  lock.arm({ triggerKind: 'extension-guard', context: { app: browser } });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(overlayShows.length).toBe(1);
  expect(consequences).toEqual([{ kind: 'quit', app: browser }]);
  expect(lockCount).toBe(1);
  expect(lock.isArmed()).toBe(false);
});

test('runLock uses SACLockScreenImmediate instead of the screensaver', () => {
  const calls = [];
  lock.runLock(
    (file, args, cb) => {
      calls.push({ type: 'execFile', file, args });
      cb(null);
    },
    (cmd, cb) => {
      calls.push({ type: 'exec', cmd });
      cb(null);
    },
  );
  expect(calls).toEqual([
    {
      type: 'execFile',
      file: '/usr/bin/python3',
      args: [
        '-c',
        "import ctypes; ctypes.CDLL('/System/Library/PrivateFrameworks/login.framework/login').SACLockScreenImmediate()",
      ],
    },
  ]);
});
