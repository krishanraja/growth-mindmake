import { seal, DAY } from '../guards.mjs';
import { lessons, refusedBy, actionFor, rowProposal, servesOf, seniorityOf, cleanName, firstName, hasFullName, fitTitleWithin, knownWords, lastContact, companyAsWritten, sourceLinks, angleLines, wholeRole, titleCase, cutClean, BECAUSE_MAX, CARD_WHO_MAX, CARD_LINE_MAX, TITLE_MAX } from './rows.mjs';
import { briefTakers } from './compliance.mjs';
import { companySites } from './company.mjs';
import { coldCandidates, specificFacts, factLine, factCardLine, asksIn, COLD_WORDS_MAX, COLD_ASK, FOLLOW_UP_UNTIL_DAYS, FOLLOW_UP_LINE, FOLLOW_UP_SUBJECT, MENTIONS_OPEN, FOLLOW_PREFIX } from './cold.mjs';
import { quoteReader } from './facts.mjs';
import { quoteReason, readLine } from './openings.mjs';
import { withoutOwnPause } from './own-ids.mjs';
import { jonnyOpen } from './pilots.mjs';
import { wordsIn } from './morning.mjs';

/**
 * One follow-up to somebody who has not answered (Ruling, Krish, 2026-12-28;
 * protocol 1.37.0, `features.follow_up`).
 *
 * For somebody in his own network, 14 to 28 days after he sent them a note
 * from his morning drafts, with no reply, no request to stop and no bounce,
 * this engine may propose one short follow-up from his own box. One for each
 * note, ever, and never a follow-up to a follow-up.
 *
 * It is written only when there is something new to say since the note was
 * sent: a sentence copied from a public page about them, or, where Control
 * Center does not take facts, a post of their own or their company's own site.
 * It says that and asks once. It never says a
 * link was opened, or that nothing came back: Control Center refuses such
 * words, and looks in his mailbox itself before it drafts anything.
 *
 * Every hold the other rows keep is kept here: an answer of his on the
 * person, an open deal, a pitch of Jonny's, an address that is not good, a
 * person he skipped. Only the 30 day pause that his own note started is not
 * counted against the follow-up to that same note. Somebody outside his
 * network is the cold lane's alone (src/stages/cold.mjs), with its own gate.
 *
 * It asks the research desk for nothing. Pure: no model, no network.
 */

