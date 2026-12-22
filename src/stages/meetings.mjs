/**
 * The North Star number: good meetings a week, each traced to where it came
 * from (docs/NORTH_STAR.md, Ruling, Krish, 2026-10-27), and the visibility
 * bookings that feed it. Pure.
 *
 * Until Control Center serves each held meeting with Krish's one tap after it
 * (protocol 1.10.0), the number comes from one Monday ask: a `gmg-` plan for
 * last week's count, which he answers with "Change it first" and his typed
 * totals. An unanswered or unamended ask is never read as zero.
 */
import { stageKind } from './pitches.mjs';
import { rowProposalId } from './rows.mjs';

/** Where a good meeting came from. The engine pre-fills one; Krish confirms it. */
export const PATHS = ['existing-relationship', 'multiplier-intro', 'partner', 'guest-seat', 'podcast', 'own-show-guest', 'public-signal', 'inbound', 'referral', 'unknown'];
/**
 * The paths of the full-funnel build (Rulings, Krish, 2026-11-13): a hosted
 * lesson, someone who answered his own post, cold outbound and a video note.
 * Read now, wherever Control Center records them; this engine emits one only
 * once Control Center serves `PATHS_VERSION` with `features.meeting_paths`
 * (`pathsFor`), so a report never carries a path the receiver refuses.
 */
export const NEXT_PATHS = ['webinar', 'post-engager', 'cold-outbound', 'video-note'];
export const PATHS_VERSION = '1.24.0';
/** The paths this engine may put in a report: the next four only where Control Center serves them. Pure. */
export const pathsFor = capabilities => capabilities?.features?.meeting_paths === true && Array.isArray(capabilities?.schema_versions) && capabilities.schema_versions.includes(PATHS_VERSION) ? [...PATHS, ...NEXT_PATHS] : PATHS;
export const STOPGAP_PREFIX = 'gmg-';
/** His visibility targets (Ruling, Krish, 2026-10-27), as config/policy.json's `recognition` holds them; these are the fallback when a policy has none. */
export const PODCASTS_A_WEEK = 2;
export const STAGES_A_FORTNIGHT = 1;
/** The visibility targets from the policy's `recognition` (N04: read where they belong), else the ruled fallback. */
export function visibilityTargets(policy) {
  const r = policy?.recognition;
  const whole = v => Number.isInteger(v) && v >= 0 ? v : null;
  return { podcasts: whole(r?.podcasts_booked_per_week) ?? PODCASTS_A_WEEK, stages: whole(r?.stages_confirmed_per_fortnight) ?? STAGES_A_FORTNIGHT };
}
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_A_WEEK = 500;

/** The weekly ladder from docs/NORTH_STAR.md's north-star-metric block, as [[monday, target]] in date order. */
export function readLadder(markdown) {
  const block = /```yaml north-star-metric\n([\s\S]*?)```/.exec(String(markdown ?? ''))?.[1] ?? '';
  const ladder = [...block.matchAll(/^\s*-\s*\[(\d{4}-\d{2}-\d{2}),\s*(\d+)\]\s*$/gm)].map(m => [m[1], Number(m[2])]);
  return ladder.sort((a, b) => a[0].localeCompare(b[0]));
}

/** The target for the London week starting `weekStart`: the latest rung on or before it, else the first. */
export function ladderTarget(ladder, weekStart) {
  if (!ladder.length) return null;
  const on = ladder.filter(([d]) => d <= weekStart);
  return (on.length ? on[on.length - 1] : ladder[0])[1];
}

/**
 * What the directive says about the number (1.4.0). Mindmake's figures read
 * "private", so a target or reading that is not a number is unknown, never 0.
 */
