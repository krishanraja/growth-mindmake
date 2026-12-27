import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { kitAsk, kitAskId, pageAskLine, pageAsked, kitPage, kitPages, kitPagesStep, readAnswerPages, shippedMessage, targetMessage, PAGES_LIST, SHIPPED_MAX } from '../src/stages/kits.mjs';
import { answersRequest, questionsDigest } from '../src/stages/answers.mjs';
import { checkIn, lanesLine, LANE_KEYS, STARVED_PREFIX } from '../src/stages/momentum.mjs';
import { runDispatch } from '../src/dispatch.mjs';
import { directiveFixture, violations } from './support/engine-protocol-service.mjs';
import { capsContext } from './support/caps-scenario.mjs';
import { canon as section12Canon, AT } from './support/section12.mjs';

// GET-GOING M6: answer kits. Synthetic only: invented questions and pages.
const schema = JSON.parse(await readFile(new URL('../docs/control-center/engine-report.schema.json', import.meta.url), 'utf8'));
const kit = (kit_id, priority, over = {}) => ({
  kit_id, question: `Which invented question is ${kit_id}?`, title: `Invented page ${kit_id}`, priority,
  target: { kind: 'new_page', url: null, host: 'mindmake.co', suggested_path: `/answers/${kit_id}` },
  capsule: { rules: ['Answer in the first sentence.'], must_cover: ['an invented point'] }, h2s: ['What it is'],
  beat: [{ url: 'https://rival.example/page', host: 'rival.example' }], evidence: ['An invented reading.'], ...over
});
const standing = (kits, portfolio = []) => ({ product_slug: 'mindmake', kits, portfolio });
const expiresAt = '2027-01-10T00:00:00.000Z';
const week = { weekOf: '2027-01-04', weekStart: '2027-01-04T00:00:00.000Z' }, BEFORE = '2027-01-03T23:59:00.000Z';
const ask = (over = {}) => kitAsk({ standing: standing([kit('a', 1), kit('b', 5)]), decisions: [], reports: [], ...week, expiresAt, ...over });

test('the best kit becomes one strategy ask that Control Center would accept', () => {
  const { proposal, outcome } = ask();
  assert.equal(proposal.proposal_id, kitAskId('b'));
  assert.match(proposal.title, /^Write one Mindmake page to answer: Which invented question is b\?$/);
  assert.match(proposal.why, /Nothing is published without a separate yes\.$/);
  assert.match(proposal.why, /a session in the mindmake repository is to write the page for you to read\. This engine does not start that session\./, 'his yes is never told that this engine writes the page');
  assert.deepEqual([proposal.wall, proposal.stage, proposal.kind], ['strategy', 'plan', 'advice']);
  assert.ok(!JSON.stringify(proposal).includes('rival.example'), 'no other company is named to him or anywhere');
  const accepted = p => violations(schema.properties.proposals.items, { ...p, payload_sha256: 'a'.repeat(64) }, '$', schema);
  assert.deepEqual(accepted(proposal), []);
  const long = ask({ standing: standing([kit('l', 1, { question: 'q'.repeat(290), evidence: Array(20).fill('e'.repeat(1000)), capsule: { rules: Array(20).fill('r'.repeat(500)), must_cover: null } })]) }).proposal;
  assert.deepEqual(accepted(long), [], 'a long kit is cut to fit, not refused');
  assert.ok(JSON.parse(long.exact_payload).evidence.length > 0);
  assert.deepEqual(outcome, { kits: 2, asked: 1, reason: null }, 'counts only, never a word of the kit');
});

