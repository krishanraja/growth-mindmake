import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import {
  askRef, talkLink, talkLinkOn, askLinkHold, linksIn, parseBatch, laneHold, askRows, isAskProposal, askWordText, batchProposal, askHolds,
  askOutcomes, askTest, askLine, leaveForAsks, priorAsks, takesAsks, TALK_LINK_ON, ASKS_MAX, ASK_LANE, ASK_PREFIX, ASK_BATCH_PREFIX, ASK_REF, ASK_LANE_DAYS, ASK_WINDOW_MAX_DAYS, LANE_A_VERSION
} from '../src/stages/asks.mjs';
import { compile, defaultSpec, summary, NO_ASKS, STAGE_CAPS, WEEK_SCHEMA } from '../src/crew/compile.mjs';
import { schemaErrors, payloadDigest } from '../src/guards.mjs';
import { canon, AT } from './support/section12.mjs';

// Lane A (GET-GOING 1.11): Krish's personal asks for a paid first session.
// Synthetic only: invented ids, words and offer lines. No real person, fee
// or address is in this file, or anywhere in this public repository.

const root = new URL('../', import.meta.url);
const policy = JSON.parse(await readFile(new URL('config/policy.json', root), 'utf8'));
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NOW = '2026-12-09T10:00:00Z';
const LINES = ['The first session is a synthetic opening line.', 'You leave with a synthetic deliverable line.', 'It is credited in full to the synthetic Sprint.'];
const note = (extra = '') => `Hi Sam,\n\nA synthetic opening about one AI call you are weighing.${extra}\n\n${LINES.join(' ')}\n\nWould a first session help? Just reply.\n\nCheers,\nKrish`;
// A note of its own for the walls: its own opening and its own close; only the approved offer lines are shared.
const CLOSES = ['Shall we find an hour?', 'Worth a first session before the weekend?', 'Could that hour be useful to you?', 'Is this the week to look at it?', 'Would that help before the board meets?'];
const ownNote = n => `Hi Sam,\n\n${OWN[(n - 1) % OWN.length]}\n\n${LINES.join(' ')}\n\n${CLOSES[(n - 1) % CLOSES.length]}\n\nCheers,\nKrish`;
// Each note is its own: the same words with a name swapped would be a template, and held (Ruling, Krish, 2026-11-06).
const OWN = ['You mentioned the pricing review.', 'Your team is choosing a model vendor.', 'The board asked you for a position.', 'You are weighing an agent pilot.', 'Your rights deal has an AI clause.'];
const ask = (n, extra = {}) => ({ contact_id: id(n), order: 'network', subject: `A synthetic subject ${n}`, body: ownNote(n), ...extra });
const batch = (asks, extra = {}) => ({ version: 1, lane: ASK_LANE, batch: '2026-12-09-a', approved_lines: LINES, send_window: { opens_at: '2026-12-10T13:00:00Z', closes_at: '2026-12-12T22:00:00Z' }, asks, ...extra });
const LANE = { on: true, max: 15, only: true, ends_on: '2026-12-20' };
const routesFor = ns => Object.fromEntries(ns.map(n => [id(n), { email: 'verified' }]));
const ctxFor = (ns, extra = {}) => ({ routes: routesFor(ns), records: { drafts: [], brief_takers: [] }, network: [], ...extra });
const action = p => JSON.parse(p.exact_payload);

test('an ask ref is opaque and stable: sealed from the lane, the batch and the contact id, naming nobody', () => {
  const a = askRef({ batch: 'b-1', contactId: id(1) });
  assert.match(a, ASK_REF);
  assert.equal(a, askRef({ batch: 'b-1', contactId: id(1).toUpperCase() }), 'the same person in the same batch is the same ref');
  assert.notEqual(a, askRef({ batch: 'b-2', contactId: id(1) }));
  assert.notEqual(a, askRef({ batch: 'b-1', contactId: id(2) }));
  assert.ok(!a.includes(id(1).slice(-6)), 'no part of the contact id rides in it');
  assert.equal(talkLink(a), `https://mindmake.co/?talk=1&from=ask&a=${a}`);
  assert.throws(() => talkLink('sam@example.com'), /opaque ask_ref only/);
  assert.throws(() => talkLink('Sam Sample'), /opaque ask_ref only/);
});

test('reply-only until the M2 phase-2 rulings: the switch is off, and a /talk link holds the note', () => {
  assert.equal(TALK_LINK_ON, false, 'the /talk link turns on only in the change that merges the phase-2 rulings');
  assert.equal(talkLinkOn(), false);
  assert.equal(talkLinkOn({ offerRuled: true }), false, 'the offer ruled is not enough while the switch is off');
  assert.equal(talkLinkOn({ switchOn: true }), false, 'the switch is not enough while the offer is not ruled');
  assert.equal(talkLinkOn({ switchOn: true, offerRuled: true }), true);
  const ref = askRef({ batch: 'b', contactId: id(1) });
  assert.equal(askLinkHold(note(), ref), null, 'a note with no link passes');
  assert.equal(askLinkHold(note(` See ${talkLink(ref)}.`), ref), 'ask_talk_link_before_ruling');
  assert.equal(askLinkHold(note(' See mindmake.co/talk for more.'), ref), 'ask_talk_link_before_ruling', 'a bare /talk link too');
  assert.equal(askLinkHold(note(' See https://mindmake.co/ai-brain.'), ref), 'ask_link_before_ruling', 'reply-only means no link at all');
  assert.equal(askLinkHold(note(' See www.example.org/page.'), ref), 'ask_link_before_ruling');
  // A bare host is a link too: Gmail links it on its own.
  assert.equal(askLinkHold(note(' Book at mindmake.co if you like.'), ref), 'ask_link_before_ruling');
  assert.equal(askLinkHold(note(' See krishraja.com.'), ref), 'ask_link_before_ruling');
  assert.deepEqual(linksIn('See krishraja.com. Or mindmake.co/talk, and sam.example.org'), ['krishraja.com', 'mindmake.co/talk', 'sam.example.org']);
  // And through the lane itself: the /talk link is refused while the offer holds its pre-ruling values.
  const run = askRows({ batch: batch([ask(1, { body: note(` Book at ${talkLink(askRef({ batch: '2026-12-09-a', contactId: id(1) }))}.`) })]), context: ctxFor([1]), caps: LANE, at: NOW });
  assert.equal(run.rows.length, 0);
  assert.deepEqual(run.held, [{ reason: 'ask_talk_link_before_ruling' }]);
});

