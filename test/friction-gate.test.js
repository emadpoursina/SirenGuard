import { test, expect, mock } from 'bun:test';

mock.restore();
await mock.module('electron', () => ({
  BrowserWindow: class {},
  ipcMain: { handle() {} },
}));
await mock.module('../store', () => ({
  getConfirmationPhrase: () => '',
  appendOverrideLog: () => {},
}));

const {
  countdownSecForAction,
  FRICTION_COUNTDOWN_SEC,
} = require('../friction-gate');

test('quit and disable keep the full 30s countdown', () => {
  expect(FRICTION_COUNTDOWN_SEC).toBe(30);
  expect(countdownSecForAction('quit')).toBe(30);
  expect(countdownSecForAction('disable-trigger', { field: 'enabled' })).toBe(30);
  expect(countdownSecForAction('disable-launch-at-login')).toBe(30);
});

test('pause countdown is one second per minute, capped at 30', () => {
  expect(countdownSecForAction('pause-monitoring', { minutes: 5 })).toBe(5);
  expect(countdownSecForAction('pause-monitoring', { minutes: 10 })).toBe(10);
  expect(countdownSecForAction('pause-monitoring', { minutes: 15 })).toBe(15);
  expect(countdownSecForAction('pause-monitoring', { minutes: 20 })).toBe(20);
  expect(countdownSecForAction('pause-monitoring', { minutes: 30 })).toBe(30);
  expect(countdownSecForAction('pause-monitoring', { minutes: 45 })).toBe(30);
});

test('invalid pause minutes fall back to the full countdown', () => {
  expect(countdownSecForAction('pause-monitoring', {})).toBe(30);
  expect(countdownSecForAction('pause-monitoring', { minutes: 0 })).toBe(30);
  expect(countdownSecForAction('pause-monitoring', { minutes: 'nope' })).toBe(30);
});