export function readNorthStar(directive) {
  const ns = directive && typeof directive === 'object' ? directive.north_star : null;
  const own = ns && typeof ns.own === 'object' ? ns.own : null;
  const num = v => Number.isInteger(v) && v >= 0 ? v : null;
  const u = v => Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;
  return {
    week_target: num(own?.week_target),
    // The week Control Center's reading is for: its target and reading stand only for that week (audit gm-5).
    week_of: typeof own?.week_of === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(own.week_of) ? own.week_of : null,
    // Control Center's own reading of the number, when it is a figure; "private" or absent is unknown, never 0.
    current: num(own?.current),
    urgency: u(ns?.intensity?.urgency) ?? u(own?.urgency) ?? u(directive?.urgency),
    reason: typeof (own?.urgency_reason ?? directive?.urgency_reason) === 'string' ? String(own?.urgency_reason ?? directive?.urgency_reason).slice(0, 300) : null
  };
}

/** The directive's constraints, read as data. They never widen authority. */
export function readConstraints(directive) {
  const c = directive?.constraints;
  if (!c || typeof c !== 'object') return null;
  return {
    max_actions: Number.isInteger(c.max_actions) && c.max_actions >= 0 ? c.max_actions : null,
    spend_cap_usd: typeof c.spend_cap_usd === 'number' && c.spend_cap_usd >= 0 ? c.spend_cap_usd : null
  };
}

/** The exact words of the Monday ask for the London week starting `weekOf`. */
export function stopgapPayload(weekOf) {
  return JSON.stringify({
    week_of: weekOf,
    total: null,
    by_path: Object.fromEntries(PATHS.map(p => [p, null])),
    how: 'Press "Change it first" and type how many good meetings you had that week as total, and by path where you know it. Leave a path you do not know as null. A Clear without your numbers counts nothing.'
  }, null, 2);
}

/** The Monday ask for last week's good meetings. A strategy plan; it never reaches prepare-action. */
export function stopgapProposal({ weekOf, expiresAt, target }) {
  return {
    proposal_id: `${STOPGAP_PREFIX}${weekOf}`,
    title: `How many good meetings did you have in the week of ${weekOf}? Type them in`,
    why: `The North Star number is good meetings a week${Number.isInteger(target) ? `, ${target} that week` : ''}, traced to where each came from. Until Control Center asks after each meeting, this one Monday ask measures it: press "Change it first", type the total and the paths you know, then Clear. Counts only, never names.`,
    kind: 'prepared', wall: 'strategy', stage: 'plan', parent_proposal_id: null,
    objective_key: 'good_meetings',
    exact_payload: stopgapPayload(weekOf),
    close_condition: { event: 'good_meetings_counted', reference: `week:${weekOf}` },
    expires_at: expiresAt
  };
}

/**
 * His answer to the Monday ask, read only from his own amended version after
 * its digest is recomputed (ENGINE-PROTOCOL.md: `amended_sha256` is the SHA-256
 * of the canonical JSON of exactly `{ amount_usd, exact_payload }`).
 */
export function readStopgap(decisions, weekOf, digest) {
  const d = (Array.isArray(decisions) ? decisions : []).filter(x => x?.proposal_id === `${STOPGAP_PREFIX}${weekOf}`).sort((a, b) => String(b.decided_at).localeCompare(String(a.decided_at)))[0];
  if (!d) return { state: 'unanswered' };
  if (d.decision === 'declined') return { state: 'declined' };
  if (d.decision !== 'approved' && d.decision !== 'done') return { state: 'unanswered' };
  if (d.amended !== true || typeof d.exact_payload !== 'string') return { state: 'cleared_without_counts' };
  const amount = d.amount_usd === undefined ? null : d.amount_usd;
  if (typeof d.amended_sha256 !== 'string' || digest({ amount_usd: amount, exact_payload: d.exact_payload }) !== d.amended_sha256) return { state: 'digest_mismatch' };
  let v;
  try { v = JSON.parse(d.exact_payload); } catch { return { state: 'unreadable' }; }
  if (!v || typeof v !== 'object' || v.week_of !== weekOf) return { state: 'unreadable' };
  return countsOf(v.total, v.by_path);
}

