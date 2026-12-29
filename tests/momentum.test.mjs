import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lanesLine, readLanesLine, laneHistory, starvedLanes, poolFlat, poolOf, starvedProposal, sourcingRequests, openPlans, stoppedPlans, checkIn, checkInWindow, LANE_KEYS, STARVED_RUNS, CHECK_IN_PREFIX, STARVED_PREFIX, CAPPED } from '../src/stages/momentum.mjs';
import { wins, winsLine, LIFT_MAX } from '../src/stages/wins.mjs';
import { pitchScore, speakScore, showTopic } from '../src/stages/pitches.mjs';
import { runDispatch, payloadDigest, laneCounts, postedLanes, cutReport } from '../src/dispatch.mjs';
import { parseCanon, blobSha, parseRecord } from '../src/stages/canon.mjs';
import { directiveFixture } from './support/engine-protocol-service.mjs';
import { capsReport, capsContext, AT } from './support/caps-scenario.mjs';

// Momentum and wins (C4): a lane at 0 for three runs asks him, a pool that stands
// still asks the research desk, an open plan gets a check-in every other day, and
// a reply, a booking or a good meeting lifts what is like it. History is read from
// Control Center's list of this engine's own reports, never kept here.
const policy = JSON.parse(await readFile(new URL('../config/policy.json', import.meta.url), 'utf8'));
const zero = Object.fromEntries(LANE_KEYS.map(k => [k, 0]));
const fed = { ...zero, reach_out: 3, network: 2, visibility: 4, podcasts: 3 };
const report = (lanes, pool) => ({ status: 'held', activity: [{ line: 'Gap: good meetings unknown of 2 this week, U4, short by unknown.' }, { line: lanesLine(lanes, pool) }] });
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('the lane line reads back exactly, and unknown stays unknown', () => {
  const line = lanesLine(fed, 259);
  assert.equal(line, 'Lanes: reach_out 3, network 2, visibility 4, events 0, partners 0, invites 0, podcasts 3, stages 0; pool 259.');
  assert.deepEqual(readLanesLine(line), { lanes: fed, pool: 259 });
  assert.deepEqual(readLanesLine(lanesLine({}, null)), { lanes: Object.fromEntries(LANE_KEYS.map(k => [k, null])), pool: null });
  assert.equal(readLanesLine('Rows from the canon: 3 network'), null);
  assert.deepEqual(laneHistory([report(fed, 259), { activity: ['no lane line'] }, report(zero, 250)]).map(h => h.pool), [259, 250]);
  assert.equal(laneHistory(null), null);
});

test('a lane is starved only at 0 on this run and the two before it, and only while it is on', () => {
  const history = laneHistory([report(fed, 259), report(fed, 259)]);
  const holds = [{ reason: 'invite_no_email' }, { reason: 'invite_no_email' }, { reason: 'speak_no_booking_address' }, { reason: 'pitch_quiet_show' }];
  const s = starvedLanes({ lanes: fed, history, holds, on: { partners: false } });
  assert.deepEqual(s.map(x => x.lane), ['events', 'invites', 'stages']);
  assert.deepEqual(s.find(x => x.lane === 'invites').starved_by, ['invite_no_email']);
  assert.deepEqual(s.find(x => x.lane === 'stages').starved_by, ['speak_no_booking_address']);
  assert.equal(s[0].runs_at_zero, STARVED_RUNS);
  // One run before is not enough history, a lane that made something once is fed, and unknown history starves nothing.
  assert.deepEqual(starvedLanes({ lanes: fed, history: history.slice(0, 1), holds }), []);
  assert.ok(!starvedLanes({ lanes: fed, history: laneHistory([report(fed, 1), report({ ...fed, stages: 1 }, 1)]) }).some(x => x.lane === 'stages'));
  assert.deepEqual(starvedLanes({ lanes: fed, history: null }), []);
});

