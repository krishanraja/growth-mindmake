import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { tapsWait, readWait, readReason, idleBoxes, draftsWait, canonLapsedOn, canonHoldDetail, canonAsk, canonWait, whyWith, placeWaits, WAIT_PREFIXES } from '../src/stages/waits.mjs';
import { readMeetings, readFor } from '../src/stages/meetings.mjs';
import { specProposal, defaultSpec, withCounts, SPEC_PREFIX } from '../src/crew/compile.mjs';
import { runDispatch, missingCode, REPORT_SCHEMA } from '../src/dispatch.mjs';
import { schemaErrors } from '../src/guards.mjs';
import { APPROVED_CANON } from '../contracts/growth.ts';
import { directiveFixture } from './support/engine-protocol-service.mjs';

// What waits on a person is held by name and asked for once a London week (fleet sweep, 21 December 2026).
// Synthetic only: no people, addresses or words of a draft.

const NOW = '2026-12-21T17:00:00Z';
const policy = JSON.parse(await readFile(new URL('../config/policy.json', import.meta.url)));
const registry = JSON.parse(await readFile(new URL('../config/campaigns.json', import.meta.url)));
const VERSIONS = ['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.0', '1.8.0', '1.9.0', '1.10.0'];
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const meeting = (n, good) => ({ meeting_id: `m${n}`, contact_id: uid(n), held_at: '2026-12-16T10:00:00Z', good, origin_path: good ? 'podcast' : null, tie: null });
const WEEK = { weekOf: '2026-12-21', expiresAt: '2026-12-28T00:00:00+00:00' };
const days = n => new Date(Date.parse(NOW) - n * 86400000).toISOString();
const draft = (mailbox, made, extra = {}) => ({ mailbox, job: 'booked', created_at: days(made), ...extra });

test('unanswered meetings are held by name, with one ask for the week and the floor said as a floor', () => {
  const w = tapsWait({ count: { total: 1, held: 4, unanswered: 3 }, lastWeekOf: '2026-12-14', ...WEEK });
  assert.equal(w.hold.reason, 'meetings_unanswered');
  assert.match(w.hold.detail, /^3 of the 4 meetings held in the week of 2026-12-14 have no good or not good tap yet/);
  assert.match(w.hold.detail, /the 1 good so far is a floor and is not given as the number/);
  assert.equal(w.proposal.proposal_id, 'gmt-2026-12-21');
  assert.equal(w.proposal.wall, 'strategy');
  assert.equal(w.proposal.stage, 'plan', 'his list shows a plan before the rows; a call with no stage waits behind every one of them');
  assert.equal(w.proposal.expires_at, WEEK.expiresAt);
  assert.equal(tapsWait({ count: { total: 1, held: 1, unanswered: 0 }, lastWeekOf: '2026-12-14', ...WEEK }), null, 'every meeting answered: nothing waits');
});

test('an answered ask is not posted again that week, the hold stands until the taps are made, and the next week asks again', () => {
  const count = { total: 0, held: 1, unanswered: 1 }, decisions = [{ proposal_id: 'gmt-2026-12-21', decision: 'declined' }];
  const same = tapsWait({ count, lastWeekOf: '2026-12-14', ...WEEK, decisions });
  assert.equal(same.proposal, null);
  assert.equal(same.hold.reason, 'meetings_unanswered');
  assert.equal(tapsWait({ count, lastWeekOf: '2026-12-21', weekOf: '2026-12-28', expiresAt: '2027-01-04T00:00:00+00:00', decisions }).proposal.proposal_id, 'gmt-2026-12-28');
});

