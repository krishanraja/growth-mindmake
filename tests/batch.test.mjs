import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { batchable, batchCounts, dayBatches, readBatch, carryOutBatch, outsideNetwork, BATCH_PREFIX } from '../src/stages/batch.mjs';
import { engineClient } from '../src/control-center.mjs';
import { payloadDigest } from '../src/guards.mjs';
import { startProtocolService } from './support/engine-protocol-service.mjs';

// GET-GOING M2: one approval for a day's exact batch, in shadow. Synthetic only: invented ids, no people and no addresses.
const AT = '2026-12-22T11:00:00Z', DAY = '2026-12-22', FROM = '2026-12-22T08:00:00Z', UNTIL = '2026-12-23T18:00:00Z';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const email = (n, over = {}, reference = 'visibility:pitch', words = 'Synthetic words.') => {
  const action = { version: 2, channel: 'email', recipient_contact_id: id(n), subject: `Synthetic ${n}`, body: words, form: null, mailbox: 'jonny', ...over };
  const exact_payload = JSON.stringify(action);
  return { proposal_id: `gmp-synthetic-${n}`, wall: 'send', exact_payload, payload_sha256: payloadDigest({ amount_usd: 0, exact_payload }), close_condition: { event: 'outreach_sent', reference } };
};
const cold = n => email(n, { mailbox: 'krish', cold: { source_line: 'Synthetic source.' } }, 'reach_out:cold');
const context = (flags, over = {}) => ({ routes: Object.fromEntries(Object.entries(flags).map(([n, in_network]) => [id(n), in_network === undefined ? {} : { in_network }])), records: {}, ...over });
const ids = list => list.map(p => p.proposal_id);
const yes = p => ({ proposal_id: p.proposal_id, decision: 'approved', stage: 'go_live', amended: false, payload_sha256: p.payload_sha256 });

test('a batch holds pitches from Jonny\'s box and cold emails only', () => {
  const others = [email(3, {}, 'visibility:invite'), email(4, { kind: 'show_notes_ask' }, 'visibility:show_notes'), email(5, { mailbox: 'krish' }, 'network:catch_up'), { ...email(6), wall: 'strategy' }, { proposal_id: 'gmi-1', exact_payload: 'words' }];
  const able = batchable({ proposals: [email(1), email(2, {}, 'events:pitch'), cold(7), ...others], context: context({ 1: false, 2: false, 3: false, 4: false, 5: false, 6: false, 7: false }), networkRoutes: true });
  assert.deepEqual([ids(able.jonny), ids(able.cold), able.refused], [['gmp-synthetic-1', 'gmp-synthetic-2'], ['gmp-synthetic-7'], 0]);
  assert.deepEqual(batchCounts(able), { shadow: true, jonny: 2, cold: 1, refused: 0 });
});

test('a person inside his network, or one Control Center cannot place, is refused in either box', () => {
  for (const make of [email, cold]) {
    const p = make(1), out = (ctx, networkRoutes = true) => outsideNetwork(p, { context: ctx, networkRoutes });
    assert.equal(out(context({ 1: false })), true);
    for (const flag of [true, null, undefined]) assert.equal(out(context({ 1: flag })), false, String(flag));
    assert.equal(out(context({})), false, 'no route, a show\'s own booking address included');
    assert.equal(out(context({ 1: false }), false), false, 'a false read is nothing unless the flag is served');
    assert.equal(out(context({ 1: false }, { network: [{ contact_id: id(1), network_tier: '2_core_network' }] })), false, 'on one of his own lists, whatever the flag says');
    assert.equal(batchable({ proposals: [p], context: context({ 1: null }), networkRoutes: true }).refused, 1);
  }
});

const PLAN = 'gms-synthetic-week';
const batchOf = (proposals, ctx, over = {}) => dayBatches({ proposals, context: ctx, networkRoutes: true, day: DAY, notBefore: FROM, expiresAt: UNTIL, parent: PLAN, ...over });
const three = () => [email(1), email(2), email(3)];
const outside = context({ 1: false, 2: false, 3: false, 7: false });
const recipients = p => readBatch(p).actions.map(x => x.action.recipient_contact_id);

