import { ownId } from './own-ids.mjs';
/**
 * What became of the drafts (session of 16 November 2026). The number read 0
 * and nothing in the run showed whether the drafts reached anyone, so each
 * run counts, from the context's `drafts` rows (protocol 1.9.0 and 1.23.0),
 * by box (his own and Jonny's): the drafts sent, replied to and booked in
 * this London week, by their own timestamps, and the drafts still waiting
 * unsent in that box now. Counts only, never a name, an address, an id or a
 * word of a draft: this repository and its logs are public. Pure.
 *
 * Since 26 December 2026 (GET-GOING M1) it also reads the backlog behind the
 * gap line: for each box the drafts waiting, the age of the oldest, the days
 * since the last send and the drafts binned unsent this week. Where Krish has
 * set a box's bound (config/policy.json `limits.draft_backlog_bound`, unset
 * until he does), a run writes no new draft that would take the box past it.
 */

/** The activity line's start, which the golden reports leave out: a supporting reading added on top of the report, holding nothing. */
export const SENDS_LINE = /^Sends this (?:London )?week: /;

const STAGES = ['sent', 'replied', 'booked'];
const CLOSED = ['sent_at', 'replied_at', 'booked_at', 'bounced_at', 'opted_out_at', 'binned_at'];
const real = v => typeof v === 'string' && Number.isFinite(Date.parse(v));

/** The box a draft belongs to: Jonny's, or his own. */
export function boxOf(d) {
  return d?.mailbox === 'jonny' ? 'jonny' : 'krish';
}

/**
 * Counts by box for the week [start, end), two ISO times. Returns null when
 * Control Center serves no drafts record, so an unserved record is never read
 * as zero.
 */
export function sendCounts(drafts, { start, end }) {
  if (!Array.isArray(drafts)) return null;
  const from = Date.parse(start), to = Date.parse(end);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  const blank = () => ({ sent: 0, replied: 0, booked: 0, waiting: 0 });
  const out = { krish: blank(), jonny: blank() };
  for (const d of drafts) {
    if (!d || typeof d !== 'object') continue;
    const box = out[boxOf(d)];
    for (const s of STAGES) {
      const v = d[`${s}_at`];
      if (real(v) && Date.parse(v) >= from && Date.parse(v) < to) box[s] += 1;
    }
    if (!CLOSED.some(k => d[k] != null)) box.waiting += 1;
  }
  return out;
}

const part = (who, c) => `${who} ${c.sent} sent, ${c.replied} replied, ${c.booked} booked, ${c.waiting} waiting unsent`;

/** The one activity line, or a line saying the drafts are not served. */
export function sendsLine(counts) {
  if (!counts) return 'Sends this week: unknown, Control Center does not serve the drafts record to this run.';
  return `Sends this London week: ${part('his box', counts.krish)}; ${part("Jonny's box", counts.jonny)}.`;
}

const DAY = 86400000;
const days = (now, then) => Math.floor((now - then) / DAY);

/**
 * What sits in each box now: { waiting, oldest_days, oldest_floor, last_sent_days, binned }. A draft's age comes from its
 * `created_at`; where a waiting draft carries none, the oldest known age is a floor, and with none known it is unknown.
 * `last_sent_days` is null when no send is on record. `binned` counts the drafts binned unsent in the week [start, end),
 * and is null unless Control Center serves mail outcomes (`outcomes`). Null when the drafts record is not served. Pure.
 */
