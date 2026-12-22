// Own-pull-requests-only auto-merge (Ruling, Krish, 2026-11-14, decision 1.11).
// Runs the real jq rule .github/workflows/auto-merge.yml runs: only a ready
// pull request of ours, at the commit whose checks passed, merges itself.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const RULE = '.github/scripts/auto-merge-pick.jq'
const SHA = 'a'.repeat(40)
const OWNER = 'krishanraja'
const ours = {
  number: 7, headRefOid: SHA, isDraft: false, isCrossRepository: false,
  author: { login: 'krishanraja' }, headRepositoryOwner: { login: OWNER },
}
const pick = (prs) =>
  execFileSync('jq', ['-r', '--arg', 'sha', SHA, '--arg', 'owner', OWNER, '-f', RULE], { input: JSON.stringify(prs) }).toString().trim()

test('merges our own ready pull request at the green commit', () => {
  assert.equal(pick([ours]), '7')
})
test('merges a pull request the Actions bot opened', () => {
  assert.equal(pick([{ ...ours, author: { login: 'app/github-actions', is_bot: true } }]), '7')
})
test('never merges a fork', () => {
  assert.equal(pick([{ ...ours, isCrossRepository: true }]), '')
  assert.equal(pick([{ ...ours, headRepositoryOwner: { login: 'stranger' } }]), '')
})
test('never merges a stranger, even on our own branch', () => {
  assert.equal(pick([{ ...ours, author: { login: 'stranger' } }]), '')
  assert.equal(pick([{ ...ours, author: null }]), '')
})
test('leaves drafts and other commits alone', () => {
  assert.equal(pick([{ ...ours, isDraft: true }]), '')
  assert.equal(pick([{ ...ours, headRefOid: 'b'.repeat(40) }]), '')
  assert.equal(pick([]), '')
})
test('the workflow waits on this repository\'s own checks and refuses a run from elsewhere', () => {
  const wf = readFileSync('.github/workflows/auto-merge.yml', 'utf8')
  assert.match(wf, /workflows: \["Verify growth engine"\]/)
  assert.match(wf, /REQUIRED: '\["Verify growth engine"\]'\n/)
  assert.match(wf, /workflow_run\.head_repository\.full_name == github\.repository/)
  assert.match(wf, /workflow_run\.event == 'pull_request'/)
  assert.match(wf, /-f \.github\/scripts\/auto-merge-pick\.jq/)
  assert.match(wf, /isCrossRepository,author,headRepositoryOwner,labels/)
})

// A merge made with the Actions token starts no push workflow, so ci.yml's fold job never ran after one and closeout
// notes waited on main (found 2026-11-14). The merge now starts ci.yml on main by workflow_dispatch, and the fold runs on it.
test('a merge starts CI on main, and its fold job runs on that start', () => {
  const wf = readFileSync('.github/workflows/auto-merge.yml', 'utf8')
  assert.match(wf, /\n  actions: write\n/)
  assert.match(wf, /gh pr merge "\$pr"[^\n]*\n[^\n]*\n\s*#[^\n]*\n\s*gh workflow run ci\.yml -R "\$REPO" --ref main/)
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
  assert.match(ci, /\non:\n(?:  [^\n]*\n|    [^\n]*\n)*  workflow_dispatch:\n/)
  const fold = ci.slice(ci.indexOf('\n  fold:\n'))
  assert.match(fold, /\n    if: \(github\.event_name == 'push' \|\| github\.event_name == 'workflow_dispatch'\) && github\.ref == 'refs\/heads\/main'\n/)
  assert.match(fold, /node "\$hook" --fold/)
})

// Nor did a bot merge start the live run a src/ change owes (operate.yml's push trigger), so #151 merged on 18 November
// and no run followed. A merge that changed src/ now starts operate.yml's dry dispatch, which never sends.
test('a merge that changes the engine starts the dry live run, and only then', () => {
  const wf = readFileSync('.github/workflows/auto-merge.yml', 'utf8')
  assert.match(wf, /gh pr view "\$pr" -R "\$REPO" --json files --jq '\[\.files\[\]\.path \| select\(startswith\("src\/"\)\)\] \| length'/)
  assert.match(wf, /if \[ "\$\{engine:-0\}" != "0" \]; then\n\s*gh workflow run operate\.yml -R "\$REPO" --ref main -f mode=dispatch -f commit=false/)
  const operate = readFileSync('.github/workflows/operate.yml', 'utf8')
  assert.match(operate, /inputs\.mode == 'dispatch'/)
  assert.match(operate, /if: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.commit \}\}/, 'a write-enabled dispatch is still refused')
})

