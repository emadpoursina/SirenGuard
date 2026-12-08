# sirenGuard

macOS menu-bar utility with a floating lock button.

## Website target patterns

Flagged websites accept a hostname, an optional subdomain wildcard, and an optional path:

- `youtube.com` — any page on youtube.com
- `*.youtube.com` or `*youtube.com` — youtube.com and its subdomains
- `youtube.com/shorts` — only `/shorts` and pages under it
- `*youtube.com/shorts` — only Shorts on youtube.com and its subdomains
- `youtube.com/shorts*` — wildcard path match

## Pausing monitoring

Tray → **Pause Monitoring** → 5 / 10 / 15 / 20 / 30 minutes. It needs the
confirmation phrase (Settings → Reminder), like Quit. The wait before you can
confirm is one second per minute of pause (5 minutes → 5s, 30 minutes → 30s).

## Page-content scanning

Settings → Triggers → Website-detection → **Scan page content** also locks
when a page's text matches your keywords. The extension scans each page in the
browser and reports only "matched / not matched" to the app.

How a page is scored:

- A keyword counts if it is in the title, meta description or `h1` (double
  points), or appears at least 3 times in the page text. A passing mention in
  an article, footer or menu is ignored.
- Each keyword counts once, however often it appears: **strong** = 3,
  **weak** = 1. Weak keywords only add points.
- Each exclude word found subtracts 2.
- A page matches only with **at least two different strong keywords** and a
  score of 6 (high sensitivity), 8 (medium) or 12 (low).
- With **Match adult-content labels** on, a page with the RTA label or
  `<meta name="rating" content="adult">` matches on its own.
- Sites in **Never scan these sites** (and their subdomains) are skipped.

Pages *about* the topic, such as an encyclopedia article on pornography, are
dense with the same words and will match; allowlist those sites if needed.
A sex-education article with only "sex" repeated does not.

Keywords match whole words (`sex` does not match `Sussex`), phrases match
across whitespace, and `*` matches the rest of a word (`nud*`). Put ambiguous
words like `adult` in as weak, and add booking words such as `per night` or
`check-in` as exclude words.

The match still has to hold for the trigger's delay before the lock arms.
After updating the extension, reload tabs that were already open.

## Extension guard

The browser extension can always be turned off in `chrome://extensions`, so
the app checks for it instead. Turn on **Extension guard** in Settings →
Triggers: if Chrome runs without the extension checking in for the grace
period, Chrome is quit. In `chrome://extensions` → Siren Guard → Details,
turn on **Allow in Incognito**, or the guard treats Chrome as unprotected.
After updating the extension, click its reload button in `chrome://extensions`.

## Setup

```bash
bun install
```

## Run

```bash
bun start
```

## Android companion

The sideloadable companion lives in `android/` and pulls the Mac's flagged
Android apps, website patterns, delays and reminder copy over the home LAN.
After a successful pull it keeps working offline from the last snapshot.

- On the Mac: Settings → General → **Android LAN pairing**. Turn it on, then
  enter the shown Mac IPv4 address, port **45118**, and the 32-character code
  on the phone.
- The browser extension is unchanged: it still talks only to the local
  service at `127.0.0.1:45117`. The LAN pairing listen is a separate server
  and rejects every request without the bearer pairing code.
- Android apps are a separate list from macOS bundle IDs: Settings → Triggers
  → **Flagged Android apps** takes a display name and an Android package name
  (`com.google.android.youtube`).

Build and sideload the debug APK:

```bash
cd android
./gradlew :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Grant Usage Access (app detection), Accessibility (Chrome-only URL detection)
and display over other apps (reminder overlay) on the phone's status screen.
No Device Admin, no Play Store, no cloud, and no Firefox support in v1.
