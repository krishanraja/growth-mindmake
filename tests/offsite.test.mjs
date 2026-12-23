import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseCanon, blobSha } from '../src/stages/canon.mjs';
import { offsiteTargets, offsiteRows, offsiteLine, offsiteWords, routeOf, OFFSITE_ROUTES } from '../src/stages/offsite.mjs';
import { CITED_PER_RUN } from '../src/stages/cited.mjs';
import { morningQa, engineVocabulary } from '../src/stages/morning.mjs';
import { MORNING_WORD_FILES } from '../src/dispatch.mjs';

// AEO's off-site places, prepared up to the send (Ruling, Krish, 2026-12-15). Synthetic only: invented hosts, people and kits.
const NOW = '2026-12-15T09:00:00.000Z';
const NORTH_STAR = `# North Star\n\n## Horizon\n\n> By March 2027, Mindmake is the first name a PE or VC backed media leader hears when they ask who can build an AI that knows them.\n\n## What we sell\n\n- **Build your AI brain.** Your taste, standards and judgement, running as a\n  system you own.\n`;
const CANON = `## What the growth engine may say\n\n1. **Start building your AI brain**, at \`https://mindmake.example/?start=1\`. The main ask,\n   for a leader who can decide. Describe it as\n   the site does: answer a few questions, keep the brief, then a free consultation.\n2. **Subscribe to Make Your Mind Up**, at \`https://publication.example\`, free.\n`;
const canon = { ...parseCanon({ northStar: NORTH_STAR, canon: CANON }), files: [{ repo: 'krishanraja/mindmake', path: 'project-documentation/00_NORTH_STAR.md', sha: blobSha(NORTH_STAR) }] };
const FILES = [...canon.files, { repo: 'krishanraja/growth-mindmake', path: 'src/stages/offsite.mjs', sha: 'c'.repeat(40) }];
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const person = (n, domain) => ({ contact_id: id(n), network_tier: '4_owned_network', current_title: 'Editor', current_company: `Example Media ${n}`, mindmake_fit: 70, hook: `Edits the leadership section at Example Media ${n}.`, who: `Robin Sample${n} edits the leadership section at Example Media ${n}.`, contacts: { full_name: `Robin Sample${n}`, status: 'active', company_domain: domain } });
const route = () => ({ email: 'verified', x: false, linkedin: true, instagram: false, whatsapp: false });
const kit = (kit_id, off_site, extra = {}) => ({ kit_id, question: 'how should a media company get its leaders ready for ai', priority: 5, off_site, ...extra });
const standing = (kits, portfolio = []) => ({ product_slug: 'mindmake', kits, portfolio });
const opensOnThem = t => /^\s*(?:hi|hello)[^\n]{0,40}\n+\s*(?:you|your|i\s+saw|congrat)/iu.test(t);

test('older kits (no url, route or why) fall back to host and source_type; newer ones carry their own', () => {
  const old = offsiteTargets(standing([kit('k1', [{ host: 'www.list.example', source_type: 'listicle', engines: ['perplexity'] }, { host: 'dir.example', source_type: 'directory', engines: ['claude'] }, { host: 'vid.example', source_type: 'video', engines: ['grok'] }])]));
  assert.deepEqual(old.map(t => [t.host, t.url, t.page, t.route]), [
    ['list.example', null, 'https://list.example/', 'comparison_inclusion'],
    ['dir.example', null, 'https://dir.example/', 'listing'],
    ['vid.example', null, 'https://vid.example/', 'none'],
  ]);
  assert.match(old[0].why, /^list\.example \(listicle\)/);
  const fresh = offsiteTargets(standing([kit('k2', [{ host: 'list.example', url: 'https://list.example/best-ai-advisers', source_type: 'listicle', engines: ['chatgpt'], route: 'guest_piece', why: 'Cited first by two engines for this question.' }])]));
  assert.deepEqual([fresh[0].url, fresh[0].page, fresh[0].route, fresh[0].why], ['https://list.example/best-ai-advisers', 'https://list.example/best-ai-advisers', 'guest_piece', 'Cited first by two engines for this question.']);
  // A url on another host, a why over 200 characters and an unknown route are each ignored, never trusted.
  const odd = offsiteTargets(standing([kit('k3', [{ host: 'list.example', url: 'https://elsewhere.example/x', source_type: 'directory', engines: [], route: 'spam', why: 'x'.repeat(201) }])]))[0];
  assert.deepEqual([odd.url, odd.route], [null, 'listing']);
  assert.match(odd.why, /^list\.example \(directory\)/);
  assert.ok(OFFSITE_ROUTES.every(r => routeOf({ route: r }) === r));
});

