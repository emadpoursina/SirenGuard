# Feature Specification: Android Companion (LAN Pairing + Offline Agent)

**Feature Branch**: `android-companion`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "Resume from android-companion handoff. Sideloadable Android app that (1) detects flagged apps via Usage Access and Chrome URLs via Accessibility, (2) shows the reminder overlay then Home then 5-minute re-entry block, (3) pulls lists from the Mac using IP + pairing code and keeps working offline on the last snapshot. Extension stays on 127.0.0.1. No Device Admin lock, no cloud, no Firefox, no Play Store."

## Clarifications

### Session 2026-12-07

Frozen operator answers (encoded; not re-asked):

- Q: Should the phone keep working when the Mac is gone? → A: Standalone local Android agent; last snapshot offline.
- Q: Who owns lists? → A: Mac is source of truth; phone GET-copies; no phone editing in v1.
- Q: How do they pair? → A: IP or hostname plus pairing code; no mDNS or QR in v1.
- Q: How is the Mac exposed on the network? → A: Separate LAN HTTP listen gated by pairing secret; browser extension stays on `127.0.0.1`.
- Q: How are apps interrupted? → A: Usage Access; delay-then-fire like the Mac.
- Q: How are websites interrupted? → A: Accessibility, Chrome only, host + path; no Firefox; no Play Store.
- Q: What happens after a fire? → A: Reminder overlay, then Home, then a 5-minute re-entry block; relapse shows the overlay again; no Device Admin; no idle trigger on Android v1.
- Q: How do pause and quit work? → A: Confirmation phrase plus countdown like the Mac.
- Q: Is a manual panic button required? → A: Optional later; not in v1.
- Q: Where does the Android app live and in what language? → A: Kotlin under `android/` in this repo unless plan finds a hard blocker.
- Q: How is the app installed? → A: Sideload APK only.

Clarify session asked 0 new questions. Remaining gaps do not change v1 scope and are recorded as assumptions and requirements below (always-on while using other apps, forget pairing, English UI, no lock-screen takeover, no fire when Chrome hides the URL).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pair phone to Mac and copy lists (Priority: P1)

The operator already uses Siren Guard on a Mac. They install a personal Android companion on their own phone (sideload, not a store). On the Mac they open Settings and see a pairing code plus a LAN listen control. On the phone they type the Mac’s IP or hostname and that pairing code once. The phone copies the current flagged apps, website patterns, delay, and reminder (caption plus photo or a still if video is too large) and stores a local snapshot.

After pairing, the phone keeps using that snapshot when the Mac is asleep, off the LAN, or unreachable. When the Mac is reachable again, the phone refreshes the snapshot. The operator cannot edit lists on the phone in v1; they may see “last synced” for debugging.

The Chrome extension on the Mac continues to talk only to the existing loopback service. LAN access is a separate, pairing-gated listen; it is never an open unauthenticated port on every interface.

**Why this priority**: Without pairing and a snapshot, the phone cannot know what to watch and cannot work offline. This is the foundation for every later story.

**Independent Test**: Pair with a valid IP and code, confirm lists appear on the phone, turn the Mac off or leave the LAN, confirm the phone still has the last snapshot. Reject a wrong code. Confirm the browser extension still works on the Mac as before.

**Acceptance Scenarios**:

1. **Given** Siren Guard is running on the Mac with LAN pairing enabled and a pairing code shown in Settings, **When** the operator enters that IP/hostname and code on the phone, **Then** the phone stores a snapshot of flagged apps, website patterns, delays, and reminder metadata/media and shows a last-synced time.
2. **Given** a paired phone with a snapshot, **When** the Mac is asleep, powered off, or not on the home LAN, **Then** detection on the phone continues using the last snapshot and does not wait for the Mac.
3. **Given** a paired phone and a reachable Mac, **When** the operator changes lists or reminder content on the Mac, **Then** the next successful pull updates the phone snapshot; a failed pull leaves the previous snapshot unchanged.
4. **Given** the phone pairing screen, **When** the operator enters a wrong code or a host that is not offering the pairing-gated service, **Then** pairing fails with a clear error and no lists are stored.
5. **Given** the Mac browser extension, **When** LAN pairing is enabled, **Then** the extension still only uses the loopback service and its behavior is unchanged.
6. **Given** the phone, **When** the operator opens companion settings, **Then** they can see last-synced status but cannot add, edit, or delete flagged apps or sites in v1.
7. **Given** a paired phone, **When** the operator forgets pairing on the phone, **Then** the local snapshot is cleared, detection stops until they pair again, and the Mac lists are unchanged.

