/**
 * Lane A: Krish's personal asks (GET-GOING 1.11; Mindmake M1 of the plan
 * Krish approved on 8 December 2026). Up to fifteen notes in his own voice,
 * each asking for a paid first session on one AI call, drafted into his own
 * Gmail in a lane that does not expire, each followed to an outcome.
 *
 * What this module owns, and only this:
 *   - The batch's shape and its checks. The batch itself (the recipients, the
 *     notes and the approved offer lines: the deliverable and the credit
 *     rule, never a price) is private. It never enters this public repository: it
 *     comes from Control Center's context (`lane_a`, served behind
 *     features.lane_a) or, in a session on his own computer, from the ignored
 *     runtime/lane-a/asks.json. Nothing here logs or reports a word of it.
 *   - An opaque ask_ref per note, `ask_` and 16 hex characters, sealed from
 *     the batch and the Control Center contact id. It names nobody: it is the
 *     key a Stripe payment link carries in its metadata, and the only thing
 *     that may travel in a link.
 *   - Reply-only until the M2 phase-2 rulings merge. A note carries no link
 *     at all while TALK_LINK_ON is false or the offer is not ruled; once both
 *     hold, the one link it may carry is mindmake.co/?talk=1&from=ask&a=<ref>,
 *     exactly. Anything else is held, never rewritten.
 *   - The proposals: one send a note (his box, never Jonny's), and one
 *     batch approval with its send window, which lists each note's digest.
 *     Each note still passes every wall a morning email passes in the
 *     dispatch (the same words, a broken sentence, an untraced claim, the
 *     voice check), and his own press in Gmail sends each one.
 *   - The outcomes, counts only: drafted, sent, replied, session agreed,
 *     paid (by ask_ref, only where Control Center serves revenue by ref), and
 *     the seven-day test from the plan.
 *
 * Volumes come only from a week spec he signed (`asks` in growth-week/1,
 * bounded by config/policy.json): never from urgency, never a default.
 * Pure: no reads, no writes, no clock of its own.
 */
import { ownId } from './own-ids.mjs';
import { DAY, seal } from '../guards.mjs';
import { mailOutcomes } from './rows.mjs';
import { briefTakers } from './compliance.mjs';

export const ASK_LANE = 'lane_a';
/** At most this many asks in a batch (the plan's fifteen). The signed spec may set fewer, never more. */
export const ASKS_MAX = 15;
/** The lane runs at most this many days from the Monday of the spec that turns it on. */
export const ASK_LANE_DAYS = 14;
/** An amount of money. A note never carries one: price stays out until the buyer raises it (Rulings, Krish, 2026-12-17 and 2026-12-30). */
export const ASK_PRICE = /[$£€]\s?\d|\b\d[\d,.]*\s?(?:usd|gbp|eur|dollars?|pounds?|euros?)\b/i;
/** A send window is at most this long: the pass bar is fifteen sent within three days of his approval. */
export const ASK_WINDOW_MAX_DAYS = 3;
/**
 * The switch for the Talk link, which opens the note on the homepage (the /talk page retired on 17 December 2026). Off: every note asks only for a reply. It
 * turns on only in the change that merges the M2 phase-2 rulings, and even
 * then a note links only while the offer read says it is ruled (talkLinkOn).
 */
export const TALK_LINK_ON = false;
export const TALK_URL = 'https://mindmake.co/?talk=1';
// Not `gma-`: that prefix already names campaign exact-email proposals and dispatch attempt ids (src/dispatch.mjs, src/cli.mjs).
export const ASK_PREFIX = 'gmq-';
export const ASK_BATCH_PREFIX = 'gmab-';
/** Past clients from the proof records first, then the drafted network list. */
export const ASK_ORDER = Object.freeze(['past_client', 'network']);
export const ASK_REF = /^ask_[0-9a-f]{16}$/;
/** Where a session on his own computer keeps a private batch. Ignored by git (runtime/). */
export const ASKS_PATH = 'runtime/lane-a/asks.json';
/** The objective the asks serve: a paid first session is the first paid proof. */
export const ASK_OBJECTIVE = 'paid_proofs';
/**
 * The protocol minor at which Control Center takes a Lane A action's own
 * fields (`lane`, `ask_ref`, `send_window`) and the batch approval. The lane
 * runs only where it is served at this version and features.lane_a is on
 * (takesAsks). Control Center was at 1.59.0 on 8 December 2026; if it ships
 * the lane under another minor, this one line changes.
 */