test('the starved ask is one strategy call a week, says what feeds each lane, and is not asked again once answered', () => {
  const starved = starvedLanes({ lanes: fed, history: laneHistory([report(fed, 1), report(fed, 1)]), holds: [] });
  const p = starvedProposal({ starved, weekOf: '2026-10-26', expiresAt: '2026-11-02T00:00:00+00:00', gap: 'Gap: x' });
  assert.equal(p.proposal_id, `${STARVED_PREFIX}2026-10-26`);
  assert.equal(p.wall, 'strategy');
  assert.equal(p.objective_key, 'good_meetings');
  const words = JSON.parse(p.exact_payload);
  assert.deepEqual(words.starved.map(s => s.lane), starved.map(s => s.lane));
  assert.ok(words.starved.every(s => typeof s.feeds_it === 'string' && s.feeds_it));
  assert.ok(p.title.length <= 160 && p.why.length <= 1000);
  assert.equal(starvedProposal({ starved, weekOf: '2026-10-26', expiresAt: 'x', decisions: [{ proposal_id: p.proposal_id, decision: 'approved' }] }), null);
  assert.equal(starvedProposal({ starved: [], weekOf: '2026-10-26', expiresAt: 'x' }), null);
});

test('a pool that stands still for three runs asks for new shows and stages, never a person, once a day', () => {
  const history = laneHistory([report(fed, 259), report(fed, 259)]);
  assert.equal(poolFlat({ pool: 259, history }), true);
  assert.equal(poolFlat({ pool: 260, history }), false, 'a pool that grew is not flat');
  assert.equal(poolFlat({ pool: null, history }), false, 'unknown is never flat');
  assert.equal(poolFlat({ pool: 259, history: history.slice(0, 1) }), false);
  assert.equal(poolOf({ amplifier_candidates: [1, 2], quiet_ties: [1], records: { visibility: [1, 2, 3], guests: [1] } }), 7);
  assert.equal(poolOf(null), null);
  const W = '2026-10-26';
  const asks = sourcingRequests({ flat: true, research: [], at: AT, weekOf: W });
  assert.equal(asks.length, 2);
  for (const a of asks) {
    assert.equal(a.kind, 'search');
    assert.equal(a.subject_ref, null);
    assert.ok(a.query.length <= 400 && a.why.length <= 300 && !/@|https?:/.test(a.query));
    assert.match(a.request_id, /^source:(podcasts|stages):2026-10-26:2026-10-27:[0-9a-f]{8}$/);
  }
  // Waiting or answered this week: not asked again; over the cap: asked again the next day only.
  assert.equal(sourcingRequests({ flat: true, research: asks.map(a => ({ request_id: a.request_id, status: 'answered' })), at: AT, weekOf: W }).length, 0);
  assert.equal(sourcingRequests({ flat: true, research: asks.map(a => ({ request_id: a.request_id, status: 'over_cap' })), at: AT, weekOf: W }).length, 0);
  assert.equal(sourcingRequests({ flat: true, research: asks.map(a => ({ request_id: a.request_id, status: 'over_cap' })), at: '2026-10-28T09:00:00Z', weekOf: W }).length, 2);
  // Last week's answer, still in the context, never blocks a pool that is still flat this week.
  const nextWeek = sourcingRequests({ flat: true, research: asks.map(a => ({ request_id: a.request_id, status: 'answered' })), at: '2026-11-03T09:00:00Z', weekOf: '2026-11-02' });
  assert.equal(nextWeek.length, 2);
  assert.ok(nextWeek.every(a => a.request_id.includes(':2026-11-02:2026-11-03:')));
  assert.deepEqual(sourcingRequests({ flat: true, at: AT, weekOf: W, lanesOn: { visibility: false, events: true } }).map(a => a.request_id.split(':')[1]), ['stages']);
  assert.deepEqual(sourcingRequests({ flat: false, at: AT, weekOf: W }), []);
});

