import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runDispatch } from '../src/dispatch.mjs';
import { capsContext } from './support/caps-scenario.mjs';
import { directiveFixture, violations } from './support/engine-protocol-service.mjs';
import { canon, AT } from './support/section12.mjs';

// A whole daily run on what the contract copy itself describes, so a change of shape is caught when the copy is made and not by a
// live run (26 December 2026: `records.money_counts` arrived as one object among lists, and the runs read no context). Every value
// is made from the copy in docs/control-center/; nothing here is a real record.
const at = name => new URL(`../docs/control-center/${name}`, import.meta.url);
const schema = JSON.parse(await readFile(at('engine-directive.schema.json'), 'utf8'));
const protocol = await readFile(at('ENGINE-PROTOCOL.md'), 'utf8');

// Invented texts for the patterns the schema uses: the first that fits is taken.
const TEXTS = ['invented', `ki_${'a'.repeat(24)}`, 'https://example.com/invented', 'G-INVENTED0', '1.9.0', '2026-10-27', '00000000-0000-4000-8000-000000000001', 'a'.repeat(7), 'a'.repeat(40), 'a'.repeat(64), `sha256:${'a'.repeat(64)}`];

/** A value the schema allows, with every property it names filled in. */
function sample(s) {
  if (s.$ref) return sample(s.$ref.replace(/^#\//, '').split('/').reduce((o, k) => o[k], schema));
  if ('const' in s) return s.const;
  if (s.enum) return s.enum.find(v => v !== null) ?? null;
  const any = s.anyOf ?? s.oneOf;
  if (any) return sample(any.find(x => x.type !== 'null') ?? any[0]);
  const type = Array.isArray(s.type) ? s.type.find(t => t !== 'null') : s.type ?? (s.properties ? 'object' : 'string');
  if (type === 'object') return { ...Object.fromEntries((s.required ?? []).map(k => [k, 'invented'])), ...Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, sample(v)])) };
  if (type === 'array') return s.items ? Array.from({ length: Math.max(1, s.minItems ?? 0) }, () => sample(s.items)) : [];
  if (type === 'boolean') return true;
  if (type === 'integer' || type === 'number') return Math.max(1, s.minimum ?? 1);
  if (s.format === 'date') return AT.slice(0, 10);
  if (s.format === 'date-time') return AT;
  if (s.format === 'uri') return 'https://example.com/invented';
  if (s.pattern) { const t = TEXTS.find(x => new RegExp(s.pattern).test(x)); assert.ok(t, `a text for the pattern ${s.pattern}`); return t; }
  return 'invented'.padEnd(s.minLength ?? 0, 'x').slice(0, s.maxLength ?? 200);
}

/** The JSON example the protocol gives after the sentence that names it. */
function example(after) {
  const from = protocol.indexOf(after);
  assert.ok(from >= 0, `the protocol still says: ${after}`);
  return JSON.parse(/```json\n([\s\S]*?)```/.exec(protocol.slice(from))[1]);
}

test('a directive with every part the contract describes, and its own money counts, is planned from end to end', async () => {
  const base = directiveFixture({ schema_version: '1.9.0' }).directive, full = sample(schema);
  // The fixture's own values stand where they are the engine's identity; every other part is as the schema describes it.
  const directive = { ...full, ...base, features: { ...full.features, ...base.features }, constraints: { ...full.constraints, ...base.constraints } };
  assert.deepEqual(Object.keys(schema.properties).filter(k => !(k in directive)), [], 'every part is there');
  assert.deepEqual(violations(schema, directive), [], 'and the whole is as the schema allows');
  const context = capsContext(), reports = [];
  context.records = { ...context.records, money_counts: example('`records.money_counts` in `GET context` is:') };
  const policy = JSON.parse(await readFile(new URL('../config/policy.json', import.meta.url), 'utf8'));
  const cc = { recordAttempt: async () => {}, directive: async () => ({ ok: true, directive }),
    capabilities: async () => ({ activation: { state: 'active', activated_on: '2026-10-18' }, schema_versions: ['1.6.0', '1.7.0', '1.8.0', '1.9.0'], features: { context: true, rows: true, money_counts: true } }),
    context: async () => ({ ok: true, context }), decisions: async () => [],
    postReport: async r => { reports.push(r); return { replayed: false }; }, readReport: async () => reports.at(-1) };
  const out = await runDispatch({ cc, source: async () => { throw Error('Retired source must not run'); }, policy, registry: {}, attemptId: 'gma-contract-run-1234', clock: () => AT,
    canonReader: async () => canon, wordFiles: async () => [], recordReader: async () => null });
  assert.equal(out.status, 'succeeded', JSON.stringify(out).slice(0, 600));
  assert.equal(out.report.read_failures, undefined, 'nothing served stops the run from planning');
  const lines = reports[0].activity.map(a => a.line);
  assert.ok(lines.some(l => /^Money path: \d+ brain module sale/.test(l)), 'the counts in the example are read as counts');
  assert.ok(lines.some(l => l.startsWith('mindmake.co')), 'and the site is read');
});
