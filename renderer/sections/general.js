function initGeneralSection() {
  const body = document.querySelector('#section-general .section-body');
  if (!body) return;

  body.innerHTML = `
    <div class="toggle-row">
      <label class="switch">
        <input id="launch-at-login" type="checkbox" />
        <span class="switch-track"></span>
      </label>
      <div class="toggle-meta">
        <span class="toggle-label">Launch at login</span>
        <span class="muted">Start Siren Guard when you log in</span>
      </div>
    </div>
    <div class="toggle-row">
      <label class="switch">
        <input id="start-minimized" type="checkbox" />
        <span class="switch-track"></span>
      </label>
      <div class="toggle-meta">
        <span class="toggle-label">Start minimized to tray</span>
        <span class="muted">Hide the floating button until you click the tray icon</span>
      </div>
    </div>
    <div class="trigger-row" id="pairing-lan-row">
      <div class="trigger-head">
        <label class="switch">
          <input id="pairing-lan-enabled" type="checkbox" />
          <span class="switch-track"></span>
        </label>
        <div class="trigger-meta">
          <span class="trigger-name">Android LAN pairing</span>
          <span class="muted">Serve the Android companion on the home LAN. The Chrome extension keeps using the local-only port.</span>
        </div>
      </div>
      <div class="field">
        <label for="pairing-secret">Pairing code</label>
        <input id="pairing-secret" type="text" readonly />
      </div>
      <div class="add-row">
        <button id="pairing-regenerate" type="button">Regenerate code</button>
      </div>
      <p class="muted" id="pairing-hint"></p>
    </div>
  `;

  const launchToggle = document.getElementById('launch-at-login');
  const startMinimizedToggle = document.getElementById('start-minimized');
  const pairingEnabled = document.getElementById('pairing-lan-enabled');
  const pairingSecret = document.getElementById('pairing-secret');
  const pairingRegenerate = document.getElementById('pairing-regenerate');
  const pairingHint = document.getElementById('pairing-hint');

  async function refreshPairingHint(settings) {
    const port = settings.pairingLanPort || 45118;
    pairingSecret.value = settings.pairingSecret || 'Enable pairing to generate a code';
    pairingRegenerate.disabled = !settings.pairingLanEnabled;
    if (!settings.pairingLanEnabled) {
      pairingHint.textContent = `LAN listen is off. Extension stays on 127.0.0.1:${settings.websiteServerPort || 45117}.`;
      return;
    }
    try {
      const info = await window.sirenGuardSettings.getPairingNetworkInfo();
      const addresses = (info?.addresses || []).map((entry) => entry.address);
      const hostHint = addresses.length ? addresses.join(', ') : 'this Mac\'s LAN IP';
      pairingHint.textContent = `Phone: enter ${hostHint} and port ${port}. Extension stays on 127.0.0.1:${info?.extensionPort || 45117}.`;
    } catch {
      pairingHint.textContent = `Phone: enter this Mac's LAN IP and port ${port}. Extension stays on 127.0.0.1:45117.`;
    }
  }

  async function syncFromSettings(settings) {
    const meta = await window.sirenGuardSettings.getMeta();
    launchToggle.disabled = !meta.isPackaged;
    launchToggle.checked = Boolean(settings.launchAtLogin);
    startMinimizedToggle.checked = Boolean(settings.startMinimized);
    pairingEnabled.checked = Boolean(settings.pairingLanEnabled);
    await refreshPairingHint(settings);
  }

  launchToggle.addEventListener('change', async () => {
    const result = await window.sirenGuardSettings.setLaunchAtLogin(
      launchToggle.checked
    );
    if (!result.applied) {
      const settings = window.dashboard.getSettings();
      launchToggle.checked = Boolean(settings?.launchAtLogin);
      return;
    }
    const settings = window.dashboard.getSettings();
    if (settings) {
      settings.launchAtLogin = result.launchAtLogin;
    }
  });

  startMinimizedToggle.addEventListener('change', async () => {
    await window.dashboard.updateSettings({
      startMinimized: startMinimizedToggle.checked,
    });
  });

  pairingEnabled.addEventListener('change', async () => {
    const settings = await window.dashboard.updateSettings({
      pairingLanEnabled: pairingEnabled.checked,
    });
    if (settings) {
      await refreshPairingHint(settings);
    }
  });

  pairingRegenerate.addEventListener('click', async () => {
    const settings = await window.sirenGuardSettings.regeneratePairingSecret();
    if (settings) {
      await refreshPairingHint(settings);
    }
  });

  window.dashboard.registerSection('general', syncFromSettings);
  syncFromSettings(window.dashboard.getSettings());
}