test('a list of held meetings that is not whole is held with its reason and what clears it, never read as missing taps', () => {
  const read = (reason, extra = {}) => ({ state: 'served', complete: false, dropped: 0, reason, ...extra });
  for (const [reason, clears] of [['meetings_not_all_kept', /next calendar read files/], ['meetings_waiting_same_person', /"same person\?" question/], ['calendar_partly_read', /calendars did not answer/]]) {
    const h = readWait(read(reason));
    assert.equal(h.reason, 'meetings_read_incomplete'); assert.match(h.detail, clears); assert.equal(readReason(reason), reason);
  }
  assert.match(readWait(read('something_new')).detail, /something new.*the reason it gives, in Control Center/);
  assert.equal(readReason('Free words, 3 people'), 'meetings_read_incomplete', 'only a code is ever printed');
  assert.equal(readReason('incomplete'), 'meetings_read_incomplete');
  assert.equal(readWait({ state: 'served', complete: true, dropped: 0, reason: null }), null);
  assert.equal(readWait(read('meetings_unreadable', { dropped: 1 })), null, 'a meeting that did not parse has its own hold');
});

test('a box is idle only when drafts wait, none was sent in seven days, and a full week has gone by', () => {
  assert.equal(idleBoxes(undefined, NOW), null, 'an unserved record is unknown, never idle');
  assert.deepEqual(idleBoxes([], NOW), []);
  assert.deepEqual(idleBoxes([draft('jonny', 9), draft('jonny', 1)], NOW), [{ box: 'jonny', waiting: 2 }]);
  assert.deepEqual(idleBoxes([draft('jonny', 2)], NOW), [], 'a box drafted into for only two days is not idle yet');
  assert.deepEqual(idleBoxes([draft('jonny', 9), draft('jonny', 8, { sent_at: days(6) })], NOW), [], 'one send in the week is a box in use');
  assert.deepEqual(idleBoxes([draft('jonny', 9), draft('jonny', 20, { sent_at: days(7) })], NOW), [{ box: 'jonny', waiting: 1 }], 'a send seven full days ago is outside the week');
  // Control Center bins a stale draft and writes a new one: the box is still idle.
  assert.deepEqual(idleBoxes([draft('jonny', 10, { binned_at: days(1) }), draft('jonny', 1)], NOW), [{ box: 'jonny', waiting: 1 }]);
  assert.deepEqual(idleBoxes([draft('jonny', 9, { sent_at: days(1) }), draft('krish', 9)], NOW), [{ box: 'krish', waiting: 1 }], 'one box never answers for the other');
});

test('idle drafts are one hold and one ask, counts only, and the engine offers to send nothing', () => {
  const w = draftsWait({ drafts: [draft('jonny', 9), draft('jonny', 8)], at: NOW, ...WEEK });
  assert.equal(w.hold.reason, 'drafts_unsent');
  assert.equal(w.proposal.proposal_id, 'gmb-2026-12-21');
  assert.equal(w.proposal.title, "2 drafts waiting in Jonny's Gmail and none sent in 7 days: send or bin the oldest");
  assert.match(w.proposal.why, /The engine sends nothing on either answer/);
  assert.deepEqual(JSON.parse(w.proposal.exact_payload).waiting, { jonny: 2 });
  assert.equal(draftsWait({ drafts: [draft('jonny', 9)], at: NOW, ...WEEK, decisions: [{ proposal_id: 'gmb-2026-12-21' }] }).proposal, null);
  assert.equal(draftsWait({ drafts: null, at: NOW, ...WEEK }), null);
});