test('once the link is on, the one link a note may carry is its own /talk link: no name, address or other id in any link', () => {
  const ref = askRef({ batch: 'b', contactId: id(1) });
  const on = { talkOn: true };
  assert.equal(askLinkHold(note(` Book here: ${talkLink(ref)}.`), ref, on), null);
  assert.equal(askLinkHold(note(), ref, on), 'ask_talk_link_missing');
  assert.equal(askLinkHold(note(` ${talkLink(ref)}&name=Sam`), ref, on), 'ask_link_not_talk');
  assert.equal(askLinkHold(note(` https://mindmake.co/talk?from=ask&a=${ref}&email=sam`), ref, on), 'ask_link_not_talk');
  assert.equal(askLinkHold(note(` ${talkLink(askRef({ batch: 'b', contactId: id(2) }))}`), ref, on), 'ask_link_not_talk', "another person's ref");
  assert.equal(askLinkHold(note(` ${talkLink(ref)} and https://example.org`), ref, on), 'ask_link_not_talk');
  const b = batch([1, 2].map(n => ask(n, { body: note(` Book: ${talkLink(askRef({ batch: '2026-12-09-a', contactId: id(n) }))}`) })));
  const run = askRows({ batch: b, context: ctxFor([1, 2]), caps: LANE, at: NOW, talkOn: true });
  assert.equal(run.rows.length, 2);
  for (const p of run.rows) {
    const a = action(p);
    assert.deepEqual(linksIn(a.body), [talkLink(a.ask_ref)]);
    assert.doesNotMatch(linksIn(a.body).join(' '), /@|%40|00000000-|sam/i);
  }
});

test('the batch is read by shape only, and a bad one names a reason, never its words', () => {
  assert.equal(parseBatch(batch([ask(1)])).ok, true);
  assert.deepEqual(parseBatch(null), { ok: false, reason: 'batch_not_an_object' });
  assert.deepEqual(parseBatch(batch([ask(1)], { lane: 'morning' })), { ok: false, reason: 'batch_version' });
  assert.deepEqual(parseBatch(batch([ask(1)], { batch: 'Has Spaces' })), { ok: false, reason: 'batch_id' });
  assert.deepEqual(parseBatch(batch([ask(1)], { approved_lines: [] })), { ok: false, reason: 'batch_approved_lines' });
  assert.deepEqual(parseBatch(batch([ask(1)], { send_window: { opens_at: 'soon' } })), { ok: false, reason: 'batch_send_window' });
  assert.deepEqual(parseBatch(batch([ask(1, { order: 'cold' })])), { ok: false, reason: 'batch_ask_shape' });
});

test('a note that names an amount of money is held: the price comes when they ask', () => {
  for (const words of [' It is £500.', ' The first session is $1,500.', ' It costs 900 pounds.']) {
    const run = askRows({ batch: batch([ask(1, { body: note(words) })]), context: ctxFor([1]), caps: LANE, at: NOW });
    assert.deepEqual(run.held.map(h => h.reason), ['ask_price_in_note'], words);
  }
  assert.equal(askRows({ batch: batch([ask(1, { body: note(' It takes 90 minutes.') })]), context: ctxFor([1]), caps: LANE, at: NOW }).rows.length, 1);
});

test('the lane runs only on its signed spec, inside its 14 days, with a send window of 3 days at most', () => {
  const b = batch([ask(1)]);
  assert.equal(laneHold({ caps: NO_ASKS, batch: b, at: NOW }), 'ask_lane_off');
  assert.equal(laneHold({ caps: LANE, batch: b, at: NOW }), null);
  assert.equal(laneHold({ caps: { ...LANE, ends_on: null }, batch: b, at: NOW }), 'ask_lane_unbounded');
  assert.equal(laneHold({ caps: LANE, batch: b, at: '2026-12-21T00:00:01Z' }), 'ask_lane_ended');
  assert.equal(laneHold({ caps: LANE, batch: batch([], { send_window: { opens_at: '2026-12-10T00:00:00Z', closes_at: '2026-12-14T00:00:00Z' } }), at: NOW }), 'ask_window_invalid', 'four days is over the three');
  assert.equal(laneHold({ caps: LANE, batch: batch([], { send_window: { opens_at: '2026-12-12T00:00:00Z', closes_at: '2026-12-11T00:00:00Z' } }), at: NOW }), 'ask_window_invalid');
  assert.equal(laneHold({ caps: LANE, batch: batch([], { send_window: { opens_at: '2026-12-20T00:00:00Z', closes_at: '2026-12-22T00:00:00Z' } }), at: NOW }), 'ask_window_past_lane');
  assert.equal(laneHold({ caps: LANE, batch: b, at: '2026-12-13T00:00:00Z' }), 'ask_window_closed');
  const off = askRows({ batch: batch([ask(1), ask(2)]), context: ctxFor([1, 2]), caps: NO_ASKS, at: NOW });
  assert.deepEqual([off.rows.length, off.held.length, off.lane], [0, 2, 'ask_lane_off']);
});

