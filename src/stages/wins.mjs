/**
 * What has worked, so the next run leans toward it (C4). The engine already
 * learns from every No (src/stages/rows.mjs `lessons`); this is the other
 * half: a reply, a booking or a good meeting lifts what is like it.
 *
 * - A pitch Control Center shows answered (`drafts[].replied_at`) lifts its
 *   show's topic and kind by 1; one booked (`booked_at`) by 2.
 * - A note of this engine's from his own box (a `morning` draft, or his
 *   Draft press's `row_press`) that was answered lifts the row action's
 *   amplifier kind, kind in its sector, and topic by 1; one that became a
 *   booked call by 2, joined to `feedback[]` by `proposal_id`.
 * - A meeting he marked good (his tap, protocol 1.10.0) with someone a row
 *   action of this engine reached and he carried out (`feedback[]` with
 *   `carried_out`, matching its proposal reference and contact) lifts that action's amplifier
 *   kind, kind in its sector, and topic by 3.
 * - Only the last WIN_DAYS count, and only what was recorded by `at`.
 * - The lift is 1 plus LIFT_STEP a point across what matches, at most
 *   LIFT_MAX. It never goes under 1: a kind that has not won yet keeps its
 *   rank, and a No still refuses what it refused.
 *
 * Pure: everything comes from the context and the held meetings Control
 * Center serves this run. Nothing is stored here; no parallel state.
 */
import { showTopic, stageKind } from './pitches.mjs';
import { ownId } from './own-ids.mjs';

export const WIN_DAYS = 90;
export const LIFT_STEP = 0.1;
export const LIFT_MAX = 1.5;
export const POINTS = Object.freeze({ reply: 1, booking: 2, good_meeting: 3 });
const DAY = 86400000;
/** The drafts that are this engine's notes from his own box: the morning lane's, his Draft press's (protocol 1.23.0), the approved exact emails the guarded executor sent (job `executor`, followed since Control Center's #820, 14 November 2026) and Lane A's asks (job `lane_a`, GET-GOING 1.11). */
export const PERSON_JOBS = Object.freeze(['morning', 'row_press', 'executor', 'lane_a']);

// Newer Control Center reads can say what a reply meant. Preserve older
// timestamp-only reads, but never reward a known refusal, absence or machine
// answer. A separately recorded booking still stands on its own evidence.
const ENGAGED = new Set(['interested', 'call_yes', 'question', 'referral']);
function engaged(d) {
  if (d.opted_out_at || d.bounced_at || d.left_company_at || d.reply_from === 'auto') return false;
  if (d.reply_class != null) return ENGAGED.has(d.reply_class);
  return !d.away_until;
}