test('the lapsed canon says since when, who reviews, which file and what it unlocks, and its ask waits while an answer stands', () => {
  const review = { approvedAt: '2026-10-16T12:54:28Z', maxAgeDays: 30 };
  assert.equal(canonLapsedOn(review), '2026-11-15');
  const detail = canonHoldDetail(review);
  assert.ok(detail.length <= 1000);
  for (const part of [/ran out on 2026-11-15/, /Krish's review/, /contracts\/growth\.ts/, /unlocks the full engine cycle/]) assert.match(detail, part);
  const p = canonAsk({ ...review, ...WEEK });
  assert.equal(p.proposal_id, 'gmv-2026-12-21'); assert.equal(p.wall, 'strategy'); assert.equal(p.expires_at, WEEK.expiresAt);
  assert.equal(canonAsk({ ...review, ...WEEK, decisions: [{ proposal_id: 'gmv-2026-12-07', decision: 'declined' }] }), null);
});

test('the printed outcome gives each missing objective a code, never a sentence', () => {
  assert.equal(missingCode('good_meetings', { good: 'meetings_unanswered' }), 'meetings_unanswered');
  assert.equal(missingCode('podcasts_booked'), 'pitch_outcomes_unserved');
  assert.equal(missingCode('paid_proofs'), 'outcomes_unserved');
  assert.equal(missingCode('paid_proofs', { outcomes: true }), 'payment_unverified');
  assert.equal(missingCode('founder_hours', { outcomes: true }), 'not_recorded_yet');
});

async function dispatch({ coverage = { complete: true, reason: null }, meetings = [], drafts = [], decisions = [], work_context = null, directive = directiveFixture(), divergent = null, stateReader = async () => ({ getGoing: '', now: '' }) }) {
  const reports = [];
  const cc = {
    recordAttempt: async () => ({ ok: true }), directive: async () => directive,
    capabilities: async () => ({ activation: { activated_on: '2026-10-18' }, schema_versions: VERSIONS, features: { context: true, meetings: true, ...(divergent ? { divergent: true } : {}) } }),
    decisions: async () => decisions, outcomes: async () => { throw new Error('not served'); },
    context: async () => ({ ok: true, context: { schema_version: '1.10.0', engine_id: 'growth-mindmake', product_slug: 'mindmake', observed_at: NOW, coverage: [{ source: 'meetings', available: true, ...coverage }, { source: 'drafts', available: true, complete: true, reason: null }], records: { drafts }, meetings, feedback: [], network: [], work_context } }),
    postReport: async r => { reports.push(r); return { accepted: true, run_id: r.run_id, payload_sha256: r.payload_sha256, replayed: false }; },
    readReport: async () => { const r = reports.at(-1); if (!r) throw Object.assign(new Error('none'), { status: 404 }); return { accepted: true, run_id: r.run_id, payload_sha256: r.payload_sha256, report: r }; }
  };
  const result = await runDispatch({ cc, source: async () => ({ hold: { reason: 'none', detail: 'none' } }), policy, registry, mode: 'synthetic', attemptId: 'gma-synthetic-12345678', clock: () => NOW, stateReader });
  return { result, report: reports[0] };
}

/** Control Center's own order for one engine's asks (its src/lib/growthEngines.ts, engineTurn), lowest first, the oldest first within each. */
const turn = p => 10 * ({ go_live: 0, check_in: 1, plan: 2 }[p.stage] ?? 3) + { spend: 0, send: 1, post: 2, strategy: 3 }[p.wall];
const shown = proposals => proposals.filter(p => p.wall !== 'none').sort((a, b) => turn(a) - turn(b))[0];

test('what he sees of this engine names every wait: in the words of the plan on his list, or as the plan itself', () => {
  const taps = tapsWait({ count: { total: 1, held: 4, unanswered: 3 }, lastWeekOf: '2026-12-14', ...WEEK });
  const drafts = draftsWait({ drafts: [draft('jonny', 9), draft('jonny', 8)], at: NOW, ...WEEK });
  const canon = canonWait({ approvedAt: '2026-10-16T12:54:28Z', maxAgeDays: 30, ...WEEK });
  const send = { proposal_id: 'gmw-1', wall: 'send', why: 'A row.' }, spec = { proposal_id: 'gms-2026-12-21', wall: 'strategy', stage: 'plan', why: 'Sign it.', payload_sha256: 'a'.repeat(64) };
  const all = [/3 meetings from the week of 2026-12-14 still need your good or not good tap/, /2 drafts in Jonny's Gmail and none sent in 7 days: ask Jonny/, /locked since 2026-11-15: it opens on your review/];
  // The spec is on his list: nothing is added behind it, and it says all three.
  const behind = placeWaits({ proposals: [spec, send], waits: [taps, drafts, canon] });
  assert.deepEqual(behind.proposals.map(p => p.proposal_id), ['gms-2026-12-21', 'gmw-1']);
  for (const x of all) assert.match(shown(behind.proposals).why, x);
  assert.equal(shown(behind.proposals).payload_sha256, spec.payload_sha256, 'the reminder is no part of what he signs');
  assert.equal(behind.proposals[1].why, 'A row.', 'a send never carries it');
  assert.deepEqual(behind.outcome, { open: 3, carried: 3, asked: 0 });
  // A check-in is shown before the spec, so it says them too.
  const checked = placeWaits({ proposals: [{ proposal_id: 'gmk-1', wall: 'strategy', stage: 'check_in', why: 'On track?' }, spec], waits: [drafts] });
  assert.ok(checked.proposals.every(p => all[1].test(p.why)));
  // No plan and no check-in: the first is a plan of its own, shown before the rows and any call with no stage, with the others in its words.
  const own = placeWaits({ proposals: [send, { proposal_id: 'gmu-1', wall: 'strategy', why: 'A play.' }], waits: [taps, drafts, canon], finish: p => ({ ...p, payload_sha256: 'b'.repeat(64) }) });
  assert.equal(own.proposals.length, 3, 'one ask, never three of a kind');
  assert.equal(shown(own.proposals).proposal_id, 'gmt-2026-12-21');
  for (const x of all.slice(1)) assert.match(shown(own.proposals).why, x);
  assert.ok(shown(own.proposals).why.length <= 1000);
  // Answered: not said again, and the next one comes forward.
  assert.equal(placeWaits({ proposals: [send], waits: [{ ...taps, proposal: null }, drafts] }).proposals[0].proposal_id, 'gmb-2026-12-21');
  assert.deepEqual(placeWaits({ proposals: [send], waits: [null, { ...taps, proposal: null }] }), { proposals: [send], line: null, outcome: null });
});

test('a reminder is said whole or left out, and the longest spec ask still has room for the drafts and the canon', () => {
  assert.deepEqual(whyWith('x'.repeat(900), ['y'.repeat(100)]), { why: 'x'.repeat(900), carried: 0 });
  const long = specProposal({ spec: withCounts(defaultSpec({ weekOf: '2026-12-21' }), true), expiresAt: WEEK.expiresAt }).proposal;
  const drafts = draftsWait({ drafts: [...Array(120)].map(() => draft('jonny', 9)).concat([...Array(120)].map(() => draft('krish', 9))), at: NOW, ...WEEK });
  const canon = canonWait({ approvedAt: '2026-10-16T12:54:28Z', maxAgeDays: 30, ...WEEK });
  assert.equal(whyWith(long.why, [drafts.remind, canon.remind]).carried, 2);
});

test('a week whose one gap is a meeting held in another week is whole, and a week that holds one stays unknown', () => {
  const day = v => v.slice(0, 10), last = { start: '2026-12-14', end: '2026-12-21' };
  const read = (extra, more = {}) => readMeetings({ coverage: [{ source: 'meetings', available: true, complete: false, reason: 'meetings_not_all_kept', ...extra }], meetings: [meeting(2, true)], ...more });
  const other = readFor(read({ unnamed_held_at: ['2026-12-21T09:00:00Z', '2026-12-08T09:00:00Z'] }), last, day);
  assert.deepEqual([other.complete, other.reason], [true, null]);
  assert.equal(readWait(other), null);
  const inside = readFor(read({ unnamed_held_at: ['2026-12-21T09:00:00Z', '2026-12-16T09:00:00Z'] }), last, day);
  assert.deepEqual([inside.complete, inside.reason], [false, 'meetings_not_all_kept']);
  assert.match(readWait(inside).detail, /"Say who was in your meeting" on his Control Center list/);
  // No times, a time that is not one, another reason or a meeting that did not parse: every week stays unknown.
  for (const r of [read({}), read({ unnamed_held_at: [] }), read({ unnamed_held_at: ['soon'] }), read({ unnamed_held_at: ['2026-12-08T09:00:00Z'], reason: 'calendar_partly_read' }), read({ unnamed_held_at: ['2026-12-08T09:00:00Z'] }, { meetings: [{ meeting_id: 1 }] })]) assert.equal(readFor(r, last, day).complete, false);
});

test('a run with unanswered meetings and idle drafts holds both, asks for both once, and prints the reason beside the missing number', async () => {
  const { result, report } = await dispatch({ meetings: [meeting(1, null), meeting(2, true)], drafts: [draft('jonny', 9), draft('jonny', 8)] });
  assert.equal(result.status, 'succeeded');
  for (const r of ['meetings_unanswered', 'drafts_unsent']) assert.equal(report.holds.filter(h => h.reason === r).length, 1, r);
  // GET-GOING M1 and M3: the report's first line says how long the meeting and the drafts have waited.
  const first = report.activity[0].line;
  assert.match(first, /^Gap: .* Behind it: 1 held meeting over a day old with no verdict from him, the oldest \d+ days; his box 0 waiting/);
  assert.match(first, /Jonny's box 2 waiting, oldest 9 days, no send on record/);
  // This week's spec is unsigned, so it is the one ask of this engine his list shows: it names both, and neither is posted behind it.
  assert.equal(report.proposals.some(p => WAIT_PREFIXES.some(x => p.proposal_id.startsWith(x))), false);
  const spec = shown(report.proposals);
  assert.equal(spec.proposal_id, `${SPEC_PREFIX}2026-12-21`);
  assert.match(spec.why, /1 meeting from the week of 2026-12-14 still needs your good or not good tap/);
  assert.match(spec.why, /2 drafts in Jonny's Gmail and none sent in 7 days/);
  assert.deepEqual(result.waits, { open: 2, carried: 2, asked: 0 });
  // His signature on it counts whatever the reminders said when he pressed: the digest is the spec's own.
  const signed = { proposal_id: spec.proposal_id, decision: 'approved', stage: 'plan', decided_at: '2026-12-21T18:00:00Z', payload_sha256: spec.payload_sha256, amended: false };
  const next = await dispatch({ meetings: [meeting(1, null), meeting(2, true)], drafts: [draft('jonny', 9)], decisions: [signed] });
  assert.equal(next.report.holds.some(h => h.reason === 'spec_unsigned'), false, 'signed, with one draft fewer than when he read it');
  // Then the check-in on the signed spec carries them; once that is answered the first is an ask of its own.
  assert.equal(shown(next.report.proposals).stage, 'check_in');
  assert.match(shown(next.report.proposals).why, /1 draft in Jonny's Gmail/);
  const check = shown(next.report.proposals);
  const last = await dispatch({ meetings: [meeting(1, null), meeting(2, true)], drafts: [draft('jonny', 9)], decisions: [signed, { proposal_id: check.proposal_id, decision: 'approved', stage: 'check_in', decided_at: '2026-12-21T19:00:00Z', payload_sha256: check.payload_sha256 }] });
  assert.equal(shown(last.report.proposals).proposal_id, 'gmt-2026-12-21');
  assert.match(shown(last.report.proposals).why, /1 draft in Jonny's Gmail/);
  assert.deepEqual(last.result.waits, { open: 2, carried: 1, asked: 1 });
  assert.deepEqual(schemaErrors(REPORT_SCHEMA, last.report), []);
  const good = report.objectives.find(o => o.key === 'good_meetings');
  assert.equal(good.value, null, 'the floor is never reported as the number');
  assert.deepEqual(result.report.objectives.find(o => o.key === 'good_meetings'), { key: 'good_meetings', availability: 'missing', reason: 'meetings_unanswered' });
  assert.ok(result.report.objectives.filter(o => o.availability === 'missing').every(o => /^[a-z_]+$/.test(o.reason)));
  assert.deepEqual(schemaErrors(REPORT_SCHEMA, report), [], 'Control Center\'s own schema takes the report');
});

test('every meeting tapped and the list still short: the run holds the read by name, asks for no taps, and prints the reason', async () => {
  const { result, report } = await dispatch({ meetings: [meeting(2, true)], coverage: { complete: false, reason: 'meetings_not_all_kept' } });
  assert.equal(report.holds.filter(h => h.reason === 'meetings_read_incomplete').length, 1);
  assert.equal(report.holds.some(h => h.reason === 'meetings_unanswered'), false);
  assert.equal(report.proposals.some(p => p.proposal_id.startsWith('gmt-')), false);
  assert.equal(report.objectives.find(o => o.key === 'good_meetings').value, null);
  assert.equal(result.report.objectives.find(o => o.key === 'good_meetings').reason, 'meetings_not_all_kept');
});

test('a meeting nobody can name in another week no longer hides the number', async () => {
  const gap = at => dispatch({ meetings: [meeting(2, true)], coverage: { complete: false, reason: 'meetings_not_all_kept', unnamed_held_at: [at] } });
  const other = await gap('2026-12-09T10:00:00Z');
  assert.deepEqual(other.result.report.objectives.find(o => o.key === 'good_meetings'), { key: 'good_meetings', availability: 'measured' });
  assert.equal(other.report.objectives.find(o => o.key === 'good_meetings').value, 1);
  assert.equal(other.report.holds.some(h => h.reason === 'meetings_read_incomplete'), false);
  const same = await gap('2026-12-17T10:00:00Z');
  assert.equal(same.report.objectives.find(o => o.key === 'good_meetings').value, null);
  assert.equal(same.result.report.objectives.find(o => o.key === 'good_meetings').reason, 'meetings_not_all_kept');
});

test('once every meeting is tapped and a draft went out, neither is held nor asked', async () => {
  const { result, report } = await dispatch({ meetings: [meeting(1, false), meeting(2, true)], drafts: [draft('jonny', 9), draft('jonny', 8, { sent_at: days(2) })] });
  assert.equal(report.holds.some(h => ['meetings_unanswered', 'drafts_unsent'].includes(h.reason)), false);
  assert.equal(report.proposals.some(p => WAIT_PREFIXES.some(x => p.proposal_id.startsWith(x))), false);
  assert.deepEqual(result.report.objectives.find(o => o.key === 'good_meetings'), { key: 'good_meetings', availability: 'measured' });
});

test('the full engine cycle held by a lapsed canon review says what opens it and is asked for once; the review itself is not moved', async () => {
  const full = JSON.parse(await readFile(new URL('../fixtures/engine-context.json', import.meta.url)));
  full.generated_at = NOW; full.snapshot.generated_at = NOW;
  const { report } = await dispatch({ work_context: full });
  const hold = report.holds.find(h => h.reason === 'engine_cycle_held');
  assert.equal(hold.detail, canonHoldDetail({ approvedAt: APPROVED_CANON.approved_at, maxAgeDays: policy.limits.canon_max_age_days }));
  assert.match(shown(report.proposals).why, /The full engine cycle has been locked since 2026-11-15: it opens on your review/, 'said in the ask he is shown');
  const answered = await dispatch({ work_context: full, decisions: [{ proposal_id: 'gmv-2026-12-14', decision: 'declined', decided_at: '2026-12-15T09:00:00Z', payload_sha256: 'a'.repeat(64) }] });
  assert.doesNotMatch(shown(answered.report.proposals).why, /engine cycle/, 'answered: not said again');
  assert.ok(answered.report.holds.some(h => h.reason === 'engine_cycle_held'), 'his answer does not unlock it; the review does');
});
