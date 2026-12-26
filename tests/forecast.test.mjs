import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { forecast, forecastLine, forecastField, readingAge, readingDays, staleHold, FRESH_DAYS, FORECAST_LINE, SENDS_FLOOR, VERDICTS_FLOOR } from '../src/stages/forecast.mjs';
import { runDispatch } from '../src/dispatch.mjs';
import { directiveFixture } from './support/engine-protocol-service.mjs';
import { POLICY } from './helpers.mjs';

// GET-GOING M5: the forecast from real counts. Synthetic only: no people, ids or words.
const AT = '2026-12-22T11:00:00Z', DAY = 86400000;
const ago = n => new Date(Date.parse(AT) - n * DAY).toISOString();
const sends = (n, over = {}, age = 14) => Array.from({ length: n }, () => ({ mailbox: 'jonny', job: 'booked', sent_at: ago(age), ...over }));
const verdicts = (good, not) => [...Array(good).fill({ good: true }), ...Array(not).fill({ good: false })];
const read = (drafts, over = {}) => forecast({ drafts, verdicts: verdicts(4, 1), target: 2, at: AT, outcomes: true, ...over });
const booked = { replied_at: ago(10), booked_at: ago(9) };

test('the need comes from the rates seen, and the present pace either reaches the step or does not', () => {
  // 5 of 25 settled sends booked, 4 of 5 verdicts good: 2 good meetings need 2 / (0.2 x 0.8) = 12.5, so at least 13 sends.
  const settled = [...sends(20), ...sends(5, booked)];
  const slow = read([...settled, ...sends(12, {}, 2)]);
  assert.deepEqual([slow.sent, slow.replied, slow.booked, slow.last7, slow.need, slow.reaches, slow.reason], [25, 5, 5, 12, 13, false, null]);
  assert.equal(read([...settled, ...sends(13, {}, 2)]).reaches, true);
  assert.match(forecastLine(slow), /^Forecast: this week's step of 2 good meetings needs at least 13 sends at the rates seen; 12 sent in the last 7 days, so the present route does not reach it\. By lane: Jonny's box, pitches: 25 sent, 5 replied, 5 booked\.$/);
});

test('under a floor nothing is estimated: the need is not measured yet, with why', () => {
  const few = read(sends(SENDS_FLOOR - 1, booked));
  assert.deepEqual([few.need, few.reaches, few.reason], [null, null, 'sends_under_floor']);
  assert.match(forecastLine(few), /not measured yet, because a rate needs 20 sends at least 7 days old, and there are 19;/);
  const enough = sends(SENDS_FLOOR, booked);
  assert.equal(read(enough).need, 3);
  assert.deepEqual([read(enough, { verdicts: verdicts(VERDICTS_FLOOR - 1, 0) }).reason, read(enough, { verdicts: null }).reason], ['verdicts_under_floor', 'verdicts_unread']);
});

test('an unread input answers unknown, never zero', () => {
  assert.equal(forecast({ drafts: undefined, target: 1, at: AT }), null);
  assert.match(forecastLine(null), /^Forecast: unknown/);
  const enough = sends(SENDS_FLOOR, booked);
  const unserved = read(enough, { outcomes: false });
  assert.deepEqual([unserved.reason, unserved.need, unserved.reaches], ['outcomes_unserved', null, null]);
  assert.match(forecastLine(unserved), /20 sent, outcomes unknown/);
  assert.equal(read(enough, { target: null }).reason, 'step_unread');
});

test('sends that led to nothing give no number, and say so', () => {
  const none = read(sends(SENDS_FLOOR));
  assert.deepEqual([none.reason, none.need, none.reaches], ['nothing_came_of_it', null, false]);
  assert.match(forecastLine(none), /20 settled sends have led to no good meeting at the rates seen, so no number of sends is given/);
});

test('a send too fresh to have been answered, one from long ago and a show-notes note are in no rate', () => {
  const f = read([...sends(3, {}, 6), ...sends(2, {}, 57), ...sends(4, { job: 'show_notes' }), ...sends(1), { mailbox: 'krish', job: 'morning' }]);
  assert.deepEqual([f.sent, f.last7], [1, 3]);
});

test('lanes are kept whole inside the room the line has, and the rest are counted', () => {
  const f = read(['booked', 'guests', 'morning', 'row_press', 'executor', 'lane_a', 'new_job'].flatMap((job, i) => sends(9 - i, { job, mailbox: i % 2 ? 'krish' : 'jonny' })));
  assert.equal(f.slices.length, 7);
  const line = forecastLine(f, 300);
  assert.ok(line.length <= 300 && FORECAST_LINE.test(line));
  assert.match(line, /; and \d more\.$/);
  assert.ok(!/undefined|null/.test(forecastLine(f)));
});

const state = o => `<!-- north-star-state ${JSON.stringify(o)} --> **North Star number: U5.**`;
test('a reading eight days old says its age and why, and a settled count says nothing', () => {
  const now = state({ current: 0, current_as_of: '2026-12-14' });
  assert.deepEqual(readingAge({ now, today: '2026-12-22', missing: 'meetings_unanswered' }), ["the last measured reading is 8 days old, because last week's count is missing (meetings unanswered)"]);
  assert.deepEqual(readingAge({ now, today: '2026-12-22', missing: null }), []);
  assert.deepEqual(readingAge({ now: state({ current: null, current_as_of: null }), today: '2026-12-22', missing: 'ask_unanswered' }), ["the number has no measured reading on record, and last week's count is missing (ask unanswered)"]);
  for (const bad of ['', '<!-- north-star-state {broken} -->', state({ current: 1, current_as_of: '2026-12-23' })]) assert.deepEqual(readingAge({ now: bad, today: '2026-12-22', missing: 'x' }), [], 'an age that cannot be read is not guessed');
});

