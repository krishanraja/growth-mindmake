import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withOwnIds, ownId, unmatched, leftAlone, withoutOwnPause } from '../src/stages/own-ids.mjs';
import { unsentJonny } from '../src/stages/rows.mjs';
import { backlogStop } from '../src/stages/sends.mjs';
import { wins } from '../src/stages/wins.mjs';
import { askOutcomes } from '../src/stages/asks.mjs';
import { pitchRows, pitchedStages, stageProposalId } from '../src/stages/pitches.mjs';
import { STAGE } from './support/standard.mjs';
import { canon } from './support/section12.mjs';
import { dispatchOnce, contextOf, LIVE, POLICY } from './support/outreach-day.mjs';
import { served, asRead, rowId } from './support/own-ids.mjs';

// A proposal has two ids, and a draft names Control Center's (Krish's change of 2026-12-28, part A). Synthetic only.
const NOW = '2026-12-28T09:00:00.000Z', id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const own = (prefix, n) => `${prefix}${String(n).repeat(32)}`;
const draft = (proposal_id, over = {}) => ({ contact_id: id(1), mailbox: 'krish', job: 'morning', proposal_id, created_at: '2026-12-27T08:00:00Z', sent_at: null, ...over });

test('each draft is given the engine\'s own id once, from feedback, and one no feedback names is unknown', () => {
  const c = withOwnIds({ feedback: [{ id: rowId('a').toUpperCase(), proposal_id: own('gmx-', 1) }], records: { drafts: [draft(rowId('a')), draft(rowId('b')), draft(null), draft(own('gmy-', 2))] } });
  assert.deepEqual(c.records.drafts.map(ownId), [own('gmx-', 1), null, null, own('gmy-', 2)]);
  assert.deepEqual(c.records.drafts.map(unmatched), [false, true, false, false], 'unknown is a proposal nobody can name; no proposal is no question');
  assert.equal(c.records.drafts[0].proposal_id, rowId('a'), "Control Center's own stays, for `follows`");
  const none = { records: {} };
  assert.equal(withOwnIds(none), none);
});

test("with the switch on, a pitch waiting in Jonny's box is found again by the engine's own id, and one Krish declined is not", () => {
  const jonny = draft(own('gmp-', 1), { mailbox: 'jonny', job: 'booked' }), context = { feedback: [], records: { drafts: [jonny] } };
  assert.equal(unsentJonny(served(context).records.drafts, [], NOW).size, 0, 'a UUID alone names nothing');
  assert.equal(unsentJonny(asRead(context).records.drafts, asRead(context).feedback, NOW).size, 0, 'off, which is how it stands');
  const read = asRead(context, { jonny: true });
  assert.deepEqual([...unsentJonny(read.records.drafts, read.feedback, NOW).keys()], [own('gmp-', 1)]);
  assert.equal(unsentJonny(read.records.drafts, read.feedback.map(f => ({ ...f, state: 'declined' })), NOW).size, 0);
});

test('a waiting draft written again passes the limit he set, a note he got an answer to counts, and an ask is followed, all by the own id', () => {
  const read = asRead({ feedback: [], records: { drafts: [draft(own('gmw-', 1), { reply_class: 'question', replied_at: '2026-12-27T12:00:00Z', sent_at: '2026-12-26T12:00:00Z' }), draft(own('gmw-', 2)), draft(own('gmq-', 3), { job: 'row_press', sent_at: '2026-12-26T12:00:00Z' })] } });
  const email = p => ({ proposal_id: p, exact_payload: JSON.stringify({ version: 2, channel: 'email', mailbox: 'krish', subject: 's', body: 'b' }) });
  assert.deepEqual([...backlogStop({ proposals: [email(own('gmw-', 2)), email(own('gmw-', 9))], drafts: read.records.drafts, bounds: { krish: 1 } }).held], [own('gmw-', 9)]);
  assert.equal(wins({ context: read, at: NOW }).counts.note_replies, 1);
  const asks = askOutcomes({ context: read, features: { mail_outcomes: true }, refs: new Map([[own('gmq-', 3), 'lane-a-ref']]) });
  assert.deepEqual(asks.asks.map(a => [a.ref, a.state]), [['lane-a-ref', 'sent']]);
});

test("a follow-up is judged without the pause its own note started, and no other row is touched", () => {
  const rows = [{ id: rowId('a'), proposal_id: own('gmx-', 1), carried_out: 'draft' }, { id: rowId('b'), proposal_id: own('gmx-', 2), carried_out: 'draft' }];
  assert.deepEqual(withoutOwnPause(rows, draft(rowId('a'))).map(f => f.carried_out), [null, 'draft']);
});

// ── Jonny's drafts are left alone (Ruling, Krish, 2026-12-28) ───────────────

const D = 86400000, ago = days => new Date(Date.parse(NOW) - days * D).toISOString();
const show = n => ({ id: id(200 + n), title: `The Example Show ${n}`, type: 'podcast', status: 'queued', ...STAGE.take, organizer: 'Avery Example', buried_at: null, applied_at: null, product_slug: null,
  event_url: `https://podcasts.example/show-${n}`, feed_url: `https://feeds.example/${n}`, episodes: 80, latest_episode_at: ago(9), booking_contact_id: id(100 + n), booking_source: 'feed_owner', audience: 'Marketing leaders at mid-size companies' });