test('past clients go first, one ask a person, at most the spec\'s max and never over fifteen', () => {
  const asks = [ask(1), ask(2, { order: 'past_client' }), ask(3), ask(2), ask(4, { order: 'past_client' })];
  const run = askRows({ batch: batch(asks), context: ctxFor([1, 2, 3, 4]), caps: { ...LANE, max: 3 }, at: NOW });
  assert.deepEqual(run.rows.map(p => p.subject_ref ?? p.target), [id(2), id(4), id(1)]);
  assert.deepEqual(run.held.map(h => h.reason).sort(), ['ask_over_cap', 'ask_same_person']);
  assert.deepEqual([run.counts.past_clients, run.counts.network], [2, 1]);
  const many = Array.from({ length: 20 }, (_, i) => ask(i + 1));
  const capped = askRows({ batch: batch(many), context: ctxFor(many.map((_, i) => i + 1)), caps: { ...LANE, max: 99 }, at: NOW });
  assert.equal(capped.rows.length, ASKS_MAX, 'a spec can never take it past fifteen');
});

test('each note is his box, the Lane A lane, its ask ref and send window, and expires with the lane, not after 3 days', () => {
  const run = askRows({ batch: batch([ask(1)]), context: ctxFor([1]), caps: LANE, at: NOW });
  const [p] = run.rows;
  assert.ok(isAskProposal(p));
  assert.ok(p.proposal_id.startsWith(ASK_PREFIX));
  assert.equal(ASK_PREFIX, 'gmq-', "never gma-: campaign exact emails and attempt ids already use it");
  assert.equal(isAskProposal({ proposal_id: 'gma-0123456789abcdef0123456789abcdef' }), false, 'a campaign exact email is not an ask');
  const a = action(p);
  assert.equal(a.version, 2); assert.equal(a.channel, 'email'); assert.equal(a.mailbox, undefined, "his own box, never Jonny's");
  assert.equal(a.lane, ASK_LANE);
  assert.equal(a.ask_ref, askRef({ batch: '2026-12-09-a', contactId: id(1) }));
  assert.deepEqual(a.send_window, { opens_at: '2026-12-10T13:00:00Z', closes_at: '2026-12-12T22:00:00Z' });
  assert.equal(p.wall, 'send'); assert.equal(p.amount_usd, 0); assert.equal(p.objective_key, 'paid_proofs');
  assert.equal(p.expires_at, '2026-12-20T23:59:59.000Z');
  assert.ok(Date.parse(p.expires_at) - Date.parse(NOW) > 3 * 86400000, 'longer than the morning lane\'s 3-day bin');
  assert.equal(p.close_condition.reference, `lane_a:${a.ask_ref}`);
  assert.doesNotMatch(`${p.title} ${p.why}`, /Sam|00000000-/, 'the title and why name nobody');
  assert.doesNotMatch(`${p.title} ${p.why}`, /Lane A|ask ref|digest|rulings/, 'plain words on his list, not the engine\'s own');
  assert.equal(p.row, undefined, 'an ask is not a row action: it never competes for a row slot');
});

test('a note must carry every approved offer line word for word, and no address, em dash or held person', () => {
  const reasons = (asks, ctx = ctxFor(asks.map((_, i) => i + 1))) => askRows({ batch: batch(asks), context: ctx, caps: LANE, at: NOW }).held.map(h => h.reason);
  assert.deepEqual(reasons([ask(1, { body: note().replace(LINES[1], 'Something else.') })]), ['ask_offer_line_missing']);
  assert.deepEqual(reasons([ask(1, { body: note(' Write to sam@example.org.') })]), ['ask_address_in_note']);
  assert.deepEqual(reasons([ask(1, { body: note(` A dash ${String.fromCharCode(8212)} here.`) })]), ['ask_em_dash']);
  assert.deepEqual(reasons([ask(1, { contact_id: 'not-an-id' })]), ['ask_contact_invalid']);
  assert.deepEqual(reasons([ask(1)], ctxFor([1], { network: [{ contact_id: id(1), contacts: { status: 'do_not_contact' } }] })), ['ask_do_not_contact']);
  assert.deepEqual(reasons([ask(1)], ctxFor([1], { records: { brief_takers: [], drafts: [{ contact_id: id(1), opted_out_at: '2026-11-01T00:00:00Z' }] } })), ['ask_opted_out']);
  assert.deepEqual(reasons([ask(1)], ctxFor([1], { records: { brief_takers: [], drafts: [{ contact_id: id(1), sent_at: '2026-11-01T00:00:00Z', bounced_at: '2026-11-01T01:00:00Z' }] } })), ['ask_bounced']);
  assert.deepEqual(reasons([ask(1)], ctxFor([1], { records: { drafts: [], brief_takers: [{ contact_id: id(1) }] } })), ['ask_brief_taker']);
  assert.deepEqual(reasons([ask(1)], ctxFor([1], { records: { drafts: [] } })), ['ask_brief_takers_unread'], 'unknown is never clear');
  assert.deepEqual(reasons([ask(1)], { records: { drafts: [], brief_takers: [] } }), ['ask_routes_unread']);
  assert.deepEqual(reasons([ask(1)], { routes: { [id(1)]: { email: 'none' } }, records: { drafts: [], brief_takers: [] } }), ['ask_no_address']);
});

test('the holds and the line say counts and reasons only, never a name, a ref or a word of a note', () => {
  const holds = askHolds([{ reason: 'ask_no_address' }, { reason: 'ask_no_address' }, { reason: 'ask_over_cap' }]);
  assert.deepEqual(holds, [{ reason: 'ask_no_address', detail: '2 Lane A asks held: no address.' }, { reason: 'ask_over_cap', detail: '1 Lane A ask held: over cap.' }]);
  const run = askRows({ batch: batch([ask(1), ask(2)]), context: ctxFor([1, 2]), caps: LANE, at: NOW });
  const line = askLine({ run, served: true });
  assert.equal(line, 'Lane A asks: 2 proposed (0 past clients, 2 from the network list), 0 held.');
  assert.doesNotMatch(line, /ask_[0-9a-f]{16}|Sam|synthetic/);
});

