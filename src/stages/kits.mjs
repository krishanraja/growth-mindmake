/**
 * Answer kits (docs/GET-GOING.md M6): the best one as a single strategy ask,
 * and a page that shipped declared back to answers-engine.
 *
 * It rests on the extension of 26 December 2026 to Krish's ruling of
 * 13 November (docs/RULINGS.md, "AEO's win kits reach him through each
 * venture's own growth engine"), and a test holds that the extension is there.
 *
 * The pages to declare come from mindmake.co/.well-known/answers.json, each
 * matched to a kit by its exact question, since the list carries no
 * `query_id`. An entry with no `shipped_at` is skipped, and a page no kit
 * asked for is never declared: none of the first 13 pages there was.
 *
 * A kit's words may go to him in the private ask. They never go in a report
 * line, a log or a file: `kitAsk` hands back a count for those. Pure, but for `readAnswerPages` and
 * `kitPagesStep`, which read the public pages and tell answers-engine.
 */
import { kitsFor, validQuestion } from './answers.mjs';
import { payloadDigest } from '../guards.mjs';

export const KIT_PREFIX = 'gmk-';
/** A page ask's own id. A plan's check-in (src/stages/momentum.mjs) shares the prefix and is never one. */
const PAGE_ASK_ID = /^gmk-[0-9a-f]{32}$/;
/** A page is worth asking him about only when it would be ours. `off_site_only` kits belong to src/stages/offsite.mjs. */
const OUR_PAGE = new Set(['new_page', 'update_page']);
/** The most pages one request to answers-engine may declare (protocol 1.26.0). */
export const SHIPPED_MAX = 25;
/** The longest `exact_payload` Control Center takes. */
const PAYLOAD_MAX = 8000;
const DAY = 86400000;
const time = v => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null);
const cut = (s, n) => (s.length <= n ? s : `${s.slice(0, n - 3).trimEnd()}...`);

/** The kit's page plan as text, its lists cut to the longest that fits, so a long kit is never refused whole. Pure. */
function pagePlan(kit) {
  for (let n = 20; n >= 0; n--) {
    const text = JSON.stringify({ kit_id: kit.kit_id, query_id: kit.query_id, question: kit.question, page: { kind: kit.target.kind, url: kit.target.url, suggested_path: kit.target.suggested_path }, title: kit.title, rules: kit.capsule.rules.slice(0, n), must_cover: (kit.capsule.must_cover ?? []).slice(0, n), sections: kit.h2s.slice(0, n), evidence: kit.evidence.slice(0, n) }, null, 2);
    if (text.length <= PAYLOAD_MAX) return text;
  }
  return null;
}

/** The same ask for the same kit, whichever week it is served in, so an answered one never returns. Pure. */
export const kitAskId = kit_id => `${KIT_PREFIX}${payloadDigest({ kit: kit_id }).slice(0, 32)}`;

const PAGE_ASK_LINE = /^Page question: .* week of (\d{4}-\d{2}-\d{2}) \(page ([0-9a-f]{12})\)\.$/;
const askMark = id => id.slice(KIT_PREFIX.length, KIT_PREFIX.length + 12);
/** The mark of the page this engine's recent reports say was asked about in this London week, or null. Pure. */
export function pageAsked(reports, weekOf) {
  for (const r of Array.isArray(reports) ? reports : []) for (const a of Array.isArray(r?.activity) ? r.activity : []) {
    const m = PAGE_ASK_LINE.exec((typeof a === 'string' ? a : a?.line) ?? '');
    if (m && m[1] === weekOf) return m[2];
  }
  return null;
}
/**
 * The line that carries the week's mark, by digest only. Every live report repeats it, a source refresh too, since only the
 * last few reports are read back and a busy day would push it out of reach. Null when nothing was asked. Pure.
 */
export const pageAskLine = (mark, weekOf) => (mark ? `Page question: one page asked about for the week of ${weekOf} (page ${mark}).` : null);

/**
 * The best Mindmake kit whose answer is a page of ours, as one strategy ask, or none with the reason. One page a London
 * week, whatever else waits for him (Ruling, Krish, 2026-12-27): the page asked about stays the same until he answers, and
 * no other is asked about that week. Nothing is asked while his decisions or this engine's recent reports are unread. A
 * question whose page is already `live` is not asked about, and with those unread (null) nothing is. `outcome` holds codes and counts only.
 */
