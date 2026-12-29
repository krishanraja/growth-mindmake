/**
 * Which of this engine's own proposals a draft was written from.
 *
 * Every proposal has two ids: the one this engine gives it (`gmx-` and 32
 * letters and digits, say) and the one Control Center gives the row it keeps
 * it in, a UUID. A row of `records.drafts` names Control Center's, and so does
 * `follows` in a follow-up. A row of `feedback` has both: `id` is Control
 * Center's and `proposal_id` this engine's own (protocol 1.25.0). `asset_opens`
 * names this engine's own.
 *
 * Until 2026-12-28 the stages looked in `drafts[].proposal_id` for this
 * engine's own prefixes, which a real row never holds, so no cold note, no
 * pitch waiting in Jonny's box and no morning draft was ever found again.
 * The match is made once, here, where the context is read, and every stage
 * asks `ownId`.
 *
 * Drafts in Jonny's box are left out unless `jonny` says otherwise
 * (config/policy.json `jonny_drafts.rewrite_unsent`): with no id of this
 * engine's, a pitch waiting there is never found again, so it is never written
 * again or replaced (Ruling, Krish, 2026-12-28: "leaving Jonny's drafts alone
 * until Jonny agrees").
 *
 * A draft that names a proposal no `feedback` row has is unknown (`unmatched`):
 * never "not ours", and never proof that nothing went wrong. Pure.
 */

const list = v => (Array.isArray(v) ? v : []);
const OWN = /^gm[a-z]{1,2}-/;

/** The context with this engine's own id on each draft, `own_proposal_id`, or null where it is not known, and for a draft in Jonny's box unless `jonny`. Pure. */
export function withOwnIds(context, { jonny = false } = {}) {
  const drafts = context?.records?.drafts;
  if (!Array.isArray(drafts)) return context;
  const own = new Map(list(context.feedback).filter(f => typeof f?.id === 'string' && typeof f.proposal_id === 'string').map(f => [f.id.toLowerCase(), f.proposal_id]));
  const idOf = d => (d.mailbox === 'jonny' && jonny !== true ? null : own.get(String(d.proposal_id ?? '').toLowerCase()) ?? (OWN.test(d.proposal_id ?? '') ? d.proposal_id : null));
  return { ...context, records: { ...context.records, drafts: drafts.map(d => (d && typeof d === 'object' ? { ...d, own_proposal_id: idOf(d) } : d)) } };
}

/** This engine's own id for the proposal a draft was written from, or null. What `withOwnIds` found stands, a null too. Pure. */
export const ownId = d => (d?.own_proposal_id !== undefined ? d.own_proposal_id : typeof d?.proposal_id === 'string' && OWN.test(d.proposal_id) ? d.proposal_id : null);

/** Whether a draft waits in Jonny's box and is not this engine's to touch: the switch is off, or whose it is is not known. Pure. */
export const leftAlone = d => d?.mailbox === 'jonny' && ownId(d) === null;

/** Whether a draft names a proposal, and which one is not known. Pure. */
export const unmatched = d => typeof d?.proposal_id === 'string' && d.proposal_id !== '' && ownId(d) === null;

/**
 * The feedback a follow-up to `draft` is judged by: every row as it is, but
 * the first note's own, which no longer says it was carried out. Sending a
 * note pauses its person for 30 days, and that one pause is not a reason
 * against the note's own follow-up. Every other answer of his still is. Pure.
 */
export const withoutOwnPause = (feedback, draft) => list(feedback).map(f => (f && (f.id === draft?.proposal_id || (ownId(draft) !== null && f.proposal_id === ownId(draft))) ? { ...f, carried_out: null } : f));

/** Evidence that a particular action preceded a meeting. The draft must have
 * reached the same contact, even when multiple approaches used one mailbox. */
export function beforeMeeting(row, contact, held, drafts) {
  if (!row?.carried_out || !row.proposal_id || row.subject_ref?.toLowerCase?.() !== 'contact:' + contact ||
      !Number.isFinite(held) || !(Date.parse(row.decided_at) <= held)) return null;
  let at = Date.parse(row.decided_at), sent = false, booked = false;
  for (const d of drafts) {
    if (ownId(d) !== row.proposal_id || d.contact_id?.toLowerCase?.() !== contact) continue;
    const when = Date.parse(d.sent_at), booking = Date.parse(d.booked_at);
    if (!(when <= held)) continue;
    sent = true;
    at = Math.max(at, when);
    if (booking >= when && booking <= held) booked = true;
  }
  return row.carried_out === 'draft' && !sent ? null : { at, booked };
}
