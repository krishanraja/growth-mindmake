import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moneyCounts, moneyLine, MONEY_LINE } from '../src/stages/moneypath.mjs';
import { KEPT_LINE } from '../src/dispatch.mjs';

// GET-GOING M10, in the shape protocol 1.62.0 gives `records.money_counts`. Synthetic counts only.
const ON = { features: { money_counts: true } };
const measured = (current, previous, direction) => ({ availability: 'measured', reason: null, current, previous, direction });
const missing = { availability: 'missing', reason: 'source_not_connected', current: null, previous: null, direction: 'unknown' };
const served = (module_sales, retainers = missing) => ({ records: { money_counts: { as_of: '2027-01-11T05:10:00Z', module_sales, retainers } } });
const line = (...a) => moneyLine(moneyCounts(served(...a), ON));

test('nothing is read or said until Control Center serves the counts', () => {
  for (const caps of [undefined, {}, { features: {} }, { features: { money_counts: false } }]) assert.equal(moneyCounts(served(measured(2, 1, 'up')), caps), null);
  assert.equal(moneyLine(null), null);
});

test('counts and direction are said in one kept line', () => {
  assert.equal(line(measured(2, 1, 'up'), measured(1, 1, 'level')), 'Money path: 2 brain module sales in the last 28 days, up from 1 the 28 days before; 1 retainer running now, the same as 28 days ago. Counts only.');
  assert.ok(MONEY_LINE.test(line(measured(0, 3, 'down'))) && KEPT_LINE.test(line(measured(0, 3, 'down'))));
  assert.match(line(measured(0, 3, 'down')), /0 brain module sales in the last 28 days, down from 3/, 'a measured zero is a zero');
});

test('a count that was not measured is not known, never none', () => {
  assert.match(line(missing), /^Money path: brain module sales not known \(source not connected\); retainers not known/);
  assert.match(moneyLine(moneyCounts({ records: {} }, ON)), /not known \(misshapen\)/);
  for (const bad of [measured(-1, 0, 'down'), measured(1.5, 0, 'up'), measured(null, 0, 'down'), measured('2', 1, 'up')]) assert.equal(moneyCounts(served(bad), ON).module_sales.current, null);
  assert.equal(moneyCounts(served(measured(2, null, 'unknown')), ON).module_sales.direction, 'unknown');
});

test('a record carrying anything beyond the counts is not read, and a direction that disagrees is not repeated', () => {
  assert.equal(moneyCounts(served({ ...measured(2, 1, 'up'), amount: 118 }), ON).module_sales.reason, 'misshapen');
  assert.equal(moneyCounts(served({ ...missing, reason: 'A Person paid 59' }), ON).module_sales.reason, 'not_measured');
  assert.equal(moneyCounts(served(measured(1, 4, 'up')), ON).module_sales.direction, 'down');
});
