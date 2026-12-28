import { payloadDigest } from '../guards.mjs';
import { quotable } from './cold.mjs';
import { PRAISE, QUOTE_LEAD, READ_LEAD, quoteLine } from './openings.mjs';
import { plainWords } from './rows.mjs';
import { namesUnnamed } from './unnamed.mjs';

/**
 * The page behind each public fact (protocol 1.64.0, `features.proposal_facts`;
 * Ruling, Krish, 2026-12-28).
 *
 * Control Center shows Krish a person only when every public fact in the
 * message is on a public page, word for word, with the day the page was
 * published. So where Control Center takes `facts`, a message to somebody from
 * his own box carries, for each public fact it uses, one
 * `{ claim, url, quote, date }`.
 *
 * Where a quote comes from: only the page text the research desk already read
 * and stored, which is the `snippet` of a `search` result about that person
 * (the first 600 characters of the page, as written). Code copies one whole
 * sentence out of it and compares it letter for letter. No model writes or
 * chooses one. A `question` answer is a model's summary beside bare links, a
 * company site read has no published day, and a LinkedIn or X post is on a
 * site Control Center cannot read, so none of the three can ever be a quote.
 *
 * Where there is no quote, the fact leaves the message, or the person waits
 * (`fact_no_page`). What Control Center's own record says of a person, with no
 * public page named, is Krish's own record: a message that rests on that alone
 * carries no `facts`.
 *
 * One bad fact makes Control Center refuse the whole report, so every rule
 * here is its own rule (control-center src/lib/growthEngines.ts parseFacts and
 * src/lib/outreachChecks.ts), or a stricter one.
 *
 * Pure: no model, no network, no clock but the run's.
 */

export const FACTS_VERSION = '1.64.0';
export const FACTS_MAX = 6;
export const FACT_CLAIM_MAX = 240;
export const FACT_QUOTE_MIN = 20;
export const FACT_QUOTE_MAX = 400;
/** The hold for a person whose message needs a public fact this engine has no page to quote for. */
export const NO_PAGE = 'fact_no_page';

const list = v => (Array.isArray(v) ? v : []);
const lc = v => String(v ?? '').toLowerCase();

/**
 * Whether a report may carry facts: this engine's own switch is on
 * (config/policy.json `proposal_facts.on`), Control Center says it takes them,
 * at the version that carries them, and the report schema copied here has the
 * field. Control Center has said so since 28 December 2026, so its word alone
 * switches nothing on: the switch stays off until the search that finds the
 * page behind a fact exists. Pure.
 */
export function takesFacts(capabilities, schema, on) {
  return on === true && capabilities?.features?.proposal_facts === true && list(capabilities?.schema_versions).includes(FACTS_VERSION)
    && list(schema?.properties?.schema_version?.enum).includes(FACTS_VERSION) && !!schema?.properties?.proposals?.items?.properties?.facts;
}

// ── Words that are never quoted ─────────────────────────────────────────────