const pitch = n => stageProposalId(id(200 + n), 'pitch');
/** Four pitches waiting unsent in Jonny's box, as Control Center serves them, and `fresh` shows nobody has pitched. */
const jonnyDay = (fresh = 4, over = {}) => {
  const old = [1, 2, 3, 4], shows = [...old, ...Array.from({ length: fresh }, (_, i) => 5 + i)].map(show);
  return served(contextOf({ records: { visibility: shows }, routes: Object.fromEntries(shows.map(s => [s.booking_contact_id, { email: 'verified', in_network: false }])),
    drafts: old.map(n => draft(pitch(n), { mailbox: 'jonny', job: 'booked', contact_id: id(100 + n), visibility_target_id: id(200 + n), created_at: ago(5), ...over })),
    feedback: old.map(n => ({ id: pitch(n), state: 'done', carried_out: 'draft', row: 'visibility', reference: 'visibility:pitch', subject_ref: `target:${id(200 + n)}`, decided_at: ago(5) })) }));
};
const toOld = list => list.filter(p => [1, 2, 3, 4].some(n => p.proposal_id === pitch(n) || p.subject_ref === `target:${id(200 + n)}`));

test("nothing waiting in Jonny's box is written again or replaced while the switch is off, and new pitches go on as they did", async () => {
  assert.equal(POLICY.jonny_drafts.rewrite_unsent, false, "off until Jonny agrees");
  const { report } = await dispatchOnce({ context: jonnyDay(), ...LIVE });
  const pitches = report.proposals.filter(p => p.wall === 'send');
  assert.deepEqual([pitches.length, toOld(pitches).length], [4, 0]);
  assert.ok(pitches.every(p => JSON.parse(p.exact_payload).mailbox === 'jonny'));
  // The switch is the only thing that decides it.
  const on = (await dispatchOnce({ context: jonnyDay(), ...LIVE, policy: { ...POLICY, jonny_drafts: { rewrite_unsent: true } } })).report;
  assert.equal(toOld(on.proposals).length, 4);
  for (const v of [undefined, null, 'true', 1]) assert.equal(toOld((await dispatchOnce({ context: jonnyDay(0), ...LIVE, policy: { ...POLICY, jonny_drafts: { rewrite_unsent: v } } })).report.proposals).length, 0, String(v));
});

test("off, every rule about Jonny's box reads as it did before the ids were matched", () => {
  // Before, the stages read the context as it was served: that is the first of each pair.
  const raw = jonnyDay(), now = withOwnIds(raw);
  assert.deepEqual([...pitchedStages(now)].sort(), [...pitchedStages(raw)].sort());
  const rows = c => pitchRows({ context: c, weekGoals: [], canon, record: null, files: [], at: NOW, networkRoutes: true });
  assert.deepEqual(rows(now).proposals, rows(raw).proposals);
  assert.deepEqual(rows(now).held, rows(raw).held);
  assert.deepEqual(now.records.drafts.map(leftAlone), [true, true, true, true]);
  assert.equal(leftAlone(withOwnIds(raw, { jonny: true }).records.drafts[0]), false);
  assert.equal(leftAlone(draft(rowId('x'))), false, 'his own box is not left alone');
});

test("a person he skipped keeps Jonny's waiting draft just as it is: not sent again, not replaced when they come back", async () => {
  for (const until of ['2027-01-09', '2026-12-28']) {
    const context = jonnyDay(0, { skipped_until: until });
    for (const f of context.feedback) f.state = 'pending';
    const { report, reads } = await dispatchOnce({ context, ...LIVE, reports: [] });
    assert.deepEqual([toOld(report.proposals).length, reads.filter(r => r !== report.run_id).length, report.holds.some(h => h.reason === 'skipped_message_not_found')], [0, 0, false], until);
  }
});

test('nobody a pitch from Jonny\'s box goes to is searched for the page behind a fact', async () => {
  const asked = [], research = async l => { asked.push(...l); return l.map(r => ({ ...r, status: 'empty', answer: null, evidence: [], requested_at: NOW, answered_at: NOW })); };
  const { report } = await dispatchOnce({ context: { ...jonnyDay(), fact_searches: { state: 'ready', searches_left: 16, asked: [] } }, versions: LIVE.versions, features: { ...LIVE.features, fact_searches: true, research: true }, research });
  assert.ok(report.proposals.some(p => p.wall === 'send' && JSON.parse(p.exact_payload).mailbox === 'jonny'), 'there are pitches for his box');
  assert.deepEqual(asked.filter(r => r.request_id.startsWith('fact:')), []);
  assert.match(report.activity.map(a => a.line).join('\n'), /Pages behind facts since 2026-12-28: 0 searched, 0 with a sentence to use \(0 in his own voice\)\. This run: 0 searched, 0 with one\./);
});
