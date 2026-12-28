import { test } from 'node:test';
import assert from 'node:assert/strict';
import { takesFacts, pageQuotes, factProblem, factsHold, holdsPrivate, linkProblem, pageDay, wholeSentences, FACTS_VERSION } from '../src/stages/facts.mjs';
import { REPORT_SCHEMA, buildReport } from '../src/dispatch.mjs';
import { readLine } from '../src/stages/openings.mjs';
import { signalRows } from '../src/stages/signals.mjs';
import { pilotRows } from '../src/stages/pilots.mjs';
import { krishInviteRow, krishPitchRow } from '../src/stages/pitches.mjs';
import { violations } from './support/engine-protocol-service.mjs';
import { canon } from './support/section12.mjs';
import { dispatchOnce, contextOf, person, page, search, id, actionOf, ago, NOW, FACTS_ON, LIVE, POLICY, EARLIER_SCHEMA, VERSIONS } from './support/outreach-day.mjs';

// The page behind each public fact (Ruling, Krish, 2026-12-28). Synthetic only.
const who = { id: id(1), name: 'Avery Example1', company: 'Harborline 1' };
const read = (evidence, over = {}) => pageQuotes({ ...who, research: [search(1, evidence, over)], at: NOW });
const QUOTE = 'Harborline 1 will give every team its own AI plan by March, said Avery Example1.';
const chair = person(1, 'Chapter Chair, YPO Gold', { who: 'Avery Example1 chairs a leadership chapter.' });
const sends = report => report.proposals.filter(p => p.wall === 'send');

test('facts go out only where the switch is on and Control Center says so, at 1.64.0, and the report schema copied here has the field', () => {
  const caps = { features: { proposal_facts: true }, schema_versions: ['1.62.0', FACTS_VERSION] };
  assert.equal(takesFacts(caps, REPORT_SCHEMA, true), true);
  for (const off of [false, undefined, null, 1, 'true']) assert.equal(takesFacts(caps, REPORT_SCHEMA, off), false, "Control Center's word alone switches nothing on");
  assert.equal(takesFacts({ ...caps, features: {} }, REPORT_SCHEMA, true), false);
  assert.equal(takesFacts({ ...caps, schema_versions: ['1.62.0'] }, REPORT_SCHEMA, true), false);
  assert.equal(takesFacts(caps, EARLIER_SCHEMA, true), false);
  assert.equal(takesFacts(undefined, undefined, true), false);
});

test('a quote is one whole sentence of the stored page, letter for letter, that names them, with the page and its day', () => {
  assert.deepEqual(read([page(1)]), [{ claim: QUOTE, url: page(1).url, quote: QUOTE, date: '2026-12-20' }]);
  assert.ok(page(1).snippet.includes(QUOTE));
  // The first sentence names nobody and the last is cut off by the desk's 600 characters: neither is ever quoted.
  assert.deepEqual(read([page(1, { snippet: 'The trade press met this week. Avery Example1 told the room that every plan at Harborline 1 will be wr' })]), []);
  assert.deepEqual(wholeSentences('Dr. Avery Example1 spoke for U.S. firms at 9 a.m. today. More foll'), ['Dr. Avery Example1 spoke for U.S. firms at 9 a.m. today.']);
  // The newest page comes first.
  assert.deepEqual(read([page(1), page(1, { url: 'https://news.example.org/later', published: '2026-12-22' })]).map(f => f.date), ['2026-12-22', '2026-12-20']);
});