test('a person held at the place, with an address, gets one REACH OUT note in the route words, his own line first', async () => {
  const s = standing([kit('k1', [{ host: 'list.example', url: 'https://www.list.example/best-ai-advisers', source_type: 'listicle', engines: ['perplexity'], route: 'comparison_inclusion', why: 'Cited first for this question.' }])]);
  const context = { network: [person(1, 'list.example')], routes: { [id(1)]: route() } };
  const r = offsiteRows({ standing: s, context, canon, files: FILES, at: NOW });
  assert.equal(r.rows.length, 1);
  const p = r.rows[0].proposal;
  assert.equal(p.row, 'reach_out');
  assert.equal(p.target, id(1));
  assert.equal(p.close_condition.reference, 'reach_out:offsite_comparison_inclusion');
  assert.match(p.why, /route: comparison inclusion\)\. Cited first for this question\./);
  const a = JSON.parse(p.exact_payload);
  assert.equal(a.channel, 'email');
  assert.equal(a.mailbox ?? null, null, 'his own box: the morning lane drafts it for his send');
  assert.match(a.body, /^Hi Robin,\n\nOne question we work on at Mindmake/);
  assert.match(a.body, /your page at https:\/\/www\.list\.example\/best-ai-advisers\./);
  assert.match(a.body, /Would you consider including Mindmake when you next update it\?/);
  assert.ok(!opensOnThem(a.body), 'never opens on the person');
  assert.equal(a.body.includes(String.fromCharCode(8212)), false, 'no em dash');
  // The morning QA traces every fixed word to this engine's own files.
  const texts = await Promise.all(MORNING_WORD_FILES.map(f => readFile(new URL(`../${f}`, import.meta.url), 'utf8')));
  const qa = morningQa([p], { context, vocabulary: engineVocabulary(texts, canon) });
  assert.deepEqual(qa.filter(f => f.held), [], JSON.stringify(qa));
  assert.equal(offsiteLine(r, true), "Off-site targets from AEO's kits: 1 prepared; 1 written as REACH OUT notes for his own box.");
});

test('every route has its own ask, and none sends', () => {
  for (const route of ['comparison_inclusion', 'listing', 'guest_piece', 'correction']) {
    const w = offsiteWords({ question: 'Q about AI', page: 'https://x.example/', host: 'x.example', route }, canon);
    assert.equal(w.lines.length, 3);
    assert.ok(w.lines[2] && !w.lines[2].includes('undefined'), route);
  }
});

test('nobody held there wants the desk free site read; threads, portfolio, mentions and no route are counted', () => {
  const s = standing([
    kit('k1', [
      { host: 'nobody.example.com', source_type: 'directory', engines: ['claude'] },
      { host: 'forum.example', source_type: 'forum', engines: ['grok'] },
      { host: 'named.example', source_type: 'listicle', engines: ['chatgpt'], mention: 'name', mention_ok: true },
      { host: 'video.example', source_type: 'video', engines: ['chatgpt'], route: 'none' },
      { host: 'fix.example', source_type: 'reference', engines: ['chatgpt'], route: 'correction', mention: 'none' },
    ]),
  ], [{ product_slug: 'ctrl', kits: [kit('p1', [{ host: 'other.example', source_type: 'directory', engines: [] }])] }]);
  const r = offsiteRows({ standing: s, context: { network: [], routes: {} }, canon, files: FILES, at: NOW, deskReads: true });
  assert.deepEqual(offsiteRows({ standing: s, context: { network: [], routes: {} }, canon, files: FILES, at: NOW }).company_reads, [], 'no site is wanted where the desk takes no reads');
  assert.equal(r.rows.length, 0);
  assert.deepEqual(r.company_reads.map(w => w.site), ['nobody.example.com']);
  assert.ok(r.company_reads.every(w => w.score < 0), 'last in the round, after every person the rows want read');
  assert.deepEqual([...r.held].sort(), ['offsite_already_mentioned', 'offsite_no_route', 'offsite_nobody_held_there', 'offsite_nothing_to_correct', 'offsite_portfolio', 'offsite_thread_no_lane'].sort());
  const line = offsiteLine(r, true);
  assert.match(line, /^Off-site targets from AEO's kits: 6 prepared; 0 written as REACH OUT notes for his own box, 1 site wanted from the desk's free reads; not written: /);
  assert.equal(/example|Robin|media company/i.test(line), false, 'counts only, never a host, a name or a kit word');
  // A read already on file is not asked again.
  const onFile = [{ request_id: 'company:nobody.example.com:2026-12', kind: 'company_read', query: 'nobody.example.com', status: 'answered', answered_at: '2026-12-10T00:00:00Z' }];
  const again = offsiteRows({ standing: s, context: { network: [], routes: {} }, canon, files: FILES, at: NOW, research: onFile, deskReads: true });
  assert.deepEqual(again.company_reads, []);
  assert.equal(again.counts.read_on_file, 1);
});

