/**
 * The golden reports (plan Phase 2, accept: "every fixture gives a
 * byte-identical report under the default spec"). Every report a dispatch
 * test posts, in the order its file posts them, is checked against the
 * digest the same fixture gave before the week spec existed. A report's
 * payload_sha256 is the SHA-256 of its whole canonical body, so an equal
 * digest is an equal report, byte for byte.
 *
 * Digests are matched in the order a file posts them, so run whole files:
 * a name filter that skips a posting test fails the count check.
 *
 * The crew's two lines (src/crew/shadow.mjs, plan Phase 3) and the switch's
 * readiness line (src/crew/switch.mjs, plan Phase 5; with its route line,
 * written only once a signed spec enables the new route) are left out of
 * the digest: they are shadow output, added on top of today's report, and
 * leaving them out proves everything else is still byte for byte the report
 * recorded before the week spec. The supporting readings named below are left out
 * the same way, and nothing else ever is.
 *
 * GOLDEN_WRITE=1 records instead of checking. Re-record only in a change
 * that is meant to change what a fixture reports, and say so in its PR.
 * Synthetic fixtures only: the files hold digests and nothing else.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { basename } from 'node:path';
import { payloadDigest } from '../../src/guards.mjs';
import { CREW_LINE } from '../../src/crew/shadow.mjs';
import { SWITCH_LINE } from '../../src/crew/switch.mjs';
import { TRACKING_LINE } from '../../src/stages/tracking.mjs';
import { SENDS_LINE } from '../../src/stages/sends.mjs';
import { GAP_LINE, BEHIND, BEHIND_LINE } from '../../src/stages/intensity.mjs';
import { FORECAST_LINE } from '../../src/stages/forecast.mjs';
import { SENTIMENT_LINE } from '../../src/stages/signals.mjs';
// The protocol copy's line (I-11) depends on the bundle's bytes, not on the fixture, so it is left out too.
const PROTOCOL_LINE = /^Protocol copy: /;
// The tracking check's line (src/stages/tracking.mjs), the sends line (src/stages/sends.mjs, 16 November 2026) and the sentiment counts line (src/stages/signals.mjs, 3 December 2026) are supporting readings added on top of the report: counted, holding nothing, tested in tests/tracking.test.mjs.
const STANDARD_LINE = /^(?:Guest standard|Visibility standard|Room scoring|Pilot machine|Outreach briefs|Ingest gate|Focus playbooks|Suppression|Places and questions), in shadow: |^(?:guestsShadow|visibilityShadow|roomsShadow|pilotsShadow|briefsShadow|qualifyShadow|playsShadow|suppressionShadow|placesShadow): /;

const dir = new URL('../golden/', import.meta.url);
const file = basename(process.argv[1] ?? 'unknown').replace(/\.test\.mjs$/, '');
const path = new URL(`${file}.json`, dir);
const writing = process.env.GOLDEN_WRITE === '1';
const expected = !writing && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
const seen = [], mismatched = [];
// A fixture that stops reporting is a change too: the count must match as well as each digest.
// A mismatch fails the file even where the test that posted it never looks at the report.
if (!writing && expected) process.on('exit', () => {
  if (seen.length !== expected.reports.length) { console.error(`tests/${file}.test.mjs posted ${seen.length} reports; ${expected.reports.length} were recorded before the week spec`); process.exitCode = 1; }
  if (mismatched.length) { console.error(`tests/${file}.test.mjs reports ${mismatched.join(', ')} are not byte-identical to the ones recorded`); process.exitCode = 1; }
});
if (writing) process.on('exit', () => { mkdirSync(dir, { recursive: true }); writeFileSync(path, `${JSON.stringify({ file: `tests/${file}.test.mjs`, reports: seen }, null, 2)}\n`); });

/** A report's digest with the crew's shadow lines and the switch's lines left out: the digest it would have had without them. */
export function withoutCrew(report) {
  if (!report || typeof report !== 'object' || !Array.isArray(report.activity)) return report?.payload_sha256 ?? null;
  const { payload_sha256, ...body } = report;
  // The shadow lines of plan Phase 3 and 5 and section 12 (M3 to M7, M9, M10, M12 and M13) are left out: each is counted, holds nothing, and is tested in its own file.
  const activity = body.activity.filter(a => !CREW_LINE.test(a?.line ?? '') && !SWITCH_LINE.test(a?.line ?? '') && !STANDARD_LINE.test(a?.line ?? '') && !PROTOCOL_LINE.test(a?.line ?? '') && !TRACKING_LINE.test(a?.line ?? '') && !SENDS_LINE.test(a?.line ?? '') && !SENTIMENT_LINE.test(a?.line ?? ''));
  // The forecast (src/stages/forecast.mjs) and the readings behind the gap line (src/stages/intensity.mjs leadLines), both 26 December 2026, are supporting readings too: the gap's own words are still compared.
  const bare = activity.filter(a => !BEHIND_LINE.test(a?.line ?? '') && !FORECAST_LINE.test(a?.line ?? '')).map(a => (GAP_LINE.test(a?.line ?? '') && a.line.includes(BEHIND) ? { ...a, line: a.line.slice(0, a.line.indexOf(BEHIND)) } : a));
  return bare.length === body.activity.length && bare.every((a, i) => a === body.activity[i]) ? payload_sha256 : payloadDigest({ ...body, activity: bare });
}

/** Check (or record) one posted report. Returns it unchanged, so a harness can wrap its push. */
export function golden(report) {
  const i = seen.length;
  const digest = withoutCrew(report);
  seen.push(digest);
  if (writing) return report;
  assert.ok(expected, `tests/golden/${file}.json is missing; record it with GOLDEN_WRITE=1 before changing behaviour`);
  if (digest !== expected.reports[i]) mismatched.push(i + 1);
  assert.equal(digest, expected.reports[i], `tests/${file}.test.mjs report ${i + 1} is not byte-identical to the one recorded before the week spec`);
  return report;
}