---

### User Story 2 - Break the loop for flagged apps (Priority: P2)

The operator grants Usage Access so the companion can see which app is in the foreground. They maintain an Android app list on the Mac (package identity plus a human-readable name). When a flagged app stays in the foreground for the same delay-then-fire window used on the Mac, the phone shows the reminder overlay (photo/video and caption). The operator can skip only after the clip finishes or after about 10 seconds. The companion then sends the device Home (leave the flagged app) and starts a 5-minute re-entry block.

If they open the same flagged app again during the block (relapse), the overlay appears again immediately—no extra delay, no grace. Device Admin / PIN lock is not used. Idle-at-desk locking is not part of Android v1.

**Why this priority**: App-level interruption is the core “break the loop” behavior on a phone.

**Independent Test**: Flag a test app on the Mac, sync, open it on the phone past the delay, confirm overlay → Home → 5-minute block; reopen during the block and confirm overlay again; wait out the block and confirm delay-then-fire returns.

**Acceptance Scenarios**:

1. **Given** Usage Access is granted and a flagged Android app is in the snapshot, **When** that app stays in the foreground for the configured delay, **Then** the reminder overlay appears.
2. **Given** the overlay is showing a video, **When** the clip ends or about 10 seconds have passed (whichever applies), **Then** skip is available; skip is not available before that.
3. **Given** the operator dismisses or skips the overlay, **When** the consequence runs, **Then** the device goes Home (leaves the flagged app) and a 5-minute re-entry block starts.
4. **Given** a re-entry block is active, **When** the operator opens a flagged app again, **Then** the overlay shows immediately with no delay-then-fire grace.
5. **Given** the 5-minute block has ended, **When** the operator opens a flagged app, **Then** delay-then-fire applies again as on the Mac.
6. **Given** Usage Access is not granted, **When** the operator uses the companion, **Then** app detection does not run and the phone explains that Usage Access is required; website detection (if permitted) is unaffected.
7. **Given** monitoring is on (not paused, not quit) and the companion’s own screen is not in front, **When** a flagged app stays in the foreground for the delay, **Then** the overlay still appears (detection is not limited to the companion UI).

---

### User Story 3 - Break the loop for Chrome sites (Priority: P3)

The operator grants Accessibility (and display-over-other-apps as needed for the overlay). They use Chrome only. The companion reads the current Chrome address at host + path granularity using the same pattern language as Mac website targets (`youtube.com`, `*.youtube.com`, `youtube.com/shorts`, wildcards as documented in the product README). Firefox and other browsers are out of scope. Play Store distribution is out of scope.

When a matching Chrome page stays in the foreground for the website delay, the same overlay → Home → 5-minute block consequence runs. Relapse during the block shows the overlay again with no grace. Page-content keyword scanning is not in Android v1.

**Why this priority**: Website Shorts/feeds are a primary distraction path; Chrome-only is enough for this personal install.

**Independent Test**: Flag `example.com/shorts` on the Mac, sync, open that path in Chrome on the phone past the delay, confirm consequence; open a non-matching path and confirm no fire; confirm Firefox is ignored.

**Acceptance Scenarios**:

1. **Given** Accessibility is granted and Chrome is in the foreground on a URL that matches a snapshot pattern (host + path), **When** the match holds for the configured website delay, **Then** the reminder overlay appears.
2. **Given** Chrome is on a host/path that does not match, **When** the operator browses, **Then** the companion does not fire.
3. **Given** Firefox or another browser is in the foreground, **When** a matching URL would exist in that browser, **Then** Android v1 does not detect it.
4. **Given** overlay then Home after a Chrome match, **When** the operator returns to the same matching URL during the 5-minute block, **Then** the overlay appears again immediately.
5. **Given** Accessibility is not granted, **When** the operator uses the companion, **Then** Chrome URL detection does not run and the phone explains that Accessibility is required.
6. **Given** Chrome is in the foreground but the current address is not exposed (for example a private tab), **When** the operator browses, **Then** Android v1 does not fire on that page.

