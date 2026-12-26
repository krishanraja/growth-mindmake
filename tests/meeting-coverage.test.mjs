import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countGood, coverageLine, lateVerdicts, verdictReading, readMeetings, readFor, tappedLine, tappedObjective, originCandidates } from '../src/stages/meetings.mjs';
import { measure } from '../src/crew/checks/measurement.mjs';
import { goodOn } from '../src/crew/checks/common.mjs';
import { fitActivity, londonDate, londonMidnight, runDispatch } from '../src/dispatch.mjs';
import { engineClient } from '../src/control-center.mjs';
import { startProtocolService, directiveFixture } from './support/engine-protocol-service.mjs';
import { POLICY } from './helpers.mjs';

const now = '2026-12-22T11:00:00Z';
const lastWeek = { start: '2026-12-14', end: '2026-12-21' };
const thisWeek = { start: lastWeek.end, end: '2026-12-28' };
const event = (n, good, origin_path) => ({
  meeting_id: 'mtg_' + String(n).padStart(32, '0'),
  contact_id: '00000000-0000-4000-8000-' + String(n).padStart(12, '0'),
  held_at: '2026-12-' + (14 + n) + 'T10:00:00Z', good, origin_path,
  good_at: good === null ? null : '2026-12-' + (14 + n) + 'T11:00:00Z'
});
// Only held events cross the calendar boundary. The cancelled second event is absent.
const win = event(1, true, 'existing-relationship');
const open = event(3, null, null);
const no = event(4, false, 'partner');
const unknown = event(5, true, 'unknown');
const late = { ...open, good: true, good_at: '2026-12-21T08:00:00Z', origin_path: 'multiplier-intro' };
const initial = [win, open, no, unknown];
const final = [win, late, no, unknown];
const coverage = (rows, over) => ({ source: 'meetings', rows, available: true, complete: true, observed_at: now, ...over });
function audit(meetings, over) {
  const taps = readMeetings({ meetings, observed_at: now, coverage: [coverage(meetings.length, over)] });
  const read = readFor(taps, lastWeek, londonDate);
  const count = countGood(read.meetings, lastWeek, londonDate);
  const objective = tappedObjective({ read, count, lastWeek, midnight: londonMidnight, timezone: 'Europe/London' });
  const input = { taps, lastWeek, londonDate };
  return { taps, read, count, objective, shadow: measure(input)[0].value, path: goodOn('intro', input, 'multiplier-intro').value };
}

test('one positive delivered twice, one open, one negative and one positive with no source', () => {
  const delivered = [win, ...initial, no, open];
  const { count, read, objective, shadow, path } = audit(delivered, { rows: 4 });
  assert.equal(read.duplicates, 3);
  assert.equal(read.complete, true);
  assert.equal(countGood(delivered, lastWeek, londonDate).held, 4);
  assert.deepEqual([count.held, count.unanswered, count.total, count.attributed, count.unknown, count.pending], [4, 1, 2, 1, 1, 0]);
  assert.deepEqual(count.by_path, { 'existing-relationship': 1, unknown: 1 });
  assert.deepEqual([objective.availability, objective.value, shadow, path], ['missing', null, null, null]);
  const onlyOpen = audit([open]);
  assert.deepEqual([onlyOpen.objective.value, onlyOpen.shadow, onlyOpen.path], [null, null, null]);
  const line = tappedLine({ ...onlyOpen, lastWeekOf: lastWeek.start, lastTarget: 2 });
  assert.match(line, /unknown\. 0 confirmed good so far.*floor/);
  assert.doesNotMatch(line, /0 against/);
  const empty = audit([]);
  assert.deepEqual([empty.objective.value, empty.shadow, empty.path], [0, 0, 0]);
  assert.match(coverageLine(empty.read, empty.count, lastWeek.start), /No review rate/);
});

