import { test, expect } from 'bun:test';
import { executeWebsiteConsequence } from '../website-consequence-action.js';

const chrome = { name: 'Google Chrome', bundleId: 'com.google.Chrome' };

function harness() {
  const quitCalls = [];
  const blockCalls = [];
  const deps = {
    quitApp: async (app) => {
      quitCalls.push(app);
    },
    registerSiteBlock: (site) => {
      blockCalls.push(site);
    },
    browsers: [chrome],
  };
  return { quitCalls, blockCalls, deps };
}

test('path target quits the browser and registers a path block', async () => {
  const { quitCalls, blockCalls, deps } = harness();
  await executeWebsiteConsequence('youtube.com', 'youtube.com/shorts', deps);
  expect(quitCalls).toEqual([chrome]);
  expect(blockCalls).toEqual(['youtube.com/shorts']);
});

test('hostname-only targets still fall back to hostname blocking', async () => {
  const { quitCalls, blockCalls, deps } = harness();
  await executeWebsiteConsequence('www.instagram.com', undefined, deps);
  expect(quitCalls).toEqual([chrome]);
  expect(blockCalls).toEqual(['instagram.com']);
});
