import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coldAction, SIGNAL_LINE } from '../src/stages/cold.mjs';
import { warmNote, validCatchUp, BUILDING_LINE } from '../src/stages/openings.mjs';
import { specificOf, WORDS } from '../src/stages/rows.mjs';
import { SIGNAL_WORDS } from '../src/stages/signals.mjs';
import { pitchWords, speakWords, inviteWords, krishInviteWords, krishPitchWords, krishSpeakWords } from '../src/stages/pitches.mjs';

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

test('a note to a commenter and one to an AI trainer open on his own line, with the fact about them second', () => {
  const canon = { brain: 'Your taste, standards and judgement, running as a system you own.', ask: { description: 'answer a few questions, keep the brief', url: 'https://mindmake.example/?start=1' } };
  for (const words of SIGNAL_WORDS) for (const author of ['Pat Example', '']) {
    const { lines } = words({ author, quote: 'My board asked what our plan is.' }, canon);
    assert.equal(lines[0], BUILDING_LINE);
    assert.ok(lines[1].startsWith("I'm writing because of ") && lines[1].endsWith('"My board asked what our plan is."'), lines[1]);
    assert.ok(lines.every(l => !opensOnThem(l)));
  }
  for (const company of ['Example Academy', '']) {
    const { lines } = WORDS.partner[0]({ kind: 'ai_trainer', company, decision: 'which teams to retrain first' }, canon);
    assert.ok(!opensOnThem(lines[0]) && lines[0].startsWith("I'm working on "), lines[0]);
    assert.match(lines[1], /train people to use AI, and Mindmake builds what comes after/);
  }
});

test('a written catch-up that opens on them is refused, and the same words second are not', () => {
  const given = { name: 'Robin Example', fact: 'Runs the Example Forum on AI in retail' };
  const rest = "I'm reaching out because I'm building Mindmake. I thought of you because of the Example Forum. Would you be open to a quick chat?";
  for (const first of ["Your work on the Example Forum came up, and it's been a while.", "You came to mind, and it's been a while.", "I saw the Example Forum is back, and it's been a while.", "Congratulations on the Example Forum, it's been a while.", "Noticed the Example Forum, and it's been a while."])
    assert.equal(validCatchUp(`Hi Robin, ${first} ${rest}`, given).reason, 'opens_on_them', first);
  const kept = validCatchUp(`Hi Robin, It's been a while. ${rest}`, given);
  assert.ok(kept.ok && !opensOnThem(kept.sentence), kept.reason);
});

// The ruling covers every email this engine drafts, and the lanes above were the only ones read here until 24 December 2026.
// The desk's sentence about them is given its worst case: the words Krish ruled out, which may stand second and never first.
test('a pitch or an invite, in Jonny\'s words or Krish\'s, opens on the sender and carries the fact about them second', () => {
  const canon = { brain: 'Your taste, standards and judgement, running as a system you own.', publication: { name: 'The Example Letter', url: 'https://publication.example' } };
  const show = { name: 'The Example Letter', who: 'who writes The Example Letter', self: 'I write The Example Letter', ask: 'on for a conversation' };
  const about = "You've sat in the CRO seat at Example Data.";
  const t = { audience: 'Senior leaders' };
  const jonny = [
    pitchWords({ t, show: 'The Example Show', host: 'Avery Example', topic: 'sales', canon, record: null }),
    speakWords({ t, event: 'The Example Summit', host: 'Avery Example', ask: 'a talk', talk: 'One decision', topic: 'sales', canon, record: null }),
    inviteWords({ name: 'Avery Example', show, page: null, opening: about }),
  ];
  for (const { body } of jonny) assert.ok(!opensOnThem(body) && /^I work with Krish Raja,/.test(body.split('\n\n')[1]), body);
  const krish = [
    krishInviteWords({ show, page: null, name: 'Avery Example', opening: about }),
    krishPitchWords({ t, show: 'The Example Show', topic: 'sales', canon }),
    krishSpeakWords({ t, event: 'The Example Summit', ask: 'a talk', talk: 'One decision', topic: 'sales', canon }),
  ];
  for (const { lines } of krish) assert.ok(!opensOnThem(lines[0]), lines[0]);
  assert.ok(opensOnThem(about), 'the sentence given is one Krish ruled out');
  assert.equal(krish[0].lines[1], about, 'and it is carried second');
});