test('a rolling window warns about unresolved meetings once and never treats an exit as a verdict', () => {
  const older = (n, at) => ({ ...event(n, null, null), held_at: at });
  const soon = older(6, '2026-11-25T10:59:59Z');
  const lastDay = older(7, '2026-11-25T11:00:00Z');
  const inWeek = older(8, '2026-12-01T10:59:59Z');
  const boundary = older(9, '2026-12-01T11:00:00Z');
  const lastInstant = older(10, '2026-11-24T11:00:00Z');
  const rated = { ...older(11, '2026-11-25T10:00:00Z'), good: false, good_at: '2026-11-25T11:00:00Z' };
  const read = audit([soon, soon, lastDay, inWeek, boundary, lastInstant, rated, open]);
  assert.deepEqual(read.taps.expiring, { seven_days: 4, one_day: 3 });
  const line = coverageLine(read.read, read.count, lastWeek.start, read.taps);
  assert.match(line, /Review 4 before they leave the list in under 7 days \(3 within 24h\)/);
  assert.ok(!line.includes(soon.meeting_id) && !line.includes(soon.contact_id) && !line.includes(soon.held_at));
  assert.equal(read.objective.value, null);
  const fewer = audit([boundary, rated, open]);
  assert.equal(fewer.objective.value, null);
  assert.equal(fewer.count.total, 0);
  assert.deepEqual(fewer.taps.expiring, { seven_days: 0, one_day: 0 });
  assert.doesNotMatch(coverageLine(fewer.read, fewer.count, lastWeek.start), /leave the list/);
});

test('ageing and weekly coverage use different clocks, including the London summer boundary', () => {
  const old = { start: '2026-03-23', end: '2026-03-30' };
  const result = (at, incomplete = false) => {
    const gap = incomplete ? {complete: false, reason: 'meetings_not_all_kept', unnamed_held_at: ['2026-04-08T09:00:00Z']} : {};
    const whole = readMeetings({ observed_at: at, meetings: [], coverage: [coverage(0, { observed_at: at, ...gap })] });
    const read = readFor(whole, old, londonDate);
    const count = countGood(whole.meetings, old, londonDate);
    const metric = tappedObjective({ read, count, lastWeek: old, midnight: londonMidnight, timezone: 'Europe/London' });
    return [metric.value, read.reason, goodOn('all', { taps: whole, lastWeek: old, londonDate }).value];
  };
  // The collector uses 28 elapsed days. The first excluded millisecond advances past Monday midnight.
  assert.deepEqual(result('2026-04-20T00:00:00.000Z'), [0, null, 0]);
  assert.deepEqual(result('2026-04-20T00:00:00.001Z'), [null, 'meetings_window_short', null]);
  assert.deepEqual(result('2026-04-21T10:00:00Z', true), [null, 'meetings_window_short', null]);
  const timed = readMeetings({ observed_at: '2026-04-20T08:00:00Z', meetings: [
    { ...open, held_at: '2026-03-30T08:59:59+01:00' },
    { ...open, meeting_id: 'mtg_another', held_at: '2026-03-30T09:00:00+01:00' }
  ], coverage: [coverage(2, { observed_at: '2026-04-20T08:00:00Z' })] });
  assert.deepEqual(timed.expiring, { seven_days: 1, one_day: 0 });
});

test('a Sunday read cannot close a London week or establish the next week at zero', () => {
  const week = { start: '2026-03-23', end: '2026-03-30' };
  const next = { start: week.end, end: '2026-04-06' };
  function at(observed_at) {
    const taps = readMeetings({ observed_at, meetings: [], coverage: [coverage(0, { observed_at })] });
    const read = readFor(taps, week, londonDate);
    const count = countGood(taps.meetings, week, londonDate);
    const official = tappedObjective({ read, count, lastWeek: week, midnight: londonMidnight, timezone: 'Europe/London' });
    const live = readFor(taps, next, londonDate, { toDate: true });
    const current = readFor(taps, week, londonDate, { toDate: true });
    return [official.value, read.reason, goodOn('all', { taps, lastWeek: week, londonDate }).value, live.complete, current.complete];
  }
  assert.deepEqual(at('2026-03-29T22:59:59.999Z'), [null, 'meetings_before_close', null, false, true]);
  assert.deepEqual(at('2026-03-29T23:00:00.000Z'), [0, null, 0, true, true]);
});

test('expiry warnings survive a partial read, the activity cap and a complete week with no meetings', () => {
  const leaving = { ...open, held_at: '2026-11-25T09:00:00Z' };
  const gap = { complete: false, reason: 'meetings_not_all_kept', unnamed_held_at: ['2026-11-27T10:00:00Z'] };
  const sample = audit([leaving], gap);
  assert.deepEqual([sample.read.complete, sample.taps.complete, sample.objective.value], [true, false, 0]);
  const line = coverageLine(sample.read, sample.count, lastWeek.start, sample.taps);
  assert.match(line, /No review rate.*incomplete, 1 unnamed.*Review 1 before it leaves the list in under 7 days \(1 within 24h\)/);
  assert.ok(fitActivity([...Array(55).fill('other'), line]).includes(line));
  const full = audit([...Array.from({ length: 499 }, (_, i) => ({...leaving, meeting_id:'older_' + i})), win], gap);
  const sized = coverageLine(full.read, full.count, lastWeek.start, full.taps);
  assert.ok(sized.length <= 500);
  assert.match(sized, /Review 499 before they leave the list in under 7 days \(499 within 24h\)/);
  for (const at of [undefined, 'bad']) {
    const unknown = readMeetings({ meetings: [leaving], coverage: [coverage(1, { observed_at: at })] });
    assert.equal(unknown.expiring, null);
  }
});