test('nothing but a search result with a day, on a page anybody can read, is ever quoted', () => {
  const none = (evidence, over, why) => assert.deepEqual(read(evidence, over), [], why);
  none([page(1)], { kind: 'question', answer: QUOTE }, "a desk answer is a model's summary");
  none([page(1)], { kind: 'company_read' }, 'a company site read has no published day');
  none([page(1)], { status: 'failed' }, 'not answered');
  none([page(1)], { subject_ref: `contact:${id(2)}` }, 'about somebody else');
  none([page(1, { published: null })], {}, 'no day');
  none([page(1, { published: '2026-12-29' })], {}, 'a day to come');
  none([page(1, { published: '2026-02-31' })], {}, 'no real day');
  for (const url of ['https://www.linkedin.com/posts/a', 'https://x.com/a/status/1', 'http://news.example.org/a', 'https://user:pw@news.example.org/a', 'https://wa.me/1', 'https://news.example.org/?email=a', 'https://news.example.org/a@b.test']) none([page(1, { url })], {}, url);
  none([page(1, { title: 'Another firm', snippet: 'Another firm will give every team its own AI plan by March, said its chief executive.' })], {}, 'the page names neither them nor their company');
  none([page(1, { snippet: 'Avery Example1 of Harborline 1 is back at work after surgery and will lead the plan.' })], {}, 'their health');
  none([page(1, { snippet: 'Call Avery Example1 at Harborline 1 on 020 7946 0999 to hear about the AI plan.' })], {}, 'a number to call');
  none([page(1, { snippet: 'Avery Example1 said "every team at Harborline 1 will have its own AI plan" by March.' })], {}, 'a quotation inside a quotation');
});

test("each of Control Center's rules on a fact is read here first, since one bad fact refuses the whole report", () => {
  const good = { claim: QUOTE, url: 'https://news.example.org/a', quote: QUOTE, date: '2026-12-20' };
  assert.equal(factProblem(good, NOW), null);
  for (const [change, code] of [[{ quote: 'Too short.' }, 'no_quote'], [{ quote: 'a'.repeat(401) }, 'no_quote'], [{ claim: '' }, 'claim'], [{ claim: 'a'.repeat(241) }, 'claim'], [{ url: 'https://instagram.com/a' }, 'social_site'], [{ url: 'ftp://a' }, 'no_link'], [{ date: '2027-01-02' }, 'no_date'], [{ date: '20 December' }, 'no_date'], [{ claim: 'Write to a@b.test about the plan.' }, 'private_details'], [{ extra: 1 }, 'shape']])
    assert.equal(factProblem({ ...good, ...change }, NOW), code, JSON.stringify(change).slice(0, 60));
  assert.equal(pageDay('2026-12-20T23:00:00Z', NOW), '2026-12-20');
  assert.equal(pageDay('Published 2026-12-20', NOW), null);
  assert.equal(linkProblem('https://news.example.org/2026/12/20/12345678901'), null, 'a number in a page address is not a number to call');
  for (const s of ['12 Example Street', 'SW1A 1AA', 'P.O. Box 9', 'She was diagnosed in May', 'a(at)b.test']) assert.equal(holdsPrivate(s), true, s);
  assert.equal(holdsPrivate(QUOTE), false);
});

test("with this engine's switch off a report is what it was, though Control Center says it takes facts: no facts, no new version, the same words", async () => {
  const context = () => contextOf({ amplifiers: [chair], research: [search(1)] });
  const { result, report } = await dispatchOnce({ context: context() });
  assert.equal(result.status, 'succeeded');
  assert.deepEqual(violations(REPORT_SCHEMA, report), []);
  assert.equal(report.schema_version, '1.9.0');
  assert.match(actionOf(sends(report)[0]).body, /\n\nRead that you chair a leadership chapter\.\n\n/);
  assert.equal(JSON.stringify(report).includes('"facts"'), false);
  assert.equal(POLICY.proposal_facts.on, false, 'off until the search that finds the pages exists');
  const live = await dispatchOnce({ context: context(), ...LIVE });
  assert.deepEqual(live.report.proposals, report.proposals);
  assert.deepEqual([live.report.schema_version, live.report.holds.some(h => /^fact_/.test(h.reason))], ['1.9.0', false]);
  // The switch on, with the schema copied here still an earlier one, changes nothing either.
  const early = await dispatchOnce({ context: context(), ...FACTS_ON, reportSchema: EARLIER_SCHEMA });
  assert.deepEqual(early.report.proposals, report.proposals);
});