test('an open plan gets a check-in every other day, kept current until he answers, and his Purge stops it', () => {
  const NOW = '2026-10-27T09:00:00Z';
  const plan = { proposal_id: 'gmc-route-one', decision: 'approved', decided_at: NOW, stage: 'plan', payload_sha256: 'a'.repeat(64) };
  assert.deepEqual(openPlans([plan], '2026-10-26'), ['gmc-route-one']);
  assert.deepEqual(openPlans([plan, { ...plan, decision: 'done', decided_at: '2026-10-28T09:00:00Z' }], '2026-10-26'), [], 'a plan done is closed');
  assert.deepEqual(openPlans([{ ...plan, proposal_id: 'gmg-2026-10-19' }], '2026-10-26'), [], 'the Monday ask is not a plan');
  assert.deepEqual(openPlans([{ ...plan, proposal_id: 'gms-2026-11-09' }], '2026-11-09'), ['gms-2026-11-09'], 'the spec he signed this week is open');
  assert.deepEqual(openPlans([{ ...plan, proposal_id: 'gms-2026-11-02' }], '2026-11-09'), [], "last week's spec is not this week's plan");
  const a = checkIn({ decisions: [plan], weekOf: '2026-10-26', today: '2026-10-27', expiresAt: 'x', gap: 'Gap: y', lanes: fed });
  assert.equal(a.proposal.stage, 'check_in');
  assert.equal(a.proposal.wall, 'strategy');
  assert.equal(a.proposal.parent_proposal_id, 'gmc-route-one');
  assert.ok(a.proposal.proposal_id.startsWith(CHECK_IN_PREFIX) && a.proposal.proposal_id.length <= 120);
  assert.deepEqual(JSON.parse(a.proposal.exact_payload).lanes, fed);
  // The same two-day window keeps the same id; the next window is a new check-in.
  const days = ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30'];
  const windows = days.map(checkInWindow);
  for (let i = 2; i < windows.length; i++) assert.notEqual(windows[i], windows[i - 2], 'never more than two days without a new check-in');
  const ids = days.map(d => checkIn({ decisions: [plan], weekOf: '2026-10-26', today: d, expiresAt: 'x' }).proposal.proposal_id);
  assert.equal(new Set(ids).size, 3);
  // Answered in this window: nothing more until the next one. Purged: no more check-ins for that plan, said once as a hold.
  assert.equal(checkIn({ decisions: [plan, { proposal_id: a.proposal.proposal_id, decision: 'approved', decided_at: NOW }], weekOf: '2026-10-26', today: '2026-10-27', expiresAt: 'x' }).proposal, null);
  const stopped = checkIn({ decisions: [plan, { proposal_id: a.proposal.proposal_id, decision: 'declined', decided_at: NOW }], weekOf: '2026-10-26', today: '2026-10-29', expiresAt: 'x' });
  assert.equal(stopped.proposal, null);
  assert.deepEqual(stopped.holds.map(h => h.reason), ['check_in_stopped']);
  assert.equal(checkIn({ decisions: [], weekOf: '2026-10-26', today: '2026-10-27', expiresAt: 'x' }).proposal, null, 'no plan open, no check-in');
});

test('his Purge on a check-in stops the plan itself: it is no longer open, and a newer plan gets the check-ins', () => {
  const NOW = '2026-10-27T09:00:00Z';
  const plan = { proposal_id: 'gmc-route-one', decision: 'approved', decided_at: NOW, stage: 'plan', payload_sha256: 'a'.repeat(64) };
  const older = { ...plan, proposal_id: 'gmc-route-old', decided_at: '2026-10-20T09:00:00Z' };
  const first = checkIn({ decisions: [plan, older], weekOf: '2026-10-26', today: '2026-10-27', expiresAt: 'x' }).proposal;
  assert.equal(first.parent_proposal_id, 'gmc-route-one');
  const purge = { proposal_id: first.proposal_id, decision: 'declined', decided_at: NOW };
  assert.deepEqual([...stoppedPlans([plan, older, purge])], ['gmc-route-one']);
  assert.deepEqual(openPlans([plan, older, purge], '2026-10-26'), ['gmc-route-old'], 'a stopped plan is not open');
  const next = checkIn({ decisions: [plan, older, purge], weekOf: '2026-10-26', today: '2026-10-29', expiresAt: 'x' });
  assert.equal(next.proposal.parent_proposal_id, 'gmc-route-old', 'the next open plan gets the check-ins');
  assert.deepEqual(next.holds.map(h => h.reason), ['check_in_stopped']);
  // An approved check-in, or a Purge on another plan's check-in, stops nothing.
  assert.deepEqual([...stoppedPlans([plan, { ...purge, decision: 'approved' }])], []);
  assert.deepEqual([...stoppedPlans([older, purge])], []);
  // A week spec's check-in Purged stops the spec too.
  const spec = { ...plan, proposal_id: 'gms-2026-11-09' };
  const specCheck = checkIn({ decisions: [spec], weekOf: '2026-11-09', today: '2026-11-10', expiresAt: 'x' }).proposal;
  assert.deepEqual([...stoppedPlans([spec, { proposal_id: specCheck.proposal_id, decision: 'declined', decided_at: NOW }])], ['gms-2026-11-09']);
});

