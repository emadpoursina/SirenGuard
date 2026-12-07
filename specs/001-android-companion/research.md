# Research: Android Companion (LAN Pairing + Offline Agent)

## 1. Where the Android app lives

- **Decision**: Kotlin app under `android/` in this repo. Gradle wrapper in `android/`. No second repository.
- **Rationale**: Frozen v1. One checkout builds Mac (`bun start`) and the sideload APK (`./gradlew :app:assembleDebug` from `android/`).
- **Alternatives considered**: Separate GitHub repo (rejected unless a hard blocker; none found). Flutter/React Native (rejected: extra toolchain, not Kotlin). Compose Multiplatform (rejected: Mac stays Electron).

## 2. Minimum / target Android SDK

- **Decision**: `minSdk 26` (Android 8), `targetSdk 35`, `compileSdk 35`, JDK 17.
- **Rationale**: Overlay windows need `TYPE_APPLICATION_OVERLAY` (API 26). Usage Access exists from API 21 but overlay + foreground service are the real floor. API 26 still covers personal sideload devices. Target 35 matches current Play-unrelated platform APIs without Play listing.
- **Alternatives considered**: minSdk 21 (overlay APIs differ; more branches). minSdk 29 only (cuts older phones without need).

## 3. Mac LAN listen vs extension loopback

- **Decision**: New Node `http` module `pairing-server.js` (name may be `lan-pairing-server.js`). Bind to `0.0.0.0` on a **different port** from `websiteServerPort` (default **45118**; loopback extension stays **45117** on `127.0.0.1` via existing `website-server.js`). Enable/disable from Settings. Requests without the pairing secret fail closed (401). Do not add routes to `website-server.js`.
- **Rationale**: Spec forbids opening the extension loopback port on the LAN. Existing `website-server.js` asserts `address === 127.0.0.1` after listen. Separate process object, separate port, existing tests remain the regression net for SC-007.
- **Alternatives considered**: Dual-bind the same server (rejected: one mistake exposes `/site-match`). mDNS/QR (out of scope). TLS (frozen: HTTP on home LAN). Bind only the current LAN unicast address (fragile on interface changes; pairing secret is the gate).

## 4. Pairing secret

- **Decision**: 32 hex characters (`crypto.randomBytes(16)`). Shown in Settings. Regenerable. Stored in `electron-store`. Phone sends `Authorization: Bearer <code>` plus the same value as query is **not** allowed (avoid logs). Compare with `crypto.timingSafeEqual` on equal-length buffers. Regeneration invalidates new pulls; last phone snapshot stays until a successful pull with the new code.
- **Rationale**: High-entropy, typeable once, no QR. Header-only reduces accidental proxy/log leakage vs query strings.
- **Alternatives considered**: 6-digit PIN (too weak on LAN). Mutual TLS (out of scope). mDNS TXT (out of scope).

## 5. Snapshot payload and media

- **Decision**: JSON snapshot (`schemaVersion: 1`) with Android apps, website target strings, delays, enabled flags, reminder metadata, confirmation phrase, `syncedAt`. Binary media via `GET /v1/reminder-media`. Cap **16 MiB**. If video exceeds cap or media is missing, snapshot sets `mediaKind: "none"` or `"image"` still if a still file exists; overlay skip wait stays `minWatchSec` (default 10). Do not copy page-content keyword rules.
- **Rationale**: Phone is GET-only. Large video is an edge case the spec already named. Keyword scanning is out of Android v1.
- **Alternatives considered**: Embed base64 in JSON (rejected: memory). ffmpeg still extraction (new dependency; rejected). Phone-side MediaMetadataRetriever on truncated video (fragile).

## 6. Pull cadence

- **Decision**: Pull on successful pair, companion launch / process start, Activity `onStart`, explicit Refresh, and every **180 seconds** while the companion process is running. Failures leave the previous snapshot. No push from Mac.
- **Rationale**: Spec said “on the order of a few minutes.” 3 minutes is enough for list edits without a Mac-side watcher.
- **Alternatives considered**: WebSocket (unnecessary). 30s poll (chatty on flaky Wi-Fi).

## 7. App detection (Usage Access)

- **Decision**: `PACKAGE_USAGE_STATS` + Settings deep link. Foreground package from `UsageStatsManager.queryEvents` (`ACTIVITY_RESUMED` / `MOVE_TO_FOREGROUND`), poll ~1s from a foreground service. Delay-then-fire: stay in a flagged package for `appDelaySec`; leaving cancels. Companion’s own package never counts as flagged. Do not use Device Admin.
- **Rationale**: Matches Mac delay-then-fire. Usage Access is the frozen app path.
- **Alternatives considered**: Accessibility-only app detection (less precise package identity). Accessibility + Usage both for apps (redundant).

