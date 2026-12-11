// A post on his personal LinkedIn is in his name and reaches him with no later voice check, so it is checked as
// LinkedIn here and held when the check cannot run (Ruling, Krish, 2026-12-10: his voice lives in ai-harness
// krish-voice; a failed check_voice stops the work). Synthetic words and a stand-in client only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { voiceHolds, voiceHoldLine, wordsOf, UNCHECKED_RULE } from '../src/stages/voice.mjs';

const post = (id, body) => ({ proposal_id: id, exact_payload: JSON.stringify({ version: 2, channel: 'linkedin', body }) });
const email = (id, body) => ({ proposal_id: id, exact_payload: JSON.stringify({ version: 2, channel: 'email', subject: 'S', body }) });
const served = { features: { voice_check: true } };

test('a LinkedIn post is checked on the linkedin channel, a LinkedIn note as a message', () => {
  assert.deepEqual(wordsOf({ channel: 'linkedin', body: 'Synthetic post.' }), { text: 'Synthetic post.', channel: 'linkedin' });
  assert.deepEqual(wordsOf({ channel: 'linkedin_note', body: 'Synthetic note.' }), { text: 'Synthetic note.', channel: 'message' });
});

test('a post is held when the check is not served or cannot be read; an email keeps its later check', async () => {
  const off = await voiceHolds({ cc: null, capabilities: {}, proposals: [post('p1', 'Synthetic post.'), email('e1', 'Synthetic email.')] });
  assert.deepEqual([...off.held.entries()], [['p1', [UNCHECKED_RULE]]]);
  const broken = { async voiceCheck() { throw new Error('unreachable'); } };
  const down = await voiceHolds({ cc: broken, capabilities: served, proposals: [post('p1', 'Synthetic post.'), email('e1', 'Synthetic email.')] });
  assert.deepEqual([...down.held.keys()], ['p1']);
  assert.equal(down.unread, 2);
  assert.match(voiceHoldLine(down.held).detail, /could not be voice checked/);
});

test('a post that passes is proposed; one that breaks a rule is held with the rule name only', async () => {
  const cc = { calls: [], async voiceCheck(input) { this.calls.push(input); return { hard: input.text.includes('seamless') ? [{ rule: 'words' }] : [] }; } };
  const r = await voiceHolds({ cc, capabilities: served, proposals: [post('p1', 'A seamless post.'), post('p2', 'A plain post.')] });
  assert.deepEqual([...r.held.keys()], ['p1']);
  assert.deepEqual(cc.calls.map(c => c.channel), ['linkedin', 'linkedin']);
  assert.doesNotMatch(voiceHoldLine(r.held).detail, /seamless/);
});
