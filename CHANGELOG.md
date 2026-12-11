# Changelog

## [Unreleased]

## [0.3.5] - 2026-12-11
### Fixed
- Website triggers quit the browser the extension reports (Brave, Chrome, Edge, and others), instead of a hardcoded Chrome/Brave list.

## [0.3.4] - 2026-12-11
### Fixed
- Website triggers also quit Brave Browser, not only Google Chrome.

## [0.3.3] - 2026-12-11
### Fixed
- Website triggers close the matched Chrome tab before quitting Chrome, so the tab is gone and session restore cannot bring it back.
- Chrome (and other flagged apps) are force-quit with `lsappinfo`/`killall` instead of AppleScript, which needs Automation permission the reminder overlay was covering.
- The Mac locks the session (loginwindow) instead of starting a screensaver that mouse movement dismisses.

## [0.3.2] - 2026-12-11
### Changed
- Browser extension talks to the desktop app at `http://127.0.0.1:45217` instead of a Caddy `*.localhost` hostname.

## [0.3.1] - 2026-12-11
### Fixed
- Quit and re-entry block start when the trigger fires, not after Continue on the reminder.

## [0.3.0] - 2026-12-11
### Changed
- After every trigger, the Mac locks once the reminder and consequence finish.
- Website triggers quit Google Chrome instead of closing only the matched tab.
- Re-entry block after a fall is 15 minutes (was 5).
- Pause Monitoring friction wait scales with the pause: one second per minute, capped at 30s. Quit and other gates stay at 30s.
- Graceful quit is blocked (Cmd+Q, Dock Quit, tray Quit). Pause Monitoring is the intended break. Force Quit or a terminal kill still stops the process.

### Added
- Spec Kit enrollment (`specify init` with Pi integration) so `/speckit-orchestrate` can run in this repo.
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
