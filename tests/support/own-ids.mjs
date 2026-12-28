/**
 * A context as Control Center really serves it: a draft names the row its
 * proposal is kept in, a UUID, and `feedback` says which of this engine's own
 * proposals that row holds. Tests write their drafts by this engine's own id,
 * and this turns them into the real shape. Synthetic only.
 */
import { createHash } from 'node:crypto';
import { withOwnIds } from '../../src/stages/own-ids.mjs';

/** The made-up row id Control Center would keep one proposal under. */
export const rowId = own => { const h = createHash('sha256').update(String(own)).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const OWN = /^gm[a-z]{1,2}-/;
/** The raw context: every draft's `proposal_id` a UUID, each with its `feedback` row. */
export function served(context) {
  const c = structuredClone(context), feedback = [...(c.feedback ?? [])];
  for (const f of feedback) {
    if (f?.proposal_id === undefined && OWN.test(f?.id ?? '')) f.proposal_id = f.id;
    if (OWN.test(f?.proposal_id ?? '')) f.id = rowId(f.proposal_id);
  }
  for (const d of c.records?.drafts ?? []) {
    if (!OWN.test(d?.proposal_id ?? '')) continue;
    if (!feedback.some(f => f.proposal_id === d.proposal_id)) feedback.push({ id: rowId(d.proposal_id), proposal_id: d.proposal_id, state: 'pending', carried_out: null, decided_at: null, subject_ref: d.contact_id ? `contact:${d.contact_id}` : null });
    d.proposal_id = rowId(d.proposal_id);
  }
  return { ...c, feedback };
}
/** The same, as the stages read it; `{ jonny: true }` with the switch for Jonny's drafts on. */
export const asRead = (context, options) => withOwnIds(served(context), options);
