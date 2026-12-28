import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withSkips, awayHeld, toKeep, kept, followsTooOld, writesTo } from '../src/stages/skips.mjs';
import { skippedPeople, lessons, refusedBy } from '../src/stages/rows.mjs';
import { suppressionList } from '../src/stages/suppression.mjs';
import { pitchRows } from '../src/stages/pitches.mjs';
import { canon } from './support/section12.mjs';
import { dispatchOnce, contextOf, person, note, asked, id, cc, ago, NOW, SKIPS_ON, LIVE, page, search, actionOf } from './support/outreach-day.mjs';

// Hearing of a Skip (Ruling, Krish, 2026-12-28; protocol 1.64.0). Synthetic only.
const chair = n => person(n, 'Chapter Chair, YPO Gold');
const waiting = (n, over = {}) => note(n, 3, { sent_at: null, created_at: ago(3), ...over });
const sends = report => report.proposals.filter(p => p.wall === 'send');
const about = (report, n) => sends(report).filter(p => writesTo(p).has(id(n)));
/** A first run that proposed a note to person 1 and 2, and the context after he skipped the first. */
async function skippedAfter({ until = '2027-01-09', coverage = [], feedback = {}, draft = {} } = {}) {
  const first = (await dispatchOnce({ context: contextOf({ amplifiers: [chair(1), chair(2)] }) })).report;
  const p = about(first, 1)[0];
  const context = contextOf({ amplifiers: [chair(1), chair(2)], drafts: [waiting(1, { skipped_until: until, ...draft })], feedback: [asked(1, { proposal_id: p.proposal_id, state: 'pending', carried_out: null, decided_at: null, ...feedback })], coverage });
  return { first: { ...first, run_id: 'gma-earlier' }, p, context };
}
/** An earlier report under its own digest, as Control Center stored it. */
async function stored(report) { const { reportDigest } = await import('../src/dispatch.mjs').then(async m => m.reportDigest ? m : import('../src/control-center.mjs')); const { payload_sha256, ...body } = report; return { ...body, payload_sha256: reportDigest(body) }; }

test('the message he skipped is kept byte for byte, but for an expiry two days after they come back, and nobody else is touched', async () => {
  const { first, p, context } = await skippedAfter();
  const { report, reads } = await dispatchOnce({ context, reports: [await stored(first)], ...SKIPS_ON });
  const mine = about(report, 1);
  assert.equal(mine.length, 1);
  assert.deepEqual({ ...mine[0], expires_at: null }, { ...p, expires_at: null });
  assert.equal(mine[0].payload_sha256, p.payload_sha256);
  assert.equal(mine[0].expires_at, '2027-01-12T00:00:00.000Z');
  assert.ok(reads.includes('gma-earlier'));
  assert.equal(about(report, 2).length, 1);
  const line = report.activity.map(a => a.line).find(l => /skipped/.test(l));
  assert.equal(line, 'Krish skipped 1 person on his phone for now. 1 message is kept until they come back, and nothing else was written to them.');
  assert.equal(report.withdrawn?.length ?? 0, 0);
});

test("with an earlier Control Center the field means nothing: nobody is held, kept or counted, and no report is read back", async () => {
  const { first, context } = await skippedAfter();
  const { report } = await dispatchOnce({ context, reports: [await stored(first)] });
  const plain = structuredClone(context); delete plain.records.drafts[0].skipped_until;
  assert.deepEqual(report.proposals, (await dispatchOnce({ context: plain, reports: [await stored(first)] })).report.proposals);
  assert.equal(report.activity.some(a => /skipped/i.test(a.line)), false);
  assert.equal('skipped_until' in withSkips(context, { capabilities: {}, today: '2026-12-28' }).context.records.drafts[0], false);
});

test('a skip is never a No: nothing about it is learned, and the list Control Center applies between runs does not name them', () => {
  const drafts = [waiting(1, { skipped_until: '2027-01-09' })];
  const L = lessons([], NOW, drafts);
  assert.deepEqual([L.never.size, L.notOnRow.size, L.until.size, L.topics.size, L.audiences.size, L.pitchOff.size], [0, 0, 0, 0, 0, 0]);
  assert.equal(refusedBy(L, { subject: `contact:${id(1)}`, row: 'network' }, NOW), 'skipped_for_now');
  assert.equal(refusedBy(L, { subject: `contact:${id(2)}`, row: 'network' }, NOW), null);
  assert.equal(JSON.stringify(suppressionList([], NOW, drafts)).includes(id(1)), false);
});

