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
  assert.equal(line(measured(2, 1, 'up'), measured(1, 1, 'level')), 'Money path: 2 brain module sales in the last four finished weeks, up from 1 the four weeks before; 1 retainer running now, the same as 28 days ago. Counts only.');
  assert.ok(MONEY_LINE.test(line(measured(0, 3, 'down'))) && KEPT_LINE.test(line(measured(0, 3, 'down'))));
  assert.match(line(measured(0, 3, 'down')), /0 brain module sales in the last four finished weeks, down from 3/, 'a measured zero is a zero');
});

test('a count that was not measured is not known, never none', () => {
  assert.match(line(missing), /^Money path: brain module sales not known \(source not connected\); retainers not known/);
  assert.match(moneyLine(moneyCounts({ records: {} }, ON)), /not known \(misshapen\)/);
  for (const bad of [measured(-1, 0, 'down'), measured(1.5, 0, 'up'), measured(null, 0, 'down'), measured('2', 1, 'up')]) assert.equal(moneyCounts(served(bad), ON).module_sales.current, null);
  assert.equal(moneyCounts(served(measured(2, null, 'unknown')), ON).module_sales.direction, 'unknown');
});

test('the shape Control Center serves, each count with its own date, is read', () => {
  const live = served({ ...measured(2, 1, 'up'), as_of: '2027-01-11T00:00:00.000Z' }, { ...missing, reason: 'no_record_of_retainers', as_of: null });
  assert.equal(moneyLine(moneyCounts(live, ON)), 'Money path: 2 brain module sales in the last four finished weeks, up from 1 the four weeks before; retainers not known (no record of retainers). Counts only.');
});

test('a record carrying anything beyond the counts is not read, and a direction that disagrees is not repeated', () => {
  assert.equal(moneyCounts(served({ ...measured(2, 1, 'up'), amount: 118 }), ON).module_sales.reason, 'misshapen');
  assert.equal(moneyCounts(served({ ...missing, reason: 'A Person paid 59' }), ON).module_sales.reason, 'not_measured');
  assert.equal(moneyCounts(served(measured(1, 4, 'up')), ON).module_sales.direction, 'down');
});

test('a context that carries the money counts beside its lists is still planned from', async () => {
  const { runDispatch } = await import('../src/dispatch.mjs');
  const { capsContext } = await import('./support/caps-scenario.mjs');
  const { canon, AT } = await import('./support/section12.mjs');
  const { directiveFixture } = await import('./support/engine-protocol-service.mjs');
  const { readFile } = await import('node:fs/promises');
  const policy = JSON.parse(await readFile(new URL('../config/policy.json', import.meta.url), 'utf8'));
  const base = capsContext(), reports = [];
  const cc = { recordAttempt: async () => {}, directive: async () => directiveFixture({ schema_version: '1.9.0' }),
    capabilities: async () => ({ activation: { state: 'active', activated_on: '2026-10-18' }, schema_versions: ['1.6.0', '1.7.0', '1.8.0', '1.9.0'], features: { context: true, rows: true, money_counts: true } }),
    context: async () => ({ ok: true, context: { ...base, records: { ...base.records, ...served(measured(2, 1, 'up')).records } } }),
    decisions: async () => [], postReport: async r => { reports.push(r); return { replayed: false }; }, readReport: async () => reports.at(-1) };
  const out = await runDispatch({ cc, source: async () => { throw Error('Retired source must not run'); }, policy, registry: {}, attemptId: 'gma-money-context-1234', clock: () => AT, canonReader: async () => canon, wordFiles: async () => [], recordReader: async () => null });
  assert.equal(reports[0].holds.some(h => h.reason === 'context_read_unavailable'), false, JSON.stringify(out.report?.read_failures));
  assert.ok(reports[0].activity.some(a => a.line.startsWith('Money path: ')), 'and the counts reach the report');
});
