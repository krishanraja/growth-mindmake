/**
 * What the engine is waiting on a person for, said once and asked once a
 * London week (fleet sweep, 21 December 2026). Each of these had only a count
 * on an activity line, or a hold with no way out, so the good-meetings number
 * went unread for six weeks, drafts sat unsent and the full engine cycle
 * stayed locked with nobody asked:
 *
 * - **Taps.** Last London week's held meetings with no good or not good tap:
 *   the `meetings_unanswered` hold and one `gmt-<monday>` ask. The good ones
 *   so far are a floor and are never given as the number.
 * - **The read itself.** Every meeting tapped and still no number, because
 *   Control Center could not vouch for the whole list: `meetings_read_incomplete`
 *   gives its reason and what clears it, a hold only: Control Center asks him
 *   itself who was in a meeting nobody can name.
 * - **Drafts.** A box with drafts waiting and none sent in the last seven
 *   days, once it has been drafted into for that long: the `drafts_unsent`
 *   hold and one `gmb-<monday>` ask. The engine sends and bins nothing.
 * - **Canon.** The reviewed canon the full engine cycle and the snapshot route
 *   rest on is past its days: the hold says since when, who reviews, which
 *   file, and what it unlocks, and one `gmv-<monday>` ask puts it on his list.
 *   The review stays his: nothing here moves its date or its limit.
 *
 * His list shows one ask of this engine at a time: a check-in, then a plan,
 * then the rows' sends, then a call with no stage (Control Center's
 * oneTurnEach). So a wait is never posted behind another ask, where he would
 * not see it (22 December 2026): `placeWaits` says every one of them in the
 * words of the check-in or the plan in the same report, and when there is
 * none it posts the first as a plan, with the others in its words.
 *
 * Each hold stands until the thing itself is done. Each ask expires with its
 * London week and is not posted again that week once he has answered it; the
 * canon ask is not posted again while any answer to it is in the decisions
 * read (30 days). Counts only, never a name, an address or a word of a draft.
 * Every ask is a `strategy` plan for his answer, never an authority to act. Pure.
 */
import { boxOf } from './sends.mjs';

export const TAPS_PREFIX = 'gmt-';
export const DRAFTS_PREFIX = 'gmb-';
export const CANON_PREFIX = 'gmv-';
export const WAIT_PREFIXES = Object.freeze([TAPS_PREFIX, DRAFTS_PREFIX, CANON_PREFIX]);
/** Days with nothing sent from a box that holds drafts before the engine asks. */
export const IDLE_DAYS = 7;
/** How far back a draft shows the box was being drafted into. */
const LOOK_BACK_DAYS = 30;
const DAY = 86400000;
/** The most a proposal's `why` holds, by Control Center's schema. */
const WHY_MAX = 1000;
const CLOSED = ['sent_at', 'replied_at', 'booked_at', 'bounced_at', 'opted_out_at', 'binned_at'];
const time = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null;
const s = n => n === 1 ? '' : 's';
const decided = (decisions, match) => (Array.isArray(decisions) ? decisions : []).some(d => typeof d?.proposal_id === 'string' && match(d.proposal_id));
const ask = ({ id, title, why, payload, event, reference, expiresAt }) => ({
  proposal_id: id, title: title.slice(0, 160), why: why.slice(0, WHY_MAX), kind: 'advice', wall: 'strategy', stage: 'plan', parent_proposal_id: null, objective_key: 'good_meetings',
  exact_payload: JSON.stringify(payload, null, 2), close_condition: { event, reference }, expires_at: expiresAt
});

