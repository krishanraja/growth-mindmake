import { seal, clean, DAY } from '../guards.mjs';
import policy from '../../config/policy.json' with { type: 'json' };
import { opening, quoteReason, readLine } from './openings.mjs';
import { ownId, leftAlone } from './own-ids.mjs';
import { lookupState } from './pitches.mjs';
import { briefTakers } from './compliance.mjs';
import { companySites, companyFactsFor } from './company.mjs';
import { namesUnnamed } from './unnamed.mjs';

/**
 * The five rows on Krish's home screen (protocol 1.6.0, playbook 11).
 *
 * Ruling (Krish, 2026-10-26): every action should make him exponentially more
 * visible. The engine hunts amplifiers (prolific investors, well-connected
 * people, people anywhere with inordinate money who want to shape AI, mass AI
 * trainers, mass student and CEO educators, and mass broadcast and social
 * channels on growing with AI), ranks them by how far a yes travels, writes
 * the words, picks the channel, and learns from every No and its reason.
 * Control Center holds the records and carries out his press; it ranks nothing.
 *
 * Pure: everything comes from the context, the directive and the canon read
 * this run. No model call. Every action names the files it was written from.
 */

export const ROWS = ['reach_out', 'network', 'visibility', 'events', 'partners'];
export const KINDS = ['investor', 'connector', 'ai_capital', 'ai_trainer', 'student_educator', 'ceo_educator', 'broadcaster'];
export const PER_ROW = 6;
export const TITLE_MAX = 72;
/** Ruling (Krish, 2026-10-27): ranked by Control Center's Mindmake fit (0 to 100), never by followers alone; under this, or unknown, is left out. */
export const FIT_FLOOR = 40;
/** The line under the title on his card (protocol 1.7.0, two lines of about 40 characters), and the lines of the brief a tap opens. */
export const BECAUSE_MAX = 80;
/** At 1.7.0 the title sits beside the presses on two serif lines, and the line under it says who they are. */
export const TITLE_MAX_BRIEF = 56;
export const BRIEF_LINE_MAX = 200;

/** The ask decides the row. */
export const ASK_FOR = { investor: 'partner', ai_capital: 'partner', ai_trainer: 'partner', connector: 'introduce', broadcaster: 'appear', ceo_educator: 'teach', student_educator: 'teach' };
export const ROW_FOR = { partner: 'partners', introduce: 'reach_out', appear: 'visibility', teach: 'events', relationship: 'network', signal: 'reach_out', buyer: 'reach_out' };