test("nobody away is written to by any row or plan, from either box, or by a show's pitch they book", () => {
  const away = skippedPeople([waiting(1, { skipped_until: '2026-12-29' }), waiting(2, { skipped_until: '2026-12-28' }), waiting(3, { skipped_until: null })], NOW);
  assert.deepEqual([...away], [[id(1), '2026-12-29']], 'the day they come back, they are back');
  const send = (over, who = id(1)) => ({ proposal_id: `p${Object.keys(over)}`, wall: 'send', exact_payload: JSON.stringify({ version: 2, recipient_contact_id: who }), ...over });
  const list = [send({ a: 1, subject_ref: 'target:x' }), send({ b: 1, subject_ref: `contact:${id(1).toUpperCase()}` }, id(9)), { proposal_id: 'plan', wall: 'strategy', exact_payload: JSON.stringify({ first_action: { recipient_contact_id: id(1) } }) }, send({ c: 1 }, id(2)), { proposal_id: 'note', wall: 'none', subject_ref: `contact:${id(1)}` }];
  assert.deepEqual([...awayHeld(list, away)], ['pa', 'pb', 'plan'].map(x => list.find(p => p.proposal_id === x || p.proposal_id.startsWith(x) && x !== 'plan')?.proposal_id));
  const L = lessons([], NOW, [waiting(1, { skipped_until: '2026-12-30' })]);
  assert.equal(refusedBy(L, { subject: 'target:x', row: 'visibility', contact: id(1) }, NOW), 'skipped_for_now');
  assert.ok(typeof pitchRows === 'function' && canon);
});

test('where the skips could not be read, nothing is changed for anybody he may have skipped', async () => {
  const { first, context } = await skippedAfter({ until: null, coverage: [{ source: 'skips', available: false, complete: false }] });
  const { report } = await dispatchOnce({ context, reports: [await stored(first)], ...SKIPS_ON });
  assert.equal(about(report, 1).length, 0, 'not replaced, not sent again, not taken back');
  assert.equal(about(report, 2).length, 1);
  assert.match(report.activity.map(a => a.line).find(l => /skipped/.test(l)), /^Control Center could not read whom Krish skipped/);
  const whole = await skippedAfter({ until: null });
  assert.equal(about((await dispatchOnce({ context: whole.context, reports: [], ...SKIPS_ON })).report, 1).length, 1, 'a null that was read says he skipped nobody');
});