test('a lane a cap left at 0 reads capped, never 0, so a full day of Jonny drafts never reads as starved', () => {
  const line = lanesLine({ ...fed, invites: CAPPED, podcasts: CAPPED, stages: CAPPED }, 10);
  assert.match(line, /invites capped, podcasts capped, stages capped/);
  assert.deepEqual(readLanesLine(line).lanes, { ...fed, invites: null, podcasts: null, stages: null });
  // Two capped runs before a 0 are no streak of three.
  const zero = { ...fed, invites: 0, podcasts: 0, stages: 0 };
  const capped = { ...fed, invites: CAPPED, podcasts: CAPPED, stages: CAPPED };
  const history = laneHistory([report(capped, 1), report(capped, 1)]);
  assert.deepEqual(starvedLanes({ lanes: zero, history }).map(s => s.lane).filter(l => ['invites', 'podcasts', 'stages'].includes(l)), []);
  // Posted, not prepared: a lane the report's cut took to 0 is capped; one never counted stays unknown.
  const pitch = (row, ref = null) => ({ row, rank: 1, channel: 'email', exact_payload: JSON.stringify({ mailbox: 'jonny' }), close_condition: { reference: ref } });
  const row = (r, rank) => ({ row: r, rank, channel: 'email', exact_payload: JSON.stringify({ mailbox: null }) });
  const all = [row('reach_out', 1), row('reach_out', 2), pitch('visibility', 'visibility:invite'), pitch('visibility'), pitch('events')];
  const before = laneCounts(all);
  assert.deepEqual([before.reach_out, before.invites, before.podcasts, before.stages], [2, 1, 1, 1]);
  assert.deepEqual(postedLanes(before, all.slice(2)).reach_out, CAPPED);
  assert.equal(postedLanes(undefined, all), undefined);
});

test('the report cut takes the lowest-ranked row actions first and keeps every pitch, invite and form', () => {
  const pitch = (row, i) => ({ id: `J${i}`, row, rank: 1, channel: 'email', exact_payload: JSON.stringify({ mailbox: 'jonny' }) });
  const form = i => ({ id: `F${i}`, row: 'events', rank: 1, channel: 'form', exact_payload: '{}' });
  const row = (r, rank) => ({ id: `${r}${rank}`, row: r, rank, channel: 'email', exact_payload: '{}' });
  const rows = ['reach_out', 'visibility', 'events', 'partners', 'network'].flatMap(r => [1, 2, 3, 4, 5, 6, 7, 8].map(n => row(r, n)));
  const ask = { id: 'ask' };
  const list = [ask, ...rows, ...[1, 2, 3, 4].map(i => pitch('visibility', i)), ...[5, 6, 7].map(i => pitch('events', i)), form(1), form(2)];
  const { kept, dropped } = cutReport(list, 38);
  assert.equal(kept.length, 38);
  assert.equal(dropped, list.length - 38);
  assert.ok(kept.includes(ask));
  assert.equal(kept.filter(p => p.id.startsWith('J') || p.id.startsWith('F')).length, 9, 'every pitch and form kept');
  for (const r of ['reach_out', 'visibility', 'events', 'partners', 'network']) assert.ok(kept.some(p => p.id === `${r}1`), `${r} keeps its best`);
  assert.ok(!kept.some(p => p.rank === 8 && p.row), 'the lowest ranks go first');
  assert.deepEqual(cutReport(list.slice(0, 5), 38), { kept: list.slice(0, 5), dropped: 0 });
});

