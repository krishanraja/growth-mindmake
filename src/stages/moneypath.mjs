/**
 * The last two steps of the money path, counts only (docs/GET-GOING.md M10):
 * brain modules sold and retainers running, read from `records.money_counts`
 * in the shape of Control Center's protocol 1.62.0 ("Module sales and
 * retainers, counts only"). Until it serves `features.money_counts` nothing
 * is read and nothing is said. A count it could not measure is unknown, with
 * its reason, never none. No amount, customer, product name or payment id is
 * in the shape, and a record that carries anything else is not read.
 */
/** The start of its activity line, in the private report only. */
export const MONEY_LINE = /^Money path: /;
const DIRECTIONS = Object.freeze(['up', 'down', 'level', 'unknown']);
const FIELDS = ['availability,current,direction,previous,reason', 'as_of,availability,current,direction,previous,reason'];
const count = v => Number.isInteger(v) && v >= 0;
const PLAIN = /^[a-z][a-z0-9_]{0,60}$/;

/** One count: { current, previous, direction }, or { current: null, reason }. Pure. */
function readCount(v) {
  const off = reason => ({ current: null, previous: null, direction: 'unknown', reason });
  if (!v || typeof v !== 'object' || !FIELDS.includes(Object.keys(v).sort().join()) || !DIRECTIONS.includes(v.direction)) return off('misshapen');
  if (v.availability !== 'measured' || !count(v.current)) return off(PLAIN.test(v.reason ?? '') ? v.reason : 'not_measured');
  const previous = count(v.previous) ? v.previous : null;
  // The direction is worked out from the two counts, so a served one that disagrees is not repeated.
  return { current: v.current, previous, direction: previous === null ? 'unknown' : v.current > previous ? 'up' : v.current < previous ? 'down' : 'level', reason: null };
}

/** { as_of, module_sales, retainers }, or null where Control Center does not serve the counts. Pure. */
export function moneyCounts(context, capabilities) {
  if (capabilities?.features?.money_counts !== true) return null;
  const m = context?.records?.money_counts;
  return { as_of: Number.isFinite(Date.parse(m?.as_of)) ? m.as_of : null, module_sales: readCount(m?.module_sales), retainers: readCount(m?.retainers) };
}

const said = (c, one, many, when, before) => c.current === null ? `${many} not known (${c.reason.replaceAll('_', ' ')})`
  : `${c.current} ${c.current === 1 ? one : many} ${when}${c.previous === null ? '' : `, ${c.direction === 'level' ? `the same as ${before}` : `${c.direction} from ${c.previous} ${before}`}`}`;

/** The activity line, or null where nothing is served. Pure. */
export function moneyLine(m) {
  if (!m) return null;
  return `Money path: ${said(m.module_sales, 'brain module sale', 'brain module sales', 'in the last four finished weeks', 'the four weeks before')}; ${said(m.retainers, 'retainer', 'retainers', 'running now', '28 days ago')}. Counts only.`;
}