test('CITED_PER_RUN is shared: what the cited pages left is the cap, and anyone on another row is skipped', () => {
  const places = Array.from({ length: CITED_PER_RUN + 2 }, (_, i) => ({ host: `site${i}.example`, source_type: 'directory', engines: ['claude'] }));
  const context = { network: places.map((_, i) => person(i + 1, `site${i}.example`)), routes: Object.fromEntries(places.map((_, i) => [id(i + 1), route()])) };
  const r = offsiteRows({ standing: standing([kit('k1', places)]), context, canon, files: FILES, at: NOW });
  assert.equal(r.rows.length, CITED_PER_RUN);
  assert.equal(r.held.filter(h => h === 'offsite_per_run_cap').length, places.length - CITED_PER_RUN);
  const none = offsiteRows({ standing: standing([kit('k1', places)]), context, canon, files: FILES, at: NOW, max: 0 });
  assert.equal(none.rows.length, 0);
  const taken = offsiteRows({ standing: standing([kit('k1', places.slice(0, 1))]), context, canon, files: FILES, at: NOW, taken: new Set([id(1)]) });
  assert.deepEqual(taken.held, ['offsite_nobody_held_there']);
});

test('not served, or no kits, is said plainly', () => {
  assert.equal(offsiteLine(null, false), null);
  assert.equal(offsiteLine(offsiteRows({ standing: null, context: {}, canon, files: FILES, at: NOW }), true), "Off-site targets from AEO's kits: none served this run.");
});

test('a dispatch with the detail served carries one counted off-site line and none of a kit\'s words or hosts', async () => {
  const { runDispatch } = await import('../src/dispatch.mjs');
  const { capsContext } = await import('./support/caps-scenario.mjs');
  const { directiveFixture } = await import('./support/engine-protocol-service.mjs');
  const { canon: c12, AT } = await import('./support/section12.mjs');
  const policy = JSON.parse(await readFile(new URL('../config/policy.json', import.meta.url), 'utf8'));
  const ai = { product_slug: 'mindmake', tracked: true, latest: null, misses: [], moves: [], history: [], request: null,
    kits: [kit('k1', [{ host: 'invented-directory.example.com', source_type: 'directory', engines: ['claude'], route: 'listing', why: 'An invented reason it wins.' }, { host: 'invented-forum.example.com', source_type: 'forum', engines: ['grok'] }])] };
  const reports = [];
  const cc = {
    recordAttempt: async () => {}, directive: async () => directiveFixture({ schema_version: '1.9.0', features: { ai_answers: true, ai_answers_detail: true }, ai_answers: { standing: ai, rule: 'r' } }),
    capabilities: async () => ({ activation: { state: 'active', activated_on: '2026-10-18' }, schema_versions: ['1.6.0', '1.7.0', '1.8.0', '1.9.0'], features: { context: true, rows: true, ai_answers: true, ai_answers_detail: true } }),
    context: async () => ({ ok: true, context: capsContext() }),
    decisions: async () => [], postReport: async rep => { reports.push(rep); return { replayed: false }; }, readReport: async () => reports.at(-1),
  };
  await runDispatch({ cc, source: async () => { throw Error('Retired source must not run'); }, policy, registry: {}, attemptId: 'gma-offsite-kits-1234', clock: () => AT,
    canonReader: async () => c12, wordFiles: async () => [{ repo: 'krishanraja/growth-mindmake', path: 'src/stages/offsite.mjs', sha: 'b'.repeat(40) }], recordReader: async () => null });
  const lines = reports[0].activity.map(a => a.line).filter(l => l.startsWith('Off-site targets'));
  assert.deepEqual(lines, ["Off-site targets from AEO's kits: 2 prepared; 0 written as REACH OUT notes for his own box; not written: nobody held there 1, thread no lane 1."]);
  const sent = JSON.stringify(reports[0]);
  for (const words of ['invented-directory', 'invented-forum', 'An invented reason', 'media company get its leaders']) assert.ok(!sent.includes(words), words);
});