test('the batch approval lists each note by its ask ref and digest, behind the strategy wall, and sends nothing', () => {
  const b = batch([ask(1), ask(2)]);
  const run = askRows({ batch: b, context: ctxFor([1, 2]), caps: LANE, at: NOW });
  const finished = run.rows.map(p => ({ ...p, payload_sha256: payloadDigest({ channel: p.channel, exact_payload: p.exact_payload, target: p.target }) }));
  const p = batchProposal({ batch: b, asks: finished, caps: LANE });
  assert.equal(p.proposal_id, `${ASK_BATCH_PREFIX}2026-12-09-a`);
  assert.equal(p.wall, 'strategy'); assert.equal(p.channel, null); assert.equal(p.amount_usd, 0);
  const exact = JSON.parse(p.exact_payload);
  assert.deepEqual(exact.send_window, b.send_window);
  assert.equal(exact.lane, 'lane_a');
  assert.deepEqual(exact.asks.map(a => a.ask_ref), finished.map(f => action(f).ask_ref));
  assert.deepEqual(exact.asks.map(a => a.payload_sha256), finished.map(f => f.payload_sha256));
  assert.doesNotMatch(p.exact_payload, /Hi Sam|synthetic opening/, 'the words travel in the notes, never in the batch approval');
  assert.match(p.title, /to send 2026-12-10 to 2026-12-12/);
  assert.doesNotMatch(`${p.title} ${p.why}`, /Lane A|ask ref|digest/, 'plain words on his list');
  assert.equal(askWordText(b), JSON.stringify(LINES));
});

test('outcomes join each draft to its ask ref: drafted, sent, replied, session agreed, and paid only where revenue by ref is served', () => {
  const r = n => askRef({ batch: '2026-12-09-a', contactId: id(n) });
  const drafts = [
    { job: 'lane_a', ask_ref: r(1), created_at: '2026-12-10T05:00:00Z' },
    { job: 'lane_a', ask_ref: r(2), created_at: '2026-12-10T05:00:00Z', sent_at: '2026-12-10T14:00:00Z' },
    { job: 'lane_a', ask_ref: r(3), created_at: '2026-12-10T05:00:00Z', sent_at: '2026-12-10T14:00:00Z', replied_at: '2026-12-11T09:00:00Z' },
    { job: 'lane_a', proposal_id: 'gma-four', created_at: '2026-12-10T05:00:00Z', sent_at: '2026-12-10T14:00:00Z', replied_at: '2026-12-11T09:00:00Z', booked_at: '2026-12-12T09:00:00Z' },
    { job: 'morning', proposal_id: 'gmw-other', sent_at: '2026-12-10T14:00:00Z' },
    // A campaign's approved exact email drafted by the executor, under the older gma- prefix: never a Lane A ask.
    { job: 'executor', proposal_id: 'gma-0123456789abcdef0123456789abcdef', created_at: '2026-12-10T05:00:00Z', sent_at: '2026-12-10T14:00:00Z', binned_at: '2026-12-13T14:00:00Z' },
    { job: 'executor', proposal_id: 'gmq-not-this-runs', created_at: '2026-12-10T05:00:00Z', sent_at: '2026-12-10T14:00:00Z' },
  ];
  const refs = new Map([['gma-four', r(4)]]);
  const context = { records: { drafts, revenue_events: [{ ask_ref: r(4), paid_at: '2026-12-15T10:00:00Z', amount: 1 }, { ask_ref: 'Sam Sample', paid_at: '2026-12-15T10:00:00Z' }] } };
  assert.deepEqual(askOutcomes({ context, features: {} }), { read: false, reason: 'mail_outcomes_not_served' });
  const unknownPaid = askOutcomes({ context, features: { mail_outcomes: true }, refs });
  assert.deepEqual(unknownPaid.counts, { drafted: 4, sent: 3, replied: 2, session_agreed: 1, paid: null, bounced: 0, opted_out: 0, binned: 0, with_outcome: 2 });
  assert.deepEqual(unknownPaid.asks.map(a => a.state), ['drafted', 'sent', 'replied', 'session_agreed']);
  const paid = askOutcomes({ context, features: { mail_outcomes: true, revenue_by_ref: true }, refs });
  assert.equal(paid.counts.paid, 1, 'paid by ref; a row with no opaque ref is never counted');
  assert.equal(paid.asks[3].state, 'paid');
  const line = askLine({ outcomes: paid, test: askTest(paid, '2026-12-15T12:00:00Z') });
  assert.match(line, /4 drafted, 3 sent, 2 replied, 1 with a session agreed, 1 paid; 2 sent with an outcome recorded/);
  assert.doesNotMatch(line, /ask_[0-9a-f]{16}/);
  assert.match(askLine({ outcomes: unknownPaid }), /paid unknown \(revenue by ask ref is not served yet\)/);
});

