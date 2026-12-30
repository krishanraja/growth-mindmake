import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPages, factRoom, factRequest, takePages, factLine, readFactLine, factTotals, NO_COUNT_LINE } from '../src/stages/factsearch.mjs';
import { whyNoQuote, onlyFactsLeft, droppedFacts, NO_QUOTE } from '../src/stages/facts.mjs';
import { fitActivity, reportDigest } from '../src/dispatch.mjs';
import { dispatchOnce, contextOf, person, page, search, id, ago, actionOf, NOW, FACTS_ON, LIVE, POLICY } from './support/outreach-day.mjs';

// The search that finds the page behind a fact (Ruling, Krish, 2026-12-28), and reading back a report a fact was left out of. Synthetic only.
const CAPS = { features: { fact_searches: true, research: true } };
const room = (over = {}) => ({ state: 'ready', searches_left: 16, left_usd: 0.25, asked: [], ...over });
const who = n => ({ id: id(n), name: `Avery Example${n}`, company: `Harborline ${n}` });
const people = k => Array.from({ length: k }, (_, i) => who(i + 1));
/** A stand-in for Control Center's desk: `answer(request)` gives what differs from a page that can be quoted. */
const desk = (answer = () => ({})) => { const asked = []; return { asked, research: async list => { asked.push(list); return list.map(r => ({ ...r, status: 'answered', answer: null, requested_at: NOW, answered_at: NOW, evidence: [page(Number(r.subject_ref.slice(-12)))], ...answer(r) })); } }; };
const nOf = r => Number(r.subject_ref.slice(-12));
const find = (cc, over = {}) => findPages({ cc, people: people(3), room: factRoom(CAPS, { fact_searches: room() }), at: NOW, ...over });

test('nothing is asked unless Control Center offers the search, can count it and says who it asked about', async () => {
  assert.deepEqual(factRoom(CAPS, { fact_searches: room() }), { left: 16, asked: new Set() });
  for (const f of [undefined, null, room({ state: 'count_unread' }), room({ state: 'not_ready' }), room({ searches_left: null }), room({ searches_left: -1 }), room({ asked: null })]) assert.equal(factRoom(CAPS, { fact_searches: f }), null);
  for (const c of [undefined, {}, { features: { research: true } }, { features: { fact_searches: 'true', research: true } }, { features: { fact_searches: true } }]) assert.equal(factRoom(c, { fact_searches: room() }), null);
  const cc = desk(), out = await find(cc, { room: null });
  assert.deepEqual([cc.asked.length, out.counts.no_room], [0, 3]);
});

test('one search a person, about them only, and never past what is left', async () => {
  const cc = desk(), out = await find(cc, { people: [...people(3), who(2)] });
  assert.deepEqual(cc.asked, [people(3).map(p => factRequest(p, NOW))]);
  assert.deepEqual(cc.asked[0][0], { request_id: `fact:${id(1)}:2026-12-28`, kind: 'search', subject_ref: `contact:${id(1)}`, query: 'Avery Example1, Harborline 1: news article or interview', why: 'He is about to write to them, and a public fact needs the page that says it.' });
  assert.deepEqual([out.counts.searched, out.counts.usable], [3, 3]);
  const two = desk(), short = await find(two, { room: { left: 2, asked: new Set() } });
  assert.deepEqual([two.asked.flat().length, short.counts.no_room], [2, 1]);
  const many = desk();
  await find(many, { people: people(12) });
  assert.deepEqual(many.asked.map(b => b.length), [10, 2], 'Control Center takes ten at once');
});

test('nobody is searched for twice in 30 days, or when a sentence is on file, or without a whole name and a company', async () => {
  const cc = desk(), mine = { ...search(2), request_id: `fact:${id(2)}:2026-12-20` };
  const out = await find(cc, { people: [...people(4), { ...who(5), name: 'Avery' }, { ...who(6), company: '' }, { ...who(7), company: 'call 02079460000' }], room: { left: 9, asked: new Set([`contact:${id(1)}`]) }, pages: [mine], research: [search(3)] });
  assert.deepEqual(cc.asked.flat().map(nOf), [4]);
  assert.deepEqual([out.counts.lately, out.counts.on_file, out.counts.unnamed], [2, 1, 3]);
  // One that was refused ran nothing, so it does not count as a search.
  const again = desk();
  await find(again, { people: [who(2)], pages: [{ ...mine, status: 'over_cap', answer: 'money_spent', evidence: [] }] });
  assert.equal(again.asked.length, 1);
});