export function kitAsk({ standing, decisions, reports, live = [], weekOf, weekStart, expiresAt }) {
  const kits = kitsFor(standing).filter(k => k.product === 'mindmake' && k.question && OUR_PAGE.has(k.target?.kind));
  const none = reason => ({ proposal: null, outcome: { kits: kits.length, asked: 0, reason } });
  if (!Array.isArray(decisions)) return none('decisions_unread');
  if (!Array.isArray(live)) return none('pages_unread');
  if (!Array.isArray(reports)) return none('history_unread');
  const answered = new Set(decisions.map(d => d?.proposal_id));
  const open = kits.filter(k => !answered.has(kitAskId(k.kit_id)) && !live.includes(k.question));
  if (!open.length) return none(kits.length ? 'answered' : 'no_kit');
  if (decisions.some(d => PAGE_ASK_ID.test(d?.proposal_id) && (time(d.decided_at) ?? Infinity) >= time(weekStart))) return none('answered_this_week');
  const mark = pageAsked(reports, weekOf);
  const kit = mark ? open.find(k => askMark(kitAskId(k.kit_id)) === mark) : open[0];
  if (!kit) return none('asked_this_week');
  const payload = pagePlan(kit);
  if (payload === null) return none('too_long');
  const id = kitAskId(kit.kit_id), update = kit.target.kind === 'update_page';
  const proposal = {
    proposal_id: id,
    title: cut(`${update ? 'Update' : 'Write'} one Mindmake page to answer: ${kit.question}`, 160),
    why: cut(`Buyers ask AI assistants this question, and the answers do not name Mindmake first. ${update ? 'A clearer page on mindmake.co' : 'One page on mindmake.co'} that answers it in its first sentence is the best-placed page to change that, by answers-engine's ranking. Yes means a session in the mindmake repository is to write the page for you to read. This engine does not start that session. Nothing is published without a separate yes.`, 1000),
    kind: 'advice', wall: 'strategy', stage: 'plan', parent_proposal_id: null, objective_key: 'good_meetings',
    exact_payload: payload,
    close_condition: { event: 'answer_kit_answered', reference: `kit:${id.slice(KIT_PREFIX.length)}` },
    expires_at: expiresAt
  };
  return { proposal, mark: askMark(id), outcome: { kits: kits.length, asked: 1, reason: null } };
}

/** An https page on mindmake.co itself, with no login, port or query, else null. Pure. */
function ourPage(url) {
  let u; try { u = new URL(url); } catch { return null; }
  const plain = u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.search && !u.hash;
  return plain && (u.hostname === 'mindmake.co' || u.hostname === 'www.mindmake.co') ? u.href : null;
}

/**
 * The two messages answers-engine's venture contract asks for (its docs/VENTURE-CONTRACT.md), both for `POST answers`:
 * `targetMessage` before a page is live, `shippedMessage` once it is. Always `append`, because the default throws away the
 * questions already waiting; `questions` carries the kit's own words, whole; and the question is named by its `query_id`
 * where there is one. { body, refused, reason }: no body without room for every question in the open request. Pure.
 */
const QUESTIONS_MAX = 25;
const asked = p => (typeof p?.question === 'string' && p.question.trim() && p.question.length <= 300 ? p.question : null);
function append(rows, field, refused, waiting, held = []) {
  if (!rows.length) return { body: null, refused, reason: 'nothing_to_say' };
  if (!Number.isInteger(waiting) || waiting < 0) return { body: null, refused, reason: 'request_unread' };
  const questions = [...new Set(rows.map(r => r.question))];
  // A question the open request already holds takes no new room.
  const has = new Set(held);
  if (waiting + questions.filter(q => !has.has(q)).length > QUESTIONS_MAX) return { body: null, refused, reason: 'request_full' };
  return { body: { mode: 'append', questions, [field]: rows.map(r => r.row) }, refused, reason: null };
}

/** `waiting` is how many questions the open request holds: 0 with none open, null when it could not be read. `held` are the ones known to be in it. */
export function targetMessage(pages, { waiting, held }) {
  const rows = []; let refused = 0;
  for (const p of Array.isArray(pages) ? pages : []) {
    const question = asked(p), url = ourPage(p?.url);
    if (!question || !url || rows.length >= SHIPPED_MAX) refused++; else rows.push({ question, row: { question, url } });
  }
  return append(rows, 'targets', refused, waiting, held);
}

/**
 * A page counts as shipped only when a stranger's read found it live (`read_status` 200, no redirect) at or after the moment it
 * went live, within 30 days, so an approval or a merge alone is never declared. `shipped_at` is a full date and time: a bare
 * day is a guess and is refused. One entry a page, the newest first.
 */
