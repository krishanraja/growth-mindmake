/**
 * One approval for a day's exact batch (docs/GET-GOING.md M2), in shadow.
 *
 * Krish chose, on 26 December 2026, that one approval of a day's exact batch
 * may release every item in it, each with its own receipt: pitches from
 * Jonny's box and cold emails, and never anyone inside his own network. This
 * file builds that batch and reads its receipts back, in the shape of
 * Control Center's `growth-batch-actions/1` (protocol 1.62.0), but the daily
 * run does neither: it only counts, in its printed outcome, what a batch
 * would hold. It waits on two things: Krish merging the reworded sending
 * rules (AGENTS.md and docs/RULINGS.md still say one approval for each
 * action), and Control Center switching on `features.batch_actions`.
 *
 * - `batchable`: the emails a batch may hold. A podcast or stage pitch from
 *   Jonny's box, or a cold email, and only where Control Center says the
 *   person is outside his network. A person inside it, or one it cannot say
 *   about, is refused, a show's own booking address included. A guest
 *   invite, a show-notes note and every other email keep their own approval.
 * - `dayBatches`: one go-live a box and day carrying each whole email and
 *   its digest, under a plan he approved.
 * - `carryOutBatch`: one call on the approved batch, then a receipt for
 *   every email in it. Only `verified` counts as sent. Control Center reads
 *   each person again as it claims their email, and sends what was never
 *   claimed, so a second call repeats nothing.
 */
import { payloadDigest } from '../guards.mjs';
import { networkLane, networkListed } from './pitches.mjs';
import { isColdProposal } from './cold.mjs';

export const BATCH_PREFIX = 'gmo-';
export const BATCH_SCHEMA = 'growth-batch-actions/1';
/** Each batch's box in the contract: Jonny's pitches leave his box, and a cold email leaves Krish's. */
export const BATCH_BOXES = Object.freeze({ jonny: 'jonny', cold: 'krish' });
/** The contract's bounds: emails in a batch, hours its window may last, characters in its text. */
export const BATCH_MAX = 40, WINDOW_HOURS = 50, TEXT_MAX = 200000;
const PITCHES = Object.freeze(['visibility:pitch', 'events:pitch']);
const STATES = Object.freeze(['waiting', 'held', 'claimed', 'submitted', 'verified', 'unknown']);
const list = v => Array.isArray(v) ? v : [];
const read = text => { try { return JSON.parse(text ?? 'null'); } catch { return null; } };

/** Which batch an email belongs to: 'cold', 'jonny' (a pitch), or null for everything that keeps its own approval. Pure. */
export function boxFor(p) {
  const a = read(p?.exact_payload);
  if (!a || a.version !== 2 || a.channel !== 'email' || p.wall !== 'send' || a.kind) return null;
  if (isColdProposal(p)) return 'cold';
  return a.mailbox === 'jonny' && PITCHES.includes(p.close_condition?.reference) ? 'jonny' : null;
}

/** Whether Control Center says this email's person is outside his network, this run: only a served false counts. Pure. */
export function outsideNetwork(p, { context, networkRoutes = false }) {
  const id = read(p?.exact_payload)?.recipient_contact_id;
  return networkLane(id, { routes: context?.routes, listed: networkListed(context), served: networkRoutes === true }) === 'jonny';
}

/** { jonny, cold, refused }: the emails each batch may hold, and how many were refused for his network. Pure. */
export function batchable({ proposals, context, networkRoutes = false }) {
  const out = { jonny: [], cold: [], refused: 0 };
  for (const p of list(proposals)) {
    const box = boxFor(p);
    if (!box) continue;
    if (outsideNetwork(p, { context, networkRoutes })) out[box].push(p); else out.refused += 1;
  }
  return out;
}

const WHAT = { jonny: ['pitch', 'pitches', "from Jonny's box"], cold: ['cold email', 'cold emails', 'from your box'] };
const trimmed = a => [a.subject, a.body].every(x => typeof x === 'string' && x && x === x.trim());

/**
 * One go-live a box with an email in it, for one day, under `parent`, the plan he approved: none without one. `written` holds the
 * contacts an earlier batch or draft already names, who are left out, as is a second email to one person and one with blank space
 * around its words. An email's `action_id` carries its words' digest, so changed words are a new message he has not said yes to. Pure.
 */
