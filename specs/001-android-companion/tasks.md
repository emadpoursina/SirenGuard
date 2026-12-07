---
description: "Task list for Android Companion (LAN Pairing + Offline Agent)"
---

# Tasks: Android Companion (LAN Pairing + Offline Agent)

**Input**: Design documents from `/specs/001-android-companion/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included. `plan.md` Technical Context, `research.md` §14, and the constitution HTTP-auth gate require Mac `bun test` pairing-server auth + loopback regression, plus Android JVM tests for hostname-match parity, delay-then-fire, and re-entry block / backward-clock cap. Device UAT stays in `quickstart.md` (not emulator-gated for merge).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

**Frozen v1**: Kotlin companion under `android/` in this repo; Mac LAN HTTP pairing (IP/hostname + code) on a **separate** listen from the extension loopback (`127.0.0.1:45117`). Last snapshot offline. No Device Admin, no cloud, no Firefox, no Play Store, no mDNS/QR, no TLS, no new npm packages.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Mac Electron stays at repo root (`main.js`, `store.js`, `website-server.js`, `renderer/`, `test/`).
- New Mac pairing: `pairing-server.js`, `test/pairing-server.test.js`.
- Android: `android/app/src/main/java/com/sirenguard/companion/{ui,pairing,snapshot,detection,match,consequence}/`.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Sideloadable Kotlin module and build hygiene without changing Mac lock/extension behavior

- [x] T001 Create Gradle project `android/settings.gradle.kts`, `android/build.gradle.kts`, `android/gradle.properties` (JDK 17, Android Gradle Plugin) and `android/gradle/wrapper/` so `cd android && ./gradlew :app:assembleDebug` is the sideload path
- [x] T002 Configure `android/app/build.gradle.kts` with `applicationId` `com.sirenguard.companion`, `minSdk 26`, `targetSdk 35`, `compileSdk 35`, AndroidX AppCompat/Core/Lifecycle; no Play services, no Device Admin library, no new npm packages
- [x] T003 [P] Add `android/app/src/main/AndroidManifest.xml` declaring `PACKAGE_USAGE_STATS`, `BIND_ACCESSIBILITY_SERVICE`, `SYSTEM_ALERT_WINDOW`, `FOREGROUND_SERVICE` / `specialUse` (API 34+), English app label; do not request Device Admin
- [x] T004 [P] Extend `.gitignore` for `android/.gradle/`, `android/build/`, `android/app/build/`, `android/local.properties`
- [x] T005 [P] Exclude `android/` from Electron packager globs in `package.json` `build.files` so Mac `bun start` / electron-builder stay unchanged

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Mac pairing schema and phone snapshot persistence that every story reads; MUST complete before user stories

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T006 Add electron-store defaults and accessors in `store.js`: `pairingLanEnabled` boolean default `false`; `pairingSecret` string **32 hex chars** generated with `crypto.randomBytes(16)` on first enable if empty; `pairingLanPort` number default `45118` and MUST NOT equal `websiteServerPort` (`45117`); `flaggedAndroidApps` array of `{ displayName, packageName }` distinct from macOS `app-detection.flaggedApps` (do not copy `bundleId`)
- [x] T007 Extend `test/00-store.test.js` for pairing defaults, regenerate-secret replaces the previous 32-hex value, and `flaggedAndroidApps` never contains macOS bundle IDs
- [x] T008 Expose pairing getters/setters and `settings:regenerate-pairing-secret` through existing Settings IPC in `main.js` and `settings-preload.js` without opening `website-server.js` to the LAN
- [x] T009 [P] Create Kotlin models in `android/app/src/main/java/com/sirenguard/companion/snapshot/SnapshotModels.kt`: `AndroidApp.displayName` human label; `AndroidApp.packageName` required (`com.example.app`); `Snapshot.schemaVersion` v1 = `1`; `syncedAt` ISO-8601; `androidApps` empty allowed; `websiteTargets` string[]; `appDetectionEnabled`/`websiteDetectionEnabled` booleans; `appDelaySec`/`websiteDelaySec` from Mac, default 10 if unset/invalid, MUST be `> 0`; `confirmationPhrase` may be empty (then phrase check skipped only if Mac `phraseRequired: Boolean(getConfirmationPhrase())`); `pauseMinutesAllowed` always `[5, 10, 15, 20, 30]` even if omitted; `ReminderCopy.caption` may be empty; `minWatchSec` default 10; `mediaKind` `"video"` \| `"image"` \| `"none"`
- [x] T010 Implement `android/app/src/main/java/com/sirenguard/companion/snapshot/SnapshotStore.kt` app-private JSON + `filesDir/reminder-media` (`MODE_PRIVATE`): persist only after HTTP 200; failed pull does not write; unknown major `schemaVersion` keep previous snapshot and surface error; unpaired MUST NOT invent apps/sites; forget pairing deletes PairingSession + Snapshot + media files (Mac unchanged)
- [x] T011 [P] Scaffold `MainActivity` plus empty packages `ui/`, `pairing/`, `snapshot/`, `detection/`, `match/`, `consequence/` under `android/app/src/main/java/com/sirenguard/companion/` so later story files have a compile target

**Checkpoint**: Foundation ready — `store.js` pairing fields exist; phone can persist an empty unpaired state; Gradle module compiles

---

## Phase 3: User Story 1 - Pair phone to Mac and copy lists (Priority: P1) 🎯 MVP

**Goal**: Operator enables a pairing-gated LAN listen on the Mac, types IP/hostname + code on the phone, GET-copies a snapshot, works offline from last snapshot, can forget pairing; extension stays on loopback

**Independent Test**: Pair with a valid IP and code, confirm lists appear on the phone, turn the Mac off or leave the LAN, confirm the last snapshot remains. Reject a wrong code. Confirm the browser extension still uses `127.0.0.1:45117`.

### Tests for User Story 1 ⚠️

> Write these tests FIRST, ensure they FAIL before implementation

- [x] T012 [P] [US1] Add contract tests in `test/pairing-server.test.js`: missing/malformed/wrong `Authorization` → **401** `{ "ok": false, "error": "unauthorized" }` and **no** list fields; secret as query param rejected; `GET /v1/health` and `GET /v1/snapshot` **200** with `Authorization: Bearer <pairingSecret>`; `GET /v1/reminder-media` 401 without auth, 404 when `mediaKind` `"none"`, 200 raw bytes ≤ 16 MiB with matching `Content-Type`; disabling LAN listen does **not** call `website-server.stop()`; `website-server.js` still binds `127.0.0.1` (`address.address === LOOPBACK`) and MUST NOT serve `/sites`, `/site-match`, `/heartbeat`, `/close-tab` on the pairing port

### Implementation for User Story 1

- [x] T013 [US1] Implement Node `http` `pairing-server.js` bind `0.0.0.0` default port `45118` when `pairingLanEnabled === true`; scheme HTTP (no TLS); compare secrets with `crypto.timingSafeEqual` on equal-length buffers (reject differing lengths without leaking); close this server only on disable; do not add routes to `website-server.js`
- [x] T014 [US1] Implement `GET /v1/health`, `GET /v1/snapshot`, `GET /v1/reminder-media` in `pairing-server.js` per `specs/001-android-companion/contracts/lan-pairing-http.md`: `androidApps` from `flaggedAndroidApps` only; `websiteTargets` from existing website-detection target strings (no page-content keyword objects); delays invalid → 10; video ≤ 16 MiB → `mediaKind` `"video"` else prefer still `"image"` else `"none"`; 404 unknown path / no media; 405 wrong method; 503 or connection refused when listen off
- [x] T015 [US1] Start/stop `pairing-server.js` from `main.js` on `pairingLanEnabled` without changing `websiteServer.start()` loopback bind on `127.0.0.1:45117`
- [x] T016 [US1] Add Settings → General LAN pairing UI in `renderer/sections/general.js`: enable/disable listen, show 32-character code, regenerate (invalidates new pulls; last phone snapshot stays until success), show port `45118`, IPv4 hint via `os.networkInterfaces()` (not mDNS/QR)
- [x] T017 [US1] Add Settings → Triggers **Flagged Android apps** editor in `renderer/sections/triggers.js` (`displayName` + `packageName` only; not macOS bundle IDs); keep existing macOS flagged-apps list unchanged
- [x] T018 [P] [US1] Implement `android/app/src/main/java/com/sirenguard/companion/pairing/PairingClient.kt`: `Authorization: Bearer <code>` header only; default port `45118`; pull on pair, process start, Activity `onStart`, explicit Refresh, and every **180 seconds** while running; failures leave previous snapshot
- [x] T019 [US1] Implement pairing screen in `android/app/src/main/java/com/sirenguard/companion/ui/PairingActivity.kt` (English): host (IP or hostname), optional port default `45118`, pairing code, Pair; success persists snapshot + session and shows last-synced; failure clear error and **do not** write a snapshot; persist `PairingSession.host`, `port` default `45118`, `pairingSecret`, `lastSyncedAt` ISO-8601 or null, `lastError` string or null with no lists attached in `android/app/src/main/java/com/sirenguard/companion/snapshot/PairingSession.kt`
- [x] T020 [US1] Implement status screen in `android/app/src/main/java/com/sirenguard/companion/ui/StatusActivity.kt`: last-synced debug, Refresh, Forget pairing (clears snapshot, stops detection, Mac unchanged), read-only Android app and website pattern counts; **MUST NOT** add/edit/delete lists; no panic button

**Checkpoint**: US1 independently testable — pair, offline snapshot, wrong code, forget pairing, extension still loopback

---

## Phase 4: User Story 2 - Break the loop for flagged apps (Priority: P2)

**Goal**: Usage Access delay-then-fire on flagged Android packages, then reminder overlay → Home → 5-minute re-entry block (relapse = immediate overlay). No Device Admin, no idle on Android.

**Independent Test**: Flag a test app on the Mac, sync, open it on the phone past the delay, confirm overlay → Home → 5-minute block; reopen during the block and confirm overlay again; wait out the block and confirm delay-then-fire returns.

### Tests for User Story 2 ⚠️

- [x] T021 [P] [US2] Add JVM tests in `android/app/src/test/java/com/sirenguard/companion/detection/DelayThenFireTest.kt`: stay in flagged package for `appDelaySec` (default 10, MUST be `> 0`) fires; leaving cancels pending fire; companion’s own package never counts as flagged
- [x] T022 [P] [US2] Add JVM tests in `android/app/src/test/java/com/sirenguard/companion/consequence/ReEntryBlockTest.kt`: `blockExpiresAt` = `now + 5 * 60 * 1000` even if Home fails; relapse same `identityKey` (`pkg:<packageName>`) overlay with no delay; if `now` jumps backward remaining = `min(blockExpiresAt - now, 5min)`; at most one overlay (`overlayVisible`)

### Implementation for User Story 2

- [x] T023 [US2] Implement delay-then-fire in `android/app/src/main/java/com/sirenguard/companion/detection/DelayThenFire.kt` using snapshot `appDelaySec` (default 10 if unset/invalid, MUST be `> 0`); if `appDetectionEnabled` is false, Usage Access path does not fire
- [x] T024 [US2] Implement Usage Access polling (~1s) via `UsageStatsManager.queryEvents` (`ACTIVITY_RESUMED` / `MOVE_TO_FOREGROUND`) in `android/app/src/main/java/com/sirenguard/companion/detection/UsageMonitor.kt`; Settings deep link when `PACKAGE_USAGE_STATS` denied — app detection off + in-app explanation; Chrome path unaffected; never Device Admin
- [x] T025 [US2] Implement reminder overlay `TYPE_APPLICATION_OVERLAY` in `android/app/src/main/java/com/sirenguard/companion/consequence/ReminderOverlay.kt`: caption + image/video from `filesDir/reminder-media`; skip disabled until clip ends **or** `minWatchSec` (default 10) when there is no clip / missing file treated as `mediaKind: "none"` but still wait `minWatchSec`; single overlay do not stack; missing overlay permission MUST NOT silently skip — explain; never Device Admin
- [x] T026 [US2] Implement `android/app/src/main/java/com/sirenguard/companion/consequence/ConsequenceController.kt`: after skip/dismiss `AccessibilityService.performGlobalAction(GLOBAL_ACTION_HOME)` then start 5-minute block (`reason` `app`, `identityKey` `pkg:<packageName>`); if Home fails still start the block and overlay-on-relapse; lock-screen takeover not required
- [x] T027 [US2] Implement persistent `specialUse` foreground service + notification (“monitoring is on”; tap opens status) in `android/app/src/main/java/com/sirenguard/companion/detection/MonitorService.kt`; detection MUST run while the companion UI is not in front; if the OS kills the service, next visible screen explains and offers Restore (no OEM battery-whitelist product surface)
- [x] T028 [US2] Add permission rows (Usage Access, display over other apps, Accessibility) with explanations + deep links on the status screen in `android/app/src/main/java/com/sirenguard/companion/ui/PermissionsUi.kt` per `contracts/android-companion-ui.md`

**Checkpoint**: US2 independently testable with a synced flagged package — overlay, Home, 5-minute block, relapse, always-on

---

## Phase 5: User Story 3 - Break the loop for Chrome sites (Priority: P3)

**Goal**: Chrome-only Accessibility host+path matching using Mac website target language; same overlay → Home → 5-minute block. Firefox and other browsers ignored. No fire when Chrome hides the URL.

**Independent Test**: Flag `example.com/shorts` on the Mac, sync, open that path in Chrome past the delay, confirm consequence; non-matching path does not fire; Firefox ignored.

### Tests for User Story 3 ⚠️

- [x] T029 [P] [US3] Add JVM parity tests in `android/app/src/test/java/com/sirenguard/companion/match/HostnameMatchTest.kt` covering the cases in `test/hostname-match.test.js`: www-strip, path prefix, `*` wildcards; query/hash not part of the match

### Implementation for User Story 3

- [x] T030 [US3] Port `siren-guard-extension/hostname-match.js` (`urlMatchesTarget` / `findMatchingTarget`) to `android/app/src/main/java/com/sirenguard/companion/match/HostnameMatch.kt` with the same README pattern language (`youtube.com`, `*.youtube.com`, `youtube.com/shorts`)
- [x] T031 [US3] Implement `android/app/src/main/java/com/sirenguard/companion/detection/ChromeAccessibilityService.kt` restricted to `com.android.chrome`; read omnibox `com.android.chrome:id/url_bar` and known fallbacks; empty/hidden URL (incognito, custom tab, reader) **do not fire**; ignore Firefox and other packages; if `websiteDetectionEnabled` is false, Chrome path does not fire
- [x] T032 [US3] Wire website delay-then-fire using snapshot `websiteDelaySec` (default 10, MUST be `> 0`) into `android/app/src/main/java/com/sirenguard/companion/detection/WebsiteMonitor.kt` then the same `ConsequenceController` (`reason` `site`, `identityKey` `site:<matchedTarget>` fallback host); relapse during block = immediate overlay
- [x] T033 [US3] When Accessibility is denied, keep Chrome URL detection off with in-app explanation in `android/app/src/main/java/com/sirenguard/companion/ui/PermissionsUi.kt`; Home may fail; app detection unaffected if Usage Access granted

**Checkpoint**: US3 independently testable — matching Chrome path fires; non-match and Firefox do not; hidden URL does not fire

---

## Phase 6: User Story 4 - Pause or quit behind the same friction as the Mac (Priority: P4)

**Goal**: Pause 5/10/15/20/30 minutes or quit only after snapshot confirmation phrase + 30-second countdown (Mac `FRICTION_COUNTDOWN_SEC`). Wrong phrase refused. No panic button.

**Independent Test**: Pause with the correct phrase and a 5-minute duration; no overlay during pause; resume or wait out; quit only after phrase + countdown; reject a wrong phrase.

### Implementation for User Story 4

- [x] T034 [US4] Implement friction UI in `android/app/src/main/java/com/sirenguard/companion/ui/FrictionGate.kt`: confirmation phrase from snapshot; **30-second** countdown; wrong phrase refuses and stay `monitoring`; empty phrase → phrase not required only when Mac `getConfirmationPhrase()` is empty
- [x] T035 [US4] Implement `android/app/src/main/java/com/sirenguard/companion/detection/PauseController.kt`: picker only `[5, 10, 15, 20, 30]` minutes (`pauseMinutesAllowed`); `untilEpochMs` from allowed minutes; cap remaining at 30 minutes (Mac `MAX_PAUSE_MS`); no overlay during pause; expire/resume returns delay-then-fire
- [x] T036 [US4] Implement Quit on the status screen in `android/app/src/main/java/com/sirenguard/companion/ui/StatusActivity.kt`: phrase + countdown then stop `MonitorService` and Accessibility monitoring until the user opens the app and starts again (still paired unless they forget pairing)

**Checkpoint**: US4 independently testable — pause durations, wrong phrase, quit friction; US1–US3 still work while monitoring

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Docs, changelog, and the named automated + quickstart checks

- [x] T037 [P] Document LAN pairing (port **45118**, loopback extension **45117**) and `cd android && ./gradlew :app:assembleDebug` sideload in `README.md`
- [x] T038 Record the Android companion + Mac pairing listen under `[Unreleased]` in `CHANGELOG.md` (Keep a Changelog; no version bump unless this change set is committed as a release)
- [x] T039 Run `bun test` (must include pairing-server 401/200 and loopback regression) from repo root
- [x] T040 Run `cd android && ./gradlew :app:test` for JVM tests (hostname match, delay-then-fire, re-entry block clock cap)
- [ ] T041 Walk `specs/001-android-companion/quickstart.md` UAT on one Mac + one phone (pair, offline, apps, Chrome, pause/quit, always-on); confirm out of scope: Device Admin, Play Store, Firefox, phone list editing, mDNS/QR, opening port 45117 on the LAN

> **T041 not run in this environment**: no physical Android phone is attached, so the device UAT is left for the operator. T001–T040 are implemented and their automated checks pass.
>
> **Converge iteration 2 (T042–T044)**: the three gaps were wired and covered by JVM tests — `ConsequenceController` is the single delay owner with per-detector reset (`android/app/src/test/java/com/sirenguard/companion/consequence/ConsequenceWiringTest.kt`), `WebsiteMonitor` is a pure match, and `ReminderOverlay` times the Skip unlock for stills (`ReminderSkipGateTest.kt`). `cd android && ./gradlew :app:test` passes; device UAT (T041) is still the operator’s step.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
  - Sequential recommended: P1 → P2 → P3 → P4 (overlay/Home/block from US2 is reused by US3)
  - US1 is independently deliverable as MVP without detection
- **Polish (Phase 7)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational — no dependency on US2–US4. MVP.
- **User Story 2 (P2)**: After Foundational; needs a US1 snapshot with `androidApps` for a real device test, but delay/block JVM tests can use fixtures
- **User Story 3 (P3)**: After Foundational; reuses US2 `ConsequenceController` / overlay; hostname match JVM tests are independent
- **User Story 4 (P4)**: After Foundational; pause/quit gates US2/US3 detection; can be coded against `PauseController` without waiting for Chrome if US2 overlay exists

### Within Each User Story

- Tests (where listed) MUST be written and FAIL before implementation
- Models before services
- Services before UI / HTTP wiring
- Story complete before moving to next priority unless staffing parallel stories after Foundational

### Parallel Opportunities

- T003, T004, T005 after T001/T002 skeleton
- T009 and T011 after T002
- T012 (Mac contract tests) in parallel with T018 (Kotlin client) once T006–T010 exist
- T021 and T022 in parallel
- T029 in parallel with T030’s failing tests
- T037 in parallel with T038

---

## Parallel Example: User Story 1

```bash
# Tests first:
Task: "Contract tests in test/pairing-server.test.js (401/200/loopback)"

