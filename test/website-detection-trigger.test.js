import { test, expect, mock, beforeEach, afterEach } from 'bun:test';

const lockCalls = { arm: 0, cancel: 0, armed: false, suppress: false, context: null };

let websiteTriggerConfig = {
  enabled: true,
  delaySec: 0.05,
  targets: ['example.com'],
};

let trigger;
let paused = false;

function applyMocks() {
  mock.module('../lock-orchestration.js', () => ({
    arm: (opts) => {
      lockCalls.arm += 1;
      lockCalls.suppress = Boolean(opts?.suppressCancel);
      lockCalls.context = opts?.context || null;
      lockCalls.armed = true;
    },
    cancel: () => {
      lockCalls.cancel += 1;
      lockCalls.armed = false;
    },
    isArmed: () => lockCalls.armed,
  }));

  mock.module('../store.js', () => ({
    getWebsiteDetectionTrigger: () => websiteTriggerConfig,
    isMonitoringPaused: () => paused,
    RE_ENTRY_BLOCK_SEC: 300,
  }));
}

async function loadTrigger() {
  const triggerPath = require.resolve('../website-detection-trigger.js');
  delete require.cache[triggerPath];
  return import('../website-detection-trigger.js');
}

beforeEach(async () => {
  mock.restore();
  applyMocks();
  lockCalls.arm = 0;
  lockCalls.cancel = 0;
  lockCalls.armed = false;
  lockCalls.suppress = false;
  lockCalls.context = null;
  paused = false;
  websiteTriggerConfig = {
    enabled: true,
    delaySec: 0.05,
    targets: ['example.com'],
  };
  trigger = await loadTrigger();
});

afterEach(() => {
  trigger?.stop();
  mock.restore();
});

test('onSiteMatch arms after delaySec when enabled', async () => {
  trigger.onSiteMatch('example.com', 'https://example.com');
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(lockCalls.arm).toBe(1);
  expect(lockCalls.cancel).toBe(0);
});

test('onSiteLeave cancels when this trigger armed', async () => {
  trigger.onSiteMatch('example.com', 'https://example.com');
  await new Promise((resolve) => setTimeout(resolve, 80));
  trigger.onSiteLeave();
  expect(lockCalls.cancel).toBe(1);
});

test('disabled trigger does not arm on match', async () => {
  websiteTriggerConfig.enabled = false;
  trigger = await loadTrigger();
  trigger.onSiteMatch('example.com', 'https://example.com');
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(lockCalls.arm).toBe(0);
});

test('onSiteMatch arms immediately when hostname is blocked', () => {
  trigger.registerSiteBlock('example.com');
  lockCalls.arm = 0;
  trigger.onSiteMatch('example.com', 'https://example.com');
  expect(lockCalls.arm).toBe(1);
  expect(lockCalls.suppress).toBe(true);
});

test('stop clears armed state owned by website trigger', async () => {
  trigger.onSiteMatch('example.com', 'https://example.com');
  await new Promise((resolve) => setTimeout(resolve, 80));
  trigger.stop();
  expect(lockCalls.cancel).toBe(1);
});

test('path-specific block arms only for matching paths', () => {
  trigger.registerSiteBlock('youtube.com/shorts');
  lockCalls.arm = 0;
  lockCalls.context = null;

  trigger.onSiteMatch('youtube.com', 'https://youtube.com/watch');
  expect(lockCalls.arm).toBe(0);

  trigger.onSiteMatch('youtube.com', 'https://youtube.com/shorts/abc');
  expect(lockCalls.arm).toBe(1);
  expect(lockCalls.suppress).toBe(true);
  expect(lockCalls.context.target).toBe('youtube.com/shorts');
});

test('path-specific block does not arm for other paths', () => {
  trigger.registerSiteBlock('youtube.com/shorts');
  lockCalls.arm = 0;

  trigger.onSiteMatch('youtube.com', 'https://youtube.com/watch?v=1');
  expect(lockCalls.arm).toBe(0);
  trigger.onSiteLeave();
});

test('isSiteBlocked matches only the blocked path', () => {
  trigger.registerSiteBlock('youtube.com/shorts');
  expect(trigger.isSiteBlocked('https://youtube.com/shorts/abc')).toBe(true);
  expect(trigger.isSiteBlocked('https://youtube.com/watch')).toBe(false);
});

test('match context carries the matched target', async () => {
  trigger.onSiteMatch(
    'youtube.com',
    'https://youtube.com/shorts/abc',
    'youtube.com/shorts'
  );
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(lockCalls.context).toEqual({
    hostname: 'youtube.com',
    target: 'youtube.com/shorts',
  });
});

test('match context carries the browser reported by the extension', async () => {
  trigger.onSiteMatch(
    'youtube.com',
    'https://youtube.com/shorts/abc',
    'youtube.com/shorts',
    'Brave'
  );
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(lockCalls.context.browser).toBe('Brave');
});

test('does not arm while monitoring is paused', async () => {
  paused = true;
  trigger.onSiteMatch('example.com', 'https://example.com', 'example.com');
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(lockCalls.arm).toBe(0);
});

test('arms after the pause ends when still on the flagged site', async () => {
  paused = true;
  trigger.onSiteMatch('example.com', 'https://example.com', 'example.com');
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(lockCalls.arm).toBe(0);

  paused = false;
  trigger.onPauseEnded();
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(lockCalls.arm).toBe(1);
  expect(lockCalls.context?.target).toBe('example.com');
});

test('does not arm after the pause when the site was left during it', async () => {
  paused = true;
  trigger.onSiteMatch('example.com', 'https://example.com', 'example.com');
  trigger.onSiteLeave();
  paused = false;
  trigger.onPauseEnded();
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(lockCalls.arm).toBe(0);
});

test('starting a pause stops a pending arm and replays the site afterwards', async () => {
  websiteTriggerConfig.delaySec = 0.1;
  trigger.onSiteMatch('example.com', 'https://example.com', 'example.com');
  await new Promise((resolve) => setTimeout(resolve, 30));
  paused = true;
  trigger.onPauseStarted();
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(lockCalls.arm).toBe(0);

  paused = false;
  trigger.onPauseEnded();
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(lockCalls.arm).toBe(1);
  expect(lockCalls.context?.target).toBe('example.com');
});
