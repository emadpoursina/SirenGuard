const { normalizeWebsiteTarget } = require('./siren-guard-extension/hostname-match');
const { getExtensionGuardTrigger } = require('./store');
const { quitApp } = require('./app-consequence-action');

const FALLBACK_BROWSER = {
  name: 'Google Chrome',
  bundleId: 'com.google.Chrome',
};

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
  const quit = deps.quitApp || quitApp;
  const browsers = deps.browsers || browsersToQuit();

  registerSiteBlock(blockTarget);

  for (const app of browsers) {
    await quit(app);
  }
}

module.exports = {
  executeWebsiteConsequence,
};