export const LANE_A_VERSION = '1.60.0';

/** Whether Control Center takes Lane A: features.lane_a at LANE_A_VERSION. Pure. */
export function takesAsks(capabilities) {
  return capabilities?.features?.lane_a === true && Array.isArray(capabilities?.schema_versions) && capabilities.schema_versions.includes(LANE_A_VERSION);
}

const EM_DASH = String.fromCharCode(8212);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BATCH_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const list = v => (Array.isArray(v) ? v : []);
const lc = v => String(v ?? '').toLowerCase();
const time = v => { const t = Date.parse(v ?? ''); return Number.isFinite(t) ? t : null; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The opaque ref of one ask: sealed from the lane, the batch and the contact id. Names nobody. Pure. */
export function askRef({ batch, contactId }) {
  return `ask_${seal({ lane: ASK_LANE, batch, contact: lc(contactId) }).slice(0, 16)}`;
}

/** The one link a note may carry once the link is on. Pure. */
export function talkLink(ref) {
  if (!ASK_REF.test(String(ref))) throw new Error('An ask link carries an opaque ask_ref only');
  return `${TALK_URL}&from=ask&a=${ref}`;
}

/** Whether a note may link to /talk: the switch on and the offer ruled (the M2 phase-2 rulings merged). Pure. */
export function talkLinkOn({ switchOn = TALK_LINK_ON, offerRuled = false } = {}) {
  return switchOn === true && offerRuled === true;
}

// A link is any web address with a scheme, a www. host, or a bare host with or without a path: Gmail links "mindmake.co" as readily as "mindmake.co/talk".
const LINKS = /\bhttps?:\/\/[^\s<>"]+|\bwww\.[^\s<>"]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:co|com|ai|io|org|net|uk)\b(?:\/[^\s<>"]*)?/gi;
const trailing = s => s.replace(/[.,;:!?)\]]+$/, '');

/** Every link in a text, trailing punctuation off. Pure. */
export function linksIn(text) {
  return [...String(text ?? '').matchAll(LINKS)].map(m => trailing(m[0]));
}

/**
 * Why a note's links hold it, or null. Reply-only while the link is off: any
 * link holds it, a /talk link by its own code. Once on: exactly one link, and
 * it is this note's own talkLink(ref), so no name, address or other id can
 * ride in it. Pure.
 */
export function askLinkHold(body, ref, { talkOn = false } = {}) {
  const links = linksIn(body);
  const TALK = /mindmake\.co\/(?:talk\b|\?talk=1)/i;
  const talk = links.some(l => TALK.test(l)) || TALK.test(String(body ?? ''));
  if (!talkOn) return talk ? 'ask_talk_link_before_ruling' : links.length ? 'ask_link_before_ruling' : null;
  if (!links.length) return 'ask_talk_link_missing';
  if (links.length > 1 || links[0] !== talkLink(ref)) return 'ask_link_not_talk';
  return null;
}

/**
 * A private batch read from Control Center or the ignored runtime file, as
 * `{ ok: true, batch }` or `{ ok: false, reason }`. The shape only; every
 * per-note check is askRows'. The reason never quotes the batch. Pure.
 *
 *   { version: 1, lane: 'lane_a', batch: '<id>',
 *     approved_lines: [the deliverable line, the credit line],
 *     send_window: { opens_at, closes_at },
 *     asks: [{ contact_id, order: 'past_client' | 'network', subject, body }] }
 */
