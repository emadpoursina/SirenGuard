import { test, expect } from 'bun:test';
import {
  scorePage,
  normalizeContentRules,
  containsTerm,
  isAllowlisted,
} from '../siren-guard-extension/content-match.js';

const rules = {
  adultSignals: true,
  sensitivity: 'medium',
  keywords: [
    { term: 'porn', weight: 'strong' },
    { term: 'xxx', weight: 'strong' },
    { term: 'nud*', weight: 'strong' },
    { term: 'sex', weight: 'strong' },
    { term: 'adult', weight: 'weak' },
    { term: 'hot', weight: 'weak' },
  ],
  excludeWords: ['per night', 'check-in', 'guests'],
  allowlist: ['booking.com'],
};

test('booking page with "2 adults" in title and body does not match', () => {
  const result = scorePage(
    {
      hostname: 'hotels.example.com',
      title: 'Hotel Rome – 2 adults, 1 child',
      description: 'Book a room for adult guests. Free check-in.',
      body: 'Adult price 120 EUR per night. Hot tub included.',
      ratings: [],
    },
    rules
  );
  expect(result.matched).toBe(false);
  expect(result.excluded.length).toBeGreaterThan(0);
});

test('a single strong keyword in a news headline does not match', () => {
  const result = scorePage(
    {
      hostname: 'news.example.com',
      title: 'Parliament debates online porn age checks',
      body: 'Lawmakers met on Tuesday to discuss the bill.',
      ratings: [],
    },
    rules
  );
  expect(result.hits).toHaveLength(1);
  expect(result.matched).toBe(false);
});

test('several strong keywords in the title match', () => {
  const result = scorePage(
    {
      hostname: 'bad.example',
      title: 'Free XXX porn videos',
      body: 'nude sex',
      ratings: [],
    },
    rules
  );
  expect(result.matched).toBe(true);
  expect(result.score).toBeGreaterThanOrEqual(result.threshold);
});

test('rating meta with adult or the RTA label matches without keywords', () => {
  const page = { hostname: 'x.example', title: 'Welcome', body: '', ratings: [] };
  expect(
    scorePage({ ...page, ratings: ['adult'] }, { ...rules, keywords: [] }).signal
  ).toBe('adult-rating-meta');
  expect(
    scorePage({ ...page, ratings: ['RTA-5042-1996-1400-1577-RTA'] }, rules).signal
  ).toBe('rta-label');
  expect(scorePage({ ...page, ratings: ['general'] }, rules).matched).toBe(false);
});

test('adult signals can be turned off', () => {
  const result = scorePage(
    { hostname: 'x.example', title: '', body: '', ratings: ['adult'] },
    { ...rules, adultSignals: false }
  );
  expect(result.matched).toBe(false);
});

test('allowlisted hosts and their subdomains are never matched', () => {
  const page = {
    hostname: 'www.booking.com',
    title: 'XXX porn nude',
    body: '',
    ratings: ['adult'],
  };
  const result = scorePage(page, rules);
  expect(result.matched).toBe(false);
  expect(result.allowlisted).toBe(true);
  expect(isAllowlisted('secure.booking.com', ['booking.com'])).toBe(true);
  expect(isAllowlisted('notbooking.com', ['booking.com'])).toBe(false);
});

test('keywords match whole words only', () => {
  expect(containsTerm('Visit Sussex this summer', 'sex')).toBe(false);
  expect(containsTerm('sextant for sale', 'sex')).toBe(false);
  expect(containsTerm('Sex education', 'sex')).toBe(true);
  expect(containsTerm('adult content here', 'adult   content')).toBe(false);
  expect(containsTerm('adult\ncontent here', 'adult content')).toBe(true);
});

test('wildcard matches the rest of a word', () => {
  expect(containsTerm('nudity warning', 'nud*')).toBe(true);
  expect(containsTerm('nudes', 'nud*')).toBe(true);
  expect(containsTerm('denude', 'nud*')).toBe(false);
});