test('one go-live a box and day carries each whole email and its digest, under the plan he approved', () => {
  const [jonny, coldBatch] = batchOf([email(1), email(2), cold(7)], outside);
  assert.deepEqual([jonny.proposal_id, coldBatch.proposal_id], [`${BATCH_PREFIX}jonny-${DAY}`, `${BATCH_PREFIX}cold-${DAY}`]);
  assert.deepEqual([jonny.wall, jonny.stage, jonny.parent_proposal_id, jonny.amount_usd, jonny.row], ['send', 'go_live', PLAN, 0, undefined]);
  const b = readBatch(jonny);
  assert.deepEqual(Object.keys(b), ['schema', 'day', 'mailbox', 'not_before', 'expires_at', 'actions']);
  assert.deepEqual([b.schema, b.mailbox, readBatch(coldBatch).mailbox], ['growth-batch-actions/1', 'jonny', 'krish']);
  assert.deepEqual(b.actions.map(x => x.action), [email(1), email(2)].map(p => JSON.parse(p.exact_payload)));
  assert.ok(b.actions.every(x => x.payload_sha256 === payloadDigest(x.action)) && jonny.payload_sha256 === payloadDigest(b));
  assert.deepEqual(batchOf(three(), outside, { parent: null }), [], 'no approved plan, no batch');
  assert.deepEqual(batchOf(three(), outside, { expiresAt: '2026-12-24T14:00:00Z' }), [], 'a window over 50 hours is no batch');
  assert.deepEqual(batchOf([email(1)], context({ 1: true })), []);
});

test('changed words are a new message under a new id, so an earlier yes never covers them', () => {
  const [was] = batchOf([email(1)], outside), [now] = batchOf([email(1, {}, 'visibility:pitch', 'Other words.')], outside);
  assert.notEqual(readBatch(was).actions[0].action_id, readBatch(now).actions[0].action_id);
  assert.notEqual(was.payload_sha256, now.payload_sha256);
});

test('one email a person, nobody an earlier batch names, forty at most, and no blank space around the words', () => {
  assert.equal(recipients(batchOf([email(1), { ...email(1, {}, 'events:pitch'), proposal_id: 'gmp-second' }], outside)[0]).length, 1);
  assert.deepEqual(recipients(batchOf(three(), outside, { written: [id(2)] })[0]), [id(1), id(3)]);
  assert.deepEqual(recipients(batchOf([email(1, {}, 'visibility:pitch', ' Spaced.'), email(2)], outside)[0]), [id(2)]);
  const many = Array.from({ length: 45 }, (_, i) => email(100 + i));
  assert.equal(recipients(batchOf(many, context(Object.fromEntries(many.map((_, i) => [100 + i, false]))))[0]).length, 40);
});

test('a batch whose digests, emails or shape do not stand is no batch', () => {
  const [good] = batchOf(three(), outside), b = JSON.parse(good.exact_payload), sealed = v => ({ ...good, exact_payload: JSON.stringify(v), payload_sha256: payloadDigest(v) });
  assert.ok(readBatch(sealed(b)));
  const [first] = b.actions;
  for (const v of [{ ...b, extra: 1 }, { ...b, schema: 'other/1' }, { ...b, mailbox: 'krish' }, { ...b, actions: [] }, { ...b, actions: [first, first] }, { ...b, actions: [{ ...first, action: { ...first.action, body: 'Other words.' } }] }]) assert.equal(readBatch(sealed(v)), null);
  assert.equal(readBatch({ ...good, payload_sha256: 'a'.repeat(64) }), null);
});

/** A batch of three carried out against the stand-in's batch route, `runs` times. */
async function carried({ serve = {}, change = {}, before = () => {}, runs = 1 } = {}) {
  const [batch] = batchOf(three(), outside), names = readBatch(batch).actions.map(x => x.action_id);
  const { outcomes = {}, ...rest } = serve;
  const service = await startProtocolService({ actions: { batches: { [batch.proposal_id]: batch }, outcomes: Object.fromEntries(Object.entries(outcomes).map(([i, v]) => [names[i], v])), ...rest } });
  try {
    before(service, batch);
    const cc = engineClient(service.origin, service.token, { fetcher: service.fetcher }), out = [];
    for (let i = 0; i < runs; i++) out.push(await carryOutBatch({ cc, batch, decision: yes(batch), at: AT, ...change }));
    return { out: out[0], again: out[1], sends: service.sends, names };
  } finally { await service.close(); }
}

test('three emails, one approval, three receipts; a replay reads the same receipts and sends nothing', async () => {
  const { out, again, sends, names } = await carried({ runs: 2 });
  assert.deepEqual(out, { state: 'carried_out', verified: names, held: [], open: [] });
  assert.deepEqual(again, out);
  assert.equal(sends.length, 3);
});