/** Last week's held meetings with no tap yet: { hold, proposal, remind }, or null when every one is answered. `count` is countGood's. */
export function tapsWait({ count, lastWeekOf, weekOf, expiresAt, decisions = [] }) {
  if (!count || !(count.unanswered > 0)) return null;
  const { unanswered: open, held, total } = count;
  const meetings = `${open} of the ${held} meeting${s(held)} held in the week of ${lastWeekOf}`;
  const id = `${TAPS_PREFIX}${weekOf}`;
  return {
    hold: { reason: 'meetings_unanswered', detail: `${meetings} ${open === 1 ? 'has' : 'have'} no good or not good tap yet, so good meetings a week cannot be read: the ${total} good so far is a floor and is not given as the number. What clears it: Krish's tap on each of them, on his Control Center list.` },
    proposal: decided(decisions, x => x === id) ? null : ask({
      id, expiresAt,
      title: `Tap good or not good on ${open} meeting${s(open)} from the week of ${lastWeekOf}`,
      why: `The North Star number cannot be read until you do. ${meetings} ${open === 1 ? 'is' : 'are'} still waiting for your tap, on ${open === 1 ? 'its' : 'their'} own card${s(open)} on this list. Clear this once they are tapped; Purge drops the reminder for this week. This ask counts nothing by itself: only your taps make the number.`,
      payload: { week_of: lastWeekOf, held, not_tapped: open, good_so_far: total, good_so_far_is: 'a floor, not the number' },
      event: 'held_meetings_answered', reference: `week:${lastWeekOf}`
    }),
    remind: `${open} meeting${s(open)} from the week of ${lastWeekOf} still ${open === 1 ? 'needs' : 'need'} your good or not good tap, on ${open === 1 ? 'its' : 'their'} own card${s(open)} on this list.`
  };
}

/** What clears each reason Control Center gives for a list of held meetings it cannot vouch for (its api/_meetings.ts, meetingsCoverage). */
const READ_CLEARS = {
  meetings_before_close: 'the next regular read captured after the London week ended',
  meetings_window_short: 'a complete receipt covering that original London week, including meetings outside the latest 28 days',
  meetings_conflict: 'a fresh read with one consistent verdict, held time, person and source per meeting',
  meetings_row_mismatch: 'a fresh read whose meeting count agrees with its coverage',
  meetings_not_all_kept: 'someone in a held meeting is not on record there. The next calendar read files anyone it can name; a guest it cannot name needs their name on the meeting in his calendar',
  meetings_waiting_same_person: "his answer to the \"same person?\" question on his Control Center list",
  calendar_partly_read: 'one of his calendars did not answer. It clears at the next full read, or once that calendar is connected again'
};
/** What clears a week whose one gap is a meeting nobody can name (1.61.0): Control Center asks him itself. */
const UNNAMED_CLEARS = 'his answer to "Say who was in your meeting" on his Control Center list, or Not business there; it asks about one meeting at a time';
const CODE = /^[a-z][a-z0-9_]{0,63}$/;

/** Control Center's own reason for an incomplete list of held meetings, as a code safe to print, or the plain fact. */
export function readReason(reason) {
  return typeof reason === 'string' && CODE.test(reason) && reason !== 'incomplete' ? reason : 'meetings_read_incomplete';
}

/** The hold when the held meetings came back but not all of them, or null when the list is whole. `read` is readMeetings', for the week counted (readFor). */
export function readWait(read) {
  if (read?.state !== 'served' || read.complete || read.dropped) return null;
  const why = readReason(read.reason);
  return { reason: 'meetings_read_incomplete', detail: `Control Center could not vouch for every meeting he held (${why.replace(/_/g, ' ')}), so good meetings a week is not given, however many he has tapped. What clears it: ${read.unnamed?.length ? UNNAMED_CLEARS : READ_CLEARS[why] ?? 'the reason it gives, in Control Center'}.` };
}

/**
 * The boxes with drafts waiting and none sent in the last seven days, where a
 * draft made seven to thirty days ago shows a full week has gone by (Control
 * Center replaces a stale draft with a new one, so a waiting draft's own age
 * alone would hide it). Null when the drafts record is not served: unknown is
 * never read as idle. Pure.
 */
