import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marketWatch, marketLine, MARKET_LINE } from '../src/stages/places.mjs';
import { KEPT_LINE } from '../src/dispatch.mjs';

// GET-GOING M9: the market watch, counts only. Synthetic: invented questions and .example sites.
const AT = '2026-12-22T11:00:00Z', canon = { ask: { url: 'https://mindmake.example/?start=1' }, publication: { url: 'https://letter.example' } };
const ago = n => new Date(Date.parse(AT) - n * 86400000).toISOString();
const probe = (days, q, sites, over = {}) => ({ product_slug: 'mindmake', subject_kind: 'venture', question: q, we_cited: false, run_at: ago(days), competitors_cited: sites, ...over });
const watch = (geo_probes, over = {}) => marketWatch({ context: { records: { geo_probes } }, canon, at: AT, ...over });

test('it counts answers, questions, citations and other sites, and which sites are new', () => {
  const m = watch([
    probe(1, 'Who can help a chief executive decide?', ['https://www.one.example/page', 'two.example', 'https://mindmake.example/x'], { we_cited: true }),
    probe(2, 'who can help a chief  executive decide?', ['https://one.example/other', 'https://three.example']),
    probe(20, 'An older question?', ['https://one.example']),
  ]);
  assert.deepEqual(m, { answers: 2, questions: 1, cited: 1, sites: 3, new_sites: 2 });
  assert.equal(marketLine(m), "Market watch: in the last 14 days AI assistants gave 2 answers to 1 buyer question. 1 cited Mindmake, and between them they pointed to 3 other sites, 2 of them not seen in the 14 days before. Counts only, no site named.");
  assert.ok(MARKET_LINE.test(marketLine(m)) && KEPT_LINE.test(marketLine(m)));
});

test('no site, and no question, is ever in the line', () => {
  const line = marketLine(watch([probe(1, 'A private question?', ['https://rival.example', 'other-rival.example'])]));
  assert.ok(!/rival|example|private/i.test(line), line);
});

test('how many are new is not known when the days before are empty or the served list was cut', () => {
  assert.equal(watch([probe(1, 'Q one here?', ['one.example'])]).new_sites, null);
  assert.match(marketLine(watch([probe(1, 'Q one here?', ['one.example'])])), /how many of them new not known/);
  const full = [probe(1, 'Q one here?', ['one.example']), ...Array.from({ length: 499 }, () => probe(20, 'Q two here?', ['two.example']))];
  assert.equal(watch(full).new_sites, null);
  assert.equal(watch(full.slice(0, 499)).new_sites, 1);
});

test('another venture, an unread canon and nothing served say nothing; an empty fortnight says so', () => {
  assert.equal(watch(undefined), null);
  assert.equal(watch([]), null);
  assert.equal(watch([probe(1, 'Q?', [])], { canon: null }), null, 'without the canon his own site could be counted as another');
  assert.equal(marketLine(null), null);
  assert.equal(watch([probe(1, 'Q?', ['a.example'], { product_slug: 'other' }), probe(1, 'Q?', ['b.example'], { subject_kind: 'person' })]).answers, 0);
  assert.match(marketLine(watch([probe(20, 'Q?', [])])), /no AI assistant's answer to a buyer question is on record in the last 14 days/);
});
