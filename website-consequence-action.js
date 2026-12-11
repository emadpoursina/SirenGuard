const { normalizeWebsiteTarget } = require('./siren-guard-extension/hostname-match');
const { getExtensionGuardTrigger } = require('./store');
const { quitApp } = require('./app-consequence-action');

const KNOWN_BROWSERS = [
  { name: 'Google Chrome', bundleId: 'com.google.Chrome' },
  { name: 'Brave Browser', bundleId: 'com.brave.Browser' },
];
const BROWSER_APPS = [
  { match: /brave/i, name: 'Brave Browser', bundleId: 'com.brave.Browser' },
  { match: /microsoft edge|^edge$/i, name: 'Microsoft Edge', bundleId: 'com.microsoft.Edgemac' },
  { match: /opera/i, name: 'Opera', bundleId: 'com.operasoftware.Opera' },
  { match: /vivaldi/i, name: 'Vivaldi', bundleId: 'com.vivaldi.Vivaldi' },
  { match: /^arc$/i, name: 'Arc', bundleId: 'company.thebrowser.Browser' },
  { match: /google chrome/i, name: 'Google Chrome', bundleId: 'com.google.Chrome' },
  { match: /^chrome$/i, name: 'Google Chrome', bundleId: 'com.google.Chrome' },
  { match: /chromium/i, name: 'Chromium', bundleId: 'org.chromium.Chromium' },
];
const CLOSE_TAB_GRACE_MS = 500;

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function mergeBrowsers(configured) {
  const list = Array.isArray(configured) ? configured.filter(Boolean) : [];
  for (const known of KNOWN_BROWSERS) {
    if (!list.some((app) => app.bundleId === known.bundleId)) {
      list.push(known);
    }
  }
  return list;
}

function browsersToQuit() {
  return mergeBrowsers(getExtensionGuardTrigger()?.browsers);
}

function resolveBrowserApp(brand) {
  if (!brand || typeof brand !== 'string') {
    return null;
  }
  const trimmed = brand.trim();
  if (!trimmed) {
    return null;
  }
  const known = BROWSER_APPS.find((entry) => entry.match.test(trimmed));
  if (known) {
    return { name: known.name, bundleId: known.bundleId };
  }
  return { name: trimmed, bundleId: null };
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
  const reported = resolveBrowserApp(deps.browser);
  const browsers = deps.browsers || (reported ? [reported] : browsersToQuit());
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
  mergeBrowsers,
  resolveBrowserApp,
  KNOWN_BROWSERS,
};
