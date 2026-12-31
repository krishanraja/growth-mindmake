import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { engineClient } from '../src/control-center.mjs'
import { alreadyDecided, fitActivity, runDispatch, sameTitleAgain } from '../src/dispatch.mjs'
import { askEarlier } from '../src/stages/earlier.mjs'
import { startProtocolService } from './support/engine-protocol-service.mjs'
import { AT, OPEN_COLD, POLICY, snapshot } from './helpers.mjs'

const registry = JSON.parse(await readFile(new URL('../config/campaigns.json', import.meta.url), 'utf8'))

const ask = (id, over = {}) => ({ proposal_id: id, title: `Start the invented test ${id}`, wall: 'strategy', stage: null, ...over })
const no = (over = {}) => ({ kind: 'your_proposal', outcome: 'declined', on: '2026-12-12', his_own: true, same: true, proposal_id: 'older', reason_code: 'wrong_time', ...over })
const served = { earlier_answers: true }
/** Control Center, answering each question from a table of matches by proposal id. */
function desk(table = {}) {
  const calls = []
  const post = async body => {
    calls.push(body)
    return { ok: true, answers: body.questions.map(q => ({ ref: q.ref, status: table[q.ref]?.length ? 'found' : 'none', matches: table[q.ref] ?? [] })) }
  }
  return { calls, post }
}
const ids = r => r.kept.map(p => p.proposal_id)

test('a strategy question he already turned down under the same title is left out, and the line says which and when', async () => {
  const d = desk({ a: [no()] })
  const r = await askEarlier([ask('a'), ask('b')], { features: served, post: d.post })
  assert.deepEqual(ids(r), ['b'])
  assert.deepEqual(r.held, [{ proposal_id: 'a', because: 'turned_down', on: '2026-12-12' }])
  assert.match(r.line, /about 2 asks before sending\. Left out a, which he already turned down on 2026-12-12\./)
  assert.doesNotMatch(r.line, /invented/, 'the line carries ids, never a title')
  assert.deepEqual(d.calls, [{ questions: [{ ref: 'a', text: 'Start the invented test a' }, { ref: 'b', text: 'Start the invented test b' }] }])
})

test('his No to a question a session asked counts the same', async () => {
  const r = await askEarlier([ask('a')], { features: served, post: desk({ a: [no({ kind: 'answer', outcome: 'no', proposal_id: undefined, reason_code: undefined })] }).post })
  assert.equal(r.held[0].because, 'turned_down')
})

test('a title is not the whole ask: a send, a post, a go-live, a check-in and one that repeats by design all go', async () => {
  const all = [ask('send', { wall: 'send' }), ask('post', { wall: 'post' }), ask('spend', { wall: 'spend' }), ask('live', { stage: 'go_live' }), ask('check', { stage: 'check_in' }), ask('weekly')]
  const table = Object.fromEntries(all.map(p => [p.proposal_id, [no()]]))
  const r = await askEarlier(all, { features: served, post: desk(table).post, repeats: p => p.proposal_id === 'weekly' })
  assert.deepEqual(ids(r), all.map(p => p.proposal_id))
  assert.match(r.line, /6 asks are close to something he turned down/)
})

test('"not now" and a close match never leave an ask out', async () => {
  const r = await askEarlier([ask('later'), ask('close'), ask('silent')], { features: served, post: desk({ later: [no({ reason_code: 'not_now' })], close: [no({ same: false })], silent: [no({ outcome: 'ran_out', reason_code: undefined })] }).post })
  assert.deepEqual(ids(r), ['later', 'close', 'silent'])
  assert.match(r.line, /Also, 1 ask is close to something he turned down\. Also, 1 ask is close to one that ran out unanswered\./)
})

test('his newest answer is the one that counts: a later or undated Yes sends the question again, an older one does not', async () => {
  const yes = (on) => ({ kind: 'answer', outcome: 'yes', on, his_own: true, same: true })
  const table = { later: [no(), yes('2026-12-20')], undated: [no(), yes(null)], before: [yes('2026-11-01'), no()], notnow: [no(), no({ on: '2026-12-20', reason_code: 'not_now' })] }
  const r = await askEarlier(Object.keys(table).map(k => ask(k, { title: `The ${k} invented question` })), { features: served, post: desk(table).post })
  assert.deepEqual(ids(r), ['later', 'undated', 'notnow'])
})

test('one already waiting under another id is left out, unless this report takes that one back', async () => {
  const waiting = { a: [no({ outcome: 'waiting', reason_code: undefined })] }
  const r = await askEarlier([ask('a')], { features: served, post: desk(waiting).post })
  assert.deepEqual([r.held[0].because, r.kept.length], ['already_waiting', 0])
  assert.deepEqual(ids(await askEarlier([ask('a')], { features: served, post: desk(waiting).post, withdrawn: ['older'] })), ['a'])
})

test('an ask sent again under its own id is not its own earlier answer', async () => {
  const r = await askEarlier([ask('a')], { features: served, post: desk({ a: [no({ outcome: 'waiting', proposal_id: 'a' })] }).post })
  assert.deepEqual([ids(r), r.held], [['a'], []])
})