test('only a message still pending is kept: his answer stands, a sent one is gone, and one not found is said', async () => {
  const cases = [[{ feedback: { state: 'declined', reason_code: 'other' } }, 0, false], [{ draft: { sent_at: ago(1) } }, 0, false], [{}, 1, false]];
  for (const [change, n, missing] of cases) {
    const { first, context } = await skippedAfter(change);
    const { report } = await dispatchOnce({ context, reports: [await stored(first)], ...SKIPS_ON });
    assert.deepEqual([about(report, 1).length, report.holds.some(h => h.reason === 'skipped_message_not_found')], [n, missing], JSON.stringify(change));
  }
  const { first, context } = await skippedAfter();
  for (const reports of [[], [{ ...await stored(first), payload_sha256: 'f'.repeat(64) }]]) {
    const { report } = await dispatchOnce({ context, reports, ...SKIPS_ON });
    assert.equal(about(report, 1).length, 0);
    assert.match(report.holds.find(h => h.reason === 'skipped_message_not_found').detail, /^1 message to somebody Krish skipped for now was not in this engine's last 10 reports/);
  }
});

test('an expiry that is already late enough is left alone, and the kept proposal is named by the draft through his feedback', () => {
  const p = { proposal_id: 'gmw-a', expires_at: '2027-03-01T00:00:00.000Z' };
  assert.equal(kept(p, '2027-01-09'), p);
  assert.equal(kept({ ...p, expires_at: '2027-01-11T10:00:00.000Z' }, '2027-01-09').expires_at, '2027-01-12T00:00:00.000Z');
  const context = contextOf({ drafts: [waiting(1, { skipped_until: '2027-01-09' })], feedback: [asked(1, { state: 'pending', proposal_id: 'gmw-a' })] });
  assert.deepEqual([...toKeep(context, NOW)], [['gmw-a', { until: '2027-01-09', contact: id(1) }]]);
  assert.equal(toKeep({ ...context, feedback: [] }, NOW).size, 0);
});

test('from the day they come back they are read as somebody new, even with the draft still in his Gmail', async () => {
  const back = waiting(1, { skipped_until: '2026-12-28' }), f = asked(1, { state: 'pending', carried_out: 'draft', decided_at: ago(14) });
  assert.equal(refusedBy(lessons([f], NOW, [back]), { subject: `contact:${id(1)}`, row: 'reach_out' }, NOW), null);
  assert.equal(refusedBy(lessons([f], NOW, [{ ...back, skipped_until: null }]), { subject: `contact:${id(1)}`, row: 'reach_out' }, NOW), 'snoozed', 'a draft nobody skipped keeps its pause');
  const { report } = await dispatchOnce({ context: contextOf({ amplifiers: [chair(1)], drafts: [back], feedback: [f] }), ...SKIPS_ON });
  assert.equal(about(report, 1).length, 1);
  assert.equal(cc(1), back.proposal_id);
});

test("read as Control Center serves it since 28 December: every draft has the field, null for most, a line in coverage, and both flags on", async () => {
  const { first, p, context } = await skippedAfter({ coverage: [{ source: 'skips', available: true, complete: true, rows: 1, observed_at: NOW, reason: null }] });
  // A second message to the same person from another job carries the day too, and one to somebody else carries null.
  context.records.drafts.push(waiting(1, { id: cc(901), proposal_id: null, job: 'executor', sent_at: ago(40), skipped_until: '2027-01-09' }), waiting(3, { skipped_until: null, sent_at: ago(2) }));
  context.schema_version = '1.64.0';
  const { result, report } = await dispatchOnce({ context, reports: [await stored(first)], ...LIVE });
  assert.equal(result.status, 'succeeded');
  assert.deepEqual([about(report, 1).map(x => x.proposal_id), about(report, 1)[0].payload_sha256, about(report, 1)[0].expires_at], [[p.proposal_id], p.payload_sha256, '2027-01-12T00:00:00.000Z']);
  assert.equal(about(report, 2).length, 1);
  assert.equal(report.proposals.some(x => 'facts' in x), false, 'facts are a switch of their own');
  // With the table read and nobody skipped, nothing is said and nothing is read back.
  for (const d of context.records.drafts) d.skipped_until = null;
  const none = await dispatchOnce({ context, reports: [await stored(first)], ...LIVE });
  assert.equal(none.report.activity.some(a => /skipped/i.test(a.line)), false);
  assert.equal(none.reads.includes('gma-earlier'), false);
});

test('a skipped follow-up is let go when its first message would be over 28 days old on the day the person comes back', async () => {
  const day = n => new Date(Date.parse(NOW) + n * 86400000).toISOString().slice(0, 10);
  const to = days => ({ network: [person(2, 'Chief Executive Officer')], research: [search(2, [page(2, { published: ago(1) })])], drafts: [note(2, days)], feedback: [asked(2, { decided_at: ago(days) })] });
  const run = async (days, away) => {
    const first = (await dispatchOnce({ context: contextOf(to(days)) })).report, p = about(first, 2)[0];
    assert.equal(actionOf(p).kind, 'follow_up');
    const c = to(days);
    c.drafts[0].skipped_until = day(away);
    c.drafts.push(waiting(2, { id: cc(902), proposal_id: cc(77), created_at: ago(1), skipped_until: day(away) }));
    c.feedback.push(asked(77, { proposal_id: p.proposal_id, subject_ref: p.subject_ref, state: 'pending', carried_out: null, decided_at: null }));
    const { report } = await dispatchOnce({ context: contextOf(c), reports: [await stored({ ...first, run_id: 'gma-earlier' })], ...LIVE });
    return [about(report, 2).length, report.holds.find(h => h.reason === 'skipped_follow_up_too_old')?.detail ?? null];
  };
  assert.deepEqual(await run(14, 14), [1, null]);
  assert.deepEqual(await run(16, 14), [0, '1 follow-up to somebody Krish skipped for now is not kept: the first message would be more than 28 days old by the time the person comes back.']);
  const follow = { exact_payload: JSON.stringify({ kind: 'follow_up', follows: cc(2) }) };
  assert.equal(followsTooOld(follow, day(14), []), true, 'a first message nobody can date is not known to be young enough');
  assert.equal(followsTooOld({ exact_payload: JSON.stringify({ kind: undefined }) }, day(14), []), false, 'a first message has no such limit');
});
