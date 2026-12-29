import { test } from 'node:test';
import assert from 'node:assert/strict';
import { silentRows, silentWordsHold, silentHolds, silentId, isSilentId, SILENT_PER_RUN, NOTE_FOLLOW_UP_VERSION } from '../src/stages/silence.mjs';
import { REPORT_SCHEMA } from '../src/dispatch.mjs';
import { violations } from './support/engine-protocol-service.mjs';
import { canon } from './support/section12.mjs';
import { dispatchOnce, contextOf, person, page, search, note, asked, id, cc, ago, actionOf, NOW, FACTS_ON, VERSIONS, FEATURES } from './support/outreach-day.mjs';

// One follow-up after 14 days of silence, to somebody in his own network (Ruling, Krish, 2026-12-28). Synthetic only.
const CAPS = { schema_versions: VERSIONS, features: FEATURES };
const base = (days = 15, { draft = {}, ask = {}, who = {}, ...over } = {}) => contextOf({ network: [person(2, 'Chief Executive Officer', who)], drafts: [note(2, days, draft)], feedback: [asked(2, { decided_at: ago(days), ...ask })], research: [search(2)], ...over });
const run = (context, over = {}) => silentRows({ context, capabilities: CAPS, canon, research: context.research, at: NOW, files: canon.files, ...over });
const followUps = report => report.proposals.filter(p => isSilentId(p.proposal_id));

test('14 days after his note, with no answer and one new thing, one follow-up goes to his own list for his press', async () => {
  const { result, report } = await dispatchOnce({ context: base() });
  assert.deepEqual([result.status, result.sends, result.gmail_drafts], ['succeeded', 0, 0]);
  assert.deepEqual(violations(REPORT_SCHEMA, report), []);
  assert.equal(report.schema_version, NOTE_FOLLOW_UP_VERSION, 'an older report naming a follow-up is refused');
  const [p, ...more] = followUps(report), a = actionOf(p);
  assert.equal(more.length, 0);
  assert.deepEqual([a.version, a.channel, a.mailbox, a.kind, a.follows, a.recipient_contact_id, a.form], [2, 'email', 'krish', 'follow_up', cc(2), id(2), null]);
  assert.deepEqual([p.row, p.wall, p.proposal_id, p.subject_ref], ['network', 'send', silentId(cc(2)), `contact:${id(2)}`]);
  assert.match(a.body, /^Hi Avery,\n\nA short follow-up to my last note, with one thing I have read since\.\n\nI read that Harborline 2 will give every team its own AI plan by March\.\n\nWould you be open to a quick call\?\n\nCheers,\nKrish$/);
  assert.equal(JSON.stringify(report).includes('"facts"'), false);
  // The next run says it again under the same id, in the same words, while it waits for him.
  const own = { ...asked(9), proposal_id: p.proposal_id, subject_ref: p.subject_ref, state: 'pending', carried_out: null, decided_at: null };
  assert.equal(actionOf(followUps((await dispatchOnce({ context: base(15, { feedback: [asked(2), own] }) })).report)[0]).body, a.body);
});

test('where facts are taken it carries the page, the quote and the day', async () => {
  const [p] = followUps((await dispatchOnce({ context: base(), ...FACTS_ON })).report);
  assert.deepEqual(p.facts.map(f => [f.url, f.date]), [[page(2).url, '2026-12-20']]);
});

test('only from 14 to 28 days after the note', () => {
  for (const [days, n] of [[13, 0], [13.9, 0], [14, 1], [28, 1], [28.1, 0], [29, 0]]) assert.equal(run(base(days, { research: [search(2, [page(2, { published: '2026-12-27' })])] })).rows.length, n, `${days} days`);
});

test('Control Center reply codes rule out silence even before replied_at lands', () => {
  for (const draft of [{ reply_class: 'call_yes' }, { reply_class: 'stop' }, { last_reply_at: ago(2) },
    { reply_class_at: ago(2) }, { away_until: '2027-01-10' }, { left_company_at: ago(2) }]) {
    const result = run(base(15, { draft }));
    assert.equal(result.rows.length, 0);
    assert.deepEqual(result.held, ['follow_up_answered']);
  }
  assert.equal(run(base(15, { draft: { reply_class: null, last_reply_at: null } })).rows.length, 1);
});