test('a reply, a booking or a good meeting lifts what is like it, capped, never under 1', () => {
  const show = n => ({ id: id(400 + n), title: `The Example Leadership Show ${n}`, type: 'podcast', audience: 'Chief executives at mid-size companies', episodes: 40, latest_episode_at: '2026-10-20T00:00:00Z', verdict: 'take' });
  const none = wins({ context: { records: { visibility: [show(1)], drafts: [] }, feedback: [] }, at: AT });
  assert.equal(none.any, false);
  assert.equal(none.lift({ kind: 'podcast', topic: 'leadership' }), 1);
  assert.match(winsLine(none), /nothing is lifted yet/);
  const context = {
    records: { visibility: [show(1), show(2)], drafts: [{ visibility_target_id: id(401), sent_at: '2026-10-18T00:00:00Z', reply_class: 'question', replied_at: '2026-10-20T00:00:00Z' }, { visibility_target_id: id(402), sent_at: '2026-10-18T00:00:00Z', booked_at: '2026-10-21T00:00:00Z', replied_at: '2026-10-19T00:00:00Z' }, { visibility_target_id: id(402), sent_at: '2026-10-18T00:00:00Z', booked_at: '2026-10-22T00:00:00Z' }] },
    feedback: [{ subject_ref: `contact:${id(9)}`, proposal_id: 'gmr-connector', decided_at: '2026-10-18T10:00:00Z', carried_out: 'message', amplifier_kind: 'connector', features: { sector: 'media', topic: null } }, { subject_ref: `contact:${id(10)}`, carried_out: false, amplifier_kind: 'investor', features: {} }]
  };
  const meetings = [{ contact_id: id(9), origin_ref: 'proposal:gmr-connector', good: true, held_at: '2026-10-23T10:00:00Z' }, { contact_id: id(10), good: true, held_at: '2026-10-23T10:00:00Z' }];
  const w = wins({ context, meetings, at: AT });
  assert.deepEqual(w.counts, { replies: 1, bookings: 1, note_replies: 0, note_bookings: 0, good_meetings: 1 }, 'one show once; a meeting counts only after a row he carried out');
  assert.equal(w.lift({ kind: 'podcast' }), 1.3);
  assert.equal(w.lift({ kind: 'connector', sector: 'media' }), LIFT_MAX, 'a kind and its sector together, capped');
  assert.equal(w.lift({ kind: 'connector', sector: 'finance' }), 1.3);
  assert.equal(w.lift({ kind: 'investor' }), 1, 'a meeting with no row he carried out lifts nothing');
  assert.match(winsLine(w), /1 pitch answered, 1 booked, 0 notes from his box answered, 0 booked, 1 good meeting/);
  // Outside the window, or after now, counts nothing.
  assert.equal(wins({ context, meetings: [{ contact_id: id(9), origin_ref: 'proposal:gmr-connector', good: true, held_at: '2026-01-01T00:00:00Z' }], at: AT }).counts.good_meetings, 0);
  // The lift reaches the rank: a show of a kind that answered scores higher than the same show without it.
  const t = show(3);
  assert.ok(pitchScore(t, AT, w) > pitchScore(t, AT));
  assert.equal(pitchScore(t, AT, none), pitchScore(t, AT));
  const stage = { ...t, type: 'conference', deadline_at: '2026-12-01T00:00:00Z' };
  // A stage shares the topic's lift, never the podcast kind's.
  assert.ok(Math.abs(speakScore(stage, AT, w) / speakScore(stage, AT) - w.lift({ kind: 'stage', topic: showTopic(stage) })) < 1e-9);
  assert.ok(w.lift({ kind: 'stage', topic: showTopic(stage) }) < w.lift({ kind: 'podcast', topic: showTopic(stage) }));
});