test('nothing is asked where the route is not served or nothing needs him', async () => {
  const d = desk()
  for (const features of [null, undefined, {}, { earlier_answers: 'true' }]) assert.equal((await askEarlier([ask('a')], { features, post: d.post })).line, null)
  assert.equal((await askEarlier([ask('a', { wall: 'none' })], { features: served, post: d.post })).line, null)
  assert.equal(d.calls.length, 0)
})

test('a read that fails is said as not checked, never as nothing found, and every ask still goes', async () => {
  const bad = [async () => { throw new Error('down') }, async () => null, async () => ({ ok: true }), async () => ({ ok: false, answers: [] }),
    async b => ({ ok: true, answers: b.questions.map(q => ({ ref: q.ref, status: 'unknown', matches: [] })) }),
    async b => ({ ok: true, answers: b.questions.map(q => ({ ref: `${q.ref}-other`, status: 'found', matches: [no()] })) })]
  for (const post of bad) {
    const r = await askEarlier([ask('a'), ask('b')], { features: served, post })
    assert.deepEqual([ids(r), r.held], [['a', 'b'], []])
    assert.match(r.line, /Also, 2 could not be checked\.$/)
  }
})

test('more than one call\'s worth is asked in pages, and a title too short to ask about is counted as not checked', async () => {
  const d = desk({ p24: [no()] })
  const r = await askEarlier([...Array.from({ length: 25 }, (_, i) => ask(`p${i}`)), ask('short', { title: 'Go' })], { features: served, post: d.post })
  assert.deepEqual(d.calls.map(c => c.questions.length), [20, 5])
  assert.equal(r.kept.length, 25)
  assert.match(r.line, /1 could not be checked/)
  assert.ok(r.line.length <= 500)
})

test('the dispatch asks before it reports: a refused question is left out, one of the numbered work items never is by its title', async () => {
  const found = q => ({ ref: q.ref, status: 'found', matches: [no()] });
  const run = async earlier => {
    const service = await startProtocolService({ earlier, recorded: false });
    try {
      const cc = engineClient(service.origin, service.token, { fetcher: service.fetcher });
      await runDispatch({ cc, source: async () => ({ snapshot: snapshot() }), policy: POLICY, registry, mode: 'synthetic', kind: 'synthetic', attemptId: 'gma-synthetic-earlier1', clock: () => AT, coldGateOf: () => OPEN_COLD });
      return { asked: service.requests.filter(r => r.route === 'earlier').flatMap(r => r.body.questions.map(q => q.ref)), report: service.requests.find(r => r.method === 'POST' && r.route === 'reports').body };
    } finally { await service.close(); }
  };
  const plain = await run(null), told = await run(questions => questions.map(found));
  const walled = plain.report.proposals.filter(p => p.wall !== 'none');
  assert.equal(plain.asked.length, 0);
  assert.deepEqual(told.asked, walled.map(p => p.proposal_id));
  const judged = p => p.wall === 'strategy' && !p.proposal_id.startsWith('gwp-') && ['plan', undefined, null].includes(p.stage);
  assert.deepEqual(told.report.proposals.map(p => p.proposal_id), plain.report.proposals.filter(p => !judged(p)).map(p => p.proposal_id));
  assert.ok(told.report.activity.some(a => (a.line ?? a).includes('Krish already decided')));
  assert.ok(walled.some(judged), 'the fixture has one he can refuse');
});

test('a title that comes back over other content is known, and one that names its own question is not taken for it', async () => {
  const again = title => sameTitleAgain({ proposal_id: 'gmx-1', title });
  for (const t of ['2 lanes have made nothing for 3 runs: what should feed them?', 'The buyers lane has made nothing for 3 runs: what should feed it?', 'Review the words on the REACH OUT row: 3 times in 14 days you said the pitch was off', '4 drafts waiting in Gmail and none sent in 7 days: send or bin the oldest']) assert.equal(again(t), true, t);
  for (const t of ['Let one approval a day send that day\'s pitches or cold emails', 'Start the invented test']) assert.equal(again(t), false, t);
  assert.equal(sameTitleAgain({ proposal_id: 'gwp-1', title: 'Write the invented page' }), true);
  const lanes = ask('lanes', { title: '2 lanes have made nothing for 3 runs: what should feed them?' }), taken = ask('taken');
  const cc = { earlier: desk({ lanes: [no()], plain: [no()], taken: [no({ outcome: 'waiting' })] }).post };
  const r = await alreadyDecided([lanes, ask('plain'), taken], { cc, capabilities: { features: served }, withdrawn: [{ proposal_id: 'older' }] });
  assert.deepEqual(ids(r), ['lanes', 'taken']);
});

// 31 December 2026: Mindmake's first three runs asked about every question, and the line saying so was cut from each report.
test('a full report still says what was asked, and saying it costs no other line its place by position', async () => {
  const { line } = await askEarlier([ask('a')], { features: served, post: desk({ a: [no()] }).post });
  const many = Array.from({ length: 57 }, (_, i) => `Line ${i}.`);
  const fitted = fitActivity([...many, line]);
  assert.equal(fitted.length, 40);
  assert.ok(fitted.includes(line));
  assert.ok(!fitActivity([...many, 'Line 57.']).includes('Line 57.'), 'an ordinary last line is cut');
  assert.deepEqual(fitted.slice(0, 38), many.slice(0, 38));
});