export const NOTE_FOLLOW_UP_VERSION = '1.37.0';
/** A follow-up is proposed from this many days after the note, until FOLLOW_UP_UNTIL_DAYS, the one limit for both kinds (src/stages/cold.mjs). */
export const SILENT_FROM_DAYS = 14;
/** Follow-ups a run, inside the row's own cap. */
export const SILENT_PER_RUN = 2;
export const SILENT_PREFIX = 'gmz-';
/** Above any other row's score, so it is seen before somebody new: its days are few. */
const SCORE = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const list = v => (Array.isArray(v) ? v : []);
const lc = v => (typeof v === 'string' && v ? v.toLowerCase() : null);
const time = v => { const t = Date.parse(v ?? ''); return Number.isFinite(t) ? t : null; };
/** Control Center's own test for words that say an open was seen (its api/_followUp.ts, saysOpened). */
const SAYS_OPENED = /\b(saw|noticed|see|seen)\b[^.!?\n]{0,40}\b(opened|had a look|looked at|viewed|clicked|read)\b|\byou\b[^.!?\n]{0,20}\b(opened|viewed|clicked on)\b/i;
/** Words that say no answer came, or that anything was tracked. */
const SAYS_SILENT = /(?:\b(?:not|never|no)|n['’]t) (?:heard|hear|reply|replied|response|responded|answer|answered)\b|\bno (?:reply|response|answer)\b|\btrack(?:ed|ing)\b/i;

/** Whether Control Center takes a follow-up from his box. Pure. */
export const takesFollowUp = capabilities => capabilities?.features?.follow_up === true && list(capabilities?.schema_versions).includes(NOTE_FOLLOW_UP_VERSION);
/** One id for each note, so there is only ever one follow-up to it. Pure. */
export const silentId = follows => `${SILENT_PREFIX}${seal({ follows }).slice(0, 32)}`;
export const isSilentId = id => typeof id === 'string' && id.startsWith(SILENT_PREFIX);
/** The sentences every follow-up says the same, by design (rows.mjs sharedBodies). */
export const SILENT_FIXED = Object.freeze([FOLLOW_UP_LINE, COLD_ASK]);

/** Why a follow-up's words may not go, or null. Pure. */
export function silentWordsHold(action) {
  const words = `${action?.subject ?? ''}\n${action?.body ?? ''}`;
  if (MENTIONS_OPEN.test(words) || SAYS_OPENED.test(words) || SAYS_SILENT.test(words)) return 'follow_up_says_tracking';
  return wordsIn(action?.body ?? '') >= COLD_WORDS_MAX || asksIn(action?.body ?? '').length !== 1 ? 'follow_up_words' : null;
}

/** The person's own row as Control Center serves it, first of the network, the quiet ties and the amplifiers. Pure. */
const rowOf = (context, id) => [context?.quiet_ties, context?.network, context?.amplifier_candidates].flatMap(list).find(r => lc(r?.contact_id) === id) ?? null;

/**
 * This run's follow-ups: `{ rows, held }`, `rows` as `{ score, proposal }`
 * entries for rankRows, the oldest note first, and `held` one code a note.
 * `taken` is everyone another row writes to this run; `factsOn` whether a
 * public fact needs its page and goes out with it (src/stages/facts.mjs).
 */
export function silentRows({ context, capabilities, canon, research = [], at, files = [], titleMax = TITLE_MAX, weekGoals = [], taken = new Set(), factsOn = false }) {
  const rows = [], held = [], now = time(at), all = list(context?.records?.drafts);
  if (!takesFollowUp(capabilities) || capabilities?.features?.network_routes !== true || now === null) return { rows, held };
  const due = all.filter(d => d?.job === 'morning' && d.mailbox === 'krish' && UUID.test(d.contact_id ?? '') && UUID.test(d.proposal_id ?? '') && time(d.sent_at) !== null
    && now - time(d.sent_at) >= SILENT_FROM_DAYS * DAY && now - time(d.sent_at) <= FOLLOW_UP_UNTIL_DAYS * DAY)
    .sort((a, b) => time(a.sent_at) - time(b.sent_at) || a.proposal_id.localeCompare(b.proposal_id));
  if (!due.length) return { rows, held };
  // What became of his mail must be served and whole: a reply nobody read is not silence.
  const line = list(context?.coverage).find(c => c?.source === 'drafts');
  if (capabilities.features.mail_outcomes !== true || line?.available !== true || line.complete !== true) return { rows, held: due.map(() => 'follow_up_mail_unread') };
  const feedback = list(context?.feedback), asked = new Map(feedback.filter(f => typeof f?.id === 'string').map(f => [f.id, f]));
  const people = new Map(coldCandidates({ context, research }).map(c => [c.id, c])), sites = companySites(context);
  const routes = Object.fromEntries(Object.entries(context?.routes ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const deals = new Set(list(context?.records?.deals).map(d => lc(d?.contact_id)).filter(Boolean));
  const jonny = jonnyOpen(context), busy = new Set([...taken].map(lc)), takers = briefTakers(context);
  const quotes = quoteReader({ research, at });
  for (const d of due) {
    const id = lc(d.contact_id), sent = time(d.sent_at), note = asked.get(d.proposal_id), own = silentId(d.proposal_id);
    const hold = code => held.push(code);
    // The reply ledger can have an answer before the older mailbox sweep sets replied_at.
    if (['replied_at', 'booked_at', 'opted_out_at', 'bounced_at', 'binned_at', 'reply_class',
      'reply_class_at', 'last_reply_at', 'come_back_after', 'away_until', 'left_company_at'].some(k => d[k] != null)) { hold('follow_up_answered'); continue; }
    if (routes[id]?.in_network !== true) { hold('follow_up_outside_network'); continue; }
    if (!['verified', 'unchecked'].includes(routes[id].email)) { hold('follow_up_no_address'); continue; }
    // Which of its own proposals the note was: unknown, or itself a follow-up, and there is no second one.
    if (typeof note?.proposal_id !== 'string') { hold('follow_up_note_unknown'); continue; }
    if (isSilentId(note.proposal_id) || note.proposal_id.startsWith(FOLLOW_PREFIX)) { hold('follow_up_already'); continue; }
    const before = feedback.find(f => f?.proposal_id === own);
    if (before && before.state !== 'pending') { hold('follow_up_already'); continue; }
    // Any other note to them since, sent or waiting, from either box, is the one they get. This follow-up's own unsent draft is not another.
    if (all.some(x => x !== d && lc(x?.contact_id) === id && x.binned_at == null && (time(x.sent_at) ?? time(x.created_at) ?? now) >= sent && !(before && x.proposal_id === before.id && x.sent_at == null))) { hold('follow_up_written_since'); continue; }
    if (deals.has(id)) { hold('follow_up_open_deal'); continue; }
    if (jonny.has(id) || busy.has(id)) { hold('follow_up_on_another_row'); continue; }
    const person = rowOf(context, id), c = people.get(id), name = cleanName(person?.contacts?.full_name ?? '');
    if (!person || !c || !hasFullName(name)) { hold('follow_up_person_not_served'); continue; }
    if (['do_not_contact', 'closed'].includes(person.contacts?.status)) { hold('follow_up_not_to_be_contacted'); continue; }
    // They have been in touch since, by a call or another thread.
    if ((lastContact(person) ?? 0) > sent + 2 * DAY) { hold('follow_up_in_touch'); continue; }
    // The note's own 30 day pause is not a reason against its follow-up; every other answer of his is.
    const L = lessons(withoutOwnPause(feedback, d), at, all, takers);
    const refused = refusedBy(L, { subject: `contact:${id}`, row: 'network', kind: null, sector: null, topic: null, band: 'unknown' }, at);
    if (refused) { hold(refused); continue; }
    // Something new since the note, or nothing is written. The first of them, so the words stay the same from run to run.
    const company = companyAsWritten(person.current_company ?? person.contacts?.company ?? '', [person.who, person.hook, person.why_them]);
    // A desk answer is a model's summary, so it is never what a follow-up rests on.
    const known = specificFacts(c, { research, sites, at }).filter(f => f.kind !== 'research' && f.at !== null && f.at > sent).sort((a, b) => a.at - b.at);
    const read = quotes({ id, name, company }).filter(q => Date.parse(q.date) > sent && readLine(q, { name, company })).at(-1) ?? null;
    if (!read && (factsOn || !known.length)) { hold(known.length ? 'fact_no_page' : 'follow_up_nothing_new'); continue; }
    if (rows.length >= SILENT_PER_RUN) { hold('follow_up_run_cap'); continue; }
    const fact = known[0], url = read?.url ?? fact.url, label = read ? 'A public page about them' : fact.label;
    const said = read ? readLine(read, { name, company }) : factLine(fact);
    const words = actionFor('email', d.contact_id, name, { subject: FOLLOW_UP_SUBJECT, lines: [FOLLOW_UP_LINE, said, COLD_ASK] });
    const action = { ...words, mailbox: 'krish', form: null, kind: 'follow_up', follows: d.proposal_id };
    const bad = silentWordsHold(action);
    if (bad) { hold(bad); continue; }
    const role = titleCase(cleanName(person.current_title ?? person.contacts?.title ?? '')), serves = servesOf('network', weekGoals);
    const who = cutClean(`${name}${role ? `, ${role}` : ''}${company && !role.toLowerCase().includes(company.toLowerCase()) ? `, ${company}` : ''}.`, CARD_WHO_MAX);
    const since = Math.floor((now - sent) / DAY), reason = read ? quoteReason(read) : factCardLine(fact);
    const once = `You wrote to them ${since} days ago, and no answer is on record. This is the one follow-up.`;
    const angles = canon ? angleLines({ ask: 'cited', kind: null, name, c: person, company, canon }) : [];
    const card = {
      who, known: knownWords(person) || 'They are in your own network.', why: [cutClean(reason, CARD_LINE_MAX)],
      gain: ['One reply could turn into a first meeting.', ...(serves ? [cutClean(`It serves this week's goal: ${serves.replace(/[.!?]+$/, '')}.`, CARD_LINE_MAX)] : [])],
      angles, sources: sourceLinks({ research, id, domain: person.contacts?.company_domain, company, extra: [{ label, url }] }),
    };
    const proposal = rowProposal({
      row: 'network', ask: 'follow_up', contactId: d.contact_id, name, at, files,
      title: fitTitleWithin(titleMax, `Follow up with ${name}`, `Follow up with ${firstName(name)}`),
      why: `${once} ${reason} Control Center looks in your mailbox for an answer before it drafts this, and you send it.`,
      because: `${wholeRole(role, company, BECAUSE_MAX - 26)} No answer in ${since} days.`.trim(),
      brief: [who, reason, once], card, action,
      reach: { value: null, band: 'unknown', basis: 'a relationship, not an audience', source_url: null, as_of: null }, kind: null,
      features: { sector: null, topic: null, seniority: seniorityOf(role) }, serves,
      evidence: [{ label: label.slice(0, 500), url }], facts: factsOn ? [read] : null,
    });
    rows.push({ score: SCORE + since, proposal: { ...proposal, proposal_id: own } });
  }
  return { rows, held };
}

/** The holds this lane adds to a report, by reason with counts, never a name. Pure. */
export function silentHolds(held) {
  const by = new Map();
  for (const h of held) by.set(h, (by.get(h) ?? 0) + 1);
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([reason, n]) => ({ reason: reason.startsWith('follow_up_') ? reason : `follow_up_${reason}`, detail: `${n} follow-up${n === 1 ? '' : 's'} not written: ${reason.replace(/^follow_up_/, '').replace(/_/g, ' ')}.` }));
}