test("the seven-day test: every note sent in its window, each with an outcome, and 3 replies by day 4 passes so far; none by day 7 is the kill bar; paid by day 14 is the proof", () => {
  const sent = '2026-12-10T14:00:00Z';
  const window = { opens_at: '2026-12-10T13:00:00Z', closes_at: '2026-12-12T22:00:00Z' };
  const make = (replies, paid = null, { n = 15, sentAt = sent, outcomes = n } = {}) => ({ read: true, counts: { paid, with_outcome: outcomes }, asks: Array.from({ length: n }, (_, i) => ({ sent: Date.parse(sentAt), replied: i < replies ? Date.parse('2026-12-12T09:00:00Z') : null })) });
  const of15 = { size: 15, window };
  assert.deepEqual(askTest({ read: false }, NOW), { state: 'unread' });
  assert.equal(askTest(make(3), 'not a time', of15).state, 'unread', 'an unread clock is unread, never day -20000');
  assert.equal(askTest({ read: true, counts: { paid: null }, asks: [{ sent: null, replied: null }] }, NOW).state, 'not_started');
  assert.equal(askTest(make(1), '2026-12-12T12:00:00Z', of15).state, 'reading');
  const pass = askTest(make(3), '2026-12-13T12:00:00Z', of15);
  assert.equal(pass.state, 'pass_so_far');
  assert.deepEqual([pass.sent_in_window, pass.with_outcome, pass.size], [15, 15, 15]);
  // Each part of the bar is needed: replies alone are not a pass.
  assert.equal(askTest(make(3), '2026-12-13T12:00:00Z').state, 'replies_met', 'without the batch size and window the sends are unread, never met');
  assert.equal(askTest(make(3, null, { n: 12 }), '2026-12-13T12:00:00Z', of15).state, 'replies_met', 'twelve of fifteen sent is not the bar');
  assert.equal(askTest(make(3, null, { sentAt: '2026-12-14T09:00:00Z' }), '2026-12-15T12:00:00Z', of15).state, 'replies_met', 'sent after the window closed');
  assert.equal(askTest(make(3, null, { outcomes: 9 }), '2026-12-13T12:00:00Z', of15).state, 'replies_met', 'six with no outcome recorded');
  assert.equal(askTest(make(3, null, { outcomes: 9 }), '2026-12-16T12:00:00Z', of15).state, 'below_pass');
  assert.equal(askTest(make(1), '2026-12-16T12:00:00Z', of15).state, 'below_pass');
  const kill = askTest(make(0), '2026-12-17T15:00:00Z', of15);
  assert.equal(kill.state, 'kill');
  assert.match(askLine({ outcomes: { read: true, counts: { drafted: 15, sent: 15, replied: 0, session_agreed: 0, paid: null, bounced: 0, opted_out: 0, binned: 0, with_outcome: 0 } }, test: kill }), /kill bar hit: no reply by day 7, so stall diagnosis comes before any copy is rewritten, day 7 of 14, 0 replies by day 4, 15 of 15 sent in the window/);
  assert.equal(askTest(make(3, 1), '2026-12-24T15:00:00Z', of15).proof, 'met');
  assert.equal(askTest(make(3, 0), '2026-12-24T15:00:00Z', of15).proof, 'missed');
  assert.equal(askTest(make(3, null), '2026-12-24T15:00:00Z', of15).proof, 'unknown', 'paid unknown is never zero');
});

// ── The week spec's Lane A block ────────────────────────────────────────────

const WEEK = '2026-12-07';
const asksOnly = (asks = { on: true, max: 15, only: true, ends_on: '2026-12-20' }) => {
  const s = defaultSpec({ weekOf: WEEK });
  for (const l of Object.keys(s.rows)) s.rows[l].on = false;
  s.pitches = { ...s.pitches, per_run: 0, stage_share: 0, invites_per_run: 0, invites_per_week: 0, forms_per_row: 0 };
  return { ...s, asks };
};

test('a spec turns Lane A on for 14 days at most, inside the policy bound, and "only" turns every other lane off', () => {
  const s = asksOnly();
  assert.deepEqual(schemaErrors(WEEK_SCHEMA, s), []);
  const c = compile(s, policy, { weekOf: WEEK });
  assert.equal(c.ok, true, c.detail);
  assert.deepEqual(c.caps.asks, { on: true, max: 15, only: true, ends_on: '2026-12-20' });
  assert.equal(c.caps.spend_usd, 0);
  assert.ok(c.changes.includes('Lane A asks on, up to 15, to 2026-12-20, every other lane off'));
  assert.match(summary(c.caps), /no row on; .*0 forms a row; Lane A asks up to 15 to 2026-12-20, alone; spend 0\.$/);
  assert.equal(compile(asksOnly({ on: true, max: 15, only: true, ends_on: '2026-12-21' }), policy, { weekOf: WEEK }).ok, false, 'fifteen days is one too many');
  assert.match(compile(asksOnly({ on: true, max: 15, only: true, ends_on: '2026-12-06' }), policy, { weekOf: WEEK }).detail, /runs 1 to 14/);
  assert.equal(compile(asksOnly({ on: true, max: 16, only: true, ends_on: '2026-12-20' }), policy, { weekOf: WEEK }).reason, 'spec_schema', 'over fifteen is refused, never clamped');
  const tighter = { ...policy, bounds: { ...policy.bounds, 'asks.max': { min: 0, max: 10, direction: 'down_is_safer' } } };
  assert.match(compile(asksOnly(), tighter, { weekOf: WEEK }).detail, /asks\.max is 15; config\/policy\.json bounds it to 0 to 10/);
  const noBound = { ...policy, bounds: Object.fromEntries(Object.entries(policy.bounds).filter(([k]) => k !== 'asks.max')) };
  assert.match(compile(asksOnly(), noBound, { weekOf: WEEK }).detail, /no whole bound for asks\.max/);
  const rowOn = asksOnly(); rowOn.rows.visibility.on = true;
  assert.match(compile(rowOn, policy, { weekOf: WEEK }).detail, /visibility is on too/);
  const jonny = asksOnly(); jonny.pitches.per_run = 2;
  assert.match(compile(jonny, policy, { weekOf: WEEK }).detail, /asks only sets each to 0/);
  assert.match(compile(asksOnly({ on: false, max: 15, only: true, ends_on: '2026-12-20' }), policy, { weekOf: WEEK }).detail, /needs Lane A on/);
  assert.match(compile(asksOnly({ on: true, max: 0, only: false, ends_on: '2026-12-20' }), policy, { weekOf: WEEK }).detail, /max of 0/);
});