---

### User Story 4 - Pause or quit behind the same friction as the Mac (Priority: P4)

The operator can pause monitoring for the same durations as the Mac (5 / 10 / 15 / 20 / 30 minutes) or quit the companion. Both require typing the confirmation phrase from Mac reminder settings (copied in the snapshot) and a countdown, matching Mac friction. A manual panic button is not required in v1.

**Why this priority**: Without friction, pause/quit would undo the whole product; it can ship after pairing and detection.

**Independent Test**: Pause with the correct phrase and a 5-minute duration; confirm no overlay during pause; resume or wait out the pause; quit only after phrase + countdown; reject a wrong phrase.

**Acceptance Scenarios**:

1. **Given** a confirmation phrase exists in the snapshot, **When** the operator pauses for an allowed duration and types the phrase, **Then** after the countdown, detection is suspended until the pause ends or they resume.
2. **Given** pause is active, **When** they open a flagged app or matching Chrome URL, **Then** the overlay does not fire until pause ends.
3. **Given** the operator types the wrong phrase, **When** they try to pause or quit, **Then** the action is refused.
4. **Given** the operator chooses quit, **When** they complete phrase + countdown, **Then** the companion stops monitoring.

---

### Edge Cases

- Mac unreachable after a successful pair: keep last snapshot; show last-synced; do not disable detection.
- Never paired / empty snapshot: do not invent lists; detection is idle; prompt to pair.
- Pairing code rotated on the Mac: next pull fails until the phone is updated with the new code; last snapshot remains in use until a successful pull.
- Reminder video too large for the phone: sync a still plus caption first; overlay still requires the ~10s skip wait when there is no clip.
- Overlay cannot appear (display-over-other-apps denied): do not silently skip the reminder; explain the missing permission; do not use Device Admin as a fallback.
- Home action fails: still start the 5-minute block and keep showing the overlay path on relapse; do not lock the device.
- Chrome custom tabs / PWAs: treat only the Chrome browser as in-scope; other Chrome-derived shells are not required in v1.
- Multiple matching apps/sites at once: one overlay at a time; do not stack.
- Clock change during the 5-minute block: block is wall-clock five minutes from Home; if time jumps backward, do not extend indefinitely—cap remaining block at five minutes.
- Operator types a hostname that resolves off-LAN: pairing/pull fails; snapshot unchanged.
- Companion UI is not in front: detection and consequence still run until pause or quit; if the OS stops monitoring, explain and prompt to restore; do not use Device Admin.
- Forget pairing on the phone: clear snapshot and stop detection; Mac is unchanged.
- Device is locked or the lock screen is showing: lock-screen takeover is not required; overlay applies during interactive use.
- Chrome hides the current URL: no website fire for that page.
- A native app (for example YouTube) is flagged only if it is on the Android app list; Chrome host/path rules do not apply inside other apps.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The companion MUST run as a standalone local agent on the operator’s Android phone: after a snapshot exists, detection and consequence MUST work with the Mac asleep, off the LAN, or without internet.
- **FR-002**: The Mac MUST remain the only place to create or edit flagged apps, website patterns, delays, reminder caption/media, and the confirmation phrase in v1. The phone MUST NOT offer list editing.
- **FR-003**: The phone MUST obtain lists by requesting them from the Mac after the operator enters IP or hostname plus a pairing code shown in Siren Guard Settings. mDNS and QR pairing are out of scope for v1.
- **FR-004**: The Mac MUST keep the existing browser-extension service bound to this computer only (loopback). List serving for the phone MUST be a separate, pairing-gated listen on the home LAN and MUST reject requests that do not present the pairing secret. An unauthenticated listen on all interfaces MUST NOT be used.
- **FR-005**: The phone MUST persist the last successful snapshot (apps, site patterns, delays, reminder assets/caption, confirmation phrase, last-synced time) and MUST keep using it when a pull fails.
- **FR-006**: The phone MUST detect flagged Android apps via Usage Access (foreground package) and MUST apply delay-then-fire using the delay copied from the Mac (same rule as Mac app-detection: stay in the flagged app for the delay, leave cancels the pending fire).
- **FR-007**: The phone MUST detect flagged websites only in Google Chrome, at host + path, using the same hostname/path pattern language as Mac website targets. Firefox, other browsers, Play Store install, VPN/DNS blocking, and page-content keywords are out of scope.
- **FR-008**: When a fire occurs, the phone MUST show the reminder overlay (photo or video plus caption). Skip MUST be available only after the clip ends or after about 10 seconds if there is no clip / skip-after-clip does not apply.
- **FR-009**: After the overlay, the phone MUST send the user Home (leave the current app/Chrome) and MUST start a 5-minute re-entry block. Relapse (flagged app or matching Chrome URL during the block) MUST show the overlay again immediately with no delay grace.
- **FR-010**: The phone MUST NOT use Device Admin, screen lock, or PIN lock as the consequence. Idle-at-desk locking MUST NOT be implemented on Android v1.
- **FR-011**: Pause (5 / 10 / 15 / 20 / 30 minutes only) and quit MUST require the snapshot confirmation phrase plus a countdown, matching Mac friction.
- **FR-012**: The phone MUST surface required OS permissions (Usage Access, Accessibility, display over other apps) with an explanation when missing. Detection that depends on a denied permission MUST stay off rather than failing closed into a device lock.
- **FR-013**: A debug “last synced” indicator MUST be visible on the phone. A manual panic button is optional later and MUST NOT block v1.
- **FR-014**: Distribution MUST be sideload APK only (local debug/release key). No Play Store listing in v1. No cloud account, sync, or telemetry beyond local operation.
- **FR-015**: The Mac MUST let the operator view/regenerate the pairing code and enable/disable the pairing-gated LAN listen from Settings. Disabling LAN listen MUST NOT stop the loopback extension service.
- **FR-016**: Android app identities on the Mac MUST be a distinct list from macOS app bundle IDs (label + Android package name) included in the payload the phone copies. Shared website patterns from the Mac website-detection list apply on the phone.
- **FR-017**: After the operator has paired and granted the needed permissions, detection and consequence MUST keep running while they use other apps, until they pause or quit. Detection MUST NOT require the companion’s own screen to stay in front.
- **FR-018**: The phone MUST let the operator forget pairing: that MUST clear the local snapshot and stop detection until they pair again, without changing lists on the Mac.