test('a refusal ends the asking for the run, and a call that breaks ends it too', async () => {
  for (const x of [{ status: 'over_cap', answer: 'money_spent' }, { status: 'over_cap', answer: 'searches_spent' }, { status: 'failed', answer: 'count_unread' }, { status: 'failed', answer: 'not_ready' }]) {
    const cc = desk(r => (nOf(r) === 10 ? { ...x, evidence: [] } : {})), out = await find(cc, { people: people(14) });
    assert.deepEqual([cc.asked.length, out.counts.searched, out.counts.no_room], [1, 9, 5], x.answer);
  }
  const asked = desk(r => (nOf(r) === 10 ? { status: 'over_cap', answer: 'asked_lately', evidence: [] } : {})), one = await find(asked, { people: people(14) });
  assert.deepEqual([asked.asked.length, one.counts.lately, one.counts.searched], [2, 1, 13], 'one person asked about lately stops nobody else');
  let calls = 0;
  const down = await find({ research: async () => { calls++; throw Object.assign(new Error('x'), { status: 503 }); } }, { people: people(14) });
  assert.deepEqual([calls, down.counts.failed, down.counts.no_room, down.counts.searched], [1, 10, 4, 0]);
  // One bad request loses only itself.
  const ok = desk(), bad = { research: async l => { if (l.some(r => nOf(r) === 2)) throw Object.assign(new Error('x'), { status: 409 }); return ok.research(l); } };
  const rest = await find(bad);
  assert.deepEqual([rest.counts.searched, rest.counts.failed], [2, 1]);
});

test('why a person got no sentence is one fixed reason: that of the page that got furthest', async () => {
  const why = (...evidence) => whyNoQuote({ status: 'answered', evidence }, who(1), NOW);
  assert.equal(whyNoQuote({ status: 'empty', evidence: [] }, who(1), NOW), 'no_pages');
  assert.equal(why(page(1, { url: 'http://news.example.org/x' })), 'link_not_usable');
  assert.equal(why(page(1, { url: 'https://www.linkedin.com/posts/x' })), 'social_site');
  assert.equal(why(page(1, { published: null })), 'no_date');
  assert.equal(why(page(9)), 'not_about_them');
  assert.equal(why(page(1, { snippet: 'Harborline 1 said on Monday that every team would soon have' })), 'no_sentence');
  assert.equal(why(page(1, { snippet: 'Harborline 1 is the most brilliant, amazing and incredible company in the world.' })), 'sentence_refused');
  assert.equal(why(page(1, { snippet: 'Cut off before it says' , title: 'Harborline 1' }), page(1, { published: null }), page(1, { url: 'https://x.com/a' })), 'no_sentence');
  const out = await find(desk(r => (nOf(r) === 1 ? {} : nOf(r) === 2 ? { status: 'empty', evidence: [] } : { evidence: [page(3, { published: null })] })));
  assert.deepEqual([out.counts.searched, out.counts.usable, out.counts.why], [3, 1, { no_pages: 1, no_date: 1 }]);
  // A sentence that names the reader can be quoted, and cannot be retold as "I read that ...".
  const named = await find(desk(r => ({ evidence: [page(1, { snippet: `The plan at Harborline ${nOf(r)} was drawn up by Avery Example${nOf(r)} over the summer.` })] })), { people: [who(1)] });
  assert.deepEqual([named.counts.usable, named.counts.told], [1, 0]);
});

test('the line adds this run to the count of the run before it, and says numbers and fixed reasons only', () => {
  const counts = { searched: 4, usable: 1, told: 1, why: { no_date: 2, social_site: 1 }, on_file: 1, lately: 2, unnamed: 0, failed: 0, no_room: 0 };
  const first = factLine({ counts, today: '2026-12-29' });
  assert.equal(first, 'Pages behind facts since 2026-12-29: 4 searched, 1 with a sentence to use (1 in his own voice); the rest: social site 1, no day on the page 2. This run: 4 searched, 1 with one; not searched: had a sentence on file 1, searched in the last 30 days 2.');
  const before = factTotals([{ activity: ['Another line.'] }, { activity: [{ line: first }] }, { activity: ['Pages behind facts since 2026-01-01: 9 searched, 9 with a sentence to use (9 in his own voice). This run: 0 searched, 0 with one.'] }]);
  assert.deepEqual(before, { since: '2026-12-29', searched: 4, usable: 1, told: 1, why: { no_date: 2, social_site: 1 } });
  const second = factLine({ counts, before, today: '2026-12-30' });
  assert.match(second, /^Pages behind facts since 2026-12-29: 8 searched, 2 with a sentence to use \(2 in his own voice\); the rest: social site 2, no day on the page 4\. This run: 4 searched/);
  assert.equal(factTotals([{ activity: [] }]), null);
  // Every reason at once still fits one report line and reads back whole.
  const all = Object.fromEntries(Object.keys(NO_QUOTE).map(k => [k, 100])), full = factLine({ counts: { searched: 1600, usable: 900, told: 800, why: all, on_file: 10, lately: 10, unnamed: 10, failed: 10, no_room: 10 }, today: '2026-12-29' });
  assert.ok(full.length <= 500, String(full.length));
  assert.deepEqual(readFactLine(full).why, all);
  assert.ok(fitActivity([...Array.from({ length: 60 }, (_, i) => `Line ${i}.`), first]).includes(first), 'a full report still carries it');
});