test('one page a week: the same page until he answers, then none until the next week, and never the same kit twice', () => {
  const said = (mark, weekOf = week.weekOf) => [{ activity: [{ line: pageAskLine(mark, weekOf) }] }], id = r => r.proposal?.proposal_id ?? r.outcome.reason;
  const first = ask();
  assert.equal(id(first), kitAskId('b'));
  assert.equal(pageAsked(said(first.mark), week.weekOf), first.mark, 'the mark reads back from the line');
  const better = standing([kit('b', 5), kit('c', 9)]);
  assert.equal(id(ask({ standing: better })), kitAskId('c'));
  assert.equal(id(ask({ standing: better, reports: said(first.mark) })), kitAskId('b'), 'a better kit midweek does not become a second page');
  assert.equal(id(ask({ standing: better, reports: said(first.mark, '2026-12-28') })), kitAskId('c'), 'a new week, a new page');
  assert.equal(id(ask({ standing: standing([kit('c', 9)]), reports: said(first.mark) })), 'asked_this_week', 'a page no longer served is not replaced that week');
  const answer = (kit_id, decided_at) => ({ proposal_id: kitAskId(kit_id), decision: 'declined', decided_at });
  assert.equal(id(ask({ decisions: [answer('b', week.weekStart)] })), 'answered_this_week', 'even with the mark gone');
  assert.equal(id(ask({ decisions: [{ proposal_id: kitAskId('b') }] })), 'answered_this_week', 'an undated answer is never taken as an old one');
  assert.equal(id(ask({ decisions: [answer('b', BEFORE)] })), kitAskId('a'));
  assert.equal(id(ask({ decisions: [{ proposal_id: 'gms-x', decided_at: week.weekStart }] })), kitAskId('b'), 'his other answers do not count');
  const plan = `gms-${week.weekOf}`, signed = { proposal_id: plan, decision: 'approved', stage: 'plan', decided_at: week.weekStart };
  const check = checkIn({ decisions: [signed], weekOf: week.weekOf, today: week.weekOf, expiresAt }).proposal;
  assert.equal(id(ask({ decisions: [{ proposal_id: check.proposal_id, decision: 'approved', decided_at: week.weekStart }] })), kitAskId('b'), 'a check-in he answered is not a page he answered, though both begin gmk-');
  assert.equal(id(ask({ decisions: ['a', 'b'].map(k => answer(k, BEFORE)) })), 'answered');
  assert.equal(id(ask({ decisions: null })), 'decisions_unread', 'an unread answer is never no answer');
  assert.equal(id(ask({ reports: null })), 'history_unread', 'an unread history is never an empty one');
  assert.equal(pageAskLine(null, week.weekOf), null);
});

test('only a Mindmake kit whose answer is a page of ours is asked about', () => {
  assert.equal(ask({ standing: standing([kit('o', 9, { target: { kind: 'off_site_only' } })]) }).outcome.reason, 'no_kit');
  assert.equal(ask({ standing: standing([], [{ product_slug: 'ctrl', kits: [kit('c', 9)] }]) }).outcome.reason, 'no_kit');
  for (const s of [null, undefined, {}, { kits: 'nope' }]) assert.equal(ask({ standing: s }).proposal, null);
  assert.match(ask({ standing: standing([kit('u', 1, { target: { kind: 'update_page', url: 'https://mindmake.co/x' } })]) }).proposal.title, /^Update one Mindmake page/);
});

test('a page is declared shipped only once a stranger read it live, by its query id, and never replacing what waits', () => {
  const at = '2026-12-26T12:00:00Z', page = { query_id: 'q-b', question: 'Which invented question is b?', url: 'https://mindmake.co/answers/b', shipped_at: '2026-12-20T09:00:00Z', read_status: 200, read_at: '2026-12-21T00:00:00Z' };
  const say = (pages, waiting = 3) => shippedMessage(pages, { at, waiting });
  assert.deepEqual(say([page]).body, { mode: 'append', questions: [page.question], shipped: [{ query_id: 'q-b', url: page.url, shipped_at: page.shipped_at }] });
  assert.deepEqual(say([{ ...page, query_id: null }]).body.shipped, [{ question: page.question, url: page.url, shipped_at: page.shipped_at }]);
  for (const bad of [{ read_status: 404 }, { read_status: 301 }, { read_at: '2026-12-19T00:00:00Z' }, { read_at: '2026-12-27T00:00:00Z' }, { shipped_at: null }, { shipped_at: '2026-12-20' }, { question: ' ' },
    { url: 'https://rival.example/b' }, { url: 'http://mindmake.co/b' }, { url: 'https://mindmake.co.rival.example/b' }, { url: 'https://user:pw@mindmake.co/b' }, { url: 'https://mindmake.co/b?x=1' }]) {
    assert.deepEqual(say([{ ...page, ...bad }]), { body: null, refused: 1, reason: 'nothing_to_say' }, JSON.stringify(bad));
  }
  assert.equal(say([page, page]).body.shipped.length, 1);
  assert.equal(say([page], 25).reason, 'request_full', 'a full request has no room, so nothing is sent');
  assert.equal(say([page], null).reason, 'request_unread', 'an unread request is never taken as empty');
  assert.equal(say(null).body, null);
});