test('a live run with three flat runs behind it leads with the gap and its lanes, asks him once, and asks the desk for shows and stages', async () => {
  const flat = { ...fed, events: 0, partners: 0, invites: 0, stages: 0 };
  const pool = (() => { const c = capsContext(); return c.amplifier_candidates.length + c.records.visibility.length + c.records.guests.length; })();
  const asked = [];
  const research = async requests => { asked.push(...requests); return requests.map(r => ({ request_id: r.request_id, status: 'empty', results: [] })); };
  const history = async () => [report(flat, pool), report(flat, pool)];
  const stagesOff = () => { const c = capsContext(); c.records.visibility = c.records.visibility.filter(t => t.type === 'podcast'); c.records.guests = []; return c; };
  const { result, report: rep } = await capsReport({ runDispatch, directiveFixture, parseCanon, blobSha, parseRecord, policy, context: stagesOff, features: { research: true }, research, run: { historyReader: history } });
  assert.equal(result.status, 'succeeded');
  assert.match(rep.activity[0].line, /^Gap: /);
  assert.match(rep.activity[1].line, /^Lanes: /);
  const lanes = readLanesLine(rep.activity[1].line);
  assert.equal(lanes.lanes.stages, 0);
  const ask = rep.proposals.find(p => p.proposal_id.startsWith(STARVED_PREFIX));
  assert.ok(ask, 'one strategy ask for the starved lanes');
  assert.ok(JSON.parse(ask.exact_payload).starved.some(s => s.lane === 'stages'));
  assert.equal(ask.payload_sha256, payloadDigest((({ payload_sha256, ...b }) => b)(ask)));
  assert.ok(rep.activity.some(a => /^Starved: /.test(a.line)));
  // The pool shrank against three runs ago, so the desk is asked for new shows and stages, after any address lookups.
  assert.ok(asked.some(r => r.request_id.startsWith('source:podcasts:')));
  assert.ok(rep.activity.some(a => /asked the research desk for new shows and stages/.test(a.line)));
  // Without the history (Control Center does not list recent reports), nothing is assumed starved and nothing is sourced.
  asked.length = 0;
  const bare = await capsReport({ runDispatch, directiveFixture, parseCanon, blobSha, parseRecord, policy, context: stagesOff, features: { research: true }, research });
  assert.ok(!bare.report.proposals.some(p => p.proposal_id.startsWith(STARVED_PREFIX)));
  assert.ok(!asked.some(r => r.request_id.startsWith('source:')));
  assert.ok(bare.report.activity.some(a => /^Starved lanes: not known/.test(a.line)));
  // The printed outcome says why, so a green run that sources nothing is visible in its own log.
  assert.equal(result.momentum.history, 'read');
  assert.equal(result.momentum.flat, true);
  assert.ok(result.momentum.sourcing_built > 0);
  assert.equal(result.rows.sourcing_cut, 0);
  assert.equal(bare.result.momentum.history, 'unserved');
  assert.equal(bare.result.momentum.flat, false);
  assert.ok(!bare.report.holds.some(h => h.reason === 'lane_history_unread'), 'a feature Control Center does not serve is a counted line, not a hold');
  // A served read that fails was a silent catch: it is a hold now.
  const broken = await capsReport({ runDispatch, directiveFixture, parseCanon, blobSha, parseRecord, policy, context: stagesOff, features: { research: true }, research, run: { historyReader: async () => { throw new Error('recent reports unavailable'); } } });
  assert.equal(broken.result.status, 'succeeded');
  assert.equal(broken.result.momentum.history, 'failed');
  assert.ok(broken.report.holds.some(h => h.reason === 'lane_history_unread'));
});

test('a wake after Jonny\'s ten are drafted reads his lanes as capped, so the weekly ask never calls them starved', async () => {
  const full = () => { const c = capsContext(); c.records.drafts = Array.from({ length: 10 }, (_, i) => ({ visibility_target_id: null, mailbox: 'jonny', created_at: `2026-10-27T0${Math.floor(i / 5) + 6}:1${i % 5}:00Z` })); return c; };
  const zero = { ...fed, invites: 0, podcasts: 0, stages: 0 };
  const history = async () => [report(zero, 1), report(zero, 1)];
  const { report: rep } = await capsReport({ runDispatch, directiveFixture, parseCanon, blobSha, parseRecord, policy, context: full, run: { historyReader: history } });
  const lanes = rep.activity.find(a => /^Lanes: /.test(a.line)).line;
  assert.match(lanes, /podcasts capped/);
  assert.match(lanes, /stages capped/);
  const ask = rep.proposals.find(p => p.proposal_id.startsWith(STARVED_PREFIX));
  assert.ok(!ask || !JSON.parse(ask.exact_payload).starved.some(s => ['invites', 'podcasts', 'stages'].includes(s.lane)), 'a capped lane is not starved');
});

