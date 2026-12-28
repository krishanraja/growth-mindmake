import { clean } from '../guards.mjs';
import { pageQuotes, whyNoQuote, NO_QUOTE } from './facts.mjs';
import { readLine } from './openings.mjs';

/**
 * The search that finds the page behind a fact (Ruling, Krish, 2026-12-28: "a
 * limit of 25 cents a day for searches that find the page behind each fact").
 *
 * Control Center holds the key, runs the search, pays for it and holds the
 * limit (control-center api/_factSearches.ts): it takes the most a search can
 * cost from the day before it makes one whose id starts `fact:`, and refuses
 * the one that would pass the limit. The context says how many are left today
 * and whom it asked about in the last 30 days (`fact_searches`). This engine
 * asks only where all of that is there and says `ready`.
 *
 * It asks about people it is about to write to and nobody else, one search a
 * person, and never about the same person twice in 30 days. A refusal for
 * money, for the day's searches or for a count that cannot be read ends the
 * asking for that run.
 *
 * At first the answers are only counted. While this engine's own switch for
 * facts is off (config/policy.json `proposal_facts.on`), no lane sees them, so
 * no message changes. The report's one line says how many people were
 * searched, how many got a sentence that may be used, and why the rest did
 * not: counts and fixed reasons, never a name, a page or a word of one.
 */

export const FACT_PREFIX = 'fact:';
/** Control Center takes 1 to 10 requests at once. */
const BATCH = 10;
/** What Control Center answers in place of a search it did not make. The first four end the asking for this run. */
const NO_MORE = ['money_spent', 'searches_spent', 'count_unread', 'not_ready'];
const NOT_MADE = new Set([...NO_MORE, 'asked_lately', 'not_finished']);

const list = v => (Array.isArray(v) ? v : []);
const lc = v => String(v ?? '').toLowerCase();
const isPage = r => typeof r?.request_id === 'string' && r.request_id.startsWith(FACT_PREFIX);

/** Whether Control Center offers the search, and what is left of it: the one place that knows how it says so. `{ left, asked }`, or null where nothing may be asked. Pure. */
export function factRoom(capabilities, context) {
  const f = context?.fact_searches;
  if (!takesFactSearch(capabilities) || f?.state !== 'ready' || !Number.isInteger(f.searches_left) || f.searches_left < 0 || !Array.isArray(f.asked)) return null;
  return { left: f.searches_left, asked: new Set(f.asked.map(lc)) };
}
/** Whether Control Center makes these searches at all. Pure. */
export const takesFactSearch = capabilities => capabilities?.features?.fact_searches === true && capabilities.features.research === true;

/** The context without these searches' answers, and the answers. The same context when it holds none. Pure. */
export function takePages(context) {
  const pages = list(context?.research).filter(isPage);
  return { context: pages.length ? { ...context, research: context.research.filter(r => !isPage(r)) } : context, pages };
}

/** What to ask for one person, or null when the record has no whole name or no company, or either holds an address or a number. The id is the day's, since a search that was refused is asked again under a new one. Pure. */
export function factRequest({ id, name, company }, at) {
  if (!/\S\s+\S/.test(String(name ?? '')) || !String(company ?? '').trim()) return null;
  const query = clean(`${name}, ${company}: news article or interview`);
  if (query.length > 400 || /@|\d{7,}/.test(query)) return null;
  return { request_id: `${FACT_PREFIX}${lc(id)}:${new Date(at).toISOString().slice(0, 10)}`, kind: 'search', subject_ref: `contact:${lc(id)}`, query, why: 'He is about to write to them, and a public fact needs the page that says it.' };
}

/**
 * Search for each person's page, inside the room there is (`factRoom`).
 * `people` are `{ id, name, company }`, those written to first; `pages` the
 * answers the context brought; `research` the rest of what is on file, where a
 * sentence may already be. Returns `{ pages, counts }`: every answer now
 * known, and this run's counts.
 */
