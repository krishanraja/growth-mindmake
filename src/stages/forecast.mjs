/**
 * The forecast (docs/GET-GOING.md M5): what this week's step on the ladder
 * needs, worked out only from what this engine's own sends have done, by lane
 * and by box. docs/STRATEGY.md's arithmetic is a working assumption; this is
 * the count beside it.
 *
 * A rate is read from sends old enough to have been answered: sent in the
 * last WINDOW_DAYS and at least SETTLE_DAYS ago. It is stated only from
 * SENDS_FLOOR such sends, and the share of held meetings he marked good only
 * from VERDICTS_FLOOR verdicts; under either floor the need is "not measured
 * yet", never an assumed figure. The need is a floor ("at least"): a booked
 * call that never happens is on no record this engine reads.
 *
 * It also says how old the number's own last reading is, from the state line
 * in NOW.md, while last week's count is not settled. Counts only, never a
 * name, an id or a word. Pure: it reads, and changes nothing.
 */
import { boxOf } from './sends.mjs';

export const WINDOW_DAYS = 56;
export const SETTLE_DAYS = 7;
export const SENDS_FLOOR = 20;
export const VERDICTS_FLOOR = 5;
const DAY = 86400000;
/** The start of its activity line, a supporting reading the golden reports leave out. */
export const FORECAST_LINE = /^Forecast: /;

/** Each lane a draft can belong to, by its `job`, in plain words. A show-notes note asks a booked show for a link, so it is no lane. */
const LANES = Object.freeze({ booked: 'pitches', guests: 'guest invites', morning: 'morning drafts', row_press: 'notes he drafted from his list', executor: 'approved emails', lane_a: 'personal asks' });
const time = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null;
const whole = v => Number.isInteger(v) && v >= 0 ? v : null;
const s = n => n === 1 ? '' : 's';
/** The share that made it, or null under the floor: a rate from too few is no rate. */
const rate = (hit, of, floor) => of >= floor ? hit / of : null;

/**
 * { target, slices, sent, replied, booked, last7, booked_rate, good_rate, need, reaches, reason }, or null when the drafts record or
 * the clock is unread. `slices` are the lanes of each box with a settled send. `outcomes` says Control Center serves what
 * became of a draft; without it nothing is counted as unanswered. `verdicts` are his held meetings from a whole read, else
 * null. `reaches` is whether the last seven days' sends, at these rates, reach the step: true, false or null for unknown. Pure.
 */
export function forecast({ drafts, verdicts = null, target, at, outcomes = false }) {
  const now = time(at);
  if (!Array.isArray(drafts) || now === null) return null;
  const by = new Map();
  let last7 = 0;
  for (const d of drafts) {
    const sent = time(d?.sent_at);
    if (sent === null || sent > now || d.job === 'show_notes') continue;
    if (now - sent < SETTLE_DAYS * DAY) last7 += 1;
    if (now - sent < SETTLE_DAYS * DAY || now - sent > WINDOW_DAYS * DAY) continue;
    const box = boxOf(d), lane = LANES[d.job] ?? 'other', key = `${box}:${lane}`;
    const slice = by.get(key) ?? { box, lane, sent: 0, replied: 0, booked: 0 };
    slice.sent += 1;
    // A call that was booked was answered, whether or not the reply itself was seen.
    if (time(d.replied_at) !== null || time(d.booked_at) !== null) slice.replied += 1;
    if (time(d.booked_at) !== null) slice.booked += 1;
    by.set(key, slice);
  }
  const slices = [...by.values()].sort((a, b) => b.sent - a.sent || `${a.box}${a.lane}`.localeCompare(`${b.box}${b.lane}`));
  const sum = k => slices.reduce((n, x) => n + x[k], 0);
  const answered = Array.isArray(verdicts) ? verdicts.filter(m => typeof m?.good === 'boolean') : null;
  const booked_rate = outcomes ? rate(sum('booked'), sum('sent'), SENDS_FLOOR) : null;
  const good_rate = answered ? rate(answered.filter(m => m.good).length, answered.length, VERDICTS_FLOOR) : null;
  const step = whole(target);
  const reason = step === null ? 'step_unread' : !outcomes ? 'outcomes_unserved' : booked_rate === null ? 'sends_under_floor' : answered === null ? 'verdicts_unread' : good_rate === null ? 'verdicts_under_floor' : booked_rate * good_rate === 0 ? 'nothing_came_of_it' : null;
  const known = booked_rate !== null && good_rate !== null && step !== null;
  const need = reason === null ? Math.ceil(step / (booked_rate * good_rate) - 1e-9) : null;
  return { target: step, slices, sent: sum('sent'), replied: sum('replied'), booked: sum('booked'), last7, booked_rate, good_rate, need, reaches: known ? last7 * booked_rate * good_rate >= step - 1e-9 : null, reason };
}