# Then Mac server + Settings vs phone client (different files):
Task: "Implement pairing-server.js LAN HTTP"
Task: "PairingClient.kt Bearer GET + 180s poll"
Task: "Flagged Android apps list in renderer/sections/triggers.js"
```

## Parallel Example: User Story 2

```bash
Task: "DelayThenFireTest.kt"
Task: "ReEntryBlockTest.kt"
```

## Parallel Example: User Story 3

```bash
Task: "HostnameMatchTest.kt parity with test/hostname-match.test.js"
Task: "HostnameMatch.kt port of hostname-match.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Pair, wrong code, offline snapshot, forget pairing, `bun test` pairing + loopback
5. Sideload debug APK if ready to demo pairing only

### Incremental Delivery

1. Setup + Foundational → Gradle module + store schema
2. US1 → pairing MVP
3. US2 → app interruption
4. US3 → Chrome sites
5. US4 → pause/quit friction
6. Each story adds value without opening the extension port on the LAN

### Parallel Team Strategy

1. Team completes Setup + Foundational together
2. After Foundational:
   - Developer A: US1 Mac `pairing-server.js` + Settings
   - Developer B: US1 Android pairing UI + SnapshotStore client
   - After US1 snapshot exists: US2 overlay/block vs US3 hostname match can split, then join on `ConsequenceController`

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- [Story] label maps task to spec.md user stories US1–US4
- Do not merge LAN routes into `website-server.js`
- Do not use Device Admin, PIN lock, idle-on-Android, cloud, Firefox, Play Store, mDNS, QR, or TLS in v1
- Commit after each task or logical group (Conventional Commits) when the operator asks
- Stop at any checkpoint to validate the story independently

