const { normalizeWebsiteTarget } = require('./siren-guard-extension/hostname-match');
const { getExtensionGuardTrigger } = require('./store');
const { quitApp } = require('./app-consequence-action');

const FALLBACK_BROWSER = {
  name: 'Google Chrome',
  bundleId: 'com.google.Chrome',
};
const CLOSE_TAB_GRACE_MS = 500;

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function browsersToQuit() {
  const browsers = getExtensionGuardTrigger()?.browsers;
  if (Array.isArray(browsers) && browsers.length > 0) {
    return browsers;
  }
  return [FALLBACK_BROWSER];
}

async function executeWebsiteConsequence(hostname, target, deps = {}) {
  const blockTarget =
    normalizeWebsiteTarget(target) ||
    normalizeWebsiteTarget(hostname) ||
    hostname;

  const registerSiteBlock =
    deps.registerSiteBlock ||
    ((site) => require('./website-detection-trigger').registerSiteBlock(site));
  const closeTab =
    deps.requestCloseTab ||
    ((host, tgt) => require('./website-server').requestCloseTab(host, tgt));
  const wait = deps.sleep || sleep;
  const quit = deps.quitApp || quitApp;
  const browsers = deps.browsers || browsersToQuit();
  const closeWaitMs =
    Number.isFinite(deps.closeTabWaitMs) && deps.closeTabWaitMs >= 0
      ? deps.closeTabWaitMs
      : CLOSE_TAB_GRACE_MS;

  registerSiteBlock(blockTarget);
  // Close the matched tab while the extension is still running. Quitting
  // Chrome with that tab open lets session restore bring it back.
  closeTab(hostname || blockTarget, target);

  if (closeWaitMs > 0) {
    await wait(closeWaitMs);
  }

  for (const app of browsers) {
    await quit(app);
  }
}

module.exports = {
  executeWebsiteConsequence,
};
