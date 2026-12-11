# sirenGuard

macOS menu-bar utility with a floating lock button.

## Website target patterns

Flagged websites accept a hostname, an optional subdomain wildcard, and an optional path:

- `youtube.com` — any page on youtube.com
- `*.youtube.com` or `*youtube.com` — youtube.com and its subdomains
- `youtube.com/shorts` — only `/shorts` and pages under it
- `*youtube.com/shorts` — only Shorts on youtube.com and its subdomains
- `youtube.com/shorts*` — wildcard path match

## After a trigger

The consequence (close the matched tab then quit the browser that reported
it / quit the flagged app / re-entry block) starts as soon as the lock
pipeline starts.
The reminder overlay still waits for Continue before the Mac locks the
session. Flagged apps and sites stay blocked for 15 minutes; opening them
again during that window skips the cancel delay.

## Pausing monitoring

Tray → **Pause Monitoring** → 5 / 10 / 15 / 20 / 30 minutes. It needs the
confirmation phrase (Settings → Reminder). The wait before you can confirm is
one second per minute of pause (5 minutes → 5s, 30 minutes → 30s). Cmd+Q,
Dock Quit, and tray Quit do not exit the app; use pause, or Force Quit if you
really need the process gone.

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
