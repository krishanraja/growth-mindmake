import test from 'node:test';
import assert from 'node:assert/strict';
import { engineClient } from '../../src/control-center.mjs';
import { runDispatch } from '../../src/dispatch.mjs';
import { directiveFixture, startProtocolService } from '../support/engine-protocol-service.mjs';
import { capsReport } from '../support/caps-scenario.mjs';
import { parseCanon, blobSha, parseRecord } from '../../src/stages/canon.mjs';
import { POLICY } from '../helpers.mjs';

// Old approvals are present even when the activation switch says stop.
// A local service is the only transport. Every action is a counted stub.
async function fixture(t, state) {
  const service = await startProtocolService({ recorded: false });
  t.after(() => service.close());
  const client = engineClient(service.origin, service.token, { fetcher: service.fetcher });
  const calls = [];
  const stub = (name, value) => async () => { calls.push(name); return value; };
  const cc = {
    ...client,
    capabilities: async () => {
      if (state === 'outage') throw new Error('unavailable');
      const caps = await client.capabilities();
      return { ...caps, activation: { ...caps.activation, state }, features: { exact_actions: true } };
    },
    decisions: stub('decisions', [
      { proposal_id: 'gmc-example', decision: 'approved', stage: 'plan' },
      { proposal_id: 'gma-example', decision: 'approved', stage: 'go_live' }
    ]),
    prepareAction: stub('prepare', {}), actionReceipt: stub('receipt', null),
    executeAction: stub('execute', {}), reconcileAction: stub('reconcile', {}),
    research: stub('research', {}), divergent: stub('divergent', {})
  };
  let attempt = 0;
  const run = (kind = 'synthetic-stop', githubActor) => runDispatch({ cc, source: stub('source', {}), policy: POLICY, registry: {},
    mode: 'live', kind, githubActor, attemptId: 'gma-stop-test-' + ++attempt, clock: () => '2026-12-22T11:00:00Z' });
  return { calls, service, run };
}

test('a held dispatcher journals one hold and reads it back without work or proposals', async t => {
  const { calls, service, run } = await fixture(t, 'held');
  const result = await run();
  assert.deepEqual(calls, []);
  assert.equal(result.report.read_back, true);
  assert.equal(result.report.status, 'held');
  assert.deepEqual(result.report.holds, ['engine_held']);
  const { report } = service.reports.get(result.run_id);
  assert.deepEqual([report.proposals, report.objectives, report.events], [[], [], []]);
  assert.equal((await run()).report.replayed, true);
  assert.deepEqual(calls, []);
  assert.equal(service.requests.filter(r => r.method === 'POST' && r.route === 'reports').length, 1);
});

test('paused, inactive, unknown or unreadable activation cannot start a live cycle', async t => {
  for (const state of ['paused', 'inactive', 'future', undefined, 'outage']) {
    const { calls, service, run } = await fixture(t, state);
    const result = await run();
    assert.deepEqual(calls, []);
    assert.equal(result.status, 'failed');
    assert.equal(result.error_code, state === 'inactive' ? 'engine_inactive' : state === 'paused' ? 'engine_paused' : 'activation_unconfirmed');
    assert.equal(service.reports.size, 0);
    assert.equal(result.journaled, true);
  }
});

test('the same simulated approvals exercise the executor only with active capabilities', async t => {
  for (const [kind, actor] of [['dispatch-123', 'github-actions[bot]'], ['manual-123', 'operator']]) {
    const { calls, run } = await fixture(t, 'active');
    const result = await run(kind, actor);
    assert.ok(calls.includes('source') && calls.includes('prepare') && calls.includes('execute'));
    assert.equal(result.sends, 0, 'no verified provider receipt');
  }
});

test('a source push and the auto-merge workflow both refresh without touching approvals', async t => {
  for (const [kind, actor] of [['merge-123', 'operator'], ['manual-123', 'github-actions[bot]']]) {
    const { calls, service, run } = await fixture(t, 'active');
    const result = await run(kind, actor);
    assert.ok(calls.includes('source') && calls.includes('decisions'));
    assert.deepEqual(calls.filter(c => !['source', 'decisions'].includes(c)), []);
    assert.equal(result.report.read_back, true);
    const { report } = service.reports.get(result.run_id);
    assert.ok(report.activity.some(a => a.line.startsWith('Source refresh.')));
    assert.equal((await run(kind, actor)).report.replayed, true);
    assert.equal(service.requests.filter(r => r.method === 'POST' && r.route === 'reports').length, 1);
  }
});

test('a refresh can use existing evidence but never buys a missing opening or relaxes its gate', async () => {
  const asked = [];
  const sample = kind => capsReport({
    runDispatch, directiveFixture, parseCanon, blobSha, parseRecord, policy: POLICY,
    features: { research: true }, research: async batch => { asked.push(batch); return []; },
    run: { kind, githubActor: 'github-actions[bot]' }
  });
  const { result, report } = await sample('manual-123');
  assert.equal(asked.length, 0);
  assert.equal(result.report.read_back, true);
  assert.ok(report.activity.some(a => a.line.startsWith('Source refresh.')));
  assert.ok(report.holds.some(h => h.reason.includes('opening')));
  await sample('dispatch-123');
  assert.ok(asked.length > 0, 'the regular run reaches the same research desk');
});
