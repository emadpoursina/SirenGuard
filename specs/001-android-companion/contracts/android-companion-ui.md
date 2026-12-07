# Contract: Android companion surfaces (v1)

English UI. No list editors on the phone.

## Pairing screen (unpaired or after forget)

- Fields: host (IP or hostname), optional port (default 45118), pairing code.
- Actions: Pair. On success, persist snapshot + session and show last-synced. On failure, clear error, **do not** write a snapshot.
- Wrong code / host not serving pairing HTTP: explicit error.

## Status screen (paired)

- Last-synced timestamp (debug).
- Refresh (manual pull).
- Forget pairing (clears snapshot, stops detection, Mac unchanged).
- Permission rows: Usage Access, Accessibility, Display over other apps — each with explanation + deep link when missing.
- Read-only counts: number of Android apps and website patterns in the snapshot (not editable).
- Pause: picker 5 / 10 / 15 / 20 / 30 minutes only, then phrase + 30s countdown.
- Quit: phrase + 30s countdown, then stop monitoring.
- No panic button. No add/edit/delete of apps or sites.

## Overlay

- Caption + image or video from snapshot media.
- Skip disabled until video completes **or** `minWatchSec` (~10s) when there is no clip.
- After skip/dismiss: Home, then 5-minute block (see data-model).
- Single overlay; do not stack.

## Monitoring notification

- Persistent while the foreground service is running.
- Copy: monitoring is on; not a lock-device control.
- Tapping opens the status screen.

## Permission denied behavior

- Missing Usage Access: app detection off + in-app explanation.
- Missing Accessibility: Chrome detection off + explanation; Home may fail.
- Missing overlay permission: do not silently skip the reminder; explain; never Device Admin.