export function idleBoxes(drafts, at) {
  const now = time(at);
  if (!Array.isArray(drafts) || now === null) return null;
  const boxes = { krish: { waiting: 0, sent: 0, before: false }, jonny: { waiting: 0, sent: 0, before: false } };
  for (const d of drafts) {
    if (!d || typeof d !== 'object') continue;
    const box = boxes[boxOf(d)], sent = time(d.sent_at), made = time(d.created_at);
    if (!CLOSED.some(k => d[k] != null)) box.waiting += 1;
    if (sent !== null && sent <= now && now - sent < IDLE_DAYS * DAY) box.sent += 1;
    if (made !== null && now - made >= IDLE_DAYS * DAY && now - made <= LOOK_BACK_DAYS * DAY) box.before = true;
  }
  return Object.entries(boxes).filter(([, b]) => b.waiting > 0 && b.sent === 0 && b.before).map(([box, b]) => ({ box, waiting: b.waiting }));
}

const BOX = { krish: { of: 'his own box', yours: 'your own Gmail', who: 'Krish sends or bins them' }, jonny: { of: "Jonny's box", yours: "Jonny's Gmail", who: 'Jonny sends or bins them' } };

/** The one hold and the one weekly ask for idle boxes, or null when none is idle or the record is not served. */
export function draftsWait({ drafts, at, weekOf, expiresAt, decisions = [] }) {
  const idle = idleBoxes(drafts, at);
  if (!idle || !idle.length) return null;
  const total = idle.reduce((n, b) => n + b.waiting, 0);
  const id = `${DRAFTS_PREFIX}${weekOf}`;
  const only = idle.length === 1 ? idle[0].box : null;
  return {
    hold: { reason: 'drafts_unsent', detail: `${idle.map(b => `${b.waiting} draft${s(b.waiting)} waiting in ${BOX[b.box].of}`).join(' and ')}, and none sent from there in the last ${IDLE_DAYS} days, so nothing this engine wrote reached anyone. What clears it: ${idle.map(b => BOX[b.box].who).join('; ')}, oldest first. The engine sends and bins nothing.` },
    proposal: decided(decisions, x => x === id) ? null : ask({
      id, expiresAt,
      title: `${total} draft${s(total)} waiting ${only ? `in ${BOX[only].yours}` : 'in Gmail'} and none sent in ${IDLE_DAYS} days: send or bin the oldest`,
      why: `No draft can lead to a meeting until it is sent: ${idle.map(b => `${BOX[b.box].yours} holds ${b.waiting} unsent`).join(' and ')}. ${only === 'krish' ? 'Open the oldest first and send it or bin it.' : only === 'jonny' ? 'Ask Jonny to open the oldest first and send each one or bin it.' : 'Send or bin the oldest in yours, and ask Jonny to do the same in his.'} Clear this once that is under way; Purge drops the reminder for this week. The engine sends nothing on either answer.`,
      payload: { week_of: weekOf, days_with_none_sent: IDLE_DAYS, waiting: Object.fromEntries(idle.map(b => [b.box, b.waiting])) },
      event: 'waiting_drafts_moved', reference: `drafts:week:${weekOf}`
    }),
    remind: `${idle.map(b => `${b.waiting} draft${s(b.waiting)} in ${BOX[b.box].yours}`).join(' and ')} and none sent in ${IDLE_DAYS} days: ${only === 'krish' ? 'send or bin the oldest first' : only === 'jonny' ? 'ask Jonny to send or bin the oldest first' : 'send or bin the oldest in yours, and ask Jonny to do the same'}.`
  };
}

/** The day the reviewed canon's own limit ran out: its review date plus the policy's days, as a date. */
export function canonLapsedOn({ approvedAt, maxAgeDays }) {
  return new Date(Date.parse(approvedAt) + maxAgeDays * DAY).toISOString().slice(0, 10);
}

const CANON_REVIEW = "Mindmake's current canon read against the copy in contracts/growth.ts, the way docs/OPERATIONS.md sets out under \"Refresh commercial truth\"";

/** The words a hold carries when the canon review has lapsed: since when, who, which file, and what it unlocks. */
export function canonHoldDetail({ approvedAt, maxAgeDays }) {
  return `Canon needs a current source review: the last one, on ${approvedAt.slice(0, 10)}, ran out on ${canonLapsedOn({ approvedAt, maxAgeDays })} (${maxAgeDays} days, config/policy.json). What clears it: Krish's review of ${CANON_REVIEW}. Only then does its approved_at move, here and in Control Center's copy of the same contract. It unlocks the full engine cycle and the snapshot route; the rows, pitches and invites read the live canon and run without it.`;
}