test('one failure leaves the others standing, an unclear send is never sent again, and submitted is not sent', async () => {
  for (const state of ['unknown', 'submitted', 'claimed']) {
    const { out, again, sends, names } = await carried({ serve: { outcomes: { 1: state } }, runs: 2 });
    assert.deepEqual([out.verified, out.open], [[names[0], names[2]], [names[1]]], state);
    assert.deepEqual([again.open, sends.length], [[names[1]], 3], state);
  }
  const lost = await carried({ before: (s, batch) => s.drop('POST', `execute/${batch.proposal_id}`), runs: 2 });
  assert.deepEqual([lost.out.state, lost.out.reason, lost.out.open.length], ['unproved', 'no_answer', 3]);
});

test('someone who came inside his network after his yes is refused, and the others still go', async () => {
  const { out, sends, names } = await carried({ serve: { inside: [id(2)] } });
  assert.deepEqual([out.verified, out.held, sends], [[names[0], names[2]], [{ action_id: names[1], hold: 'network_is_krish' }], [names[0], names[2]]]);
});

test('receipts that do not answer every email prove nothing, and one provider record never vouches for two', async () => {
  const [batch] = batchOf(three(), outside), b = readBatch(batch);
  const good = b.actions.map((x, i) => ({ action_id: x.action_id, payload_sha256: x.payload_sha256, state: 'verified', provider_id: `synthetic-${i}` }));
  const answer = async receipts => carryOutBatch({ cc: { executeAction: async () => ({ ok: true, batch: { payload_sha256: batch.payload_sha256 }, receipts }) }, batch, decision: yes(batch), at: AT });
  for (const bad of [good.slice(1), [good[1], good[0], good[2]], [{ ...good[0], payload_sha256: 'a'.repeat(64) }, good[1], good[2]], [{ ...good[0], state: 'sent' }, good[1], good[2]]]) assert.deepEqual([(await answer(bad)).reason, (await answer(bad)).verified], ['receipts_do_not_match', []]);
  assert.deepEqual((await answer([good[0], { ...good[1], provider_id: 'synthetic-0' }, good[2]])).open, [b.actions[1].action_id]);
});

test('only his approval of that exact batch, unamended and inside its window, starts anything', async () => {
  const [batch] = batchOf(three(), outside);
  const cases = [
    [{ decision: undefined }, 'batch_not_approved'], [{ decision: { ...yes(batch), decision: 'declined' } }, 'batch_not_approved'], [{ decision: { ...yes(batch), stage: 'plan' } }, 'batch_not_approved'],
    [{ decision: { ...yes(batch), proposal_id: 'gmo-cold-2026-12-22' } }, 'batch_not_approved'], [{ decision: { ...yes(batch), payload_sha256: 'a'.repeat(64) } }, 'batch_changed'], [{ decision: { ...yes(batch), amended: true } }, 'batch_changed'],
    [{ at: UNTIL }, 'outside_window'], [{ at: '2026-12-22T07:59:59Z' }, 'outside_window'], [{ batch: { ...batch, exact_payload: '{}' } }, 'batch_unreadable']
  ];
  for (const [change, reason] of cases) {
    const { out, sends } = await carried({ change });
    assert.deepEqual([out.state, out.reason, sends.length], ['not_started', reason, 0], reason);
  }
});

test('the stand-in builds a prepared action from its plan and gives it the digest of its words', async () => {
  const action = { version: 1, channel: 'email', subject: 'Synthetic' };
  const service = await startProtocolService({ actions: { plans: { 'gmc-synthetic': action } } });
  try {
    const cc = engineClient(service.origin, service.token, { fetcher: service.fetcher });
    const { prepared } = await cc.prepareAction('gmc-synthetic');
    assert.deepEqual([prepared.parent_proposal_id, prepared.payload_sha256], ['gmc-synthetic', payloadDigest(action)]);
    await assert.rejects(cc.prepareAction('gmc-other'), e => e.status === 404);
    await assert.rejects(cc.executeAction('gmp-not-approved'), e => e.status === 409);
  } finally { await service.close(); }
});

test('the daily run only counts a batch: it imports nothing that proposes or carries one out', async () => {
  const source = await readFile(new URL('../src/dispatch.mjs', import.meta.url), 'utf8');
  const [, names] = /import \{([^}]*)\} from '\.\/stages\/batch\.mjs';/.exec(source);
  assert.deepEqual(names.split(',').map(x => x.trim()), ['batchable', 'batchCounts']);
  assert.ok(!source.includes(BATCH_PREFIX));
});