export function dayBatches({ proposals, context, networkRoutes = false, day, notBefore, expiresAt, parent, written = [] }) {
  const length = Date.parse(expiresAt) - Date.parse(notBefore);
  if (typeof parent !== 'string' || !parent || !(length > 0 && length <= WINDOW_HOURS * 3600000)) return [];
  const able = batchable({ proposals, context, networkRoutes }), seen = new Set(list(written).map(x => String(x).toLowerCase()));
  return Object.keys(BATCH_BOXES).flatMap(kind => {
    const batch = { schema: BATCH_SCHEMA, day, mailbox: BATCH_BOXES[kind], not_before: notBefore, expires_at: expiresAt, actions: [] };
    for (const p of able[kind]) {
      const action = read(p.exact_payload), who = action.recipient_contact_id.toLowerCase();
      if (batch.actions.length >= BATCH_MAX || seen.has(who) || !trimmed(action)) continue;
      const payload_sha256 = payloadDigest(action), item = { action_id: `${p.proposal_id}-${payload_sha256.slice(0, 12)}`, payload_sha256, action: { ...action, mailbox: batch.mailbox } };
      if (payloadDigest(item.action) !== payload_sha256 || JSON.stringify({ ...batch, actions: [...batch.actions, item] }, null, 2).length > TEXT_MAX) continue;
      seen.add(who); batch.actions.push(item);
    }
    const n = batch.actions.length, [one, many, from] = WHAT[kind];
    return n ? [{
      proposal_id: `${BATCH_PREFIX}${kind}-${day}`,
      title: `Send ${n} ${n === 1 ? one : many} ${from}: one approval for exactly ${n === 1 ? 'this one' : 'these'}`,
      why: `One Clear sends exactly ${n === 1 ? 'the email' : `the ${n} emails`} written here, each once and each with its own receipt. Nobody in your network is in it. An email whose words change after your yes comes back to you in a new batch. Purge sends none of them.`,
      kind: 'prepared', wall: 'send', stage: 'go_live', parent_proposal_id: parent, channel: 'email', amount_usd: 0, objective_key: 'good_meetings',
      exact_payload: JSON.stringify(batch, null, 2), payload_sha256: payloadDigest(batch), evidence: [],
      close_condition: { event: 'batch_verified', reference: `batch:${kind}:${day}` }, expires_at: expiresAt
    }] : [];
  });
}

/** The batch a proposal holds, or null when its digests, its emails or its shape do not stand. Pure. */
export function readBatch(p) {
  const b = read(p?.exact_payload);
  if (!b || b.schema !== BATCH_SCHEMA || Object.keys(b).sort().join() !== 'actions,day,expires_at,mailbox,not_before,schema' || payloadDigest(b) !== p.payload_sha256) return null;
  const actions = list(b.actions);
  if (!actions.length || actions.length > BATCH_MAX || !Object.values(BATCH_BOXES).includes(b.mailbox)) return null;
  if (actions.some(x => typeof x?.action_id !== 'string' || !x.action || x.action.mailbox !== b.mailbox || payloadDigest(x.action) !== x.payload_sha256 || (b.mailbox === 'krish' && !x.action.cold))) return null;
  const once = key => new Set(actions.map(key)).size === actions.length;
  return once(x => x.action_id) && once(x => String(x.action.recipient_contact_id).toLowerCase()) ? b : null;
}

/**
 * Carry out one approved batch: { state, verified, held, open, reason? }. `batch` is the proposal and `decision` his answer to it: only
 * an approval of that exact digest, unamended and inside its window, starts anything. `verified` holds the action ids with their own
 * receipt, `held` one { action_id, hold } an email Control Center refused, and `open` those not proved sent, which are never counted
 * and never sent again from here. Receipts that do not answer every email, in order and by digest, prove nothing.
 */
export async function carryOutBatch({ cc, batch, decision, at }) {
  const out = { state: 'not_started', verified: [], held: [], open: [] }, b = readBatch(batch), now = Date.parse(at);
  if (!b) return { ...out, reason: 'batch_unreadable' };
  if (decision?.proposal_id !== batch.proposal_id || decision.decision !== 'approved' || decision.stage !== 'go_live') return { ...out, reason: 'batch_not_approved' };
  if (decision.amended === true || decision.payload_sha256 !== batch.payload_sha256) return { ...out, reason: 'batch_changed' };
  if (!(now >= Date.parse(b.not_before) && now < Date.parse(b.expires_at))) return { ...out, reason: 'outside_window' };
  const all = b.actions.map(x => x.action_id);
  let answer;
  try { answer = await cc.executeAction(batch.proposal_id); } catch { return { ...out, state: 'unproved', open: all, reason: 'no_answer' }; }
  const receipts = list(answer?.receipts);
  if (answer?.batch?.payload_sha256 !== batch.payload_sha256 || receipts.length !== all.length || receipts.some((r, i) => r?.action_id !== all[i] || r.payload_sha256 !== b.actions[i].payload_sha256 || !STATES.includes(r.state))) return { ...out, state: 'unproved', open: all, reason: 'receipts_do_not_match' };
  const providers = new Set();
  for (const r of receipts) {
    if (r.state === 'held') { out.held.push({ action_id: r.action_id, hold: r.hold ?? 'unnamed' }); continue; }
    // The same provider record can never vouch for two emails.
    if (r.state === 'verified' && r.provider_id && !providers.has(r.provider_id)) { providers.add(r.provider_id); out.verified.push(r.action_id); } else out.open.push(r.action_id);
  }
  return { ...out, state: 'carried_out' };
}

/** What a batch would hold today, for the run's printed outcome: counts only, never a person or a word. Pure. */
export function batchCounts({ jonny, cold, refused }) {
  return { shadow: true, jonny: jonny.length, cold: cold.length, refused };
}
