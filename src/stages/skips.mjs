import { skippedPeople, MOVED_ON } from './rows.mjs';

/**
 * Who Krish skipped on his phone (protocol 1.64.0, `features.skips`; Ruling,
 * Krish, 2026-12-28).
 *
 * Skip means "not now": the person is away until the day in `skipped_until`
 * on their drafts, then comes back. Until that day this engine
 *   - keeps the message he skipped: the exact proposal it sent before, read
 *     back from its own earlier reports, goes out again unchanged but for an
 *     `expires_at` at least two days after they come back;
 *   - proposes nothing else to that person, on any row and from either box;
 *   - learns nothing from it: a skip is never a No.
 * From that day on the person is read as somebody new.
 *
 * Where Control Center does not say it serves skips, the field means nothing
 * and is dropped here, so no stage can act on it. Where it says the skips
 * could not be read this run, nobody can tell who was skipped, so nothing is
 * changed for anyone he may have skipped: everyone who has a draft on record.
 */

const list = v => (Array.isArray(v) ? v : []);
const lc = v => (typeof v === 'string' && v ? v.toLowerCase() : null);
const unsent = d => !MOVED_ON.some(k => d?.[k] != null);
/** The day after another, YYYY-MM-DD. Pure. */
const plusDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Whether Control Center says it serves skips. Pure. */
export const takesSkips = capabilities => capabilities?.features?.skips === true;

/**
 * The context as the stages may read it: `skipped_until` kept only where it
 * means something. Where the skips could not be read, everyone with a draft on
 * record is away for today. Returns `{ context, unread }`. Pure.
 */
export function withSkips(context, { capabilities, today }) {
  const drafts = context?.records?.drafts;
  if (!Array.isArray(drafts)) return { context, unread: false };
  const over = rows => ({ ...context, records: { ...context.records, drafts: rows } });
  if (!takesSkips(capabilities)) return { context: drafts.some(d => d && 'skipped_until' in d) ? over(drafts.map(({ skipped_until, ...d }) => d)) : context, unread: false };
  const line = list(context.coverage).find(c => c?.source === 'skips');
  if (!line || line.available !== false) return { context, unread: false };
  return { context: over(drafts.map(d => ({ ...d, skipped_until: plusDays(today, 1) }))), unread: true };
}

/** Everyone a proposal would write to, as contact ids: its subject, and the recipient its exact payload names. Pure. */
export function writesTo(p) {
  const out = new Set();
  const subject = /^contact:(.+)$/.exec(String(p?.subject_ref ?? ''))?.[1];
  if (subject) out.add(subject.toLowerCase());
  let a = null;
  try { a = JSON.parse(p?.exact_payload ?? 'null'); } catch { a = null; }
  for (const id of [a?.recipient_contact_id, a?.first_action?.recipient_contact_id]) if (lc(id)) out.add(lc(id));
  return out;
}

/** The last look before a report: every proposal that would write to somebody who is away. Pure. */
export function awayHeld(proposals, away) {
  return new Set(list(proposals).filter(p => ['send', 'strategy'].includes(p?.wall) && [...writesTo(p)].some(id => away.has(id))).map(p => p.proposal_id));
}

/**
 * The messages to keep: for each person away, the proposal behind each unsent
 * draft, by this engine's own id, and the day they come back. The draft names
 * Control Center's id (a UUID); its row in `feedback` gives the engine's. Only
 * one still pending is kept: an answer of his stands. Pure.
 */
export function toKeep(context, at) {
  const away = skippedPeople(context?.records?.drafts, at), rows = new Map(list(context?.feedback).filter(f => typeof f?.id === 'string').map(f => [f.id, f])), out = new Map();
  for (const d of list(context?.records?.drafts)) {
    const until = away.get(lc(d?.contact_id)), f = rows.get(d?.proposal_id);
    if (until && unsent(d) && f?.state === 'pending' && typeof f.proposal_id === 'string') out.set(f.proposal_id, { until, contact: lc(d.contact_id) });
  }
  return out;
}

/** One kept proposal: every field as it was sent, but for an expiry no earlier than the end of the second day after they come back. Pure. */
export function kept(proposal, until) {
  const least = `${plusDays(until, 3)}T00:00:00.000Z`;
  return Date.parse(proposal.expires_at ?? '') >= Date.parse(least) ? proposal : { ...proposal, expires_at: least };
}

/** Reports read back at most, newest first: as many as Control Center lists. */
export const REPORTS_BACK = 10;

/**
 * Find the messages to keep in this engine's own earlier reports, newest
 * first. A report counts only when its digest is its own. Reads nothing when
 * nobody is away. Returns `{ proposals, versions, missing }`: `missing` is how
 * many were in none of them, which the report says. Reads only.
 */
export async function keepSkipped({ cc, wanted, capabilities, digest }) {
  const proposals = [], versions = [];
  if (!wanted.size) return { proposals, versions, missing: 0 };
  const left = new Map(wanted);
  if (capabilities?.features?.recent_reports === true && typeof cc?.recentReports === 'function' && typeof cc?.readReport === 'function') {
    let listed = [];
    try { listed = list(await cc.recentReports(REPORTS_BACK)); } catch { listed = []; }
    for (const { run_id } of [...listed].sort((a, b) => (Date.parse(b?.accepted_at ?? '') || 0) - (Date.parse(a?.accepted_at ?? '') || 0))) {
      if (!left.size) break;
      let stored = null;
      try { stored = await cc.readReport(run_id); } catch { continue; }
      const report = stored?.report;
      if (!report || !list(capabilities.schema_versions).includes(report.schema_version) || report.payload_sha256 !== stored.payload_sha256 || digest(report) !== stored.payload_sha256) continue;
      for (const p of list(report.proposals)) {
        const w = left.get(p?.proposal_id);
        if (!w || p.wall !== 'send' || !writesTo(p).has(w.contact)) continue;
        proposals.push(kept(p, w.until));
        versions.push(report.schema_version);
        left.delete(p.proposal_id);
      }
    }
  }
  return { proposals, versions, missing: left.size };
}

const people = n => `${n} ${n === 1 ? 'person' : 'people'}`;
/** The report's line about skips, or null when nobody is away: counts only, never a name or a day. Pure. */
export function skipsLine({ away, kept: n, unread }) {
  if (unread) return `Control Center could not read whom Krish skipped on his phone, so nothing was changed for the ${people(away)} he already has a message to.`;
  if (!away) return null;
  return `Krish skipped ${people(away)} on his phone for now. ${n} message${n === 1 ? ' is' : 's are'} kept until they come back, and nothing else was written to them.`;
}
/** The hold for a message that could not be found again to keep. Pure. */
export const lostHold = n => ({ reason: 'skipped_message_not_found', detail: `${n} message${n === 1 ? '' : 's'} to somebody Krish skipped for now ${n === 1 ? 'was' : 'were'} not in this engine's last ${REPORTS_BACK} reports, so ${n === 1 ? 'it' : 'they'} could not be kept. A new one is written when the person comes back.` });