export function shippedMessage(pages, { at, waiting, held }) {
  const now = time(at), rows = [], seen = new Set(); let refused = 0;
  const sorted = (Array.isArray(pages) ? pages : []).slice().sort((a, b) => (time(b?.shipped_at) ?? -Infinity) - (time(a?.shipped_at) ?? -Infinity));
  for (const p of sorted) {
    const question = asked(p), url = ourPage(p?.url), shipped = /T\d{2}:\d{2}/.test(String(p?.shipped_at)) ? time(p.shipped_at) : null, read = time(p?.read_at);
    const proved = p?.read_status === 200 && shipped !== null && read !== null && now !== null && read >= shipped && read <= now && now - read <= 30 * DAY;
    if (!question || !url || !proved || seen.has(url) || rows.length >= SHIPPED_MAX) { refused++; continue; }
    seen.add(url);
    rows.push({ question, row: { ...(typeof p.query_id === 'string' && p.query_id ? { query_id: p.query_id } : { question }), url, shipped_at: p.shipped_at } });
  }
  return append(rows, 'shipped', refused, waiting, held);
}

// ── The daily run's step ────────────────────────────────────────────────────
export const PAGES_LIST = 'https://mindmake.co/.well-known/answers.json';
const PAGE_BYTES = 2000000;
const oneSpace = q => String(q ?? '').trim().replace(/\s+/g, ' ');
const NOINDEX = /<meta\b(?=[^>]*\bname\s*=\s*["']?(?:robots|googlebot)\b)(?=[^>]*\bcontent\s*=\s*["'][^"']*\b(?:noindex|none)\b)[^>]*>/i;

/**
 * The pages mindmake.co lists as answers, read as a stranger reads them, or null when the list could not be read. With `wanted`, the
 * questions a kit asked, and `addresses`, where their pages would go, the listed pages for them are returned, and one for a question that has gone live is opened too: `read_status` is 200 only with no redirect
 * and no request to be left out of search. No other page is opened.
 */
export async function readAnswerPages({ wanted = [], addresses = [], at, fetcher = fetch, timeoutMs = 15000 } = {}) {
  const get = url => fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
  const text = async res => { const t = await res.text(); if (t.length > PAGE_BYTES) throw new Error('page over budget'); return t; };
  let listed;
  try {
    const res = await get(PAGES_LIST);
    if (res.status !== 200) return null;
    listed = JSON.parse(await text(res));
  } catch { return null; }
  if (listed?.version !== 1 || !Array.isArray(listed.pages)) return null;
  const want = new Set(wanted.map(oneSpace)), places = new Set(addresses);
  return Promise.all(listed.pages.filter(p => p && ourPage(p.url) && (want.has(oneSpace(p.question)) || places.has(ourPage(p.url)))).map(async p => {
    const page = { question: p.question, url: p.url, shipped_at: p.shipped_at, read_status: null, read_at: at };
    if (!want.has(oneSpace(p.question)) || time(p.shipped_at) === null) return page;
    try {
      const res = await get(p.url), html = await text(res);
      page.read_status = res.status === 200 && (NOINDEX.test(html) || /\b(?:noindex|none)\b/i.test(res.headers.get('x-robots-tag') ?? '')) ? 0 : res.status;
    } catch { /* not read is not live */ }
    return page;
  }));
}

/** Where a kit's page would go: the address it names, or its own suggested path on our site, else null. Pure. */
export function kitPage(kit) {
  if (!OUR_PAGE.has(kit?.target?.kind)) return null;
  if (kit.target.url) return ourPage(kit.target.url);
  const path = kit.target.suggested_path;
  return ['mindmake.co', 'www.mindmake.co'].includes(kit.target.host) && /^\/[a-z0-9][a-z0-9/-]*$/.test(path ?? '') ? ourPage(`https://${kit.target.host}${path}`) : null;
}

/**
 * What this run has to tell answers-engine: { extra, targets, shipped, written, listRead }. `targets` are the pages he said yes to and that are not
 * live yet; `shipped` the kits' pages this run's own read found; `extra` the questions of both, which the daily request keeps where it has
 * room, so that replacing it does not drop them and no planned question gives way. Never throws.
 */