test("an answer or a booked call on one of his own notes (morning, row_press) lifts what the row action was, joined by proposal_id (I-03)", () => {
  const feedback = [
    { proposal_id: 'gmr-a', subject_ref: `contact:${id(21)}`, amplifier_kind: 'operator', features: { sector: 'finance', topic: 'ai_ops' } },
    { proposal_id: 'gmr-b', subject_ref: `contact:${id(22)}`, amplifier_kind: 'investor', features: {} },
    { proposal_id: 'gmr-c', subject_ref: `contact:${id(23)}`, amplifier_kind: 'connector', features: {} }
  ];
  const drafts = [
    { job: 'morning', proposal_id: 'gmr-a', sent_at: '2026-10-18T00:00:00Z', reply_class: 'interested', replied_at: '2026-10-20T00:00:00Z' },
    { job: 'row_press', proposal_id: 'gmr-b', sent_at: '2026-10-18T00:00:00Z', replied_at: '2026-10-19T00:00:00Z', booked_at: '2026-10-21T00:00:00Z' },
    { job: 'guests', proposal_id: 'gmr-c', replied_at: '2026-10-20T00:00:00Z' },
    { job: 'morning', proposal_id: 'gmr-unknown', replied_at: '2026-10-20T00:00:00Z' },
    { job: 'morning', proposal_id: 'gmr-a', booked_at: '2026-01-01T00:00:00Z' }
  ];
  const w = wins({ context: { records: { visibility: [], drafts }, feedback }, at: AT });
  assert.equal(w.counts.note_replies, 1);
  assert.equal(w.counts.note_bookings, 1);
  assert.equal(w.lift({ kind: 'operator', sector: 'finance' }), 1.2, 'a reply lifts the kind and its sector by 1 each');
  assert.equal(w.lift({ kind: 'investor' }), 1.2, 'a booked call lifts by 2');
  assert.equal(w.lift({ kind: 'connector' }), 1, "another job's draft, a proposal it cannot join and a draft outside the window lift nothing");
  assert.match(winsLine(w), /1 note from his box answered, 1 booked/);
});

test('a reply to an approved exact email the executor sent from his box is a win of his own note (job executor, I-03)', () => {
  const feedback = [{ proposal_id: 'gmr-x', subject_ref: `contact:${id(31)}`, amplifier_kind: 'operator', features: {} }];
  const drafts = [{ job: 'executor', proposal_id: 'gmr-x', reply_class: 'question', sent_at: '2026-10-18T00:00:00Z', replied_at: '2026-10-20T00:00:00Z' }];
  assert.equal(wins({ context: { records: { visibility: [], drafts }, feedback }, at: AT }).counts.note_replies, 1);
});

