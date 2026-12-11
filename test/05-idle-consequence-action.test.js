import { test, expect } from 'bun:test';
import { executeIdleConsequence } from '../idle-consequence-action.js';

function mockExec({ fail = false } = {}) {
  const calls = [];
  const execFn = (cmd, cb) => {
    calls.push(cmd);
    if (fail) {
      cb(new Error('app not found'));
      return;
    }
    cb(null);
  };
  return { execFn, calls };
}

test('executeIdleConsequence activates safe app by name', async () => {
  const { execFn, calls } = mockExec();
  await executeIdleConsequence(execFn, () => ({ name: 'Notes', bundleId: null }));
  expect(calls.length).toBe(1);
  expect(calls[0]).toContain('tell application "Notes" to activate');
});

test('executeIdleConsequence activates safe app by bundle id', async () => {
  const { execFn, calls } = mockExec();
  await executeIdleConsequence(execFn, () => ({
    name: null,
    bundleId: 'com.apple.Notes',
  }));
  expect(calls.length).toBe(1);
  expect(calls[0]).toContain(
    'tell application id "com.apple.Notes" to activate',
  );
});

test('executeIdleConsequence does nothing when safe app unset', async () => {
  const { execFn, calls } = mockExec();
  await executeIdleConsequence(execFn, () => ({ name: null, bundleId: null }));
  expect(calls.length).toBe(0);
});

test('executeIdleConsequence still returns when activation fails', async () => {
  const { execFn, calls } = mockExec({ fail: true });
  await executeIdleConsequence(execFn, () => ({
    name: 'MissingApp',
    bundleId: null,
  }));
  expect(calls.length).toBe(1);
});
