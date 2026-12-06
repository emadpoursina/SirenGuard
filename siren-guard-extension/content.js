// Scans the visible page for the content-keyword trigger. The page text never
// leaves the browser: only the match result goes to the background worker.
(() => {
  if (window.__sirenGuardContentLoaded) {
    return;
  }
  window.__sirenGuardContentLoaded = true;

  const FIRST_SCAN_DELAY_MS = 1500;
  const RESCAN_DEBOUNCE_MS = 2000;
  const URL_CHECK_MS = 1000;
  const MAX_BODY_CHARS = 100_000;

  let rules = null;
  let lastResult = null;
  let lastReportedKey = null;
  let lastUrl = location.href;
  let scanTimer = null;
  let observer = null;

  function metaContent(selector) {
    return Array.from(document.querySelectorAll(selector))
      .map((el) => el.getAttribute('content') || '')
      .filter(Boolean);
  }

  function extractPage() {
    const description = [
      ...metaContent('meta[name="description" i]'),
      ...metaContent('meta[property="og:title" i]'),
      ...metaContent('meta[property="og:description" i]'),
      ...metaContent('meta[name="keywords" i]'),
    ].join('\n');
    const headings = Array.from(document.querySelectorAll('h1'))
      .slice(0, 5)
      .map((el) => el.textContent || '')
      .join('\n');
    const body = (document.body?.innerText || '').slice(0, MAX_BODY_CHARS);
    return {
      hostname: location.hostname,
      title: document.title || '',
      description,
      headings,
      body,
      ratings: metaContent('meta[name="rating" i], meta[name="RATING"]'),
    };
  }

  function report(result) {
    const payload = {
      type: 'siren-guard:content-result',
      url: location.href,
      matched: Boolean(result?.matched),
      signal: result?.signal || null,
      score: result?.score || 0,
      terms: (result?.hits || []).map((h) => h.term),
    };
    const key = `${payload.url}|${payload.matched}`;
    if (key === lastReportedKey) {
      return;
    }
    lastReportedKey = key;
    chrome.runtime.sendMessage(payload).catch(() => {});
  }

  function scan() {
    scanTimer = null;
    if (!rules || document.visibilityState !== 'visible') {
      return;
    }
    lastResult = scorePage(extractPage(), rules);
    report(lastResult);
  }

  // A pending scan is never pushed back, so pages that change constantly
  // (ads, live counters) are still scanned at least every RESCAN_DEBOUNCE_MS.
  function scheduleScan(delay = RESCAN_DEBOUNCE_MS) {
    if (!rules || scanTimer) {
      return;
    }
    scanTimer = setTimeout(scan, delay);
  }

  function scanSoon(delay) {
    if (scanTimer) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }
    scheduleScan(delay);
  }

  function startObserving() {
    if (observer || !document.body) {
      return;
    }
    observer = new MutationObserver(() => scheduleScan());
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function stopObserving() {
    observer?.disconnect();
    observer = null;
    if (scanTimer) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }
  }

  async function loadRules() {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'siren-guard:get-content-rules',
      });
      rules = response?.rules || null;
    } catch {
      rules = null;
    }
    if (rules) {
      startObserving();
      scanSoon(FIRST_SCAN_DELAY_MS);
    } else {
      stopObserving();
      lastResult = null;
      report(null);
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'siren-guard:rules-changed') {
      lastReportedKey = null;
      loadRules();
      return false;
    }
    if (message?.type === 'siren-guard:get-content-result') {
      sendResponse({
        url: location.href,
        matched: Boolean(lastResult?.matched),
      });
      return false;
    }
    return false;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      scanSoon(0);
    }
  });

  // Single-page apps change the URL without a reload.
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      lastResult = null;
      scanSoon(FIRST_SCAN_DELAY_MS);
    }
  }, URL_CHECK_MS);

  loadRules();
})();