test('a late answer changes the held week once and does not move to the answer week', () => {
  for (const rows of [final, [late, ...final, win], [...final].reverse()]) {
    const { read, count, objective, shadow, path } = audit(rows);
    assert.deepEqual([count.held, count.unanswered, count.total, count.attributed, count.unknown, count.late], [4, 0, 3, 2, 1, 1]);
    assert.deepEqual([objective.value, shadow, path], [3, 3, null]);
    assert.equal(objective.window_start, londonMidnight(lastWeek.start));
    assert.equal(countGood(read.meetings, thisWeek, londonDate).total, 0);
  }
  const complete = audit([win, no, late]);
  assert.equal(complete.path, 1);
  const repeat = audit([win, { ...late, contact_id: win.contact_id }]);
  assert.equal(repeat.objective.value, 2, 'two meetings with the same person survive');
});

test('a pending origin, an unknown origin and an assist cannot stand in for a dated, attributed good', () => {
  const pending = { ...win, origin_path: null, assists: [{ path: 'partner' }] };
  const future = { ...late, origin_path: 'new-route' };
  const undated = { ...event(6, true, 'podcast'), good_at: null };
  const { count, objective, path } = audit([pending, unknown, future, undated]);
  assert.deepEqual([objective.value, count.attributed, count.unknown, count.pending, count.undated, path], [4, 0, 2, 1, 1, null]);
  assert.equal(audit([open]).count.attributed, 0);
  assert.equal(audit([event(1, true, 'webinar')]).count.attributed, 1);
});

test('disagreeing copies leave a gap whichever came first, even across weeks', () => {
  for (const changed of [late, { ...open, contact_id: win.contact_id }, { ...open, held_at: '2026-12-21T10:00:00Z' }, { ...open, tie: { network_tier: '1_close' } }]) {
    for (const rows of [[open, changed, open], [changed, open, open]]) {
      const { read, count, objective, shadow, path } = audit([win, ...rows]);
      assert.deepEqual([read.complete, read.reason, read.conflicts, read.duplicates], [false, 'meetings_conflict', 1, 0]);
      assert.deepEqual([count.total, count.held, objective.value, shadow, path], [1, 1, null, null, null]);
      assert.deepEqual(originCandidates({ meetings: read.meetings, context: { network: [open] } }), []);
    }
  }
  assert.equal(audit([win, { ...win, origin_path: 'partner' }]).count.total, 0);
  assert.equal(audit([win, { ...win, origin_ref: 'source:other' }]).count.total, 0);
  const same = audit([win, { ...win, held_at: '2026-12-15T11:00:00+01:00' }]);
  assert.deepEqual([same.objective.value, same.read.duplicates], [1, 1]);
});

test('a partial, malformed or contradictory read cannot become a closed week through a dated gap elsewhere', () => {
  assert.equal(readMeetings({ meetings: [], coverage: [coverage(0), coverage(0, { available: false })] }).state, 'unavailable');
  const gap = { complete: false, reason: 'meetings_not_all_kept', unnamed_held_at: ['2026-12-08T10:00:00Z'] };
  const prior = audit([late], gap);
  assert.deepEqual([prior.objective.value, prior.shadow, prior.path], [1, 1, 1]);
  const line = coverageLine(prior.read, prior.count, lastWeek.start, prior.taps);
  assert.match(line, /all reviewed.*28 days \(incomplete, 1 unnamed\)/);
  assert.ok(line.length < 500);
  const bad = [
    { meeting_id: ' ' }, { held_at: 'invalid' }, { held_at: '2026-12-18' }, { held_at: '2027-01-01T11:00:00Z' },
    { good: 'true' }, { good: null }, { good_at: '2026-12-10T10:00:00Z' }, { good_at: '2026-12-23T10:00:00Z' }, { good_at: 'broken' },
    { held_at: '2026-12-15T24:00:00Z' }, { held_at: '2026-11-31T10:00:00Z' }
  ];
  for (const result of [
    ...bad.map(over => audit([{ ...win, ...over }], gap)),
    audit([win, { ...win, good: false }], gap),
    audit([win], { ...gap, rows: 2 }), audit([win], { rows: 0 }), audit([win], { complete: false }),
    audit([win], { ...gap, unnamed_held_at: [win.held_at] }), audit([win], { ...gap, unnamed_held_at: ['2027-01-01T10:00:00Z'] })
  ]) assert.deepEqual([result.read.complete, result.objective.value, result.shadow, result.path], [false, null, null, null]);
});