export async function kitPages({ standing, decisions, at, readPages = readAnswerPages }) {
  const kits = kitsFor(standing).filter(k => k.product === 'mindmake' && validQuestion(k.question) && OUR_PAGE.has(k.target?.kind));
  const none = { extra: [], targets: [], shipped: [], written: [], listRead: null };
  if (!kits.length) return none;
  let pages = null;
  try { pages = await readPages({ wanted: kits.map(k => k.question), addresses: kits.map(kitPage).filter(Boolean), at }); } catch { pages = null; }
  const byQuestion = new Map(kits.map(k => [oneSpace(k.question), k]));
  // The kit's own words and id, never the list's.
  const found = (pages ?? []).flatMap(p => { const k = byQuestion.get(oneSpace(p.question)); return k ? [{ ...p, question: k.question, query_id: k.query_id }] : []; });
  const shipped = found.filter(p => shippedMessage([p], { at, waiting: 0 }).body);
  const live = new Set(shipped.map(p => p.question));
  const yes = new Set((Array.isArray(decisions) ? decisions : []).filter(d => d?.decision === 'approved' && d.amended !== true).map(d => d.proposal_id));
  const targets = kits.filter(k => yes.has(kitAskId(k.kit_id)) && !live.has(k.question)).map(k => ({ question: k.question, url: kitPage(k) })).filter(p => p.url);
  // A new page he need not be asked about: mindmake.co already lists it, by the kit's question or at the kit's address.
  const places = new Set((pages ?? []).map(p => ourPage(p.url))), asked = new Set(found.map(p => p.question));
  const written = pages && kits.filter(k => live.has(k.question) || (k.target.kind === 'new_page' && (asked.has(k.question) || places.has(kitPage(k))))).map(k => k.question);
  return { extra: [...new Set([...live, ...targets.map(p => p.question)])], targets, shipped, written, listRead: pages !== null };
}

/** The mark of one message, a short digest and never its words, which later runs read back from this engine's own reports. */
const sentMark = body => `page ${payloadDigest(body).slice(0, 12)}`;
/** The lines that carry those marks, so the report keeps them. */
export const KIT_PAGES_LINE = /^Answer pages: /;

/**
 * Tell answers-engine, once a message: its lines, in counts only. `request` is the open request as the daily ask left it
 * ({ waiting, held }), and `reports` this engine's recent ones. With those unread nothing is sent, since it could not be known whether it
 * was said before. A message that failed is tried again by the next run; one already sent keeps its mark and is not sent again.
 */
export async function kitPagesStep({ cc, pages, request, reports, at }) {
  const lines = [], count = n => `${n} page${n === 1 ? '' : 's'}`;
  if (pages.listRead === false) lines.push("Answer pages: mindmake.co's own list could not be read, so no page is declared live this run.");
  if (!pages.targets.length && !pages.shipped.length) return lines;
  if (!Array.isArray(reports)) return [...lines, "Answer pages: this engine's own recent reports could not be read, so answers-engine was told nothing."];
  const said = new Set(reports.flatMap(r => (Array.isArray(r?.activity) ? r.activity : [])).map(a => (typeof a === 'string' ? a : a?.line) ?? '').filter(l => KIT_PAGES_LINE.test(l)).flatMap(l => l.match(/\bpage [0-9a-f]{12}\b/g) ?? []));
  let { waiting, held = [] } = request;
  for (const [make, list, words] of [[targetMessage, pages.targets, 'he said yes to, named as the ones to win their questions'], [shippedMessage, pages.shipped, 'read live and declared shipped']]) {
    const { body, reason } = make(list, { at, waiting, held });
    if (!body) { if (list.length) lines.push(`Answer pages: ${count(list.length)} not told to answers-engine (${reason.replaceAll('_', ' ')}).`); continue; }
    const n = body.questions.length, mark = sentMark(body);
    if (said.has(mark)) { lines.push(`Answer pages: ${count(n)} ${words}, already told to answers-engine (${mark}).`); continue; }
    try {
      await cc.answers(body);
      waiting += body.questions.filter(q => !held.includes(q)).length; held = [...new Set([...held, ...body.questions])];
      lines.push(`Answer pages: ${count(n)} ${words}, told to answers-engine (${mark}).`);
    } catch { lines.push(`Answer pages: ${count(n)} ${words}, but answers-engine could not be told; the next run tries again.`); }
  }
  const unwritten = pages.targets.filter(p => !pages.written?.includes(p.question)).length;
  if (unwritten) lines.push(`Answer pages: ${count(unwritten)} he said yes to still to be written, for him to read before it is published.`);
  return lines;
}
