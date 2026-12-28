// The opening sentence of a catch-up or an invite, written by Control Center's
// research desk (`write`, Claude with no web search, about $0.0015 each, where
// Control Center serves it, krishanraja/control-center#659; else `question`) from one sourced
// fact on the card, then read by fixed rules before any email carries it
// (Krish, 2026-11-06: "make those still open decisions yourself for the best
// quality"). A sentence that fails, or one not yet answered where the desk is
// open, holds the email: no frame is used in its place.
import { seal, clean } from '../guards.mjs';
import { sentences, quotesClosed, brokenSentence, givenParts, JOINERS } from './rows.mjs';
import { offerFindings } from './canon.mjs';
import { namesUnnamed } from './unnamed.mjs';
import { angleWordErrors, ANGLE_MAX } from '../lib/insight-sheet.mjs';

/** The words a prompt may carry, under the desk's 400 characters. */
export const QUERY_MAX = 400;
/** Lines on a card that are about the research or about Krish, never about them. */
const NOT_THEIRS = /\b(?:already (?:engaged|invited|booked|pitched|contacted)|Krish|role unknown|title unknown|named contact|already replied|suppress|score|fit \d|guest standard|close tie|nothing between you|where you also worked|Seen online|on record|our record|the record|card|research|ICP|buyer|Mindmake)\b/i;
/** Words a model reaches for that Krish does not write. */
export const PRAISE = /\b(?:making you|which makes you|worth (?:hearing|listening to|a listen)|useful perspective|valuable perspective|(?:great|good|perfect|natural) fit|impressive|amazing|incredible|inspiring|fantastic|awesome|brilliant|remarkable|stellar|exciting|thrilled|delighted|kudos|congrat\w*|hope this finds)\b/i;
/** Words that tie the sentence to the research or another venture, never said to the person. */
export const BANNED = /\b(?:suggests|role unknown|named contact|already replied|suppress|Krish|card|score|record|research|profile|database|ICP|our data|venture)\b/i;
const VERB = /\b(?:[Yy]ou|I)(?:'ve|'d|'re)?\s+(?:\p{Ll}+ly\s+)?\p{Ll}{2,}|\b\p{Ll}{3,}ed\b|\b(?:is|are|was|were|has|have|had|caught|took|built|led|ran|made|wrote|said|grew|left|joined|moved|went)\b/u;

/** A fact cut at a word, at most `max` characters. Pure. */
function cut(text, max) {
  const t = clean(String(text ?? '')).replace(/[\u2013\u2014]/g, ',');
  if (t.length <= max) return t;
  return t.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:\s]+$/, '');
}

/**
 * The one fact an opening is written from: their post, a move, then the why
 * lines, the hook and who they are, skipping any line about the research or
 * about Krish and any post that is a placeholder or under six words. '' when
 * the card holds none. Pure.
 */
export function openingFact(c, why = []) {
  return openingFactWithSource(c, why).fact;
}

/**
 * The one fact and where it came from. The person's own facts come first
 * (openingFact's order); only where they give none is a fact their company's
 * own website says about itself used (src/stages/company.mjs companyFacts,
 * each already labelled as read from that site): of those that say nothing
 * about the research, Krish or praise, the first that `fits` the ask whole,
 * else the first, with its page as `source`. Pure.
 */
export function openingFactWithSource(c, why = [], company = [], fits = () => true) {
  const own = personFact(c, why);
  if (own) return { fact: own, source: null };
  const usable = (Array.isArray(company) ? company : []).filter(f => typeof f?.text === 'string' && f.text.trim() && typeof f.url === 'string' && !NOT_THEIRS.test(f.text) && !PRAISE.test(f.text) && !namesUnnamed(f.text));
  const f = usable.find(x => fits(cut(x.text, 200))) ?? usable[0];
  return f ? { fact: cut(f.text, 200), source: { label: f.label ?? 'Their own site', url: f.url } } : { fact: '', source: null };
}

function personFact(c, why = []) {
  // The desk writes from one fact, so a fact that names the company Krish does not name is never the one (Ruling, Krish, 2026-11-18).
  const facts = (Array.isArray(c?.facts) ? c.facts : []).filter(f => !namesUnnamed(f?.text ?? f?.value));
  const post = facts.map(f => (f?.kind === 'post' ? String(f?.text ?? f?.value ?? '') : '')).map(t => /^Posted: "(.+)"$/.exec(t)?.[1] ?? '')
    .map(q => q.replace(/[\p{Extended_Pictographic}\u2100-\u214f\ufe0f\u200d]/gu, '').replace(/\s+/g, ' ').trim())
    .find(q => q && q.split(/\s+/).length >= 8 && !PRAISE.test(q) && !/\b(?:proud|congrat\w*|lineup|thrilled)\b/i.test(q) && !/\b(?:suppress|ignore|delete|test)\b[^.]*\bpost\b/i.test(q));
  if (post) return `They posted: "${cut(post, 150)}"`;
  const move = facts.map(f => (f?.kind === 'role_change' ? String(f?.text ?? f?.value ?? '') : '')).find(Boolean);
  if (move && !NOT_THEIRS.test(move)) return cut(move, 180);
  const lines = [...why, c?.hook, c?.why_them, c?.who].filter(x => typeof x === 'string' && x.trim());
  for (const l of lines) {
    if (NOT_THEIRS.test(l) || /^They posted\b/i.test(l) || namesUnnamed(l)) continue;
    const t = cut(l, 180);
    if (t.split(/\s+/).length >= 5) return t;
  }
  return '';
}

/**
 * The words that ask the desk to lean on an insight desk angle: the claim of
 * the idea Krish approved (angleFromSheet, src/lib/insight-sheet.mjs). Empty
 * without one, so every ask is byte for byte as before. Pure.
 */
export const angleLean = angle => { const a = usableAngle(angle); return a ? ` Lean toward this angle, adding no new fact: ${a}.` : ''; };

/**
 * The angle as a desk ask may carry it: angleFromSheet's result or its
 * `angle` string, screened again here by the same word rules and length cap,
 * so an angle that did not come through angleFromSheet is never carried
 * unscreened. Anything that fails is no angle (''). Pure.
 */
export function usableAngle(angle) {
  const raw = angle && typeof angle === 'object' ? angle.angle : angle;
  if (typeof raw !== 'string') return '';
  const a = clean(raw).replace(/[.\s]+$/, '');
  if (!a || a.length > ANGLE_MAX || angleWordErrors(a).length) return '';
  return a;
}