/** A typed total and its paths: counted, or unreadable. Null is unknown, never zero. Pure. */
function countsOf(total, paths) {
  const count = x => Number.isInteger(x) && x >= 0 && x <= MAX_A_WEEK;
  if (!count(total)) return { state: 'unreadable' };
  const by_path = {};
  for (const [k, x] of Object.entries(paths ?? {})) {
    if (!(PATHS.includes(k) || NEXT_PATHS.includes(k)) || !(x === null || count(x))) return { state: 'unreadable' };
    if (x !== null) by_path[k] = x;
  }
  if (Object.values(by_path).reduce((a, b) => a + b, 0) > total) return { state: 'unreadable' };
  return { state: 'counted', total, by_path };
}

/**
 * From the week of 9 November the Monday ask folds into the week spec (plan
 * section 1): the `gms-<week>` proposal carries last week's counts in
 * `last_week`, and his "Change it first" version types them. Read exactly as
 * the `gmg-` answer is: only his amended version, after its digest is
 * recomputed; a Clear without numbers counts nothing. The counts are read
 * whether or not the rest of his version compiles. Pure.
 */
export function readSpecCounts(decisions, specWeekOf, digest, prefix = 'gms-') {
  const d = (Array.isArray(decisions) ? decisions : []).filter(x => x?.proposal_id === `${prefix}${specWeekOf}`).sort((a, b) => String(b.decided_at).localeCompare(String(a.decided_at)))[0];
  if (!d) return { state: 'unanswered' };
  if (d.decision === 'declined') return { state: 'declined' };
  if (d.decision !== 'approved' && d.decision !== 'done') return { state: 'unanswered' };
  if (d.amended !== true || typeof d.exact_payload !== 'string') return { state: 'cleared_without_counts' };
  const amount = d.amount_usd === undefined ? null : d.amount_usd;
  if (typeof d.amended_sha256 !== 'string' || digest({ amount_usd: amount, exact_payload: d.exact_payload }) !== d.amended_sha256) return { state: 'digest_mismatch' };
  let v;
  try { v = JSON.parse(d.exact_payload); } catch { return { state: 'unreadable' }; }
  if (!v || typeof v !== 'object' || v.week_of !== specWeekOf || !v.last_week || typeof v.last_week !== 'object') return { state: 'unreadable' };
  if (v.last_week.good_meetings_total === null) return { state: 'cleared_without_counts' };
  return countsOf(v.last_week.good_meetings_total, v.last_week.by_path);
}

const STOPGAP_REASON = {
  unanswered: "Last week's Monday ask is not answered yet, so no count is claimed.",
  declined: "Krish declined last week's Monday ask, so no count is claimed.",
  cleared_without_counts: 'Krish cleared the Monday ask without typing his numbers, so nothing is counted.',
  digest_mismatch: "The amended answer's digest did not match its words, so it was not read.",
  unreadable: 'The amended answer did not hold a whole total for the week, so it was not read.',
  not_due: 'The first counted week has not finished yet.',
  unread: "Krish's decisions could not be read this run, so no count is claimed."
};
const SERVED_LATER = ' Control Center does not yet serve each held meeting with his one tap after it (protocol 1.10.0).';

/** The good_meetings objective: last week's count when he typed it, else missing with the reason. Never a zero nobody measured. */
export function goodMeetingsObjective({ answer, lastWeek, thisWeek, midnight, timezone }) {
  if (answer?.state === 'counted') return { key: 'good_meetings', value: answer.total, unit: 'meetings', window_start: midnight(lastWeek.start), window_end: midnight(lastWeek.end), timezone, availability: 'measured', reason: null };
  return { key: 'good_meetings', value: null, unit: 'meetings', window_start: midnight(thisWeek.start), window_end: midnight(thisWeek.end), timezone, availability: 'missing', reason: `${STOPGAP_REASON[answer?.state] ?? STOPGAP_REASON.unread}${SERVED_LATER}` };
}

