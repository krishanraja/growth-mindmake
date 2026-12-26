import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { kitAsk, kitAskId, shippedMessage, targetMessage, SHIPPED_MAX } from '../src/stages/kits.mjs';
import { violations } from './support/engine-protocol-service.mjs';

// GET-GOING M6: answer kits, built and switched off. Synthetic only: invented questions and pages.
const schema = JSON.parse(await readFile(new URL('../docs/control-center/engine-report.schema.json', import.meta.url), 'utf8'));
const kit = (kit_id, priority, over = {}) => ({
  kit_id, question: `Which invented question is ${kit_id}?`, title: `Invented page ${kit_id}`, priority,
  target: { kind: 'new_page', url: null, host: 'mindmake.co', suggested_path: `/answers/${kit_id}` },
  capsule: { rules: ['Answer in the first sentence.'], must_cover: ['an invented point'] }, h2s: ['What it is'],
  beat: [{ url: 'https://rival.example/page', host: 'rival.example' }], evidence: ['An invented reading.'], ...over
});
const standing = (kits, portfolio = []) => ({ product_slug: 'mindmake', kits, portfolio });
const expiresAt = '2027-01-10T00:00:00.000Z';
const ask = (over = {}) => kitAsk({ standing: standing([kit('a', 1), kit('b', 5)]), decisions: [], expiresAt, ...over });

test('the best kit becomes one strategy ask that Control Center would accept', () => {
  const { proposal, outcome } = ask();
  assert.equal(proposal.proposal_id, kitAskId('b'));
  assert.match(proposal.title, /^Write one Mindmake page to answer: Which invented question is b\?$/);
  assert.match(proposal.why, /Nothing is published without a separate yes\.$/);
  assert.deepEqual([proposal.wall, proposal.stage, proposal.kind], ['strategy', 'plan', 'advice']);
  assert.ok(!JSON.stringify(proposal).includes('rival.example'), 'no other company is named to him or anywhere');
  const accepted = p => violations(schema.properties.proposals.items, { ...p, payload_sha256: 'a'.repeat(64) }, '$', schema);
  assert.deepEqual(accepted(proposal), []);
  const long = ask({ standing: standing([kit('l', 1, { question: 'q'.repeat(290), evidence: Array(20).fill('e'.repeat(1000)), capsule: { rules: Array(20).fill('r'.repeat(500)), must_cover: null } })]) }).proposal;
  assert.deepEqual(accepted(long), [], 'a long kit is cut to fit, not refused');
  assert.ok(JSON.parse(long.exact_payload).evidence.length > 0);
  assert.deepEqual(outcome, { kits: 2, asked: 1, reason: null }, 'counts only, never a word of the kit');
});

test('it asks one thing at a time, and never the same kit twice', () => {
  assert.equal(ask({ proposals: [{ wall: 'strategy', proposal_id: 'x' }] }).outcome.reason, 'other_ask');
  assert.equal(ask({ proposals: [{ wall: 'send', proposal_id: 'x' }] }).outcome.asked, 1);
  assert.equal(ask({ decisions: [{ proposal_id: kitAskId('b'), decision: 'declined' }] }).proposal.proposal_id, kitAskId('a'));
  assert.equal(ask({ decisions: ['a', 'b'].map(k => ({ proposal_id: kitAskId(k) })) }).outcome.reason, 'answered');
  assert.equal(ask({ decisions: null }).outcome.reason, 'decisions_unread', 'an unread answer is never no answer');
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

test('no run reads it until his ruling of 13 November is extended', async () => {
  const dirs = ['../src/', '../src/stages/', '../scripts/'];
  for (const dir of dirs) for (const f of await readdir(new URL(dir, import.meta.url))) {
    if (!f.endsWith('.mjs') || f === 'kits.mjs') continue;
    assert.ok(!(await readFile(new URL(dir + f, import.meta.url), 'utf8')).includes('kits.mjs'), `${f} imports the answer kits stage`);
  }
  assert.match(await readFile(new URL('../docs/RULINGS.md', import.meta.url), 'utf8'), /No stage reads them yet/);
});