export function backlogOf(drafts, { at, start, end, outcomes = false }) {
  if (Array.isArray(drafts) === false) return null;
  const now = Date.parse(at), from = Date.parse(start), to = Date.parse(end);
  if (![now, from, to].every(Number.isFinite)) return null;
  const out = {};
  for (const box of ['krish', 'jonny']) {
    const mine = drafts.filter(d => d && typeof d === 'object' && boxOf(d) === box);
    const open = mine.filter(d => !CLOSED.some(k => d[k] != null));
    const made = open.map(d => d.created_at).filter(v => real(v) && Date.parse(v) <= now).map(v => Date.parse(v));
    const sent = mine.map(d => d.sent_at).filter(v => real(v) && Date.parse(v) <= now).map(v => Date.parse(v));
    const binned = mine.filter(d => d.sent_at == null && real(d.binned_at) && Date.parse(d.binned_at) >= from && Date.parse(d.binned_at) < to);
    out[box] = {
      waiting: open.length,
      oldest_days: made.length ? days(now, Math.min(...made)) : null,
      oldest_floor: made.length > 0 && made.length < open.length,
      last_sent_days: sent.length ? days(now, Math.max(...sent)) : null,
      binned: outcomes ? binned.length : null
    };
  }
  return out;
}

const count = n => `${n} day${n === 1 ? '' : 's'}`;
/** The backlog as the gap line's readings, one a box; none when the record is not served (the sends line says it is unknown). Counts only. */
export function backlogReadings(backlog) {
  if (!backlog) return [];
  return [['his box', backlog.krish], ["Jonny's box", backlog.jonny]].map(([who, b]) => {
    const oldest = !b.waiting ? '' : b.oldest_days === null ? ', oldest of unknown age' : `, oldest ${b.oldest_floor ? 'at least ' : ''}${count(b.oldest_days)}`;
    return `${who} ${b.waiting} waiting${oldest}, ${b.last_sent_days === null ? 'no send on record' : `last send ${count(b.last_sent_days)} ago`}, ${b.binned === null ? 'binned unknown' : `${b.binned} binned unsent this week`}`;
  });
}

/** The box a proposed email lands in, or null when it is not an email this engine drafts. */
function draftBox(p) {
  let a = null;
  try { a = JSON.parse(p?.exact_payload ?? 'null'); } catch { return null; }
  return a && typeof a === 'object' && a.version === 2 && a.channel === 'email' ? boxOf(a) : null;
}

/**
 * The emails a box over its bound may not take: { held: Set of proposal ids, holds }. A box with no bound set holds nothing.
 * A bound counts the drafts waiting now; new ones fill what room is left, in the order given, and the rest are held. A draft
 * already waiting that is written again under its own id is not new, so it always passes. With a bound set and the record not
 * served, how many wait is unknown, so no new draft is written for that box. Pure.
 */
export function backlogStop({ proposals, drafts, bounds }) {
  const held = new Set(), holds = [];
  for (const box of ['krish', 'jonny']) {
    const bound = bounds?.[box];
    if (!Number.isInteger(bound) || bound < 0) continue;
    const waiting = Array.isArray(drafts) ? drafts.filter(d => d && typeof d === 'object' && boxOf(d) === box && !CLOSED.some(k => d[k] != null)) : null;
    const again = new Set((waiting ?? []).map(ownId).filter(Boolean));
    let room = waiting ? Math.max(0, bound - waiting.length) : 0, stopped = 0;
    for (const p of proposals) {
      if (draftBox(p) !== box || again.has(p.proposal_id)) continue;
      if (room > 0) { room -= 1; continue; }
      held.add(p.proposal_id); stopped += 1;
    }
    if (!stopped) continue;
    const of = box === 'jonny' ? "Jonny's box" : 'his own box', emails = `${stopped} new email${stopped === 1 ? '' : 's'} for ${of} held`;
    holds.push(waiting
      ? { reason: 'backlog_over_bound', detail: `${emails}: ${waiting.length} draft${waiting.length === 1 ? '' : 's'} already wait there unsent, against the ${bound} Krish set. What clears it: sending or binning the oldest.` }
      : { reason: 'backlog_unread', detail: `${emails}: he set a limit of ${bound} waiting drafts, and Control Center did not serve the drafts record this run, so how many wait is unknown.` });
  }
  return { held, holds };
}