export function parseBatch(value) {
  const no = reason => ({ ok: false, reason });
  if (!value || typeof value !== 'object' || Array.isArray(value)) return no('batch_not_an_object');
  if (value.version !== 1 || value.lane !== ASK_LANE) return no('batch_version');
  if (typeof value.batch !== 'string' || !BATCH_ID.test(value.batch)) return no('batch_id');
  const lines = value.approved_lines;
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 3 || lines.some(l => typeof l !== 'string' || !l.trim() || l.length > 300 || /[\r\n]/.test(l))) return no('batch_approved_lines');
  const w = value.send_window;
  if (!w || typeof w !== 'object' || time(w.opens_at) === null || time(w.closes_at) === null) return no('batch_send_window');
  if (!Array.isArray(value.asks) || value.asks.length < 1 || value.asks.length > 50) return no('batch_asks');
  for (const a of value.asks) {
    if (!a || typeof a !== 'object' || typeof a.contact_id !== 'string' || typeof a.subject !== 'string' || typeof a.body !== 'string' || !ASK_ORDER.includes(a.order)) return no('batch_ask_shape');
  }
  return { ok: true, batch: value };
}

/** Every person row Control Center serves for a contact. Pure. */
function personRows(context, id) {
  const rows = [context?.network, context?.amplifier_candidates, context?.quiet_ties].flatMap(list).filter(r => lc(r?.contact_id) === id);
  const advisory = list(context?.records?.advisory).filter(r => lc(r?.contact_id) === id).map(r => r?.person ?? r);
  return [...rows, ...advisory];
}

/**
 * Who has a Lane A draft on record already, and how many distinct people were
 * drafted inside this lane's window: from Control Center's drafts (job
 * `lane_a`), by contact id and by ask ref. A person is asked once, across
 * every batch; and the lane's cap counts the people already drafted in it, so
 * two batches can never ask more than the spec's max in one lane. Pure.
 */
export function priorAsks(context, { endsOn } = {}) {
  const ids = new Set(), refs = new Set(), inLane = new Set();
  const end = typeof endsOn === 'string' && DATE.test(endsOn) ? time(`${endsOn}T23:59:59Z`) : null;
  const start = end === null ? null : end - ASK_LANE_DAYS * DAY;
  for (const [i, d] of list(context?.records?.drafts).entries()) {
    if (d?.job !== ASK_LANE) continue;
    const id = lc(d.contact_id);
    if (id) ids.add(id);
    if (ASK_REF.test(String(d.ask_ref))) refs.add(d.ask_ref);
    const t = time(d.created_at) ?? time(d.drafted_at);
    if (start !== null && t !== null && t > start && t <= end) inLane.add(id || d.ask_ref || d.proposal_id || `row:${i}`);
  }
  return { ids, refs, in_lane: inLane.size };
}

/**
 * Why the lane cannot run this batch at all, or null: the spec's lane off or
 * ended, or the send window outside the rules. Pure.
 */
export function laneHold({ caps, batch, at }) {
  if (!caps?.on) return 'ask_lane_off';
  const now = time(at);
  if (now === null) return 'ask_clock_unread';
  if (typeof caps.ends_on !== 'string' || !DATE.test(caps.ends_on)) return 'ask_lane_unbounded';
  const end = time(`${caps.ends_on}T23:59:59Z`);
  if (now > end) return 'ask_lane_ended';
  const opens = time(batch.send_window.opens_at), closes = time(batch.send_window.closes_at);
  if (closes <= opens || closes - opens > ASK_WINDOW_MAX_DAYS * DAY) return 'ask_window_invalid';
  if (closes > end) return 'ask_window_past_lane';
  if (closes <= now) return 'ask_window_closed';
  return null;
}

/**
 * The asks this run proposes, and why each other one is held. `caps` is the
 * signed spec's `asks` ({ on, max, only, ends_on }); `talkOn` from talkLinkOn.
 * Order: past clients, then the network list, each in the batch's own order;
 * one ask a person; at most the spec's max and never over ASKS_MAX. Each
 * note's body must carry every approved line word for word (the deliverable,
 * the credit rule), no price, no address and no link
 * unless the link rules allow it. Pure: rows carry no name.
 */
