// Page-content scoring for the content-keyword trigger.
//
// Shared by the extension (content script) and the desktop app (Node), so it
// must stay dependency-free and work as a plain browser script.
//
// A single word is never enough to trigger. A page matches when:
//   - it carries an adult-content self-label (RTA label or rating meta), or
//   - at least MIN_STRONG_KEYWORDS different strong keywords count AND the
//     combined score reaches the sensitivity threshold.
// A keyword counts when it is in the title, meta description or h1
// ("prominent", worth double) or appears at least MIN_BODY_OCCURRENCES times
// in the page text, so a passing mention is ignored. Each keyword scores once,
// however often it repeats. Weak keywords only add to the score. Each distinct
// exclude word found lowers the score.

const KEYWORD_WEIGHTS = { strong: 3, weak: 1 };
const PROMINENT_MULTIPLIER = 2;
const EXCLUDE_PENALTY = 2;
const MIN_STRONG_KEYWORDS = 2;
const MIN_BODY_OCCURRENCES = 3;
const SENSITIVITY_THRESHOLDS = { low: 12, medium: 8, high: 6 };
const MAX_KEYWORDS = 200;
const MAX_TERM_LENGTH = 80;

const RTA_LABEL = 'rta-5042-1996-1400-1577-rta';
const ADULT_RATINGS = ['adult', 'mature', 'rta'];

function defaultContentRules() {
  return {
    adultSignals: true,
    sensitivity: 'medium',
    keywords: [],
    excludeWords: [],
    allowlist: [],
  };
}

function cleanTerm(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, MAX_TERM_LENGTH);
}

function cleanHost(value) {
  if (typeof value !== 'string') {
    return '';
  }
  let host = value.trim().toLowerCase();
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^\/\//, '');
  host = host.split(/[/?#]/)[0].replace(/^\*\.?/, '').replace(/^www\./, '');
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(host)) {
    return '';
  }
  return host;
}

function uniqueBy(items, key) {
  const seen = new Set();
  return items.filter((item) => {
    const k = key(item);
    if (!k || seen.has(k)) {
      return false;
    }
    seen.add(k);
    return true;
  });
}

function normalizeContentRules(raw) {
  const base = defaultContentRules();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const keywords = Array.isArray(raw.keywords)
    ? raw.keywords
        .map((k) => {
          const entry = typeof k === 'string' ? { term: k } : k || {};
          return {
            term: cleanTerm(entry.term),
            weight: entry.weight === 'strong' ? 'strong' : 'weak',
          };
        })
        .filter((k) => k.term && k.term.replace(/\*/g, '').length > 0)
    : [];

  const excludeWords = Array.isArray(raw.excludeWords)
    ? raw.excludeWords.map(cleanTerm).filter(Boolean)
    : [];

  const allowlist = Array.isArray(raw.allowlist)
    ? raw.allowlist.map(cleanHost).filter(Boolean)
    : [];

  return {
    adultSignals: raw.adultSignals !== false,
    sensitivity: Object.prototype.hasOwnProperty.call(
      SENSITIVITY_THRESHOLDS,
      raw.sensitivity
    )
      ? raw.sensitivity
      : base.sensitivity,
    keywords: uniqueBy(keywords, (k) => k.term).slice(0, MAX_KEYWORDS),
    excludeWords: uniqueBy(excludeWords, (w) => w).slice(0, MAX_KEYWORDS),
    allowlist: uniqueBy(allowlist, (h) => h).slice(0, MAX_KEYWORDS),
  };
}

// Whole-word match. Spaces in a term match any whitespace; a trailing or
// leading `*` matches the rest of the word ("nud*" → nude, nudes, nudity).
const termRegexCache = new Map();

function termRegex(term) {
  if (termRegexCache.has(term)) {
    return termRegexCache.get(term);
  }
  const WORD = '[\\p{L}\\p{N}]';
  const body = term
    .split('*')
    .map((part) =>
      part
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/ /g, '\\s+')
    )
    .join(`${WORD}*`);
  let regex;
  try {
    regex = new RegExp(`(?<!${WORD})${body}(?!${WORD})`, 'iu');
  } catch {
    regex = null;
  }
  termRegexCache.set(term, regex);
  return regex;
}

function containsTerm(text, term) {
  return countTerm(text, term, 1) > 0;
}

// Counts whole-word occurrences, stopping at `limit`.
function countTerm(text, term, limit = Infinity) {
  const base = text ? termRegex(term) : null;
  if (!base) {
    return 0;
  }
  const regex = new RegExp(base.source, 'giu');
  let count = 0;
  while (count < limit && regex.exec(text)) {
    count += 1;
  }
  return count;
}

function isAllowlisted(hostname, allowlist) {
  const host = cleanHost(hostname || '');
  if (!host || !Array.isArray(allowlist)) {
    return false;
  }
  return allowlist.some((base) => host === base || host.endsWith(`.${base}`));
}

function hasAdultSignal(page) {
  const ratings = Array.isArray(page.ratings) ? page.ratings : [];
  for (const rating of ratings) {
    const value = String(rating || '').toLowerCase();
    if (value.includes(RTA_LABEL)) {
      return 'rta-label';
    }
    const tokens = value.split(/[\s,;]+/).filter(Boolean);
    if (tokens.some((t) => ADULT_RATINGS.includes(t))) {
      return 'adult-rating-meta';
    }
  }
  return null;
}

// page: { hostname, title, description, headings (h1 text), body,
//         ratings: string[] }
function scorePage(page, rules) {
  const normalized = normalizeContentRules(rules);
  const result = {
    matched: false,
    score: 0,
    threshold: SENSITIVITY_THRESHOLDS[normalized.sensitivity],
    signal: null,
    hits: [],
    excluded: [],
  };

  if (!page || typeof page !== 'object') {
    return result;
  }
  if (isAllowlisted(page.hostname, normalized.allowlist)) {
    result.allowlisted = true;
    return result;
  }

  if (normalized.adultSignals) {
    const signal = hasAdultSignal(page);
    if (signal) {
      result.matched = true;
      result.signal = signal;
      return result;
    }
  }

  const prominent = [page.title, page.description, page.headings]
    .filter(Boolean)
    .join('\n');
  const body = page.body || '';

  for (const { term, weight } of normalized.keywords) {
    const inProminent = containsTerm(prominent, term);
    if (
      !inProminent &&
      countTerm(body, term, MIN_BODY_OCCURRENCES) < MIN_BODY_OCCURRENCES
    ) {
      continue;
    }
    const points =
      KEYWORD_WEIGHTS[weight] * (inProminent ? PROMINENT_MULTIPLIER : 1);
    result.score += points;
    result.hits.push({ term, weight, prominent: inProminent, points });
  }

  for (const word of normalized.excludeWords) {
    if (containsTerm(prominent, word) || containsTerm(body, word)) {
      result.score -= EXCLUDE_PENALTY;
      result.excluded.push(word);
    }
  }

  const strongHits = result.hits.filter((h) => h.weight === 'strong').length;
  result.matched =
    strongHits >= MIN_STRONG_KEYWORDS && result.score >= result.threshold;
  return result;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    defaultContentRules,
    normalizeContentRules,
    scorePage,
    containsTerm,
    countTerm,
    isAllowlisted,
    hasAdultSignal,
    SENSITIVITY_THRESHOLDS,
    MIN_STRONG_KEYWORDS,
    MIN_BODY_OCCURRENCES,
  };
}