const HEALTH = /\b(?:cancer|tumou?rs?|surgery|illness(?:es)?|disease|depress(?:ion|ed)|anxiety|disab(?:led|ility|ilities)|autis(?:m|tic)|adhd|hiv|rehab|addict(?:ion|ed)?|miscarriage|chemotherapy|diabet(?:es|ic)|dementia|suicid(?:e|al)|sick leave|mental health|stroke|unwell|in recovery|injur(?:y|ed|ies)|hospital|doctor|gp appointment|a&e|symptoms?|medications?|prescription|diagnos(?:is|ed)|bruis(?:e|ed|ing)|bleeding|fracture[ds]?|sprain(?:ed)?|therap(?:y|ist)|pregnan(?:t|cy)|fever|rash|dentist|my (?:finger|hand|foot|toe|back|knee|head|stomach))\b/i;
const STREET = '(?:street|st|road|rd|avenue|ave|lane|ln|drive|dr|close|court|ct|way|place|pl|square|sq|terrace|crescent|boulevard|blvd|gardens|grove|row|mews|hill|parade|highway|hwy|parkway|pkwy|quay|walk)';
const PRIVATE = [
  /@|%40|[[({<]\s*at\s*[\])}>]|\b[\w.-]+ at [\w-]+ dot \w+/i,
  // Seven digits or more, apart from what a number to call is written with.
  /\d(?:[ ()./-]{0,3}\d){6,}/,
  new RegExp(String.raw`\b\d{1,5}[a-z]?,? (?:[\p{L}'.-]+ ){1,4}${STREET}\b`, 'iu'),
  /\b\d{1,5},? (?:rue|avenue|via|calle|piazza|plaza) \p{L}/iu, /\p{L}(?:stra\u00DFe|strasse|gasse|laan|straat) \d{1,4}\b/iu,
  /\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/, /\b[A-Z]{2} \d{5}\b/, /\bP\.?O\.? ?Box \d/i, /\b(?:home|postal) address\b|\blives (?:in|on|at|with|near)\b/i,
];
/** Whether words hold somebody's details: an address of any kind, a number to call, or their health. It says yes too often on purpose. Pure. */
export function holdsPrivate(words) {
  const s = String(words ?? '').normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\u2010-\u2015]/g, '-').replace(/\s+/g, ' ');
  return PRIVATE.some(r => r.test(s)) || HEALTH.test(s);
}