// ── In a whole run ──────────────────────────────────────────────────────────

const chair = (n = 1) => person(n, 'Chapter Chair, YPO Gold', { who: `Avery Example${n} chairs a leadership chapter.` });
const OFFER = { features: { ...LIVE.features, fact_searches: true, research: true }, versions: LIVE.versions };
const context = (over = {}) => ({ ...contextOf({ amplifiers: [chair(1), chair(2)] }), fact_searches: room(), ...over });
const factAsks = asked => asked.flat().filter(r => r.request_id.startsWith('fact:'));
const line = report => report.activity.map(a => a.line ?? a).filter(l => l.startsWith('Pages behind facts'));
const messages = r => r.proposals.filter(p => p.wall === 'send').map(p => p.exact_payload);
const ran = (answer, over = {}) => { const cc = desk(answer); return dispatchOnce({ context: context(), ...OFFER, research: cc.research, ...over }).then(r => ({ ...r, asked: factAsks(cc.asked), all: cc.asked.flat() })); };

test('with facts off, the people he is about to write to are searched and counted, and no message changes by a letter', async () => {
  const off = await ran(undefined, { features: { ...OFFER.features, fact_searches: false } });
  assert.deepEqual([off.asked.length, line(off.report)], [0, []]);
  assert.ok(messages(off.report).length > 0);
  const on = await ran();
  assert.deepEqual(new Set(on.asked.map(r => r.subject_ref)), new Set(messages(on.report).map(p => `contact:${JSON.parse(p).recipient_contact_id}`)), 'the people written to, and nobody else');
  assert.deepEqual(messages(on.report), messages(off.report));
  assert.ok(on.report.proposals.every(p => p.facts === undefined));
  const k = on.asked.length;
  assert.deepEqual(line(on.report), [`Pages behind facts since 2026-12-28: ${k} searched, ${k} with a sentence to use (${k} in his own voice). This run: ${k} searched, ${k} with one.`]);
  assert.deepEqual(on.result.rows.fact_pages.searched, k);
  assert.ok(!line(on.report)[0].includes('Avery') && !line(on.report)[0].includes('Harborline'));
});

test('an answer that comes back in the next context reaches no lane while facts are off', async () => {
  const stored = [1, 2].map(n => ({ ...search(n), request_id: `fact:${id(n)}:2026-12-27` }));
  assert.deepEqual(takePages({ research: [...stored, search(3)] }), { context: { research: [search(3)] }, pages: stored });
  const plain = await ran(), held = await ran(undefined, { context: context({ research: stored, fact_searches: room({ asked: [1, 2].map(n => `contact:${id(n)}`) }) }) });
  assert.deepEqual(messages(held.report), messages(plain.report));
  assert.equal(held.asked.length, 0);
});

test('nobody is searched when the earlier reports cannot be read, when nothing can be counted, or in a synthetic run', async () => {
  const unread = await ran(undefined, { features: { ...OFFER.features, recent_reports: false } });
  assert.deepEqual([unread.asked.length, line(unread.report)], [0, [NO_COUNT_LINE]]);
  const uncounted = await ran(undefined, { context: context({ fact_searches: room({ state: 'count_unread', searches_left: null, asked: null }) }) });
  assert.equal(uncounted.asked.length, 0);
  assert.match(line(uncounted.report)[0], /0 searched.*none left today or count not readable [12]/);
});

test('somebody he skipped is not searched for', async () => {
  const skipped = { id: id(900), contact_id: id(1), job: 'morning', mailbox: 'krish', proposal_id: id(901), created_at: ago(1), sent_at: null, skipped_until: '2027-01-05' };
  const r = await ran(undefined, { context: { ...context(), records: { ...context().records, drafts: [skipped] } } });
  assert.ok(!r.asked.some(q => q.subject_ref === `contact:${id(1)}`));
});

