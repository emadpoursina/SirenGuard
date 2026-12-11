# Changelog

## [Unreleased]
### Fixed
- Status screen no longer stays on “Monitoring is off” after Start monitoring: the runtime flag is set before the foreground service binds.
- Flagged Android apps that were stored with `name` instead of `displayName` keep their human label on the pairing snapshot.
- Reminder Skip no longer stays disabled forever when an overlay `VideoView` never fires completion: Skip also unlocks after `minWatchSec` for videos, not only when the clip ends.

### Added
- Android companion (Kotlin, sideload only) under `android/`: pairs with the Mac by LAN IP/hostname + 32-character code, keeps the last snapshot offline, detects flagged Android packages through Usage Access and Chrome URLs through Accessibility, then shows the reminder overlay, sends Home and starts a five-minute re-entry block. Pause (5/10/15/20/30 minutes) and Quit use the snapshot confirmation phrase plus the 30-second countdown. No Device Admin, cloud, Firefox or Play Store.
- Mac Android LAN pairing: Settings → General shows/regenerates the pairing code, toggles the separate LAN listen and lists IPv4 hints. The listen defaults to port **45118** and requires `Authorization: Bearer <pairingSecret>`; the browser extension keeps using the loopback service at `127.0.0.1:45117`.
- Settings → Triggers → Flagged Android apps stores Android package identities separately from macOS bundle IDs. `bun test` covers the pairing server 401/200 contract and the loopback regression; Android JVM tests cover hostname-match parity, delay-then-fire and the five-minute block clock cap.
- Page-content scanning for the Website-detection trigger (off by default). The extension scores each page against your keywords and locks when it matches; the page text stays in the browser. To limit false matches, one keyword is never enough (at least two different strong keywords plus a score threshold), body keywords count only when repeated 3+ times, keywords are whole-word, title/description/h1 hits count double, exclude words lower the score, and allowlisted sites are skipped. Adult-content self-labels (RTA label, `rating="adult"` meta) match on their own. Turning scanning off goes through the friction gate.
- Browser extension: content script on all http(s) pages. Reload open tabs after updating the extension.

## [0.2.0] - 2026-12-04
### Added
- Tray "Pause Monitoring" for 5, 10, 15, 20 or 30 minutes, behind the friction gate. The menu bar shows the time left and "Resume Monitoring Now" ends it early. Pauses longer than 30 minutes are rejected, including ones written into `config.json` by hand. A flagged site that is still open when the pause ends triggers again.
- Extension guard trigger (off by default): if Google Chrome runs without a heartbeat from the Siren Guard extension for the grace period (45–300s, default 90s), Chrome goes through the lock pipeline and is quit. A missing "Allow in Incognito" counts as unprotected. The Triggers section shows the extension's last check-in.
- Browser extension 0.2.0 sends a heartbeat every 20s, with a 30s `chrome.alarms` wake-up (new `alarms` permission).

### Changed
- Turning off Launch at Login (tray or Settings) now goes through the friction gate.

## [0.1.1] - 2026-11-20
### Removed
- Tray "Override for 1 hour" action and the 1-hour trigger suspension (`overrideUntil`)

## [0.1.0] - 2026-07-03
### Added
- Initial Siren Guard macOS menu-bar app with floating lock button, triggers, and dashboard settings