### Key Entities

- **Pairing session**: Mac address (IP or hostname), pairing secret/code, LAN listen on/off, last successful pull time.
- **Snapshot**: Copied flagged Android apps, website patterns, app delay, website delay, reminder caption and media (or still fallback), confirmation phrase, last-synced timestamp.
- **Flagged Android app**: Display name and package identity as maintained on the Mac.
- **Website target**: Hostname plus optional path/wildcard, same language as Mac website targets.
- **Consequence episode**: Overlay shown, Home issued, 5-minute re-entry block window, relapse overlay repeats.
- **Pause window**: Allowed duration, remaining time, friction (phrase + countdown) already satisfied.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time operator who already has Siren Guard on the Mac can pair a phone (IP/hostname + code) and obtain a usable snapshot in under 3 minutes, excluding OS permission grant dialogs.
- **SC-002**: After pairing, turning the Mac off or leaving the LAN does not stop phone detection: the last snapshot still drives overlay → Home → 5-minute block.
- **SC-003**: 100% of wrong pairing codes and unauthenticated LAN list requests fail closed (no lists returned; existing phone snapshot unchanged).
- **SC-004**: For a flagged app or matching Chrome URL held through the configured delay, the reminder is visible before Home; skip is not available in the first 10 seconds unless the clip has already ended.
- **SC-005**: Returning to a flagged app or matching Chrome URL within 5 minutes of Home shows the reminder again without a delay grace, on every relapse in a test session.
- **SC-006**: Pause and quit without the exact confirmation phrase fail 100% of attempts; allowed pause lengths are only 5, 10, 15, 20, or 30 minutes.
- **SC-007**: Enabling phone pairing does not change Mac extension behavior: the extension still reaches only the loopback service; website detection on the Mac still works as before pairing existed.
- **SC-008**: With Usage Access or Accessibility denied, the operator sees an in-app explanation and the companion does not lock the device or use Device Admin.
- **SC-009**: With monitoring on, a flagged app held through the delay still produces the reminder when the companion’s own screen is not in front.

