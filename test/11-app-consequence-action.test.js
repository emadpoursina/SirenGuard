import { test, expect, mock, beforeEach } from 'bun:test';

const execCalls = [];

mock.module('../store.js', () => ({
  RE_ENTRY_BLOCK_SEC: 300,
}));

mock.module('child_process', () => ({
  exec: (cmd, cb) => {
    execCalls.push(cmd);
    cb(null, '');
  },
}));

const action = await import('../app-consequence-action.js');

beforeEach(() => {
  execCalls.length = 0;
  action.clearAppBlocks();
});

test('executeAppConsequence registers a re-entry block', async () => {
  const execFn = (cmd, cb) => {
    execCalls.push(cmd);
    cb(null, '');
  };
  await action.executeAppConsequence(
    { name: 'Slack', bundleId: 'com.tinyspeck.slackmacgap' },
    execFn,
  );
  expect(action.isAppBlocked({ bundleId: 'com.tinyspeck.slackmacgap' })).toBe(
    true,
  );
});

test('isAppBlocked returns false for unknown app', () => {
  expect(action.isAppBlocked({ name: 'Notes' })).toBe(false);
});

test('quitApp force-quits without AppleScript Automation', async () => {
  const execFn = (cmd, cb) => {
    execCalls.push(cmd);
    cb(null, '');
  };
  await action.quitApp(
    { name: 'Google Chrome', bundleId: 'com.google.Chrome' },
    execFn,
  );
  expect(
    execCalls.some(
      (cmd) =>
        cmd.includes('lsappinfo kill') && cmd.includes('com.google.Chrome'),
    ),
  ).toBe(true);
  expect(
    execCalls.some(
      (cmd) => cmd.includes('killall -9') && cmd.includes('Google Chrome'),
    ),
  ).toBe(true);
  expect(execCalls.some((cmd) => cmd.includes('osascript'))).toBe(false);
});
