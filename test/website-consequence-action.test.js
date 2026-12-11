import { test, expect } from 'bun:test';
import {
  executeWebsiteConsequence,
  mergeBrowsers,
  resolveBrowserApp,
} from '../website-consequence-action.js';

const chrome = { name: 'Google Chrome', bundleId: 'com.google.Chrome' };
const brave = { name: 'Brave Browser', bundleId: 'com.brave.Browser' };

function harness() {
  const quitCalls = [];
  const blockCalls = [];
  const closeCalls = [];
  const deps = {
    quitApp: async (app) => {
      quitCalls.push(app);
    },
    registerSiteBlock: (site) => {
      blockCalls.push(site);
    },
    requestCloseTab: (hostname, target) => {
      closeCalls.push({ hostname, target });
    },
    sleep: async () => {},
    closeTabWaitMs: 0,
    browsers: [chrome],
  };
  return { quitCalls, blockCalls, closeCalls, deps };
}

test('path target closes the tab, quits the browser, and registers a path block', async () => {
  const { quitCalls, blockCalls, closeCalls, deps } = harness();
  await executeWebsiteConsequence('youtube.com', 'youtube.com/shorts', deps);
  expect(closeCalls).toEqual([
    { hostname: 'youtube.com', target: 'youtube.com/shorts' },
  ]);
  expect(quitCalls).toEqual([chrome]);
  expect(blockCalls).toEqual(['youtube.com/shorts']);
});

test('hostname-only targets still fall back to hostname blocking', async () => {
  const { quitCalls, blockCalls, closeCalls, deps } = harness();
  await executeWebsiteConsequence('www.instagram.com', undefined, deps);
  expect(closeCalls).toEqual([
    { hostname: 'www.instagram.com', target: undefined },
  ]);
  expect(quitCalls).toEqual([chrome]);
  expect(blockCalls).toEqual(['instagram.com']);
});

test('requests close-tab before quitting the browser', async () => {
  const order = [];
  const deps = {
    quitApp: async () => {
      order.push('quit');
    },
    registerSiteBlock: () => {
      order.push('block');
    },
    requestCloseTab: () => {
      order.push('close');
    },
    sleep: async () => {
      order.push('wait');
    },
    closeTabWaitMs: 1,
    browsers: [chrome],
  };
  await executeWebsiteConsequence('youtube.com', undefined, deps);
  expect(order).toEqual(['block', 'close', 'wait', 'quit']);
});

test('mergeBrowsers always includes Brave even when the store only has Chrome', () => {
  expect(mergeBrowsers([chrome])).toEqual([chrome, brave]);
});

test('resolveBrowserApp maps extension brand names to macOS apps', () => {
  expect(resolveBrowserApp('Brave')).toEqual(brave);
  expect(resolveBrowserApp('Google Chrome')).toEqual(chrome);
});

test('quits the browser reported by the extension', async () => {
  const quitCalls = [];
  await executeWebsiteConsequence('youtube.com', undefined, {
    quitApp: async (app) => {
      quitCalls.push(app);
    },
    registerSiteBlock: () => {},
    requestCloseTab: () => {},
    closeTabWaitMs: 0,
    browser: 'Brave',
  });
  expect(quitCalls).toEqual([brave]);
});