## Assumptions

Frozen operator decisions (do not re-open):

- Standalone local Android agent; last snapshot offline.
- Mac is source of truth; phone GET-copies lists; no phone editing in v1.
- Pairing is IP/hostname + pairing code; no mDNS/QR in v1.
- Separate LAN HTTP listen gated by pairing secret; extension stays on loopback (`127.0.0.1`).
- Apps: Usage Access; delay-then-fire like Mac.
- Websites: Accessibility, Chrome only; host + path; no Firefox; no Play Store.
- Consequence: reminder overlay then Home then 5-minute re-entry block; relapse = overlay again; no Device Admin; no idle on Android v1.
- Pause/quit: confirmation phrase + countdown like Mac.
- Manual panic optional later, not required.
- Kotlin Android app lives in `android/` in this repo (no second repo unless plan finds a hard blocker).
- Sideload APK only.

Additional defaults used so specify can finish without a question loop:

- One personal Mac and one personal phone in v1; no multi-user or multi-phone management UI.
- Pairing code is a high-entropy secret generated on the Mac, shown in Settings, regenerable; regeneration invalidates the previous code for new pulls.
- Pull happens on pair, on companion launch/foreground, on an explicit Refresh, and periodically while the companion is running and the Mac is reachable (on the order of a few minutes). Exact interval is a plan detail.
- Android apps are a separate Mac-maintained list (not macOS bundle IDs). Website patterns are the existing Mac website-detection targets.
- Reminder video that exceeds a practical on-device size (plan may set a cap, e.g. tens of MB) falls back to a still + caption; overlay skip wait remains ~10s.
- Overlay uses display-over-other-apps plus Accessibility Home; if Home is denied, block + overlay-on-relapse still apply.
- Delay values come from the Mac app-detection and website-detection delays (Mac defaults are 10 seconds if unset).
- Pause durations match Mac: 5 / 10 / 15 / 20 / 30 minutes only.
- Relapse during the 5-minute block skips delay-then-fire (immediate overlay).
- Chrome means the Google Chrome app the operator uses; custom tabs and other browsers are not v1.
- No cloud, no analytics, no VPN/DNS blocking, no page-content keywords, no Firefox, no Play Store, no Device Admin.
- Build/run (for later plan): Gradle wrapper in `android/` producing a sideloadable APK; Mac still `bun start`. Specify does not implement those commands.
- Always-on means: while using other apps, until pause or quit. If the OS stops the companion, explain and prompt to restore. Manufacturer-specific battery-whitelist campaigns are not a v1 product surface.
- Forget pairing on the phone is in v1; reinstall is not the only way to unpair.
- Companion UI is English in v1 (same as the Mac product).
- Overlay and Home apply during interactive use; taking over the lock screen is not required.
- If Chrome does not expose the current URL, website detection does not fire on that page.
- Native apps are Usage Access targets only when listed as Android packages; website patterns apply only inside Chrome.
- Home LAN plus pairing secret is enough for v1; TLS on the pairing listen is not required (listen is HTTP as frozen).
- Minimum Android version is whatever supports Usage Access, Accessibility, and display-over-other-apps; exact SDK is a plan detail.

## Out of Scope

- Device Admin, PIN, or system lock as consequence
- Android idle trigger
- Phone-side list editing
- mDNS, QR, Bluetooth, or cloud pairing
- Opening the existing extension loopback port on the LAN
- Firefox and non-Chrome browsers
- Play Store / Play policy work
- Page-content keyword scanning on Android
- VPN, DNS, or firewall blocking
- Manual panic button (later)
- Multi-device fleet, accounts, or remote wipe
