/**
 * Answer kits (docs/GET-GOING.md M6): the best one as a single strategy ask,
 * and a page that shipped declared back to answers-engine.
 *
 * Built and switched off. Krish's ruling of 13 November 2026
 * (docs/RULINGS.md, "AEO's win kits reach him through each venture's own
 * growth engine") says no stage reads a kit into an ask yet, and that this
 * engine sends no `shipped`. Until he extends it, no run imports this file
 * and a test holds that. Switching it on is his ruling first, then one call in
 * src/dispatch.mjs.
 *
 * The pages to declare will come from mindmake.co/.well-known/answers.json,
 * each matched to a kit by its exact question, since the list carries no
 * `query_id`. An entry with no `shipped_at` is skipped, and a page no kit
 * asked for is never declared: none of the first 13 pages there was.
 *
 * A kit's words may go to him in the private ask. They never go in a report
 * line, a log or a file: `kitAsk` hands back a count for those. Pure.
 */
import { kitsFor } from './answers.mjs';
import { payloadDigest } from '../guards.mjs';

export const KIT_PREFIX = 'gmk-';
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

/**
 * The best Mindmake kit whose answer is a page of ours, as one strategy ask, or none with the reason. It gives way to
 * any other strategy ask in the run, since he is asked one thing at a time, and is never made while the decisions that
 * would show he already answered are unread. `outcome` holds codes and counts only.
 */
export function kitAsk({ standing, decisions, proposals = [], expiresAt }) {
  const kits = kitsFor(standing).filter(k => k.product === 'mindmake' && k.question && OUR_PAGE.has(k.target?.kind));
  const none = reason => ({ proposal: null, outcome: { kits: kits.length, asked: 0, reason } });
  if (!Array.isArray(decisions)) return none('decisions_unread');
  const answered = new Set(decisions.map(d => d?.proposal_id));
  const kit = kits.find(k => !answered.has(kitAskId(k.kit_id)));
  if (!kit) return none(kits.length ? 'answered' : 'no_kit');
  if (proposals.some(p => p?.wall === 'strategy')) return none('other_ask');
  const payload = pagePlan(kit);
  if (payload === null) return none('too_long');
  const id = kitAskId(kit.kit_id), update = kit.target.kind === 'update_page';
  const proposal = {
    proposal_id: id,
    title: cut(`${update ? 'Update' : 'Write'} one Mindmake page to answer: ${kit.question}`, 160),
    why: cut(`Buyers ask AI assistants this question, and the answers do not name Mindmake first. ${update ? 'A clearer page on mindmake.co' : 'One page on mindmake.co'} that answers it in its first sentence is the best-placed page to change that, by answers-engine's ranking. Yes means this engine prepares the page's words for you to read. Nothing is published without a separate yes.`, 1000),
    kind: 'advice', wall: 'strategy', stage: 'plan', parent_proposal_id: null, objective_key: 'good_meetings',
    exact_payload: payload,
    close_condition: { event: 'answer_kit_answered', reference: `kit:${id.slice(KIT_PREFIX.length)}` },
    expires_at: expiresAt
  };
  return { proposal, outcome: { kits: kits.length, asked: 1, reason: null } };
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
function append(rows, field, refused, waiting) {
  if (!rows.length) return { body: null, refused, reason: 'nothing_to_say' };
  if (!Number.isInteger(waiting) || waiting < 0) return { body: null, refused, reason: 'request_unread' };
  const questions = [...new Set(rows.map(r => r.question))];
  if (waiting + questions.length > QUESTIONS_MAX) return { body: null, refused, reason: 'request_full' };
  return { body: { mode: 'append', questions, [field]: rows.map(r => r.row) }, refused, reason: null };
}

/** `waiting` is how many questions the open request holds: 0 with none open, null when it could not be read. */
export function targetMessage(pages, { waiting }) {
  const rows = []; let refused = 0;
  for (const p of Array.isArray(pages) ? pages : []) {
    const question = asked(p), url = ourPage(p?.url);
    if (!question || !url || rows.length >= SHIPPED_MAX) refused++; else rows.push({ question, row: { question, url } });
  }
  return append(rows, 'targets', refused, waiting);
}

/**
 * A page counts as shipped only when a stranger's read found it live (`read_status` 200, no redirect) at or after the moment it
 * went live, within 30 days, so an approval or a merge alone is never declared. `shipped_at` is a full date and time: a bare
 * day is a guess and is refused. One entry a page, the newest first.
 */
export function shippedMessage(pages, { at, waiting }) {
  const now = time(at), rows = [], seen = new Set(); let refused = 0;
  const sorted = (Array.isArray(pages) ? pages : []).slice().sort((a, b) => (time(b?.shipped_at) ?? -Infinity) - (time(a?.shipped_at) ?? -Infinity));
  for (const p of sorted) {
    const question = asked(p), url = ourPage(p?.url), shipped = /T\d{2}:\d{2}/.test(String(p?.shipped_at)) ? time(p.shipped_at) : null, read = time(p?.read_at);
    const proved = p?.read_status === 200 && shipped !== null && read !== null && now !== null && read >= shipped && read <= now && now - read <= 30 * DAY;
    if (!question || !url || !proved || seen.has(url) || rows.length >= SHIPPED_MAX) { refused++; continue; }
    seen.add(url);
    rows.push({ question, row: { ...(typeof p.query_id === 'string' && p.query_id ? { query_id: p.query_id } : { question }), url, shipped_at: p.shipped_at } });
  }
  return append(rows, 'shipped', refused, waiting);
}