/** One line on the number for the report: last week's count by path against its rung, or why it is unknown. */
export function goodMeetingsLine({ answer, lastWeekOf, lastTarget, thisTarget, targetSource, northStar }) {
  const urgency = northStar?.urgency ? ` Urgency U${northStar.urgency}${northStar.reason ? `: ${northStar.reason}` : ''}.` : '';
  const target = Number.isInteger(thisTarget) ? ` This week's target is ${thisTarget} (${targetSource}).` : '';
  if (answer?.state === 'counted') {
    const paths = Object.entries(answer.by_path).map(([k, v]) => `${v} ${k.replace(/-/g, ' ')}`).join(', ');
    return `Good meetings in the week of ${lastWeekOf}: ${answer.total}${Number.isInteger(lastTarget) ? ` against a target of ${lastTarget}` : ''}, from Krish's typed weekly totals${paths ? ` (${paths})` : ''}.${target}${urgency}`;
  }
  return `Good meetings: not measured. ${STOPGAP_REASON[answer?.state] ?? STOPGAP_REASON.unread}${target}${urgency}`;
}

const covered = (context, names) => (Array.isArray(context?.coverage) ? context.coverage : []).some(c => names.includes(c?.source) && c.available === true);

/**
 * Bookings against his visibility targets, from each pitch's outcome in the
 * context (1.9.0): podcasts booked this London week, stages confirmed in the
 * last fourteen days. Control Center sets `booked_at` from his calendar.
 */
export function bookings({ context, at, weekStart, londonDate, addDays }) {
  if (!covered(context, ['drafts', 'people_drafts']) || !Array.isArray(context?.records?.drafts)) return null;
  const targets = new Map((Array.isArray(context.records.visibility) ? context.records.visibility : []).filter(t => typeof t?.id === 'string').map(t => [t.id.toLowerCase(), t]));
  const today = londonDate(at), fortnight = addDays(today, -13);
  const seen = new Set(); let podcasts = 0, stages = 0;
  for (const d of context.records.drafts) {
    const id = typeof d?.visibility_target_id === 'string' ? d.visibility_target_id.toLowerCase() : null;
    if (!id || seen.has(id) || typeof d.booked_at !== 'string' || !Number.isFinite(Date.parse(d.booked_at)) || Date.parse(d.booked_at) > Date.parse(at)) continue;
    const day = londonDate(d.booked_at), kind = stageKind(targets.get(id));
    if (kind === 'podcast' && day >= weekStart && day <= today) { podcasts++; seen.add(id); }
    else if (kind === 'stage' && day >= fortnight && day <= today) { stages++; seen.add(id); }
  }
  return { podcasts, stages };
}

export function bookingObjectives({ booked, thisWeek, at, midnight, addDays, londonDate, timezone }) {
  const fortnightStart = addDays(londonDate(at), -13);
  const reason = 'Control Center did not serve complete pitch outcomes this run, so no booking count is claimed.';
  return [
    { key: 'podcasts_booked', value: booked ? booked.podcasts : null, unit: 'podcasts', window_start: midnight(thisWeek.start), window_end: midnight(thisWeek.end), timezone, availability: booked ? 'measured' : 'missing', reason: booked ? null : reason },
    { key: 'stages_confirmed', value: booked ? booked.stages : null, unit: 'stages', window_start: midnight(fortnightStart), window_end: midnight(addDays(londonDate(at), 1)), timezone, availability: booked ? 'measured' : 'missing', reason: booked ? null : reason }
  ];
}

export function bookingLine(booked, targets = { podcasts: PODCASTS_A_WEEK, stages: STAGES_A_FORTNIGHT }) {
  if (!booked) return 'Bookings: not measured; pitch outcomes were not served completely this run.';
  return `Bookings: ${booked.podcasts} podcast${booked.podcasts === 1 ? '' : 's'} booked this week against ${targets.podcasts}, ${booked.stages} stage${booked.stages === 1 ? '' : 's'} confirmed in the last fourteen days against ${targets.stages}.`;
}

// ── Held meetings and his good tap (protocol 1.10.0) ────────────────────────
// Once Control Center serves each meeting he held (features.meetings), the
// number is counted from his taps: a meeting he marked good, in the London
// week it was held, by the path recorded at his tap. The Monday ask is then
// no longer posted. The engine also says where each unanswered meeting came
// from (origin_candidates), which Control Center records once at his tap.

export const MEETINGS_VERSION = '1.10.0';
export const ORIGIN_CANDIDATES_MAX = 40;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REF = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,119}$/;
/** A path as Control Center spells one: lower case words joined by hyphens. */
const SLUG = /^[a-z][a-z-]{0,39}$/;