test('with facts on, a page found this run stands behind its message in the same run', async () => {
  const { report } = await ran(undefined, { policy: { ...POLICY, proposal_facts: { on: true } } });
  const p = report.proposals.find(x => x.facts);
  assert.ok(p, 'a message carries the fact');
  assert.equal(p.facts[0].quote, page(Number(actionOf(p).recipient_contact_id.slice(-12))).snippet.split('. ')[1] + '.');
});

// ── A fact Control Center leaves out ────────────────────────────────────────

/** Control Center as it keeps a report without its first fact (docs/plans/outreach-phone/ENGINE-CHANGE.md, step 5). */
const cut = (r, change = x => x) => { const n = r.proposals.findIndex(p => p.facts); const { facts, ...p } = r.proposals[n]; const { payload_sha256, ...body } = r;
  const kept = change({ ...body, proposals: r.proposals.map((x, i) => (i === n ? { ...p, facts_dropped: 1 } : x)) }); return { ...kept, payload_sha256: reportDigest(kept) }; };
const factsRun = (post, read) => dispatchOnce({ context: contextOf({ amplifiers: [chair()], research: [search(1)] }), ...FACTS_ON, post, read });
const stored = (r, body) => ({ accepted: true, run_id: r.run_id, payload_sha256: body.payload_sha256, ...(body.payload_sha256 === r.payload_sha256 ? {} : { sent_sha256: r.payload_sha256 }), mode: r.mode, report: body });
const answer = (r, body) => ({ accepted: true, replayed: false, payload_sha256: r.payload_sha256, facts_dropped: [{ proposal_id: 'x', field: 'proposals[0].facts[0].quote', why: 'private' }], kept_sha256: body.payload_sha256 });

test('a report Control Center kept without one fact is read back against the digest it kept, and the reason is counted', async () => {
  const { result } = await factsRun(r => answer(r, cut(r)), r => stored(r, cut(r)));
  assert.deepEqual([result.status, result.error_code ?? null], ['succeeded', null]);
  assert.deepEqual(result.report.facts_dropped, { private: 1 });
  assert.ok(result.report.read_back);
  const whole = await factsRun(undefined, r => stored(r, r));
  assert.deepEqual([whole.result.status, whole.result.report.facts_dropped], ['succeeded', undefined]);
});

test('after a lost answer or a conflict, the digest that was sent is what proves the stored report is this one', async () => {
  for (const status of [undefined, 409]) {
    const lost = () => { throw Object.assign(new Error('lost'), { status }); };
    const { result } = await factsRun(lost, r => stored(r, cut(r)));
    assert.equal(result.status, 'succeeded', String(status));
    assert.deepEqual(result.report.facts_dropped, { reason_unread: 1 });
    const other = await factsRun(lost, r => ({ ...stored(r, cut(r)), sent_sha256: 'f'.repeat(64) }));
    assert.equal(other.result.error_code, status === 409 ? 'report_conflict' : 'readback_unconfirmed');
  }
});

test('a stored report that differs by anything but a fact left out is a mismatch, whatever digest it names', async () => {
  const changes = [b => ({ ...b, status: 'degraded' }), b => ({ ...b, proposals: b.proposals.slice(1) }), b => ({ ...b, proposals: b.proposals.map(p => ({ ...p, title: 'Another' })) }),
    b => ({ ...b, proposals: b.proposals.map(p => (p.wall === 'send' ? { ...p, facts: [{ claim: 'c', url: 'https://a.example/x', quote: 'q', date: '2026-12-01' }] } : p)) })];
  for (const change of changes) {
    const { result } = await factsRun(r => answer(r, cut(r, change)), r => stored(r, cut(r, change)));
    assert.equal(result.error_code, 'readback_mismatch');
  }
  // The answer named no other digest, so a stored report with one is a mismatch.
  assert.equal((await factsRun(undefined, r => stored(r, cut(r)))).result.error_code, 'readback_mismatch');
});

test('what was left out is counted by Control Center\'s own reasons, never by its words', () => {
  const sent = { proposals: [{ proposal_id: 'a', facts: [{ quote: 'one' }, { quote: 'two' }] }] }, kept = { proposals: [{ proposal_id: 'a', facts: [{ quote: 'two' }], facts_dropped: 1 }] };
  assert.equal(onlyFactsLeft(sent, kept), true);
  assert.deepEqual(droppedFacts({ ack: { facts_dropped: [{ why: 'day' }, { why: 'day' }, { why: 'Avery Example1' }] }, sent, kept }), { day: 2, other: 1 });
  assert.equal(droppedFacts({ ack: {}, sent, kept: sent }), null);
});
