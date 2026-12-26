/**
 * Reply to book (docs/GET-GOING.md 1.9 and M4a): Krish's answer to someone
 * who wants the call, with two or three times he is free, in their own
 * working hours where their time zone is known, and the zone always named.
 *
 * Built and switched off. The times are read from `free_times` (protocol
 * 1.34.0), which Control Center serves. Two things it does not serve yet, and
 * nothing here guesses their shape: what kind of reply came in, so a "no
 * thanks" is never answered with times, and an action that answers in the
 * same thread. Until it does, the run only counts, in its printed outcome,
 * whether it could offer times; it writes and proposes no reply.
 */
/** A call's length, the notice a time gives, the fewest and most times one reply offers. */
export const CALL_MINUTES = 30, NOTICE_HOURS = 24, FEWEST = 2, MOST = 3;
/** The recipient's working hours, in their zone; and, when their zone is not known, London hours that suit most of Europe and the Americas. */
export const WORKING = Object.freeze({ from: 9, to: 17 }), UNKNOWN_ZONE = Object.freeze({ zone: 'Europe/London', from: 14, to: 18 });
const MIN = 60000;

/** { state: 'read', windows } from the context, or { state: 'unserved' | 'unread', reason }. A calendar only part read vouches for no window. Pure. */
export function readFreeTimes(context, capabilities) {
  if (capabilities?.features?.free_times !== true) return { state: 'unserved', reason: 'free_times_not_served', windows: [] };
  const cover = (Array.isArray(context?.coverage) ? context.coverage : []).find(c => c?.source === 'free_times'), f = context?.free_times;
  const off = reason => ({ state: 'unread', reason, windows: [] });
  if (!f || f.tz !== 'UTC' || !Array.isArray(f.days)) return off(typeof cover?.reason === 'string' ? cover.reason : 'free_times_unread');
  if (cover?.complete !== true) return off(typeof cover?.reason === 'string' ? cover.reason : 'calendar_not_all_read');
  const windows = f.days.flatMap(d => Array.isArray(d?.windows) ? d.windows : []).map(w => ({ start: Date.parse(w?.start), end: Date.parse(w?.end) })).filter(w => w.end > w.start);
  return { state: 'read', reason: null, windows: windows.sort((a, b) => a.start - b.start) };
}

const zoneOk = z => { try { return typeof z === 'string' && z.includes('/') && !!new Intl.DateTimeFormat('en-GB', { timeZone: z }); } catch { return false; } };
const local = (t, zone) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return { ...p, day_name: `${p.weekday} ${p.day} ${p.month}`, minutes: Number(p.hour) * 60 + Number(p.minute), weekend: p.weekday === 'Saturday' || p.weekday === 'Sunday' };
};

/** The times to offer: on the hour or half hour, one a day, alternating morning and afternoon, on weekdays; [] when fewer than two are free. Pure. */
export function pickTimes({ windows, zone = null, at }) {
  const known = zoneOk(zone), z = known ? zone : UNKNOWN_ZONE.zone, hours = known ? WORKING : UNKNOWN_ZONE, from = Date.parse(at) + NOTICE_HOURS * 60 * MIN;
  const days = new Map();
  for (const w of windows) for (let t = Math.ceil(Math.max(w.start, from) / (30 * MIN)) * 30 * MIN; t + CALL_MINUTES * MIN <= w.end; t += 30 * MIN) {
    const l = local(t, z);
    if (l.weekend || l.minutes % 30 || l.minutes < hours.from * 60 || l.minutes + CALL_MINUTES > hours.to * 60) continue;
    if (!days.has(l.day_name)) days.set(l.day_name, []);
    days.get(l.day_name).push({ start: new Date(t).toISOString(), words: `${l.day_name} at ${l.hour}:${l.minute}`, minutes: l.minutes });
  }
  const middle = (hours.from + hours.to) * 30, out = [];
  for (const slots of days.values()) {
    if (out.length === MOST) break;
    // On the hour first, a different half of the day from the last one where the day allows it.
    const late = out.length % 2 === 1, rank = s => (s.minutes >= middle === late ? 0 : 2) + (s.minutes % 60 ? 1 : 0);
    out.push([...slots].sort((a, b) => rank(a) - rank(b) || a.minutes - b.minutes)[0]);
  }
  return { zone: z, times: out.length < FEWEST ? [] : out.map(({ start, words }) => ({ start, words })) };
}

/** "New York time" for America/New_York. Pure. */
export const zoneName = zone => `${zone.split('/').at(-1).replaceAll('_', ' ')} time`;

/** His reply's words, or null with fewer than two times. Checked on krish-voice's email channel, 26 December 2026. Pure. */
export function replyWords({ first, zone, times }) {
  if (!Array.isArray(times) || times.length < FEWEST || typeof first !== 'string' || !first.trim()) return null;
  return [`Hi ${first.trim()},`, `Happy to talk it through. Would any of these work for you (${zoneName(zone)})?`, times.map(t => t.words).join('\n'), "If none do, send me two that suit you and I'll make one work.", 'Krish'].join('\n\n');
}

/** Whether this run could offer times, for its printed outcome: a count and a code, never a time. Pure. */
export function replyTimesCount({ context, capabilities, at }) {
  const free = readFreeTimes(context, capabilities);
  const times = free.state === 'read' ? pickTimes({ windows: free.windows, at }).times.length : null;
  return { shadow: true, times, reason: free.reason ?? (times ? null : 'too_few_free') };
}