/** Whether Control Center serves held meetings to this engine: 1.10.0 and its feature flag. */
export const meetingsServed = capabilities => capabilities?.features?.meetings === true && Array.isArray(capabilities?.schema_versions) && capabilities.schema_versions.includes(MEETINGS_VERSION);

/**
 * The held meetings in the context, with their coverage. `served` when the
 * part and its coverage line are there and available; `unavailable` with
 * Control Center's reason otherwise. A meeting that does not parse is left
 * out and counted, never guessed. `unnamed` is when each meeting nobody can
 * name was held, only where Control Center says those are the one thing
 * missing (features.unnamed_meeting_times, protocol 1.61.0), else null. Pure.
 */
export function readMeetings(context) {
  const cov = (Array.isArray(context?.coverage) ? context.coverage : []).find(c => c?.source === 'meetings');
  if (!cov || !Array.isArray(context?.meetings)) return { state: 'unserved', reason: 'meetings_not_in_context' };
  if (cov.available !== true) return { state: 'unavailable', reason: typeof cov.reason === 'string' ? cov.reason.slice(0, 80) : 'source_unavailable' };
  const meetings = [];
  let dropped = 0, unknownPaths = 0;
  for (const m of context.meetings) {
    const contact = m?.contact_id === null || m?.contact_id === undefined ? null : typeof m.contact_id === 'string' && UUID.test(m.contact_id) ? m.contact_id.toLowerCase() : false;
    const path = m?.origin_path === null || m?.origin_path === undefined ? null : typeof m.origin_path === 'string' && SLUG.test(m.origin_path) ? m.origin_path : false;
    const ok = m && typeof m.meeting_id === 'string' && contact !== false && path !== false
      && typeof m.held_at === 'string' && Number.isFinite(Date.parse(m.held_at))
      && (m.good === null || typeof m.good === 'boolean');
    if (!ok) { dropped++; continue; }
    // A path Control Center recorded that this engine does not know yet is still a held meeting: counted, its path unknown.
    const known = path === null || PATHS.includes(path) || NEXT_PATHS.includes(path);
    if (!known) unknownPaths++;
    // The meeting person's tie, where Control Center serves it (features.meeting_ties, protocol 1.33.0): read loosely, null when absent or unreadable.
    const t = m.tie && typeof m.tie === 'object' ? m.tie : null;
    const tie = t ? { network_tier: typeof t.network_tier === 'string' ? t.network_tier.slice(0, 40) : null, known_since: typeof t.known_since === 'string' && Number.isFinite(Date.parse(t.known_since)) ? t.known_since : null } : null;
    meetings.push({ meeting_id: m.meeting_id, contact_id: contact, held_at: m.held_at, good: m.good, origin_path: known ? path : 'unknown', tie });
  }
  return { state: 'served', meetings, complete: cov.complete === true && dropped === 0, reason: dropped ? 'meetings_unreadable' : cov.complete === true ? null : (typeof cov.reason === 'string' ? cov.reason.slice(0, 80) : 'incomplete'), dropped, unknown_paths: unknownPaths, unnamed: dropped ? null : unnamedTimes(cov) };
}

/** When each meeting nobody can name was held, or null unless every one is a time Control Center gave for this one gap. */
function unnamedTimes(cov) {
  const times = cov.unnamed_held_at;
  if (cov.complete === true || cov.reason !== 'meetings_not_all_kept' || !Array.isArray(times) || !times.length) return null;
  return times.every(t => typeof t === 'string' && Number.isFinite(Date.parse(t))) ? times : null;
}

/**
 * The read as it stands for one London week [start, end): whole when the only
 * meetings missing are ones nobody can name and none of them was held that
 * week, else as it came. A week that holds one stays unknown. Pure.
 */
export function readFor(read, { start, end }, londonDate) {
  if (read?.state !== 'served' || read.complete || !read.unnamed) return read;
  const inWeek = read.unnamed.filter(t => { const d = londonDate(t); return d >= start && d < end; });
  return inWeek.length ? { ...read, unnamed: inWeek } : { ...read, complete: true, reason: null, unnamed: null };
}