export async function findPages({ cc, people, pages = [], research = [], room, at }) {
  const counts = { searched: 0, usable: 0, told: 0, why: {}, on_file: 0, lately: 0, unnamed: 0, failed: 0, no_room: 0 };
  const known = [...pages], asks = [], seen = new Set();
  for (const p of people) {
    const ref = `contact:${lc(p.id)}`;
    if (seen.has(ref)) continue;
    seen.add(ref);
    if (!room) { counts.no_room++; continue; }
    if (room.asked.has(ref) || pages.some(r => lc(r.subject_ref) === ref && ['answered', 'empty'].includes(r.status))) { counts.lately++; continue; }
    if (pageQuotes({ ...p, research, at }).length) { counts.on_file++; continue; }
    const request = factRequest(p, at);
    if (!request) { counts.unnamed++; continue; }
    if (asks.length >= room.left) { counts.no_room++; continue; }
    asks.push({ p, request });
  }
  // A call Control Center refuses for one bad request wrote nothing, so it is asked again one by one and only the bad one is lost.
  const ask = async batch => {
    try { return await cc.research(batch.map(a => a.request)); }
    catch (error) {
      if (![400, 409].includes(error?.status)) throw error;
      if (batch.length === 1) { counts.failed++; return []; }
      const got = [];
      for (const a of batch) got.push(...await ask([a]));
      return got;
    }
  };
  for (let i = 0; i < asks.length; i += BATCH) {
    const batch = asks.slice(i, i + BATCH);
    let got;
    try { got = await ask(batch); } catch { counts.failed += batch.length; counts.no_room += Math.max(0, asks.length - i - BATCH); break; }
    let stop = false;
    for (const r of got) {
      const { p } = batch.find(a => a.request.request_id === r.request_id);
      if (NOT_MADE.has(r.answer) || r.status === 'over_cap') {
        stop ||= r.status === 'over_cap' ? r.answer !== 'asked_lately' : NO_MORE.includes(r.answer);
        counts[r.answer === 'asked_lately' ? 'lately' : r.answer === 'not_finished' ? 'failed' : 'no_room']++;
        continue;
      }
      if (!['answered', 'empty'].includes(r.status)) { counts.failed++; continue; }
      known.push(r);
      // An answer an earlier run of the day asked for and never read is that search given again: it is one person, counted once, here.
      counts.searched++;
      const quotes = pageQuotes({ ...p, research: [r], at });
      if (quotes.length) { counts.usable++; if (quotes.some(q => readLine(q, p))) counts.told++; continue; }
      const why = whyNoQuote(r, p, at);
      counts.why[why] = (counts.why[why] ?? 0) + 1;
    }
    if (stop) { counts.no_room += Math.max(0, asks.length - i - BATCH); break; }
  }
  return { pages: known, counts };
}

// ── The line Krish decides on ───────────────────────────────────────────────

export const FACT_LINE = /^Pages behind facts since (\d{4}-\d{2}-\d{2}): (\d+) searched, (\d+) with a sentence to use \((\d+) in his own voice\)(?:; the rest: ([^.]*))?\./;
/** The running count in one report line, or null. Pure. */
export function readFactLine(line) {
  const m = FACT_LINE.exec(String(line ?? ''));
  if (!m) return null;
  const why = {};
  for (const part of (m[5] ?? '').split(', ').filter(Boolean)) {
    const [, words, n] = /^(.+) (\d+)$/.exec(part) ?? [], code = Object.keys(NO_QUOTE).find(k => NO_QUOTE[k] === words);
    if (!code) return null;
    why[code] = Number(n);
  }
  return { since: m[1], searched: Number(m[2]), usable: Number(m[3]), told: Number(m[4]), why };
}
/** The running count of this engine's own recent reports, newest first: the newest that carries one, or null. Pure. */
export function factTotals(reports) {
  for (const r of list(reports)) for (const a of list(r?.activity)) { const got = readFactLine(typeof a === 'string' ? a : a?.line); if (got) return got; }
  return null;
}
/** The report's line: the count since it began with this run's added, then this run alone. Numbers and fixed reasons only. Pure. */
export function factLine({ counts, before = null, today }) {
  const sum = k => (before?.[k] ?? 0) + counts[k], why = { ...(before?.why ?? {}) };
  for (const [k, n] of Object.entries(counts.why)) why[k] = (why[k] ?? 0) + n;
  const rest = Object.keys(NO_QUOTE).filter(k => why[k]).map(k => `${NO_QUOTE[k]} ${why[k]}`).join(', ');
  const not = [['had a sentence on file', counts.on_file], ['searched in the last 30 days', counts.lately], ['no whole name and company on record', counts.unnamed], ['the search gave no answer', counts.failed], ['none left today or count not readable', counts.no_room]].filter(([, n]) => n).map(([w, n]) => `${w} ${n}`).join(', ');
  return `Pages behind facts since ${before?.since ?? today}: ${sum('searched')} searched, ${sum('usable')} with a sentence to use (${sum('told')} in his own voice)${rest ? `; the rest: ${rest}` : ''}. This run: ${counts.searched} searched, ${counts.usable} with one${not ? `; not searched: ${not}` : ''}.`;
}
/** The line of a run that could not read its own running count: it asks nothing, since the count is the point. */
export const NO_COUNT_LINE = 'Pages behind facts: nobody searched, because the running count in this engine\'s earlier reports could not be read.';