test('the page he means to win with is named before it is live, the same way', () => {
  const page = { question: 'Which invented question is b?', url: 'https://mindmake.co/answers/b' };
  assert.deepEqual(targetMessage([page], { waiting: 0 }).body, { mode: 'append', questions: [page.question], targets: [page] });
  assert.equal(targetMessage([{ ...page, url: 'https://rival.example/' }], { waiting: 0 }).body, null);
  assert.equal(targetMessage(Array.from({ length: 30 }, (_, i) => ({ ...page, url: `https://mindmake.co/p${i}` })), { waiting: 0 }).body.targets.length, SHIPPED_MAX);
});

test('no run may read it unless his ruling of 13 November is extended on main', async () => {
  const rulings = await readFile(new URL('../docs/RULINGS.md', import.meta.url), 'utf8');
  assert.ok(rulings.includes('**Extended on 26 December 2026'), 'this change merges only after the ruling does');
});

const tp = (id, score, icp_trigger) => ({ id, product_slug: 'mindmake', icp_trigger, coverage_status: 'open', cost_efficiency_score: score, channel: 'geo' });
const many = n => Array.from({ length: n }, (_, i) => tp(`m${i}`, 50 - i, Array.from({ length: 4 }, (_, j) => `what does buyer group ${i} ask about AI readiness, part ${'abcd'[j]}`).join(' / ')));
const B = kit('b', 5, { query_id: 'q-b' }), URL_B = 'https://mindmake.co/answers/b', SHIPPED = '2026-10-20T09:00:00Z';
const listed = (over = {}) => ({ question: B.question, url: URL_B, shipped_at: SHIPPED, ...over });
const yes = { proposal_id: kitAskId('b'), decision: 'approved', stage: 'plan', amended: false, decided_at: '2026-10-19T09:00:00Z' };

test('the public list is read as a stranger reads it, and only a live page a kit asked for is opened', async () => {
  const read = async (pages, page = {}) => {
    const opened = [];
    const fetcher = async (url, opts) => {
      opened.push(url); assert.equal(opts.redirect, 'manual');
      if (url === PAGES_LIST) return new Response(typeof pages === 'string' ? pages : JSON.stringify({ version: 1, pages }), { status: 200 });
      return new Response(page.html ?? '<html><title>x</title></html>', { status: page.status ?? 200, headers: page.headers ?? {} });
    };
    return { out: await readAnswerPages({ wanted: [B.question], at: AT, fetcher }), opened };
  };
  const good = await read([listed(), listed({ question: 'Another question nobody asked?', url: 'https://mindmake.co/answers/z' }), listed({ shipped_at: null, url: 'https://mindmake.co/answers/y' })]);
  assert.deepEqual(good.opened, [PAGES_LIST, URL_B]);
  assert.deepEqual(good.out, [{ question: B.question, url: URL_B, shipped_at: SHIPPED, read_status: 200, read_at: AT }, { question: B.question, url: 'https://mindmake.co/answers/y', shipped_at: null, read_status: null, read_at: AT }], 'one not yet dated is returned and never opened');
  for (const page of [{ status: 404 }, { status: 301 }, { html: '<meta name="robots" content="noindex, follow">' }, { html: "<meta content='none' name='robots'/>" }, { headers: { 'x-robots-tag': 'noindex' } }]) assert.notEqual((await read([listed()], page)).out[0].read_status, 200, JSON.stringify(page));
  assert.equal((await read('not json')).out, null);
  assert.equal(await readAnswerPages({ wanted: [B.question], at: AT, fetcher: async () => { throw new Error('down'); } }), null);
  assert.deepEqual((await read([listed({ url: 'https://rival.example/b' })])).opened, [PAGES_LIST], 'no address but ours is ever opened');
});

test('a page is a target only on his yes, and shipped only on this run\'s own read', async () => {
  const go = (decisions, page, over = {}) => kitPages({ standing: standing([B]), decisions, at: AT, readPages: async () => (page === undefined ? [] : page), ...over });
  const live = [{ ...listed(), read_status: 200, read_at: AT }];
  assert.deepEqual(await go([]), { extra: [], targets: [], shipped: [], written: [], listRead: true });
  assert.deepEqual(await go([yes]), { extra: [B.question], targets: [{ question: B.question, url: URL_B }], shipped: [], written: [], listRead: true });
  for (const d of [{ ...yes, decision: 'declined' }, { ...yes, amended: true }]) assert.deepEqual((await go([d])).targets, []);
  const shipped = await go([yes], live);
  assert.deepEqual([shipped.targets, shipped.shipped.map(p => p.query_id), shipped.extra], [[], ['q-b'], [B.question]]);
  assert.deepEqual((await go([yes], [{ ...live[0], read_status: 404 }])).shipped, [], 'a merge alone is never declared');
  assert.equal((await go(null, null)).listRead, false);
  assert.equal(kitPage(kit('x', 1, { target: { kind: 'new_page', url: null, host: 'rival.example', suggested_path: '/a' } })), null);
  assert.equal(kitPage(kit('x', 1, { target: { kind: 'new_page', url: null, host: 'mindmake.co', suggested_path: '//rival.example/a' } })), null);
});

