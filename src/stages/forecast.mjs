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
  const read = readingDays({ now, today, missing });
  if (!read) return [];
  const because = `last week's count is missing (${String(missing).replace(/_/g, ' ')})`;
  return [read.days === null ? `the number has no measured reading on record, and ${because}` : `the last measured reading is ${read.days} day${s(read.days)} old, because ${because}`];
}

/** The same reading as { days }, null days when none was ever measured, or null when there is nothing to say or it cannot be dated. Pure. */
export function readingDays({ now = '', today, missing = null }) {
  if (missing === null) return null;
  let state = null;
  try { state = JSON.parse(/<!-- north-star-state (\{.*?\}) -->/.exec(String(now))?.[1] ?? 'null'); } catch { state = null; }
  if (!state) return null;
  const day = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? time(v) : null;
  if (state.current === null || day(state.current_as_of) === null) return { days: null };
  const days = day(today) === null ? null : Math.round((day(today) - day(state.current_as_of)) / DAY);
  return days === null || days < 0 ? null : { days };
}

/** The protocol that carries a forecast on an objective and an old reading as a hold. */
export const FORECAST_VERSION = '1.62.0';
/** How old the number's reading may be before it is held as old: a week to settle, and a week late. */
export const FRESH_DAYS = 14;
/** Whether Control Center takes `feature` ('forecast' or 'reading_stale') and this engine's schema carries it. Pure. */
export function takesForecast(capabilities, schema, feature) {
  return capabilities?.features?.[feature] === true && Array.isArray(capabilities?.schema_versions) && capabilities.schema_versions.includes(FORECAST_VERSION) && !!schema?.properties?.objectives?.items?.properties?.forecast;
}

/**
 * The forecast as the objective carries it (protocol 1.62.0), or null when there is none. `from` and `to` are the first and last
 * day of the week; `happened` is his good meetings so far in it, null while any held one is unrated, because a part count is not
 * the count. A null anywhere makes `reaches` unknown, which Control Center requires. Counts and plain words only. Pure.
 */
export function forecastField({ outlook, count, from, to }) {
  if (!outlook) return null;
  const f = outlook, happened = count && count.unanswered === 0 ? count.total : null, need = f.need;
  const known = f.target !== null && happened !== null && need !== null && f.reaches !== null;
  const basis = f.reason === 'nothing_came_of_it' ? `${f.sent} emails sent long enough ago to have been answered have led to no good meeting at the rates seen, so no number of emails is given.`
    : f.reason ? `What this week needs is not measured yet, because ${WHY[f.reason](f)}.`
      : `Of ${f.sent} emails sent long enough ago to have been answered, ${f.booked} became a booked call, and ${Math.round(f.good_rate * 100)} in 100 of the meetings he rated were good. At those rates ${f.target} good meeting${s(f.target)} need${f.target === 1 ? 's' : ''} at least ${need} emails, and ${f.last7} were sent in the last ${SETTLE_DAYS} days.`;
  return {
    from, to, needed: f.target, happened, reaches: known ? (f.reaches ? 'yes' : 'no') : 'unknown',
    basis: `${basis}${happened === null ? " This week's good meetings are not all rated or read, so what has happened is unknown." : ''}`,
    inputs: [{ measure: `emails sent in the last ${SETTLE_DAYS} days`, needed: need, happened: f.last7 }]
  };
}

/** The hold for an old reading (protocol 1.62.0): past FRESH_DAYS, or never read. Null otherwise. Pure. */
export function staleHold(read, objective_key) {
  if (!read || (read.days !== null && read.days <= FRESH_DAYS)) return null;
  return { reason: 'reading_stale', objective_key, age_days: read.days, detail: read.days === null ? 'The number has never had a measured reading, so this week is steered without one.' : `The number's last measured reading is ${read.days} days old, past the ${FRESH_DAYS} days this engine steers by.` };
}