test('works with non-Latin scripts', () => {
  expect(containsTerm('این یک متن سکسی است', 'سکسی')).toBe(true);
  expect(containsTerm('سکسیها', 'سکسی')).toBe(false);
});

test('sensitivity changes the threshold', () => {
  // Two strong keywords repeated in the body: 3 + 3 = 6.
  const page = {
    hostname: 'x.example',
    title: 'Videos',
    body: 'porn porn porn xxx xxx xxx',
    ratings: [],
  };
  expect(scorePage(page, { ...rules, sensitivity: 'high' }).matched).toBe(true);
  expect(scorePage(page, { ...rules, sensitivity: 'medium' }).matched).toBe(false);
  // One of them in the title: 6 + 3 = 9.
  const titled = { ...page, title: 'Free porn' };
  expect(scorePage(titled, { ...rules, sensitivity: 'medium' }).matched).toBe(true);
  expect(scorePage(titled, { ...rules, sensitivity: 'low' }).matched).toBe(false);
});

test('a keyword mentioned once or twice in the body is ignored', () => {
  const result = scorePage(
    {
      hostname: 'x.example',
      title: 'Parenting tips',
      body: 'Talk about porn once. Mention nudity and nudes. Sex sex.',
      ratings: [],
    },
    rules
  );
  expect(result.hits).toEqual([]);
  expect(result.matched).toBe(false);
});

test('weak keywords alone never match, however many', () => {
  const result = scorePage(
    {
      hostname: 'x.example',
      title: 'Hot adult girls',
      body: 'hot hot hot adult adult adult girls girls girls',
      ratings: [],
    },
    { ...rules, keywords: [...rules.keywords, { term: 'girls', weight: 'weak' }], sensitivity: 'high' }
  );
  expect(result.matched).toBe(false);
});

// Shape measured on en.wikipedia.org/wiki/Sex_education (Dec 2026):
// "sex" in title and 300+ times in the body, "porn" once, "girls" 6 times.
test('a sex-education article does not match', () => {
  const result = scorePage(
    {
      hostname: 'en.wikipedia.org',
      title: 'Sex education - Wikipedia',
      headings: 'Sex education',
      body: `${'sex '.repeat(300)} porn adult adult ${'girls '.repeat(6)}`,
      ratings: [],
    },
    { ...rules, keywords: [...rules.keywords, { term: 'girls', weight: 'weak' }] }
  );
  expect(result.matched).toBe(false);
});

// Shape measured on en.wikipedia.org/wiki/Pornography: an article about the
// topic itself is dense with every keyword and does match. Allowlist the
// site if that is unwanted.
test('an encyclopedia article about pornography matches unless allowlisted', () => {
  const page = {
    hostname: 'en.wikipedia.org',
    title: 'Pornography - Wikipedia',
    headings: 'Pornography',
    body: `${'porn '.repeat(78)} ${'nude '.repeat(6)} ${'sex '.repeat(66)} ${'adult '.repeat(43)}`,
    ratings: [],
  };
  expect(scorePage(page, rules).matched).toBe(true);
  expect(
    scorePage(page, { ...rules, allowlist: ['wikipedia.org'] }).matched
  ).toBe(false);
});

test('normalizeContentRules cleans and dedupes input', () => {
  const normalized = normalizeContentRules({
    sensitivity: 'bogus',
    keywords: ['  Porn ', { term: 'porn', weight: 'strong' }, { term: '*' }, null],
    excludeWords: ['Guests', 'guests', ''],
    allowlist: ['https://www.Booking.com/hotels', 'not a host', '*.example.com'],
  });
  expect(normalized.sensitivity).toBe('medium');
  expect(normalized.adultSignals).toBe(true);
  expect(normalized.keywords).toEqual([{ term: 'porn', weight: 'weak' }]);
  expect(normalized.excludeWords).toEqual(['guests']);
  expect(normalized.allowlist).toEqual(['booking.com', 'example.com']);
});
