import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { batchable, batchCounts, dayBatches, readBatch, carryOutBatch, outsideNetwork, takesBatches, batchNamed, standingPlan, planState, BATCH_PREFIX, PLAN_ID } from '../src/stages/batch.mjs';
import { runDispatch } from '../src/dispatch.mjs';
import { parseCanon, blobSha } from '../src/stages/canon.mjs';
import { engineClient } from '../src/control-center.mjs';
import { payloadDigest } from '../src/guards.mjs';
import { startProtocolService, directiveFixture, violations } from './support/engine-protocol-service.mjs';

// GET-GOING M2: one approval for a day's exact batch. Synthetic only: invented ids, no people and no addresses.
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

const PLAN = 'gms-synthetic-week', RUN = `growth-mindmake:${DAY}:daily`;
const batchOf = (proposals, ctx, over = {}) => dayBatches({ proposals, context: ctx, networkRoutes: true, run_id: RUN, day: DAY, notBefore: FROM, expiresAt: UNTIL, parent: PLAN, ...over });
const three = () => [email(1), email(2), email(3)];
const outside = context({ 1: false, 2: false, 3: false, 7: false });
const recipients = p => readBatch(p).actions.map(x => x.action.recipient_contact_id);

test('one go-live a box and day carries each whole email and its digest, under the plan he approved', () => {
  const [jonny, coldBatch] = batchOf([email(1), email(2), cold(7)], outside);
  assert.deepEqual([jonny.proposal_id, coldBatch.proposal_id], [`${BATCH_PREFIX}jonny:${RUN}`, `${BATCH_PREFIX}cold:${RUN}`]);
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
  const lost = await carried({ before: (s, batch) => s.drop('POST', `execute/${encodeURIComponent(batch.proposal_id)}`), runs: 2 });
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
    [{ decision: { ...yes(batch), proposal_id: `gmo-cold:${RUN}` } }, 'batch_not_approved'], [{ decision: { ...yes(batch), payload_sha256: 'a'.repeat(64) } }, 'batch_changed'], [{ decision: { ...yes(batch), amended: true } }, 'batch_changed'],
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

test('a batch is named by its box and the run that made it, and nothing else is one', () => {
  assert.deepEqual(batchNamed(`gmo-cold:${RUN}`), { id: `gmo-cold:${RUN}`, kind: 'cold', run_id: RUN, day: DAY });
  for (const x of [null, 'gmo-jonny', `gmo-other:${RUN}`, `gmp-${RUN}`, 'gmo-jonny:growth-mindmake:today:daily']) assert.equal(batchNamed(x), null, String(x));
});

test('batches wait for every switch Control Center must serve', () => {
  const on = { features: { batch_actions: true, network_routes: true, withdrawn: true }, schema_versions: ['1.62.0'] };
  assert.equal(takesBatches(on), true);
  for (const f of Object.keys(on.features)) for (const v of [false, undefined, 'true']) assert.equal(takesBatches({ ...on, features: { ...on.features, [f]: v } }), false, f);
  for (const c of [null, {}, { ...on, schema_versions: ['1.61.0'] }]) assert.equal(takesBatches(c), false);
});

// ── The daily run, end to end ───────────────────────────────────────────────
const NORTH = '# North Star\n\n## Horizon\n\n> By March 2027, Mindmake is the first name a media leader hears when they ask who can build an AI that knows them.\n\n## What we sell\n\n- **Build your AI brain.** Your taste, standards and judgement, running as a\n  system you own.\n';
const SAY = '## What the growth engine may say\n\n1. **Start building your AI brain**, at `https://mindmake.co/?start=1`. The main ask,\n   for a leader who can decide. Describe it as\n   the site does: answer a few questions, keep the brief, then a free consultation.\n2. **Subscribe to Make Your Mind Up**, at `https://publication.example`, free.\n';
const canon = { ...parseCanon({ northStar: NORTH, canon: SAY }), files: [{ repo: 'krishanraja/mindmake', path: 'project-documentation/00_NORTH_STAR.md', sha: blobSha(NORTH) }, { repo: 'krishanraja/mindmake', path: 'project-documentation/01_CANON.md', sha: blobSha(SAY) }] };
const show = n => ({ id: id(n), title: `The Example Show ${n}`, type: 'podcast', status: 'queued', organizer: 'Avery Example', buried_at: null, applied_at: null, event_url: `https://podcasts.example/show-${n}`, feed_url: `https://feeds.example/${n}`, episodes: 80,
  latest_episode_at: '2026-11-05T00:00:00Z', booking_contact_id: id(100 + n), audience: 'Marketing leaders at mid-size companies', angle: null, why_him: 'The show interviews operators who changed how a company works.', why_now: null });
const WED = '2026-11-11T09:00:00.000Z', LATER = '2026-11-11T15:00:00.000Z', THU = '2026-11-12T09:00:00.000Z';
const SWITCHES = { batch_actions: true, network_routes: true, withdrawn: true, recent_reports: true, exact_actions: true };

/** A Control Center that keeps what it is sent, so one run reads the run before it. 101 and 102 are outside his network, 103 is inside it, and nobody can say about 104. */
async function desk({ features = SWITCHES } = {}) {
  const policy = JSON.parse(await readFile(new URL('../config/policy.json', import.meta.url), 'utf8'));
  const schema = JSON.parse(await readFile(new URL('../docs/control-center/engine-report.schema.json', import.meta.url), 'utf8'));
  const d = { reports: [], decisions: [], sends: [], refuse: {}, drafts: [], shows: [1, 2, 3, 4] };
  const flags = { [id(101)]: false, [id(102)]: false, [id(103)]: true, [id(104)]: null, [id(105)]: false };
  const cc = { recordAttempt: async () => {}, directive: async () => directiveFixture({ schema_version: '1.9.0', week_goals: ['Have a clear plan for driving partnerships and visibility for Mindmake'] }),
    capabilities: async () => ({ activation: { state: 'active', activated_on: '2026-10-18' }, schema_versions: ['1.6.0', '1.7.0', '1.8.0', '1.9.0', '1.10.0', '1.62.0'], features: { context: true, rows: true, ...features } }),
    context: async () => ({ ok: true, context: { schema_version: '1.9.0', engine_id: 'growth-mindmake', product_slug: 'mindmake', observed_at: d.at, coverage: [{ source: 'advisory', available: true, complete: true }], records: { advisory: [], visibility: d.shows.map(show), drafts: d.drafts, guests: [] },
      amplifier_candidates: [], routes: Object.fromEntries(Object.entries(flags).map(([k, in_network]) => [k, { email: 'verified', in_network }])), feedback: [], research: [] } }),
    decisions: async () => d.decisions,
    postReport: async r => { d.reports.push(r); return { replayed: false }; },
    readReport: async run_id => { const report = d.reports.find(r => r.run_id === run_id); if (!report || d.refuse.read) throw Object.assign(new Error('not found'), { status: 404 }); return { accepted: true, run_id, mode: report.mode, payload_sha256: report.payload_sha256, report }; },
    recentReports: async () => { if (d.refuse.recent) throw new Error('unread'); return d.reports.map(r => ({ run_id: r.run_id, status: r.status, activity: r.activity })).reverse().slice(0, 5); },
    executeAction: async proposal_id => {
      const p = d.reports.flatMap(r => r.proposals).find(x => x.proposal_id === proposal_id), b = JSON.parse(p.exact_payload);
      for (const x of b.actions) if (!d.sends.includes(x.action_id)) d.sends.push(x.action_id);
      return { ok: true, batch: { proposal_id, payload_sha256: p.payload_sha256, mailbox: b.mailbox, day: b.day }, receipts: b.actions.map((x, i) => ({ action_id: x.action_id, payload_sha256: x.payload_sha256, state: 'verified', hold: null, provider_id: `synthetic-${i}` })) };
    },
    actionReceipt: async () => { throw Object.assign(new Error('not found'), { status: 404 }); } };
  d.run = async (at, kind = 'daily') => {
    d.at = at;
    const result = await runDispatch({ cc, source: async () => { throw Error('Retired source must not run'); }, policy, registry: {}, kind, attemptId: `gma-batch-${kind}-${at.slice(8, 13).replace('T', '')}`, clock: () => at,
      canonReader: async () => canon, wordFiles: async () => [{ repo: 'krishanraja/growth-mindmake', path: 'src/stages/pitches.mjs', sha: 'b'.repeat(40) }], recordReader: async () => null });
    assert.equal(result.status, 'succeeded', JSON.stringify(result));
    const report = d.reports.at(-1);
    assert.deepEqual(violations(schema, report), []);
    return { report, result };
  };
  /** He approves the standing plan a first run asks for, which every batch then sits under. */
  d.sign = async () => {
    const { report } = await d.run('2026-11-09T09:00:00.000Z'), plan = report.proposals.find(p => p.proposal_id === PLAN_ID);
    d.reports.length = 0;
    if (plan) d.decisions.push({ ...yes(plan), stage: 'plan', decided_at: '2026-11-09T10:00:00Z' });
    return report;
  };
  return d;
}
const box = report => report.proposals.filter(p => batchNamed(p.proposal_id));
const alone = report => report.proposals.filter(p => !batchNamed(p.proposal_id)).map(p => { try { return JSON.parse(p.exact_payload); } catch { return null; } }).filter(a => a?.channel === 'email').map(a => a.recipient_contact_id);
const reasons = report => report.holds.map(h => h.reason);

test('while Control Center does not serve batches, a live run proposes none and every pitch keeps its own listing', async () => {
  const d = await desk({ features: { ...SWITCHES, batch_actions: false } });
  assert.equal((await d.sign()).proposals.some(p => p.proposal_id === PLAN_ID), false, 'he is not asked for a plan nothing would use');
  const { report, result } = await d.run(WED);
  assert.deepEqual([box(report), report.withdrawn ?? [], report.activity.some(a => /^Day batches/.test(a.line))], [[], [], false]);
  assert.notEqual(report.schema_version, '1.62.0');
  assert.deepEqual([alone(report).includes(id(101)), alone(report).includes(id(102)), result.day_batch.shadow, result.day_batch.jonny], [true, true, true, 2]);
});

test('where it does, one batch carries the emails outside his network, each off its own listing, and nobody inside it or unread', async () => {
  const d = await desk();
  const unsigned = await d.sign();
  assert.deepEqual([box(unsigned), reasons(unsigned).includes('batch_plan_waits'), alone(unsigned).includes(id(101))], [[], true, true], 'no yes to the plan, no batch, and the usual route');
  const { report, result } = await d.run(WED), [batch] = box(report);
  assert.equal(box(report).length, 1);
  assert.equal(report.proposals.some(p => p.proposal_id === PLAN_ID), false, 'the plan is asked for once');
  assert.deepEqual([batch.parent_proposal_id, batch.stage, batch.wall, report.schema_version], [PLAN_ID, 'go_live', 'send', '1.62.0']);
  assert.deepEqual(recipients(batch).sort(), [id(101), id(102)]);
  assert.deepEqual([alone(report).includes(id(101)), alone(report).includes(id(102)), alone(report).includes(id(104))], [false, false, true], 'the unread one keeps its own route');
  assert.equal(report.withdrawn.length, 2, 'an earlier listing is taken back');
  assert.ok(report.withdrawn.every(w => !report.proposals.some(p => p.proposal_id === w.proposal_id)));
  assert.deepEqual([result.day_batch.batches, result.day_batch.emails], [1, 2]);
  assert.equal(d.sends.length, 0, 'a batch on his list sends nothing');
});

test('later runs that day carry the same batch unchanged, his one yes sends each email once, and nobody in it is asked about again', async () => {
  const d = await desk();
  await d.sign();
  const [first] = box((await d.run(WED)).report);
  const again = (await d.run(LATER, 'evening')).report;
  assert.deepEqual(box(again), [first], 'byte for byte, never a second batch');
  assert.deepEqual([alone(again).includes(id(101)), d.sends.length], [false, 0]);
  d.decisions.push({ ...yes(first), decided_at: '2026-11-11T16:00:00Z' });
  for (const [at, kind] of [['2026-11-11T17:00:00.000Z', 'night'], [THU, 'daily']]) {
    const { report } = await d.run(at, kind);
    assert.deepEqual([d.sends.length, box(report), alone(report).some(x => [id(101), id(102)].includes(x))], [2, [], false], kind);
    assert.ok(report.activity.some(a => a.line.startsWith("A day's batch he approved: 2 of 2 emails sent and read back")), kind);
    assert.equal(reasons(report).includes('external_action_unverified'), false);
  }
});

test('the standing plan is the same words every day, and only a yes to those words counts', async () => {
  const d = await desk(), plans = [];
  for (const at of [WED, THU]) plans.push((await d.run(at)).report.proposals.find(p => p.proposal_id === PLAN_ID));
  assert.ok(plans[0]);
  assert.deepEqual(plans[0], plans[1], 'nothing in it moves, so he is never asked twice');
  assert.equal(/\d{4}|\u2014/.test(standingPlan().exact_payload), false, 'no date in it');
  const digest = plans[0].payload_sha256, said = { ...yes(plans[0]), stage: 'plan', decided_at: '2026-01-01T00:00:00Z' };
  assert.deepEqual([said, { ...said, decision: 'done' }, { ...said, decision: 'declined' }, { ...said, amended: true }, { ...said, payload_sha256: 'a'.repeat(64) }].map(x => planState([x], digest)), ['approved', 'approved', 'declined', 'declined', 'ask']);
  d.decisions.push({ ...said, decision: 'declined' });
  const { report } = await d.run('2026-11-13T09:00:00.000Z');
  assert.deepEqual([box(report), report.proposals.some(p => p.proposal_id === PLAN_ID), alone(report).includes(id(101))], [[], false, true], 'he said no: not asked again, and every email keeps its usual route');
});

test('a batch Control Center has marked done is only read, never started again', async () => {
  const d = await desk();
  await d.sign();
  const [first] = box((await d.run(WED)).report);
  d.decisions.push({ ...yes(first), decision: 'done', decided_at: '2026-11-11T10:00:00Z' });
  const { report } = await d.run(LATER, 'evening');
  assert.deepEqual([d.sends.length, reasons(report).includes('batch_unproved')], [0, true], 'no receipt to read, so nothing is counted');
});

test('his decisions are read page by page, so the newest yes is never the one left out', async () => {
  const all = Array.from({ length: 230 }, (_, i) => ({ proposal_id: `gmx-${i}`, decision: 'approved', decided_at: new Date(Date.parse(WED) + Math.floor(i / 3) * 1000).toISOString(), payload_sha256: null, stage: 'plan' }));
  const reader = rows => engineClient('https://control-center.example', `gen1_${'W'.repeat(48)}`, { fetcher: async url => {
    const since = Date.parse(new URL(url).searchParams.get('since'));
    return new Response(JSON.stringify({ ok: true, decisions: rows.filter(x => Date.parse(x.decided_at) > since).slice(0, 100) }), { status: 200, headers: { 'content-type': 'application/json' } });
  } });
  assert.deepEqual((await reader(all).decisions('2026-11-01T00:00:00Z')).map(x => x.proposal_id), all.map(x => x.proposal_id));
  await assert.rejects(reader(Array.from({ length: 150 }, (_, i) => ({ ...all[0], proposal_id: `gmy-${i}` }))).decisions('2026-11-01T00:00:00Z'), /more decisions than could be read/);
});

test('a pitch written later that day keeps its usual route: one box has one batch a day', async () => {
  const d = await desk();
  await d.sign();
  const first = box((await d.run(WED)).report);
  d.shows.push(5);
  const { report } = await d.run(LATER, 'evening');
  assert.deepEqual([box(report), alone(report).includes(id(105))], [first, true]);
});

test('a declined batch sends nothing and its people are not asked about again', async () => {
  const d = await desk();
  await d.sign();
  const [first] = box((await d.run(WED)).report);
  d.decisions.push({ ...yes(first), decision: 'declined', decided_at: '2026-11-11T10:00:00Z' });
  const { report } = await d.run(LATER, 'evening');
  assert.deepEqual([d.sends.length, box(report), alone(report).some(x => [id(101), id(102)].includes(x))], [0, [], false]);
});

test("an unanswered batch is taken back once its day has passed, and the day's own takes its place", async () => {
  const d = await desk();
  await d.sign();
  const [first] = box((await d.run(WED)).report), { report } = await d.run(THU), [next] = box(report);
  assert.ok(report.withdrawn.some(w => w.proposal_id === first.proposal_id));
  assert.notEqual(next.proposal_id, first.proposal_id);
  assert.deepEqual(readBatch(next).actions.map(x => x.action_id), readBatch(first).actions.map(x => x.action_id), 'the same message keeps its id, so it can only ever be sent once');
});

test('what an earlier batch asked, unread, means no batch and no listing alone; a contact a draft names is never in one', async () => {
  for (const [refuse, reason] of [[{ recent: true }, 'batch_history_unread'], [{ read: true }, 'batch_unread']]) {
    const d = await desk();
    await d.sign(); await d.run(WED);
    d.refuse = refuse;
    const at = '2026-11-11T15:00:00.000Z';
    d.at = at;
    const before = d.reports.length;
    if (refuse.read) { await assert.rejects(d.run(at, 'evening')); } else await d.run(at, 'evening');
    const report = d.reports[before];
    assert.deepEqual([reasons(report).includes(reason), box(report), alone(report)], [true, [], [id(103)]], `${reason}: only the one on his own row, which no batch may hold`);
  }
  const d = await desk();
  await d.sign();
  d.drafts = [{ contact_id: id(101), proposal_id: 'gmp-earlier', job: 'booked', mailbox: 'jonny', visibility_target_id: id(1), created_at: '2026-11-10T09:00:00Z' }];
  assert.deepEqual(recipients(box((await d.run(WED)).report)[0]), [id(102)]);
});