export function askRows({ batch, context, caps, at, talkOn = false }) {
  const held = [];
  const counts = { in_batch: list(batch?.asks).length, proposed: 0, held: 0, past_clients: 0, network: 0 };
  const lane = laneHold({ caps, batch, at });
  if (lane) {
    for (let i = 0; i < list(batch?.asks).length; i++) held.push({ reason: lane });
    counts.held = held.length;
    return { rows: [], held, counts, lane };
  }
  const prior = priorAsks(context, { endsOn: caps.ends_on });
  const max = Math.max(0, Math.min(Number.isInteger(caps.max) ? caps.max : 0, ASKS_MAX) - prior.in_lane);
  const optedOut = mailOutcomes(context?.records?.drafts).optedOut;
  const bounced = mailOutcomes(context?.records?.drafts).bounced;
  const takers = briefTakers(context);
  const routes = context?.routes && typeof context.routes === 'object' ? context.routes : null;
  const ordered = ASK_ORDER.flatMap(o => batch.asks.filter(a => a.order === o));
  const seen = new Set(), rows = [];
  const lines = batch.approved_lines.map(l => l.trim());
  const expiresAt = new Date(time(`${caps.ends_on}T23:59:59Z`)).toISOString();
  for (const a of ordered) {
    const id = lc(a.contact_id);
    const hold = reason => held.push({ reason });
    if (!UUID.test(id)) { hold('ask_contact_invalid'); continue; }
    if (seen.has(id)) { hold('ask_same_person'); continue; }
    seen.add(id);
    if (prior.ids.has(id) || prior.refs.has(askRef({ batch: batch.batch, contactId: id }))) { hold('ask_already_asked'); continue; }
    if (rows.length >= max) { hold('ask_over_cap'); continue; }
    const subject = String(a.subject).trim(), body = String(a.body).replace(/\r\n?/g, '\n').trim();
    if (!subject || subject.length > 120 || /[\r\n]/.test(subject) || !body || body.length > 4000) { hold('ask_words_invalid'); continue; }
    if ((subject + body).includes(EM_DASH)) { hold('ask_em_dash'); continue; }
    if (/@/.test(subject + body)) { hold('ask_address_in_note'); continue; }
    if (ASK_PRICE.test(`${subject}\n${body}`)) { hold('ask_price_in_note'); continue; }
    const ref = askRef({ batch: batch.batch, contactId: id });
    const link = askLinkHold(body, ref, { talkOn });
    if (link) { hold(link); continue; }
    if (lines.some(l => !body.includes(l))) { hold('ask_offer_line_missing'); continue; }
    const people = personRows(context, id);
    if (people.some(r => ['do_not_contact', 'closed'].includes(r?.contacts?.status ?? r?.status))) { hold('ask_do_not_contact'); continue; }
    if (optedOut.has(`contact:${id}`)) { hold('ask_opted_out'); continue; }
    if (bounced.has(id)) { hold('ask_bounced'); continue; }
    if (takers === null) { hold('ask_brief_takers_unread'); continue; }
    if (takers.has(`contact:${id}`)) { hold('ask_brief_taker'); continue; }
    if (routes === null) { hold('ask_routes_unread'); continue; }
    if (!['verified', 'unchecked'].includes(routes[id]?.email ?? routes[a.contact_id]?.email)) { hold('ask_no_address'); continue; }
    const action = { version: 2, channel: 'email', recipient_contact_id: id, subject, body, lane: ASK_LANE, ask_ref: ref, send_window: { opens_at: batch.send_window.opens_at, closes_at: batch.send_window.closes_at } };
    counts[a.order === 'past_client' ? 'past_clients' : 'network']++;
    rows.push({
      proposal_id: `${ASK_PREFIX}${seal({ lane: ASK_LANE, batch: batch.batch, contact: id }).slice(0, 32)}`,
      title: `Personal ask: a paid first session on one AI call (${a.order === 'past_client' ? 'a past client' : 'your network'})`,
      why: `One of your personal asks: a note in your own words from your own box, asking for a paid first session on one AI call, with what they leave with and the credit to the Sprint written in the note. No price is in it: you give the price when they ask. ${talkOn ? 'Its one link is the Talk page, carrying only the note\'s own reference.' : 'It asks only for a reply, with no link, until the Talk page\'s offer is settled.'} These drafts are not binned after 3 days, and you send it yourself from Gmail.`,
      kind: 'prepared', wall: 'send', channel: 'email', amount_usd: 0, objective_key: ASK_OBJECTIVE,
      exact_payload: JSON.stringify(action), target: id, evidence: [],
      close_condition: { event: 'outreach_sent', reference: `${ASK_LANE}:${ref}` },
      expires_at: expiresAt, stage: null, parent_proposal_id: null,
    });
  }
  counts.proposed = rows.length;
  counts.held = held.length;
  return { rows, held, counts, lane: null };
}

