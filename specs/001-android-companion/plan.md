# Implementation Plan: Android Companion (LAN Pairing + Offline Agent)

**Branch**: `android-companion` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-android-companion/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command; its definition describes the execution workflow.

## Summary

Sideload a Kotlin companion under `android/` that GET-copies lists from the Mac over a **pairing-gated LAN HTTP** listen (IP/hostname + code), then detects flagged apps (Usage Access) and Chrome URLs (Accessibility) **offline from the last snapshot**. Consequence is reminder overlay → Home → 5-minute re-entry block. The existing browser extension stays on `127.0.0.1:45117`. No Device Admin, no cloud, no Firefox, no Play Store.

## Technical Context

**Language/Version**: Mac: JavaScript (existing Electron/CommonJS). Android: Kotlin, JDK 17, minSdk 26, targetSdk 35.

**Primary Dependencies**: Mac: existing Node `http` (no new npm package). Android: AndroidX AppCompat/Core/Lifecycle, Gradle AGP; no Device Admin library; no Play services.

**Storage**: Mac `electron-store` adds pairing + `flaggedAndroidApps`. Phone: app-private JSON snapshot + reminder media file.

**Testing**: Mac `bun test` (pairing-server auth + loopback regression). Android JVM unit tests (hostname match parity, delay-then-fire, re-entry block / clock cap). Device UAT via [quickstart.md](./quickstart.md).

**Target Platform**: macOS Siren Guard + personal Android 8+ phone (sideload APK). Home LAN HTTP.

**Project Type**: Desktop app (existing) + Android companion module in the same repo.

**Performance Goals**: Pair + snapshot in under 3 minutes excluding OS permission dialogs (SC-001). Overlay before Home on a held flagged app/site after the configured delay. Usage poll ~1s. Snapshot pull every 180s when reachable.

**Constraints**: Frozen v1: last snapshot offline; Mac source of truth; IP+code pairing; separate LAN listen; Usage Access + Chrome Accessibility; overlay then Home then 5-min block; no Device Admin; no idle on Android; no cloud; no Firefox; no Play Store; no TLS required; no mDNS/QR; extension remains loopback.

**Scale/Scope**: One personal Mac + one personal phone. Four user stories (pair, apps, Chrome, pause/quit). New `android/` tree plus Mac pairing server + Settings.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the stock template (no project-specific gates). Enforce **this repo’s real rules**: `.specs-fire/standards/constitution.md`, `.cursor/rules/ai-rules.mdc`, and frozen spec.

| Gate | Pre-research | Post-design |
|------|----------------|-------------|
| No new npm dependencies without approval | PASS — pairing uses Node `http` like `website-server.js` | PASS |
| Plain JS in Electron; Kotlin only under `android/` | PASS | PASS — no TypeScript |
| Do not bind extension loopback to LAN | PASS | PASS — separate server, port 45118; contract forbids extension routes |
| No Device Admin / PIN lock / idle on Android | PASS | PASS — overlay + Home + block only |
| No cloud, accounts, telemetry, Play Store | PASS | PASS — sideload, local files |
| Security-sensitive IPC/HTTP reviewed via tests | PASS if pairing 401 tests land with the server | PASS — contract + bun tests named |
| Conventional commits / no secrets in repo | PASS — pairing secret is generated at runtime in store, not committed | PASS |
| YAGNI vs spec | Android module is required by frozen spec, not an extra product | PASS — complexity row below |

**Gate result**: PASS. No unjustified violations.

## Project Structure

### Documentation (this feature)

```text
specs/001-android-companion/
├── plan.md              # This file
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   ├── lan-pairing-http.md
│   └── android-companion-ui.md
└── spec.md
```

`tasks.md` is **not** created in this stage.

### Source Code (repository root)

```text
# Existing Mac (unchanged bind for the extension)
main.js
store.js
website-server.js          # 127.0.0.1:45117 only
siren-guard-extension/
renderer/sections/general.js
renderer/sections/triggers.js
test/

# New Mac pairing (names may vary slightly at implement)
pairing-server.js          # LAN HTTP, auth required
test/pairing-server.test.js

# New Android module
android/
├── settings.gradle.kts
├── build.gradle.kts
├── gradle/wrapper/
└── app/
    ├── build.gradle.kts
    └── src/
        ├── main/
        │   ├── AndroidManifest.xml
        │   └── java/com/sirenguard/companion/
        │       ├── ui/                 # pair, status, pause/quit, permissions
        │       ├── pairing/            # HTTP client
        │       ├── snapshot/           # persist last snapshot
        │       ├── detection/          # usage poll, Chrome a11y
        │       ├── match/              # hostname/path port of hostname-match.js
        │       └── consequence/        # overlay, Home, 5-min block
        └── test/java/...               # JVM unit tests
```

**Structure Decision**: Keep the Electron app at repo root. Add `android/` as the Kotlin companion (frozen). Do not open a second Git repo. Do not merge LAN routes into `website-server.js`.

```mermaid
flowchart LR
  subgraph mac [Mac]
    Settings[Settings]
    Store[electron-store]
    Loopback[website-server 127.0.0.1:45117]
    Lan[pairing-server 0.0.0.0:45118]
    Ext[Chrome extension]
    Settings --> Store
    Store --> Lan
    Store --> Loopback
    Ext --> Loopback
  end
  subgraph phone [Android]
    Client[LAN GET client]
    Snap[Last snapshot]
    Usage[Usage Access]
    A11y[Chrome Accessibility]
    Overlay[Overlay then Home]
    Client --> Snap
    Snap --> Usage
    Snap --> A11y
    Usage --> Overlay
    A11y --> Overlay
  end
  Client -->|"Bearer pairing secret"| Lan
```

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Second codebase (`android/`) in a Mac Electron repo | Frozen v1: Kotlin companion in this repo | A second Git repo was allowed only on a hard blocker; none found. JS-only “phone” apps cannot use Usage Access / Accessibility. |

## Phase 0 / Phase 1 outputs

- [research.md](./research.md) — unknowns resolved (SDK, ports, auth, cadence, media cap, FGS).
- [data-model.md](./data-model.md)
- [contracts/lan-pairing-http.md](./contracts/lan-pairing-http.md)
- [contracts/android-companion-ui.md](./contracts/android-companion-ui.md)
- [quickstart.md](./quickstart.md)
