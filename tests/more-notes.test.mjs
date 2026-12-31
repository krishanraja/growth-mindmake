import test from 'node:test';
import assert from 'node:assert/strict';
import { boxState, rankFree, rankRows, LANES, REST_DAYS } from '../src/stages/rows.mjs';
import { runDispatch } from '../src/dispatch.mjs';
import { directiveFixture } from './support/engine-protocol-service.mjs';
import { capsReport, capsContext, AT } from './support/caps-scenario.mjs';
import { parseCanon, blobSha, parseRecord } from '../src/stages/canon.mjs';
import { POLICY } from './helpers.mjs';

// More notes for Krish's own box (Krish, 2026-12-31). Invented people and ids only.
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ago = days => new Date(Date.parse(AT) - days * 86400000).toISOString();
const entry = (n, score, row = 'network') => ({ score, proposal: { proposal_id: `gmr-${String(n).padStart(8, '0')}`, row, target: id(n), name: 'Avery' } });

test('a draft that waits, one that rests and one long past are told apart, and Jonny\'s box counts for nothing', () => {
  const s = boxState([
    { contact_id: id(1), mailbox: 'krish', created_at: ago(1), sent_at: null, binned_at: null },
    { contact_id: id(2), mailbox: 'krish', created_at: ago(5), sent_at: null, binned_at: ago(2) },
    { contact_id: id(3), mailbox: 'krish', created_at: ago(REST_DAYS + 1), sent_at: null, binned_at: ago(3) },
    { contact_id: id(4), mailbox: 'krish', created_at: ago(20), sent_at: ago(3), binned_at: null },
    { contact_id: id(5), mailbox: 'jonny', created_at: ago(1), sent_at: null, binned_at: null },
    { contact_id: null, mailbox: 'krish', created_at: ago(1), sent_at: null, binned_at: null }
  ], AT);
  assert.deepEqual([...s.waiting], [id(1)]);
  assert.deepEqual([...s.resting], [id(2), id(4)]);
  assert.deepEqual([boxState(null, AT).waiting.size, boxState([{ contact_id: id(1) }], null).waiting.size], [0, 0]);
});

test('somebody resting gives up their place, and somebody whose draft waits keeps their proposal outside the cap', () => {
  const lanes = { ...LANES, network: { on: true, max: 2 } };
  const all = [entry(1, 9), entry(2, 8), entry(3, 7), entry(4, 6), entry(5, 5)];
  const drafts = [{ contact_id: id(1), mailbox: 'krish', created_at: ago(1) }, { contact_id: id(2), mailbox: 'krish', created_at: ago(4), binned_at: ago(1) }];
  const r = rankFree(all, lanes, null, { drafts, at: AT });
  assert.deepEqual(r.kept.map(p => [p.target, p.rank]), [[id(1), 1], [id(3), 2], [id(4), 3]]);
  assert.deepEqual([r.dropped, r.rested, r.off], [1, 1, 0]);
  assert.deepEqual(rankFree(all, lanes, null).kept, rankRows(all, lanes).kept, 'with no drafts served, exactly as before');
  assert.equal(rankFree(all, { ...lanes, network: { on: false, max: 2 } }, null, { drafts, at: AT }).kept.length, 0, 'a row he turned off stays off');
});

test('every close tie gone quiet gets its opening asked for, past the first round and past answers that broke a rule', async () => {
  const FACTS = ['Rebuilt a newsroom around one data desk', 'Grew a retail brand from one shop to forty', 'Ran pricing for a national bank', 'Built a forum of 300 chief executives'];
  const ties = Array.from({ length: 70 }, (_, i) => ({ contact_id: id(1000 + i), network_tier: '2_core_network', current_title: 'Chief Operating Officer', current_company: `Example Works ${i}`, email_last: '2026-03-01', plays: [], roles: [],
    mindmake_fit: 60 + (i % 20), sells_competing_services: false, hook: `${FACTS[i % 4]} (${i}).`, contacts: { id: id(1000 + i), full_name: `Avery Sample${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`, company: `Example Works ${i}`, status: 'active' } }));
  const context = () => { const c = capsContext(); return { ...c, quiet_ties: ties, routes: { ...c.routes, ...Object.fromEntries(ties.map(t => [t.contact_id, { email: 'verified', x: false, linkedin: true, instagram: false, whatsapp: false }])) } }; };
  const run = async answer => {
    const asked = [];
    await capsReport({ runDispatch, directiveFixture, parseCanon, blobSha, parseRecord, policy: POLICY, context, features: { research: true },
      capabilities: { research: { kinds: ['question', 'write'] } }, research: async batch => { assert.ok(batch.length <= 10); asked.push(...batch); return batch.map(r => ({ ...r, status: 'answered', evidence: [], requested_at: '2026-10-01T00:00:00Z', answered_at: '2026-10-01T00:00:00Z', ...answer(r) })); },
      run: { kind: 'dispatch-123', githubActor: 'github-actions[bot]' } });
    return asked.filter(r => r.request_id.startsWith('open:') && ties.some(t => r.subject_ref === `contact:${t.contact_id}`));
  };
  // Every first answer breaks a rule, so each tie needs its second try as well.
  const asked = await run(() => ({ answer: 'Great work!' }));
  assert.equal(new Set(asked.map(r => r.subject_ref)).size, 70, 'nobody is left waiting behind the first thirty');
  assert.ok(asked.some(r => r.request_id.includes(':r1')), 'the second try is asked for in the same run');
  assert.equal(new Set(asked.map(r => r.request_id)).size, asked.length, 'and nothing is asked twice');
  // The desk's cap for the day ends it.
  const capped = await run(r => (r.request_id.startsWith('open:') ? { status: 'over_cap', answer: null } : { answer: null, status: 'empty' }));
  assert.ok(capped.length <= 50, String(capped.length));
});