/** His good meetings held in the London week [start, end), by recorded path, and how many there are still unanswered. Pure. */
export function countGood(meetings, { start, end }, londonDate) {
  const inWeek = meetings.filter(m => { const d = londonDate(m.held_at); return d >= start && d < end; });
  const by_path = {};
  let total = 0;
  for (const m of inWeek.filter(x => x.good === true)) { total++; const p = m.origin_path ?? 'unknown'; by_path[p] = (by_path[p] ?? 0) + 1; }
  return { total, by_path, held: inWeek.length, unanswered: inWeek.filter(x => x.good === null).length };
}

/**
 * The good_meetings objective from his taps: measured only when every meeting
 * was read and he has answered every one he held that week, else missing with
 * the reason. A meeting he has not tapped yet may be a good one, so a count
 * with taps still open is a floor, said as a floor and never claimed as the
 * number (Krish's full-funnel build, 13 Nov 2026: count what already happened
 * before anything else). Pure.
 */
export function tappedObjective({ read, count, lastWeek, midnight, timezone }) {
  const base = { key: 'good_meetings', unit: 'meetings', window_start: midnight(lastWeek.start), window_end: midnight(lastWeek.end), timezone };
  if (read.state === 'served' && read.complete && !count.unanswered) return { ...base, value: count.total, availability: 'measured', reason: null };
  const why = read.state !== 'served' ? `Control Center did not serve his held meetings this run (${read.reason}), so no count is claimed.`
    : !read.complete ? `Control Center could not read every meeting he held (${read.reason}), so no count is claimed.`
    : `${count.unanswered} of the ${count.held} meetings he held that week ${count.unanswered === 1 ? 'is' : 'are'} not answered yet, so the ${count.total} good so far is a floor and is not claimed as the number.`;
  return { ...base, value: null, availability: 'missing', reason: why };
}

/** One line on the number from his taps. Counts only, never names. */
export function tappedLine({ read, count, lastWeekOf, lastTarget, thisTarget, targetSource, northStar }) {
  const urgency = northStar?.urgency ? ` Urgency U${northStar.urgency}${northStar.reason ? `: ${northStar.reason}` : ''}.` : '';
  const target = Number.isInteger(thisTarget) ? ` This week's target is ${thisTarget} (${targetSource}).` : '';
  if (read.state !== 'served') return `Good meetings: not measured. Control Center did not serve his held meetings this run (${read.reason}).${target}${urgency}`;
  const paths = Object.entries(count.by_path).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, v]) => `${v} ${k.replace(/-/g, ' ')}`).join(', ');
  const open = count.unanswered ? ` ${count.unanswered} of the ${count.held} held that week ${count.unanswered === 1 ? 'is' : 'are'} not answered yet.` : '';
  const whole = read.complete ? '' : ` Not every meeting was read (${read.reason}), so this is a floor and is not reported as the number.`;
  return `Good meetings in the week of ${lastWeekOf}: ${count.total}${Number.isInteger(lastTarget) ? ` against a target of ${lastTarget}` : ''}, from his taps after each meeting${paths ? ` (${paths})` : ''}.${open}${whole}${target}${urgency}`;
}

/** A tie he had before any meeting: Control Center's tiers 1 to 3. */
const TIED = /^[123]_/;
const ROW_PATH = { partners: 'partner', network: 'existing-relationship' };
/**
 * Which REACH OUT ask a carried-out press was, from its own id: an introduction through a
 * connector, a reply to a public signal, or a cold note. The row holds all three and more
 * (a warm buyer's note, a cited page), so the row alone never says it was an introduction
 * (found 18 November 2026: every REACH OUT meeting was traced to `multiplier-intro`, cold
 * notes included). Null for any other ask. Pure.
 */
const REACH_OUT_ASKS = [['introduce', 'multiplier-intro'], ['signal', 'public-signal'], ['cold', 'cold-outbound']];
function reachOutPath(proposalId, contactId) {
  if (typeof proposalId !== 'string') return null;
  for (const [ask, path] of REACH_OUT_ASKS) if (rowProposalId({ row: 'reach_out', ask, contactId }) === proposalId) return path;
  return null;
}

