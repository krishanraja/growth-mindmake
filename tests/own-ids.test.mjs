import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withOwnIds, ownId, unmatched, withoutOwnPause } from '../src/stages/own-ids.mjs';
import { unsentJonny } from '../src/stages/rows.mjs';
import { backlogStop } from '../src/stages/sends.mjs';
import { wins } from '../src/stages/wins.mjs';
import { askOutcomes } from '../src/stages/asks.mjs';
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

test("a pitch waiting in Jonny's box is found again by the engine's own id, and one Krish declined is not", () => {
  const jonny = draft(own('gmp-', 1), { mailbox: 'jonny', job: 'booked' }), context = { feedback: [], records: { drafts: [jonny] } };
  assert.equal(unsentJonny(served(context).records.drafts, [], NOW).size, 0, 'a UUID alone names nothing');
  const read = asRead(context);
  assert.deepEqual([...unsentJonny(read.records.drafts, read.feedback, NOW).keys()], [own('gmp-', 1)]);
  assert.equal(unsentJonny(read.records.drafts, read.feedback.map(f => ({ ...f, state: 'declined' })), NOW).size, 0);
});

test('a waiting draft written again passes the limit he set, a note he got an answer to counts, and an ask is followed, all by the own id', () => {
  const read = asRead({ feedback: [], records: { drafts: [draft(own('gmw-', 1), { replied_at: '2026-12-27T12:00:00Z', sent_at: '2026-12-26T12:00:00Z' }), draft(own('gmw-', 2)), draft(own('gmq-', 3), { job: 'row_press', sent_at: '2026-12-26T12:00:00Z' })] } });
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
