import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, cp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyBundle, bundleLine, bundleDigest, BUNDLE_DIR } from '../src/protocol-bundle.mjs';

// Integration I-11: the protocol copy is Control Center's bundle byte for byte, and each run says whether it is current.
test('the copy here is whole, and a changed byte or a wrong digest is caught', async () => {
  const here = verifyBundle();
  assert.equal(here.ok, true, here.failures.join('; '));
  assert.match(here.bundle_sha256, /^[0-9a-f]{64}$/);
  const dir = await mkdtemp(join(tmpdir(), 'bundle-'));
  await cp(BUNDLE_DIR, dir, { recursive: true });
  await writeFile(join(dir, 'engine-report.example.json'), '{}\n');
  assert.deepEqual(verifyBundle(`${dir}/`).failures, ['engine-report.example.json is not the bundle\'s bytes']);
  assert.equal(bundleDigest('1.0.0', { b: 'y', a: 'x' }), bundleDigest('1.0.0', { a: 'x', b: 'y' }), 'files in name order');
});

test('each run says current, behind or unknown, never a hold', () => {
  const local = { ok: true, version: '1.28.0', bundle_sha256: 'a'.repeat(64), failures: [] };
  assert.equal(bundleLine(local, { version: '1.28.0', bundle_sha256: 'a'.repeat(64) }), 'Protocol copy: current (1.28.0).');
  assert.equal(bundleLine(local, { version: '1.29.0', bundle_sha256: 'b'.repeat(64) }), 'Protocol copy: behind 1.29.0 (this repository holds 1.28.0).');
  assert.match(bundleLine(local, undefined), /^Protocol copy: unknown \(Control Center serves no protocol_bundle this run\)/);
  assert.match(bundleLine({ ok: false, failures: ['bundle.json is missing or not JSON'] }, { bundle_sha256: 'a'.repeat(64) }), /^Protocol copy: unknown \(this repository's copy is not whole/);
});

// docs/CONTROL-CENTER-BRIEF.md and docs/GET-GOING.md still said Control Center owed Lane A, the free-brief exclusions and
// more on 22 December 2026, weeks after the protocol copy beside them said each was served. A field the copy serves to this
// engine is never listed as owed.
test('nothing the protocol copy serves is still listed as owed by Control Center', () => {
  const read = name => readFileSync(new URL(`../docs/${name}`, import.meta.url), 'utf8');
  const served = new Set();
  for (const [, names, who] of read('control-center/ENGINE-PROTOCOL.md').matchAll(/^\| ((?:`[a-z_]+`(?:, )?)+) \| \d+\.\d+\.\d+ \| (.*) \|$/gm))
    if (!/^(?:the (?:internal-auditor|ai-observatory)|ghostwriter)\b/.test(who)) for (const [, name] of names.matchAll(/`([a-z_]+)`/g)) served.add(name);
  for (const name of ['lane_a', 'revenue_by_ref', 'brief_takers', 'cold_email']) assert.ok(served.has(name), `${name} is read from the feature table`);
  const brief = read('CONTROL-CENTER-BRIEF.md');
  const from = brief.indexOf('\nStill owed, as of '), to = brief.indexOf('\nServed since it was asked');
  assert.ok(from > 0 && to > from, 'the brief keeps one list of what is owed and one of what is served');
  const waiting = read('GET-GOING.md').split('\n').filter(l => /\bwaiting on Control Center\b/i.test(l));
  const owed = [brief.slice(from, to), ...waiting].join('\n');
  const stale = [...owed.matchAll(/`(?:features|records)\.([a-z_]+)/g)].map(m => m[1]).filter(name => served.has(name));
  assert.deepEqual([...new Set(stale)], []);
});