/** The canon review as a wait: { proposal, remind }, or null while an answer to it is on record. Its hold is the caller's. */
export function canonWait(review) {
  const proposal = canonAsk(review);
  return proposal && { proposal, remind: `The full engine cycle has been locked since ${canonLapsedOn(review)}: it opens on your review of Mindmake's canon against contracts/growth.ts, which gets its own ask after this one.` };
}

/** The one strategy ask for the canon review, or null while an answer to it is on record. */
export function canonAsk({ approvedAt, maxAgeDays, weekOf, expiresAt, decisions = [] }) {
  if (decided(decisions, x => x.startsWith(CANON_PREFIX))) return null;
  const since = canonLapsedOn({ approvedAt, maxAgeDays });
  return ask({
    id: `${CANON_PREFIX}${weekOf}`, expiresAt,
    title: `The full engine cycle has been locked since ${since}: review Mindmake's canon to open it`,
    why: `It rests on a copy of Mindmake's offer words you last reviewed on ${approvedAt.slice(0, 10)}, good for ${maxAgeDays} days. The review is ${CANON_REVIEW}. Clear means you have reviewed it and a session may bring that copy up to date and record your review; Purge leaves the cycle locked. Either answer sends and spends nothing, and the rest of the engine runs as it does today.`,
    payload: { file: 'contracts/growth.ts', reviewed_on: approvedAt.slice(0, 10), good_for_days: maxAgeDays, locked_since: since, unlocks: ['the full engine cycle', 'the snapshot route'] },
    event: 'canon_reviewed', reference: `canon:reviewed:${approvedAt.slice(0, 10)}`
  });
}

/** What the words of another ask say before the waits it carries. */
const CARRIED = 'Also waiting on you, and not answered by this Clear:';
/** Whether his list shows this ask before any with no stage: a check-in or a plan behind the strategy wall. */
const carries = p => p?.wall === 'strategy' && (p.stage === 'check_in' || p.stage === 'plan');

/** `why` with the waits added, each whole or left out; the count of those that fitted. Pure. */
export function whyWith(why, reminders) {
  let text = `${why} ${CARRIED}`, carried = 0;
  for (const r of reminders) if (text.length + 1 + r.length <= WHY_MAX) { text += ` ${r}`; carried += 1; }
  return { why: carried ? text : why, carried };
}

/**
 * Where the week's waits go, so he sees each one: in the words of every
 * check-in and plan this report carries (his list shows one of them at a
 * time), or, with none, the first wait as its own plan with the others in its
 * words. The reminder is added after an ask's digest is taken and is no part
 * of what he approves: the digest binds the ask itself, so a count that moves
 * from one run to the next never unsigns a spec or asks him twice. A wait he
 * answered this week, whose proposal is null, is not said again. Pure:
 * { proposals, line, outcome }.
 */
export function placeWaits({ proposals, waits, finish = p => p }) {
  const open = waits.filter(w => w?.proposal), reminders = open.map(w => w.remind);
  if (!open.length) return { proposals, line: null, outcome: null };
  const n = `${open.length} thing${s(open.length)} waiting on a person`;
  if (proposals.some(carries)) {
    let least = open.length;
    const out = proposals.map(p => { if (!carries(p)) return p; const w = whyWith(p.why, reminders); least = Math.min(least, w.carried); return { ...p, why: w.why }; });
    return { proposals: out, line: `${n}: ${least} said in the words of the plan or check-in on his list, because his list shows one ask of this engine at a time.`, outcome: { open: open.length, carried: least, asked: 0 } };
  }
  const first = finish(open[0].proposal), w = whyWith(first.why, reminders.slice(1));
  return { proposals: [{ ...first, why: w.why }, ...proposals], line: `${n}: the first is on his list as its own ask${open.length > 1 ? `, with ${w.carried} more in its words` : ''}.`, outcome: { open: open.length, carried: w.carried, asked: 1 } };
}