test('no spec, the default spec and the stages\' own caps all leave Lane A off; urgency never turns it on', async () => {
  const { intensify } = await import('../src/stages/intensity.mjs');
  assert.deepEqual(compile(defaultSpec({ weekOf: WEEK }), policy, { weekOf: WEEK }).caps.asks, NO_ASKS);
  assert.deepEqual(STAGE_CAPS.asks, NO_ASKS);
  const raised = intensify(compile(defaultSpec({ weekOf: WEEK }), policy, { weekOf: WEEK }).caps, { urgency: 5, source: 'default', policy });
  assert.deepEqual(raised.caps.asks, NO_ASKS);
  assert.equal(policy.lane_a.max_days, ASK_LANE_DAYS);
  assert.equal(policy.lane_a.send_window_max_days, ASK_WINDOW_MAX_DAYS);
  assert.equal(policy.bounds['asks.max'].max, ASKS_MAX);
  assert.doesNotMatch(JSON.stringify(policy.lane_a), /\$|\d+ ?(usd|gbp|dollars|pounds)/i, 'the fee is never in the policy');
});

test('every committed week spec compiles for its own week, and a Lane A one names no person, fee or link', async () => {
  let files = [];
  try { files = (await readdir(new URL('specs/weeks/', root))).filter(f => f.endsWith('.json')); } catch { files = []; }
  for (const f of files) {
    const text = await readFile(new URL(`specs/weeks/${f}`, root), 'utf8');
    const spec = JSON.parse(text);
    const c = compile(spec, policy, { weekOf: f.replace(/\.json$/, '') });
    assert.equal(c.ok, true, `${f}: ${c.detail}`);
    if (spec.asks) assert.doesNotMatch(text, /@|https?:|\$|£|00000000-|[0-9a-f]{8}-[0-9a-f]{4}-/i, f);
  }
});

// ── Through the rows: every wall a morning email passes ─────────────────────

const runRows = async ({ batchIn, voice = () => ({ hard: [] }), extraCtx = {}, caps = { ...STAGE_CAPS, rows: Object.fromEntries(Object.entries(STAGE_CAPS.rows).map(([k, v]) => [k, { ...v, on: false }])), asks: LANE } }) => {
  const { fiveRows } = await import('../src/dispatch.mjs');
  const cc = { voiceCheck: async words => voice(words) };
  const capabilities = { features: { voice_check: true } };
  const context = { ...ctxFor([1, 2, 3]), ...extraCtx };
  return fiveRows({ cc, context, directive: { week_goals: [] }, capabilities, mode: 'live', at: NOW, clock: () => NOW, canonReader: async () => canon, wordFiles: async () => [], recordReader: async () => null, caps, asksBatch: batchIn });
};

test('through the rows: the asks pass the walls, the batch approval follows them, and a failed voice check holds the note', async () => {
  const b = batch([ask(1), ask(2), ask(3)]);
  const clean = await runRows({ batchIn: b });
  const asks = clean.proposals.filter(isAskProposal);
  assert.equal(asks.length, 3, JSON.stringify(clean.holds));
  for (const p of asks) assert.match(p.payload_sha256, /^[0-9a-f]{64}$/);
  const approval = clean.proposals.find(p => p.proposal_id.startsWith(ASK_BATCH_PREFIX));
  assert.ok(approval, 'one batch approval');
  assert.deepEqual(JSON.parse(approval.exact_payload).asks.map(a => a.payload_sha256), asks.map(p => p.payload_sha256));
  assert.deepEqual([...clean.asks.refs.values()], asks.map(p => action(p).ask_ref));
  // His voice rules broken in one note: that note is held, and the batch approval lists only the two that passed.
  const flagged = await runRows({ batchIn: b, voice: words => (String(words?.body ?? words?.text ?? JSON.stringify(words)).includes(OWN[1]) ? { hard: [{ rule: 'synthetic_rule' }] } : { hard: [] }) });
  const kept = flagged.proposals.filter(isAskProposal);
  assert.deepEqual(kept.map(p => action(p).recipient_contact_id), [id(1), id(3)]);
  assert.ok(flagged.holds.some(h => h.reason === 'voice_refused'));
  assert.ok(flagged.holds.some(h => h.reason === 'ask_walled'));
  assert.equal(JSON.parse(flagged.proposals.find(p => p.proposal_id.startsWith(ASK_BATCH_PREFIX)).exact_payload).asks.length, 2);
  assert.equal(flagged.asks.run.counts.proposed, 2);
});

test('through the rows: an untraced claim in a note holds it, while his approved offer lines are his own words', async () => {
  // The approved lines carry a number; they are fixed words, so the note passes.
  const lines = ['The first session is 42 synthetic units.', 'You leave with one synthetic page.', 'It is credited in full to the Sprint.'];
  const body = n => `Hi Sam,\n\nA short note about the AI call you are weighing.\n\n${lines.join(' ')}\n\nWould a first session help? Just reply.\n\nCheers,\nKrish`;
  const ok = await runRows({ batchIn: batch([ask(1, { body: body(1) })], { approved_lines: lines }) });
  assert.equal(ok.proposals.filter(isAskProposal).length, 1, JSON.stringify(ok.holds));
  // A number on nobody's record and in no approved line is an untraced claim.
  const bad = await runRows({ batchIn: batch([ask(1, { body: body(1).replace('A short note', 'Your 97 stores and a short note') })], { approved_lines: lines }) });
  assert.equal(bad.proposals.filter(isAskProposal).length, 0);
  assert.ok(bad.holds.some(h => h.reason === 'morning_claim_untraced'));
  assert.equal(bad.proposals.some(p => p.proposal_id.startsWith(ASK_BATCH_PREFIX)), false, 'no batch approval with nothing in it');
});

