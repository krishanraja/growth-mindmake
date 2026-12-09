#!/usr/bin/env node
// Every closeout note must pass the fold that folds it into NOW.md on main.
// The fold is ai-harness's own closeout hook (.claude/hooks/harness-closeout.mjs), so
// this check imports that hook's parser rather than keeping a copy of its rules: a
// note that passes here always folds, and one that would not fails the pull request
// instead of main (main's fold failed from 8 December on notes the parser refused).
// Usage: node scripts/check-now-notes.mjs <path to harness-closeout.mjs>
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const hook = process.argv[2];
if (!hook) { console.error('Give the path to ai-harness .claude/hooks/harness-closeout.mjs.'); process.exit(2); }
const { parseNote } = await import(pathToFileURL(resolve(hook)).href);
if (typeof parseNote !== 'function') { console.error('The closeout hook no longer exports parseNote; update this check.'); process.exit(2); }

let notes = [];
try { notes = readdirSync('now-notes').filter((f) => f.endsWith('.md')).sort(); } catch { notes = []; }
let problems = 0;
for (const name of notes) {
  const path = `now-notes/${name}`;
  for (const p of parseNote(path, readFileSync(path, 'utf8')).problems) { console.error(`::error::${p}`); problems++; }
}
if (problems) { console.error(`${problems} problem(s) in ${notes.length} closeout note(s): each must hold only Status:, Changed:, Next: and one bare North Star check line.`); process.exit(1); }
console.log(`${notes.length} closeout note(s) fold cleanly.`);