test('answers-engine is told once, never on an unread history, and a failure is tried again', async () => {
  const pages = { targets: [], shipped: [{ ...listed(), query_id: 'q-b', read_status: 200, read_at: AT }], extra: [B.question], listRead: true };
  const go = async (reports, { fail = false, request = { waiting: 25, held: [B.question] } } = {}) => { const sent = []; const lines = await kitPagesStep({ cc: { answers: async b => { if (fail) throw new Error('down'); sent.push(b); } }, pages, request, reports, at: AT }); return { sent, lines }; };
  const first = await go([]);
  assert.deepEqual(first.sent, [{ mode: 'append', questions: [B.question], shipped: [{ query_id: 'q-b', url: URL_B, shipped_at: SHIPPED }] }], 'a full request that already holds the question has room for it');
  assert.equal(/invented|answers\/b/.test(first.lines.join(' ')), false, 'counts only, never a word or an address');
  const again = await go([{ activity: first.lines.map(line => ({ line })) }]);
  assert.deepEqual([again.sent, again.lines[0].includes('already told')], [[], true]);
  assert.deepEqual((await go([{ activity: again.lines }])).sent, [], 'the mark carries on from run to run');
  const failed = await go([], { fail: true });
  assert.equal((await go([{ activity: failed.lines }])).sent.length, 1);
  assert.deepEqual((await go(null)).sent, []);
  assert.deepEqual((await go([], { request: { waiting: 25, held: [] } })).sent, []);
});