test('a person is asked once across every batch, and the lane\'s cap counts the people already drafted in it', () => {
  const drafted = (n, extra = {}) => ({ job: 'lane_a', contact_id: id(n), ask_ref: askRef({ batch: 'first-batch', contactId: id(n) }), created_at: '2026-12-09T05:00:00Z', sent_at: '2026-12-09T14:00:00Z', ...extra });
  // The first batch drafted person 1 (sent and replied); a second batch asks them again.
  const again = askRows({ batch: batch([ask(1), ask(2)], { batch: 'second-batch' }), context: ctxFor([1, 2], { records: { brief_takers: [], drafts: [drafted(1, { replied_at: '2026-12-10T09:00:00Z' })] } }), caps: LANE, at: NOW });
  assert.deepEqual(again.rows.map(p => action(p).recipient_contact_id), [id(2)]);
  assert.deepEqual(again.held, [{ reason: 'ask_already_asked' }]);
  // Known by the draft's ask ref alone, when Control Center serves no contact id on it.
  const byRef = askRows({ batch: batch([ask(1)], { batch: 'first-batch' }), context: ctxFor([1], { records: { brief_takers: [], drafts: [drafted(1, { contact_id: null })] } }), caps: LANE, at: NOW });
  assert.deepEqual(byRef.held, [{ reason: 'ask_already_asked' }]);
  // A morning email to the same person is not a personal ask.
  const morning = askRows({ batch: batch([ask(1)]), context: ctxFor([1], { records: { brief_takers: [], drafts: [{ job: 'morning', contact_id: id(1), created_at: '2026-12-01T05:00:00Z' }] } }), caps: LANE, at: NOW });
  assert.equal(morning.rows.length, 1);
  // Twelve already drafted in this lane: a second batch of five may add three, never five, so one lane never passes fifteen.
  const twelve = Array.from({ length: 12 }, (_, i) => drafted(100 + i));
  const second = askRows({ batch: batch([1, 2, 3, 4, 5].map(n => ask(n)), { batch: 'second-batch' }), context: ctxFor([1, 2, 3, 4, 5], { records: { brief_takers: [], drafts: twelve } }), caps: LANE, at: NOW });
  assert.equal(second.rows.length, 3);
  assert.deepEqual(second.held.map(h => h.reason), ['ask_over_cap', 'ask_over_cap']);
  // A draft from before this lane's fourteen days does not use up its cap.
  const old = Array.from({ length: 12 }, (_, i) => drafted(100 + i, { created_at: '2026-11-20T05:00:00Z' }));
  assert.equal(priorAsks({ records: { drafts: old } }, { endsOn: LANE.ends_on }).in_lane, 0);
  assert.equal(askRows({ batch: batch([1, 2, 3, 4, 5].map(n => ask(n)), { batch: 'second-batch' }), context: ctxFor([1, 2, 3, 4, 5], { records: { brief_takers: [], drafts: old } }), caps: LANE, at: NOW }).rows.length, 5);
});

test('Control Center takes the lane only with features.lane_a at its named protocol version', () => {
  assert.equal(takesAsks({ features: { lane_a: true }, schema_versions: ['1.9.0'] }), false, 'the flag alone is not enough');
  assert.equal(takesAsks({ features: {}, schema_versions: [LANE_A_VERSION] }), false);
  assert.equal(takesAsks({ features: { lane_a: true }, schema_versions: [LANE_A_VERSION] }), true);
});

test('a signed asks-only week pauses the circle lane: no circle question asked and nobody sent', async () => {
  const { fiveRows } = await import('../src/dispatch.mjs');
  const off = Object.fromEntries(Object.entries(STAGE_CAPS.rows).map(([k, v]) => [k, { ...v, on: false }]));
  // A circle-eligible person in his network (a family office principal), and a desk that answers everything.
  const network = [{ contact_id: id(9), network_tier: '1_reciprocated', current_title: 'Principal', current_company: 'Rowe Family Office', contacts: { full_name: 'Robin Rowe', status: 'active' } }];
  const capabilities = { features: { research: true, voice_check: true, circle: true }, schema_versions: ['1.6.0', '1.19.0'], research: { kinds: ['search', 'question', 'write'], per_day: { search: 120, question: 40, write: 150 } } };
  const asked = [];
  const cc = { voiceCheck: async () => ({ hard: [] }), research: async requests => { asked.push(...requests); return requests.map(r => ({ ...r, status: 'answered', answer: 'Nothing found.', evidence: [], requested_at: NOW, answered_at: NOW })); } };
  const run = asks => fiveRows({ cc, context: ctxFor([9], { network }), directive: { week_goals: [] }, capabilities, mode: 'live', at: NOW, clock: () => NOW, canonReader: async () => canon, wordFiles: async () => [], recordReader: async () => null, caps: { ...STAGE_CAPS, rows: off, asks } });
  const control = await run({ on: true, max: 15, only: false, ends_on: '2026-12-20' });
  assert.ok(control.counts.circle_asked > 0, 'the control: with "only" off the circle questions are asked');
  assert.ok(control.circle?.length > 0, 'and the circle person is sent');
  asked.length = 0;
  const only = await run(LANE);
  assert.equal(only.counts.circle_asked ?? 0, 0);
  assert.equal(only.circle, null);
  assert.equal(asked.filter(r => String(r.request_id).startsWith('circle')).length, 0, 'no circle question reaches the desk');
  assert.equal(only.proposals.filter(p => p.wall === 'send' && !isAskProposal(p)).length, 0);
});

test('his ask wins: another email this run to the same person is left out, and nobody else is touched', () => {
  const run = askRows({ batch: batch([ask(1)]), context: ctxFor([1]), caps: LANE, at: NOW });
  const drafted = [{ proposal_id: 'gmw-a', subject_ref: `contact:${id(1)}` }, { proposal_id: 'gmw-b', subject_ref: `contact:${id(2)}` }, { proposal_id: 'gmp-c', subject_ref: 'target:show-1' }];
  const { kept, left } = leaveForAsks(drafted, run.rows);
  assert.equal(left, 1);
  assert.deepEqual(kept.map(p => p.proposal_id), ['gmw-b', 'gmp-c']);
  assert.deepEqual(leaveForAsks(drafted, []), { kept: drafted, left: 0 });
});

// ── One dispatch run, end to end: the spec he signed turns the lane on ──────