## 8. Chrome URL detection (Accessibility)

- **Decision**: `AccessibilityService` restricted to `com.android.chrome`. Read the omnibox / URL bar node (`com.android.chrome:id/url_bar` and known fallbacks). Match host + path with a Kotlin port of `siren-guard-extension/hostname-match.js` (`urlMatchesTarget` / `findMatchingTarget`). If the URL is empty or not exposed (incognito, custom tab, reader), **do not fire**. Ignore Firefox and other packages.
- **Rationale**: Frozen Chrome-only, host + path, no fire when Chrome hides the URL.
- **Alternatives considered**: Notification listener (no URL). VPN/DNS (out of scope). Accessibility for all browsers (out of scope).

## 9. Overlay then Home then 5-minute block

- **Decision**: Full-screen overlay `TYPE_APPLICATION_OVERLAY` (`SYSTEM_ALERT_WINDOW`). After skip/dismiss: `AccessibilityService.performGlobalAction(GLOBAL_ACTION_HOME)`, then start a 5-minute block keyed by package and/or matched website target. Relapse: overlay immediately, no delay. If Home fails, still start the block and keep overlay-on-relapse. No PIN / Device Admin. Lock screen takeover not required. One overlay at a time.
- **Rationale**: Frozen consequence. Home is best-effort; block is the real loop-breaker.
- **Alternatives considered**: `moveTaskToBack` (does not leave Chrome). Killing the app (too aggressive, not specified).

## 10. Always-on while using other apps

- **Decision**: Persistent foreground service (type `specialUse` on API 34+) plus the AccessibilityService. Notification explains monitoring is on. If the OS kills the service, the next user-visible companion screen explains and offers Restore. Do not ship OEM battery-whitelist wizards as a product surface.
- **Rationale**: Spec: detection must not require the companion UI in front; manufacturer campaigns are not v1.
- **Alternatives considered**: WorkManager periodic (too sparse). Device Admin keep-alive (forbidden).

## 11. Pause / quit friction

- **Decision**: Same allowed minutes `[5, 10, 15, 20, 30]`, confirmation phrase from snapshot, **30-second** countdown (Mac `FRICTION_COUNTDOWN_SEC`). Wrong phrase refuses. Quit stops the service and accessibility monitoring until the user opens the app and starts again (still paired unless they forget pairing).
- **Rationale**: Spec: match Mac friction. Mac already uses 30s.
- **Alternatives considered**: Different countdown on phone (rejected). Panic button (not v1).

## 12. Persistence on phone

- **Decision**: App-private JSON snapshot + media file in `filesDir` (`MODE_PRIVATE`). Pairing host + secret in the same store. Forget pairing deletes files and stops detection. No cloud, no backup to Drive required.
- **Rationale**: Personal sideload device; EncryptedSharedPreferences would add AndroidX Security without a threat model that includes other apps on a locked personal phone.
- **Alternatives considered**: Room DB (overkill). EncryptedSharedPreferences (optional later).

## 13. Mac Settings for Android apps and pairing

- **Decision**: Triggers section: distinct **Flagged Android apps** list (`displayName` + `packageName`), not macOS bundle IDs. General (or a small Pairing block in General): LAN listen toggle, show current code, regenerate, show port and hint to type the Mac IP. Disabling LAN listen must not call `website-server.stop()`.
- **Rationale**: FR-015, FR-016. Operator types IP; Mac can show `os.networkInterfaces()` IPv4 as a hint, not as mDNS.
- **Alternatives considered**: Auto-fill from running Android (impossible from Mac). QR (out of scope).

## 14. Testing strategy

- **Decision**: Mac: `bun test` for pairing-server (401 without secret, 200 with secret, disable listen, loopback `website-server` still bound to `127.0.0.1`). Kotlin JVM unit tests for hostname match (parity with `test/hostname-match.test.js` cases), delay-then-fire, re-entry block including backward clock cap. No emulator required to merge pairing-server tests.
- **Rationale**: Contract tests on the Mac HTTP boundary; pure logic on the phone. Device grants are quickstart / UAT.
- **Alternatives considered**: Only manual APK testing (too late to catch auth holes).

## 15. Hard blockers

- None for putting Kotlin under `android/` in this repo.
- Chrome URL quality depends on Chrome’s accessibility tree; v1 already allows no-fire when the URL is hidden.