/**
 * Where an unanswered meeting came from, for each person he met: the
 * engine's own records first (a guest on his show, a show or a stage whose
 * booking contact they are, a row he carried out about them, an Advisory
 * pilot), then a warm tie in his network. A person the records say nothing
 * about gets no candidate, so Control Center records `unknown`. Oldest
 * meeting first, as his list asks; at most 40, one a person. Pure.
 */
export function originCandidates({ meetings, context, paths = PATHS }) {
  const records = context?.records ?? {};
  const list = v => (Array.isArray(v) ? v : []);
  const lc = v => (typeof v === 'string' ? v.toLowerCase() : null);
  const ref = (kind, id) => (typeof id === 'string' && REF.test(`${kind}:${id}`) ? `${kind}:${id}` : null);
  const targets = list(records.visibility);
  const pathOf = c => {
    const guest = list(records.guests).find(g => lc(g?.contact_id) === c && g?.invite_show);
    if (guest) return { path: 'own-show-guest', origin_ref: ref('guest', guest.id) };
    const target = targets.find(t => lc(t?.booking_contact_id) === c);
    if (target) {
      const kind = stageKind(target);
      if (kind) return { path: kind === 'podcast' ? 'podcast' : 'guest-seat', origin_ref: ref('target', target.id) };
    }
    const done = list(context?.feedback).filter(f => lc(f?.subject_ref) === `contact:${c}` && (f?.carried_out || f?.state === 'done' || f?.state === 'approved'))
      .sort((a, b) => String(b.decided_at ?? '').localeCompare(String(a.decided_at ?? '')))[0];
    if (done) {
      // A REACH OUT press names its ask by its id; a cold note counts as cold outbound only where Control Center takes that path.
      const traced = done.row === 'reach_out' ? reachOutPath(done.proposal_id, c) : null;
      const path = ROW_PATH[done.row] ?? (done.amplifier_kind === 'signal' ? 'public-signal' : traced && paths.includes(traced) ? traced : null);
      if (path) return { path, origin_ref: ref('proposal', done.proposal_id) };
    }
    const pilot = list(records.advisory).find(p => lc(p?.contact_id) === c);
    if (pilot) {
      const t = pilot.visibility_target_id && targets.find(x => x?.id === pilot.visibility_target_id);
      const kind = t ? stageKind(t) : null;
      if (kind) return { path: kind === 'podcast' ? 'podcast' : 'guest-seat', origin_ref: ref('target', t.id) };
      if (pilot.guest_id) return { path: 'own-show-guest', origin_ref: ref('guest', pilot.guest_id) };
      return { path: 'existing-relationship', origin_ref: ref('pilot', pilot.id) };
    }
    if (list(context?.network).some(n => lc(n?.contact_id) === c)) return { path: 'existing-relationship', origin_ref: null };
    // The network part ranks only a hundred people, so a long-standing tie in a
    // meeting is often not in it. Anyone Control Center serves elsewhere with
    // a tie he had before (tiers 1 to 3), or known before the meeting, is an
    // existing relationship; a contact filed from the meeting itself (tier 4,
    // known since then) is not.
    const held = heldAt.get(c);
    const tied = n => TIED.test(String(n?.network_tier ?? '')) || (Number.isFinite(Date.parse(n?.known_since ?? '')) && Date.parse(n.known_since) < held);
    // The meeting's own tie (features.meeting_ties) first, where Control Center serves it.
    if (ties.get(c)?.some(tied)) return { path: 'existing-relationship', origin_ref: null };
    if (people.some(n => lc(n?.contact_id) === c && tied(n)))
      return { path: 'existing-relationship', origin_ref: null };
    return null;
  };
  const people = [...list(context?.amplifier_candidates), ...list(context?.quiet_ties),
    ...list(records.advisory).filter(a => a?.person && typeof a.contact_id === 'string').map(a => ({ ...a.person, contact_id: a.contact_id }))];
  const heldAt = new Map(), ties = new Map();
  for (const m of meetings) if (m?.contact_id && m.tie && typeof m.tie === 'object') ties.set(m.contact_id, [...(ties.get(m.contact_id) ?? []), m.tie]);
  for (const m of meetings) { const t = Date.parse(m?.held_at ?? ''); if (m?.contact_id && Number.isFinite(t) && !(heldAt.get(m.contact_id) <= t)) heldAt.set(m.contact_id, t); }
  const out = [], seen = new Set();
  // A meeting with nobody filed for it yet has no one to trace; it stays unknown at his tap.
  const open = [...meetings].filter(m => m.good === null && m.origin_path === null && m.contact_id !== null).sort((a, b) => Date.parse(a.held_at) - Date.parse(b.held_at));
  for (const m of open) {
    if (seen.has(m.contact_id)) continue;
    seen.add(m.contact_id);
    const p = pathOf(m.contact_id);
    // A path the receiver does not serve yet is never sent (pathsFor).
    if (p && paths.includes(p.path)) out.push({ contact_id: m.contact_id, path: p.path, origin_ref: p.origin_ref });
    if (out.length >= ORIGIN_CANDIDATES_MAX) break;
  }
  return out;
}