/** The wins in the context and his held meetings, and the lift they give a candidate. Pure. */
export function wins({ context, meetings = null, at }) {
  const now = Date.parse(at), from = now - WIN_DAYS * DAY;
  const inWindow = v => { const t = Date.parse(v ?? ''); return Number.isFinite(t) && t >= from && t <= now; };
  const points = new Map();
  const add = (key, n) => points.set(key, (points.get(key) ?? 0) + n);
  const counts = { replies: 0, bookings: 0, note_replies: 0, note_bookings: 0, good_meetings: 0 };
  const targets = new Map((Array.isArray(context?.records?.visibility) ? context.records.visibility : []).filter(t => typeof t?.id === 'string').map(t => [t.id.toLowerCase(), t]));
  const seen = new Set();
  for (const d of Array.isArray(context?.records?.drafts) ? context.records.drafts : []) {
    const id = typeof d?.visibility_target_id === 'string' ? d.visibility_target_id.toLowerCase() : null;
    const t = id ? targets.get(id) : null;
    if (!t || seen.has(id)) continue;
    const booked = inWindow(d.booked_at), replied = inWindow(d.replied_at) && engaged(d);
    if (!booked && !replied) continue;
    seen.add(id);
    const n = booked ? POINTS.booking : POINTS.reply;
    booked ? counts.bookings++ : counts.replies++;
    const kind = stageKind(t), topic = showTopic(t);
    if (kind) add(`kind:${kind}`, n);
    if (topic) add(`topic:${topic}`, n);
  }
  // His own notes (the morning lane, his Draft press): an answer or a booked call lifts what the row action was.
  const byProposal = new Map((Array.isArray(context?.feedback) ? context.feedback : []).filter(f => typeof f?.proposal_id === 'string').map(f => [f.proposal_id, f]));
  const noted = new Set();
  for (const d of Array.isArray(context?.records?.drafts) ? context.records.drafts : []) {
    if (!PERSON_JOBS.includes(d?.job) || ownId(d) === null || noted.has(ownId(d))) continue;
    const f = byProposal.get(ownId(d));
    if (!f) continue;
    const booked = inWindow(d.booked_at), replied = inWindow(d.replied_at) && engaged(d);
    if (!booked && !replied) continue;
    noted.add(ownId(d));
    const n = booked ? POINTS.booking : POINTS.reply;
    booked ? counts.note_bookings++ : counts.note_replies++;
    const kind = f.amplifier_kind ?? null, sector = f.features?.sector ?? null, topic = f.features?.topic ?? null;
    if (kind) { add(`kind:${kind}`, n); if (sector) add(`sector:${kind}|${sector}`, n); }
    if (topic) add(`topic:${topic}`, n);
  }
  // A meeting may have multiple earlier approaches. Require its recorded source
  // and never treat a draft alone, or a later action, as what brought it about.
  const good = (Array.isArray(meetings) ? meetings : []).filter(m =>
    m?.good === true && inWindow(m.held_at) && typeof m.contact_id === 'string');
  const drafts = Array.isArray(context?.records?.drafts) ? context.records.drafts : [];
  const actions = (Array.isArray(context?.feedback) ? context.feedback : []).filter(f => f?.carried_out);
  const met = new Set();
  for (const m of good) {
    const s = `contact:${m.contact_id.toLowerCase()}`;
    if (met.has(s)) continue;
    const held = Date.parse(m.held_at);
    const f = actions.find(row => {
      if (typeof row.subject_ref !== 'string' || row.subject_ref.toLowerCase() !== s) return false;
      if (!row.proposal_id || m.origin_ref !== `proposal:${row.proposal_id}`) return false;
      if (row.decided_at != null && !(Date.parse(row.decided_at) <= held)) return false;
      if (row.carried_out !== 'draft') return true;
      return !!row.proposal_id && drafts.some(d => ownId(d) === row.proposal_id && Date.parse(d.sent_at) <= held);
    });
    if (!f) continue;
    met.add(s);
    counts.good_meetings++;
    const kind = f.amplifier_kind ?? null, sector = f.features?.sector ?? null, topic = f.features?.topic ?? null;
    if (kind) { add(`kind:${kind}`, POINTS.good_meeting); if (sector) add(`sector:${kind}|${sector}`, POINTS.good_meeting); }
    if (topic) add(`topic:${topic}`, POINTS.good_meeting);
  }
  const lift = ({ kind = null, sector = null, topic = null } = {}) => {
    const p = (kind ? points.get(`kind:${kind}`) ?? 0 : 0) + (kind && sector ? points.get(`sector:${kind}|${sector}`) ?? 0 : 0) + (topic ? points.get(`topic:${topic}`) ?? 0 : 0);
    return Math.min(LIFT_MAX, 1 + LIFT_STEP * p);
  };
  return { lift, counts, any: points.size > 0 };
}

/** One activity line on what is lifting the rank, counts only, never a name. Pure. */
export function winsLine(w) {
  const { replies, bookings, note_replies, note_bookings, good_meetings } = w.counts;
  if (!w.any) return `Wins: no reply, booking or good meeting from this engine's work in the last ${WIN_DAYS} days, so nothing is lifted yet; the rank stands on reach, fit and the standards.`;
  return `Wins in the last ${WIN_DAYS} days lift what is like them: ${replies} pitch${replies === 1 ? '' : 'es'} answered, ${bookings} booked, ${note_replies} note${note_replies === 1 ? '' : 's'} from his box answered, ${note_bookings} booked, ${good_meetings} good meeting${good_meetings === 1 ? '' : 's'} from a row he carried out. Each lifts its kind, sector and topic, at most ${LIFT_MAX} times; nothing that has not won sinks.`;
}