test('every hold there is still holds, by its own code; only the pause his own note started is passed', () => {
  const held = (context, over) => { const r = run(context, over); assert.equal(r.rows.length, 0, JSON.stringify(r.held)); return r.held[0]; };
  for (const k of ['replied_at', 'opted_out_at', 'bounced_at', 'binned_at', 'booked_at']) assert.equal(held(base(15, { draft: { [k]: ago(5) } })), 'follow_up_answered', k);
  assert.equal(held(base(15, { routes: { [id(2)]: { email: 'verified', in_network: false } } })), 'follow_up_outside_network');
  assert.equal(held(base(15, { routes: { [id(2)]: { email: 'verified' } } })), 'follow_up_outside_network', 'unknown is not his network');
  assert.equal(held(base(15, { routes: { [id(2)]: { email: 'none', in_network: true } } })), 'follow_up_no_address');
  assert.equal(held(base(15, { feedback: [] })), 'follow_up_note_unknown');
  assert.equal(held(base(15, { records: { deals: [{ contact_id: id(2) }] } })), 'follow_up_open_deal');
  assert.equal(held(base(), { taken: new Set([id(2)]) }), 'follow_up_on_another_row');
  assert.equal(held(base(15, { network: [], routes: { [id(2)]: { email: 'verified', in_network: true } } })), 'follow_up_person_not_served');
  assert.equal(held(base(15, { who: { contacts: { ...person(2, 'x').contacts, status: 'do_not_contact' } } })), 'follow_up_not_to_be_contacted');
  assert.equal(held(base(15, { who: { email_last: ago(3) } })), 'follow_up_in_touch');
  assert.equal(held(base(15, { draft: { skipped_until: '2027-01-05' } })), 'skipped_for_now');
  const other = { ...asked(2), proposal_id: 'gmw-other', id: cc(77) };
  assert.equal(held(base(15, { feedback: [asked(2), { ...other, state: 'declined', carried_out: null, reason_code: 'wrong_person' }] })), 'declined_person');
  assert.equal(held(base(15, { feedback: [asked(2), { ...other, carried_out: 'message', decided_at: ago(3) }] })), 'snoozed', 'another ask he carried out since keeps its pause');
  const missing = base(); missing.coverage = [];
  assert.equal(held(missing), 'follow_up_mail_unread');
  const short = base(); short.coverage.find(c => c.source === 'drafts').complete = false;
  assert.equal(held(short), 'follow_up_mail_unread', 'a reply nobody read is not silence');
});

test('Control Center must serve follow-ups, the network and what became of his mail', () => {
  for (const f of ['follow_up', 'network_routes']) assert.deepEqual(run(base(), { capabilities: { ...CAPS, features: { ...FEATURES, [f]: false } } }), { rows: [], held: [] }, f);
  assert.deepEqual(run(base(), { capabilities: { ...CAPS, schema_versions: ['1.9.0'] } }), { rows: [], held: [] });
  assert.deepEqual(run(base(), { capabilities: { ...CAPS, features: { ...FEATURES, mail_outcomes: false } } }).held, ['follow_up_mail_unread']);
  for (const over of [{ job: 'booked' }, { mailbox: 'jonny' }, { proposal_id: 'gmw-not-a-uuid' }, { sent_at: null }]) assert.deepEqual(run(base(15, { draft: over })), { rows: [], held: [] }, JSON.stringify(over));
});