// No check on the head commit may be failed or still running, whatever its name (AGENTS.md, "Authority"; Rulings,
// Krish, 2026-11-18, 2026-11-24 and 2026-12-07). Until 22 December 2026 only runs named "Verify growth engine"
// were counted, so a second check could have been red and still merged.
// These run the workflow's own merge step, its real shell and jq, against a stand-in `gh` that records what it is asked.
const WORKFLOW = readFileSync('.github/workflows/auto-merge.yml', 'utf8')
const REQUIRED = JSON.parse(/\n {10}REQUIRED: '(\[[^\n]*\])'\n/.exec(WORKFLOW)[1])
const run = (name, conclusion = 'success', event = 'pull_request', status = 'completed') => ({ name, event, status, conclusion })
const green = () => REQUIRED.map(name => run(name))
function mergeStep(runs, { total = runs.length, labels = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'auto-merge-'))
  try {
    const script = /\n {8}run: \|\n((?: {10}[^\n]*\n|\n)+)/.exec(WORKFLOW)[1].replace(/^ {10}/gm, '')
    writeFileSync(join(dir, 'step.sh'), script)
    writeFileSync(join(dir, 'prs.json'), JSON.stringify([{ ...ours, labels }]))
    writeFileSync(join(dir, 'runs.json'), JSON.stringify({ total_count: total, workflow_runs: runs }))
    writeFileSync(join(dir, 'gh'), `#!/bin/sh
echo "$*" >> "${dir}/calls"
case "$1 $2" in
  "pr list") cat "${dir}/prs.json" ;;
  "pr view") echo 0 ;;
  "api "*) q=.; while [ $# -gt 0 ]; do [ "$1" = --jq ] && q=$2; shift; done; jq -r "$q" "${dir}/runs.json" ;;
esac
`, { mode: 0o755 })
    const said = execFileSync('bash', ['-e', join(dir, 'step.sh')], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GH_TOKEN: 'none', REPO: `${OWNER}/repo`, SHA, BRANCH: 'claude/x', OWNER, REQUIRED: JSON.stringify(REQUIRED) },
    }).toString()
    return { merged: readFileSync(join(dir, 'calls'), 'utf8').includes('pr merge 7 '), said }
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

test('merges when every check on the head commit is finished and green', () => {
  assert.equal(mergeStep(green()).merged, true)
  assert.equal(mergeStep([...green(), run('Another check'), run('A skipped one', 'skipped'), run(REQUIRED[0], 'success', 'push')]).merged, true)
})
test('never merges while any other check on the head commit has failed', () => {
  for (const conclusion of ['failure', 'cancelled', 'timed_out', 'action_required', 'startup_failure', 'stale']) {
    const { merged, said } = mergeStep([...green(), run('Another check', conclusion)])
    assert.equal(merged, false, conclusion)
    assert.ok(said.includes(`Another check (pull_request): ${conclusion}`), said)
  }
})
test('waits while any other check on the head commit is queued or running', () => {
  for (const status of ['queued', 'in_progress', 'waiting', 'pending', 'requested'])
    assert.equal(mergeStep([...green(), run('Another check', null, 'pull_request', status)]).merged, false, status)
})
test('every required check must have run on the pull request itself, and every copy of it must be green', () => {
  assert.equal(mergeStep([]).merged, false)
  for (const name of REQUIRED) {
    const others = green().filter(r => r.name !== name)
    assert.equal(mergeStep(others).merged, false, `${name} missing`)
    assert.equal(mergeStep([...others, run(name, 'success', 'push')]).merged, false, `${name} on the push alone`)
    assert.equal(mergeStep([...others, run(name, 'skipped')]).merged, false, `${name} skipped`)
    assert.equal(mergeStep([...green(), run(name, 'failure', 'push')]).merged, false, `${name} red on the push`)
  }
})
test('holds when there are more runs than it reads', () => {
  assert.equal(mergeStep(green(), { total: 101 }).merged, false)
})
test('leaves a pull request labelled keep for Krish', () => {
  assert.equal(mergeStep(green(), { labels: [{ name: 'keep' }] }).merged, false)
  assert.equal(mergeStep(green(), { labels: [{ name: 'other' }] }).merged, true)
})
test('every workflow that checks a pull request is watched and required, and the merge is pinned to the commit checked', () => {
  const checks = readdirSync('.github/workflows').map(f => readFileSync(join('.github/workflows', f), 'utf8'))
    .filter(text => /\n {2}pull_request:/.test(text)).map(text => /^name: (.+)$/m.exec(text)[1].trim()).sort()
  assert.deepEqual([...REQUIRED].sort(), checks)
  assert.deepEqual(JSON.parse(/\n {4}workflows: (\[[^\n]*\])\n/.exec(WORKFLOW)[1]), REQUIRED)
  assert.match(WORKFLOW, /gh pr merge "\$pr"[^\n]* --match-head-commit "\$SHA"\n/)
})
