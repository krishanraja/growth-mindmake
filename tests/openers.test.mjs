import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coldAction, SIGNAL_LINE } from '../src/stages/cold.mjs';
import { warmNote, BUILDING_LINE } from '../src/stages/openings.mjs';
import { specificOf } from '../src/stages/rows.mjs';

// Never open on the person (Rulings, Krish, 2026-12-10): "I absolutely detest emails that start with a basic,
// generic observation about the person." The two patterns are krish-voice's recipient_opener and
// observation_opener (ai-harness #375, widened in #377 to an opener with no subject), checked on the first sentence after an optional greeting.
const RECIPIENT = /^\s*(?:(?:hi|hey|hello|dear|morning|afternoon|evening)\b[^\n]{0,40}\n+\s*)?(?:you(?:'|’)(?:ve|re)\b|you\s+(?:have|are|run|lead|led|built|build|sat|spent|work|worked|joined|founded|started|clearly|must|recently)\b|your\s+(?:team|company|work|post|posts|article|background|career|role|experience|recent|business)\b|i\s+hope\s+(?:this|you|your|all|things|the|life|work|everything)\b)/iu;
const OBSERVATION = /^\s*(?:(?:hi|hey|hello|dear|morning|afternoon|evening)\b[^\n]{0,40}\n+\s*)?(?:i\s+(?:saw|noticed|see|read|hear|heard|came\s+across)\s+(?:that\s+)?(?:you|your)\b|(?:saw|noticed|spotted|read|came\s+across)\s+(?:that\s+)?your\b|congrat(?:s|ulations)\s+on\b|(?:loved|enjoyed)\s+your\b)/iu;
const opensOnThem = t => RECIPIENT.test(t) || OBSERVATION.test(t);

test('the patterns catch the openers Krish ruled out', () => {
  for (const t of ["Hi mate,\n\nYou've sat in the CRO seat.", 'I saw your comment on a public LinkedIn post about AI.', 'Congratulations on the move to Example.', 'I hear you lead AI strategy.', 'Came across your comment on a public LinkedIn post about AI.'])
    assert.ok(opensOnThem(t), t);
  assert.ok(!opensOnThem(`Hi Dana,\n\n${BUILDING_LINE}`));
});

test('a cold note opens on his own line, with the fact about them second', () => {
  for (const fact of [{ kind: 'signal' }, { kind: 'post', text: 'Most AI pilots stall in procurement.' }, { kind: 'company', text: 'We help publishers sell data.' }, { kind: 'research', text: 'She runs the audio team.' }]) {
    const a = coldAction({ c: { id: 'c1', name: 'Dana Example' }, fact, sourceLine: 'I read one of your public posts' });
    const body = a.body ?? JSON.parse(a.exact_payload ?? '{}').body;
    assert.ok(!opensOnThem(body), body);
    assert.ok(body.split('\n\n')[1].startsWith(BUILDING_LINE), body);
  }
  assert.ok(!opensOnThem(SIGNAL_LINE), 'the signal line is no observation opener even on its own');
});

test("a warm buyer note opens on his own line, before the desk's sentence", () => {
  const note = warmNote('I saw that you are rebuilding pricing for AI this quarter.', { label: 'Start building your AI brain' });
  assert.ok(note && note.startsWith(BUILDING_LINE), note);
  assert.ok(!opensOnThem(note), note);
});

test("a catch-up's fixed opening never opens on them", () => {
  const cards = [
    [{ facts: [{ kind: 'post', text: 'Posted: "Boards are asking what AI should decide."' }] }, {}],
    [{ facts: [{ kind: 'role_change', text: 'Moved, now CRO at Example Data.' }] }, {}],
    [{ who: 'CRO at Example Data.' }, { why: ['Noticed your move from Example Ads to CRO at Example Data.'] }],
    [{ who: 'Leads AI strategy at Example Staffing.', contacts: { full_name: 'Robin Example' } }, {}],
  ];
  for (const [c, o] of cards) {
    const s = specificOf(c, o);
    if (s) assert.ok(!opensOnThem(s), s);
  }
});
