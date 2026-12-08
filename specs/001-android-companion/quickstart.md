# Quickstart: Android Companion

Personal sideload. No Play Store. Validate on one Mac + one phone on the same LAN.

## Prerequisites

- macOS with this repo; Bun; existing Siren Guard flow (`bun start`).
- `config.js` present (copy `config.example.js`) so loopback website-server still uses port **45117**.
- Android device or emulator, API 26+, USB debugging optional.
- JDK 17 and Android SDK for `android/` Gradle.
- Chrome on the phone (`com.android.chrome`). Firefox is ignored.
- System Settings on the Mac: existing Lock Screen prefs unchanged (Android does not lock the Mac).

## Mac: pairing listen

1. `bun start`
2. Settings → General: enable **LAN pairing**, confirm a 32-character code and port **45118**.
3. Confirm the Mac IPv4 (Settings hint or `ipconfig getifaddr en0`).
4. Optional: add a flagged **Android** package (not a macOS bundle ID) and keep existing website targets.

**Regression (SC-007):** Chrome extension on the Mac still talks to `127.0.0.1:45117`. Website detection on the Mac still fires as before. See [contracts/lan-pairing-http.md](./contracts/lan-pairing-http.md).

Automated:

```bash
bun test
```

Expect pairing-server tests: 401 without `Authorization`, 200 snapshot with Bearer secret, website-server still bound to loopback.

## Phone: sideload

```bash
cd android
./gradlew :app:assembleDebug
```

Install `app/build/outputs/apk/debug/app-debug.apk` (`adb install -r` or copy).

## Pair and snapshot (US1 / SC-001)

1. Open the companion. Enter Mac IP/hostname, port 45118, pairing code.
2. Grant nothing yet if you only check lists; pairing must store snapshot first.
3. Confirm last-synced and read-only app/site counts.
4. Turn the Mac off or leave Wi-Fi: last-synced remains; lists remain.
5. Wrong code: error, no snapshot.
6. Forget pairing: snapshot gone; Mac lists unchanged.

## Permissions then apps (US2)

1. Grant Usage Access, overlay, and (for Home) Accessibility as prompted.
2. Open a flagged Android app past `appDelaySec` (default 10s).
3. Overlay appears; skip stays blocked ~10s if no video (or until clip ends).
4. After skip: Home, then 5-minute block.
5. Reopen the same app during the block: overlay immediately.
6. Wait out the block: delay-then-fire returns.

## Chrome (US3)

1. Accessibility granted. Open Chrome (not Firefox) to a matching host/path from the snapshot.
2. Hold for `websiteDelaySec` → overlay → Home → 5-minute block.
3. Non-matching path: no fire.
4. If the omnibox URL is hidden: no website fire.

## Pause / quit (US4 / SC-006)

1. Pause 5 minutes with the exact confirmation phrase + 30s countdown: no overlay during pause.
2. Wrong phrase: refused.
3. Quit only after phrase + countdown.

## Always-on (SC-009)

With monitoring on, leave the companion. Hold a flagged app through the delay. Overlay must still appear.

## Offline (SC-002)

After a successful pair, airplane Mac or different Wi-Fi: detection still uses [data-model Snapshot](./data-model.md).

## Out of scope during this check

Device Admin, Play Store, Firefox, editing lists on the phone, mDNS/QR, opening port 45117 on the LAN.