test('London Monday at the summer time boundary counts by instant', () => {
  const week = { start: '2026-03-23', end: '2026-03-30' };
  const rows = [{ ...win, held_at: '2026-03-29T22:59:59Z', good_at: '2026-03-29T23:40:00Z' },
    { ...late, held_at: '2026-03-29T23:00:00Z', good_at: '2026-03-30T00:00:00Z' }];
  const count = countGood(rows, week, londonDate);
  assert.deepEqual([count.total, count.late, count.attributed], [1, 1, 1]);
  assert.deepEqual(count.by_path, { 'existing-relationship': 1 });
});

test('after another Monday a historical recount still belongs only to the original week', () => {
  const later = { ...late, good_at: '2026-12-29T12:00:00Z' };
  const taps = readMeetings({ meetings: [later, later], observed_at: '2026-12-29T13:00:00Z', coverage: [coverage(1)] });
  assert.equal(taps.complete, true);
  const weeks = [lastWeek, thisWeek, { start: thisWeek.end, end: '2027-01-04' }];
  assert.deepEqual(weeks.map(w => countGood(taps.meetings, w, londonDate).attributed), [1, 0, 0]);
});

// All reads, writes and acknowledgements below terminate in the local protocol stand-in.
test('the stored report is replayed without work, a missing read stays unknown and two fresh cycles agree', async t => {
  const service = await startProtocolService({ recorded: false, directive: directiveFixture({ north_star: { own: { current: 99, week_target: 1, urgency: 5 } } }) });
  t.after(() => service.close());
  const client = engineClient(service.origin, service.token, { fetcher: service.fetcher });
  const older = { ...event(6, null, null), held_at: '2026-11-25T09:00:00Z' };
  let reads = 0, attempts = 0, meetings = [...initial, win, older, older], cov = {}, lost = false;
  const cc = {
    ...client,
    capabilities: async () => ({ ...await client.capabilities(), schema_versions: ['1.10.0', '1.61.0'], features: { context: true, meetings: true } }),
    context: async () => {
      reads++;
      return { ok: true, context: { schema_version: '1.61.0', engine_id: 'growth-mindmake', product_slug: 'mindmake', observed_at: now,
        coverage: [coverage(meetings.length, cov)], records: {}, meetings, feedback: [], network: [] } };
    },
    postReport: async report => {
      const ack = await client.postReport(report);
      if (lost) throw new Error('simulated lost response');
      return ack;
    }
  };
  const dispatch = async kind => {
    const result = await runDispatch({ cc, source: async () => assert.fail('unexpected snapshot'), policy: POLICY, registry: {},
      mode: 'live', kind, attemptId: 'gma-coverage-' + ++attempts, clock: () => now });
    assert.equal(result.status, 'succeeded', result.error_code);
    assert.equal(result.report.read_back, true);
    const r = service.reports.get(result.run_id).report;
    return { result, r, good: r.objectives.find(o => o.key === 'good_meetings') };
  };
  const first = await dispatch('initial');
  assert.equal(first.good.value, null);
  const line = first.r.activity.map(a => a.line).find(l => l.startsWith('Meeting coverage '));
  assert.match(line, /3 of 4 reviewed.*1 negative.*1 of 2 good attributed.*1 unknown.*2 duplicate/);
  assert.match(line, /Review 1 before it leaves the list in under 7 days \(1 within 24h\)/);
  assert.ok(!line.includes(older.contact_id) && !line.includes(older.meeting_id));
  assert.ok(!line.includes(win.contact_id) && !line.includes(win.meeting_id));
  assert.ok(fitActivity([...Array(50).fill('other'), line]).includes(line));
  const digest = first.r.payload_sha256;
  meetings = [...final, late];
  assert.equal((await dispatch('initial')).result.report.replayed, true);
  assert.equal(reads, 1);
  cov = { available: false, complete: false, reason: 'calendar_read_stale' };
  const down = await dispatch('outage');
  assert.equal(down.good.value, null);
  assert.match(down.r.activity.find(a => a.line.startsWith('Gap: ')).line, /good meetings unknown/);
  assert.equal(first.r.payload_sha256, digest);
  cov = {};
  lost = true;
  const fixed = await dispatch('recovery');
  assert.equal(fixed.good.value, 3);
  const recoveryGets = service.requests.filter(r => r.method === 'GET' && r.route === 'reports/' + encodeURIComponent(fixed.result.run_id));
  assert.equal(recoveryGets.length, 2, 'one preflight and one readback after the lost response');
  lost = false;
  meetings = final;
  for (const kind of ['clean', 'next']) assert.deepEqual((await dispatch(kind)).good, fixed.good);
  assert.equal(service.requests.filter(r => r.method === 'POST' && r.route === 'reports').length, 5);
  assert.equal(service.reports.size, 5);
  assert.equal(first.r.payload_sha256, digest);
});

