import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFreeTimes, pickTimes, replyWords, replyTimesCount, zoneName } from '../src/stages/replies.mjs';

// GET-GOING M4a: his answer with free times, built and off. Synthetic windows only: no person, no calendar entry.
const AT = '2027-01-04T09:00:00Z', ON = { features: { free_times: true } }; // a Monday
const day = (date, ...windows) => ({ date, windows: windows.map(([a, b]) => ({ start: `${date}T${a}:00Z`, end: b === '24:00' ? new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString() : `${date}T${b}:00Z` })) });
const context = (days, cover = { complete: true, reason: null }) => ({ free_times: days && { tz: 'UTC', hours: null, days }, coverage: [{ source: 'free_times', available: true, ...cover }] });
const WEEK = ['04', '05', '06', '07', '08', '09', '10', '11', '12', '13'].map(d => day(`2027-01-${d}`, ['00:00', '24:00']));
const windows = days => readFreeTimes(context(days), ON).windows;
const pick = (days, zone) => pickTimes({ windows: windows(days), zone, at: AT });

test('times are in their working hours, one a day, a day away or more, with the zone named', () => {
  const ny = pick(WEEK, 'America/New_York');
  assert.deepEqual(ny.times.map(t => t.words), ['Tuesday 5 January at 09:00', 'Wednesday 6 January at 13:00', 'Thursday 7 January at 09:00']);
  assert.equal(ny.times[0].start, '2027-01-05T14:00:00.000Z');
  const sydney = pick(WEEK, 'Australia/Sydney');
  assert.equal(sydney.times.length, 3);
  assert.ok(sydney.times.every(t => { const h = Number(t.words.slice(-5, -3)); return h >= 9 && h < 17; }));
  assert.equal(zoneName(ny.zone), 'New York time');
});

test('when their zone is not known the times are written in London time, and said to be', () => {
  for (const zone of [null, undefined, 'Mars/Olympus', 'EST']) {
    const p = pick(WEEK, zone);
    assert.equal(p.zone, 'Europe/London');
    assert.deepEqual(p.times.map(t => t.words), ['Tuesday 5 January at 14:00', 'Wednesday 6 January at 16:00', 'Thursday 7 January at 14:00']);
  }
});

test('a weekend, a busy hour and a window shorter than the call are never offered, and one time alone is none', () => {
  assert.deepEqual(pick([day('2027-01-09', ['09:00', '17:00']), day('2027-01-10', ['09:00', '17:00'])], 'Europe/London').times, []);
  assert.deepEqual(pick([day('2027-01-05', ['11:15', '12:15'])], 'Europe/London').times, [], 'one day is one time, and one time is no choice');
  const two = pick([day('2027-01-05', ['11:15', '12:15']), day('2027-01-06', ['10:15', '10:45'], ['15:30', '16:00'])], 'Europe/London');
  assert.deepEqual(two.times.map(t => t.words), ['Tuesday 5 January at 11:30', 'Wednesday 6 January at 15:30']);
});

test('an unserved, unread or part-read calendar offers nothing and says why', () => {
  assert.equal(readFreeTimes(context(WEEK), {}).reason, 'free_times_not_served');
  assert.deepEqual([readFreeTimes(context(null, { complete: false, reason: 'free_times_stale' }), ON).reason, readFreeTimes({}, ON).reason], ['free_times_stale', 'free_times_unread']);
  const part = readFreeTimes(context(WEEK, { complete: false, reason: 'calendar_not_all_read' }), ON);
  assert.deepEqual([part.state, part.reason, part.windows], ['unread', 'calendar_not_all_read', []]);
  assert.deepEqual(replyTimesCount({ context: context(WEEK), capabilities: ON, at: AT }), { shadow: true, times: 3, reason: null });
  assert.deepEqual(replyTimesCount({ context: context([]), capabilities: ON, at: AT }), { shadow: true, times: 0, reason: 'too_few_free' });
  assert.deepEqual(replyTimesCount({ context: {}, capabilities: {}, at: AT }), { shadow: true, times: null, reason: 'free_times_not_served' });
});

test('the words name the zone, carry one question and are never written without a choice of times', () => {
  const { zone, times } = pick(WEEK, 'America/New_York'), body = replyWords({ first: 'Dana', zone, times });
  assert.equal(body, "Hi Dana,\n\nHappy to talk it through. Would any of these work for you (New York time)?\n\nTuesday 5 January at 09:00\nWednesday 6 January at 13:00\nThursday 7 January at 09:00\n\nIf none do, send me two that suit you and I'll make one work.\n\nKrish");
  assert.equal(body.split('?').length, 2);
  assert.equal(replyWords({ first: 'Dana', zone, times: times.slice(0, 1) }), null);
  assert.equal(replyWords({ first: ' ', zone, times }), null);
});

test('the daily run writes no reply: it only counts whether it could offer times', async () => {
  const source = await readFile(new URL('../src/dispatch.mjs', import.meta.url), 'utf8');
  assert.deepEqual(/import \{([^}]*)\} from '\.\/stages\/replies\.mjs';/.exec(source)[1].trim(), 'replyTimesCount');
});
