import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sendCounts, sendsLine, boxOf, backlogOf, backlogReadings, backlogStop } from '../src/stages/sends.mjs';
import { gapLine, gapOf, leadLines, GAP_LINE, BEHIND_LINE } from '../src/stages/intensity.mjs';

// What became of the drafts this week, by box (session of 16 November 2026).
// Synthetic only: no people, ids or words.

const WEEK = { start: '2026-11-16T00:00:00+00:00', end: '2026-11-23T00:00:00+00:00' };

test('an unserved drafts record is unknown, never zero', () => {
  assert.equal(sendCounts(undefined, WEEK), null);
  assert.equal(sendCounts(null, WEEK), null);
  assert.match(sendsLine(null), /unknown/);
});

test('counts each stage in the week by its own timestamp, by box', () => {
  const drafts = [
    { mailbox: 'krish', job: 'morning', sent_at: '2026-11-16T09:00:00Z', replied_at: '2026-11-17T09:00:00Z', booked_at: '2026-11-18T09:00:00Z' },
    { mailbox: 'krish', job: 'morning', sent_at: '2026-11-10T09:00:00Z', replied_at: '2026-11-16T10:00:00Z' },
    { job: 'morning' },
    { mailbox: 'krish', job: 'morning', binned_at: '2026-11-16T09:00:00Z' },
    { mailbox: 'jonny', job: 'booked', sent_at: '2026-11-16T12:00:00Z' },
    { mailbox: 'jonny', job: 'booked' },
    { mailbox: 'jonny', job: 'guests', sent_at: '2026-11-23T00:00:00Z' },
    { mailbox: 'jonny', job: 'booked', sent_at: 'not a time' },
  ];
  const c = sendCounts(drafts, WEEK);
  assert.deepEqual(c.krish, { sent: 1, replied: 2, booked: 1, waiting: 1 });
  assert.deepEqual(c.jonny, { sent: 1, replied: 0, booked: 0, waiting: 1 });
});

test('a draft with no mailbox is his own box', () => {
  assert.equal(boxOf({}), 'krish');
  assert.equal(boxOf({ mailbox: 'jonny' }), 'jonny');
});

test('the line carries counts only', () => {
  const line = sendsLine({ krish: { sent: 3, replied: 1, booked: 0, waiting: 7 }, jonny: { sent: 10, replied: 2, booked: 1, waiting: 0 } });
  assert.equal(line, "Sends this London week: his box 3 sent, 1 replied, 0 booked, 7 waiting unsent; Jonny's box 10 sent, 2 replied, 1 booked, 0 waiting unsent.");
});

test('the golden reports know the line by its start', async () => {
  const { SENDS_LINE } = await import('../src/stages/sends.mjs');
  assert.ok(SENDS_LINE.test(sendsLine(null)));
  assert.ok(SENDS_LINE.test(sendsLine({ krish: { sent: 0, replied: 0, booked: 0, waiting: 0 }, jonny: { sent: 0, replied: 0, booked: 0, waiting: 0 } })));
});

// GET-GOING M1: the backlog behind the gap line, and the stop that waits on his bounds.
const AT = '2026-11-20T09:00:00Z';
const BACKLOG = [
  { mailbox: 'jonny', proposal_id: 'gmp-a', created_at: '2026-11-08T09:00:00Z' },
  { mailbox: 'jonny', proposal_id: 'gmp-b', created_at: '2026-11-18T09:00:00Z' },
  { mailbox: 'jonny', proposal_id: 'gmp-c', created_at: '2026-10-01T09:00:00Z', sent_at: '2026-10-21T09:00:00Z' },
  { mailbox: 'jonny', proposal_id: 'gmp-d', created_at: '2026-10-01T09:00:00Z', sent_at: '2026-10-11T09:00:00Z' },
  { mailbox: 'krish', proposal_id: 'gmw-a', created_at: '2026-11-13T09:00:00Z', binned_at: '2026-11-16T09:00:00Z' },
  { mailbox: 'krish', proposal_id: 'gmw-b', created_at: '2026-11-10T09:00:00Z', binned_at: '2026-11-13T09:00:00Z' },
  { mailbox: 'krish', proposal_id: 'gmw-c', sent_at: '2026-11-19T09:00:00Z', binned_at: '2026-11-19T10:00:00Z' },
];