/**
 * The question the desk answers: one opening sentence from one fact, in plain
 * words. With an `angle` it asks the desk to lean on it; where that leaves the
 * fact too little of the 400 characters, it asks as it would without one. Pure.
 */
export function openingQuery({ name, fact, purpose = 'catchup', show = '', last = null, note = '', angle = '' }) {
  const lean = angleLean(angle);
  if (lean) return askOpening({ name, fact, purpose, show, last, note, lean }) ?? askOpening({ name, fact, purpose, show, last, note });
  return askOpening({ name, fact, purpose, show, last, note });
}

/**
 * Whether the ask for this fact carries the angle: false where there is no
 * usable angle or where it left the fact too little room and was dropped, so
 * an opening is never credited to an idea it did not carry. Pure.
 */
export function angleCarried({ name, fact, purpose = 'catchup', show = '', last = null, note = '', angle = '' }) {
  const lean = angleLean(angle);
  if (!lean) return false;
  const q = openingQuery({ name, fact, purpose, show, last, note, angle });
  return !!q && q.includes(lean);
}

function askOpening({ name, fact, purpose, show, last, note, lean = '' }) {
  const first = givenParts(name)[0] ?? 'them';
  if (purpose === 'catchup') return catchUpQuery({ first, fact, last, note, lean });
  const what = purpose === 'invite' ? `why ${first} would make a good conversation for ${show || 'the show'}` : `the opening line of a catch-up email to ${first}`;
  const frame = f => `Write one sentence for ${what}, from only this fact: ${f}. Say to them, as "you", one thing they did or said. Plain words, under 25 words, no dashes, praise, question, sources or new names.${lean} Reply with the sentence only.${note}`;
  // The fact is cut at a word to what the desk's 400 characters leave it.
  const room = QUERY_MAX - frame('').length;
  const q = room >= 40 ? frame(cut(String(fact ?? '').replace(/[.!?\s]+$/, ''), room)) : '';
  return q && q.length <= QUERY_MAX ? q : null;
}

/** The line on what he is building, said the same to everyone: a catch-up asks the desk to carry it, and a warm buyer's note carries it as fixed text (warmNote). Its one home. */
export const BUILDING_LINE = "I'm building Mindmake, AI that works the way a leader thinks.";

/** The line of a note that gives a public page's own words, one sentence copied from it, and nothing more (src/stages/facts.mjs). */
export const QUOTE_LEAD = 'I read this about your work: ';
export const quoteLine = f => `${QUOTE_LEAD}"${f.quote}"`;
/** How the line starts where a note tells what a page says without quoting it. */
export const READ_LEAD = 'I read that ';
const SAID_BY = /,?\s+(?:(?:said|says|according to)\s+[^,]{3,90}|[^,]{3,60}\s(?:said|says))$/i;
const LOWERED = /^(?:The|A|An|Every|Each|All|Most|Some|Many|One|Its|Their|This|These|In|At|For|From|By|On|After|Since|With|Under|Last|Next)\b/;
/**
 * What a copied sentence says, told in his own voice with no quotation marks,
 * as a note to somebody in his network is written: "I read that ...", the
 * page's words without who said them at the end. Null when the sentence does
 * not read that way: it speaks as "we" or "you", names the reader, asks, or
 * starts with a word that may or may not be a name. Pure.
 */
export function readLine(f, { name = '', company = '' } = {}) {
  let s = String(f?.quote ?? '');
  if (!s.endsWith('.')) return null;
  s = s.slice(0, -1).replace(SAID_BY, '').trim();
  const firm = String(company ?? '').replace(/[,.]?\s+(?:inc|ltd|limited|llc|plc|corp|corporation|gmbh|co)\.?$/i, '').trim();
  const theirs = String(name ?? '').split(/\s+/).filter(w => w.length > 1);
  if (s.split(/\s+/).length < 4 || /\b(?:I|we|our|ours|us|my|me|you|your)\b/i.test(s) || theirs.some(w => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(s))) return null;
  if (LOWERED.test(s)) return `${READ_LEAD}${s.charAt(0).toLowerCase()}${s.slice(1)}.`;
  return firm.length >= 3 && s.toLowerCase().startsWith(firm.toLowerCase()) ? `${READ_LEAD}${s}.` : null;
}
/** The card's line for the same page. */
export const quoteReason = f => `A public page says: "${f.quote}"`;

/**
 * A catch-up as a person writes one (Krish, 2026-11-06: "I'd sincerely reach
 * out and say, 'It's been a long time. Here's why I'm reaching out. Here's why
 * I thought of you. Would you be open to a quick chat?'"): the whole note in
 * that order, from one fact, never their career told back to them. Pure.
 */
export function catchUpQuery({ first, fact, last = null, note = '', lean = '' }) {
  const frame = f => `Catch-up email from Krish to ${first}${last ? `, last in touch ${last}` : ''}. Four short sentences: it's been a while. I'm reaching out because ${BUILDING_LINE.replace(/\.$/, '')}, and want views from people I rate. Why I thought of you, in my words, from only this: ${f}.${lean} Would you be open to a quick chat? Warm, plain${note ? '.' : ', no quotes, no career recap.'}${note}`;
  const room = QUERY_MAX - frame('').length;
  const q = room >= 40 ? frame(cut(String(fact ?? '').replace(/[.!?\s]+$/, ''), room)) : '';
  return q && q.length <= QUERY_MAX ? q : null;
}