test('the forecast field says unknown wherever a number is null, as Control Center requires', () => {
  const week = { from: '2026-12-21', to: '2026-12-27' }, seen = { target: 2, sent: 40, booked: 4, last7: 12, good_rate: 0.5, need: 40, reaches: false, reason: null };
  const all = { total: 1, unanswered: 0 };
  const f = forecastField({ outlook: seen, count: all, ...week });
  assert.deepEqual([f.from, f.to, f.needed, f.happened, f.reaches], ['2026-12-21', '2026-12-27', 2, 1, 'no']);
  assert.deepEqual(f.inputs, [{ measure: 'emails sent in the last 7 days', needed: 40, happened: 12 }]);
  assert.match(f.basis, /^Of 40 emails .* 4 became a booked call, and 50 in 100 .* need at least 40 emails, and 12 were sent/);
  assert.equal(forecastField({ outlook: { ...seen, reaches: true }, count: all, ...week }).reaches, 'yes');
  for (const [outlook, count] of [[{ ...seen, need: null, reaches: null, reason: 'sends_under_floor' }, all], [{ ...seen, target: null, need: null, reaches: null, reason: 'step_unread' }, all], [{ ...seen, need: null, reaches: false, reason: 'nothing_came_of_it' }, all], [seen, null], [seen, { total: 1, unanswered: 1 }]]) {
    const x = forecastField({ outlook, count, ...week });
    assert.ok([x.needed, x.happened, x.inputs[0].needed].includes(null)); assert.equal(x.reaches, 'unknown');
  }
  assert.equal(forecastField({ outlook: seen, count: { total: 1, unanswered: 1 }, ...week }).happened, null, 'a part count is not the count');
  assert.equal(forecastField({ outlook: null, count: all, ...week }), null);
});

test('a reading past two weeks, or never taken, is a hold with its age; a fresh or undatable one is not', () => {
  assert.equal(staleHold({ days: FRESH_DAYS }, 'good_meetings'), null);
  assert.equal(staleHold({ days: FRESH_DAYS + 1 }, 'good_meetings').age_days, 15);
  assert.equal(staleHold({ days: null }, 'good_meetings').age_days, null);
  assert.equal(staleHold(null, 'good_meetings'), null);
  assert.equal(readingDays({ now: '', today: '2026-12-22', missing: 'x' }), null);
});

for (const served of [false, true]) test(`in a run, the forecast shares the sends line and an old reading leads${served ? ', and both reach Control Center as fields' : ', and no field goes out unserved'}`, async () => {
  const reports = [];
  const cc = {
    recordAttempt: async () => ({ ok: true }), directive: async () => directiveFixture(),
    capabilities: async () => ({ activation: { activated_on: '2026-10-18' }, schema_versions: ['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.6.0', '1.7.0', '1.8.0', '1.9.0', '1.10.0', ...(served ? ['1.62.0'] : [])], features: { context: true, meetings: true, mail_outcomes: true, ...(served ? { forecast: true, reading_stale: true } : {}) } }),
    decisions: async () => [], outcomes: async () => { throw new Error('not served'); },
    context: async () => ({ ok: true, context: { schema_version: '1.10.0', engine_id: 'growth-mindmake', product_slug: 'mindmake', observed_at: AT, coverage: [{ source: 'drafts', available: true, complete: true, reason: null }], records: { drafts: sends(3), advisory: [], visibility: [], guests: [] }, network: [], feedback: [], meetings: [] } }),
    postReport: async r => { reports.push(r); return { accepted: true, run_id: r.run_id, payload_sha256: r.payload_sha256, replayed: false }; },
    readReport: async () => ({ payload_sha256: reports[0].payload_sha256, report: reports[0] })
  };
  await runDispatch({ cc, source: async () => ({ hold: { reason: 'none', detail: 'none' } }), policy: POLICY, registry: {}, mode: 'synthetic', attemptId: 'gma-synthetic-12345678', clock: () => AT, stateReader: async () => ({ getGoing: '', now: state({ current: 0, current_as_of: served ? '2026-12-01' : '2026-12-14' }) }) });
  const lines = reports[0].activity.map(a => a.line);
  assert.match(lines[0], served ? /the last measured reading is 21 days old, because/ : /^Gap: .* Behind it: the last measured reading is 8 days old, because/);
  assert.equal(lines.filter(l => l.includes('Forecast: ')).length, 1);
  assert.match(lines.find(l => l.includes('Forecast: ')), /not measured yet, because a rate needs 20 sends .*Jonny's box, pitches: 3 sent, 0 replied, 0 booked\.$/);
  const [good] = reports[0].objectives, stale = reports[0].holds.filter(h => h.reason === 'reading_stale');
  if (!served) { assert.equal(good.forecast, undefined); assert.deepEqual(stale, []); return; }
  assert.equal(reports[0].schema_version, '1.62.0');
  assert.deepEqual([good.key, good.forecast.reaches, good.forecast.inputs[0].needed], ['good_meetings', 'unknown', null]);
  assert.deepEqual([reports[0].holds[0].reason, stale[0].objective_key, stale[0].age_days], ['reading_stale', 'good_meetings', 21]);
});

test('the revenue desk names the forecast beside the assumed figure', async () => {
  const desk = JSON.parse(await readFile(new URL('../config/revenue-desk.json', import.meta.url), 'utf8'));
  assert.deepEqual([desk.throughput.measured.file, desk.throughput.measured.export], ['src/stages/forecast.mjs', 'forecast']);
});