test('the backlog counts what waits, its age, the last send and what was binned unsent this week, by box', () => {
  assert.deepEqual(backlogOf(BACKLOG, { at: AT, ...WEEK, outcomes: true }), {
    krish: { waiting: 0, oldest_days: null, oldest_floor: false, last_sent_days: 1, binned: 1 },
    jonny: { waiting: 2, oldest_days: 12, oldest_floor: false, last_sent_days: 30, binned: 0 },
  });
  assert.equal(backlogOf(undefined, { at: AT, ...WEEK, outcomes: true }), null, 'an unserved record is unknown');
  assert.equal(backlogOf(BACKLOG, { at: AT, ...WEEK }).krish.binned, null, 'binned is unknown where mail outcomes are not served');
  const some = backlogOf([...BACKLOG, { mailbox: 'jonny' }], { at: AT, ...WEEK, outcomes: true }).jonny;
  assert.deepEqual([some.waiting, some.oldest_days, some.oldest_floor], [3, 12, true], 'a draft with no date makes the oldest a floor');
  assert.equal(backlogOf([{ mailbox: 'jonny' }], { at: AT, ...WEEK }).jonny.oldest_days, null);
});

test('the readings say counts only, and unknown as unknown', () => {
  assert.deepEqual(backlogReadings(backlogOf(BACKLOG, { at: AT, ...WEEK, outcomes: true })), [
    'his box 0 waiting, last send 1 day ago, 1 binned unsent this week',
    "Jonny's box 2 waiting, oldest 12 days, last send 30 days ago, 0 binned unsent this week",
  ]);
  assert.deepEqual(backlogReadings(backlogOf([{ mailbox: 'jonny' }], { at: AT, ...WEEK })), [
    'his box 0 waiting, no send on record, binned unknown', "Jonny's box 1 waiting, oldest of unknown age, no send on record, binned unknown",
  ]);
  assert.deepEqual(backlogReadings(null), []);
});

test('the first line carries the readings whole; one with no room goes to a second line, never cut', () => {
  const gap = gapLine(gapOf({ northStar: { urgency: 5, current: 0 }, thisTarget: 1 }));
  assert.deepEqual(leadLines(gap, []), [gap]);
  assert.deepEqual(leadLines(gap, ['one', 'two']), [`${gap} Behind it: one; two.`]);
  const long = 'x'.repeat(480);
  const lines = leadLines(gap, ['one', long, 'three']);
  assert.deepEqual(lines, [`${gap} Behind it: one.`, `Behind the gap: ${long}; three.`]);
  assert.ok(GAP_LINE.test(lines[0]) && BEHIND_LINE.test(lines[1]));
});

const email = (id, mailbox) => ({ proposal_id: id, exact_payload: JSON.stringify({ version: 2, channel: 'email', mailbox, subject: 's', body: 'b' }) });
const PROPOSED = [email('gmp-a', 'jonny'), email('gmp-x', 'jonny'), email('gmp-y', 'jonny'), email('gmw-x', 'krish'), { proposal_id: 'gmw-w', exact_payload: JSON.stringify({ version: 2, channel: 'whatsapp', body: 'b' }) }, { proposal_id: 'gmi-1', exact_payload: 'words' }];

test('a box past its bound takes no new draft; a redraft, another box and another channel pass', () => {
  assert.deepEqual([...backlogStop({ proposals: PROPOSED, drafts: BACKLOG, bounds: { krish: null, jonny: null } }).held], [], 'no bound set, nothing held');
  const at = backlogStop({ proposals: PROPOSED, drafts: BACKLOG, bounds: { krish: null, jonny: 2 } });
  assert.deepEqual([...at.held], ['gmp-x', 'gmp-y'], 'the waiting draft written again under its own id passes');
  assert.equal(at.holds[0].reason, 'backlog_over_bound');
  assert.deepEqual([...backlogStop({ proposals: PROPOSED, drafts: BACKLOG, bounds: { jonny: 3 } }).held], ['gmp-y'], 'new drafts fill only the room left');
  const unread = backlogStop({ proposals: PROPOSED, drafts: undefined, bounds: { jonny: 5 } });
  assert.deepEqual([[...unread.held], unread.holds[0].reason], [['gmp-a', 'gmp-x', 'gmp-y'], 'backlog_unread'], 'an unread box is never read as empty');
});

test('no bound is set until Krish sets one, and a set one is a whole number', async () => {
  const policy = JSON.parse(await readFile(new URL('../config/policy.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(policy.limits.draft_backlog_bound), ['krish', 'jonny']);
  for (const v of Object.values(policy.limits.draft_backlog_bound)) assert.ok(v === null || (Number.isInteger(v) && v >= 0));
});