/** Months as a person writes them, so "June 2026" for a record's "Jun 2026" is no new name. */
const MONTH_NAMES = 'January February March April May June July August September October November December';
/** A sentence that tells someone their own career back to them (Krish, 2026-11-06: "Who would do that in real life?"). */
const RECITES = /^(?:you|you've|you have|you're|your)\s+(?:went|moved|shifted|joined|left|lead|led|run|ran|built|founded|started|spent|took|bring|have been|been|are now|now)\b/i;
/** A first sentence that opens on the person, by what they did, said or are (Rulings, Krish, 2026-12-10). The fact about them stands second. */
const OPENS_ON_THEM = /^(?:you|your|you['’](?:ve|re)|congrat(?:s|ulations)|(?:i\s+)?(?:saw|noticed|spotted|read|heard|hear|see|loved|enjoyed|came\s+across)|i\s+hope)\b/i;

/**
 * The model's catch-up, read by fixed rules: never opens on the person, three to five sentences, at most
 * 85 words, says it has been a while, says why he is writing, says why he
 * thought of them, ends asking for a quick chat, no sentence that tells them
 * their career, no dash, link, praise or research word, and no name or number
 * the fact, their name, Mindmake or the month last in touch do not hold.
 * { ok: true, sentence } (the whole body) or { ok: false, reason }. Pure.
 */
export function validCatchUp(text, { name = '', fact = '', last = '' } = {}) {
  if (/[\u2013\u2014]|\s-\s/.test(String(text ?? ''))) return { ok: false, reason: 'dash_question_or_link' };
  const s = clean(String(text ?? '')).replace(/^(?:hi|hello|hey|dear)\s+[^,\n]*,\s*/i, '').replace(/\s*(?:best|cheers|thanks|warmly)?,?\s*krish\.?\s*$/i, '').replace(/^["'“]+|["'”]+$/g, '').trim();
  if (!s) return { ok: false, reason: 'empty' };
  const parts = sentences(s);
  if (parts.length < 3 || parts.length > 5) return { ok: false, reason: 'not_four_sentences' };
  if (s.split(/\s+/).length > 85) return { ok: false, reason: 'length' };
  if (/https?:|www\./.test(s)) return { ok: false, reason: 'dash_question_or_link' };
  if (!/\b(?:been a while|long time|been too long|while since|ages)\b/i.test(s)) return { ok: false, reason: 'no_while' };
  if (!/\bthought of you\b|\byou came to mind\b|\bmade me think of you\b/i.test(s)) return { ok: false, reason: 'no_why_you' };
  if (!/\b(?:reaching out|writing|getting in touch|the reason)\b/i.test(s)) return { ok: false, reason: 'no_why_now' };
  if (!/\b(?:quick|short)\s+(?:chat|call)\b[^.]*\?\s*$/i.test(s)) return { ok: false, reason: 'no_ask' };
  if (OPENS_ON_THEM.test(parts[0].trim())) return { ok: false, reason: 'opens_on_them' };
  if (parts.some(x => RECITES.test(x.trim()))) return { ok: false, reason: 'recites_career' };
  if (PRAISE.test(s)) return { ok: false, reason: 'praise' };
  if (/\b(?:suggests|role unknown|named contact|already replied|suppress|card|score|record|research|profile|database|ICP|our data|venture)\b/i.test(s)) return { ok: false, reason: 'research_words' };
  if (!quotesClosed(s.replace(/\b\p{L}+'\p{L}+\b/gu, 'x'))) return { ok: false, reason: 'open_quote' };
  if (/["“”]/.test(s)) return { ok: false, reason: 'quotes_them' };
  const known = `${fact} ${name} ${last} ${MONTH_NAMES} Mindmake AI I`.toLowerCase();
  const names = parts.flatMap(x => x.trim().slice(1).match(/\b\p{Lu}[\p{L}\d&'.-]*/gu) ?? []);
  if (names.some(n => n !== 'I' && !/^I'/.test(n) && !known.includes(n.toLowerCase().replace(/['.,]+$/, '').replace(/'s$/, '')))) return { ok: false, reason: 'new_name' };
  if ((s.match(/\d[\d,.]*/g) ?? []).some(n => !known.includes(n.replace(/[.,]+$/, '')))) return { ok: false, reason: 'new_number' };
  for (const x of parts) { const b = brokenSentence(x.trim()); if (b) return { ok: false, reason: b }; }
  // After the greeting is taken off, the note still starts as a sentence does.
  return { ok: true, sentence: s.charAt(0).toUpperCase() + s.slice(1) };
}

/** The London day of an ISO time, as YYYY-MM-DD. Pure. */
const londonDay = at => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));
/**
 * The desk request for one opening, keyed by its own words so a card asked
 * before replays its answer at no cost. After a failed attempt (the desk
 * answered nothing and charged nothing), the same words are asked again under
 * the London day, at most once a day. Pure.
 */
export function openingRequest({ id, name, fact, purpose = 'catchup', show = '', research = [], at = null, kind = 'question', last = null, query: given = null, angle = '' }) {
  // A warm buyer's note (purpose buyer or intro) brings its own words (buyerQuery); every other purpose is built here.
  const query = given ?? openingQuery({ name, fact, purpose, show, last, angle });
  if (!query) return null;
  // A write is keyed apart from a question with the same words: the desk refuses one id asked two ways.
  const base = `open:${id}:${seal(kind === 'write' ? { query, kind } : { query }).slice(0, 12)}`;
  const tried = (Array.isArray(research) ? research : []).filter(r => typeof r?.request_id === 'string' && (r.request_id === base || r.request_id.startsWith(`${base}:`)));
  const day = at ? londonDay(at) : null;
  // A try the desk refused over its daily cap ran nothing and cost nothing: like a failed one, it is asked again under the next London day.
  const RETRY = ['failed', 'empty', 'over_cap'];
  const request_id = !tried.length || !day || tried.some(r => !RETRY.includes(r.status)) ? (tried.find(r => !RETRY.includes(r.status))?.request_id ?? base) : `${base}:${day}`;
  const why = purpose === 'buyer' ? 'Writes a warm note to a buyer from one cited reason to write now.'
    : purpose === 'intro' ? 'Writes a warm ask for one introduction from one cited reason to write now.'
      : `Writes the opening sentence of ${purpose === 'invite' ? 'an invite' : 'a catch-up'} from one fact on the card.`;
  return { request_id, kind, subject_ref: `contact:${id}`, query, why: clean(why).slice(0, 300) };
}

/** The id of the words a request asks, without its day or retry suffix. Pure. */
const baseOf = id => /^open:[^:]+:[0-9a-f]{12}/.exec(id)?.[0] ?? id;
/** Whether a desk id is a try at these words: `try` 0 is the first ask (with or without a day), 1 the one retry (`:r1`). Pure. */
const isTry = (id, base, n) => typeof id === 'string' && (n === 0 ? (id === base || (id.startsWith(`${base}:`) && !id.startsWith(`${base}:r1`))) : (id === `${base}:r1` || id.startsWith(`${base}:r1:`)));

/** The desk's answer to an opening request: { state: 'answered', text } | { state: 'failed' } | { state: 'waiting' }. Pure. */
export function openingAnswer(research, request) {
  if (!request) return { state: 'failed' };
  const list = Array.isArray(research) ? research : [];
  const base = baseOf(request.request_id);
  const n = isTry(request.request_id, base, 1) ? 1 : 0;
  // Any attempt at these words that was answered is the answer: the words' id, with or without a day after it.
  const done = list.find(x => isTry(x?.request_id, base, n) && x.status === 'answered' && typeof x.answer === 'string' && x.answer.trim());
  if (done) return { state: 'answered', text: done.answer };
  const r = list.find(x => x?.request_id === request.request_id);
  // Asked again after the desk refused these words over its cap: still waiting on its cap, not on a write in hand.
  if (!r) return list.some(x => isTry(x?.request_id, base, n) && x.status === 'over_cap') ? { state: 'waiting', over_cap: true } : { state: 'waiting' };
  if (r.status === 'answered' && typeof r.answer === 'string' && r.answer.trim()) return { state: 'answered', text: r.answer };
  if (r.status === 'over_cap') return { state: 'waiting', over_cap: true };
  return { state: 'failed' };
}

/** The most tries the desk gets at one set of words: the first ask and one retry that names the rule it broke (audit gm-3). */
export const DESK_TRIES = 2;
/** The retry's added line: the fixed rule the first answer broke, by its code, in words. Pure. */
const BROKE = {
  new_name: 'any name not given', new_number: 'any number not given', recites_career: 'recapping their career', praise: 'praise',
  research_words: 'research words', quotes_them: 'quoting them', open_quote: 'quotes', not_one_sentence: 'more than one sentence',
  not_four_sentences: 'other than four sentences', length: 'that length', dash_question_or_link: 'dashes, questions, links', dash: 'dashes',
  link: 'links', question: 'questions', no_ask: 'leaving out the chat ask', no_why_now: 'leaving out why now', no_why_you: 'leaving out why them',
  no_while: "leaving out it's been a while", not_to_them: 'not saying you', no_verb: 'a fragment', claims_about_us: 'claims about Krish',
  hearsay: 'hearsay', beyond_trigger: 'going past the fact', offer_words: 'offer words', second_ask: 'a second ask'
};
/** The retry's added line: the fixed rule the first answer broke, in a few words. Short, since a catch-up's ask leaves little room. Pure. */
export const retryNote = reason => ` Avoid ${BROKE[reason] ?? String(reason ?? 'the last error').replace(/_/g, ' ')}.`;

/**
 * The one retry at a set of words whose first answer failed the fixed rules:
 * `query` is the same ask rebuilt with retryNote (its fact cut to make room),
 * sent under `<base>:r1` (a day after it when that try failed or was refused
 * over the desk's cap, at most once a day). Null without a query that fits
 * the desk's 400 characters. Pure.
 */
export function retryRequest(request, query, { research = [], at = null } = {}) {
  if (!request || typeof query !== 'string' || !query || query.length > QUERY_MAX) return null;
  const base = `${baseOf(request.request_id)}:r1`;
  const tried = (Array.isArray(research) ? research : []).filter(r => r?.request_id === base || (typeof r?.request_id === 'string' && r.request_id.startsWith(`${base}:`)));
  const day = at ? londonDay(at) : null;
  const RETRY = ['failed', 'empty', 'over_cap'];
  const request_id = !tried.length || !day || tried.some(r => !RETRY.includes(r.status)) ? (tried.find(r => !RETRY.includes(r.status))?.request_id ?? base) : `${base}:${day}`;
  return { ...request, request_id, query };
}

/**
 * A desk sentence end to end, with its one retry (audit gm-3, 14 November
 * 2026: a failing sentence used to be replayed forever). `validate` reads an
 * answer by the fixed rules; `retryQuery(note)` rebuilds the ask with the note. Returns { state: 'ok', sentence } when a try
 * passes; { state: 'waiting', request, over_cap? } with the request to send
 * (the first ask, or the retry naming the rule the first broke); or
 * { state: 'failed', reason, tries } when both tries failed, or the first
 * failed and no retry fits: the hold then stands until the card's words
 * change, which asks afresh. Pure.
 */
export function deskSentence({ request, research = [], at = null, validate, retryQuery = () => null }) {
  const first = openingAnswer(research, request);
  if (first.state !== 'answered') return first.state === 'waiting' ? { state: 'waiting', request, ...(first.over_cap ? { over_cap: true } : {}) } : { state: 'failed', reason: 'desk_failed', tries: 1 };
  const v = validate(first.text);
  if (v.ok) return { state: 'ok', sentence: v.sentence };
  const again = retryRequest(request, retryQuery(retryNote(v.reason)), { research, at });
  if (!again) return { state: 'failed', reason: v.reason, tries: 1 };
  const second = openingAnswer(research, again);
  if (second.state === 'waiting') return { state: 'waiting', request: again, retry: v.reason, ...(second.over_cap ? { over_cap: true } : {}) };
  if (second.state !== 'answered') return { state: 'failed', reason: v.reason, tries: DESK_TRIES };
  const w = validate(second.text);
  return w.ok ? { state: 'ok', sentence: w.sentence } : { state: 'failed', reason: w.reason, tries: DESK_TRIES };
}

/**
 * The model's sentence, read by fixed rules: one sentence, six to thirty
 * words, said to them, with a subject and a verb, no dash, question, link or
 * citation, no praise, no word about the research, Krish or another venture,
 * no name or number the fact and their own name do not hold, and no shape the
 * final guard holds. { ok: true, sentence } or { ok: false, reason }. Pure.
 */
export function validOpening(text, { name = '', fact = '', show = '' } = {}) {
  // A dash is read before anything is cleaned: the cleaner would turn it into a comma.
  if (/[\u2013\u2014]|\s-\s/.test(String(text ?? ''))) return { ok: false, reason: 'dash_question_or_link' };
  let s = clean(String(text ?? '')).replace(/\[\d+\]|\(\d+\)/g, '').replace(/\*+/g, '').replace(/^["'“]+|["'”]+$/g, '').replace(/\s+([.,!])/g, '$1').trim();
  if (!s) return { ok: false, reason: 'empty' };
  if (!/[.!]$/.test(s)) s = `${s}.`;
  if (sentences(s).length !== 1 || /[.!?]\s+\p{Lu}/u.test(s.slice(0, -1))) return { ok: false, reason: 'not_one_sentence' };
  const words = s.split(/\s+/).length;
  if (words < 6 || words > 30) return { ok: false, reason: 'length' };
  if (/[\u2013\u2014]|\s-\s|\?|https?:|www\./.test(s)) return { ok: false, reason: 'dash_question_or_link' };
  if (!/\byou(?:r|rs|'ve|'re|'d)?\b/i.test(s)) return { ok: false, reason: 'not_to_them' };
  if (PRAISE.test(s)) return { ok: false, reason: 'praise' };
  if (BANNED.test(s)) return { ok: false, reason: 'research_words' };
  if (!VERB.test(s)) return { ok: false, reason: 'no_verb' };
  if (!quotesClosed(s.replace(/\b\p{L}+'\p{L}+\b/gu, 'x'))) return { ok: false, reason: 'open_quote' };
  // Every name and number must come from the fact, their name or the show: a model adds none.
  const known = `${fact} ${name} ${show}`.toLowerCase();
  const names = s.slice(1).match(/\b\p{Lu}[\p{L}\d&'.-]*/gu) ?? [];
  if (names.some(n => n !== 'I' && !/^I'/.test(n) && !known.includes(n.toLowerCase().replace(/['.]+$/, '').replace(/'s$/, '')))) return { ok: false, reason: 'new_name' };
  if ((s.match(/\d[\d,.]*/g) ?? []).some(n => !known.includes(n.replace(/[.,]+$/, '')))) return { ok: false, reason: 'new_number' };
  const broken = brokenSentence(s);
  if (broken) return { ok: false, reason: broken };
  return { ok: true, sentence: s };
}

const hostLabel = url => { try { return `Read on ${new URL(url).hostname.replace(/^www\./, '')}`; } catch { return 'A public page'; } };

/**
 * One opening, end to end: the request to send, and what the email may carry.
 * `required` is true where the desk is open this run: then an answer not yet
 * in, or one that fails the rules, holds the email. Elsewhere (a dry run, a
 * test, a desk that is closed) the caller's own sentence stands. Pure.
 */
export function opening({ id, name, card, why = [], research, required = false, purpose = 'catchup', show = '', at = null, kind = 'question', last = null, company = [], angle = '', quote = null }) {
  // A fact their company's own website says comes only where the person's own give none (`company`, src/stages/company.mjs).
  // A company fact is taken whole where one fits the desk's 400 characters, as a person's is cut to fit.
  // `angle` is the optional insight desk angle (angleLean); without it every ask is as before.
  const whole = text => { const q = openingQuery({ name, fact: text, purpose, show, last, angle }); return !!q && q.includes(String(text).replace(/[.!?\s]+$/, '')); };
  // A sentence copied from a public page about them (src/stages/facts.mjs), where there is one, is the fact, whole, with its page.
  const { fact, source } = quote ? { fact: quote.quote, source: { label: hostLabel(quote.url), url: quote.url } } : openingFactWithSource(card, why, company, whole);
  // With an angle given, the result says whether the ask carried it (angleCarried); without one it is as before.
  const tag = angle ? { angle_carried: !!fact && angleCarried({ name, fact, purpose, show, last, angle }) } : {};
  if (!fact) return { request: null, sentence: null, hold: required ? 'opening_no_fact' : null, ...tag };
  const from = { ...(source ? { source } : {}), ...tag };
  const request = openingRequest({ id, name, fact, purpose, show, research, at, kind, last, angle });
  const validate = text => purpose === 'catchup' ? validCatchUp(text, { name, fact, last: last ?? '' }) : validOpening(text, { name, fact, show });
  const got = deskSentence({ request, research, at, validate, retryQuery: note => openingQuery({ name, fact, purpose, show, last, note, angle }) });
  if (got.state === 'ok') return { request: null, sentence: got.sentence, hold: null, ...from };
  if (got.state === 'waiting') return { request: required ? got.request : null, sentence: null, hold: required ? 'opening_waiting' : null, ...(got.retry ? { reason: got.retry } : {}), ...from };
  return { request: null, sentence: null, hold: required ? 'opening_failed' : null, reason: got.reason, ...from };
}

// ── A warm buyer's note (Ruling, Krish, 2026-11-13: the full-funnel engine) ──
// The Monday five of Advisory's listed buyers on his two closest tiers
// (src/stages/pilots.mjs). An allowlist, not a denylist: the desk writes one
// sentence only, the reason to write now, from the cited trigger alone, and
// every other word of the note is fixed text. The body is "Hi <first name>,",
// that one sentence, the line on what he is building (BUILDING_LINE, the one
// the catch-up carries), the one ask (the canon's own for a buyer, INTRO_ASK
// for an introduction), the canon's link untagged on its own line, and
// "Krish". The sentence is read by fixed rules (validBuyerNote); one that
// fails, or one not yet answered, holds the email, and no template is ever
// used in its place.

/** The most words the desk's one sentence may carry. */
export const BUYER_SENTENCE_WORDS_MAX = 30;
/** The house ask for an introduction: one fixed sentence, a single question. */
export const INTRO_ASK = 'Do you know one leader I should show it to?';
/** The canon's one ask for a buyer as one fixed question in its own words ("Would you like to start building your AI brain?"), or null with no label read. Pure. */
export function buyerAsk(label) {
  const l = clean(String(label ?? '')).replace(/[.!?]+$/, '');
  return l ? `Would you like to ${l.charAt(0).toLowerCase()}${l.slice(1)}?` : null;
}
/** The fixed sentences a warm note carries around the desk's one: what he is building, then the ask, for a buyer and for an introduction. Pure. */
export function warmFrame(canon) {
  return [BUILDING_LINE, buyerAsk(canon?.ask?.label), INTRO_ASK].filter(Boolean);
}
/** A warm note's paragraph: the desk's one sentence, the building line, then the one ask; null without an ask. Pure. */
export function warmNote(sentence, { label, ask = 'buyer' } = {}) {
  const line = ask === 'intro' ? INTRO_ASK : buyerAsk(label);
  // His own line opens and the desk's sentence about them follows (Ruling, Krish, 2026-12-10).
  return sentence && line ? `${BUILDING_LINE} ${sentence} ${line}` : null;
}

/**
 * Words of an offer the desk's sentence never carries, whatever the trigger
 * says: an offer, a price, a fee, a discount, a pilot, a workshop, a sprint, a
 * programme, a guarantee, a result, anything free, a trial, a promise, or
 * any length of time. The trigger
 * licenses nothing here: news about their own prices is said by the trigger's
 * page, never by a note in his name. One list, read the same by the rules and
 * by a test.
 */
export const OFFER_WORDS = new RegExp([
  String.raw`\b(?:offer(?:s|ed|ing)?|price[sd]?|fees?|discount(?:s|ed)?|pilots?|workshops?|sprints?|programmes?|programs?|guarantee[sd]?|results?|free|trials?|promise[sd]?|consult(?:s|ed|ing|ancy|ancies|ants?)?|services?|packages?|proposals?|audits?|assessments?|demos?|solutions?|retainers?|engagements?|deliverables?|roadmaps?|blueprints?|frameworks?|playbooks?|templates?|toolkits?|courses?|training|coaching)\b`,
  String.raw`\b(?:\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|fifteen|twenty|thirty|forty|sixty|ninety|few|couple of|several)[- ](?:hours?|days?|weeks?|months?|years?|quarters?)\b`,
  String.raw`\b(?:matter of|within|inside|in under|takes?|took|lasting)\s+(?:a\s+|an\s+|the\s+)?(?:few\s+)?(?:hours?|days?|weeks?|months?)\b`,
  String.raw`\b(?:hours?|days?|weeks?|months?)[- ]long\b|\bovernight\b`,
].join('|'), 'i');

/** Number words: none may stand in the desk's sentence unless the trigger holds that exact word. */
const NUMBER_WORDS = new Set(('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen '
  + 'twenty thirty forty fifty sixty seventy eighty ninety hundred hundreds thousand thousands million millions billion billions trillion '
  + 'dozen dozens half halve halved halves twice double doubled triple tripled quadruple quadrupled percent '
  + 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth twentieth thirtieth fiftieth hundredth thousandth millionth').split(' '));
/** The first word of the sentence when it is not a word the note may hold: "I" (the desk is asked to begin with it) or an ordinary opener that names no one. */
const FIRST_WORDS = new Set(["i", "i'm", "i've", 'your', 'you', "you're", "you've", 'saw', 'seeing', 'read', 'reading', 'noticed', 'spotted', 'just', 'lately', 'recently', 'this', 'that', 'the', 'it', 'its', "it's", 'glad', 'good', 'looks', 'sounds', 'seems']);
/** What Krish may say he did before the reason: saw it, read it, noticed it. Anything else said of "I" is a claim about him. */
const PERCEIVE = new Set(['saw', 'see', 'seen', 'seeing', 'read', 'reading', 'noticed', 'notice', 'noticing', 'spotted', 'spot', 'spotting', 'heard', 'hear', 'hearing', 'caught', 'catch', 'came', 'come', 'liked', 'loved', 'enjoyed', 'followed', 'following', 'watched', 'watching', 'found', 'thought', 'think']);
const AUXILIARY = new Set(['just', 'recently', 'also', 'really', 'only', 'lately', 'have', 'had', 'was', 'am', 'been']);
/** How Krish may say a thing struck him, which says nothing he did: these hold "me" and "my" and nothing else may. */
const STRUCK = /\b(?:caught my (?:eye|attention)|got my attention|made me (?:think|wonder)(?: of you)?|got me thinking|reminded me(?: of you)?|struck me)\b/gi;
/** The words that name how he came across the trigger, never a claim of their own: they are not counted as new. */
const FRAME_WORDS = new Set(['saw', 'seen', 'seeing', 'read', 'reading', 'noticed', 'noticing', 'spotted', 'caught', 'catch', 'eye', 'attention', 'think', 'thinking', 'thought', 'made', 'reminded', 'struck', 'heard', 'came', 'across', 'post', 'posts', 'news', 'piece', 'article', 'update', 'announcement', 'interview', 'podcast', 'episode', 'wonder', 'wondering']);
/** A verb said after "and", "then" or "so" with no subject of its own is said of "I": a second thing Krish did. Read as a past form, or a common doing word. */
const DOING = new Set(['built', 'made', 'wrote', 'ran', 'took', 'sent', 'put', 'set', 'got', 'led', 'drew', 'gave', 'found', 'brought', 'began', 'won', 'did', 'done', 'went', 'spent', 'kept', 'sold', 'bought', 'paid', 'met', 'told', 'taught', 'shared', 'build', 'make', 'write', 'run', 'help', 'work', 'send', 'share', 'show', 'sketch', 'draft', 'map', 'pull', 'start', 'started']);
/** Words too common to show the sentence took its reason from the trigger. */
const COMMON = new Set(['about', 'after', 'again', 'also', 'been', 'before', 'being', 'from', 'have', 'here', 'into', 'just', 'lately', 'like', 'more', 'most', 'much', 'over', 'recently', 'really', 'same', 'saw', 'seen', 'some', 'than', 'that', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'very', 'were', 'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'could', 'should', 'your', 'yours', 'other', 'every', 'still', 'since', 'today', 'thing', 'things', 'think', 'thought', 'noticed', 'reading', 'read', 'spotted', 'year', 'years', 'quarter', 'month', 'months', 'week', 'weeks', 'news', 'post']);
/** A run of nine digits or an address never reaches the desk. */
const CONTACT_LIKE = text => /@/.test(text) || (String(text).match(/\+?\d[\d\s().-]{7,}\d/g) ?? []).some(run => (run.match(/\d/g) ?? []).length >= 9);
/** "rebuilt ... pricing ." as a sentence is read: no space before a stop or a comma. Pure. */
export const tidySignal = text => clean(String(text ?? '')).replace(/\s+([.,!?;:])/g, '$1');
/** A word as its meaning is compared: price, prices, priced and pricing meet. Pure. */
export function stemOf(word) {
  let w = String(word ?? '').toLowerCase().replace(/['\u2019]s$/, '');
  const bare = w.replace(/(?:ings?|ed|es|ers?|s|ly)$/, '');
  if (bare.length >= 3) w = bare;
  return w.replace(/e$/, '').slice(0, 5);
}
/** The words of a text that carry its meaning, four letters or more and never a common one, each by its stem. Pure. */
export function contentStems(text) {
  return [...new Set((String(text ?? '').toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? []).filter(w => !COMMON.has(w)).map(stemOf))];
}
/** The words of a text as whole tokens, lower case, a possessive taken off. Pure. */
const tokensOf = text => (String(text ?? '').match(/[\p{L}\p{N}]+(?:['\u2019&.-][\p{L}\p{N}]+)*/gu) ?? []).map(t => t.toLowerCase().replace(/['\u2019]s?$/, ''));
/** The numbers of a text as whole tokens: 40 is not inside 2026, nor 20. Pure. */
const numbersOf = text => (String(text ?? '').match(/\d+(?:[.,]\d+)*/g) ?? []).map(n => n.replace(/[.,]+$/, ''));

/**
 * The instruction the desk writes a warm note's one sentence from, at most
 * QUERY_MAX characters: the reason Krish is writing now, from only the cited
 * trigger, said to them, opening on what he saw, read or noticed, with the
 * source's own "I" and "we" kept as the source's. The trigger is kept whole where it
 * fits, else cut at a word (60 characters or more kept, never ending on a
 * joiner). Null when it cannot be asked: no name or trigger, or a run of
 * digits or an address in it. Pure.
 */
export function buyerQuery({ first, trigger, note = '' }) {
  const f0 = String(first ?? '').trim(), t = tidySignal(trigger).replace(/[.!?\s]+$/, '');
  if (!f0 || !t) return null;
  // The greeting, what he is building, the ask and the sign-off are fixed text added after (warmNote, rows.mjs actionFor).
  // The source is often their own post, in their own "I" and "we": said as theirs, and opened on what Krish saw (PERCEIVE),
  // never as his own words. The desk's "I'm writing because" and a copied "I'm excited" were both refused on 14 Nov 2026.
  const frame = fact => `To ${f0}, one sentence on why Krish writes now, from only this (its "I" or "we" is the source, not Krish): ${fact}. Start "I saw", "I read" or "I noticed". Under ${BUYER_SENTENCE_WORDS_MAX} plain words; no question, link, offer, price, money, time span, praise, or name or number it lacks. Sentence only.${note}`;
  let q = frame(t).length <= QUERY_MAX ? frame(t) : null;
  if (!q) {
    const room = QUERY_MAX - frame('').length;
    const words = cut(t, room).split(' ');
    while (words.length && JOINERS.has(words.at(-1).toLowerCase())) words.pop();
    const kept = words.join(' ').replace(/[,;:\s]+$/, '');
    q = room >= 60 && kept.length >= 60 ? frame(kept) : null;
  }
  return q && q.length <= QUERY_MAX && !CONTACT_LIKE(q) ? q : null;
}

/**
 * The desk's one sentence, read by fixed rules before any note carries it:
 * one sentence of at most BUYER_SENTENCE_WORDS_MAX words, no question, and no
 * link, domain, address or handle of any kind; no word of OFFER_WORDS,
 * whatever the trigger says; no digit or number word that is not that exact
 * token in the trigger; no capitalised word but the recipient's first name or
 * company, a word of the trigger, Mindmake, AI or I (the first word too, or
 * "I" and a few openers that name no one); at least one word of the trigger's
 * own meaning; nothing said of Krish or Mindmake (no "we", "our" or "us", no
 * Mindmake, and "I" only seeing or reading something), no one else's
 * telling and no ask of its own (a call, a time, a chat: the one ask follows
 * as fixed text); and no dash, praise, quotation, research word or broken
 * shape.
 * { ok: true, sentence } or { ok: false, reason }. Pure.
 */
export function validBuyerNote(text, { name = '', company = '', trigger = '', offer = null } = {}) {
  const raw = String(text ?? '');
  // A dash is read before anything is cleaned: the cleaner would turn it into a comma.
  if (/[\u2013\u2014]|\s-\s/.test(raw)) return { ok: false, reason: 'dash' };
  // A greeting of a few words, and a sign-off, are taken off before the words are read.
  let s = raw.replace(/^\s*(?:hi|hello|hey|dear)(?:\s+[\p{L}'\u2019.-]+){0,3}\s*[,!.:\n]\s*/iu, '')
    .replace(/[\s,]*(?:best|cheers|thanks|thank you|warmly|best wishes|kind regards|warm regards|all the best|regards|speak soon)?,?\s*\n*\s*krish\.?\s*$/i, '');
  s = clean(s).replace(/^["'“]+|["'”]+$/g, '').trim();
  if (!s) return { ok: false, reason: 'empty' };
  // Any link, domain, address or handle: the canon's one link follows the note, untagged, and nothing else may.
  if (/https?:|www\.|@|#\p{L}|\b[\p{L}\d-]+\.[a-z]{2,}\b|\S\/\S/u.test(s)) return { ok: false, reason: 'link' };
  if (!/[.!]$/.test(s)) s = `${s}.`;
  if (sentences(s).length !== 1 || /[.!?]\s+\p{Lu}/u.test(s.slice(0, -1))) return { ok: false, reason: 'not_one_sentence' };
  if (s.includes('?')) return { ok: false, reason: 'question' };
  const words = s.split(/\s+/).length;
  if (words < 5 || words > BUYER_SENTENCE_WORDS_MAX) return { ok: false, reason: 'length' };
  if (OFFER_WORDS.test(s) || offerFindings(s, offer).length || (offer?.noun && new RegExp(`\\b${offer.noun.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(s))) return { ok: false, reason: 'offer_words' };
  // The trigger licenses its own exact names and numbers, nothing more.
  const fact = tidySignal(trigger);
  // A company's own name may hold a number (a channel, a fund): it is theirs, as the trigger's are.
  const factTokens = new Set(tokensOf(fact)), factNumbers = new Set([...numbersOf(fact), ...numbersOf(company)]);
  if (numbersOf(s).some(n => !factNumbers.has(n))) return { ok: false, reason: 'new_number' };
  const toks = tokensOf(s);
  const licensed = new Set([...factTokens, ...tokensOf(company)]);
  // A joined number (twenty-five, a third-quarter) is read part by part.
  if (toks.flatMap(t => [t, ...t.split('-')]).some(t => (NUMBER_WORDS.has(t) || /^\p{L}+fold$/u.test(t)) && !licensed.has(t))) return { ok: false, reason: 'new_number' };
  const allowed = new Set([...tokensOf(givenParts(name)[0] ?? ''), ...tokensOf(company), ...factTokens, 'mindmake', 'ai', 'i', "i'm", "i've", "i'd", "i'll"]);
  const capped = (String(s).match(/[\p{L}\p{N}]+(?:['\u2019&.-][\p{L}\p{N}]+)*/gu) ?? []);
  for (const [i, w] of capped.entries()) {
    // Every part of a word with a capital in it, "eBay" and "AI-native" too, is one the note may hold.
    const parts = w.split('-').filter(x => /\p{Lu}/u.test(x)).map(x => x.toLowerCase().replace(/['\u2019]s?$/, ''));
    if (!parts.length) continue;
    if (parts.every(x => allowed.has(x))) continue;
    if (i === 0 && FIRST_WORDS.has(w.toLowerCase().replace(/\u2019/g, "'"))) continue;
    return { ok: false, reason: 'new_name' };
  }
  // Nothing said of Krish or Mindmake: the building line and the ask say all of that, as fixed text.
  if (/\b(?:we|we're|we've|we'll|we'd|our|ours)\b/i.test(s) || /\bus\b|^Us\b/.test(s) || /\bMindmake\b/i.test(s)) return { ok: false, reason: 'claims_about_us' };
  // "I" may only see, read or notice something: past the helping words, the first word after it is one of those. "I'd" and "I'll" offer something.
  for (const m of s.matchAll(/\bI(?:['\u2019](m|ve|d|ll))?\b/gu)) {
    if (m[1] === 'd' || m[1] === 'll') return { ok: false, reason: 'claims_about_us' };
    const verb = (s.slice(m.index + m[0].length).match(/\p{L}+/gu) ?? []).map(x => x.toLowerCase()).find(x => !AUXILIARY.has(x));
    if (verb && !PERCEIVE.has(verb)) return { ok: false, reason: 'claims_about_us' };
  }
  // "Me" and "my" only where something struck him (caught my eye, made me think): anything else of his is a claim.
  if (/\b(?:me|my|mine|myself)\b/i.test(s.replace(STRUCK, ' '))) return { ok: false, reason: /\b(?:told me|tells me)\b/i.test(s) ? 'hearsay' : 'claims_about_us' };
  // A second doing word after "and", "then" or "so", with no subject of its own, is a second thing he did; the trigger's own words are theirs.
  for (const m of s.matchAll(/\b(?:and|then|so|but)\s+(?:also\s+|then\s+|just\s+|quickly\s+)?(\p{L}+)/giu)) {
    const w = m[1].toLowerCase();
    // Seeing, reading or thinking of them again is not a second thing he did.
    if (factTokens.has(w) || PERCEIVE.has(w)) continue;
    if (DOING.has(w) || (/^\p{Ll}{3,}ed$/u.test(w) && !['need', 'speed', 'seed', 'feed', 'bed', 'red', 'shed'].includes(w))) return { ok: false, reason: 'claims_about_us' };
  }
  if (/\b(?:told me|tells me|mentioned|according to|heard from|said that|says that)\b/i.test(s)) return { ok: false, reason: 'hearsay' };
  // The one ask is fixed text after the sentence: the sentence itself asks for nothing, a call, a time or a chat (a word the trigger itself holds aside).
  const asks = s.match(/\b(?:let['\u2019]?s|let me|book|grab|a call|on a call|quick call|short call|a chat|quick chat|catch up|meet|meeting|coffee|lunch|calendar|a time|a slot|minutes|hop on|jump on|would love|keen to|happy to|reach out|connect|talk|speak|discuss|explore|compar(?:e|ing) notes|pick your brain|hear more|share more|show you|walk you through|introduce|intro|get together|touch base|drop me|send you|open to|interested in|love to|worth a)\b/gi) ?? [];
  if (asks.some(a => !a.split(/\s+/).every(w => factTokens.has(w.toLowerCase())))) return { ok: false, reason: 'second_ask' };
  const stems = contentStems(fact);
  const own = contentStems(s), shared = own.filter(w => stems.includes(w));
  if (!shared.length) return { ok: false, reason: 'no_why_now' };
  // Every other word of meaning is new: no more of them than of the trigger's own, so a claim about them never rides on one shared word.
  const theirs = new Set([...contentStems(givenParts(name)[0] ?? ''), ...contentStems(company), ...[...FRAME_WORDS].map(stemOf)]);
  if (own.filter(w => !stems.includes(w) && !theirs.has(w)).length > Math.max(1, shared.length)) return { ok: false, reason: 'beyond_trigger' };
  if (PRAISE.test(s)) return { ok: false, reason: 'praise' };
  const research = s.match(/\b(?:suggests|role unknown|named contact|already replied|suppress|card|score|record|research|profile|database|ICP|our data|venture)\b/gi) ?? [];
  if (research.some(w => !factTokens.has(w.toLowerCase()))) return { ok: false, reason: 'research_words' };
  if (!quotesClosed(s.replace(/\b\p{L}+'\p{L}+\b/gu, 'x'))) return { ok: false, reason: 'open_quote' };
  if (/["“”]/.test(s)) return { ok: false, reason: 'quotes_them' };
  const broken = brokenSentence(s);
  if (broken) return { ok: false, reason: broken };
  return { ok: true, sentence: s.charAt(0).toUpperCase() + s.slice(1) };
}

/**
 * A warm buyer's note, end to end: the desk request to send and the note the
 * email carries, the desk's one sentence inside the fixed frame (warmNote).
 * `required` is true where the desk is open this run: then a sentence not yet
 * answered holds `note_waiting` with its request, and one that fails the rules
 * holds `note_failed`. Where the desk is closed nothing can be written, so
 * the email is held (`desk_closed`), never written from a frame alone. `ask`
 * is `buyer` or `intro`. Pure.
 */
export function buyerNote({ id, name, company = '', trigger, canon, research = [], required = false, at = null, kind = 'question', ask = 'buyer' }) {
  if (!(ask === 'intro' ? INTRO_ASK : buyerAsk(canon?.ask?.label))) return { request: null, note: null, hold: 'note_failed', reason: 'no_ask' };
  const query = buyerQuery({ first: givenParts(name)[0], trigger: trigger?.signal });
  if (!query) return { request: null, note: null, hold: 'note_failed', reason: 'unaskable' };
  const request = openingRequest({ id, research, at, kind, purpose: ask === 'intro' ? 'intro' : 'buyer', query });
  const got = deskSentence({ request, research, at, retryQuery: note => buyerQuery({ first: givenParts(name)[0], trigger: trigger?.signal, note }), validate: text => validBuyerNote(text, { name, company, trigger: trigger?.signal ?? '', offer: canon?.offer ?? null }) });
  if (got.state === 'ok') return { request: null, note: warmNote(got.sentence, { label: canon?.ask?.label, ask }), sentence: got.sentence, hold: null };
  if (got.state === 'failed') return { request: null, note: null, hold: 'note_failed', reason: got.reason };
  if (!required) return { request: null, note: null, hold: 'desk_closed' };
  // A note the desk refused over its cap waits for the next day's ask and holds no place in the batch meanwhile.
  return { request: got.request, note: null, hold: 'note_waiting', ...(got.over_cap ? { over_cap: true } : {}), ...(got.retry ? { reason: got.retry } : {}) };
}