/**
 * His ask wins: every other email this run to someone with a Lane A ask is
 * left out, so nobody gets two notes from him in one morning. `drafted` are
 * finished proposals (named by subject_ref); `asks` the rows askRows gave.
 * Returns the proposals kept and how many were left out. Pure.
 */
export function leaveForAsks(drafted, asks) {
  const people = new Set(list(asks).map(r => `contact:${lc(r.target)}`));
  const kept = list(drafted).filter(p => !people.has(lc(p?.subject_ref)));
  return { kept, left: list(drafted).length - kept.length };
}

/** Whether a proposal is a Lane A ask. Pure. */
export function isAskProposal(p) {
  return typeof p?.proposal_id === 'string' && p.proposal_id.startsWith(ASK_PREFIX);
}

/** The vocabulary text the morning QA reads a Lane A note with: his approved offer lines, as quoted literals so engineVocabulary takes them. Pure. */
export function askWordText(batch) {
  return JSON.stringify(list(batch?.approved_lines));
}

/**
 * The one batch approval: his Clear lets Control Center draft exactly these
 * notes (each named by its proposal id, ask ref and payload digest) into his
 * Gmail, in the lane that is not binned, for sending in the window. Strategy
 * wall: it sends nothing itself, and each note is still sent by his own press.
 * `asks` are the finished proposals that passed every wall this run; the
 * dispatch finishes this one too, which gives it its digest. Pure.
 */
export function batchProposal({ batch, asks, caps }) {
  const window = batch.send_window;
  const items = asks.map(p => ({ proposal_id: p.proposal_id, ask_ref: JSON.parse(p.exact_payload).ask_ref, payload_sha256: p.payload_sha256 }));
  const exact = { lane: ASK_LANE, batch: batch.batch, send_window: { opens_at: window.opens_at, closes_at: window.closes_at }, lane_ends_on: caps.ends_on, asks: items };
  return {
    proposal_id: `${ASK_BATCH_PREFIX}${batch.batch}`,
    title: `Approve your personal asks: draft ${plural(items.length, 'note')} into your Gmail, to send ${window.opens_at.slice(0, 10)} to ${window.closes_at.slice(0, 10)}`,
    why: `One Clear lets Control Center draft exactly these ${plural(items.length, 'note')} into your Gmail, each matched to the words you approved, and these drafts are not binned after 3 days. It sends nothing: you send each note yourself from Gmail between those dates. A changed note comes back to you to approve again. If someone says yes, the payment link you send them carries that note's reference.`,
    kind: 'prepared', wall: 'strategy', channel: null, amount_usd: 0, objective_key: ASK_OBJECTIVE,
    exact_payload: JSON.stringify(exact, null, 2), evidence: [],
    close_condition: { event: 'lane_a_approved', reference: `${ASK_LANE}:${batch.batch}` },
    expires_at: new Date(time(`${caps.ends_on}T23:59:59Z`)).toISOString(), stage: null, parent_proposal_id: null,
  };
}

