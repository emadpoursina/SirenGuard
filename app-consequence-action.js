const { exec: defaultExec } = require('child_process');
const { RE_ENTRY_BLOCK_SEC } = require('./store');
const {
  createReEntryBlockRegistry,
  appIdentityKey,
} = require('./re-entry-block');

const blockRegistry = createReEntryBlockRegistry(RE_ENTRY_BLOCK_SEC);

function shellQuote(value) {
  return JSON.stringify(String(value));
}

function runExec(execFn, command) {
  return new Promise((resolve) => {
    execFn(command, (err) => {
      resolve(!err);
    });
  });
}

async function quitApp(app, execFn = defaultExec) {
  if (!app?.name && !app?.bundleId) {
    return;
  }

  const commands = [];
  if (app.bundleId) {
    commands.push(
      `lsappinfo kill -hard -childapps -coalition -launchdjobs ${shellQuote(app.bundleId)}`,
    );
  }
  if (app.name) {
    commands.push(
      `lsappinfo kill -hard -childapps ${shellQuote(app.name)}`,
    );
    commands.push(`killall -9 ${shellQuote(app.name)}`);
  }

  const results = [];
  for (const command of commands) {
    results.push(await runExec(execFn, command));
  }
  if (results.length > 0 && results.every((ok) => !ok)) {
    console.error('siren-guard: app quit failed', app.name || app.bundleId);
  }
}

function registerAppBlock(app) {
  const key = appIdentityKey(app);
  if (key) {
    blockRegistry.add(key);
  }
}

function isAppBlocked(app, now = Date.now()) {
  const key = appIdentityKey(app);
  return key ? blockRegistry.isBlocked(key, now) : false;
}

function clearAppBlocks() {
  blockRegistry.clear();
}

async function executeAppConsequence(app, execFn = defaultExec) {
  await quitApp(app, execFn);
  registerAppBlock(app);
}

module.exports = {
  executeAppConsequence,
  registerAppBlock,
  isAppBlocked,
  clearAppBlocks,
  quitApp,
};