// Who someone is, from the words on their record. A title is never proof of
// wealth, authority or permission (playbook 03): ai_capital needs a named
// capital vehicle, and nobody is read as rich from a title.
const KIND_WORDS = [
  ['ai_capital', /\b(family office|private office|sovereign (wealth )?fund|strategic investment office|investment office of)\b/i],
  // Krish's lane "access to many leaders" (his words, 18 November 2026): a PE operating partner and a VC platform
  // team reach every portfolio leader, so each reads as an investor partner.
  ['investor', /\b(venture capital|ventures?\b|vc\b|angel investor|general partner|managing partner|investment partner|limited partner|fund manager|private equity|growth equity|capital partners|operating partners?|portfolio (operations|support|services|growth|talent)|value creation|(vc|venture|portfolio|investor) platform|(head of platform|platform (team|lead|director|partner|manager))[^|]*\b(capital|ventures?|equity|vc))\b/i],
  ['ceo_educator', /\b(executive education|exec ed|vistage|ypo forum|ceo (forum|peer|coach(ing)?|round ?table)|chief executives? (organi[sz]ation|network|club)|institute of directors|board (academy|institute)|leadership (institute|programme|program)|tec chair|the executive connection|peer (group|advisory board) (chair|leader|facilitator)|chief\.com|pavilion (member|chapter|community))\b/i],
  ['student_educator', /\b(professor|lecturer|dean|provost|vice[- ]chancellor|head ?teacher|university|college|business school|school of)\b/i],
  ['ai_trainer', /\b(ai (training|trainer|academy|bootcamp|literacy|upskilling|educator|course)|(learning (and|&) development|l&d|upskilling|corporate training|training) .*\bai\b|\bai\b.*(training|academy|bootcamp|course))/i],
  ['broadcaster', /\b(podcast|host of|presenter|broadcaster|newsletter|editor|journalist|columnist|anchor|youtube|substack|creator)\b/i],
  ['connector', /\b(ypo|entrepreneurs'? organi[sz]ation|\beo\b chapter|chapter (chair|president)|community (founder|lead|builder)|convener|founder of (the )?[a-z ]*(club|network|forum|community|society|collective|dinner|salon)|networking|executive search|headhunter|search (partner|consultant|firm)|board (search|practice)|non-?executive (director )?network|ned (network|community))\b/i],
];
// An executive or leadership coach reaches many leaders, but only one who does not sell AI is a partner (Krish's
// "executive coaches who don't sell AI", 18 November 2026): one with AI in their words sells what Mindmake sells.
const COACH = /\b(executive|leadership|ceo|c-suite|founder) coach(es|ing)?\b/i;
const AI = /\b(ai|artificial intelligence|genai|machine learning)\b/i;

/** Which amplifier kinds a person reads as, from their own words, most specific first. */
export function kindsOf(c) {
  const text = [c.current_title, c.headline, c.contacts?.title, c.who, ...(Array.isArray(c.roles) ? c.roles : [])].filter(x => typeof x === 'string').join(' | ');
  // What Control Center already wrote about them (hook, why_them) says what they do too. A
  // passing mention of a university in that prose is no teaching post, so it reads every kind
  // but the student educator's.
  const story = [c.hook, c.why_them].filter(x => typeof x === 'string').join(' | ');
  const out = KIND_WORDS.filter(([k, re]) => re.test(text) || (k !== 'student_educator' && story && re.test(story))).map(([k]) => k);
  if (COACH.test(text) && !AI.test(text) && !out.includes('ceo_educator')) out.push('ceo_educator');
  const plays = Array.isArray(c.plays) ? c.plays : [];
  if ((c.is_creator || c.is_influencer || (Number(c.followers) || 0) >= 50000) && !out.includes('broadcaster')) out.push('broadcaster');
  if ((plays.includes('multiplier') || plays.includes('amplifier')) && !out.length) out.push('connector');
  // A capital vehicle counts as AI-minded capital only with an AI interest on record.
  return out.filter(k => k !== 'ai_capital' || AI.test(`${text} ${c.intent_summary ?? ''}`));
}

// ── Reach ───────────────────────────────────────────────────────────────────

export const BANDS = ['under_1k', '1k_10k', '10k_100k', '100k_1m', 'over_1m', 'unknown'];
const ORDER = { unknown: 0, under_1k: 1, '1k_10k': 2, '10k_100k': 3, '100k_1m': 4, over_1m: 5 };
const MID = { unknown: 100, under_1k: 300, '1k_10k': 3000, '10k_100k': 30000, '100k_1m': 300000, over_1m: 3000000 };
export function bandOf(n) { return n < 1000 ? 'under_1k' : n < 10000 ? '1k_10k' : n < 100000 ? '10k_100k' : n < 1000000 ? '100k_1m' : 'over_1m'; }

/** The first count in a cited answer, with what it counts. "about 35,000 chief executives" gives 35000. */
export function countIn(text) {
  const m = /(\d[\d,.]*)\s*(k|m|thousand|million|bn|billion)?\+?\s+([a-z][a-z -]{2,40})/i.exec(String(text || ''));
  if (!m) return null;
  const base = Number(m[1].replace(/,/g, ''));
  if (!Number.isFinite(base)) return null;
  const mult = /^(k|thousand)$/i.test(m[2] ?? '') ? 1e3 : /^(m|million)$/i.test(m[2] ?? '') ? 1e6 : /^(bn|billion)$/i.test(m[2] ?? '') ? 1e9 : 1;
  const value = Math.round(base * mult);
  return value >= 10 ? { value, counts: m[3].trim().split(/\s+/).slice(0, 3).join(' ') } : null;
}

/** How far a yes travels: a cited figure from research, else a band from followers, else unknown. Never a guess. */
export function reachOf(c, research) {
  const asked = research.find(r => r.kind === 'question' && r.status === 'answered' && typeof r.request_id === 'string' && r.request_id.startsWith(`reach:${c.contact_id}:`));
  const n = asked ? countIn(asked.answer) : null;
  const url = asked?.evidence?.find(e => /^https:\/\//.test(e?.url ?? ''))?.url ?? null;
  if (n && url && asked.answered_at) return { value: n.value, band: bandOf(n.value), basis: clean(`${n.counts}, from a cited answer`).slice(0, 200), source_url: url, as_of: new Date(asked.answered_at).toISOString() };
  const f = Number(c.followers);
  if (Number.isFinite(f) && f > 0) return { value: null, band: bandOf(f), basis: 'followers on their profile, as Control Center last read it', source_url: null, as_of: null };
  return { value: null, band: 'unknown', basis: 'not yet researched', source_url: null, as_of: null };
}

// ── What he said No to, and why ─────────────────────────────────────────────

/**
 * Every answer he has given, applied for good (no decay), so a No is never
 * offered again and a reason reaches what is like it:
 *   wrong_person, already_in_touch  never this person again, on any row
 *   not_now                         not this person for 30 days
 *   too_small                       nothing of that kind below the next band up
 *   wrong_audience                  not that kind in that sector
 *   not_my_topic                    not that topic
 *   pitch_off                       the words for that row change; repeated, a doctrine review
 *   any No                          never this person on that row again
 *   carried out                     not this person for 30 days: he has just acted
 *   opted out (a draft's opted_out_at)  never this person again, on any row
 *   took the free brief                 never, while the brief record exists
 *
 * `takers` is compliance.mjs briefTakers(context): the `contact:<id>` of
 * everyone who took the free brief, or null while Control Center does not
 * serve them. Applied here, on the way in, it reaches every lane that reads
 * its lessons and the suppression list sent to Control Center (Rulings, Krish,
 * 2026-11-13: suppressed from every lane while their brief record exists).
 */
// ── Redrafting what still waits unsent in Jonny's Gmail (Krish, 2026-11-16) ──
// Krish approved redrafting the pitches and invites already sitting unsent in
// Jonny's Gmail in the new words. Control Center replaces a draft in place
// when the same proposal id comes back with new words (a new payload digest;
// protocol: "A changed payload keeps the id and changes payload_sha256"). So a
// pitch or invite whose draft is still unsent, unanswered and unbinned, made
// in the last REISSUE_DAYS, is proposed again under its own id, inside the
// run's caps: never a new id, never another recipient. All of it only while
// config/policy.json `jonny_drafts.rewrite_unsent` is on, which it is not
// until Jonny agrees (Ruling, Krish, 2026-12-28; src/stages/own-ids.mjs).

/** The proposal a feedback row answers: its `proposal_id`, else its own `id` (protocol 1.25.0: a draft's proposal_id names it). Pure. */
export const feedbackId = f => (typeof f?.proposal_id === 'string' ? f.proposal_id : typeof f?.id === 'string' ? f.id : null);
/** How old an unsent Jonny draft may be and still be redrafted. */
export const REISSUE_DAYS = 30;
/** Any of these on a draft means it has moved on, and it is never redrafted. */
export const MOVED_ON = ['sent_at', 'replied_at', 'booked_at', 'recorded_at', 'published_at', 'bounced_at', 'opted_out_at', 'binned_at'];
/**
 * The proposal ids of Jonny's pitches and invites still waiting unsent in his
 * Gmail (`drafts` rows with `mailbox: jonny`, job `booked` or `guests`, and a
 * proposal id of this engine's, by src/stages/own-ids.mjs), each mapped to its draft. One he declined
 * is left out. `at` bounds the age; with no time readable the draft is left
 * out. Pure.
 */
export function unsentJonny(drafts, feedback = [], at = null) {
  const declined = new Set((Array.isArray(feedback) ? feedback : []).filter(f => f?.state === 'declined').map(feedbackId).filter(Boolean));
  const now = Date.parse(at ?? '');
  const out = new Map();
  for (const d of Array.isArray(drafts) ? drafts : []) {
    const own = ownId(d);
    if (d?.mailbox !== 'jonny' || !['booked', 'guests'].includes(d.job) || !/^gmp-[0-9a-f]{32}$/.test(own ?? '')) continue;
    if (MOVED_ON.some(k => d[k] != null) || declined.has(own)) continue;
    const made = Date.parse(d.created_at ?? '');
    if (Number.isFinite(now) && (!Number.isFinite(made) || now - made > REISSUE_DAYS * DAY)) continue;
    out.set(own, d);
  }
  return out;
}

/** The London day of a time, YYYY-MM-DD, or '' when it is no time. Pure. */
export const londonDay = at => { const t = Date.parse(at ?? ''); return Number.isFinite(t) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)) : ''; };
/**
 * Everyone Krish skipped on his phone and who is still away, each contact id
 * with the day they come back (protocol 1.64.0, `skipped_until` on the
 * context's drafts; src/stages/skips.mjs drops the field where Control Center
 * does not say it serves skips). A skip means "not now": nobody is written to
 * before that day, and nothing else is learned from it. Pure.
 */
export function skippedPeople(drafts, at) {
  const out = new Map(), today = londonDay(at);
  for (const d of Array.isArray(drafts) ? drafts : []) {
    const id = lc(d?.contact_id), until = d?.skipped_until;
    if (id && today && typeof until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(until) && until > today && until > (out.get(id) ?? '')) out.set(id, until);
  }
  return out;
}

/** The proposals of people he skipped whose day has come, with the draft still unsent: looked at again as for somebody new. Pure. */
function backFromSkip(drafts, at) {
  const today = londonDay(at);
  return new Set((Array.isArray(drafts) ? drafts : []).filter(d => typeof d?.skipped_until === 'string' && d.skipped_until <= today && !leftAlone(d) && !MOVED_ON.some(k => d[k] != null) && typeof d.proposal_id === 'string').map(d => d.proposal_id));
}

export function lessons(feedback, at, drafts = [], takers = null) {
  const now = Date.parse(at), back = backFromSkip(drafts, at);
  // A Jonny draft still unsent in his Gmail is redrafted under its own id, so its carried-out draft does not snooze its subject.
  const redraft = unsentJonny(drafts, feedback, at);
  const L = { never: new Set(), notOnRow: new Set(), until: new Map(), floor: new Map(), audiences: new Set(), topics: new Set(), pitchOff: new Map(), skipped: skippedPeople(drafts, at) };
  // Anyone who asked not to be written to again is never proposed again, in any lane (ENGINE-PROTOCOL.md, the morning lane: "the suppression is yours as well").
  for (const s of mailOutcomes(drafts).optedOut) L.never.add(s);
  for (const s of takers ?? []) if (typeof s === 'string') L.never.add(s);
  const snooze = (s, days, from) => { const t = Date.parse(from ?? at) + days * DAY; if (t > now && t > (L.until.get(s) ?? 0)) L.until.set(s, t); };
  for (const f of Array.isArray(feedback) ? feedback : []) {
    const s = typeof f?.subject_ref === 'string' ? f.subject_ref : null;
    if (f?.carried_out && s && !(f.carried_out === 'draft' && (redraft.has(feedbackId(f)) || back.has(f.id)))) snooze(s, 30, f.decided_at);
    if (f?.state !== 'declined') continue;
    if (s && f.row) L.notOnRow.add(`${f.row}|${s}`);
    const kind = f.amplifier_kind ?? null, sector = f.features?.sector ?? null, topic = f.features?.topic ?? null;
    switch (f.reason_code) {
      case 'wrong_person': case 'already_in_touch': if (s) L.never.add(s); break;
      case 'not_now': if (s) snooze(s, 30, f.decided_at); break;
      case 'too_small': if (kind) L.floor.set(kind, Math.max(L.floor.get(kind) ?? 0, ORDER[f.reach?.band ?? 'unknown'] + 1)); break;
      case 'wrong_audience': if (kind) L.audiences.add(`${kind}|${sector}`); break;
      case 'not_my_topic': if (topic) L.topics.add(topic); break;
      case 'pitch_off': if (f.row) L.pitchOff.set(f.row, (L.pitchOff.get(f.row) ?? 0) + 1); break;
      default: break;
    }
  }
  return L;
}

const lc = v => (typeof v === 'string' && v ? v.toLowerCase() : null);
const when = d => Math.max(...['bounced_at', 'opted_out_at', 'replied_at', 'booked_at', 'sent_at'].map(k => Date.parse(d?.[k] ?? '')).filter(Number.isFinite), -Infinity);
/**
 * What became of the mail sent to each person, from the context's `drafts`
 * (protocol 1.23.0, `features.mail_outcomes`; each row's `contact_id` since
 * 1.25.0): `optedOut`, every `contact:<id>` with a draft that has
 * `opted_out_at`, for good; `bounced`, every contact id whose newest draft
 * bounced, whose address is then out of every route. A draft with no
 * contact id is passed over. Pure.
 */
export function mailOutcomes(drafts) {
  const optedOut = new Set(), newest = new Map();
  for (const d of Array.isArray(drafts) ? drafts : []) {
    const id = lc(d?.contact_id);
    if (!id) continue;
    if (Number.isFinite(Date.parse(d.opted_out_at ?? ''))) optedOut.add(`contact:${id}`);
    const t = when(d);
    if (t > (newest.get(id)?.t ?? -Infinity)) newest.set(id, { t, bounced: Number.isFinite(Date.parse(d.bounced_at ?? '')) });
  }
  return { optedOut, bounced: new Set([...newest].filter(([, v]) => v.bounced).map(([id]) => id)) };
}
/** The context with a bounced address out of its person's route (`routes[id].email` none), and nothing else changed. Pure. */
export function withoutBounced(context) {
  const { bounced } = mailOutcomes(context?.records?.drafts);
  const routes = context?.routes;
  if (!bounced.size || !routes || typeof routes !== 'object') return context;
  const next = { ...routes };
  for (const id of Object.keys(routes)) if (bounced.has(id.toLowerCase()) && routes[id] && typeof routes[id] === 'object') next[id] = { ...routes[id], email: 'none' };
  return { ...context, routes: next };
}

const letters = s => String(s ?? '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/&/g, ' and ');
/**
 * True when a web address reads as this company's own, or as the person's own site: the company's name, its initials
 * ("nrl" for a rugby league) or its shortened words ("commbank") in any part before the ending. Pure.
 */
export function domainIsTheirs(domain, company, name = '') {
  const labels = letters(domain).split('.').slice(0, -1).map(l => l.replace(/[^a-z0-9]+/g, '')).filter(l => l.length >= 2 && !/^(?:com|co|org|net|gov|edu|ac)$/.test(l));
  const words = letters(company).replace(/['\u2019]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  const main = words.filter(w => !['the', 'of', 'and', 'for', 'ltd', 'limited', 'inc', 'plc', 'llc', 'pty', 'group', 'company'].includes(w));
  const joined = words.join(''), initials = [words, main].map(w => w.map(x => (/^\d/.test(x) ? x : x[0])).join('')).filter(i => i.length >= 2);
  const surname = letters(name).split(/[^a-z]+/).filter(w => w.length >= 4).at(-1);
  // The label made only of the opening letters of the company's words, in their order: "com" and "bank".
  const built = (label, from = 0) => !label || main.slice(from).some((w, i) => [...w].some((_, n) => n >= 2 && label.startsWith(w.slice(0, n + 1)) && built(label.slice(n + 1), from + i + 1)));
  return labels.some(l => l === joined || (l.length >= 3 && joined.includes(l)) || (main[0]?.length >= 3 && l.startsWith(main[0])) || (joined.length >= 6 && l.startsWith(joined.slice(0, 6))) || main.some(w => w.length >= 4 && l.includes(w)) || initials.some(i => l === i || (i.length >= 3 && (l.startsWith(i) || l.endsWith(i))))
    || (l.length >= 4 && built(l)) || (surname && l.includes(surname)));
}
/**
 * The context with an address at a former employer out of its person's route: Control Center serves the website of the
 * address it holds (`contacts.company_domain`), and one that is not their current company's own is most likely an old job's.
 * The route is marked `email_elsewhere`, so it is counted and never looked up again (Control Center files a found address
 * only for a contact with none). Someone who left the address themselves (`brief_takers`) keeps it, and so does a record
 * with no company or no website: nothing is concluded from a gap. Pure.
 */
export function withoutOldEmployer(context) {
  const routes = context?.routes;
  if (!routes || typeof routes !== 'object') return context;
  const gave = briefTakers(context) ?? new Set(), next = { ...routes };
  let changed = false;
  const people = [context.network, context.quiet_ties, context.amplifier_candidates, (Array.isArray(context.records?.advisory) ? context.records.advisory : []).map(a => a?.person && { contact_id: a.contact_id, ...a.person })];
  for (const p of people.flatMap(l => (Array.isArray(l) ? l : []))) {
    const id = p?.contact_id, domain = p?.contacts?.company_domain, company = p?.current_company ?? p?.contacts?.company;
    if (typeof id !== 'string' || !['verified', 'unchecked'].includes(next[id]?.email) || gave.has(`contact:${id.toLowerCase()}`)) continue;
    if (typeof domain !== 'string' || !domain.includes('.') || typeof company !== 'string' || !company.trim()) continue;
    if (domainIsTheirs(domain, company, p.contacts?.full_name)) continue;
    next[id] = { ...next[id], email: 'none', email_elsewhere: true };
    changed = true;
  }
  return changed ? { ...context, routes: next } : context;
}

/** A row's words are up for review once he calls them off this often inside the window (N06). */
export const PITCH_OFF_REVIEW = Object.freeze({ min: 2, days: 28 });
/**
 * Rows whose words he has called off more than once lately: "repeated, a
 * doctrine review" (the table above). The words already move to their other
 * variant on each pitch_off; a repeat means the doctrine behind them, not just
 * the variant, is for the weekly review (N06). Pure.
 */
export function pitchOffReviews(feedback, at, { min = PITCH_OFF_REVIEW.min, days = PITCH_OFF_REVIEW.days } = {}) {
  const now = Date.parse(at), from = now - days * DAY;
  const byRow = new Map();
  for (const f of Array.isArray(feedback) ? feedback : []) {
    if (f?.state !== 'declined' || f.reason_code !== 'pitch_off' || !ROWS.includes(f.row)) continue;
    const t = Date.parse(f.decided_at ?? '');
    if (!Number.isFinite(t) || t < from || t > now) continue;
    byRow.set(f.row, (byRow.get(f.row) ?? 0) + 1);
  }
  return ROWS.filter(r => (byRow.get(r) ?? 0) >= min).map(row => ({ row, count: byRow.get(row), days }));
}

/** Why a candidate is left out under what he has said, or null. */
export function refusedBy(L, { subject, row, kind, sector, topic, band, contact = null }, at) {
  if (L.never.has(subject)) return 'declined_person';
  if (L.skipped?.has(lc(contact) ?? String(subject).replace(/^contact:/, '').toLowerCase())) return 'skipped_for_now';
  if (L.notOnRow.has(`${row}|${subject}`)) return 'declined_on_row';
  if ((L.until.get(subject) ?? 0) > Date.parse(at)) return 'snoozed';
  if (kind && ORDER[band] < (L.floor.get(kind) ?? 0)) return 'below_reach_floor';
  if (kind && (L.audiences.has(`${kind}|${sector}`) || L.audiences.has(`${kind}|null`))) return 'wrong_audience';
  if (topic && L.topics.has(topic)) return 'not_my_topic';
  return null;
}

// ── Rank, goals, channels ───────────────────────────────────────────────────

/** How well each kind reaches his buyer: leaders who decide (playbook 11). */
/** Control Center's Mindmake fit for a person, 0 to 100, or null when it has none. */
export function fitOf(c) { const f = c?.mindmake_fit; return typeof f === 'number' && Number.isFinite(f) && f >= 0 && f <= 100 ? Math.round(f) : null; }
/**
 * Why a person is left out before any ask: they sell what Mindmake sells, or their fit is under the floor or unknown.
 * The floor is the week spec's (src/crew/compile.mjs), FIT_FLOOR unless he signed a higher one; it is never lower.
 */
export function fitHold(c, floor = FIT_FLOOR) {
  if (c?.sells_competing_services === true) return 'competitor';
  const f = fitOf(c);
  return f === null || f < Math.max(FIT_FLOOR, floor) ? 'low_fit' : null;
}
const ROUTE = { email_verified: 1, email_unchecked: 0.85, whatsapp: 0.9, x_message: 0.6 };
const GOAL_WORDS = { partners: /partner/i, visibility: /visib|audience|podcast|media|stage/i, events: /event|speak|talk|stage|room/i, reach_out: /warm lead|one-?pager|offer|lead|intro/i, network: /warm|network|relationship|reconnect/i };

/** The week goal this row serves, word for word, or null. */
export function servesOf(row, weekGoals) {
  return (Array.isArray(weekGoals) ? weekGoals : []).find(g => typeof g === 'string' && GOAL_WORDS[row].test(g)) ?? null;
}

/** The channel to use: an address first, WhatsApp only where Control Center says he is close, then X. None means no row. */
export function channelOf(routes, row) {
  if (!routes) return null;
  if (routes.email === 'verified') return { channel: 'email', weight: ROUTE.email_verified };
  if (routes.email === 'unchecked') return { channel: 'email', weight: ROUTE.email_unchecked };
  if (routes.whatsapp && row === 'network') return { channel: 'whatsapp', weight: ROUTE.whatsapp };
  if (routes.x) return { channel: 'x_message', weight: ROUTE.x_message };
  return null;
}

/** log10 of reach, times fit, route, goal and closeness. A 1M channel ranks above a 1k one by log, never by a factor of a thousand. */
export function score({ band, value }, fit, route, goal, close) {
  return Math.log10(Math.max(10, value ?? MID[band])) * fit * route * (goal ? 1.25 : 1) * (close ? 1.3 : 1);
}

const SENIOR = [['c_suite', /\b(chief|ceo|cfo|coo|cto|cmo|cro|chro|founder|co-founder|president|owner|chair(man|woman|person)?|managing director|general partner|managing partner)\b/i], ['senior', /\b(vp|vice president|director|head of|partner|principal|lead|general manager|dean|professor|editor)\b/i]];
export function seniorityOf(text) { return (SENIOR.find(([, re]) => re.test(String(text || '')))?.[0]) ?? 'other'; }
const word = x => { const w = String(x ?? '').toLowerCase().replace(/[^a-z0-9_ -]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 59); return /^[a-z]/.test(w) ? w : null; };

// ── Words ───────────────────────────────────────────────────────────────────

// ── Names (the second live 1.8.0 run greeted "Hi Dr.," and wrote "Dr. has") ──
/** A title a name may carry: never a first name. */
export const HONORIFIC = /^(?:dr|mr|mrs|ms|miss|mx|prof|professor|sir|dame|lord|lady|rev|revd|reverend|hon)\.?$/i;
/** A name's parts with any leading title taken off: "Dr. Andre Example" is Andre Example. */
export function givenParts(name) {
  const parts = cleanName(name).replace(/,\s*(?:[A-Z][A-Za-z.]{1,6}(?:,\s*)?)+$/, '').split(' ').filter(Boolean);
  while (parts.length && HONORIFIC.test(parts[0])) parts.shift();
  return parts;
}
/** The first name he writes to: never a title, else "there". */
export function firstName(name) { return givenParts(name)[0] || 'there'; }
/** A full name is a first name and more, once any title is off. */
export function hasFullName(name) { return givenParts(name).length >= 2; }
const first = firstName;
const cutAt = (s, max) => { const t = clean(s); if (t.length <= max) return t; const c = t.slice(0, max - 3); return `${c.slice(0, c.lastIndexOf(' ') > 20 ? c.lastIndexOf(' ') : c.length)}...`; };
const lower1 = s => s.charAt(0).toLowerCase() + s.slice(1);
/** The first title that fits his phone whole. */
export function fitTitle(...options) { return options.map(clean).find(t => t && t.length <= TITLE_MAX) ?? cutAt(options.at(-1), TITLE_MAX); }
/** The first title within `max`, else the last one cut at a word, never mid-word and never with an ellipsis. */
export function fitTitleWithin(max, ...options) {
  const found = options.map(clean).find(t => t && t.length <= max);
  if (found) return found;
  const last = clean(options.at(-1) ?? '');
  const room = last.slice(0, max + 1);
  return room.length <= max ? room : room.slice(0, room.lastIndexOf(' ') > 0 ? room.lastIndexOf(' ') : max).replace(/[\s,;:'-]+$/, '');
}

/**
 * Shorter forms of a long name, each still the name: without its brackets,
 * the part before a colon or a dash, then cut at a word that ends whole.
 * "Leading Across the Example Suite: Marketing (The Example Board)" gives
 * "Leading Across the Example Suite: Marketing", then "Leading Across the
 * Example Suite". Pure.
 */
export function shorterNames(name) {
  const n = clean(name);
  const out = [n];
  const add = x => { const t = clean(x).replace(/[\s,;:|-]+$/, ''); if (t.length >= 3 && !out.includes(t)) out.push(t); };
  add(n.replace(/\s*\([^)]*\)\s*/g, ' '));
  for (const sep of [':', ' | ', ' \u2013 ', ' \u2014 ', ' - ', ', ']) for (const x of [...out]) if (x.includes(sep)) add(x.slice(0, x.indexOf(sep)));
  return out;
}
/**
 * A title that names its subject, within `max`: `make(name)` with the full
 * name, else with a shorter form of it, else with the name cut at a whole
 * word. Never a title that names nobody ("Apply to speak at an event"). Pure.
 */
export function titleNaming(max, make, name) {
  const names = shorterNames(name);
  for (const n of names) { const t = clean(make(n)); if (t.length <= max) return t; }
  const room = max - clean(make('')).length;
  const words = names.at(-1).split(' ');
  while (words.length > 1 && (words.join(' ').length > room || !endsWhole(words.join(' ')))) words.pop();
  return clean(make(words.join(' '))).slice(0, max);
}

/** A name or company as he would write it: no emoji, pictographs or symbols ("Jess Ramos⚡️" is Jess Ramos). */
export function cleanName(value) {
  return clean(String(value ?? '').normalize('NFKC').replace(/[\p{Extended_Pictographic}\p{So}\p{Sk}\u200d\ufe0e\ufe0f\u20e3]/gu, ' ')).replace(/\s+([,.])/g, '$1');
}
/** The later of a touch Control Center recorded and the last email, as a time, or null when neither is known. */
export function lastContact(n) {
  const times = [n?.contacts?.last_touch_at, n?.email_last].map(t => Date.parse(t ?? '')).filter(Number.isFinite);
  return times.length ? Math.max(...times) : null;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Jun 2024", or null. */
export function monthYear(value) { const t = Date.parse(value ?? ''); if (!Number.isFinite(t)) return null; const d = new Date(t); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }
const yearOf = value => { const t = Date.parse(value ?? ''); return Number.isFinite(t) ? new Date(t).getUTCFullYear() : null; };
/** A whole sentence that fits, ending on a clause rather than mid-thought: the first sentence, cut at a comma, "and" or "plus" when it is long. */
export function clause(value, max) {
  const t = clean(value ?? '');
  if (!t) return '';
  const sentence = (t.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? t).replace(/[.!?]+$/, '');
  if (sentence.length + 1 <= max) return `${sentence}.`;
  const room = sentence.slice(0, max);
  const at = Math.max(...[', ', '; ', ' and ', ' plus ', ' with ', ' who ', ' which '].map(m => room.lastIndexOf(m)));
  return at >= 30 ? `${room.slice(0, at).replace(/[,;:]+$/, '')}.` : cutAt(sentence, max);
}
// ── Whole lines (Krish's card line is never cut mid-phrase) ────────────────
// The first live 1.7.0 run cut lines at a word and ended them on "by.", "at.",
// "u.s." and "the executive.". A card line is now built only from whole pieces:
// a whole first sentence, a whole title, or the part of a title before a
// separator; a piece that would end on a joiner, an initial or an internal slug
// is dropped, and the known line alone stands.

/** Words a whole clause never ends on. */
export const JOINERS = new Set(['at', 'of', 'by', 'for', 'to', 'from', 'in', 'on', 'with', 'and', 'or', 'the', 'a', 'an', '&', 'plus', 'who', 'which', 'that', 'as']);
const ABBREVIATIONS = new Set(['mr', 'mrs', 'ms', 'dr', 'st', 'inc', 'ltd', 'co', 'corp', 'vs', 'etc', 'jr', 'sr', 'no', 'approx']);
/** An internal name (builder_economy, signal_noise) is Control Center's, never his. */
const SLUG = /\b[a-z0-9]+_[a-z0-9_]+\b/;
const SMALL_WORDS = new Set(['at', 'of', 'by', 'for', 'to', 'from', 'in', 'on', 'with', 'and', 'or', 'the', 'a', 'an', 'as', 'vs']);

/** Whether text ends whole: not on a joiner, a lone initial or a dangling sign, and holding no internal slug. */
export function endsWhole(text) {
  const t = clean(text ?? '').replace(/[.,;:!?]+$/, '');
  if (!t || SLUG.test(t)) return false;
  const last = t.split(' ').at(-1);
  if (JOINERS.has(last.toLowerCase()) || /[&+/\u2013\u2014-]$/.test(last) || /^\p{L}$/u.test(last)) return false;
  return true;
}

/** The first sentence, read past initials and abbreviations ("Led the U.S. launch", "Example Inc. and"). */
export function firstSentence(value) {
  const t = clean(value ?? '');
  const re = /[.!?](?=\s|$)/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(0, m.index);
    const word = before.split(' ').at(-1) ?? '';
    const next = t.slice(m.index + 1).trimStart();
    if (next && (/^\p{L}$/u.test(word) || word.includes('.') || ABBREVIATIONS.has(word.toLowerCase()) || !/^[\p{Lu}\d"'(]/u.test(next))) continue;
    return before;
  }
  return t.replace(/[.!?]+$/, '');
}

/** The first sentence with its full stop, only when it fits whole and ends whole; otherwise nothing. */
export function wholeSentence(value, max) {
  const s = firstSentence(value);
  return s && s.length + 1 <= max && endsWhole(s) ? `${s}.` : '';
}

const ROLE_SEPARATORS = [' | ', ' \u00b7 ', ' \u2013 ', ' \u2014 ', ' - ', ' @ ', ' at ', ', ', ' & ', ' and '];
/** Who they are as a whole field: "title at company", else the title, else the title up to its first separator; otherwise nothing. */
export function wholeRole(title, company, max) {
  const t = clean(title ?? ''), co = clean(company ?? '');
  const options = [
    t && co && !t.toLowerCase().includes(co.toLowerCase()) ? `${t} at ${co}` : '',
    t,
    ...ROLE_SEPARATORS.map(sep => t.includes(sep) ? t.slice(0, t.indexOf(sep)) : ''),
    t ? '' : co,
  ];
  for (const o of options) {
    const x = o.replace(/[.,;:\s]+$/, '');
    if (x.length >= 2 && x.length + 1 <= max && endsWhole(x)) return `${x}.`;
  }
  return '';
}

/** Raw lower-case record data ("chief marketing officer at u.s. example bank") in title case; anything with a capital is left as written. */
export function titleCase(value) {
  const t = clean(value ?? '');
  if (!/\p{L}/u.test(t) || t !== t.toLowerCase()) return t;
  return t.split(' ').map((w, i) => /\p{L}\.\p{L}/u.test(w) ? w.toUpperCase()
    : i > 0 && SMALL_WORDS.has(w) ? w
    : w.split('-').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join('-')).join(' ');
}

/** The last word on a line he reads: never longer than its place allows. */
export function cutClean(value, max) { return cutAt(value, max); }
/** Emails on record either way, or null when Control Center has not counted them. */
const mailCount = c => { const i = Number.isInteger(c?.email_inbound) ? c.email_inbound : null, o = Number.isInteger(c?.email_outbound) ? c.email_outbound : null; return i === null && o === null ? null : (i ?? 0) + (o ?? 0); };
/** How he knows them: "Known since 2021, last email Jun 2024." or "No emails between you on record." It never says no email where emails are counted, and never reads as no address. */
export function knownLine(c) {
  const since = yearOf(c?.known_since), last = monthYear(c?.email_last), n = mailCount(c);
  // No emails counted is not no address: the row may still offer one.
  const email = last ? `last email ${last}` : n ? `${n} email${n === 1 ? '' : 's'} on record` : 'no emails between you on record';
  return since ? `Known since ${since}, ${email}.` : `${email.charAt(0).toUpperCase()}${email.slice(1)}.`;
}
/** The known line when room is short: "Known since 2021.", else "Last email Jun 2024.", else the count, else "No emails between you on record." */
export function knownShort(c) {
  const since = yearOf(c?.known_since), last = monthYear(c?.email_last), n = mailCount(c);
  return since ? `Known since ${since}.` : last ? `Last email ${last}.` : n ? `${n} email${n === 1 ? '' : 's'} on record.` : 'No emails between you on record.';
}
const ASK_WORDS = {
  introduce: () => 'one introduction to a leader working out what AI should do for them',
  appear: () => 'a guest spot on their channel',
  partner: kind => kind === 'ai_trainer' ? 'a short call on pairing their AI training with Mindmake' : 'a working session for the leaders they back',
  teach: kind => `a session for their ${kind === 'student_educator' ? 'students' : 'leaders'}`,
  relationship: () => 'a catch-up call, nothing more',
  signal: () => 'a reply to their comment, with the one Mindmake link',
  buyer: () => 'the one ask on Mindmake\'s site, for a leader who can decide',
  // 5.14: the writer of a page AI assistants cite first for a Mindmake buyer question (src/stages/cited.mjs).
  cited: () => 'a short call with the person behind a page AI assistants cite first',
};
const BAND_WORDS = { under_1k: 'under 1,000', '1k_10k': '1,000 to 10,000', '10k_100k': '10,000 to 100,000', '100k_1m': '100,000 to 1 million', over_1m: 'over 1 million', unknown: 'not yet known' };
const reachWords = r => r?.value ? `${r.value.toLocaleString('en-GB')}, ${r.basis}` : `${BAND_WORDS[r?.band] ?? 'not yet known'}${r?.band && r.band !== 'unknown' ? `, ${r.basis}` : ''}`;

/**
 * What he reads before he decides (protocol 1.7.0): the line under the title
 * (who they are and why them, and how he knows them) and the brief a tap opens.
 * Written in code from what Control Center holds about them; nothing invented.
 */
export function caseFor({ c, name, company: rawCompany, ask, kind, reach, fit, serves, deal = null }) {
  const title = titleCase(cleanName(c?.current_title ?? c?.contacts?.title ?? c?.headline ?? ''));
  const company = titleCase(cleanName(rawCompany ?? ''));
  const role = title && company && !title.toLowerCase().includes(company.toLowerCase()) ? `${title} at ${company}` : title || company || '';
  const known = knownLine(c);
  // Why them: the first whole sentence of Control Center's hook, else of its why_them, never one naming an internal slug.
  // A judge's verdict or a prompt never stands in for one (factOf).
  const storyOf = room => leadFacts(c?.hook, room) || leadFacts(c?.why_them, room);
  const story = [c?.hook, c?.why_them].map(x => leadFacts(x, BRIEF_LINE_MAX).replace(/\.$/, '')).find(Boolean) ?? '';
  let because;
  if (ask === 'relationship') {
    const last = monthYear(c?.email_last) ?? monthYear(c?.contacts?.last_touch_at);
    // 5.13: a Pipeline deal gone quiet says so, never "a close tie" of someone who is not one.
    const head = deal ? `A deal gone quiet (${dealState(deal)})${last ? `, last in touch ${last}` : ''}.` : `A close tie gone quiet${last ? ` since ${last}` : ''}.`;
    const who = wholeRole(title, company, BECAUSE_MAX - head.length - 1);
    because = who ? `${head} ${who}` : head;
  } else {
    // Who they are and why them in one whole piece, then how he knows them. When both will not
    // fit, the piece stays whole and the known line shortens; a piece that will not fit whole is
    // dropped, and the known line alone is better than a broken one.
    const short = knownShort(c);
    const room = BECAUSE_MAX - short.length - 1;
    const why = storyOf(room) || wholeRole(title, company, room);
    because = !why ? (known.length <= BECAUSE_MAX ? known : short)
      : why.length + 1 + known.length <= BECAUSE_MAX ? `${why} ${known}` : `${why} ${short}`;
  }
  const askLine = `The ask: ${ASK_WORDS[ask]?.(kind) ?? 'one note'}.${serves ? ` It serves this week's goal: ${serves.replace(/[.!?]+$/, '')}.` : ''}`;
  const brief = [
    clause(`${name}${role ? `, ${role}` : ''}`, BRIEF_LINE_MAX),
    // The same facts as the full card's known line (1.8.0), so the two never disagree.
    knownWords(c).length <= BRIEF_LINE_MAX ? knownWords(c) : mailWords(c),
    ...(story ? [cutClean(`${story}.`, BRIEF_LINE_MAX)] : []),
    askLine,
    // A tie or a buyer is a relationship, not an audience: no reach line. A fit Control Center has not scored is not said.
    ...(['relationship', 'buyer'].includes(ask) ? [] : [clause(`Reach: ${reachWords(reach)}`, BRIEF_LINE_MAX)]),
    ...(Number.isFinite(fit) ? [`Mindmake fit ${fit} of 100, as Control Center scores it.`] : []),
  ].filter(Boolean);
  return { because, brief: brief.slice(0, 6).map(l => cutClean(l, BRIEF_LINE_MAX)) };
}

// ── The full card (protocol 1.8.0) ────────────────────────────────────────
// Krish, 2026-10-27: "None of these one-sentence actions mean anything to me.
// I need to be fully in the know as to who they are, why I'm getting in touch
// with them, what benefit I would have, and what angles to take." A tap on a
// card opens the whole case, every part whole sentences from the record, and a
// suggestion whose card cannot say who they are and why them is held, not shown.

/** A deal gone quiet in plain words: "parked", or "closed: went quiet" or "closed: timing". Pure. */
export function dealState(d) {
  if (/^parked$/i.test(String(d?.stage ?? ''))) return 'parked';
  const why = String(d?.closed_reason ?? '').trim().toLowerCase();
  return why ? `closed: ${why}` : 'closed';
}
/** A deal is quiet once nothing is on record for this long: shorter than a tie's 90 days, as a deal had a next step. */
export const DEAL_QUIET_DAYS = 30;

export const CARD_WHO_MAX = 320;
export const CARD_LINE_MAX = 240;
export const CARD_LINES = 3;
export const CARD_ANGLE_TITLE_MAX = 60;
export const CARD_SOURCES = 6;
/** A card never carries a way to reach someone: Control Center refuses a profile, an address or a number. */
export const NOT_A_SOURCE = /linkedin\.com\/in\/|mailto:|wa\.me\/|tel:/i;
// ── Facts, not notes (the first live 1.8.0 run, 2026-10-27) ─────────────────
// The record's prose was written for other jobs: Control Center's judge left
// notes on what it could not find and on whether someone is a buyer or a
// vendor, and the guest scout wrote hooks as prompts for an interviewer. A card
// he decides from says only the facts: a judge's note or an instruction is
// dropped, and a prompt is cut back to the fact before it.

/** Control Center's own judging prose, not a reason: what is missing, or whether they are a buyer, partner or vendor. */
export const JUDGE_NOTE = /\b(there (?:is|are) no|no recent|in the provided data|not available|no readable|rather than an?\b|prospective (?:partner|vendor|client|buyer)|potential (?:technology )?partner|direct client|primary buyer|partner or vendor)/i;
/** A verdict on whether they fit, never a fact about them (the second live 1.8.0 run: "Not a fit for mindmake since his business isn't AI-related"). */
export const VERDICT = new RegExp([
  String.raw`\b(?:not|no|isn'?t|is not|poor|weak|low|limited|unclear|direct|strong|good|clear|natural|obvious|perfect|great)\s+(?:an?\s+)?(?:clear\s+|direct\s+|strong\s+|good\s+|real\s+)?fit\b`,
  String.raw`\b(?:doesn'?t|does not|won'?t|wouldn'?t|would not)\s+fit\b`,
  String.raw`\bnot\s+(?:an?\s+)?(?:good\s+|strong\s+)?match\b`,
  String.raw`\b(?:isn'?t|is not|aren'?t|are not|not)\s+(?:ai|a\.i\.)[- ](?:related|focused|native)\b`,
  String.raw`\bnot\s+(?:directly\s+|very\s+|particularly\s+|especially\s+)?relevant\b`,
  String.raw`\brelevant if\b`,
  String.raw`\bthe operator\b`,
  String.raw`\b(?:icp|ideal customer)\b`,
  String.raw`\bscor(?:e|es|ed|ing)\b`,
  String.raw`\bunlikely\s+(?:buyer|to buy|fit|prospect)\b`,
  String.raw`\b(?:buying|hiring|budget)\s+(?:signals?|triggers?)\b`,
  String.raw`\bjumping-off point\b`,
  String.raw`\bfor mindmake\b`,
].join('|'), 'i');
/** Where a fact gives way to a judge's clause: "…, though their website shows no hiring triggers." */
const CONTRAST = /,\s+(?:though|although|but|however|while|yet)\s+|;\s+/i;
/** An instruction to whoever writes the note, never a fact about them. */
export const INSTRUCTION = /\b(reference a specific|if one is known|if known|if any is known)\b/i;
/** Where a fact turns into a prompt for the interviewer: "…, worth asking him to unpack on the podcast." */
export const PROMPT_CUT = /,?\s+(?:which is\s+)?(?:curious\s+(?:what|how|whether|about|to)|worth\s+(?:asking|comparing|referencing|discussing|exploring|raising|mentioning|probing|digging)|could make for a good|would make (?:for )?a good|makes for a good|ask(?:ing)?\s+(?:him|her|them)\b)/i;

/** One sentence as a fact he can read: the part before a prompt, or '' for a judge's note, an instruction, a slug or a fragment that ends on a joiner. */
export function factOf(sentence) {
  let t = plain(sentence).replace(/[.!?]+$/, '');
  const note = x => JUDGE_NOTE.test(x) || VERDICT.test(x) || INSTRUCTION.test(x);
  if (!t || SLUG.test(t)) return '';
  // A judge's clause after a fact is cut off; a sentence that is only a verdict is dropped whole.
  if (note(t)) { const head = t.split(CONTRAST)[0]; if (head === t || note(head)) return ''; t = head; }
  const fact = t.split(PROMPT_CUT)[0].replace(/[,;:\s]+$/, '');
  return fact.length >= 12 && endsWhole(fact) ? fact : '';
}
/** Up to `n` facts from a text, in order, that fit `max` together, each a whole sentence with its full stop; a note or an instruction is passed over. */
export function leadFacts(value, max, n = 1) {
  const out = [];
  for (const s of sentences(value)) {
    const f = factOf(s);
    if (!f) continue;
    const next = [...out, `${f}.`].join(' ');
    if (next.length > max) break;
    out.push(`${f}.`);
    if (out.length === n) break;
  }
  return out.join(' ');
}

/**
 * The fact test (plan section 3, card grammar), extending factOf: whether one
 * sentence from a record is a fact he can read whole, and if not, why. factOf
 * cuts a sentence back to the fact it holds; this says whether anything had
 * to be cut, so a card line that carries record prose past its fact is caught
 * after the fact as well as filtered before it. Also catches a dash or a cut
 * ("..."), which factOf never sees because it reads plain text. Pure.
 */
export function factTest(sentence) {
  const raw = String(sentence ?? '');
  if (/[\u2014\u2013]/.test(raw)) return { ok: false, reason: 'dash' };
  if (/\.{3}|\u2026/.test(raw)) return { ok: false, reason: 'ellipsis' };
  const t = plain(raw).replace(/[.!?]+$/, '');
  if (!t) return { ok: false, reason: 'empty' };
  if (SLUG.test(t)) return { ok: false, reason: 'slug' };
  if (JUDGE_NOTE.test(t)) return { ok: false, reason: 'judge_note' };
  if (VERDICT.test(t)) return { ok: false, reason: 'verdict' };
  if (INSTRUCTION.test(t)) return { ok: false, reason: 'instruction' };
  if (PROMPT_CUT.test(t)) return { ok: false, reason: 'prompt' };
  if (!endsWhole(t)) return { ok: false, reason: 'fragment' };
  if (t.length < 12) return { ok: false, reason: 'short' };
  return { ok: true, reason: null };
}

// A channel someone owns, named in their own record. Followers alone are an
// audience, not a channel, and a hook that says "worth asking on the podcast"
// means his podcast, not theirs: only a record saying they host, run, write or
// present it counts (the first live run offered a CMO with a profile following
// because "podcast" and "shows up" appeared in prompts).
const MEDIA = '(?:podcasts?|newsletters?|youtube channel|youtube|substack|(?:a|the|own|weekly|daily|tv|radio|talk)\\s+shows?|publications?|magazines?|blogs?|columns?|vodcasts?|webcasts?|video series)';
/** The ways a record says someone owns a channel. */
export const OWNS_CHANNEL = [
  new RegExp(`\\b(?:hosts?|hosted|co-hosts?|co-hosted|runs|ran|presents|presented|publishes|published|writes|wrote|edits|edited|founded|launched|produces|produced|started)\\b[^.|]{0,60}?\\b${MEDIA}\\b`, 'i'),
  new RegExp(`\\b(?:his|her|their)\\s+(?:own\\s+|weekly\\s+|daily\\s+|monthly\\s+)?(?:${MEDIA}|shows?)\\b`, 'i'),
  /\b(?:[Hh]ost|[Cc]o-host|[Pp]resenter|[Ee]ditor|[Ee]ditor-in-chief|[Pp]ublisher|[Cc]olumnist|[Jj]ournalist|[Aa]nchor)\s+(?:of|at)\s+(?:[Tt]he\s+)?\p{Lu}/u,
  /\b(?:[Rr]uns|[Ff]ounded|[Ll]aunched|[Pp]ublishes|[Ee]dits|[Hh]osts)\s+(?:The\s+)?\p{Lu}[\w'&-]*(?:\s+\p{Lu}[\w'&-]*)*\s+(?:Weekly|Daily|Report|Review|Journal|Times|Post|Show|Podcast|Newsletter|Digest|Brief|Letter)\b/u,
];
/** A role that is itself a channel: their title says they host, present, edit or report. */
const MEDIA_ROLE = /\b(host|co-host|presenter|editor|editor-in-chief|columnist|journalist|anchor|podcaster|broadcaster)\b/i;

/** Record prose as he reads it: no em or en dash, no space before a comma, no doubled commas. */
export function plain(value) {
  return plainWords(clean(String(value ?? '').replace(/\s*[\u2014\u2013]\s*/g, ', ')).replace(/\s+([,.;:!?])/g, '$1').replace(/,(\s*,)+/g, ',').replace(/^[,\s]+/, ''));
}
/** Every whole sentence of a text, in order, read past initials and abbreviations. */
export function sentences(value) {
  let t = plain(value);
  const out = [];
  while (t) {
    const s = firstSentence(t);
    if (!s) break;
    out.push(s);
    t = t.slice(s.length).replace(/^[.!?]+/, '').trim();
  }
  return out;
}
/** Up to `n` whole sentences from the start of a text that fit `max` together, each ending whole; '' when the first will not. */
export function leadSentences(value, max, n = 1) {
  const out = [];
  for (const s of sentences(value)) {
    if (!endsWhole(s) || SLUG.test(s)) break;
    const next = [...out, `${s}.`].join(' ');
    if (next.length > max) break;
    out.push(`${s}.`);
    if (out.length === n) break;
  }
  return out.join(' ');
}
/** Whether their record names a channel they own (a podcast, newsletter, show, publication), read only from the facts before any prompt. */
export function hasChannel(c) {
  const facts = [c?.who, c?.hook, c?.why_them].filter(x => typeof x === 'string').flatMap(t => sentences(t).map(x => x.split(PROMPT_CUT)[0]));
  const titles = [c?.current_title, c?.contacts?.title, c?.headline].filter(x => typeof x === 'string');
  return facts.some(f => OWNS_CHANNEL.some(re => re.test(f))) || titles.some(t => MEDIA_ROLE.test(t) || OWNS_CHANNEL.some(re => re.test(t)));
}
// ── The channel by name (the second live 1.8.0 run) ──────────────────────
// "Ask to go on their channel" told him nothing, and offered a co-host of his
// own show a guest spot on it. An appearance now names the show it is on, read
// from the record's facts or a cited answer, and his own shows are never one.

const NAME_WORD = String.raw`(?:\p{Lu}[\p{L}\d'\u2019&.-]*|\d[\p{L}\d]*)`;
const NAME_RUN = String.raw`${NAME_WORD}(?:\s+(?:&|and|of|the|for|on|in|${NAME_WORD}))*`;
const MEDIA_NOUN = '(?:[Pp]odcast|[Nn]ewsletter|[Ss]how|[Vv]odcast|[Ww]ebcast|[Ss]eries|[Mm]agazine|[Bb]log|[Cc]olumn|[Rr]adio [Ss]how)';
/** The ways a fact names a channel someone owns: quoted after a hosting verb, a name before "podcast", "host of" a name, or a verb before a publication's name. */
const SHOW_NAMES = [
  { re: new RegExp(String.raw`\b(?:hosts?|hosting|hosted|co-hosts?|co-hosting|co-hosted|runs|running|presents|presenting|publishes|writes|writing|edits|editing|founded|launched|produces|started)\s+(?:the\s+)?['"\u2018\u201c]([^'"\u2019\u201d]{3,60})['"\u2019\u201d]`, 'u') },
  { re: new RegExp(String.raw`\b(?:[Hh]ost|[Cc]o-host|[Pp]resenter|[Ee]ditor|[Ee]ditor-in-chief|[Pp]ublisher)\s+(?:of|at)\s+(${NAME_RUN})`, 'u') },
  { re: new RegExp(String.raw`\b(?:[Rr]uns|[Ff]ounded|[Ll]aunched|[Pp]ublishes|[Ee]dits|[Hh]osts)\s+((?:The\s+)?${NAME_WORD}(?:\s+${NAME_WORD})*\s+(?:Weekly|Daily|Report|Review|Journal|Times|Post|Show|Podcast|Newsletter|Digest|Brief|Letter))\b`, 'u') },
  { re: new RegExp(String.raw`(?:^|[^\p{L}])(${NAME_RUN}?)\s+(${MEDIA_NOUN})\b`, 'u'), noun: true },
  { re: new RegExp(String.raw`\b(?:hosts|co-hosts|hosted|co-hosted|hosting|co-hosting|presents|presented)\s+(${NAME_RUN})`, 'u') },
];
const LEADING = /^(?:(?:His|Her|Their|Its|Our|My|A|An|He|She|They|And|Of|For|On|In|(?:Co-)?[Hh]osts|Runs|Presents|Publishes|Edits|Writes)\s+(?:the\s+)?)+/;
const TRAILING = /(?:\s+(?:&|and|of|the|for|on|in))+$/i;
/** A channel's name as written, or '' when the words are no name: a sentence opener, a pronoun, a lone word. */
function showName(raw, noun = '') {
  const n = clean(String(raw ?? '')).replace(LEADING, '').replace(TRAILING, '').replace(/[.,;:]+$/, '');
  // One word before a lower-case "podcast" is a kind of podcast ("B2B podcast advertising"), not its name.
  if (noun && !/^\p{Lu}/u.test(noun) && n.split(' ').length < 2) return '';
  const named = noun && /^\p{Lu}/u.test(noun) && !new RegExp(`\\b${noun}$`, 'i').test(n) ? `${n} ${noun}` : n;
  return named.length >= 3 && named.length <= 60 && /\p{Lu}|\d/u.test(named.charAt(0)) && !/^(?:The|This|That|Their|His|Her)$/.test(named) ? named : '';
}
/** The first channel a text names, or ''. */
export function showIn(text) {
  for (const sentence of sentences(text)) {
    const fact = sentence.split(PROMPT_CUT)[0];
    for (const { re, noun } of SHOW_NAMES) {
      const m = re.exec(fact);
      const name = m ? showName(m[1], noun ? m[2] : '') : '';
      if (name) return name;
    }
  }
  return '';
}
/** The answer Control Center ran for what channel someone owns, if any (channel:<contact>:<month>). */
export function channelAnswerOf(research, id) {
  return (Array.isArray(research) ? research : []).find(r => r?.kind === 'question' && r.status === 'answered' && typeof r.request_id === 'string' && r.request_id.startsWith(`channel:${id}:`)) ?? null;
}
/** The channel someone owns, by name: from a cited answer first, then their titles, then the record's facts. '' when none is named. */
export function showOf(c, research = []) {
  const asked = channelAnswerOf(research, c?.contact_id);
  return [asked?.answer, c?.current_title, c?.contacts?.title, c?.headline, c?.who, c?.hook, c?.why_them].map(showIn).find(Boolean) ?? '';
}
/** Krish's own shows, by name or by Control Center's own slug (signal_noise): an appearance on one is no appearance (Ruling, Krish, 2026-10-27). */
export const OWN_SHOW = /\b(?:signal\s*(?:&|and|\+)\s*noise|signal_noise|signalandnoise(?:\.ai)?|make[\s_]*your[\s_]*mind[\s_]*up|makeyourmindup(?:\.ai)?)\b/i;
/** Whether anything held about them, or the answer about their channel, names one of his own shows. */
export function onOwnShow(c, research = [], show = '') {
  const asked = channelAnswerOf(research, c?.contact_id);
  return [show, asked?.answer, c?.current_title, c?.contacts?.title, c?.headline, c?.current_company, c?.contacts?.company, c?.who, c?.hook, c?.why_them, ...(Array.isArray(c?.roles) ? c.roles : [])]
    .some(x => typeof x === 'string' && OWN_SHOW.test(x));
}

/** What a channel or a person's work is about, from a small fixed list, most specific first; null when nothing says. */
export const TOPICS = [
  ['advertising', /\b(advertis\w*|adtech|ad tech|programmatic|media buying|agenc(?:y|ies))\b/i],
  ['marketing', /\b(marketing|martech|brand(?:ing|s)?|cmo|content strategy|customer experience|cx)\b/i],
  ['talent', /\b(recruit\w*|talent|hiring|human resources|hr|workforce|executive search|careers?)\b/i],
  ['venture', /\b(venture|vc|startups?|fundrais\w*|portfolio compan(?:y|ies))\b/i],
  ['finance', /\b(financ\w*|wealth|bank(?:s|ing)?|money|fintech|invest(?:ing|ment|or)s?)\b/i],
  ['retail', /\b(retail|e-?commerce|commerce|consumer goods)\b/i],
  ['media', /\b(media|publish\w*|journalis\w*|broadcast\w*|news|entertainment|sports?)\b/i],
  ['education', /\b(education|universit(?:y|ies)|schools?|students?|learning|teach\w*)\b/i],
  ['health', /\b(health\w*|medical|pharma\w*|clinical)\b/i],
  ['technology', /\b(software|saas|data|cloud|engineering|cyber\w*|infrastructure|privacy)\b/i],
  ['leadership', /\b(leadership|ceos?|executives?|boards?|management)\b/i],
];
/** The topic of a suggestion: what its channel is about when it is one, else what the person's work is about; null when nothing on record says. */
export function topicOf(c, show = '') {
  const facts = [c?.who, c?.hook, c?.why_them].filter(x => typeof x === 'string').flatMap(t => sentences(t).map(x => factOf(x))).filter(Boolean);
  const own = show ? facts.filter(f => f.includes(show)) : [];
  for (const text of [[show, ...own].join(' | '), [c?.current_title, c?.contacts?.title, c?.headline, ...facts].filter(x => typeof x === 'string').join(' | ')]) {
    const hit = text.trim() ? TOPICS.find(([, re]) => re.test(text)) : null;
    if (hit) return hit[0];
  }
  return null;
}

const countOf = v => Number.isInteger(v) && v >= 0 ? v : null;
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
const SOURCE_WORDS = [[/^gmail/, 'your Gmail'], [/^linkedin/, 'your LinkedIn connections'], [/^phone_address_book$/, 'your phone contacts'], [/^instagram/, 'Instagram'], [/^meta_export$/, 'Facebook']];
const joinWords = list => list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
/** Where he has them, in plain words: "your Gmail and your LinkedIn connections". Enrichment sources are not where he knows them from. */
export function viaWords(list) {
  const words = [];
  for (const s of Array.isArray(list) ? list : []) {
    const w = SOURCE_WORDS.find(([re]) => re.test(String(s)))?.[1];
    if (w && !words.includes(w)) words.push(w);
  }
  return joinWords(words);
}
/** The emails each way, said once and never contradicted: a count of zero is said as none, an unknown count is not said at all. */
export function mailWords(c) {
  const inn = countOf(c?.email_inbound), out = countOf(c?.email_outbound), last = monthYear(c?.email_last);
  if (inn > 0 && out > 0) return `You have emailed each other ${inn + out} times (they wrote ${inn}, you wrote ${out})${last ? `; the last was ${last}` : ''}.`;
  if (out > 0 && inn === 0) return `You have written to them ${times(out)}${last ? `, last in ${last}` : ''}, and they have not written back.`;
  if (inn > 0 && out === 0) return `They have written to you ${times(inn)}${last ? `, last in ${last}` : ''}, and you have not written back.`;
  if (inn === 0 && out === 0) return 'No emails between you yet.';
  if (out > 0) return `You have written to them ${times(out)}${last ? `; the last email was ${last}` : ''}.`;
  if (inn > 0) return `They have written to you ${times(inn)}${last ? `; the last email was ${last}` : ''}.`;
  return last ? `The last email between you was ${last}.` : 'No emails between you on record.';
}
/** How he knows them: since when and through what, then the emails each way. */
export function knownWords(c) {
  const since = yearOf(c?.known_since), via = viaWords(c?.source_list);
  const head = since && via ? `Known since ${since}, through ${via}.` : since ? `Known since ${since}.` : via ? `Through ${via}.` : '';
  const mail = mailWords(c);
  const both = [head, mail].filter(Boolean).join(' ');
  return both.length <= CARD_LINE_MAX ? both : mail;
}
const BAND_PHRASE = { under_1k: 'under 1,000', '1k_10k': '1,000 to 10,000', '10k_100k': '10,000 to 100,000', '100k_1m': '100,000 to 1 million', over_1m: 'over 1 million' };
/** A reach as he would say it: "52,000 listeners a month, from a cited answer", a band in words, or null when it is not known. */
export function reachPhrase(r) {
  if (r?.value) return `${r.value.toLocaleString('en-GB')} ${r.basis}`;
  return BAND_PHRASE[r?.band] ? `${BAND_PHRASE[r.band]} ${r.basis}` : null;
}
const within = (line, max = CARD_LINE_MAX) => line && line.length <= max ? line : '';
const AI_WORDS = /\b(ai|a\.i\.|artificial intelligence|genai|agents?|agentic|machine learning|llms?)\b/i;
const DAYS = 86400000;

// ── Typed facts (protocol 1.10.0) ──────────────────────────────────────────
// Control Center serves what it holds about each person as facts[], each
// { kind, text, source_url, observed_at }, never its own prose. A card line is
// the engine's whole sentence around one fact; a fact Control Center had to
// clip, or one with a dash, is never shown cut. How he knows them (the known
// line) already says the emails and since when, so those kinds are not
// repeated here.

/** The fact kinds a why line is built from, in the order they are used. */
export const FACT_LINE_KINDS = ['post', 'role_change', 'shared_employer'];
/** At most this many why lines come from facts, so the record's best reason still has room. */
export const FACT_LINES_MAX = 2;
// The raw text is checked: clean() would turn a dash or an ellipsis into something that reads whole.
const factText = f => (f && typeof f.text === 'string' && FACT_LINE_KINDS.includes(f.kind) && !/\.{3}|\u2026|[\u2013\u2014]/.test(f.text) ? clean(f.text) : '');

/** One fact as a whole card sentence to him, or '' when it cannot be said whole. Pure. */
export function factLine(f) {
  const t = factText(f);
  if (!t) return '';
  let line = '';
  if (f.kind === 'post') {
    // A post is only said with the page it can be checked on.
    const quote = /^Posted: "(.+)"$/.exec(t)?.[1]?.replace(/[.!?]+$/, '');
    if (!quote || typeof f.source_url !== 'string' || !/^https:\/\/\S+$/.test(f.source_url) || NOT_A_SOURCE.test(f.source_url)) return '';
    const when = monthYear(f.observed_at);
    line = `They posted${when ? ` in ${when}` : ''}: "${quote}."`;
  } else if (f.kind === 'role_change') {
    line = `They ${lower1(t.replace(/[.!?]+$/, ''))}.`;
  } else {
    // shared_employer: Control Center says it about Krish; the card speaks to him.
    line = `${t.replace(/^Works at /, 'They work at ').replace(/^Has worked at /, 'They have worked at ').replace(/\bwhere Krish also worked\b/, 'where you also worked').replace(/[.!?]+$/, '')}.`;
    if (!/^They /.test(line)) return '';
  }
  return line.length <= CARD_LINE_MAX && endsWhole(line.replace(/"[^"]*"/g, 'quoted')) ? line : '';
}

/** The why lines from a person's facts, in FACT_LINE_KINDS order, at most FACT_LINES_MAX. Pure. */
export function factLines(facts) {
  const list = Array.isArray(facts) ? facts : [];
  const out = [];
  for (const kind of FACT_LINE_KINDS) for (const f of list) {
    if (out.length >= FACT_LINES_MAX) return out;
    if (f?.kind !== kind) continue;
    const l = factLine(f);
    if (l && !out.includes(l)) out.push(l);
  }
  return out;
}

/** Each post a fact line names, as a card source: the post's own page. Pure. */
export function factSources(facts) {
  return (Array.isArray(facts) ? facts : [])
    .filter(f => f?.kind === 'post' && factLine(f))
    .map(f => ({ label: `Their post${monthYear(f.observed_at) ? `, ${monthYear(f.observed_at)}` : ''}`, url: f.source_url }));
}

/**
 * Why them, and why now: whole sentences from the record, the most specific first. `lead` lines a stage already
 * knows are the reason (a warm buyer's cited trigger and why this person, src/stages/pilots.mjs) come first.
 */
export function whyLines(c, { ask, quietSince, company, profile, at, lead = [] }) {
  const lines = [];
  const add = s => { if (s && s.length <= CARD_LINE_MAX && !lines.some(l => l.slice(0, 40).toLowerCase() === s.slice(0, 40).toLowerCase())) lines.push(s); };
  for (const l of Array.isArray(lead) ? lead : []) add(typeof l === 'string' ? l : '');
  if (ask === 'relationship' && quietSince) add(`A close tie, and nothing between you since ${quietSince}.`);
  // What Control Center holds as facts comes before its prose (1.10.0).
  for (const l of factLines(c?.facts)) add(l);
  add(leadFacts(c?.hook, CARD_LINE_MAX));
  add(leadFacts(c?.why_them, CARD_LINE_MAX));
  if (company?.why_now) add(leadFacts(company.why_now, CARD_LINE_MAX));
  // A recent public post about AI is a reason now; selling AI is not his buyer's signal.
  const [stance, ...rest] = String(c?.intent_summary ?? '').split(/\s+[\u2014\u2013-]\s+/);
  const posted = Date.parse(c?.last_post_at ?? '');
  if (rest.length && AI_WORDS.test(c.intent_summary) && !/^selling\b/i.test(stance.trim()) && Number.isFinite(posted) && Date.parse(at) - posted <= 120 * DAYS) {
    const said = leadFacts(rest.join(' - '), CARD_LINE_MAX - 30);
    if (said) add(`They posted in ${monthYear(c.last_post_at)}: ${said}`);
  }
  for (const s of sentences(profile).slice(1)) { const f = factOf(s); add(f ? `${f}.` : ''); }
  return lines.slice(0, CARD_LINES);
}

/** A reach that counts the people a session would be for: members, a portfolio, attendees, learners. */
export const GATHERED = /\b(members?|portfolio|compan(?:y|ies)|founders?|attendees?|leaders?|chief executives|ceos?|executives?|students?|learners?|alumni|delegates?)\b/i;
/** A reach that counts a channel's audience: listeners, subscribers, viewers, readers. */
export const AUDIENCE = /\b(listeners?|subscribers?|viewers?|readers?|downloads?|audience)\b/i;
/** Their reach in its own words, never as the room a yes puts him in: "Example Board reaches 52,000,000 people…", "Avery has 1,000 to 10,000 followers…". */
export function reachSentence(reach, name, company) {
  const rp = reachPhrase(reach);
  if (!rp) return '';
  return within(/\bfollowers?\b/i.test(reach?.basis ?? '') ? `${first(name)} has ${rp}.` : `${company || first(name)} reaches ${rp}.`);
}

/** What a yes gets him, by the ask, then the goal it serves word for word. Numbers only where sourced, and each said as what it is. */
export function gainLines({ ask, kind, name, reach, fit, serves, company = '', show = '' }) {
  const rp = reachPhrase(reach);
  const f = first(name);
  const basis = reach?.basis ?? '';
  const theirs = reachSentence(reach, name, company);
  // A number goes in the line only when it counts that room; otherwise it is its own sentence.
  const room = (line, counts) => rp && counts.test(basis) ? [within(`${line}: ${rp}.`) || `${line}.`] : [`${line}.`, theirs];
  const lead = {
    introduce: () => [`One introduction from ${f} puts you in front of a leader working out what AI should do for them, the buyer Mindmake serves.`, theirs],
    relationship: () => [`A warm catch-up with a close tie Control Center scores ${fit} of 100 for Mindmake fit; it can turn into an advisory conversation.`],
    // The show by name, and its audience only where the figure counts its audience.
    appear: () => rp && AUDIENCE.test(basis) && !/\bfollowers?\b/i.test(basis) ? room(`A guest spot on ${show || 'their channel'}, in front of its audience`, AUDIENCE) : [`A guest spot on ${show || 'their channel'}.`, theirs],
    teach: () => room(`A session in front of their ${kind === 'student_educator' ? 'students' : 'leaders'}`, GATHERED),
    partner: () => kind === 'ai_trainer'
      ? room('A partner in front of the people they train', GATHERED)
      : room(`A working session for the leaders ${company ? `${company} backs or gathers` : 'they back or gather'}`, GATHERED),
    signal: () => ['A reply to someone who has said in public they have the problem Mindmake works on.'],
    buyer: () => [`One reply could be a first meeting with ${f}, a leader who can move the decision.`],
    cited: () => [`A conversation with the person behind a page AI assistants cite first when buyers ask what Mindmake works on; it can lead to a mention there.`],
  }[ask]?.() ?? [];
  const goal = serves ? within(`It serves this week's goal: ${serves.replace(/[.!?]+$/, '')}.`) : '';
  return [...lead.map(l => within(l)).filter(Boolean).slice(0, CARD_LINES - (goal ? 1 : 0)), ...(goal ? [goal] : [])];
}

/** The fact from their record he can open with: the first one before any prompt, or '' when the record has none. */
export function openerOf(c) {
  for (const s of [...sentences(c?.hook), ...sentences(c?.why_them)]) {
    const f = factOf(s);
    if (f && f.length <= 160) return f;
  }
  return '';
}
/** How to open, as a sentence that always reads: the fact quoted whole, else their work at the company, else nothing. */
export function openLine(c, company) {
  const fact = openerOf(c);
  return fact ? `Open with what you know: ${fact}.` : company ? `Open with their work at ${company}.` : '';
}

/**
 * The angles to take: each titled with Mindmake's own words as the canon
 * holds them this run, and tied to this person's record. Nothing about
 * Mindmake is said that the canon does not say.
 */
export function angleLines({ ask, kind, name, c, company, canon }) {
  const f = first(name);
  const open = openLine(c, company);
  const fact = openerOf(c);
  const site = canon?.site ?? {};
  // The fact to open with matters more than the quote: when both will not fit, the quote gives way.
  const brain = { title: 'Build your AI brain', specific: !!open, line: within(`${open ? `${open} ` : ''}Then the brain door, in the site's words: "${canon.brain}"`) || (open ? within(`${open} Then the brain door.`) : '') || `The brain door, in the site's words: "${canon.brain}"` };
  const intern = site.headline && site.problem && site.answer ? { title: site.headline.replace(/[.!?]+$/, ''), line: within(`Ask how ${f} uses AI today, then the site's two lines: "${site.problem}" "${site.answer}"`) } : null;
  // A partner's angles are tied to them: their company or what they do, never the same line on every card. The
  // Talk door leads (Ruling, Krish, 2026-12-09: partner rows lead with AI Chief of Staff, read live from the canon,
  // AI brain second); the business door retired on 28 November and is never offered.
  const talkDoor = canon?.talk ?? null;
  const talk = talkDoor ? { title: talkDoor.name, specific: !!company, line: within(`For the leaders ${company ? `${company} backs or runs` : 'they back or run'}: the ${talkDoor.name} door${talkDoor.for ? `, where ${talkDoor.for}` : ''}.`) } : null;
  const trained = site.headline && site.problem && site.answer ? { title: site.headline.replace(/[.!?]+$/, ''), specific: !!(company || fact), line: within(`Ask what the people ${company || f} trains do with AI once the course ends, then the site's two lines: "${site.problem}" "${site.answer}"`) } : null;
  const publication = { title: canon.publication.name, line: within(`Point them to ${canon.publication.name} first, at ${canon.publication.url}, so they know what you write before they say yes.`) };
  const start = { title: canon.ask.label, line: within(`The one ask, for a leader with a live problem: ${canon.ask.description}. ${canon.ask.url}`) };
  const reply = { title: 'Build your AI brain', line: within(`Reply to what they said first. Then the brain door, in the site's words: "${canon.brain}"`) };
  const order = {
    relationship: [intern, brain],
    introduce: [brain, start],
    partner: kind === 'ai_trainer' ? [brain, trained] : [talk, brain],
    appear: [publication, brain],
    teach: [intern, publication, brain],
    signal: [reply, start],
    buyer: [start, brain],
    cited: [brain, start],
  }[ask] ?? [brain];
  const out = [];
  for (const a of order) {
    if (!a || !a.line || a.title.length > CARD_ANGLE_TITLE_MAX || out.some(x => x.title === a.title)) continue;
    out.push(a);
  }
  // A partner card with nothing known about them gets one angle, never generic lines over again.
  const kept = ask === 'partner' ? (out.some(a => a.specific) ? out.filter(a => a.specific) : out.slice(0, 1)) : out;
  return kept.slice(0, CARD_LINES).map(({ title, line }) => ({ title, line }));
}

/** At most this many research pages on one card. */
export const RESEARCH_PAGES = 4;
/** A page's site as he would say it: "example.org". */
export function hostOf(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } }
/** Where the card's facts came from: public pages only, deduped, never a profile or an address. */
export function sourceLinks({ reach, research = [], id, domain, company, extra = [] }) {
  const out = [];
  const add = (label, url) => {
    if (typeof url !== 'string' || !/^https:\/\/\S+$/.test(url) || url.length > 2000 || NOT_A_SOURCE.test(url) || out.some(s => s.url === url)) return;
    const l = fitTitleWithin(80, clean(label));
    if (l) out.push({ label: l, url });
  };
  if (reach?.source_url) add(`Reach: ${reach.basis}${reach.as_of ? `, ${reach.as_of.slice(0, 10)}` : ''}`, reach.source_url);
  // Each research page by its own title, else its site: "Research, 2026-10-27" five times told him nothing.
  let pages = 0;
  for (const r of research.filter(r => r?.subject_ref === `contact:${id}` && r.status === 'answered')) {
    for (const e of Array.isArray(r.evidence) ? r.evidence : []) {
      if (pages >= RESEARCH_PAGES) break;
      const before = out.length;
      add(typeof e?.title === 'string' && e.title.trim() ? e.title : hostOf(e?.url), e?.url);
      if (out.length > before) pages += 1;
    }
  }
  for (const e of extra) add(e.label, e.url);
  if (typeof domain === 'string' && /^(?=.{4,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/i.test(domain)) add(`${company || domain} website`, `https://${domain.toLowerCase()}`);
  return out.slice(0, CARD_SOURCES);
}

/** A profile answer Control Center ran for this person, if any. */
export function profileOf(research, id) {
  return (Array.isArray(research) ? research : []).find(r => r?.kind === 'question' && r.status === 'answered' && typeof r.request_id === 'string' && r.request_id.startsWith(`profile:${id}:`)) ?? null;
}

/**
 * The full card for one row suggestion, or null when it cannot say who they
 * are and why them: a thinner row is better than a card that says nothing.
 */
export function cardFor({ c, id, name, title, company, ask, kind, reach, fit, serves, canon, research = [], companyRow = null, quietSince = null, at, extraSources = [], show = '', lead = [] }) {
  const profile = profileOf(research, id);
  const who = leadSentences(titleCase(plain(c?.who)), CARD_WHO_MAX, 2) || leadFacts(profile?.answer, CARD_WHO_MAX, 1) || wholeRole(title, company, CARD_WHO_MAX);
  const why = whyLines(c, { ask, quietSince, company: companyRow, profile: profile?.answer, at, lead });
  const gain = gainLines({ ask, kind, name, reach, fit, serves, company, show });
  if (!who || !why.length || !gain.length) return null;
  const angles = angleLines({ ask, kind, name, c, company, canon });
  if (!angles.length) return null;
  return {
    who, known: knownWords(c), why, gain, angles,
    sources: sourceLinks({ reach, research, id, domain: c?.contacts?.company_domain, company, extra: [...factSources(c?.facts), ...extraSources] }),
  };
}

/**
 * The words for each ask, in Krish's own name from his own mailbox (krish-voice,
 * outbound email): the first sentence is the point, one question, contractions,
 * active voice, no invented feeling or familiarity, no em dash, British English,
 * and Mindmake only in the canon's own words read this run (01_CANON.md, "What
 * the growth engine may say"). A pitch_off on a row moves it to its other words.
 */
/** Ruling (Krish, 2026-10-27): pitches call him Executive Host of Signal & Noise. */
export const KRISH_TITLE = 'Executive Host of Signal & Noise';

// ── Words from the card's own facts (Krish, 2026-11-06) ────────────────────
// "The email drafts are super generic and rubbish." Every catch-up was the same
// two lines, every partner offer the same sentence with the firm swapped. Each
// email is now written from what the card says about this one person or show:
// a catch-up names one thing about them and the history between you, a partner
// offer names their portfolio and one concrete decision, a pitch names the
// show's audience and one episode it could run. Nothing is said that the
// record does not hold; where it holds nothing specific, the topic of their own
// work is the specific thing, never a blanket line.

/** What Krish talks about, by topic: the line in a pitch, and its short form for a subject line. */
export const TOPIC_PITCH = {
  advertising: ['what AI is doing to advertising and the agencies that sell it', 'AI and advertising'],
  marketing: ['what an AI that knows a marketing leader should actually do', 'AI for marketing leaders'],
  talent: ['what AI does to hiring, careers and the teams leaders run', 'AI, hiring and careers'],
  venture: ['how investors and founders should judge what AI is worth', 'what AI is worth'],
  finance: ['where the money spent on AI actually goes', 'where AI money goes'],
  retail: ['what AI changes first for the people running retail businesses', 'AI in retail'],
  media: ['what AI does to media businesses and the people who run them', 'AI and media businesses'],
  education: ['how leaders should learn AI once the course ends', 'learning AI as a leader'],
  health: ['what leaders in health should and should not hand to AI', 'AI and health leadership'],
  technology: ['the org chart after AI, and what leaders still decide', 'the org chart after AI'],
  leadership: ['what an AI that knows a leader should actually do', 'an AI that knows the leader'],
};
// Each table holds several options so no two emails in one run share one: a
// run picks the first option it has not used yet (`pickUnused`), and a run that
// has used every option for a topic moves to the leadership list.

/** Episodes a show could run with him, by topic: titles a host could put on them. */
export const EPISODES = {
  sales: ['What a revenue team looks like when AI does the prospecting', 'Selling AI to buyers who were burned by the last pilot', 'Which sales roles AI changes first, and which it cannot'],
  advertising: ['The agency model after AI: who still gets paid, and for what', 'Selling AI to clients without cutting your own fees', 'What a media plan looks like when agents buy the media'],
  marketing: ['What a CMO should hand to AI this quarter, and what stays human', 'How to measure AI work inside the brand budget', 'Which agency work comes in-house once the team has AI'],
  talent: ['Hiring when AI does the first draft of every job', 'Training managers to run teams that work with AI', 'Which roles disappear first, and which get harder to fill'],
  venture: ['How to tell an AI company from a company that uses AI', 'Pricing an AI feature customers will actually pay for', 'What a seed-stage team looks like when AI does the first draft'],
  finance: ['Where the AI budget actually goes, and what it buys', 'Explaining AI spend to a board that wants a return', 'Which finance work to hand to AI first'],
  retail: ['The first three things AI changes in a retail P&L', 'What a store team does when AI runs the forecast', 'Retail media after AI: who owns the shopper data'],
  media: ['What a media business sells once AI can make the content', 'Licensing an archive to AI companies, and what to charge', 'Which newsroom work goes to AI first, and which never should'],
  education: ['Why leaders stop using AI a month after the course', 'Teaching judgement when AI writes the first answer', 'What a business school should drop now that AI exists'],
  health: ['What a health leader should never hand to AI', 'Where AI saves clinicians time, and where it costs it', 'Who signs off on an AI decision in a hospital'],
  technology: ['The org chart after AI: what leaders still decide', 'Which agents go into production first, and who owns them', 'Build or buy: the AI decision every CTO is making this year'],
  leadership: ['The AI brain: what an AI that knows a leader should do first', 'How to tell an AI pilot that works from one that only demos well', 'Who owns AI decisions once the pilots end', 'What a leader should never hand to AI'],
};
/** Kept for the subjects and the cards: each topic's first episode. */
export const EPISODE = Object.freeze(Object.fromEntries(Object.entries(EPISODES).map(([k, v]) => [k, v[0]])));
/** Who a show or a gathering on a topic is for, in plain words. */
export const AUDIENCE_OF = {
  advertising: 'people who run agencies and ad businesses', marketing: 'marketing leaders', talent: 'people leaders and recruiters',
  venture: 'founders and investors', finance: 'finance leaders', retail: 'retail operators', media: 'people running media businesses',
  education: 'educators and the leaders they teach', health: 'health leaders', technology: 'technology leaders', leadership: 'senior leaders',
};
/** One person in a topic's world, as an introduction asks for them. */
export const LEADER_IN = {
  advertising: 'agency leader', marketing: 'marketing leader', talent: 'people leader', venture: 'founder', finance: 'finance leader', retail: 'retail leader',
  media: 'leader in media', education: 'leader in education', health: 'leader in health', technology: 'technology leader', leadership: 'senior leader',
};
const articleFor = t => `${/^[aeiou]/i.test(t) ? 'an' : 'a'} ${t}`;
/** Concrete decisions a partner's leaders face, by the topic of the partner's own work. */
export const DECISIONS = {
  venture: ['which of their AI bets deserve more money this year, and which to stop', 'when to build AI into the product and when to buy it', 'how to price an AI feature customers will pay for', 'which roles to hire before the next round now that AI does the first draft'],
  finance: ['where the AI budget goes and what it has to return', 'which reporting work to hand to AI first', 'how to explain AI spend to the board'],
  technology: ['what to build with AI in-house and what to buy', 'which agents go into production first', 'who owns AI decisions once the pilots end'],
  marketing: ['what the marketing team hands to AI first, and what stays with people', 'how to measure AI work inside the brand budget', 'which agency work comes in-house with AI'],
  advertising: ['which client work AI takes over, and how they price what is left', 'how to sell AI to clients without cutting their own fees', 'which teams to retrain first'],
  talent: ['which roles they hire for next once AI does the first draft', 'how to train managers to run teams that use AI', 'which jobs to redesign before they hire again'],
  media: ['what they still sell once AI can make the content', 'which newsroom or studio work to hand to AI first', 'how to license their archive to AI companies'],
  retail: ['which part of the P&L AI changes first', 'what the store team does once AI runs the forecast', 'who owns the shopper data AI runs on'],
  health: ['what they should never hand to AI, and what they can', 'where AI saves clinicians time and where it costs it', 'who signs off on an AI decision'],
  education: ['how their people keep using AI after the training ends', 'how to teach judgement when AI writes the first answer', 'what to drop from the programme now that AI exists'],
  leadership: ['what each of them hands to AI first, and what stays theirs', 'how to tell an AI pilot that works from one that only demos well', 'who owns AI decisions once the pilots end', 'where AI should change the operating plan this year', 'which meetings and reports AI should replace first'],
};
/** Kept for the cards: each topic's first decision. */
export const DECISION = Object.freeze(Object.fromEntries(Object.entries(DECISIONS).map(([k, v]) => [k, v[0]])));
/** Topics that are a line of business: their decisions and episodes fit nobody outside it ("which newsroom work"). */
export const INDUSTRY = new Set(['advertising', 'venture', 'retail', 'media', 'education', 'health']);
/** The first option of a topic's list (then the leadership list, then any list that fits every business) this run has not used, marked used; null when every one is. Pure apart from `used`. */
export function pickUnused(table, topic, used) {
  const order = [...(table[topic] ?? []), ...(table.leadership ?? []), ...Object.entries(table).filter(([k]) => !INDUSTRY.has(k)).flatMap(([, v]) => v)];
  const hit = order.find(o => !used.has(o)) ?? null;
  if (hit) used.add(hit);
  return hit;
}
/**
 * The topic a partner's decision is picked by. One about a line of business stays only where the company itself is in that
 * business, by its name, its kind on record or what the record calls it ("Example League, a sports media venture"): a career
 * in media does not make a security firm's leaders run a newsroom. Else founders for someone who backs them, leaders in general
 * for everyone else. Pure.
 */
export function decisionTopic(topic, { backer = false, company = '', sector = null, texts = [] } = {}) {
  if (!INDUSTRY.has(topic)) return topic;
  const esc = company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const called = company ? texts.filter(t => typeof t === 'string').map(t => new RegExp(String.raw`${esc}\s*(?:,\s*an?\s|\(|\sis\san?\s)([^.,;)]{0,80})`, 'iu').exec(t)?.[1]) : [];
  const re = TOPICS.find(([k]) => k === topic)[1];
  if ([company, String(sector ?? '').replace(/_/g, ' '), ...called].some(x => x && re.test(x))) return topic;
  return backer ? 'venture' : 'leadership';
}
/** A title as it sits inside a sentence: "Chief Marketing Officer" keeps its capitals, a lower-case one stays as written. */
const roleIn = title => { const t = clean(title).replace(/[.!?]+$/, ''); return t && t.length <= 60 && !/[|@,;]/.test(t) ? t : ''; };
/** "Seventh Street Ventures'" and "Boardroom's". */
export const possessive = name => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

/** Slashes copied from a record in plain words: "coaching/speaking" is "coaching and speaking", "Founder/CEO" is "Founder and CEO". A link, a date or "and/or" is left alone. Pure. */
export function plainWords(text) {
  return String(text ?? '').replace(/(^|[\s(])([\p{L}][\p{L}&-]*)\/([\p{L}][\p{L}&-]*)(?=[\s,.;:)!?]|$)/gu, (m, pre, a, b) => (/^(?:and|or)$/i.test(a) || /^(?:and|or)$/i.test(b) ? m : `${pre}${a} and ${b}`));
}

/** Words that are acronyms in a company's name, whatever case a record gave them. */
const ACRONYM = new Set(['ai', 'us', 'uk', 'eu', 'it', 'hr', 'pr', 'tv', 'vc', 'pe', 'ml', 'ibm', 'bbc', 'nbc', 'cnn', 'abc', 'ey', 'kpmg', 'pwc', 'wpp', 'usa']);
/**
 * A company's name as its own record writes it: the spelling the card's own
 * prose uses when it names the same company (the record of "nbcuniversal" says
 * "NBCUniversal"), else the name with its acronyms in capitals, a lower-case
 * name in title case, and a legal suffix ("Inc.") off. Pure.
 */
export function companyAsWritten(company, texts = []) {
  const raw = cleanName(company ?? '').replace(/,?\s+(?:Inc|Inc\.|Ltd|Ltd\.|LLC|PLC|Limited|Corp|Corp\.)$/i, '').trim();
  if (!raw) return '';
  const key = raw.toLowerCase().replace(/[^a-z0-9]+/g, '');
  for (const t of texts.filter(x => typeof x === 'string')) {
    // The same letters in the prose, whatever their case and spacing: "U.S. Bank", "TrueBlue", "NBCUniversal".
    const words = t.split(/\s+/);
    for (let i = 0; i < words.length; i++) for (let n = 1; n <= 4 && i + n <= words.length; n++) {
      const cand = words.slice(i, i + n).join(' ').replace(/^[^\p{L}\d]+|[^\p{L}\d.]+$/gu, '').replace(/'s$/, '').replace(/\.$/, '');
      if (cand.toLowerCase().replace(/[^a-z0-9]+/g, '') === key && /\p{Lu}/u.test(cand)) return cand;
    }
  }
  const cased = raw === raw.toLowerCase() ? titleCase(raw) : raw;
  return cased.split(' ').map(w => (ACRONYM.has(w.toLowerCase().replace(/\./g, '')) && !w.includes('.') ? w.toUpperCase() : w)).join(' ');
}

const PAST_VERB = /^(?:\p{Ll}+ed|took|built|ran|led|wrote|grew|sold|made|became|won|left|began|brought|drove|gave|got|held|kept|met|paid|put|raised|rebuilt|said|set|spent|spoke|stood|taught|thought|told|went|shipped|scaled|founded|launched|started|joined|hosted)$/u;
const IRREGULAR_NOW = { is: 'are', has: 'have', does: 'do', was: 'were' };
/** Verbs that may follow "and" in a clause about them; any other word after "and" is left as written. */
const LATER_VERB = /^(?:co-hosts|co-leads|co-founds|co-runs|co-chairs|warns|sits|runs|leads|builds|writes|hosts|advises|applies|chairs|teaches|works|manages|says|argues|helps|invests|backs|coaches|speaks|serves|oversees|owns|drives|shapes|publishes|creates|makes|ships|scales|focuses|believes|thinks|has|is)$/;
/** A verb of saying with its claim straight after it: "you warn tools want" reads as warning the tools, so it takes "that". */
const SAYS_WITHOUT_THAT = /\b(you |and )(warn|argue|say|believe|think|insist)\s+(?!that\b|against\b|about\b|of\b|to\b|on\b)/g;
/** A third-person verb as it reads after "you": runs is run, teaches is teach, has is have; '' when it is no verb this can turn. Pure. */
function youVerb(w) {
  const v = w.toLowerCase();
  if (IRREGULAR_NOW[v]) return IRREGULAR_NOW[v];
  if (PAST_VERB.test(v)) return v;
  if (/^\p{Ll}{3,}ies$/u.test(v)) return v.replace(/ies$/, 'y');
  if (/^\p{Ll}+(?:ch|sh|ss|x|z)es$/u.test(v)) return v.replace(/es$/, '');
  if (/^\p{Ll}{2,}[^s]s$/u.test(v) && !/(?:ous|ss|us|is)$/.test(v)) return v.slice(0, -1);
  // "co-hosts" is "co-host": the verb after the hyphen turns.
  const co = /^(co-)(\p{Ll}+)$/u.exec(v); if (co) { const t = youVerb(co[2]); return t ? `${co[1]}${t}` : ''; }
  return '';
}
/** A judgement written for Krish, never words to say to them: "useful for reaching", "shared ground for", "unusually direct". */
const FOR_KRISH = /^(?:noticed|saw|spotted|liked|loved|enjoyed)\b|\bKrish\b|\b(?:role|title) unknown\b|\bnamed contact\b|\balready replied\b|\b(?:useful for|worth (?:a|an|the)|shared ground|unusually|credibility|could leverage|creating (?:an? )?(?:active )?(?:window|momentum)|momentum to|exact kind)\b/i;
/**
 * One fact from their record, said to them: "Took two companies through a
 * sale." or "Avery runs a forum." becomes "you took two companies through a
 * sale" or "you run a forum". Only a sentence that opens on its verb, or on
 * their own name or a pronoun and then the verb, is turned; a judgement
 * written for Krish is never turned; anything else is ''. Pure.
 */
export function youFact(text, name = '') {
  const parts = givenParts(name);
  for (const s of sentences(text)) {
    let f = factOf(s);
    if (!f || f.length > 160 || FOR_KRISH.test(f)) continue;
    for (const lead of [parts.join(' '), parts[0], 'They', 'He', 'She'].filter(Boolean)) if (f.startsWith(`${lead} `)) { f = f.slice(lead.length + 1); break; }
    // "The guy who joined X" is "joined X": the clause after a description of them.
    f = f.replace(/^(?:The|A|An)\s+(?:guy|person|woman|man|leader|founder|operator|exec(?:utive)?)\s+who\s+/, '');
    // A clause about their company's business is the research's aside, not theirs: "for Example Data, whose entire business sits on ...".
    f = f.replace(/,\s+(?:whose|which)\b.*$/, '');
    const [w, ...rest] = f.split(' ');
    const verb = /^\p{L}+$/u.test(w ?? '') ? youVerb(w) : '';
    // A second verb in the same clause agrees too: "joined X and warns Y" is "joined X and warn Y".
    const tail = rest.join(' ').replace(/(?<=\band|,)(\s+)(\p{Ll}[\p{Ll}-]*\p{Ll})(?![\p{L}-])/gu, (m, sp, v) => (LATER_VERB.test(v) ? `${sp}${youVerb(v)}` : m));
    if (verb && rest.length >= 2 && !/\b(?:he|she|his|her|him)\b/i.test(tail)) return plainWords(`you ${verb} ${tail}`.replace(/[.!?]+$/, '')).replace(SAYS_WITHOUT_THAT, '$1$2 that ');
  }
  return '';
}
/**
 * Their own work as a phrase said to them, from a why line that names it:
 * "His work chairing the Advertising Association's AI Taskforce." is "your work
 * chairing the Advertising Association's AI Taskforce"; "His move from X to Y,
 * plus Z, is an unusually direct path." is "your move from X to Y, plus Z". The
 * judgement after it is cut, and a judgement written for Krish is never used.
 * '' when no line names their work. Pure.
 */
/** True when every quotation a phrase opens is closed: a cut inside one reads as "your framing that '80% of buyers". Pure. */
export function quotesClosed(text) {
  const t = String(text ?? '');
  const singles = (t.match(/(?:^|[\s(])'|'(?=[\s).,;:!?]|$)/g) ?? []).length;
  return (t.match(/"/g) ?? []).length % 2 === 0 && ((t.match(/\u201c/g) ?? []).length === (t.match(/\u201d/g) ?? []).length) && singles % 2 === 0;
}
export function yourWork(text) {
  for (const s of sentences(text)) {
    const f = factOf(s) || plain(s).replace(/[.!?]+$/, '');
    const m = /^(?:His|Her|Their)\s+(.+)$/.exec(f);
    if (!m) continue;
    const phrase = m[1].split(/\s+(?:\p{Ll}+ly\s+)?(?:is|was|are|were|makes|made|gives|shows|pairs|puts|means|combines|ties|links|lets)\s+/u)[0].split(/,\s+(?:plus|and|while|with|tied to)\s+/)[0].replace(/[,;:\s]+$/, '').replace(/\s+(?:also|too|now|still|already)$/, '');
    if (phrase.length >= 12 && phrase.length <= 160 && endsWhole(phrase) && quotesClosed(phrase) && !FINITE.test(phrase) && !CUT_CLAUSE.test(phrase) && !FOR_KRISH.test(phrase) && !/\b(?:he|she|his|her|him)\b/i.test(phrase)) return plainWords(`your ${phrase}`);
  }
  return '';
}

/**
 * The one sentence a catch-up is about, from the card's own facts: their post,
 * a move, their work as a why line names it, or a fact said to them. Never
 * their employer alone: a line only about where they work is the same email
 * for everyone with a different company in it. '' when the card holds none. Pure.
 */
export function specificOf(c, { why = [] } = {}) {
  // A fact or line that names the company Krish does not name is his to read on the card, never the email's subject (Ruling, Krish, 2026-11-18).
  const facts = (Array.isArray(c?.facts) ? c.facts : []).filter(f => !namesUnnamed(f?.text));
  const post = facts.map(f => (f?.kind === 'post' ? factText(f) : '')).map(t => /^Posted: "(.+)"$/.exec(t)?.[1]?.replace(/[.!?]+$/, '') ?? '').find(q => q && q.length <= 120 && !/[\u2013\u2014]/.test(q) && q.split(/\s+/).length >= 6 && !/\b(?:suppress|ignore|delete|test)\b[^.]*\bpost\b/i.test(q));
  if (post) return `I'd like to hear where your thinking has gone since your post, "${post}".`;
  const move = facts.map(f => (f?.kind === 'role_change' ? factText(f) : '')).find(Boolean);
  const now = move ? /\bnow\s+(.+?)$/i.exec(move.replace(/[.!?]+$/, ''))?.[1] : '';
  if (now && now.length <= 80 && endsWhole(now)) return `I'd like to hear what you're changing first since the move to ${now}.`;
  const lines = [...why, c?.hook, c?.why_them].filter(x => typeof x === 'string' && !namesUnnamed(x));
  // A line the card writes as the thing to ask about is the catch-up's subject as it stands.
  const ask = lines.map(l => /^Ask (?:them |him |her )?about (.+?)[.!?]*$/.exec(plain(l))?.[1] ?? '').find(a => a.length >= 12 && a.length <= 140 && endsWhole(a) && !FOR_KRISH.test(a) && !/\b(?:he|she|his|her|him)\b/i.test(a));
  if (ask) return `I'd like to hear about ${plainWords(ask)}.`;
  const noticed = lines.map(l => /^(?:Noticed|Saw|Spotted) (?:your|their|his|her) (move (?:from|to) .+?)[.!?]*$/i.exec(plain(l))?.[1] ?? '').find(a => a.length <= 140 && endsWhole(a));
  if (noticed) return `I'd like to hear what you're changing first since your ${plainWords(noticed)}.`;
  const work = lines.map(yourWork).find(Boolean);
  if (work) return `I'd like to hear how ${work} is going.`;
  const did = youFact([...lines, c?.who].filter(x => typeof x === 'string' && !namesUnnamed(x)).join(' '), c?.contacts?.full_name ?? '');
  if (did) return `I'd like to hear how it's going, now that ${did}.`;
  return '';
}
/**
 * A place you both worked, as the card's why names it: "They have worked at
 * Example Media as Group Manager, where you also worked." is "Example Media".
 * '' when none. The company Krish does not name is never a place an email
 * shares (Ruling, Krish, 2026-11-18; src/stages/unnamed.mjs): the card still
 * says they worked there, and the catch-up says only the rest of the history. Pure.
 */
export function sharedPlace(why = []) {
  for (const l of why.filter(x => typeof x === 'string')) {
    const m = /\bworked at (\p{Lu}[\p{L}\d&'.-]*(?:\s+\p{Lu}[\p{L}\d&'.-]*){0,3}?)(?:\s+as\b[^,]*)?,\s*where (?:you|Krish) also worked\b/u.exec(l);
    if (m && !namesUnnamed(m[1])) return m[1];
  }
  return '';
}
/** The history between you and the ask, as one sentence, from what is counted: a place you both worked, since when, and the last email. Pure. */
export function historyOf(c, { why = [] } = {}) {
  const since = yearOf(c?.known_since), last = monthYear(c?.email_last) ?? monthYear(c?.contacts?.last_touch_at), place = sharedPlace(why);
  const head = since && last ? `We go back to ${since} and last wrote in ${last}` : last ? `We last wrote in ${last}` : since ? `We go back to ${since}` : "It's been a while";
  // One sentence either way: the shared employer goes in front of the same history, never as a second line every catch-up would share.
  const told = !place ? head
    : since && last ? `We both worked at ${place}, go back to ${since} and last wrote in ${last}`
      : last ? `We both worked at ${place} and last wrote in ${last}`
        : since ? `We both worked at ${place} and go back to ${since}` : `We both worked at ${place}, and it's been a while`;
  return `${told}: up for a call in the next few weeks?`;
}
/** Words in a bracketed list that are a stage, a round or a place, never a company. */
const NOT_A_COMPANY = /^(?:Pre-?seed|Seed|Series\s+[A-Z]\+?|Growth|Early|Late|Pre-IPO|IPO|US|UK|EU|EMEA|APAC|ANZ|SEA|LATAM|Europe|Asia|Africa)$/i;
/** Up to three companies a partner's record names as theirs: a list in brackets, board seats, or what they back. [] when none. Pure. */
export function portfolioNames(texts) {
  const NAME = String.raw`\p{Lu}[\p{L}\d&'.-]*(?:\s+\p{Lu}[\p{L}\d&'.-]*){0,3}`;
  for (const t of texts.filter(x => typeof x === 'string').flatMap(x => sentences(x))) {
    const list = new RegExp(String.raw`\((${NAME}(?:,\s*${NAME})+(?:,?\s*and\s+${NAME})?)\)`, 'u').exec(t)
      ?? new RegExp(String.raw`\b(?:board seats?|seats?|investments?|portfolio companies|backs|backed|backing)\s+(?:at|in|include|including)?\s*(${NAME}(?:,\s*${NAME})*(?:,?\s*and\s+${NAME})?)`, 'u').exec(t);
    if (list) {
      // A funding stage or a region in brackets is no company: "(Seed and Series F)".
      const names = list[1].split(/,\s*|\s+and\s+/).map(x => x.trim().replace(/\.$/, '')).filter(x => x.length >= 2 && !NOT_A_COMPANY.test(x) && !/^\p{Lu}+-\p{Ll}+$/u.test(x)).slice(0, 3);
      if (names.length) return names;
    }
  }
  return [];
}
/** What a partner's portfolio spans, as their record says it: "ecommerce, hospitality, media and SaaS". '' when it does not. Pure. */
export function portfolioSpan(texts) {
  for (const t of texts.filter(x => typeof x === 'string')) {
    const m = /\b(?:spanning|across)\s+((?:[\p{Ll}][\p{L}-]*|SaaS|AI)(?:,\s*(?:[\p{Ll}][\p{L}-]*|SaaS|AI)(?:\s+(?!and\b)[\p{Ll}][\p{L}-]*)?)+(?:,?\s*and\s+[\p{Ll}][\p{L}-]*(?:\s+(?!and\b)[\p{Ll}][\p{L}-]*)?)?)/u.exec(t);
    if (m) return m[1].replace(/,\s*and\s+/, ' and ');
  }
  return '';
}
/** A record that says they back founders: an investor, an angel, a partner at a fund, a portfolio. */
const BACKS_FOUNDERS = /\b(?:invest(?:or|ors|s|ing|ments?)|angel|general partner|venture capital|VC|portfolio compan(?:y|ies)|its portfolio|their portfolio|backs|backed|backing)\b/i;
/** Words that name someone else's backing, never theirs: "VC-backed startups", "backed by Sequoia". */
const BACKED_BY_OTHERS = /\b[\p{L}\d]+-backed\b|\bbacked by\b|\bVC-funded\b/giu;
/** True when a partner backs founders: a fund by name, a portfolio the record names, or a record that says they invest. Pure. */
export function backsFounders(fund, texts = []) {
  return Boolean(fund) || texts.some(t => typeof t === 'string' && BACKS_FOUNDERS.test(t.replace(BACKED_BY_OTHERS, ' ')));
}
/** What a company that writes, talks or advises is called: never a fund. */
const NO_FUND = String.raw`(?:newsletter|substack|podcast|publication|magazine|blog|media (?:company|brand)|agency|consultancy|community)\b`;
/**
 * The company a partner email may name as backing founders: an investing firm
 * by its own name ("Northwind Capital", "Fernbrook Ventures"), or one the
 * record says invests or holds a portfolio. A day job is no portfolio: an angel
 * who works at a tax office backs founders as themself. '' otherwise. Pure.
 */
export function fundOf(company, texts = []) {
  if (!company) return '';
  const esc = company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // The record calls it something that holds no portfolio, whatever its name says: "The Example VC Letter (a newsletter)".
  const called = new RegExp(String.raw`\b${esc}\s*(?:,\s*|\(|\sis\s)[^.,;)]{0,60}\b${NO_FUND}|\b${NO_FUND}[,:]?\s+(?:called\s+)?${esc}\b`, 'iu');
  if (texts.some(t => typeof t === 'string' && called.test(t))) return '';
  if (/\b(?:capital|ventures?|partners|fund|funds|investments?|investors?|equity|holdings|angels?|accelerator|combinator|syndicate)\b|\bvc$/i.test(company)) return company;
  const said = new RegExp(String.raw`\b${esc}(?:'s)?\s+(?:portfolio|invests|backs|has backed|funds|fund)\b|\b(?:portfolio of|invests? (?:through|via|with)|partner at)\s+${esc}\b`, 'iu');
  return texts.some(t => typeof t === 'string' && said.test(t)) ? company : '';
}
/** A clause word in a phrase whose verb was cut off at "is" or "are": "your interest in how emerging AI tools". */
const CUT_CLAUSE = /\b(?:how|why|what|where|whether|which|who|that|when)\s+(?:\p{L}+\s+){0,4}\p{L}+$/u;
/** Words that make a clause finite: a phrase holding one is no noun phrase. */
const FINITE = /\b(?:is|are|was|were|has|have|had|does|did|will|would|can|could|should|may|might|must|bridges|pairs|puts|means|combines|ties|links|lets|explains|makes|gives|shows|sits|says|warns|argues|runs|leads|builds|writes|hosts|helps|drives|shapes|creates)\b|suggests|indicates|reflects|signals|positions|implies|proves|reveals|\b\p{Ll}+ly\s+\p{Ll}+s\b|\b\p{Ll}{3,}s\s+(?:a|an|the|that|this|these|those|his|her|their|its|strong|deep|real|clear|how|why|what|where)\b/u;
/**
 * The reason one sentence built from a card fact is broken, or '': a work
 * phrase in "how your X is going" that holds a verb, a line written for Krish
 * turned on them ("you noticed", "you congrat"), a stray "also", a quotation
 * left open (read by paragraph), a claim with no "that" ("you warn tools want"), or a "founders
 * like" list holding a stage or an adjective. Structural, not a list of
 * names: the same test runs on every email before it is proposed. Pure.
 */
export function brokenSentence(sentence) {
  const t = String(sentence ?? '');
  const work = /\bhow your (.+?) is going\b/.exec(t)?.[1];
  if (work && (FINITE.test(work) || CUT_CLAUSE.test(work))) return 'clause_in_phrase';
  // A bare list of names with no verb or "and" is a record's shorthand, not words to them: "your run through Example One, Example Two".
  if (work && /\p{Lu}[\p{L}&.'-]*(?:\s+\p{Lu}[\p{L}&.'-]*)*,\s*\p{Lu}[\p{L}&.'-]*(?:\s+\p{Lu}[\p{L}&.'-]*)*$/u.test(work) && !/\band\b/.test(work)) return 'bare_list';
  if (/\byou (?:noticed|congrat\w*|saw|spotted)\b/i.test(t)) return 'krish_line_turned';
  if (/\balso (?:is|are) going\b|\balso[.?]$/.test(t)) return 'stray_also';
  if (/\byou (?:have )?(?:already )?replied\b|\b(?:role|title) unknown\b|\bnamed contact\b|\byou\b[^.]*\bKrish's\b|\bour record\b|\b(?:the|this|your) card\b|\b(?:fit|reach) score\b/i.test(t)) return 'research_note';
  const post = /\bI read your post, "([^"]+)"/.exec(t)?.[1];
  if (post && (post.split(/\s+/).length < 6 || /\b(?:suppress|ignore|delete|test)\b[^.]*\bpost\b/i.test(post))) return 'not_a_post';
  if (/\b(?:you|and) (?:warn|argue|insist)\s+(?!that\b|against\b|about\b|of\b|to\b|on\b)/.test(t)) return 'claim_without_that';
  const like = /\bfounders like (.+?), I'd\b/.exec(t)?.[1];
  if (like && like.split(/,\s*|\s+and\s+/).some(n => NOT_A_COMPANY.test(n.trim()) || /^\p{Lu}+-\p{Ll}+$/u.test(n.trim()) || !/^\p{Lu}|^\d/u.test(n.trim()))) return 'not_a_company';
  return '';
}
/** Proposals whose email holds a broken sentence, each with its reason. Pure. */
export function brokenEmails(proposals) {
  const out = [];
  for (const p of proposals) {
    let body = '';
    try { body = JSON.parse(p.exact_payload ?? '{}').body ?? ''; } catch { body = ''; }
    // A quotation is read by paragraph, since a full stop inside one ("feat. Starcloud") is no sentence end.
    const open = String(body).split(/\n\s*\n/).some(par => !quotesClosed(par.replace(/\b\p{L}+'\p{L}+\b/gu, 'x')));
    const why = open ? 'open_quote' : sentences(String(body).replace(/\n+/g, ' ')).map(brokenSentence).find(Boolean);
    if (why) out.push({ proposal_id: p.proposal_id, reason: why });
  }
  return out;
}
/** Catch-up openings asked of the desk a run: the network row's eight and two to spare, as cited answers (question). */
export const OPENINGS_PER_RUN = 10;
/** As writes (Claude, no web search, 150 a day at Control Center): enough for every row's people in one run. */
export const WRITES_PER_RUN = 30;
const joinAnd = list => (list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);

/** What a partner email says Mindmake does, in the words Krish chose (docs/RULINGS.md, 27 December 2026); `who` is whose decisions they are. Pure. */
const judgementLine = who => `AI makes strong judgement stronger and weak judgement weaker, so we'd start with how your ${who} decide today, before anyone picks a tool`;
export const WORDS = {
  partner: [
    (p, canon) => {
      if (p.kind === 'ai_trainer') return { subject: p.company ? `What ${possessive(p.company)} learners do after the course` : 'What your learners do after the course', lines: [
        `I'm working on what happens once an AI course ends, when nobody decides ${p.decision}.`,
        `${p.company ? `I thought of ${p.company} because you train people to use AI, and` : 'You train people to use AI, and'} Mindmake builds what comes after, one leader at a time (${lower1(canon.brain).replace(/[.!?]+$/, '')}); no rush at all, but would a short call to see if the two fit be useful?`,
      ] };
      // Their portfolio by its own names where the record gives them, and one decision no other partner in the run gets.
      // Someone who backs no founders (an operator, a chief executive) is offered the session for their own leaders.
      if (p.backer === false) return { subject: p.company ? `One decision for ${possessive(p.company)} leaders` : 'One decision for your leadership team', lines: [
        `For ${p.company ? `the leaders at ${p.company}` : 'your leadership team'}, I'd run a working session on one decision: ${p.decision}.`,
        `${judgementLine('leaders')}; if it's useful, would a short call whenever suits you be worth it?`,
      ] };
      const whose = p.portfolio?.length ? `founders like ${joinAnd(p.portfolio)}` : p.span ? `a portfolio spanning ${p.span}` : p.fund ? `the founders across ${possessive(p.fund)} portfolio` : 'the founders you back';
      return { subject: p.fund ? `One decision for the founders ${p.fund} backs` : 'One decision for the founders you back', lines: [
        `For ${whose}, I'd run a working session on one decision: ${p.decision}.`,
        `${judgementLine('founders')}; happy to talk it through, so would a short call whenever suits you be worth it?`,
      ] };
    },
    p => ({ subject: p.backer === false ? `For ${p.company ? `${possessive(p.company)} leaders` : 'your leaders'}: ${p.decision.split(',')[0]}` : p.fund ? `For ${possessive(p.fund)} portfolio: ${p.decision.split(',')[0]}` : 'One decision for your portfolio', lines: [
      `The call I'd help ${p.backer === false ? (p.company ? `the leaders at ${p.company}` : 'your leaders') : p.portfolio?.length ? `founders like ${joinAnd(p.portfolio)}` : p.fund ? `${possessive(p.fund)} founders` : 'your founders'} make: ${p.decision}.`,
      `${judgementLine(p.backer === false ? 'leaders' : 'founders')}; no pressure, but would a short call on whether a session would help them be worth it?`,
    ] }),
  ],
  introduce: [
    p => ({ subject: `One introduction: ${articleFor(LEADER_IN[p.topic] ?? 'leader')}`, lines: [
      `Do you know one ${LEADER_IN[p.topic] ?? 'leader'} who's working out ${p.decision}?`,
      "No pressure at all, but an introduction would mean a lot, and I'll take good care of it from there.",
    ] }),
    (p, canon) => ({ subject: 'A small ask', lines: [
      `Know one ${LEADER_IN[p.topic] ?? 'leader'} working out ${p.decision}, who'd want an AI that knows them (${lower1(canon.brain).replace(/[.!?]+$/, '')})?`,
      "A short introduction is all I'd ask, only if it feels right, and I'll take good care of it from there.",
    ] }),
  ],
  // To a host: one episode for the show's audience, and the ask with who he is, in the title Krish ruled.
  appear: [
    (p, canon) => ({ subject: `An episode for ${p.show || 'your show'}: ${p.episode.split(':')[0]}`, lines: [
      `One episode I'd bring to ${p.show || 'your show'}${p.audience ? ` for ${p.audience}` : ''}: "${p.episode}".`,
      `I'm ${KRISH_TITLE} and write ${canon.publication.name} (${canon.publication.url}), so it would be practical, with one real decision worked through for your listeners; if it suits, would you be open to having me on?`,
    ] }),
    (p, canon) => ({ subject: `A conversation for ${p.show || 'your audience'}: ${p.episode.split(':')[0]}`, lines: [
      `For ${p.show || 'your show'}${p.audience ? `, and ${p.audience}` : ''}, I'd talk about "${p.episode}".`,
      `I'm ${KRISH_TITLE}, write ${canon.publication.name}, and at Mindmake build AI that knows the leader using it; no rush, but would that work for an episode sometime?`,
    ] }),
  ],
  teach: [
    p => { const who = p.kind === 'student_educator' ? 'students' : 'leaders'; return { subject: `A session for ${p.company ? possessive(p.company) : 'your'} ${who}: ${p.decision.split(',')[0]}`, lines: [
      `Would a session for ${p.company ? possessive(p.company) : 'your'} ${who} on one decision they face, ${p.decision}, be useful?`,
      "I'd work it through live with them, on their own examples, and shape it around what they're facing.",
    ] }; },
    (p, canon) => ({ subject: `An idea for ${p.company ? possessive(p.company) : 'your'} ${p.kind === 'student_educator' ? 'students' : 'leaders'}`, lines: [
      `Would a short session on ${p.decision} work for ${p.company ? possessive(p.company) : 'your'} ${p.kind === 'student_educator' ? 'students' : 'leaders'}?`,
      `At Mindmake we build AI that knows the leader using it: ${lower1(canon.brain)}`,
    ] }),
  ],
  // A catch-up is about one fact on their card, then your history and the ask in one sentence.
  relationship: [
    // A note the desk wrote whole, in his order (Krish, 2026-11-06), stands as it is; the fixed lines are only for a closed desk.
    p => ({ subject: 'Catching up', lines: p.note ? [p.note] : [p.specific, p.history].filter(Boolean) }),
    p => ({ subject: 'It has been a while', lines: p.note ? [p.note] : [p.specific, p.history.replace('up for a call', 'up for a coffee or a call')].filter(Boolean) }),
  ],
};

// ── The same email twice (Krish, 2026-11-06) ───────────────────────────────
// "The email drafts are super generic and rubbish." An email whose sentences
// are another's with different names, companies, roles or dates in them is a
// template. Each sentence is compared with every capitalised word (a name, a
// company, a role, a show, a month), every number and every link taken out; two
// sends in one run may share at most one such sentence (`SHARED_SENTENCES_MAX`).

export const SHARED_SENTENCES_MAX = 1;
/** One email's sentences with every card-derived slot taken out, in lower case, each of at least four words. Pure. */
export function sentenceSkeletons(body, names = []) {
  let t = String(body ?? '').replace(/^(?:Hi|Hello|Dear)\s+[^,\n]*,\s*/i, '').replace(/\n+\s*(?:Krish|Jonny)\s*$/i, '');
  for (const n of names.map(x => clean(String(x ?? ''))).filter(x => x.length >= 2).sort((a, b) => b.length - a.length)) t = t.split(n).join(' ');
  t = t.replace(/https?:\/\/\S+/g, ' ');
  return t.split(/(?<=[.?!])\s+|\n+/)
    .map(s => s.split(/\s+/).filter(w => w && !/^["'(“]?[\p{Lu}\d$]/u.test(w)).join(' ').toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(s => s.split(' ').length >= 4)
    // His own frame, the same to everyone in real life (Krish, 2026-11-06): it has been a while, why he is reaching out, a quick chat,
    // and the one line on what he is building that a catch-up and a warm buyer's note both carry.
    .filter(s => !/\b(?:been a while|long time|reaching out|quick chat|quick call|the way a leader thinks)\b/.test(s));
}
/** A body with the greeting, the names and the sign-off taken out, as one string of its skeletons. Pure. */
export function bodySkeleton(body, names = []) { return sentenceSkeletons(body, names).join(' | '); }
/** The names a proposal's words may carry: its recipient's, its subject's (a show, an event, a firm). Pure. */
export function namesOf(p) {
  const out = [p?.name];
  const t = clean(p?.title ?? '');
  const m = /^(?:Catch up with|Offer|Ask|Invite|Apply to (?:speak at|be a guest on)|Jonny (?:invites|pitches you to(?: speak at)?)|Pair Mindmake with|Reach out to)\s+(.+?)(?:\s+(?:a session|for one introduction|to have you on|onto|'s AI training|at)\b.*)?$/i.exec(t);
  if (m) out.push(m[1]);
  for (const x of [p?.card?.who]) { const w = /^(.+?)\s+(?:is|:)/.exec(clean(x ?? '')); if (w) out.push(w[1]); }
  return out.filter(Boolean);
}
/**
 * The sends of one run that share more than SHARED_SENTENCES_MAX sentences with
 * an earlier send once slots are out: [{ proposal_id, same_as, shared }]. Empty
 * is a pass. The earlier send, ranked first, keeps its place. Pure.
 */
export function sharedBodies(proposals, { frame = [], framed = () => false, fixedOf = () => [] } = {}) {
  const kept = [], out = [];
  // A warm buyer's note is fixed text around the desk's one sentence (src/stages/openings.mjs warmNote). Its fixed sentences
  // (`frame`, whole sentences, never a phrase inside one) are said the same to everyone and are not counted, for those notes
  // only (`framed`); what is left is the one sentence that is theirs, and it may share none. Every other email is read as before.
  const fixed = new Set(frame.flatMap(f => sentenceSkeletons(f)));
  for (const p of Array.isArray(proposals) ? proposals : []) {
    let a; try { a = JSON.parse(p?.exact_payload ?? 'null'); } catch { a = null; }
    if (!a || typeof a.body !== 'string' || a.channel === 'form') continue;
    const own = framed(p);
    // Sentences Krish approved word for word for every note of a kind (a Lane A ask's offer lines, src/stages/asks.mjs) are his, said the
    // same to everyone by design; they are not counted, and the rest of the note is read as before.
    const approved = new Set(fixedOf(p).flatMap(f => sentenceSkeletons(f)));
    const mine = new Set(sentenceSkeletons(a.body, namesOf(p)).filter(s => (!own || !fixed.has(s)) && !approved.has(s)));
    if (!mine.size) continue;
    const clash = kept.find(k => [...mine].filter(s => k.set.has(s)).length > (own ? 0 : SHARED_SENTENCES_MAX));
    if (clash) out.push({ proposal_id: p.proposal_id, same_as: clash.id, shared: [...mine].filter(s => clash.set.has(s)).length });
    else kept.push({ id: p.proposal_id, set: mine });
  }
  return out;
}

// ── A card whose facts disagree (Krish, 2026-11-06) ────────────────────────
// One live card named one employer under who and another under why ("Her build
// at <another firm> ..."). A card says where someone works now in one place
// only: a why line that names another organisation, and does not say it is in
// the past, a side role or a place they worked with Krish, is a stale record,
// held and asked about.

const PAST = /\b(?:formerly|previously|former|ex-|was|were|used to|spent|left|led|worked|ran|until|before|alumn\w*|earlier|prior)\b/i;
const SIDE_ROLE = /\b(?:board|advis\w*|trustee|investor|angel|member|fellow|mentor|chair(?:man|woman|person)? of|non-executive|ambassador|volunteer|lecturer|visiting|speak\w*|spoke|keynote|panel\w*|conference|summit|event|based|studied|graduate\w*|degree|award\w*|featured|interviewed|guest|partner(?:ship)? with|client|customer)\b/i;
const ORG = String.raw`((?:The\s+)?\p{Lu}[\p{L}\d&.'-]*(?:\s+(?:of|and|&|for|the|\p{Lu}[\p{L}\d&.'-]*))*)`;
const EMPLOYED_AT = new RegExp(String.raw`\b(?:works?|working|leads?|leading|heads?|heading|runs?|running|is|are|serves?|joined|joins|now|as|currently)\b[^.;]{0,80}?\b(?:at|works?\s+for)\s+${ORG}`, 'u');
const ROLE_AT = new RegExp(String.raw`\b(?:CEO|CFO|COO|CTO|CMO|CRO|CPO|Chief\s+[\p{L} ]+?Officer|President|Founder|Co-founder|Director|Head of [\p{L} ]+?|VP|Vice President|Partner|Principal|Manager|Lead|Editor|Host|General Counsel)\s+at\s+${ORG}`, 'u');
/** Their own work at an organisation, with no tense: "Her build at <firm> of ...", "His team at <firm>". */
// "Working with startups via her own practice, Example People": the practice is where they work now.
const OWN_PRACTICE = new RegExp(String.raw`\b(?:via|through|at|runs?|ran|founded)\s+(?:his|her|their)\s+own\s+(?:practice|firm|company|consultancy|agency|studio|business),?\s+${ORG}`, 'u');
const WORK_AT = new RegExp(String.raw`^(?:His|Her|Their)\s+[\p{Ll}\s-]{2,40}?\s+at\s+${ORG}`, 'u');
const ORG_NOISE = /\b(?:the|group|inc|ltd|limited|plc|llc|corp|corporation|company|co|holdings|international|global|uk|us)\b/g;
const orgKey = name => formKeyLite(name).replace(ORG_NOISE, ' ').replace(/\s+/g, ' ').trim();
function formKeyLite(s) { return String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
const initials = name => formKeyLite(name).split(' ').filter(w => w && !['of', 'and', 'for', 'the'].includes(w)).map(w => w[0]).join('');
/** Whether two organisation names are the same organisation: one holds the other, or one is the other's initials. Pure. */
export function sameOrg(a, b) {
  const x = orgKey(a), y = orgKey(b);
  if (!x || !y) return true;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const ix = initials(a), iy = initials(b), cx = x.replace(/ /g, ''), cy = y.replace(/ /g, '');
  return (ix.length >= 2 && ix === cy) || (iy.length >= 2 && iy === cx);
}
/** The organisations a text names as where someone works now, from its own sentences, leaving out past and side roles. Pure. */
export function employersIn(text) {
  const out = [];
  for (const s of sentences(text)) {
    // Their own practice is where they work now, whatever else the sentence says ("fractional", "advisor").
    const own = OWN_PRACTICE.exec(s); if (own && !/\b(?:formerly|previously|former|until|before|ran)\b/i.test(s)) out.push(own[1].replace(/\s+(?:of|and|&|for|the)$/i, '').trim());
    if (PAST.test(s) || SIDE_ROLE.test(s) || /\bwhere you also worked\b/i.test(s)) continue;
    // A sentence that opens on its verb ("Works at Example Retail") reads as one that opens on a name.
    const t = s.charAt(0).toLowerCase() + s.slice(1);
    for (const re of [ROLE_AT, EMPLOYED_AT]) { const m = re.exec(t); if (m) out.push(m[1].replace(/\s+(?:of|and|&|for|the)$/i, '').trim()); }
    const w = WORK_AT.exec(s); if (w) out.push(w[1].replace(/\s+(?:of|and|&|for|the)$/i, '').trim());
  }
  return out.filter(x => x.length >= 2);
}
/** Whether a card's facts agree on where they work now: null when they do, else the two names that clash. Pure. */
export function cardClash(card, company = '') {
  const named = [company, ...employersIn(card?.who), ...(Array.isArray(card?.why) ? card.why : []).flatMap(employersIn)].filter(Boolean);
  for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) if (!sameOrg(named[i], named[j])) return [named[i], named[j]];
  return null;
}

/** How Krish signs an email in his own box (Ruling, Krish, 2026-11-16: warm, never stiff). */
export const KRISH_SIGN_OFF = 'Cheers,\nKrish';

/** The exact version 2 action for one person: Control Center fills the address from its own records when he presses. */
export function actionFor(channel, contactId, name, words) {
  // Their first name, never "Hi there" (Ruling, Krish, 2026-11-16): with no name on record, a plain hello.
  const greeting = givenParts(name).length ? `Hi ${first(name)},` : 'Hello,';
  // Signed warmly. A Gmail draft made through the API carries no automatic signature.
  if (channel === 'email') return { version: 2, channel, recipient_contact_id: contactId, subject: plainWords(clean(words.subject)).slice(0, 200), body: [greeting, ...words.lines.map(l => plainWords(clean(l))), KRISH_SIGN_OFF].join('\n\n') };
  // A message has no subject and no signature.
  return { version: 2, channel, recipient_contact_id: contactId, body: [greeting, ...words.lines.map(l => plainWords(clean(l)))].join('\n\n').slice(0, 1000) };
}

/**
 * The objective every row and pitch moves: the North Star number, good meetings a
 * week (docs/NORTH_STAR.md; Ruling, Krish, 2026-10-27), read from config/policy.json's
 * `north_star.objective`, its one home. Qualified buyer conversations stay a reported subset.
 */
export const OBJECTIVE = policy.north_star.objective;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One row proposal, shaped as dispatch's finishProposal expects. Its id is the
 * person, the row and the ask; a play of its own (a warm buyer's `warm_ask` or
 * `intro_ask`, src/stages/pilots.mjs) is keyed by the play and the month its
 * reason to write is from instead, and closes on its own reference, so it never
 * shares an id or a close with another row's ask to the same person (an
 * amplifier's connector ask is also `introduce` on REACH OUT).
 */
/** A row proposal's id: the person, the row and the ask, or the play and its month. Pure; meetings.mjs recomputes it to say which ask a press carried out. */
export function rowProposalId({ row, ask, contactId, play = null, month = null }) {
  return `gmw-${seal(play ? { subject: contactId, row, play, month } : { subject: contactId, row, ask }).slice(0, 32)}`;
}

export function rowProposal({ row, ask, contactId, name, title, why, because, brief, card, action, reach, kind, features, serves, files, evidence, at, play = null, month = null, facts = null }) {
  return {
    proposal_id: rowProposalId({ row, ask, contactId, play, month }),
    title, why: clean(why).slice(0, 1000), kind: 'prepared', wall: 'send', channel: action.channel, amount_usd: 0,
    objective_key: OBJECTIVE, exact_payload: JSON.stringify(action), target: contactId,
    evidence: evidence.slice(0, 12), close_condition: { event: 'outreach_sent', reference: `${row}:${play ?? ask}` },
    expires_at: new Date(Date.parse(at) + 14 * DAY).toISOString(), stage: null, parent_proposal_id: null,
    row, reach, amplifier_kind: kind, features, serves, source_revision: files.slice(0, 8), name,
    // 1.7.0: the line under the title and the brief a tap opens. Dispatch drops both for an older Control Center.
    ...(because && because.length <= BECAUSE_MAX ? { because } : {}),
    ...(Array.isArray(brief) && brief.length ? { brief: brief.map(l => cutClean(l, BRIEF_LINE_MAX)).filter(Boolean).slice(0, 6) } : {}),
    // 1.8.0: the full card a tap opens. Dispatch drops it for an older Control Center.
    ...(card ? { card } : {}),
    // 1.64.0: the page, the words and the day behind each public fact, only where Control Center takes them (src/stages/facts.mjs).
    ...(facts?.length ? { facts } : {}),
  };
}

// ── The amplifier and network rows ──────────────────────────────────────────

const CLOSE = new Set(['1_reciprocated', '2_core_network']);
const KIND_NOUN = { investor: 'portfolio', ai_capital: 'investments', connector: 'network', ai_trainer: 'learners', student_educator: 'students', ceo_educator: 'members', broadcaster: 'audience' };

/**
 * Rows from the people Control Center says may reach many (amplifier_candidates)
 * and from close ties gone quiet (network). Also the reach questions worth
 * asking: the top few with no cited figure, once a month each.
 */
export function amplifierRows({ context, weekGoals, canon, files, at, titleMax = TITLE_MAX, fitFloor = FIT_FLOOR, wins = null, research: researchIn = null, openingsRequired = false, personRoutes = false, openingKind = 'question', dealCatchups = false, companyReads = false, angle = '', quotes = null }) {
  const L = lessons(context.feedback, at, context.records?.drafts, briefTakers(context));
  // This run's research where the dispatch has it (the openings the desk wrote in this run), else the context's.
  const research = Array.isArray(researchIn) ? researchIn : Array.isArray(context.research) ? context.research : [];
  const openingAsks = [];
  // A row person with no address is looked up where Control Center records what is found for any contact (features.person_routes).
  const personLooks = [], found = [];
  const lookFor = (id, name, company, rank) => {
    if (!personRoutes || routes[id]?.email_elsewhere || ['verified', 'unchecked'].includes(routes[id]?.email) || !hasFullName(name)) return;
    const base = `email:${id}`;
    const st = lookupState(base, research, { subject: { name }, lane: 'person' });
    if (st.state === 'found') { found.push({ subject_ref: `contact:${id}`, lane: 'person', kind: 'email', address: st.route.address, basis: st.route.basis, source_url: st.route.source_url, request_id: st.request_id }); return; }
    if (!['none', 'nothing'].includes(st.state)) return;
    const org = clean(company ?? '').replace(/[@\d]{6,}/g, '');
    const query = [
      `Work email address for ${name}${org ? ` of ${org}` : ''}, as published on their company's site, a speaker page or their own site, with the source.`,
      `${name}${org ? ` ${org}` : ''} contact email.`,
      `${name} email address${org ? ` ${org}` : ''} press, speaking or contact page.`,
    ][Math.min(st.tried, 2)];
    personLooks.push({ lane: 'person', key: id, base, score: rank, subject_ref: `contact:${id}`, state: st, query, why: `Held for want of an address: finding one lets Krish write to ${name}, still only on his yes.` });
  };
  const routes = context.routes ?? {};
  const sectorOf = new Map((context.companies ?? []).map(c => [c.domain, word(c.kind)]));
  const companyOf = new Map((context.companies ?? []).filter(c => typeof c?.domain === 'string').map(c => [c.domain, c]));
  const out = [], held = [], asks = [], profiles = [], unnamed = [];
  // A decision or an episode goes to one email a run: the next one picks the next option (pickUnused).
  const usedDecisions = new Set(), usedEpisodes = new Set(), pending = [];
  const seen = new Set();
  for (const c of Array.isArray(context.amplifier_candidates) ? context.amplifier_candidates : []) {
    const id = c.contact_id;
    if (typeof id !== 'string' || !UUID.test(id) || seen.has(id) || ['do_not_contact', 'closed'].includes(c.contacts?.status)) continue;
    seen.add(id);
    const kinds = kindsOf(c);
    if (!kinds.length) continue;
    const unfit = fitHold(c, fitFloor);
    if (unfit) { held.push(unfit); continue; }
    const fit = fitOf(c);
    const reach = reachOf(c, research);
    const sector = sectorOf.get(c.contacts?.company_domain) ?? null;
    const name = cleanName(c.contacts?.full_name ?? '');
    if (!hasFullName(name)) { held.push('no_full_name'); continue; }
    const subject = `contact:${id}`;
    const close = CLOSE.has(c.network_tier);
    // An appearance is on a show by name, never one of his own.
    const show = showOf(c, research);
    const ownShow = onOwnShow(c, research, show);
    const topic = topicOf(c, show);
    // Two kinds at once: one ask, the higher rank.
    const options = kinds.map(kind => {
      const ask = ASK_FOR[kind], row = ROW_FOR[ask];
      const ch = channelOf(routes[id], row);
      // The topic is what this one is about, or null: a blanket topic would let one "Not my topic" refuse a whole row for good.
      const features = { sector, topic, seniority: seniorityOf(c.current_title ?? c.contacts?.title) };
      const refused = refusedBy(L, { subject, row, kind, sector, topic: features.topic, band: reach.band }, at);
      return { kind, ask, row, ch, features, refused, serves: servesOf(row, weekGoals), s: ch ? score(reach, fit / 100, ch.weight, servesOf(row, weekGoals), close) : 0 };
    }).sort((a, b) => b.s - a.s);
    // Going on someone's channel needs a channel they own, named in their record: followers alone are not one.
    const owns = hasChannel(c);
    const blocked = o => o.ask !== 'appear' ? null : !owns ? 'no_channel' : ownShow ? 'own_show' : !show ? 'unnamed_channel' : null;
    const usable = options.filter(o => !blocked(o));
    const best = usable.find(o => o.ch && !o.refused);
    if (!best) {
      const why = usable.length ? usable.find(o => o.refused)?.refused ?? 'no_route' : blocked(options[0]);
      held.push(why);
      if (why === 'no_route') lookFor(id, name, c.current_company ?? c.contacts?.company ?? '', fit);
      // One of his own show's people may still be a tie to catch up with; a channel with no name is asked about once a month.
      if (why === 'own_show') seen.delete(id);
      if (why === 'unnamed_channel' && unnamed.length < 2) unnamed.push({ c, name });
      continue;
    }
    // The company as its own record writes it ("NBCUniversal", never "Nbcuniversal").
    const company = companyAsWritten(c.current_company ?? c.contacts?.company ?? '', [c.who, c.hook, c.why_them]);
    const variant = (L.pitchOff.get(best.row) ?? 0) % WORDS[best.ask].length;
    // Where a public fact needs its page (src/stages/facts.mjs), what a sentence copied from one says, or nothing said to be read.
    const cited = quotes ? quotes({ id, name, company }).find(q => readLine(q, { name, company })) ?? null : null, line = cited ? readLine(cited, { name, company }) : null, read = cited;
    // The audience a host's show has, only where a cited figure counts its audience; that figure is a summary's, with no page to quote.
    const audience = !quotes && best.ask === 'appear' && reach.value && AUDIENCE.test(reach.basis) && !/\bfollowers?\b/i.test(reach.basis) ? `its ${reach.value.toLocaleString('en-GB')} ${reach.basis.split(',')[0]}` : '';
    const record = [c.who, c.hook, c.why_them].filter(x => typeof x === 'string');
    // The words are written after every candidate is ranked, best first, so a decision or an episode goes to the strongest email (below).
    const wordsFor = () => {
      const decision = ['partner', 'introduce', 'teach'].includes(best.ask) ? pickUnused(DECISIONS, best.ask === 'partner' && best.kind !== 'ai_trainer' ? decisionTopic(topic, { backer: backsFounders(fundOf(company, record), record), company, sector, texts: record }) : topic, usedDecisions) : null;
      const episode = best.ask === 'appear' ? pickUnused(EPISODES, topic, usedEpisodes) : null;
      // Every option used this run: a further email would repeat one, so this one waits for a later run.
      if ((['partner', 'introduce', 'teach'].includes(best.ask) && !decision) || (best.ask === 'appear' && !episode)) return null;
      const drafted = WORDS[best.ask][variant]({ kind: best.kind, show, company, topic, audience, decision, episode, fund: fundOf(company, record), backer: backsFounders(fundOf(company, record), record),
        portfolio: portfolioNames(record), span: portfolioSpan(record) }, canon);
      // One thing from their own record, said to them, follows his opening line: the observation the ask rests on,
      // never the first sentence (Ruling, Krish, 2026-12-10).
      if (quotes) return line ? { ...drafted, lines: [drafted.lines[0], line, ...drafted.lines.slice(1)] } : drafted;
      const did = youFact(record.join(' '), name);
      return did ? { ...drafted, lines: [drafted.lines[0], `Read that ${did}.`, ...drafted.lines.slice(1)] } : drafted;
    };
    const title = titleCase(cleanName(c.current_title ?? c.contacts?.title ?? c.headline ?? ''));
    const card = cardFor({ c, id, name, title, company, ask: best.ask, kind: best.kind, reach, fit, serves: best.serves, canon, research, companyRow: companyOf.get(c.contacts?.company_domain) ?? null, at, show: best.ask === 'appear' ? show : '', ...(read ? { lead: [quoteReason(read)] } : {}) });
    if (!card) {
      held.push('thin_card');
      if (profiles.length < 2) profiles.push({ c, name, company });
      continue;
    }
    // Two employers named as current: the record is stale, so the card is held and who they are is asked again.
    if (cardClash(card, company)) {
      held.push('facts_disagree');
      if (profiles.length < 2) profiles.push({ c, name, company });
      continue;
    }
    const told = caseFor({ c, name, company, ask: best.ask, kind: best.kind, reach, fit, serves: best.serves, at });
    // A kind, sector or topic that has led to a good meeting before ranks higher on its row (src/stages/wins.mjs); nothing that has not won sinks.
    const lift = typeof wins?.lift === 'function' ? wins.lift({ kind: best.kind, sector: best.features.sector, topic: best.features.topic }) : 1;
    pending.push({ score: best.s * lift, row: best.row, words: wordsFor, make: words => rowProposal({
      row: best.row, ask: best.ask, contactId: id, name, at, files,
      title: titleFor(best.ask, best.kind, name, company, titleMax, show),
      why: `${name}${company ? ` (${company})` : ''} reads as ${best.kind.replace('_', ' ')}: ${clean(c.current_title ?? c.headline ?? c.contacts?.title ?? '')}. Reach: ${reach.band === 'unknown' ? 'not yet known' : reach.band.replace('_', ' ')} (${reach.basis}). Mindmake fit ${fit} of 100. One ask: ${best.ask}.`,
      because: told.because, brief: told.brief, card,
      action: actionFor(best.ch.channel, id, name, words), reach, kind: best.kind, features: best.features, serves: best.serves, facts: read ? [read] : null,
      evidence: reach.source_url ? [{ label: clean(`Reach: ${reach.basis}, as of ${reach.as_of.slice(0, 10)}`).slice(0, 500), url: reach.source_url }] : [],
    }) });
    // Rank by a cited figure where it is worth one question: the strongest without one.
    if (reach.value === null && asks.length < 4) asks.push({ c, kind: best.kind, name, company, score: best.s });
  }
  // Each row's best first, the rows taking turns, so every row gets its share of the decisions and episodes before
  // any row's tenth email does; each email takes the next option it has not had this run, and none left holds it.
  const byRow = new Map();
  for (const e of pending.sort((a, b) => b.score - a.score)) { if (!byRow.has(e.row)) byRow.set(e.row, []); byRow.get(e.row).push(e); }
  const queues = [...byRow.values()];
  for (let i = 0; queues.some(q => i < q.length); i++) for (const q of queues) {
    if (i >= q.length) continue;
    const words = q[i].words();
    if (!words) { held.push('options_used'); continue; }
    out.push({ score: q[i].score, proposal: q[i].make(words) });
  }
  // Close ties gone quiet: Control Center's quiet_ties (1.7.0) first, then its network read.
  const ties = [...(Array.isArray(context.quiet_ties) ? context.quiet_ties : []), ...(Array.isArray(context.network) ? context.network : [])];
  // 5.13 (Krish, 2026-11-14): a Pipeline deal gone quiet (records.stale_deals, features.deals_detail) makes its person a
  // catch-up whatever their tier, once nothing is on record for DEAL_QUIET_DAYS. Only a person Control Center serves a row
  // for can be written to; one it does not is held and counted. An open deal is never here: the SALES row and the deal's
  // own next step carry those, and the morning lane skips anyone with one.
  const staleOf = new Map();
  if (dealCatchups && Array.isArray(context.records?.stale_deals)) for (const d of context.records.stale_deals) if (typeof d?.contact_id === 'string' && UUID.test(d.contact_id) && !staleOf.has(d.contact_id)) staleOf.set(d.contact_id, d);
  const served = new Set(ties.map(n => n?.contact_id));
  for (const id of staleOf.keys()) if (!served.has(id) && !seen.has(id)) held.push('deal_person_not_served');
  // Plan item A2: the company site Control Center serves for a person, read by the desk only where their opening has nothing of their own to cite (src/stages/company.mjs).
  const sites = companySites(context), companyWants = [];
  let dealCount = 0;
  for (const n of ties) {
    const id = n.contact_id;
    const deal = typeof id === 'string' ? staleOf.get(id) ?? null : null;
    if (typeof id !== 'string' || !UUID.test(id) || seen.has(id) || (!deal && !CLOSE.has(n.network_tier)) || ['do_not_contact', 'closed'].includes(n.contacts?.status)) continue;
    // The last time they spoke is the later of a touch Control Center recorded and their last email (and, for a deal, its last touch).
    const touched = deal ? Date.parse(deal.last_touched ?? '') : NaN;
    const known = lastContact(n);
    const last = Number.isFinite(touched) ? Math.max(touched, known ?? -Infinity) : known;
    // Gone quiet: a real relationship, nothing for 90 days (a deal, 30). With no date at all, quiet is unknown.
    if (last === null || Date.parse(at) - last < (deal ? DEAL_QUIET_DAYS : 90) * DAY) continue;
    seen.add(id);
    const unfit = fitHold(n, fitFloor);
    if (unfit) { held.push(unfit); continue; }
    const fit = fitOf(n);
    const name = cleanName(n.contacts?.full_name ?? '');
    const subject = `contact:${id}`;
    const ch = channelOf(routes[id], 'network');
    const refused = refusedBy(L, { subject, row: 'network', kind: null, sector: null, topic: null, band: 'unknown' }, at);
    if (!hasFullName(name) || !ch || refused) { held.push(refused ?? (ch ? 'no_full_name' : 'no_route')); if (!ch && !refused) lookFor(id, name, n.current_company ?? n.contacts?.company ?? '', fitOf(n)); continue; }
    const serves = servesOf('network', weekGoals);
    const variant = (L.pitchOff.get('network') ?? 0) % WORDS.relationship.length;
    const reach = { value: null, band: 'unknown', basis: 'a relationship, not an audience', source_url: null, as_of: null };
    const company = companyAsWritten(n.current_company ?? n.contacts?.company ?? '', [n.who, n.hook, n.why_them]);
    const role = titleCase(cleanName(n.current_title ?? n.contacts?.title ?? ''));
    const cardArgs = { c: n, id, name, title: role, company, ask: 'relationship', kind: null, reach, fit, serves, canon, research, companyRow: companyOf.get(n.contacts?.company_domain) ?? null, quietSince: monthYear(new Date(last).toISOString()), at };
    let card = cardFor(cardArgs);
    if (!card) { held.push('thin_card'); continue; }
    if (cardClash(card, company)) { held.push('facts_disagree'); if (profiles.length < 2) profiles.push({ c: n, name, company }); continue; }
    // One thing about them and the history between you: a catch-up with neither is a template, and is not written.
    // The catch-up is about one fact on the card, never their employer alone (Control Center's read of 6 November: six of eight were).
    // The opening is written by the desk from one fact on the card and read by fixed rules (src/stages/openings.mjs);
    // where the desk is open, one not written or not passing holds the catch-up, never a frame in its place.
    // Only where their own facts give none does one thing their company's own website says stand in, with its page on the card.
    const site = sites.get(id.toLowerCase()) ?? null;
    const siteFacts = site ? companyFactsFor({ site, research, at }) : [];
    // Where a public fact needs its page, the opening is written from a sentence copied from one, else from his own record alone:
    // a post, a role change or a company site with no such sentence is a public fact it cannot show, so it is not the subject.
    const read = quotes ? quotes({ id, name, company })[0] ?? null : null;
    const theirs = quotes ? { ...n, facts: [], intent_summary: null } : n;
    const reasons = quotes ? whyLines(theirs, { ask: 'relationship', quietSince: null, company: null, profile: null, at }) : card.why;
    const op = opening({ id, name, card: theirs, why: reasons, quote: read, research, required: openingsRequired, at, kind: openingKind, last: monthYear(n.email_last) ?? monthYear(n.contacts?.last_touch_at), company: quotes ? [] : siteFacts, angle });
    const askScore = fit * (1 + Math.min(2, (Date.parse(at) - last) / (365 * DAY)));
    if (op.request) openingAsks.push({ score: askScore, request: op.request });
    if (op.source) card = cardFor({ ...cardArgs, extraSources: [op.source] }) ?? card;
    if (op.hold === 'opening_no_fact' && companyReads && !quotes && site && !siteFacts.length) companyWants.push({ site, score: askScore });
    if (op.hold) { held.push(quotes && op.hold === 'opening_no_fact' ? 'fact_no_page' : op.hold); continue; }
    const specific = op.sentence ?? specificOf(theirs, { why: reasons }), history = historyOf(n, { why: card.why });
    if (!specific) { held.push('nothing_specific'); continue; }
    const told = caseFor({ c: n, name, company, ask: 'relationship', kind: null, reach, fit, serves, at, deal });
    if (deal) dealCount += 1;
    out.push({ score: (score({ band: 'unknown', value: null }, fit / 100, ch.weight, serves, true) + Math.min(2, (Date.parse(at) - last) / (365 * DAY))) * fit / 100, proposal: rowProposal({
      row: 'network', ask: 'relationship', contactId: id, name, at, files,
      // A deal's catch-up is its own play, keyed by the month, so it never shares an id or a close with a tie's catch-up.
      ...(deal ? { play: 'deal_catchup', month: at.slice(0, 7) } : {}),
      title: fitTitleWithin(titleMax, `Catch up with ${name}`, `Catch up with ${first(name)}`),
      why: deal
        ? `${name}'s deal went quiet (${dealState(deal)}), with nothing on record for ${Math.round((Date.parse(at) - last) / DAY)} days. Mindmake fit ${fit} of 100.`
        : `${name} is a close tie with nothing on record for ${Math.round((Date.parse(at) - last) / DAY)} days. Mindmake fit ${fit} of 100.`,
      because: told.because, brief: told.brief, card,
      action: actionFor(ch.channel, id, name, WORDS.relationship[variant]({ specific, history, company, note: op.sentence && openingsRequired ? op.sentence : null })), reach,
      // A relationship has no topic: "Not my topic" is never asked of a tie.
      kind: null, features: { sector: null, topic: null, seniority: seniorityOf(n.current_title ?? n.contacts?.title) }, serves, evidence: [],
      facts: read && op.sentence ? [read] : null,
    }) });
  }
  const month = at.slice(0, 7);
  const research_requests = asks.sort((a, b) => b.score - a.score).map(({ c, kind, name, company }) => ({
    request_id: `reach:${c.contact_id}:${month}`, kind: 'question', subject_ref: `contact:${c.contact_id}`,
    query: clean(`How many people does ${name}${company ? ` of ${company}` : ''} reach through their ${KIND_NOUN[kind]}? Give one number, what it counts, and the source with its date.`).slice(0, 400),
    why: clean(`Ranks an ask to ${name} by how far a yes travels.`).slice(0, 300),
  })).filter(r => !research.some(x => x.request_id === r.request_id));
  // A card too thin to show: ask once a month who they are, so the next run can say it (protocol 1.8.0).
  const profile_requests = profiles.map(({ c, name, company }) => ({
    request_id: `profile:${c.contact_id}:${month}`, kind: 'question', subject_ref: `contact:${c.contact_id}`,
    query: clean(`Who is ${name}${company ? ` of ${company}` : ''}? In two or three sentences: their role, what their organisation does, and one recent public fact about their work, each with its source and date.`).slice(0, 400),
    why: clean(`Fills the card Krish reads before deciding whether to contact ${name}.`).slice(0, 300),
  })).filter(r => !research.some(x => x.request_id === r.request_id));
  // A channel they own with no name on record: ask once a month what it is called, so an appearance can name it.
  const channel_requests = unnamed.map(({ c, name }) => ({
    request_id: `channel:${c.contact_id}:${month}`, kind: 'question', subject_ref: `contact:${c.contact_id}`,
    query: clean(`What podcast, newsletter or show does ${name} host or run? Give its exact name, how often it publishes, and its audience size, each with its source and date.`).slice(0, 400),
    why: clean(`Names the show a guest pitch to ${name} would be for.`).slice(0, 300),
  })).filter(r => !research.some(x => x.request_id === r.request_id));
  // Openings first, for the ties likeliest to be shown: at most OPENINGS_PER_RUN a run, each asked once (its id replays).
  const opening_requests = openingAsks.sort((a, b) => b.score - a.score).map(a => a.request).slice(0, openingKind === 'write' ? WRITES_PER_RUN : OPENINGS_PER_RUN);
  return { rows: out, held, research: [...opening_requests, ...research_requests, ...profile_requests, ...channel_requests], lookups: personLooks, found, deal_catchups: dealCount, ...(companyReads ? { company_reads: companyWants } : {}) };
}

/** The title on his phone. At 1.7.0 (max 56) the line under it says who they are, so the company is left off. */
export function titleFor(ask, kind, rawName, company, max = TITLE_MAX, show = '') {
  // A title is his line, and "Offer Dr. Avery" is a title in it: the name goes in without one.
  const name = givenParts(rawName).join(' ') || cleanName(rawName);
  const f = first(name);
  const at = max < TITLE_MAX ? '' : company;
  const fit = (...options) => fitTitleWithin(max, ...options);
  if (ask === 'partner') return kind === 'ai_trainer'
    ? fit(`Pair Mindmake with ${name}'s AI training`, `Pair Mindmake with ${f}'s AI training`)
    : fit(`Offer ${name}${at ? ` at ${at}` : ''} a session for their leaders`, `Offer ${name} a session for their leaders`, `Offer ${f} a session for their leaders`, `Offer ${f} a session`);
  if (ask === 'introduce') return fit(`Ask ${name} for one introduction`, `Ask ${f} for one introduction`);
  if (ask === 'buyer') return fit(`Write to ${name} about Mindmake`, `Write to ${f} about Mindmake`, `Write to ${f}`);
  if (ask === 'cited') return fit(`Write to ${name} about their cited page`, `Write to ${f} about their cited page`, `Write to ${f}`);
  if (ask === 'appear') return show ? fit(`Ask ${name} to have you on ${show}`, `Ask ${f} to have you on ${show}`, `Ask to go on ${show}`, `Ask ${f} for a guest spot`) : fit(`Ask to go on ${name}'s channel`, `Ask to go on ${f}'s channel`);
  if (ask === 'teach') return fit(`Offer ${name} a session for their ${kind === 'student_educator' ? 'students' : 'leaders'}`, `Offer ${f} a session for their ${kind === 'student_educator' ? 'students' : 'leaders'}`, `Offer ${f} a session`);
  return fit(`Reach out to ${name}`, `Reach out to ${f}`);
}

// ── New suggestions each run (Krish, 2026-11-06) ───────────────────────────
// Every live run from 4 November sent the same 29 proposals. Each report now
// carries one `Shown:` line, a short digest of every proposal it posted, and
// the next runs read it back from Control Center's own list of this engine's
// recent reports (`features.recent_reports`), never a ledger of ours. What was
// shown and has not been decided goes behind what he has not seen; a decision
// already keeps a declined or acted-on subject away (lessons, pitchedStages).

export const SHOWN_LINE = /^Shown: /;
/** The short digest a Shown line carries for a proposal: its id's first eight hex characters after the prefix. Pure. */
export const shortId = id => (/^[a-z]+-([0-9a-f]{8})/.exec(String(id ?? ''))?.[1]) ?? null;
/** This run's Shown line, or null when it posted nothing to rotate. Pure. */
export function shownLine(proposals) {
  const ids = [...new Set((Array.isArray(proposals) ? proposals : []).map(p => shortId(p?.proposal_id)).filter(Boolean))];
  return ids.length ? `Shown: ${ids.join(' ')}.`.slice(0, 500) : null;
}
/** How many of the recent reports showed each proposal, as a lookup by proposal id; null when the reports could not be read. Pure. */
export function shownHistory(reports) {
  if (!Array.isArray(reports)) return null;
  const count = new Map();
  for (const r of reports) {
    const line = (Array.isArray(r?.activity) ? r.activity : []).map(a => (typeof a === 'string' ? a : a?.line ?? '')).find(l => SHOWN_LINE.test(l));
    for (const id of new Set(line ? (line.match(/\b[0-9a-f]{8}\b/g) ?? []) : [])) count.set(id, (count.get(id) ?? 0) + 1);
  }
  return id => count.get(shortId(id)) ?? 0;
}

/** Every row on, PER_ROW a row: today's rows, and the default week spec's (src/crew/compile.mjs). */
export const LANES = Object.freeze(Object.fromEntries(ROWS.map(r => [r, Object.freeze({ on: true, max: PER_ROW })])));
/**
 * Rank inside each row, keep the row's cap (PER_ROW unless the week spec says
 * otherwise; none on a row it turned off), and drop the engine's own field
 * that names the person. A row turned off counts apart from the cap, and an
 * entry `uncounted` names is kept at its own rank without using a place.
 */
export function rankRows(entries, lanes = LANES, shown = null, uncounted = null) {
  const byRow = new Map(ROWS.map(r => [r, []]));
  for (const e of entries) byRow.get(e.proposal.row)?.push(e);
  const kept = [];
  let dropped = 0, off = 0;
  const times = id => (typeof shown === 'function' ? shown(id) : 0);
  for (const [row, list] of byRow) {
    const lane = lanes[row] ?? LANES[row];
    if (!lane.on) { off += list.length; continue; }
    // What recent runs showed and he has not acted on goes behind what he has not seen (rotation, Krish 2026-11-06).
    list.sort((a, b) => times(a.proposal.proposal_id) - times(b.proposal.proposal_id) || b.score - a.score || a.proposal.proposal_id.localeCompare(b.proposal.proposal_id));
    let taken = 0, rank = 0;
    for (const e of list) {
      const { name, ...p } = e.proposal;
      if (uncounted?.(e)) kept.push({ ...p, rank: ++rank });
      else if (taken < lane.max) { taken++; kept.push({ ...p, rank: ++rank }); } else dropped++;
    }
  }
  return { kept, dropped, off };
}

/** Control Center writes nobody a second note this soon after a draft for them was cleared unsent, or a note was sent (its CLEARED_REST_DAYS and SENT_HOLD_DAYS). */
export const REST_DAYS = 14;
/**
 * Who can take a new note in Krish's box now, from the drafts Control Center serves: `waiting` has one unsent there, and
 * `resting` had one cleared unsent or sent in the last REST_DAYS. A draft with no contact, and a record not served, name
 * nobody. Pure.
 */
export function boxState(drafts, at) {
  const waiting = new Set(), resting = new Set(), now = Date.parse(at ?? '');
  const time = v => { const t = Date.parse(v ?? ''); return Number.isFinite(t) ? t : null; };
  const lately = v => { const t = time(v); return t !== null && now - t < REST_DAYS * 86400000; };
  for (const d of Number.isFinite(now) && Array.isArray(drafts) ? drafts : []) {
    if (typeof d?.contact_id !== 'string' || d.mailbox === 'jonny') continue;
    const id = d.contact_id.toLowerCase();
    if (d.sent_at == null && d.binned_at == null) waiting.add(id);
    else if (d.sent_at != null ? lately(d.sent_at) : lately(d.created_at)) resting.add(id);
  }
  for (const id of waiting) resting.delete(id);
  return { waiting, resting };
}
/**
 * rankRows with each row's places kept for people a note can be written to (Krish, 2026-12-31: "get the growth engine
 * writing more messages for my mailbox"). Somebody whose draft waits in his box keeps their rank, since that draft needs
 * its proposal, but uses none of the row's places. Somebody resting is left off: Control Center would not draft them, and
 * they were taking the place of somebody it would. Pure.
 */
export function rankFree(entries, lanes = LANES, shown = null, { drafts = null, at = null } = {}) {
  const { waiting, resting } = boxState(drafts, at);
  const who = e => String(e?.proposal?.target ?? '').toLowerCase();
  const open = entries.filter(e => !resting.has(who(e)));
  return { ...rankRows(open, lanes, shown, e => waiting.has(who(e))), rested: entries.length - open.length };
}