/** The holds for the report: one line a reason, counts only, never a name or a word of a note. Pure. */
export function askHolds(held) {
  const by = new Map();
  for (const h of list(held)) by.set(h.reason, (by.get(h.reason) ?? 0) + 1);
  return [...by].map(([reason, n]) => ({ reason, detail: `${plural(n, 'Lane A ask')} held: ${reason.replace(/^ask_/, '').replace(/_/g, ' ')}.` }));
}

// ── Outcomes ────────────────────────────────────────────────────────────────

/** The ladder of an ask's states, furthest first. */
export const ASK_STATES = Object.freeze(['paid', 'session_agreed', 'replied', 'sent', 'drafted']);

/**
 * What became of each ask, from Control Center's drafts (features.mail_outcomes)
 * and, only where it serves revenue by ask ref (features.revenue_by_ref), its
 * revenue_events. A draft is a Lane A draft by its job (`lane_a`) or its
 * proposal id this run gave an ask (`refs`); its ref is the draft's own `ask_ref`, else the one this run
 * gave its proposal (`refs`, proposal id to ref). Paid is unknown, never
 * zero, until revenue by ref is served. Counts only. Pure.
 */
export function askOutcomes({ context, features = {}, refs = new Map() }) {
  if (features?.mail_outcomes !== true || !Array.isArray(context?.records?.drafts)) return { read: false, reason: 'mail_outcomes_not_served' };
  // By the job, or a proposal id this run gave an ask: never by a prefix alone, which another lane's id could share.
  const drafts = context.records.drafts.filter(d => d?.job === ASK_LANE || refs.has(ownId(d)));
  const paidServed = features?.revenue_by_ref === true && Array.isArray(context?.records?.revenue_events);
  const paidRefs = new Map();
  if (paidServed) for (const r of context.records.revenue_events) {
    const t = time(r?.paid_at ?? r?.occurred_at);
    if (ASK_REF.test(String(r?.ask_ref)) && t !== null) paidRefs.set(r.ask_ref, Math.min(paidRefs.get(r.ask_ref) ?? Infinity, t));
  }
  const asks = [];
  const seen = new Set();
  for (const d of drafts) {
    const ref = ASK_REF.test(String(d?.ask_ref)) ? d.ask_ref : refs.get(ownId(d)) ?? null;
    const key = ref ?? d?.proposal_id ?? null;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const paid = ref && paidRefs.has(ref) ? paidRefs.get(ref) : null;
    const s = { ref, drafted: time(d.created_at) ?? time(d.drafted_at), sent: time(d.sent_at), replied: time(d.replied_at), session_agreed: time(d.booked_at), paid, bounced: time(d.bounced_at), opted_out: time(d.opted_out_at), binned: time(d.binned_at) };
    s.state = s.paid !== null ? 'paid' : s.session_agreed !== null ? 'session_agreed' : s.replied !== null ? 'replied' : s.sent !== null ? 'sent' : 'drafted';
    asks.push(s);
  }
  const n = k => asks.filter(a => a[k] !== null).length;
  const counts = {
    drafted: asks.length, sent: n('sent'), replied: n('replied'), session_agreed: n('session_agreed'),
    paid: paidServed ? asks.filter(a => a.paid !== null).length : null,
    bounced: n('bounced'), opted_out: n('opted_out'), binned: n('binned'),
    with_outcome: asks.filter(a => a.sent !== null && [a.replied, a.session_agreed, a.paid, a.bounced, a.opted_out].some(v => v !== null)).length,
  };
  return { read: true, asks, counts, paid_served: paidServed };
}

/**
 * The plan's seven-day test, read from the outcomes: day 0 is the first
 * send. The pass bar has three parts, all needed: every note of the batch
 * (`size`) sent inside its send window (`window`), every one with a recorded
 * outcome, and three or more replies by day 4. Kill: no reply by day 7, which
 * means stall diagnosis (strategist methods/stall-diagnosis.md) before any
 * copy is rewritten. Proof by day 14: one or more paid by ask ref. Without the
 * batch's size and window, the sends and outcomes are unread, never met. Pure.
 */