test('the daily run asks him about one kit, then declares the page it finds live, and keeps its question in the request it replaces', async () => {
  const policy = JSON.parse(await readFile(new URL('../config/policy.json', import.meta.url), 'utf8'));
  const context = { ...capsContext(), records: { ...capsContext().records, touchpoints: many(3) } };
  const plan = answersRequest({ context, canon: section12Canon }).questions;
  assert.ok(plan.length < 25);
  const run = async ({ places = null, decisions = [], live = [], recent = [], detail = true, kind = 'daily' } = {}) => {
    const posted = [], reports = []; let read = 0;
    const cc = { recordAttempt: async () => {}, directive: async () => directiveFixture({ schema_version: '1.9.0', features: { ai_answers: true, ai_answers_detail: detail }, ai_answers: { rule: 'r', standing: { product_slug: 'mindmake', tracked: true, latest: null, misses: [], moves: [], history: [], kits: [B], request: { id: 'x', state: 'open', questions: plan.length, requested_at: '2026-10-19T10:00:00Z', served_at: null, digest: questionsDigest(plan) } } } }),
      capabilities: async () => ({ activation: { state: 'active', activated_on: '2026-10-18' }, schema_versions: ['1.6.0', '1.7.0', '1.8.0', '1.9.0'], features: { context: true, rows: true, ai_answers: true } }),
      context: async () => ({ ok: true, context: places ? { ...context, records: { ...context.records, touchpoints: many(places) } } : context }), answers: async body => { posted.push(body); return { ok: true, request_id: 'r', questions: body.questions.length }; },
      decisions: async () => decisions, postReport: async r => { reports.push(r); return { replayed: false }; }, readReport: async () => { if (!reports.length) throw Object.assign(new Error('none'), { status: 404 }); const r = reports.at(-1); return { report: r, payload_sha256: r.payload_sha256 }; } };
    const result = await runDispatch({ cc, source: async () => { throw Error('Retired source must not run'); }, policy, registry: {}, kind, attemptId: 'gma-answer-kits-1234', clock: () => AT, pagesReader: async () => { read++; return live; },
      canonReader: async () => section12Canon, wordFiles: async () => [], recordReader: async () => null, historyReader: async () => recent });
    assert.equal(result.status, 'succeeded', JSON.stringify(result));
    return { posted, read, result, report: reports[0], lines: reports[0].activity.map(a => a.line) };
  };
  const off = await run({ detail: false });
  assert.deepEqual([off.read, off.result.answer_kits], [0, undefined], 'nothing is read or asked where the kits are not served');
  const first = await run();
  assert.equal(first.result.answer_kits.kits, 1);
  assert.equal(first.result.answer_kits.asked, 1);
  assert.equal(first.report.proposals.filter(p => p.proposal_id === kitAskId('b')).length, 1);
  // Two flat runs behind it, so this one also asks him about a starved lane.
  const c = capsContext(), pool = c.amplifier_candidates.length + c.records.visibility.length + c.records.guests.length;
  const flat = { activity: [{ line: lanesLine(Object.fromEntries(LANE_KEYS.map(k => [k, 0])), pool) }] };
  const beside = await run({ recent: [flat, flat] });
  assert.deepEqual(beside.report.proposals.filter(p => p.wall === 'strategy').map(p => p.proposal_id.slice(0, 4)).sort(), ['gmk-', STARVED_PREFIX].sort(), 'asked beside another strategy ask');
  const weekly = lines => lines.filter(l => l.startsWith('Page question: '));
  assert.equal(weekly(first.lines).length, 1);
  const refresh = await run({ kind: 'merge-1', recent: [{ activity: first.report.activity }] });
  assert.deepEqual(weekly(refresh.lines), weekly(first.lines), 'a source refresh asks nothing and keeps the mark');
  assert.equal(refresh.report.proposals.some(p => p.proposal_id === kitAskId('b')), false);
  const unread = await run({ recent: null });
  assert.deepEqual([unread.result.answer_kits.reason, weekly(unread.lines)], ['history_unread', []]);
  assert.equal(first.posted.some(b => b.shipped || b.targets), false, 'nothing is named before his yes');
  const target = await run({ decisions: [yes] });
  assert.deepEqual(target.posted.map(b => b.mode), ['replace', 'append']);
  assert.ok(target.posted[0].questions.includes(B.question) && target.posted[0].questions.length <= 25);
  assert.deepEqual(target.posted[1].targets, [{ question: B.question, url: URL_B }]);
  assert.deepEqual(target.posted[0].questions, [...plan, B.question], 'added after the planned ones, never in their place');
  const crowded = await run({ decisions: [yes], places: 30 });
  assert.equal(crowded.posted.some(b => b.targets || b.questions.includes(B.question)), false, 'a full request keeps its own questions');
  assert.ok(crowded.lines.some(l => l.startsWith('Answer pages: ') && l.includes('request full')), 'and the run says so');
  const page = [{ ...listed(), read_status: 200, read_at: AT }];
  const shipped = await run({ decisions: [yes], live: page });
  assert.deepEqual(shipped.posted.at(-1).shipped, [{ query_id: 'q-b', url: URL_B, shipped_at: SHIPPED }]);
  assert.equal(shipped.posted.some(b => b.targets), false);
  const later = await run({ decisions: [yes], live: page, recent: [{ activity: shipped.report.activity }] });
  assert.equal(later.posted.some(b => b.shipped), false, 'declared once');
  assert.equal(JSON.stringify([shipped.lines, shipped.result]).includes('invented question'), false, "never a kit's words in a line or the printed outcome");
  const merge = await run({ decisions: [yes], live: page, kind: 'merge-1' });
  assert.deepEqual([merge.read, merge.posted.length], [0, 0], 'a source refresh tells nobody anything');
});

test('he is never asked about a new page that mindmake.co already lists, dated or not, nor when the list is unread', async () => {
  const N = kit('n', 5, { target: { kind: 'new_page', url: null, host: 'mindmake.co', suggested_path: '/answers/n' } });
  const asked = async (page, k = N) => {
    const pages = await kitPages({ standing: standing([k]), decisions: [], at: AT, readPages: async () => page });
    return kitAsk({ standing: standing([k]), decisions: [], reports: [], live: pages.written, ...week, expiresAt: '2026-11-02T00:00:00Z' }).outcome;
  };
  const undated = { url: 'https://mindmake.co/answers/n', shipped_at: null, read_status: null, read_at: AT };
  assert.equal((await asked([])).asked, 1);
  assert.equal((await asked([{ ...undated, question: N.question }])).asked, 0);
  assert.equal((await asked([{ ...undated, question: 'Other words at the same address?' }])).asked, 0);
  assert.equal((await asked(null)).reason, 'pages_unread');
  const U = kit('n', 5, { target: { kind: 'update_page', url: 'https://mindmake.co/answers/n', host: 'mindmake.co', suggested_path: null } });
  assert.equal((await asked([{ ...undated, question: 'Other words at the same address?' }], U)).asked, 1, 'a page to update is there already, so he is still asked');
  assert.equal(kitAsk({ standing: standing([N]), decisions: [], reports: [], live: null, ...week, expiresAt: '2026-11-02T00:00:00Z' }).proposal, null);
});