test('where facts are taken, the message says the page\'s own sentence and carries its page, quote and day, at 1.64.0', async () => {
  const { report } = await dispatchOnce({ context: contextOf({ amplifiers: [chair], research: [search(1)] }), ...FACTS_ON });
  assert.deepEqual(violations(REPORT_SCHEMA, report), []);
  assert.equal(report.schema_version, FACTS_VERSION);
  const [p] = sends(report);
  assert.deepEqual(p.facts, [{ claim: QUOTE, url: page(1).url, quote: QUOTE, date: '2026-12-20' }]);
  // The email tells what the page says and quotes nobody: the copied words are in `facts`, for Control Center's check.
  assert.match(actionOf(p).body, /\n\nI read that Harborline 1 will give every team its own AI plan by March\.\n\n/);
  assert.equal(/["“”]/.test(actionOf(p).body), false);
  assert.equal(p.card.why[0], `A public page says: "${QUOTE}"`);
});

test('where no page says it, the fact leaves the message and nothing stands in for it', async () => {
  const { report } = await dispatchOnce({ context: contextOf({ amplifiers: [chair], research: [search(1, [page(1, { published: null })])] }), ...FACTS_ON });
  const [p] = sends(report);
  assert.equal('facts' in p, false);
  assert.equal(/Read that|I read/.test(actionOf(p).body), false);
  assert.equal(report.schema_version, '1.9.0', 'the version rises only for a report that carries facts');
});

test('a reply to a public comment rests on a site nobody can read, so it waits, counted, with no name', async () => {
  const engagers = { request_id: 'engagers:x', kind: 'post_engagers', status: 'answered', requested_at: ago(1), answered_at: ago(1), evidence: [{ url: 'https://www.linkedin.com/posts/synthetic-post-1', snippet: 'Worried about what this means for my team and our managers.', published: ago(2), person: { handle: 'someone-a', name: 'Sam Sample', headline: 'Chief Executive Officer at Tidewater', contact_id: id(5) } }] };
  const context = contextOf({ research: [engagers], routes: { [id(5)]: { email: 'verified', in_network: true } } });
  assert.equal(signalRows({ context, research: [engagers], weekGoals: [], canon, files: canon.files, at: NOW }).rows.length, 1);
  assert.equal(sends((await dispatchOnce({ context })).report).length, 1, 'as today where facts are not taken');
  const on = (await dispatchOnce({ context, ...FACTS_ON })).report;
  assert.equal(sends(on).length, 0);
  assert.match(on.holds.find(h => h.reason === 'fact_no_page').detail, /^1 message not written: it rests on a public fact/);
  assert.equal(/Sam|Tidewater/.test(JSON.stringify(on.holds)), false);
});

test('a warm buyer whose reason has no page waits, and no paid question is asked about it', () => {
  const buyer = person(3, 'Chief Executive Officer', { headline: 'Media company chief executive', current_company: 'Harborline Media', network_tier: '1_reciprocated' });
  const context = contextOf({ network: [buyer], records: { advisory: [{ id: id(700), contact_id: id(3), state: 'listed', ask_kind: 'buyer', person: buyer }] } });
  const buyerCanon = { ...canon, buyer: { titles: ['Chief Executive Officer', 'CEO'], ...(canon.buyer ?? {}) } };
  const args = { context, canon: buyerCanon, at: NOW, files: canon.files, required: true };
  const today = pilotRows({ ...args, research: [] }), on = pilotRows({ ...args, research: [], quotes: () => [] });
  if (today.held.includes('no_trigger')) assert.deepEqual([today.research.length, on.held, on.research.length], [1, ['fact_no_page'], 0]);
  else assert.fail(`the fixture no longer reaches the trigger: ${today.held}`);
});

test('his own invite and pitch say nothing public about the guest or the show without a page', () => {
  const g = { contact_id: id(4), invite_show: 'makeyourmindup', name: 'Avery Example4', one_liner: 'Avery Example4 leads AI strategy for a news group.', why_fit: 'She argues that every newsroom needs its own model.', evidence: [{ label: 'Why every newsroom needs a model', url: 'https://news.example.org/4' }] };
  const args = { g, standard: 'take', canon, contact: null, routes: { [id(4)]: { email: 'verified' } }, serves: null, files: canon.files, at: NOW };
  const body = p => actionOf(p.proposal).body, fresh = () => ({ ideas: new Set() });
  assert.match(body(krishInviteRow({ ...args, used: fresh() })), /newsroom/i);
  assert.equal(/newsroom|news group/i.test(body(krishInviteRow({ ...args, used: fresh(), read: null }))), false);
  const f = { claim: QUOTE, url: page(1).url, quote: QUOTE, date: '2026-12-20' }, cited = krishInviteRow({ ...args, used: fresh(), read: f, company: 'Harborline 1' });
  assert.deepEqual([body(cited).includes('I read that Harborline 1 will give every team its own AI plan by March.'), cited.proposal.facts], [true, [f]]);
  const t = { id: id(80), type: 'podcast', title: 'The Example Show', booking_contact_id: id(4), audience: 'finance chiefs in Leeds', angle: 'Its last season was about newsroom cuts.' };
  const pitch = { t, kind: 'podcast', canon, contact: null, routes: {}, serves: null, files: canon.files, at: NOW };
  assert.match(body(krishPitchRow(pitch)), /finance chiefs in Leeds/);
  assert.equal(/finance chiefs|newsroom/.test(body(krishPitchRow({ ...pitch, sourced: true }))), false);
});

test('what a page says is told in his own voice, or not at all', () => {
  const say = (quote, who = { name: 'Avery Example1', company: 'Harborline Ltd' }) => readLine({ quote }, who);
  assert.equal(say('Every team at Harborline will have its own AI plan by March, said Avery Example1.'), 'I read that every team at Harborline will have its own AI plan by March.');
  assert.equal(say('Harborline will hire a head of AI, according to its chief executive.'), 'I read that Harborline will hire a head of AI.');
  assert.equal(say('The firm Harborline bought a data company in May, Avery Example1 said.'), 'I read that the firm Harborline bought a data company in May.');
  for (const s of ['Avery Example1 will lead the AI plan at Harborline.', 'We will give every team at Harborline an AI plan.', 'The plan gives our teams at Harborline their own AI tools.', 'Will Harborline give every team an AI plan?', 'Teams at Harborline will have their own AI plan.', 'Harborline said.']) assert.equal(say(s), null, s);
});

test('the last look holds a fact whose quote is not in the stored page letter for letter, or a quoted line with no page', () => {
  const f = { claim: QUOTE, url: page(1).url, quote: QUOTE, date: '2026-12-20' }, research = [search(1)];
  const p = (over = {}, body = `Hi Avery,\n\nI read this about your work: "${QUOTE}"`) => ({ wall: 'send', exact_payload: JSON.stringify({ version: 2, body }), facts: [f], ...over });
  assert.equal(factsHold(p(), { research, at: NOW }), null);
  const near = QUOTE.replace('every team', 'each team');
  assert.equal(factsHold(p({ facts: [{ ...f, quote: near, claim: near }] }), { research, at: NOW }), 'quote_not_there');
  assert.equal(factsHold(p({ facts: [{ ...f, date: '2026-12-19' }] }), { research, at: NOW }), 'quote_not_there');
  assert.equal(factsHold(p(), { research: [], at: NOW }), 'quote_not_there');
  assert.equal(factsHold(p({ facts: undefined }), { research, at: NOW }), 'quote_without_page');
  assert.equal(factsHold(p({ facts: undefined }, 'Hi Avery,\n\nI read that Harborline 1 has a plan.'), { research, at: NOW }), 'quote_without_page');
  assert.equal(factsHold(p({ wall: 'strategy' }), { research, at: NOW }), 'shape');
  assert.equal(factsHold(p({}, 'Hi Avery,\n\nI read this about your work: "Something else was said."'), { research, at: NOW }), 'quote_without_page');
});

test('a report with facts is refused here when the schema copied here does not take them', () => {
  const p = { proposal_id: 'gmw-x', facts: [] };
  assert.throws(() => buildReport({ run_id: 'r', mode: 'live', observed_at: NOW, source: {}, status: 'ready', objectives: [], activity: [], proposals: [p], holds: [] }), /report_invalid/);
});