export function askTest(outcomes, at, { size = null, window = null } = {}) {
  if (!outcomes?.read) return { state: 'unread' };
  const now = time(at);
  if (now === null) return { state: 'unread', reason: 'clock_unread' };
  const sent = outcomes.asks.map(a => a.sent).filter(t => t !== null);
  if (!sent.length) return { state: 'not_started' };
  const first = Math.min(...sent);
  const day = Math.floor((now - first) / DAY);
  const by = d => outcomes.asks.filter(a => a.replied !== null && a.replied - first <= d * DAY).length;
  const replies4 = by(4), replies7 = by(7);
  const opens = time(window?.opens_at), closes = time(window?.closes_at);
  const target = Number.isInteger(size) && size > 0 ? size : null;
  const sentInWindow = opens === null || closes === null ? null : outcomes.asks.filter(a => a.sent !== null && a.sent >= opens && a.sent <= closes).length;
  const withOutcome = Number.isInteger(outcomes.counts?.with_outcome) ? outcomes.counts.with_outcome : null;
  const sendsMet = target !== null && sentInWindow !== null && sentInWindow >= target;
  const outcomesMet = target !== null && withOutcome !== null && withOutcome >= target;
  const paid = outcomes.counts.paid;
  const proof = paid === null ? 'unknown' : paid >= 1 ? 'met' : day >= 14 ? 'missed' : 'open';
  let state;
  if (day >= 7 && replies7 === 0) state = 'kill';
  else if (replies4 >= 3 && sendsMet && outcomesMet) state = 'pass_so_far';
  else if (day > 4) state = 'below_pass';
  else if (replies4 >= 3) state = 'replies_met';
  else state = 'reading';
  return { state, day, replies_by_day_4: replies4, replies_by_day_7: replies7, size: target, sent_in_window: sentInWindow, with_outcome: withOutcome, proof };
}

const TEST_WORDS = {
  unread: 'not read (Control Center does not serve mail outcomes)',
  not_started: 'not started: no ask sent yet',
  reading: 'reading',
  pass_so_far: 'pass bar met so far (every note sent in its window, each with an outcome, and 3 or more replies by day 4)',
  replies_met: '3 or more replies by day 4, but not yet every note sent in its window with an outcome recorded',
  below_pass: 'under the pass bar (every note sent in its window, each with an outcome, and 3 or more replies by day 4)',
  kill: 'kill bar hit: no reply by day 7, so stall diagnosis comes before any copy is rewritten',
};

/** The activity line: counts only, never a name, a ref or a word of a note. Pure. */
export function askLine({ run = null, outcomes = null, test = null, served = false } = {}) {
  const parts = [];
  if (run?.lane) parts.push(`not run (${run.lane.replace(/^ask_/, '').replace(/_/g, ' ')})`);
  else if (run) parts.push(`${run.counts.proposed} proposed (${run.counts.past_clients} past clients, ${run.counts.network} from the network list), ${run.counts.held} held`);
  if (run && !served) parts.push('in shadow: Control Center does not take the Lane A lane yet (features.lane_a), so none was posted');
  if (outcomes?.read) {
    const c = outcomes.counts;
    parts.push(`${c.drafted} drafted, ${c.sent} sent, ${c.replied} replied, ${c.session_agreed} with a session agreed, ${c.paid === null ? 'paid unknown (revenue by ask ref is not served yet)' : `${c.paid} paid`}; ${c.with_outcome} sent with an outcome recorded`);
    if (c.binned) parts.push(`${plural(c.binned, 'draft')} binned, which Lane A should never be`);
  } else if (outcomes) parts.push('outcomes unread');
  if (test && test.state !== 'unread') parts.push(`test: ${TEST_WORDS[test.state]}${Number.isInteger(test.day) ? `, day ${test.day} of 14, ${test.replies_by_day_4} replies by day 4${test.size ? `, ${test.sent_in_window ?? 'unread'} of ${test.size} sent in the window` : ''}` : ''}${test.proof && test.proof !== 'open' && test.state !== 'not_started' ? `, paid proof ${test.proof}` : ''}`);
  return parts.length ? `Lane A asks: ${parts.join('; ')}.` : null;
}