// ── The meetings ahead (protocol 1.28.0, `features.upcoming_meetings`; integration I-05) ──
// Read tolerantly and counted in shadow only: no stage acts on them yet. Call prep (GET-GOING 1.7)
// and pre-filling a meeting's path from its organizer build on this read later.

/** The protocol's version for the meetings ahead. */
export const UPCOMING_VERSION = '1.28.0';
const ORGANIZERS = ['him', 'them', 'other'];

/**
 * The meetings ahead in the context, where Control Center serves them: up
 * to 40 over the next 14 days, each with at least one contact it holds.
 * `served: false` without the flag; `read: false` with the coverage reason
 * when the part is null (never read, stale or unread). A malformed row is
 * dropped and counted. Pure.
 */
export function readUpcoming(context, features = {}) {
  if (features?.upcoming_meetings !== true) return { served: false };
  const part = context?.upcoming_meetings;
  const cov = (Array.isArray(context?.coverage) ? context.coverage : []).find(c => c?.source === 'upcoming_meetings') ?? null;
  if (!Array.isArray(part)) return { served: true, read: false, reason: typeof cov?.reason === 'string' ? cov.reason.slice(0, 60) : 'upcoming_unread' };
  const ok = part.filter(m => m && typeof m === 'object' && typeof m.meeting_id === 'string' && Number.isFinite(Date.parse(m.starts_at ?? '')) && typeof m.contact_id === 'string');
  const by = { him: 0, them: 0, other: 0, unknown: 0 };
  for (const m of ok) by[ORGANIZERS.includes(m.organizer) ? m.organizer : 'unknown']++;
  return {
    served: true, read: true, complete: cov?.complete !== false,
    meetings: ok.length, dropped: part.length - ok.length,
    first: ok.filter(m => m.first_meeting === true).length, first_unknown: ok.filter(m => m.first_meeting !== true && m.first_meeting !== false).length,
    by
  };
}

/** One shadow line on the meetings ahead, counts only, or null when they are not served. Pure. */
export function upcomingLine(u) {
  if (!u?.served) return null;
  if (!u.read) return `Meetings ahead: not read this run (${u.reason}), so none are assumed.`;
  const part = u.complete ? '' : ' Control Center could not read every calendar, so this is a floor.';
  const bad = u.dropped ? ` ${u.dropped} did not parse and ${u.dropped === 1 ? 'is' : 'are'} left out.` : '';
  return `Meetings ahead, in shadow: ${u.meetings} in the next 14 days with someone Control Center holds, ${u.first} a first meeting${u.first_unknown ? ` (${u.first_unknown} unknown)` : ''}; organised by him ${u.by.him}, by them ${u.by.them}, by someone else ${u.by.other}${u.by.unknown ? `, unknown ${u.by.unknown}` : ''}. Nothing acts on them yet.${part}${bad}`;
}