test('one for each note, ever, and never a follow-up to a follow-up', () => {
  const own = silentId(cc(2)), mine = over => asked(9, { proposal_id: own, subject_ref: `contact:${id(2)}`, carried_out: null, ...over });
  const second = (ask, drafts = []) => run(base(15, { feedback: [asked(2), mine(ask)], drafts: [note(2, 15), ...drafts] }));
  assert.deepEqual(second({ state: 'approved' }).held, ['follow_up_already']);
  assert.deepEqual(second({ state: 'declined', reason_code: 'other' }).held, ['follow_up_already']);
  const draft = { ...note(2, 1), proposal_id: cc(9), sent_at: null };
  for (const r of [second({ state: 'pending' }), second({ state: 'pending' }, [draft])]) assert.deepEqual(r.rows.map(x => x.proposal.proposal_id), [own], 'while it waits for his press it is the same proposal');
  assert.deepEqual(second({ state: 'pending' }, [{ ...draft, sent_at: ago(1) }]).held, ['follow_up_written_since']);
  assert.deepEqual(run(base(15, { drafts: [note(2, 15), { ...note(2, 4), proposal_id: cc(8), mailbox: 'jonny', job: 'guests' }] })).held, ['follow_up_written_since'], 'any other note since is the one they get');
  for (const prefix of ['gmz-', 'gmy-']) assert.deepEqual(run(base(15, { ask: { proposal_id: `${prefix}${'a'.repeat(32)}` } })).held, ['follow_up_already'], prefix);
});

test("it is written only from something newer than the note, never from a model's summary", () => {
  assert.deepEqual(run(base(15, { research: [search(2, [page(2, { published: '2026-12-01' })])] })).held, ['follow_up_nothing_new']);
  const answer = { ...search(2), kind: 'question', answer: 'Harborline 2 will give every team its own AI plan by March.', evidence: [{ title: '', url: page(2).url, snippet: '', published: null }] };
  assert.deepEqual(run(base(15, { research: [answer] })).held, ['follow_up_nothing_new']);
  // Their own post since the note is enough where facts are not taken, and waits for a page where they are.
  const post = base(15, { research: [], who: { facts: [{ kind: 'post', text: 'Most AI pilots stall in procurement.', source_url: 'https://posts.example.test/2', observed_at: ago(2) }] } });
  assert.match(actionOf(run(post).rows[0].proposal).body, /I read your post: "Most AI pilots stall in procurement\."/);
  assert.deepEqual(run(post, { factsOn: true }).held, ['fact_no_page']);
});

test('its words never say a link was opened, that anything was tracked, or that no answer came', () => {
  const say = line => silentWordsHold({ subject: 'One more thing', body: `Hi Avery,\n\n${line}\n\nWould you be open to a quick call?\n\nCheers,\nKrish` });
  assert.equal(say('One new thing on AI.'), null);
  for (const line of ['I saw you opened my note.', 'I noticed you had a look at it.', 'You clicked on the page.', "I haven't heard back from you.", 'I have had no reply.', 'My tracking shows nothing.']) assert.equal(say(line), 'follow_up_says_tracking', line);
  assert.equal(say('Is this still a live question for you?'), 'follow_up_words', 'one ask');
  assert.equal(silentWordsHold(actionOf(run(base()).rows[0].proposal)), null);
  // A page's own sentence that would read that way is held, never reworded.
  const awkward = search(2, [page(2, { snippet: 'Harborline 2 opened the email of every team to its new AI plan.' })]);
  assert.deepEqual(run(base(15, { research: [awkward] })).held, ['follow_up_says_tracking']);
});

test('two a run at most, the oldest first, both on his list, and the holds are counts with no name', async () => {
  const people = [2, 3, 4], context = contextOf({ network: people.map(n => person(n, 'Chief Executive Officer')), drafts: people.map(n => note(n, 14 + n)), feedback: people.map(n => asked(n)), research: people.map(n => search(n)) });
  const { report } = await dispatchOnce({ context });
  assert.equal(SILENT_PER_RUN, 2);
  assert.deepEqual(followUps(report).map(p => p.subject_ref).sort(), [`contact:${id(3)}`, `contact:${id(4)}`]);
  assert.deepEqual(report.holds.find(h => h.reason === 'follow_up_run_cap'), { reason: 'follow_up_run_cap', detail: '1 follow-up not written: run cap.' });
  assert.deepEqual(silentHolds(['snoozed', 'snoozed']), [{ reason: 'follow_up_snoozed', detail: '2 follow-ups not written: snoozed.' }]);
});
