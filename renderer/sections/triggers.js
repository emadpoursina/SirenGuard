function initTriggersSection() {
  const body = document.querySelector('#section-triggers .section-body');
  if (!body) return;

  body.innerHTML = `
    <div class="trigger-row readonly">
      <div class="trigger-head">
        <span class="status-pill on">On</span>
        <div class="trigger-meta">
          <span class="trigger-name">Manual Click → Lock</span>
          <span class="muted">Click the floating button to arm and lock</span>
        </div>
      </div>
    </div>

    <div class="trigger-row" id="idle-trigger-row">
      <div class="trigger-head">
        <label class="switch">
          <input id="idle-enabled" type="checkbox" />
          <span class="switch-track"></span>
        </label>
        <div class="trigger-meta">
          <span class="trigger-name">Idle-timer trigger</span>
          <span class="muted">Lock after the machine has been idle</span>
        </div>
      </div>
      <div class="field">
        <label for="idle-threshold">Idle threshold (seconds)</label>
        <input id="idle-threshold" type="number" min="1" step="1" value="300" />
      </div>
    </div>

    <div class="trigger-row" id="app-trigger-row">
      <div class="trigger-head">
        <label class="switch">
          <input id="app-enabled" type="checkbox" />
          <span class="switch-track"></span>
        </label>
        <div class="trigger-meta">
          <span class="trigger-name">App-detection trigger</span>
          <span class="muted">Lock when a flagged app stays frontmost</span>
        </div>
      </div>
      <div class="field">
        <label for="app-delay">Delay (seconds)</label>
        <input id="app-delay" type="number" min="1" step="1" value="10" />
      </div>
      <div class="flagged">
        <div class="flagged-head">
          <span class="field-label">Flagged apps</span>
          <span id="flagged-count" class="muted">0</span>
        </div>
        <ul id="flagged-list" class="flagged-list"></ul>
        <div class="add-row">
          <select id="running-apps-select"><option value="">Add from running apps…</option></select>
          <button id="add-from-running" type="button">Add</button>
        </div>
        <div class="add-row">
          <input id="manual-name" type="text" placeholder="App name" />
          <input id="manual-bundle" type="text" placeholder="Bundle ID" />
          <button id="add-manual" type="button">Add</button>
        </div>
      </div>
      <div class="flagged" id="android-apps-block">
        <div class="flagged-head">
          <span class="field-label">Flagged Android apps</span>
          <span id="android-apps-count" class="muted">0</span>
        </div>
        <ul id="android-apps-list" class="flagged-list"></ul>
        <div class="add-row">
          <input id="android-app-name" type="text" placeholder="Display name" />
          <input id="android-app-package" type="text" placeholder="Package (com.example.app)" />
          <button id="android-app-add" type="button">Add</button>
        </div>
        <p class="muted">
          Used only by the Android companion. Enter Android package names, not
          macOS bundle IDs.
        </p>
      </div>
    </div>

    <div class="trigger-row" id="website-trigger-row">
      <div class="trigger-head">
        <label class="switch">
          <input id="website-enabled" type="checkbox" />
          <span class="switch-track"></span>
        </label>
        <div class="trigger-meta">
          <span class="trigger-name">Website-detection trigger</span>
          <span class="muted">Lock when a flagged website stays active in the browser</span>
        </div>
      </div>
      <div class="field">
        <label for="website-delay">Delay (seconds)</label>
        <input id="website-delay" type="number" min="1" step="1" value="10" />
      </div>
      <div class="flagged">
        <div class="flagged-head">
          <span class="field-label">Flagged websites</span>
          <span id="website-targets-count" class="muted">0</span>
        </div>
        <ul id="website-targets-list" class="flagged-list"></ul>
        <div class="add-row">
          <input id="website-domain-input" type="text" placeholder="e.g. *.youtube.com or youtube.com/shorts" />
          <button id="website-add-domain" type="button">Add</button>
        </div>
        <p class="muted">
          Add a hostname, a subdomain wildcard, or a path. Paths match that
          path and anything under it (e.g. youtube.com/shorts).
        </p>
        <p class="muted extension-hint">
          Install the Siren Guard browser extension via
          <code>chrome://extensions</code> (Developer mode → Load unpacked →
          <code>siren-guard-extension/</code>).
        </p>
      </div>
      <div class="flagged content-rules" id="content-rules">
        <div class="trigger-head">
          <label class="switch">
            <input id="content-enabled" type="checkbox" />
            <span class="switch-track"></span>
          </label>
          <div class="trigger-meta">
            <span class="trigger-name">Scan page content</span>
            <span class="muted">Also lock when the page text matches your keywords. Pages are scanned inside the browser; the text is never sent to the app.</span>
          </div>
        </div>
        <div class="toggle-row">
          <label class="switch">
            <input id="content-adult-signals" type="checkbox" />
            <span class="switch-track"></span>
          </label>
          <div class="toggle-meta">
            <span class="toggle-label">Match adult-content labels (recommended)</span>
            <span class="muted">Adult sites tag themselves with an RTA label or a rating="adult" meta tag. Normal sites never do, so this rarely misfires.</span>
          </div>
        </div>
        <div class="field">
          <label for="content-sensitivity">Sensitivity</label>
          <select id="content-sensitivity">
            <option value="low">Low — needs a lot of evidence</option>
            <option value="medium">Medium</option>
            <option value="high">High — triggers more easily</option>
          </select>
        </div>
        <p class="muted">
          One word is never enough. A page needs at least two different strong
          keywords and must reach the sensitivity score (high 6, medium 8,
          low 12). A keyword counts if it is in the title, description or main
          heading (double points) or appears at least 3 times in the text;
          passing mentions are ignored. Strong = 3, weak = 1; weak keywords
          only add points. Each exclude word found subtracts 2.
        </p>

        <div class="flagged-head">
          <span class="field-label">Keywords</span>
          <span id="content-keywords-count" class="muted">0</span>
        </div>
        <ul id="content-keywords-list" class="flagged-list"></ul>
        <div class="add-row">
          <input id="content-keyword-input" type="text" placeholder="e.g. porn, adult content, nud*" />
          <select id="content-keyword-weight">
            <option value="strong">Strong</option>
            <option value="weak">Weak</option>
          </select>
          <button id="content-keyword-add" type="button">Add</button>
        </div>
        <p class="muted">
          Whole words only (“sex” does not match “Sussex”). Use a phrase for
          more precision, or <code>*</code> for word endings (<code>nud*</code>).
          Mark ambiguous words like “adult” as weak.
        </p>

        <div class="flagged-head">
          <span class="field-label">Exclude words</span>
          <span id="content-exclude-count" class="muted">0</span>
        </div>
        <ul id="content-exclude-list" class="flagged-list"></ul>
        <div class="add-row">
          <input id="content-exclude-input" type="text" placeholder="e.g. per night, check-in, guests" />
          <button id="content-exclude-add" type="button">Add</button>
        </div>

        <div class="flagged-head">
          <span class="field-label">Never scan these sites</span>
          <span id="content-allow-count" class="muted">0</span>
        </div>
        <ul id="content-allow-list" class="flagged-list"></ul>
        <div class="add-row">
          <input id="content-allow-input" type="text" placeholder="e.g. booking.com" />
          <button id="content-allow-add" type="button">Add</button>
        </div>
      </div>
    </div>

    <div class="trigger-row" id="guard-trigger-row">
      <div class="trigger-head">
        <label class="switch">
          <input id="guard-enabled" type="checkbox" />
          <span class="switch-track"></span>
        </label>
        <div class="trigger-meta">
          <span class="trigger-name">Extension guard</span>
          <span class="muted">Quit Google Chrome when the Siren Guard extension stops checking in (disabled, removed, or not allowed in Incognito)</span>
        </div>
      </div>
      <div class="field">
        <label for="guard-grace">Grace period (seconds, min 45)</label>
        <input id="guard-grace" type="number" min="45" step="5" value="90" />
      </div>
      <p class="muted" id="guard-status">Extension status: checking…</p>
    </div>

    <button id="add-trigger" type="button" class="disabled-action" disabled>Add trigger — coming soon</button>
  `;

  const idleEnabled = document.getElementById('idle-enabled');
  const idleThreshold = document.getElementById('idle-threshold');
  const appEnabled = document.getElementById('app-enabled');
  const appDelay = document.getElementById('app-delay');
  const flaggedList = document.getElementById('flagged-list');
  const flaggedCount = document.getElementById('flagged-count');
  const runningAppsSelect = document.getElementById('running-apps-select');
  const addFromRunningBtn = document.getElementById('add-from-running');
  const manualName = document.getElementById('manual-name');
  const manualBundle = document.getElementById('manual-bundle');
  const addManualBtn = document.getElementById('add-manual');
  const androidAppsList = document.getElementById('android-apps-list');
  const androidAppsCount = document.getElementById('android-apps-count');
  const androidAppName = document.getElementById('android-app-name');
  const androidAppPackage = document.getElementById('android-app-package');
  const androidAppAdd = document.getElementById('android-app-add');
  const websiteEnabled = document.getElementById('website-enabled');
  const websiteDelay = document.getElementById('website-delay');
  const websiteTargetsList = document.getElementById('website-targets-list');
  const websiteTargetsCount = document.getElementById('website-targets-count');
  const websiteDomainInput = document.getElementById('website-domain-input');
  const websiteAddDomainBtn = document.getElementById('website-add-domain');
  const contentEnabled = document.getElementById('content-enabled');
  const contentAdultSignals = document.getElementById('content-adult-signals');
  const contentSensitivity = document.getElementById('content-sensitivity');
  const contentKeywordInput = document.getElementById('content-keyword-input');
  const contentKeywordWeight = document.getElementById('content-keyword-weight');
  const guardEnabled = document.getElementById('guard-enabled');
  const guardGrace = document.getElementById('guard-grace');
  const guardStatus = document.getElementById('guard-status');

  let flaggedApps = [];
  let androidApps = [];
  let websiteTargets = [];
  let contentKeywords = [];
  let contentExcludeWords = [];
  let contentAllowlist = [];
  let runningApps = [];
  let syncing = false;

  function getTriggerEntry(triggers, id) {
    if (!Array.isArray(triggers)) return {};
    return triggers.find((t) => t.id === id) || {};
  }

  function renderFlagged() {
    flaggedList.innerHTML = '';
    flaggedApps.forEach((app, index) => {
      const li = document.createElement('li');

      const label = document.createElement('div');
      label.className = 'app-label';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'app-name';
      nameSpan.textContent = app.name || '(no name)';

      const bundleSpan = document.createElement('span');
      bundleSpan.className = 'app-bundle';
      bundleSpan.textContent = app.bundleId || '';

      label.appendChild(nameSpan);
      if (app.bundleId) {
        label.appendChild(bundleSpan);
      }

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', async () => {
        flaggedApps.splice(index, 1);
        renderFlagged();
        await persistTriggers();
      });

      li.appendChild(label);
      li.appendChild(removeBtn);
      flaggedList.appendChild(li);
    });
    flaggedCount.textContent = String(flaggedApps.length);
  }

  function renderAndroidApps() {
    androidAppsList.innerHTML = '';
    androidApps.forEach((app, index) => {
      const li = document.createElement('li');

      const label = document.createElement('div');
      label.className = 'app-label';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'app-name';
      nameSpan.textContent = app.displayName || app.packageName;

      const packageSpan = document.createElement('span');
      packageSpan.className = 'app-bundle';
      packageSpan.textContent = app.packageName;

      label.appendChild(nameSpan);
      label.appendChild(packageSpan);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', async () => {
        androidApps.splice(index, 1);
        renderAndroidApps();
        await persistAndroidApps();
      });

      li.appendChild(label);
      li.appendChild(removeBtn);
      androidAppsList.appendChild(li);
    });
    androidAppsCount.textContent = String(androidApps.length);
  }

  async function persistAndroidApps() {
    await window.dashboard.updateSettings({
      flaggedAndroidApps: androidApps.map((app) => ({
        displayName: app.displayName || app.packageName,
        packageName: app.packageName,
      })),
    });
  }

  function renderWebsiteTargets() {
    websiteTargetsList.innerHTML = '';
    websiteTargets.forEach((target, index) => {
      const li = document.createElement('li');

      const label = document.createElement('div');
      label.className = 'app-label';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'app-name';
      nameSpan.textContent = target;

      label.appendChild(nameSpan);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', async () => {
        websiteTargets.splice(index, 1);
        renderWebsiteTargets();
        await persistTriggers();
      });

      li.appendChild(label);
      li.appendChild(removeBtn);
      websiteTargetsList.appendChild(li);
    });
    websiteTargetsCount.textContent = String(websiteTargets.length);
  }

  function renderSimpleList(listId, countId, items, labelFor, onRemove, extra) {
    const list = document.getElementById(listId);
    list.innerHTML = '';
    items.forEach((item, index) => {
      const li = document.createElement('li');
      const label = document.createElement('div');
      label.className = 'app-label';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'app-name';
      nameSpan.textContent = labelFor(item);
      label.appendChild(nameSpan);
      li.appendChild(label);
      if (extra) {
        li.appendChild(extra(item, index));
      }
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', () => onRemove(index));
      li.appendChild(removeBtn);
      list.appendChild(li);
    });
    document.getElementById(countId).textContent = String(items.length);
  }

  function renderContentRules() {
    renderSimpleList(
      'content-keywords-list',
      'content-keywords-count',
      contentKeywords,
      (k) => k.term,
      async (index) => {
        contentKeywords.splice(index, 1);
        renderContentRules();
        await persistTriggers();
      },
      (k) => {
        const select = document.createElement('select');
        ['strong', 'weak'].forEach((w) => {
          const option = document.createElement('option');
          option.value = w;
          option.textContent = w === 'strong' ? 'Strong' : 'Weak';
          select.appendChild(option);
        });
        select.value = k.weight === 'strong' ? 'strong' : 'weak';
        select.addEventListener('change', async () => {
          k.weight = select.value;
          await persistTriggers();
        });
        return select;
      }
    );
    renderSimpleList(
      'content-exclude-list',
      'content-exclude-count',
      contentExcludeWords,
      (w) => w,
      async (index) => {
        contentExcludeWords.splice(index, 1);
        renderContentRules();
        await persistTriggers();
      }
    );
    renderSimpleList(
      'content-allow-list',
      'content-allow-count',
      contentAllowlist,
      (h) => h,
      async (index) => {
        contentAllowlist.splice(index, 1);
        renderContentRules();
        await persistTriggers();
      }
    );
  }

  function cleanTerm(value) {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
  }

  function normalizeWebsiteTarget(value) {
    if (!value || typeof value !== 'string') {
      return null;
    }

    let raw = value.trim().toLowerCase();
    if (!raw) {
      return null;
    }

    raw = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^\/\//, '');
    const queryIndex = raw.search(/[?#]/);
    if (queryIndex !== -1) {
      raw = raw.slice(0, queryIndex);
    }
    raw = raw.replace(/\/+$/, '');

    const slashIndex = raw.indexOf('/');
    const host = (
      slashIndex === -1 ? raw : raw.slice(0, slashIndex)
    ).replace(/^www\./, '');
    const path = slashIndex === -1 ? '' : raw.slice(slashIndex);
    const bareHost = host.replace(/^\*\.?/, '');

    if (
      !bareHost ||
      !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(
        bareHost
      )
    ) {
      return null;
    }
    if (path && /[\s\\]/.test(path)) {
      return null;
    }

    return host + path;
  }

  async function persistTriggers() {
    const settings = window.dashboard.getSettings();
    const triggers = Array.isArray(settings?.triggers) ? [...settings.triggers] : [];
    const next = triggers.map((entry) => {
      if (entry.id === 'idle') {
        return {
          ...entry,
          enabled: idleEnabled.checked,
          thresholdSec: Number(idleThreshold.value) || 300,
        };
      }
      if (entry.id === 'app-detection') {
        return {
          ...entry,
          enabled: appEnabled.checked,
          delaySec: Number(appDelay.value) || 10,
          flaggedApps: flaggedApps.map((a) => ({
            name: a.name || undefined,
            bundleId: a.bundleId || undefined,
          })),
        };
      }
      if (entry.id === 'website-detection') {
        return {
          ...entry,
          enabled: websiteEnabled.checked,
          delaySec: Number(websiteDelay.value) || 10,
          targets: [...websiteTargets],
          contentEnabled: contentEnabled.checked,
          content: {
            ...(entry.content || {}),
            adultSignals: contentAdultSignals.checked,
            sensitivity: contentSensitivity.value,
            keywords: contentKeywords.map((k) => ({ ...k })),
            excludeWords: [...contentExcludeWords],
            allowlist: [...contentAllowlist],
          },
        };
      }
      if (entry.id === 'extension-guard') {
        const grace = Number(guardGrace.value) || 90;
        return {
          ...entry,
          enabled: guardEnabled.checked,
          graceSec: Math.min(300, Math.max(45, grace)),
        };
      }
      return entry;
    });
    await window.dashboard.updateSettings({ triggers: next });
  }

  function syncFromSettings(settings) {
    syncing = true;
    const idle = getTriggerEntry(settings.triggers, 'idle');
    const appDetection = getTriggerEntry(settings.triggers, 'app-detection');
    const websiteDetection = getTriggerEntry(settings.triggers, 'website-detection');

    idleEnabled.checked = Boolean(idle.enabled);
    idleThreshold.value = idle.thresholdSec != null ? idle.thresholdSec : 300;
    appEnabled.checked = Boolean(appDetection.enabled);
    appDelay.value = appDetection.delaySec != null ? appDetection.delaySec : 10;
    flaggedApps = Array.isArray(appDetection.flaggedApps)
      ? appDetection.flaggedApps.map((a) => ({
          name: a.name,
          bundleId: a.bundleId,
        }))
      : [];
    renderFlagged();
    androidApps = Array.isArray(settings.flaggedAndroidApps)
      ? settings.flaggedAndroidApps.map((app) => ({
          displayName: String(app.displayName || app.packageName || ''),
          packageName: String(app.packageName || ''),
        }))
      : [];
    renderAndroidApps();
    websiteEnabled.checked = Boolean(websiteDetection.enabled);
    websiteDelay.value =
      websiteDetection.delaySec != null ? websiteDetection.delaySec : 10;
    websiteTargets = Array.isArray(websiteDetection.targets)
      ? websiteDetection.targets.map((t) => String(t))
      : [];
    renderWebsiteTargets();
    const content = websiteDetection.content || {};
    contentEnabled.checked = Boolean(websiteDetection.contentEnabled);
    contentAdultSignals.checked = content.adultSignals !== false;
    contentSensitivity.value = ['low', 'medium', 'high'].includes(content.sensitivity)
      ? content.sensitivity
      : 'medium';
    contentKeywords = Array.isArray(content.keywords)
      ? content.keywords.map((k) => ({
          term: String(k.term || ''),
          weight: k.weight === 'strong' ? 'strong' : 'weak',
        }))
      : [];
    contentExcludeWords = Array.isArray(content.excludeWords)
      ? content.excludeWords.map(String)
      : [];
    contentAllowlist = Array.isArray(content.allowlist)
      ? content.allowlist.map(String)
      : [];
    renderContentRules();
    const guard = getTriggerEntry(settings.triggers, 'extension-guard');
    guardEnabled.checked = Boolean(guard.enabled);
    guardGrace.value = guard.graceSec != null ? guard.graceSec : 90;
    syncing = false;
  }

  async function refreshGuardStatus() {
    const status = await window.sirenGuardSettings.getExtensionGuardStatus();
    if (!status?.lastHeartbeatAt) {
      guardStatus.textContent =
        'Extension status: not seen since Siren Guard started';
      return;
    }
    const agoSec = Math.round((Date.now() - status.lastHeartbeatAt) / 1000);
    const incognito = status.incognitoAllowed
      ? 'Incognito allowed'
      : 'Incognito NOT allowed — turn on "Allow in Incognito" or the guard will quit the browser';
    guardStatus.textContent = `Extension status: last seen ${agoSec}s ago (${status.browser || 'browser'}) · ${incognito}`;
  }

  function populateRunningApps(apps) {
    runningApps = Array.isArray(apps) ? apps : [];
    runningAppsSelect.innerHTML = '<option value="">Add from running apps…</option>';
    runningApps.forEach((app, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = app.name || app.bundleId || '(unknown)';
      runningAppsSelect.appendChild(option);
    });
  }

  function addFlaggedApp(app) {
    if (!app || (!app.name && !app.bundleId)) {
      return;
    }
    const exists = flaggedApps.some(
      (a) =>
        (a.name && app.name && a.name.toLowerCase() === app.name.toLowerCase()) ||
        (a.bundleId && app.bundleId && a.bundleId === app.bundleId)
    );
    if (exists) {
      return;
    }
    flaggedApps.push({ name: app.name, bundleId: app.bundleId });
    renderFlagged();
  }

  async function requestDisableFriction(triggerId, checkbox, field) {
    syncing = true;
    checkbox.checked = true;
    syncing = false;
    await window.sirenGuardSettings.requestFriction('disable-trigger', {
      triggerId,
      field,
    });
  }

  idleEnabled.addEventListener('change', async () => {
    if (syncing) return;
    if (!idleEnabled.checked) {
      await requestDisableFriction('idle', idleEnabled);
      return;
    }
    await persistTriggers();
  });
  idleThreshold.addEventListener('change', () => {
    if (!syncing) persistTriggers();
  });
  appEnabled.addEventListener('change', async () => {
    if (syncing) return;
    if (!appEnabled.checked) {
      await requestDisableFriction('app-detection', appEnabled);
      return;
    }
    await persistTriggers();
  });
  appDelay.addEventListener('change', () => {
    if (!syncing) persistTriggers();
  });
  websiteEnabled.addEventListener('change', async () => {
    if (syncing) return;
    if (!websiteEnabled.checked) {
      await requestDisableFriction('website-detection', websiteEnabled);
      return;
    }
    await persistTriggers();
  });
  websiteDelay.addEventListener('change', () => {
    if (!syncing) persistTriggers();
  });
  contentEnabled.addEventListener('change', async () => {
    if (syncing) return;
    if (!contentEnabled.checked) {
      await requestDisableFriction('website-detection', contentEnabled, 'contentEnabled');
      return;
    }
    await persistTriggers();
  });
  contentAdultSignals.addEventListener('change', () => {
    if (!syncing) persistTriggers();
  });
  contentSensitivity.addEventListener('change', () => {
    if (!syncing) persistTriggers();
  });

  function bindAdd(buttonId, inputId, add) {
    const input = document.getElementById(inputId);
    const submit = async () => {
      if (add(input.value)) {
        input.value = '';
        renderContentRules();
        await persistTriggers();
      }
    };
    document.getElementById(buttonId).addEventListener('click', submit);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') submit();
    });
  }

  bindAdd('content-keyword-add', 'content-keyword-input', (value) => {
    const term = cleanTerm(value);
    if (!term || !term.replace(/\*/g, '') || contentKeywords.some((k) => k.term === term)) {
      return false;
    }
    contentKeywords.push({ term, weight: contentKeywordWeight.value });
    return true;
  });
  bindAdd('content-exclude-add', 'content-exclude-input', (value) => {
    const term = cleanTerm(value);
    if (!term || contentExcludeWords.includes(term)) return false;
    contentExcludeWords.push(term);
    return true;
  });
  bindAdd('content-allow-add', 'content-allow-input', (value) => {
    const target = normalizeWebsiteTarget(value);
    const host = target ? target.split('/')[0].replace(/^\*\.?/, '') : null;
    if (!host || contentAllowlist.includes(host)) return false;
    contentAllowlist.push(host);
    return true;
  });

  guardEnabled.addEventListener('change', async () => {
    if (syncing) return;
    if (!guardEnabled.checked) {
      await requestDisableFriction('extension-guard', guardEnabled);
      return;
    }
    await persistTriggers();
  });
  guardGrace.addEventListener('change', () => {
    if (!syncing) persistTriggers();
  });
  refreshGuardStatus();
  setInterval(refreshGuardStatus, 5000);

  addFromRunningBtn.addEventListener('click', async () => {
    const selected = runningAppsSelect.value;
    if (selected === '') return;
    const app = runningApps[Number(selected)];
    if (app) {
      addFlaggedApp({ name: app.name, bundleId: app.bundleId });
      runningAppsSelect.value = '';
      await persistTriggers();
    }
  });

  addManualBtn.addEventListener('click', async () => {
    const name = manualName.value.trim();
    const bundleId = manualBundle.value.trim();
    if (!name && !bundleId) return;
    addFlaggedApp({ name: name || null, bundleId: bundleId || null });
    manualName.value = '';
    manualBundle.value = '';
    await persistTriggers();
  });

  androidAppAdd.addEventListener('click', async () => {
    const displayName = androidAppName.value.trim();
    const packageName = androidAppPackage.value.trim();
    if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/.test(packageName)) {
      return;
    }
    if (androidApps.some((app) => app.packageName === packageName)) {
      return;
    }
    androidApps.push({
      displayName: displayName || packageName,
      packageName,
    });
    androidAppName.value = '';
    androidAppPackage.value = '';
    renderAndroidApps();
    await persistAndroidApps();
  });

  websiteAddDomainBtn.addEventListener('click', async () => {
    const raw = normalizeWebsiteTarget(websiteDomainInput.value);
    if (!raw) {
      return;
    }
    const exists = websiteTargets.some((t) => t.toLowerCase() === raw);
    if (exists) {
      return;
    }
    websiteTargets.push(raw);
    websiteDomainInput.value = '';
    renderWebsiteTargets();
    await persistTriggers();
  });

  window.dashboard.registerSection('triggers', syncFromSettings);
  syncFromSettings(window.dashboard.getSettings());

  window.sirenGuardSettings.getRunningApps().then(populateRunningApps);
}