test('an acknowledgement cannot hide a changed stored body, and no second report is submitted', async t => {
  const service = await startProtocolService({ recorded: false, activation: 'held' });
  t.after(() => service.close());
  const client = engineClient(service.origin, service.token, { fetcher: service.fetcher });
  const cc = { ...client, readReport: async id => {
    const result = await client.readReport(id);
    result.report.holds = [];
    return result;
  } };
  const run = attemptId => runDispatch({ cc, source: async () => assert.fail('held'), policy: POLICY, registry: {},
    mode: 'live', kind: 'synthetic-check', attemptId, clock: () => now });
  const first = await run('gma-drift-check-1');
  assert.deepEqual([first.status, first.error_code], ['failed', 'readback_mismatch']);
  const second = await run('gma-drift-check-2');
  assert.deepEqual([second.status, second.error_code], ['failed', 'recovery_report_mismatch']);
  assert.equal(service.requests.filter(r => r.method === 'POST' && r.route === 'reports').length, 1);
  assert.equal(service.reports.get(first.run_id).report.holds.length, 1);
});

test('even an in-memory client must return the body it stored, never just a receipt', async t => {
  const service = await startProtocolService({ recorded: false, activation: 'held' });
  t.after(() => service.close());
  const client = engineClient(service.origin, service.token, { fetcher: service.fetcher });
  const cc = { ...client, readReport: async id => {
    const { report, ...receipt } = await client.readReport(id);
    return receipt;
  } };
  const result = await runDispatch({ cc, source: async () => assert.fail('held'), policy: POLICY, registry: {},
    kind: 'synthetic-receipt', attemptId: 'gma-missing-body', clock: () => now });
  assert.deepEqual([result.status, result.error_code], ['failed', 'readback_mismatch']);
  assert.equal(service.requests.filter(r => r.method === 'POST' && r.route === 'reports').length, 1);
});

test('the transport refuses an echoed report digest with no stored body', async t => {
  const service = await startProtocolService({ recorded: false });
  t.after(() => service.close());
  const client = engineClient(service.origin, service.token, { fetcher: service.fetcher });
  const run_id = 'mindmake:2026-12-22:synthetic-body';
  service.fault('GET', 'reports/' + encodeURIComponent(run_id), 200, { accepted: true, run_id, payload_sha256: 'a'.repeat(64) });
  await assert.rejects(client.readReport(run_id), /no stored report/);
});

test('a held meeting over a day old with no verdict is counted with the age of the oldest', () => {
  const read = (rows, over) => readMeetings({ meetings: rows, observed_at: now, coverage: [coverage(rows.length, over)] });
  const at = (n, held_at) => ({ ...event(n, null, null), held_at });
  // Exactly a day old is not yet over a day; a minute more is. The one held on 17 December is the oldest.
  const rows = [win, open, no, at(6, '2026-12-21T11:00:00Z'), at(7, '2026-12-21T10:59:00Z')];
  assert.deepEqual(lateVerdicts(read(rows), now), { waiting: 2, oldest_days: 5, floor: false });
  assert.deepEqual(lateVerdicts(read([...rows, open]), now).waiting, 2, 'a repeated delivery counts once');
  assert.deepEqual(verdictReading(lateVerdicts(read(rows), now)), ['2 held meetings over a day old with no verdict from him, the oldest 5 days']);
  assert.deepEqual(verdictReading(lateVerdicts(read(rows, { complete: false, reason: 'calendar_partly_read' }), now)), ['at least 2 held meetings over a day old with no verdict from him, the oldest 5 days']);
  assert.deepEqual(verdictReading(lateVerdicts(read([win]), now)), ['0 held meetings over a day old with no verdict from him']);
  for (const unread of [null, readMeetings({}), { state: 'unavailable', reason: 'source_unavailable' }]) assert.deepEqual(verdictReading(lateVerdicts(unread, now)), [], 'an unread list is unknown, never zero');
});
