# Contract: Mac LAN pairing HTTP

Separate from `website-server.js` (loopback `127.0.0.1:45117`). This listen is pairing-gated and must not serve `/sites`, `/site-match`, `/heartbeat`, or `/close-tab`.

## Listen

| | |
|--|--|
| Bind | `0.0.0.0` |
| Default port | `45118` (`pairingLanPort`) |
| Scheme | HTTP (no TLS in v1) |
| Enable | `pairingLanEnabled === true` |
| Disable | Close this server only |

## Auth

Every snapshot/media request:

```
Authorization: Bearer <pairingSecret>
```

- Missing, malformed, or wrong secret → **401** `{ "ok": false, "error": "unauthorized" }` and **no** list fields.
- Compare secrets with `crypto.timingSafeEqual` after normalizing to equal-length buffers (reject differing lengths without leaking).
- Do not accept the secret as a query parameter.

## `GET /v1/health`

Auth required (same 401). Body: `{ "ok": true }`. Used by the phone to fail pairing before storing lists.

## `GET /v1/snapshot`

Auth required.

**200** example:

```json
{
  "schemaVersion": 1,
  "syncedAt": "2026-12-07T10:00:00.000Z",
  "appDetectionEnabled": true,
  "websiteDetectionEnabled": true,
  "appDelaySec": 10,
  "websiteDelaySec": 10,
  "androidApps": [
    { "displayName": "YouTube", "packageName": "com.google.android.youtube" }
  ],
  "websiteTargets": ["youtube.com/shorts", "*.reddit.com"],
  "confirmationPhrase": "break the loop",
  "pauseMinutesAllowed": [5, 10, 15, 20, 30],
  "reminder": {
    "caption": "Leave.",
    "minWatchSec": 10,
    "mediaKind": "image",
    "mediaContentType": "image/jpeg",
    "mediaBytes": 120000,
    "mediaSha256": null
  }
}
```

Rules:

- `androidApps` from Mac `flaggedAndroidApps` only (not macOS bundle IDs).
- `websiteTargets` from existing website-detection targets (strings).
- Delays from the corresponding Mac triggers; invalid → 10.
- Enabled flags from those triggers’ `enabled` fields.
- Do **not** include page-content keyword objects.
- If reminder video exists and size ≤ 16 MiB, `mediaKind` is `"video"`. If larger, prefer a still file if present (`"image"`), else `"none"`.
- If reminder is a photo, `mediaKind` is `"image"` (same size cap).
- `mediaKind` `"none"` → media GET may 404; phone still uses caption + `minWatchSec`.

## `GET /v1/reminder-media`

Auth required.

- **200** with `Content-Type` matching snapshot `mediaContentType`, raw bytes, ≤ 16 MiB.
- **404** if no media / kind `"none"`.
- **401** same as above (no bytes).

## Errors

| Status | When |
|--------|------|
| 401 | Bad/missing secret |
| 404 | Unknown path, or no media |
| 405 | Wrong method on a known path |
| 503 | `pairingLanEnabled` flipped off (connection refused is also acceptable) |

Unauthenticated listen on all interfaces is a **contract violation**.

## Non-goals (must stay on loopback server)

Extension continues to use `127.0.0.1` + `websiteServerPort` for `/health`, `/sites`, `/site-match`, `/heartbeat`, `/close-tab`. Enabling pairing must not change those bind address tests.