test('reply outcomes from Control Center cannot turn a refusal, opt-out or an automatic response into demand', () => {
  const feedback = [{ proposal_id: 'gmr-example', amplifier_kind: 'connector', features: { sector: 'media' } }];
  const score = (fields, show = false) => {
    const draft = { ...(show ? { visibility_target_id: id(401) } : { job: 'morning', proposal_id: 'gmr-example' }),
      sent_at: '2026-10-18T00:00:00Z', replied_at: '2026-10-20T00:00:00Z', ...fields };
    const visibility = [{ id: id(401), type: 'podcast', title: 'Leadership for media owners' }];
    return wins({ context: { records: { visibility, drafts: [draft] }, feedback }, at: AT });
  };
  for (const show of [true, false]) {
    for (const reply_class of ['negative', 'stop', 'out_of_office', 'left_company', 'automatic', 'sensitive', 'not_now', 'other', 'unknown']) {
      assert.equal(score({ reply_class }, show).any, false, reply_class);
    }
    for (const field of ['opted_out_at', 'bounced_at', 'away_until', 'left_company_at']) {
      assert.equal(score({ [field]: '2026-10-21T08:00:00Z' }, show).any, false, field);
    }
    assert.equal(score({ reply_from: 'auto' }, show).any, false);
    for (const reply_class of ['interested', 'call_yes', 'question', 'referral']) {
      assert.equal(score({ reply_class }, show).any, true, reply_class);
    }
    assert.equal(score({ reply_class: 'not_now', booked_at: '2026-10-22T12:00:00Z' }, show).counts[show ? 'bookings' : 'note_bookings'], 1);
  }
});

test('a rated meeting credits its recorded proposal, never a later or unsent note to the same contact', async () => {
  const { readMeetings } = await import('../src/stages/meetings.mjs');
  const meeting = { meeting_id: 'mtg_' + '1'.repeat(32), contact_id: id(21), held_at: '2026-10-23T10:00:00Z',
    good: true, good_at: '2026-10-23T11:00:00Z', origin_path: 'partner', origin_ref: 'proposal:gmr-right' };
  const read = readMeetings({ observed_at: AT, meetings: [meeting], coverage: [{ source: 'meetings', available: true, complete: true }] });
  const right = { proposal_id: 'gmr-right', subject_ref: 'contact:' + id(21), amplifier_kind: 'operator', carried_out: 'copied', decided_at: '2026-10-18T10:00:00Z' };
  const wrong = { ...right, proposal_id: 'gmr-other', amplifier_kind: 'investor' };
  const score = (feedback, drafts = []) => wins({ context: { feedback, records: { drafts } }, meetings: read.meetings, at: AT });
  assert.equal(score([wrong, right]).lift({ kind: 'investor' }), 1);
  assert.equal(score([wrong, right]).lift({ kind: 'operator' }), 1.3);
  assert.equal(score([wrong]).any, false);
  assert.equal(score([{ ...right, decided_at: '2026-10-24T10:00:00Z' }]).any, false);
  const withoutRef = { ...read.meetings[0], origin_ref: null };
  for (const origin_path of ['existing-relationship', 'inbound', 'unknown', null]) {
    assert.equal(wins({ context: { feedback: [right] }, meetings: [{ ...withoutRef, origin_path }], at: AT }).any, false, 'a contact match cannot stand in for a missing proposal source');
  }
  const draft = { ...right, carried_out: 'draft' };
  assert.equal(score([draft]).any, false);
  assert.equal(score([draft], [{ proposal_id: right.proposal_id, contact_id: id(21), sent_at: '2026-10-22T10:00:00Z' }]).counts.good_meetings, 1);
});

test('reply timestamps alone never lift rank, and a later booking wins once in either order', () => {
  for (const show of [true, false]) {
    const d = { job: 'morning', sent_at: '2026-10-19T10:00:00Z', replied_at: '2026-10-20T10:00:00Z',
      ...(show ? { visibility_target_id: id(401) } : { proposal_id: 'gmr-x' }) };
    const score = drafts => wins({ context: { records: { visibility: [{ id: id(401), type: 'podcast', title: 'Invented show' }], drafts },
      feedback: [{ proposal_id: 'gmr-x', amplifier_kind: 'connector' }] }, at: AT });
    assert.equal(score([d]).any, false);
    assert.match(winsLine(score([d])), /no classification/);
    const reply = { ...d, reply_class: 'question' };
    assert.equal(score([{ ...reply, sent_at: '2026-10-23T10:00:00Z' }]).any, false);
    const booking = { ...d, booked_at: '2026-10-21T10:00:00Z' };
    for (const rows of [[reply, booking], [booking, reply]]) {
      const w = score(rows);
      assert.equal(w.counts[show ? 'bookings' : 'note_bookings'], 1);
      assert.equal(w.counts[show ? 'replies' : 'note_replies'], 0);
    }
  }
});