const WHY = {
  step_unread: () => "this week's step could not be read",
  outcomes_unserved: () => 'Control Center does not serve what became of each draft',
  sends_under_floor: f => `a rate needs ${SENDS_FLOOR} sends at least ${SETTLE_DAYS} days old, and there ${f.sent === 1 ? 'is' : 'are'} ${f.sent}`,
  verdicts_unread: () => 'his held meetings were not all read',
  verdicts_under_floor: () => `the share of meetings that turn out good needs ${VERDICTS_FLOOR} verdicts from him`
};

/**
 * The one activity line: the need against this week's step, then each lane's own counts. Counts only, unknown said as unknown.
 * `max` is the room it has (a report line holds 500 characters): lanes are kept whole, largest first, and the rest are counted. Pure.
 */
export function forecastLine(f, max = 500) {
  if (!f) return 'Forecast: unknown, Control Center does not serve the drafts record to this run.';
  const step = f.target === null ? "this week's step" : `this week's step of ${f.target} good meeting${s(f.target)}`;
  const pace = `${f.last7} sent in the last ${SETTLE_DAYS} days`;
  const first = f.reason === 'nothing_came_of_it'
    ? `Forecast: ${f.sent} settled sends have led to no good meeting at the rates seen, so no number of sends is given for ${step}; ${pace}.`
    : f.reason ? `Forecast: what ${step} needs is not measured yet, because ${WHY[f.reason](f)}; ${pace}.`
      : `Forecast: ${step} needs at least ${f.need} send${s(f.need)} at the rates seen; ${pace}, so the present route ${f.reaches ? 'reaches it' : 'does not reach it'}.`;
  const lanes = f.slices.map(x => `${x.box === 'jonny' ? "Jonny's box" : 'his box'}, ${x.lane}: ${x.sent} sent, ${f.reason === 'outcomes_unserved' ? 'outcomes unknown' : `${x.replied} replied, ${x.booked} booked`}`);
  const kept = [];
  for (const x of lanes) { if (`${first} By lane: ${[...kept, x].join('; ')}; and 9 more.`.length > max) break; kept.push(x); }
  const more = lanes.length - kept.length;
  return kept.length ? `${first} By lane: ${kept.join('; ')}${more ? `; and ${more} more` : ''}.` : first;
}

/**
 * How old the number's last measured reading is, as one of the gap line's readings, while last week's count is not settled:
 * from the state line in NOW.md, which Control Center writes. `missing` is the code for why last week's count is missing, null
 * once it is measured. None when it is measured, or when the line holds no reading this run can date. Pure.
 */
export function readingAge({ now = '', today, missing = null }) {
  if (missing === null) return [];
  let state = null;
  try { state = JSON.parse(/<!-- north-star-state (\{.*?\}) -->/.exec(String(now))?.[1] ?? 'null'); } catch { state = null; }
  if (!state) return [];
  const because = `last week's count is missing (${String(missing).replace(/_/g, ' ')})`;
  const day = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? time(v) : null;
  if (state.current === null || day(state.current_as_of) === null) return [`the number has no measured reading on record, and ${because}`];
  const age = day(today) === null ? null : Math.round((day(today) - day(state.current_as_of)) / DAY);
  return age === null || age < 0 ? [] : [`the last measured reading is ${age} day${s(age)} old, because ${because}`];
}