---

## Phase 8: Convergence

- [x] T042 Reset the live delay-then-fire state when the flagged app/site leaves the foreground or a pause starts, and keep it reset after a block expires, so leaving cancels the pending fire and the next visit waits the full delay, per FR-006, US2/AC5, `data-model.md` ("blocked + now >= blockExpiresAt → idle"): `ConsequenceController` now owns one `DelayThenFire` per detector (`onAppLeftForeground`, `onSiteLeftForeground`, `resetDelay`), cancels it on relapse and on `completeEpisode`, and `MonitorRuntime` no longer resets a dead local `DelayThenFire` field
- [x] T043 Apply the website delay exactly once and make block relapse immediate: `WebsiteMonitor.evaluate` must return the matched target without running its own delay, leaving `ConsequenceController.observe` as the single delay owner, per FR-007, FR-009, US3/AC1, US3/AC4: `WebsiteMonitor.evaluate(url, snapshot)` is now a pure `HostnameMatch` lookup and `MonitorRuntime.onChromeUrl` arms the delay only through `observe("site", …)`
- [x] T044 Enable Skip after `minWatchSec` for image reminders (a still has no clip), not only when no media view exists, per FR-008, US2/AC2, `contracts/android-companion-ui.md`: `ReminderOverlay` now times the Skip unlock whenever no playable video is showing (`waitsForClipEnd` / `minWatchMs`), so images, missing files and broken clips all release Skip after the watch window
