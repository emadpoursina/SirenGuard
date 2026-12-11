import { test, expect } from 'bun:test';
const { createQuitGuard } = require('../quit-guard');

test('blocks quit until allow() is called', () => {
  const guard = createQuitGuard();
  const blocked = { preventDefault() { this.called = true; } };

  guard.interceptBeforeQuit(blocked);
  expect(blocked.called).toBe(true);

  const afterAllow = { preventDefault() { this.called = true; } };
  guard.allow();
  guard.interceptBeforeQuit(afterAllow);
  expect(afterAllow.called).toBeUndefined();
});