/** Sites Control Center cannot read, so a fact from one can never be checked (its own list). */
export const SOCIAL_SITES = Object.freeze(['linkedin.com', 'x.com', 'twitter.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'threads.net', 'threads.com']);
const CHAT = new Set(['wa.me', 'api.whatsapp.com', 'web.whatsapp.com', 'chat.whatsapp.com', 't.me', 'telegram.me', 'telegram.dog', 'signal.me', 'sms.to']);
const CONTACT_KEYS = /^(?:to|cc|bcc|phone|tel|mobile|number|recipient|recipients|email|mail)$/i;
/** Why a page's link cannot stand behind a fact, or null: https, public, no login, no chat, no address or number in it, and never a social site, which cannot be read. Pure. */
export function linkProblem(url) {
  if (typeof url !== 'string' || !/^https:\/\/\S+$/.test(url) || url.length > 2000) return 'no_link';
  let u;
  try { u = new URL(url); } catch { return 'no_link'; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (u.username || u.password || CHAT.has(host)) return 'no_link';
  if (SOCIAL_SITES.some(s => host === s || host.endsWith(`.${s}`))) return 'social_site';
  if ([...u.searchParams.keys()].some(k => CONTACT_KEYS.test(k))) return 'private_details';
  let rest;
  try { rest = decodeURIComponent(`${u.pathname}${u.search}${u.hash}`); } catch { return 'no_link'; }
  return /@/.test(rest) || /\+\d{7}/.test(rest) || (rest.match(/\d[\d\s().-]{8,}\d/g) ?? []).some(r => /\D/.test(r)) ? 'private_details' : null;
}

/** The day a page says it was published, YYYY-MM-DD, or null: a real day, written first in the stored value, and never after the run. Pure. */
export function pageDay(published, at) {
  const day = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(String(published ?? ''))?.[1];
  const t = Date.parse(`${day}T00:00:00Z`);
  return day && Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === day && t <= Date.parse(at) ? day : null;
}

/** Why one fact would be refused, or null. Pure. */
export function factProblem(f, at) {
  if (!f || typeof f !== 'object' || Object.keys(f).sort().join() !== 'claim,date,quote,url') return 'shape';
  if (typeof f.claim !== 'string' || f.claim !== f.claim.trim() || !f.claim || f.claim.length > FACT_CLAIM_MAX) return 'claim';
  if (typeof f.quote !== 'string' || f.quote !== f.quote.trim() || f.quote.length < FACT_QUOTE_MIN || f.quote.length > FACT_QUOTE_MAX) return 'no_quote';
  if (holdsPrivate(f.claim) || holdsPrivate(f.quote)) return 'private_details';
  if (pageDay(f.date, at) !== f.date) return 'no_date';
  return linkProblem(f.url);
}

// ── Reading a quote out of a stored page ────────────────────────────────────

const plain = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\u2018\u2019\u201B]/g, "'").replace(/\s+/g, ' ').trim();
const spaced = s => ` ${plain(s).replace(/'s\b/g, ' ').replace(/[^\p{L}\p{N}&'-]+/gu, ' ').trim()} `;
const firmOf = s => plain(s).replace(/[.,]/g, '').replace(/\s+(inc|ltd|limited|llc|plc|corp|corporation|gmbh|co)$/, '').trim();
/** Whether words name this person, by their whole name, or their company, as whole words. Pure. */
export function namesThem(words, { name = '', company = '' }) {
  const page = spaced(words), who = spaced(name), firm = firmOf(company);
  return (who.trim().includes(' ') && page.includes(who)) || (firm.length >= 3 && page.includes(` ${firm} `));
}

/** A stop that ends a short form, never a sentence. */
const SHORT_FORM = /(?:^|\s)(?:Dr|Mr|Mrs|Ms|Prof|St|Inc|Ltd|Co|Corp|No|vs|etc|e\.g|i\.e|\p{L}|\p{Lu}\.\p{Lu})\.$/u;
/** The whole sentences of a stored page, each exactly as stored. The last is left out unless it ends: the desk keeps only the page's first 600 characters. Pure. */
export function wholeSentences(text) {
  const out = [];
  let from = 0;
  for (const m of String(text ?? '').matchAll(/[.!?](?=\s+["'(\u201C]?[\p{Lu}\p{N}]|\s*$)/gu)) {
    const s = String(text).slice(from, m.index + 1).trim();
    if (SHORT_FORM.test(s)) continue;
    out.push(s);
    from = m.index + 1;
  }
  return out;
}

/**
 * The quotes this engine holds about one person, newest page first: for each
 * page a `search` about them returned, the first whole sentence that names
 * them or their company, reads as a sentence, and is in the stored text letter
 * for letter, with the page's link and published day. Pure.
 */
export function pageQuotes({ id, name = '', company = '', research = [], at }) {
  const out = [];
  for (const r of list(research)) {
    if (r?.kind !== 'search' || r.status !== 'answered' || lc(r.subject_ref) !== `contact:${lc(id)}`) continue;
    for (const e of list(r.evidence)) {
      const date = pageDay(e?.published, at), stored = typeof e?.snippet === 'string' ? e.snippet : '';
      if (!date || linkProblem(e.url) || !namesThem(`${e.title ?? ''} ${stored}`, { name, company }) || out.some(q => q.url === e.url)) continue;
      const quote = wholeSentences(stored).find(s => /^["'(]?[\p{Lu}\p{N}]/u.test(s) && s.split(' ').length >= 5 && namesThem(s, { name, company }) && !PRAISE.test(s) && !namesUnnamed(s)
        // The words of the note are these words exactly, so a sentence his own word rules would change is not used.
        && quotable(s) === s && plainWords(s) === s && !factProblem({ claim: s, url: e.url, quote: s, date }, at));
      if (quote) out.push({ claim: quote, url: e.url, quote, date });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.url.localeCompare(b.url));
}

/** Why a search gave no quote, in the words a report counts it by, from the page that got least far to the one that got furthest. */
export const NO_QUOTE = Object.freeze({
  no_pages: 'no pages', link_not_usable: 'link not usable', social_site: 'social site', no_date: 'no day on the page',
  not_about_them: 'not about them', no_sentence: 'no whole sentence names them', sentence_refused: 'sentence not fit to quote',
});
/** Why one stored search holds no quote about one person: the reason of the page that got furthest, in the order `pageQuotes` reads a page. A code only. Pure. */
export function whyNoQuote(r, { name = '', company = '' }, at) {
  if (r?.status !== 'answered' || !list(r.evidence).length) return 'no_pages';
  const order = Object.keys(NO_QUOTE);
  return list(r.evidence).map(e => {
    const link = linkProblem(e?.url), stored = typeof e?.snippet === 'string' ? e.snippet : '';
    if (link) return link === 'social_site' ? link : 'link_not_usable';
    if (!pageDay(e.published, at)) return 'no_date';
    if (!namesThem(`${e.title ?? ''} ${stored}`, { name, company })) return 'not_about_them';
    return wholeSentences(stored).some(s => namesThem(s, { name, company })) ? 'sentence_refused' : 'no_sentence';
  }).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
}

/** The quotes of a run, by person: the one reader every lane is handed where facts are taken. Pure. */
export const quoteReader = ({ research, at }) => person => pageQuotes({ ...person, research, at });
// ── What Control Center left out ────────────────────────────────────────────

const WHY_DROPPED = new Set(['length', 'private', 'link', 'social_site', 'internal_link', 'unreadable_link', 'day', 'after_report']);
const bare = r => ({ ...r, payload_sha256: null, proposals: list(r?.proposals).map(({ facts, facts_dropped, ...p }) => p) });
const factCount = r => list(r?.proposals).reduce((n, p) => n + list(p?.facts).length, 0);
/** Whether the report Control Center keeps is the one sent, but for facts it left out: every fact it kept was sent on that proposal. Pure. */
export function onlyFactsLeft(sent, kept) {
  return payloadDigest(bare(sent)) === payloadDigest(bare(kept)) && list(kept?.proposals).every((p, i) => {
    const had = new Set(list(sent.proposals[i]?.facts).map(payloadDigest));
    return list(p.facts).every(f => had.has(payloadDigest(f)));
  });
}
/** How many facts Control Center left out, by its own reason, or null when it left out none. After a lost answer the reasons are not known. Counts only, never a word of one. Pure. */
export function droppedFacts({ ack, sent, kept }) {
  const out = {};
  for (const d of list(ack?.facts_dropped)) { const why = WHY_DROPPED.has(d?.why) ? d.why : 'other'; out[why] = (out[why] ?? 0) + 1; }
  if (Object.keys(out).length) return out;
  const lost = factCount(sent) - factCount(kept);
  return lost > 0 ? { reason_unread: lost } : null;
}

// ── The last look before a report ───────────────────────────────────────────

const wordsOf = p => { try { return String(JSON.parse(p?.exact_payload ?? 'null')?.body ?? ''); } catch { return ''; } };
/**
 * Why a proposal's facts may not go out, or null: one to six, each passing
 * Control Center's rules, each quote in the text stored for that page letter
 * for letter, and every page the message says he read among them. Pure.
 */
export function factsHold(p, { research = [], at }) {
  const facts = p?.facts, body = wordsOf(p);
  if (facts === undefined) return body.includes(QUOTE_LEAD) || body.includes(READ_LEAD) ? 'quote_without_page' : null;
  if (!Array.isArray(facts) || !facts.length || facts.length > FACTS_MAX || p.wall !== 'send') return 'shape';
  for (const f of facts) {
    const bad = factProblem(f, at);
    if (bad) return bad;
    if (!list(research).some(r => r?.kind === 'search' && list(r.evidence).some(e => e?.url === f.url && pageDay(e.published, at) === f.date && String(e.snippet ?? '').includes(f.quote)))) return 'quote_not_there';
  }
  return body.split('\n').some(l => l.includes(QUOTE_LEAD) && !facts.some(f => l.includes(quoteLine(f)))) ? 'quote_without_page' : null;
}

/** The line a report carries for the messages that wait for a page: a count, never a name or a word of one. Pure. */
export const noPageHold = n => ({ reason: NO_PAGE, detail: `${n} message${n === 1 ? '' : 's'} not written: ${n === 1 ? 'it rests' : 'each rests'} on a public fact, and the research on file has no sentence about it copied from a public page with the day it was published.` });