test('a dispatch run: asks only from the spec he signed, shadow-held until Control Center serves the lane, then the notes, the approval and the outcomes line', async () => {
  const { runDispatch } = await import('../src/dispatch.mjs');
  const { directiveFixture } = await import('./support/engine-protocol-service.mjs');
  const spec = asksOnly();
  const r1 = n => askRef({ batch: '2026-12-09-a', contactId: id(n) });
  const run = async ({ decisions, features, laneA, drafts = [], versions = features.lane_a ? [LANE_A_VERSION] : [] }) => {
    const reports = [];
    const cc = { recordAttempt: async () => {}, directive: async () => directiveFixture({ schema_version: '1.9.0' }),
      capabilities: async () => ({ activation: { state: 'active', activated_on: '2026-10-18' }, schema_versions: ['1.6.0', '1.7.0', '1.8.0', '1.9.0', ...versions], features: { context: true, rows: true, ...features } }),
      context: async () => ({ ok: true, context: { schema_version: '1.9.0', engine_id: 'growth-mindmake', product_slug: 'mindmake', observed_at: NOW, coverage: [{ source: 'advisory', available: true, complete: true }],
        records: { advisory: [], visibility: [], drafts, brief_takers: [] }, amplifier_candidates: [], network: [], routes: routesFor([1, 2, 3]), feedback: [], research: [], ...(laneA === undefined ? {} : { lane_a: laneA }) } }),
      decisions: async () => decisions, postReport: async rep => { reports.push(rep); return { replayed: false }; }, readReport: async () => reports.at(-1) };
    const result = await runDispatch({ cc, source: async () => { throw Error('Retired source must not run'); }, policy, registry: {}, attemptId: `gma-asks-run-${reports.length}-${decisions.length}-${Object.keys(features).length}-1234`, clock: () => NOW,
      specReader: async w => (w === WEEK ? JSON.stringify(spec) : null), canonReader: async () => canon, wordFiles: async () => [], recordReader: async () => null });
    assert.equal(result.status, 'succeeded');
    return reports[0];
  };
  // Unsigned: the asks-only spec is on his list to sign, and nothing of Lane A runs.
  const asked = await run({ decisions: [], features: {} });
  const specAsk = asked.proposals.find(p => p.proposal_id === `gms-${WEEK}`);
  assert.ok(specAsk, 'the asks-only spec is posted for him to sign');
  assert.deepEqual(JSON.parse(specAsk.exact_payload).asks, spec.asks);
  assert.equal(asked.proposals.filter(isAskProposal).length, 0);
  assert.equal(asked.holds.some(h => /^lane_a_/.test(h.reason)), false, 'unsigned: the lane is simply off');
  const signed = [{ proposal_id: specAsk.proposal_id, decision: 'approved', decided_at: '2026-12-08T08:00:00Z', payload_sha256: specAsk.payload_sha256, stage: 'plan', amended: false }];
  // Signed, but Control Center does not serve the lane yet: held by name, nothing posted.
  const shadow = await run({ decisions: signed, features: {}, laneA: batch([ask(1)]) });
  assert.ok(shadow.holds.some(h => h.reason === 'lane_a_not_served'));
  assert.equal(shadow.proposals.filter(isAskProposal).length, 0);
  // The flag without the protocol version that names the lane's fields: still not served.
  const flagOnly = await run({ decisions: signed, features: { lane_a: true }, versions: [], laneA: batch([ask(1)]) });
  assert.ok(flagOnly.holds.some(h => h.reason === 'lane_a_not_served'));
  // Served with a batch, but the rows phase the asks run in is not: held by name, never a silent lane.
  const noRows = await run({ decisions: signed, features: { lane_a: true, rows: false }, laneA: batch([ask(1)]) });
  assert.ok(noRows.holds.some(h => h.reason === 'lane_a_needs_rows'), JSON.stringify(noRows.holds.map(h => h.reason)));
  assert.equal(noRows.proposals.filter(isAskProposal).length, 0);
  // Served, with no batch filed: held by name.
  const empty = await run({ decisions: signed, features: { lane_a: true } });
  assert.ok(empty.holds.some(h => h.reason === 'lane_a_no_batch'));
  // Served with a batch: the notes, one approval, and the outcomes line, counts only. Person 1's note from this batch is
  // already drafted, sent and answered, so it is held as asked, never proposed twice.
  const live = await run({ decisions: signed, features: { lane_a: true, mail_outcomes: true }, laneA: batch([ask(1), ask(2), ask(3)]),
    drafts: [{ job: 'lane_a', ask_ref: r1(1), created_at: '2026-12-08T05:00:00Z', sent_at: '2026-12-08T14:00:00Z', replied_at: '2026-12-09T08:00:00Z' }] });
  const notes = live.proposals.filter(isAskProposal);
  assert.deepEqual(notes.map(p => JSON.parse(p.exact_payload).recipient_contact_id), [id(2), id(3)], JSON.stringify(live.holds));
  assert.ok(live.holds.some(h => h.reason === 'ask_already_asked'));
  assert.ok(live.proposals.some(p => p.proposal_id === `${ASK_BATCH_PREFIX}2026-12-09-a`));
  const line = live.activity.map(a => a.line).find(l => l.startsWith('Lane A asks:'));
  assert.match(line, /^Lane A asks: 2 proposed \(0 past clients, 2 from the network list\), 1 held; 1 drafted, 1 sent, 1 replied, 0 with a session agreed, paid unknown/);
  assert.match(line, /1 replies by day 4, 0 of 3 sent in the window/, 'the pass bar counts sends inside the batch\'s window');
  assert.doesNotMatch(JSON.stringify(live.activity), /ask_[0-9a-f]{16}|Hi Sam/, 'the public run log carries no ref and no word of a note');
  // Every other lane is off under asks only: nothing but the asks and the approval is a send or a row.
  assert.equal(live.proposals.filter(p => p.wall === 'send' && !isAskProposal(p)).length, 0);
});
