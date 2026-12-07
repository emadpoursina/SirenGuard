# Data Model: Android Companion

## PairingSession (Mac)

Mac-owned pairing control plane. Not served as a nested object; fields live in `electron-store`.

| Field | Type | Rules |
|-------|------|--------|
| `pairingLanEnabled` | boolean | Default `false`. When false, LAN server is not listening. Loopback extension server is independent. |
| `pairingSecret` | string | 32 hex chars. Generated on first enable if empty. Regenerating replaces the value; in-flight clients fail until they type the new code. |
| `pairingLanPort` | number | Default `45118`. Must not equal `websiteServerPort` (`45117`). |
| `flaggedAndroidApps` | AndroidApp[] | Distinct from macOS `app-detection.flaggedApps`. |

**Validation**: Secret compared only with timing-safe equality. Disabled listen must not stop `website-server`.

**State**: `lan_off` → `lan_on` (listen + show code) → `lan_off`. `regenerate` stays in `lan_on` with a new secret.

## PairingSession (Phone)

| Field | Type | Rules |
|-------|------|--------|
| `host` | string | IP or hostname as typed. No mDNS discovery. |
| `port` | number | Default `45118`; operator may override if Mac port changed. |
| `pairingSecret` | string | Last code that produced a successful pull, or the code currently being tried. |
| `lastSyncedAt` | string (ISO-8601) or null | Set only after HTTP 200 snapshot. |
| `lastError` | string or null | Human-readable; no lists attached. |

**Forget pairing**: delete PairingSession + Snapshot + media files. Mac unchanged.

## Snapshot (Phone, copied from Mac)

Persisted after HTTP 200. Used for all detection while Mac is gone.

| Field | Type | Rules |
|-------|------|--------|
| `schemaVersion` | number | v1 = `1`. Unknown major version: keep previous snapshot, surface error. |
| `syncedAt` | string (ISO-8601) | Mac time at serve, or phone time if Mac omits it. |
| `androidApps` | AndroidApp[] | Empty allowed. |
| `websiteTargets` | string[] | Same pattern language as Mac website targets. |
| `appDetectionEnabled` | boolean | If false, Usage Access path does not fire. |
| `websiteDetectionEnabled` | boolean | If false, Chrome path does not fire. |
| `appDelaySec` | number | From Mac app-detection `delaySec`; default 10 if unset/invalid. Must be > 0. |
| `websiteDelaySec` | number | From Mac website-detection `delaySec`; default 10. Must be > 0. |
| `reminder` | ReminderCopy | Caption + media metadata. |
| `confirmationPhrase` | string | May be empty; then pause/quit countdown still runs but phrase check is skipped only if Mac also allows empty (Mac `phraseRequired: Boolean(getConfirmationPhrase())`). Match Mac: empty phrase → phrase not required. |
| `pauseMinutesAllowed` | number[] | Always `[5, 10, 15, 20, 30]` even if omitted. |

**Validation**: Never invent apps/sites when unpaired. Failed pull does not write. Forget pairing wipes snapshot.

## AndroidApp

| Field | Type | Rules |
|-------|------|--------|
| `displayName` | string | Human label in Mac Settings and phone debug. |
| `packageName` | string | Android package identity (`com.example.app`). Required for detection. |

macOS `bundleId` must not be copied into this list.

## WebsiteTarget

A single pattern string (`youtube.com`, `*.youtube.com`, `youtube.com/shorts`, …) as documented in the product README and implemented by `hostname-match.js`. Phone uses a Kotlin port with the same rules (www-strip, path prefix, `*` wildcards). Query/hash not part of the match.

## ReminderCopy

| Field | Type | Rules |
|-------|------|--------|
| `caption` | string | May be empty. |
| `minWatchSec` | number | Default 10. Skip unavailable until clip end **or** this many seconds if there is no clip. |
| `mediaKind` | `"video"` \| `"image"` \| `"none"` | From Mac reminder `mediaType` after size check. |
| `mediaContentType` | string or null | e.g. `video/mp4`, `image/jpeg`. |
| `mediaBytes` | number or null | Size of bytes the media endpoint will return. |
| `mediaSha256` | string or null | Optional integrity of the media file. |

On-device file: `filesDir/reminder-media` replaced only on successful media GET. Overlay reads that file; if missing, treat as `mediaKind: "none"` but still wait `minWatchSec`.

## ConsequenceEpisode

Runtime only (not synced).

| Field | Type | Rules |
|-------|------|--------|
| `reason` | `app` \| `site` | |
| `identityKey` | string | `pkg:<packageName>` or `site:<matchedTarget>` (fallback host). |
| `overlayVisible` | boolean | At most one overlay. |
| `homeIssued` | boolean | Best-effort. |
| `blockExpiresAt` | number (epoch ms) | `now + 5 * 60 * 1000` when Home path runs (even if Home fails). |

**Transitions**:

```text
idle → delayArmed (flagged foreground for delay) → overlay
overlay → (skip after clip|minWatch) → homeAttempt → blocked
blocked + relapse same identity → overlay (no delay)
blocked + clock jump backward → remaining = min(blockExpiresAt - now, 5min)
blocked + now >= blockExpiresAt → idle (delay-then-fire again)
pause/quit → idle (no overlay)
```

**Clock**: Wall-clock five minutes. If `now` jumps backward, remaining duration must not exceed five minutes.

## PauseWindow (Phone)

| Field | Type | Rules |
|-------|------|--------|
| `untilEpochMs` | number or null | Only from allowed minutes. Cap remaining at 30 minutes (same as Mac `MAX_PAUSE_MS`). |
| `frictionSatisfied` | boolean | Phrase + countdown completed for this action. |

**Transitions**: `monitoring` → `friction` → `paused` or `quit`. Wrong phrase → stay `monitoring`. Forget pairing → `unpaired` (detection off).

## PermissionState (Phone)

| Flag | Detection effect when denied |
|------|------------------------------|
| Usage Access | App detection off; explain in UI. Chrome path unaffected. |
| Accessibility | Chrome URL detection off; Home may fail; explain. App path unaffected if Usage Access granted. |
| Display over other apps | Overlay must not silently skip; explain; do not Device Admin. Block logic may still run if an in-app fallback is showing; prefer overlay. |

## Relationships

```text
Mac store ──GET /v1/snapshot──► Phone Snapshot ──► UsageMonitor / ChromeA11y
         ──GET /v1/reminder-media──► reminder file ──► Overlay
Phone PairingSession (host, secret) ──auth header──► Mac pairing-server
ConsequenceEpisode reads Snapshot delays/apps/targets only
```
