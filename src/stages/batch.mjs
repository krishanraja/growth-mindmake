/**
 * One approval for a day's exact batch (docs/GET-GOING.md M2; Ruling, Krish,
 * 2026-12-26, docs/RULINGS.md): one yes may release a day's exact pitches
 * from Jonny's box, or that day's cold emails, each with its own receipt, and
 * never anyone inside his own network. In the shape of Control Center's
 * `growth-batch-actions/1` (protocol 1.62.0).
 *
 * Off until Control Center serves `features.batch_actions`: until then the
 * daily run only counts, in its printed outcome, what a batch would hold.
 *
 * An email must never leave twice, so one in a batch is on no other route:
 * the same report takes back its own listing, from which Control Center
 * would draft it, and one box has one batch a day, which later runs carry
 * unchanged. Whatever would show an email was already asked about, and
 * cannot be read, means no batch.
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
 * - `standingPlan`: the one plan he approves once, under which every day's
 *   batch sits. With no yes to its present words there is no batch.
 * - `proposeBatches` and `carryOutBatches`: the two steps the run takes.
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

/** A batch is named by its box and the run that made it, so the stored report of that run always holds it whole. Pure. */
export const batchId = (kind, run_id) => `${BATCH_PREFIX}${kind}:${run_id}`;
const NAMED = /^gmo-(jonny|cold):([a-z][a-z0-9_-]*:(\d{4}-\d{2}-\d{2}):[A-Za-z0-9:._-]+)$/;
/** { id, kind, run_id, day } from a batch's id, else null. Pure. */
export function batchNamed(id) { const m = NAMED.exec(String(id ?? '')); return m ? { id: m[0], kind: m[1], run_id: m[2], day: m[3] } : null; }

/** The most a day's batch may hold of each kind, as the standing plan he approves says in words. The rest keep their usual route. */
export const BATCH_CAPS = { jonny: 10, cold: 3 };
export const PLAN_ID = 'gmo-plan-standing';
/** Batches began on this day, so his answer to the plan is always read from it, however long ago he gave it. */
export const PLAN_SINCE = '2026-12-26T00:00:00.000Z';
/**
 * The one standing plan every day's batch sits under, which he approves once. Its words never carry a date or a count that moves:
 * changed words are a new plan he has not said yes to. Pure.
 */
export const standingPlan = () => ({
  proposal_id: PLAN_ID,
  title: 'Let one approval a day send that day\'s pitches or cold emails',
  why: 'Clear lets the growth engine bring you each day\'s emails as one list with one approval. It sends nothing by itself: every day\'s list still needs its own Clear. Purge keeps things as they are now.',
  kind: 'prepared', wall: 'strategy', stage: 'plan', parent_proposal_id: null, objective_key: 'good_meetings', evidence: [],
  exact_payload: [
    'Each day the growth engine may bring you one list of emails from each box, to approve in one press.',
    `Jonny's box: podcast and stage pitches only, at most ${BATCH_CAPS.jonny} a day.`,
    `Your box: cold emails only, at most ${BATCH_CAPS.cold} a day.`,
    'Nobody in your network is ever on a list, and neither is anyone Control Center cannot place. You write to them yourself.',
    'You see every email in full. Each one is sent once, exactly as you read it, and read back afterwards. If its words change, it comes back to you.',
    'This plan sends nothing. Each day\'s list needs its own yes, and a list you do not answer is not sent.'
  ].join('\n'),
  close_condition: { event: 'batch_plan_approved', reference: 'plan:day-batches' }, expires_at: null
});
/** Where his answer to that plan stands: `approved` only on its present words, `ask` when he has not answered them, `declined` when he said no. Pure. */
export function planState(decisions, digest) {
  const last = list(decisions).filter(d => d?.proposal_id === PLAN_ID && d.payload_sha256 === digest).sort((a, b) => String(a.decided_at).localeCompare(String(b.decided_at))).at(-1);
  if (!last || last.amended === true) return last ? 'declined' : 'ask';
  return ['approved', 'done'].includes(last.decision) && last.stage === 'plan' ? 'approved' : 'declined';
}

const WHAT = { jonny: ['pitch', 'pitches', "from Jonny's box"], cold: ['cold email', 'cold emails', 'from your box'] };
const trimmed = a => [a.subject, a.body].every(x => typeof x === 'string' && x && x === x.trim());

/**
 * One go-live a box with an email in it, for one day, under `parent`, the plan he approved: none without one. Left out: the contacts in
 * `written`, whom an earlier batch or draft already names, a second email to one person, one with blank space around its words, and any
 * past `room`, how many of their own listings this report can still take back, or past a box's `caps`. An email's `action_id` carries its words' digest, so
 * changed words are a new message he has not said yes to. Pure.
 */
export function dayBatches({ proposals, context, networkRoutes = false, run_id, room = BATCH_MAX, kinds = Object.keys(BATCH_BOXES), day, notBefore, expiresAt, parent, written = [], caps = {} }) {
  const length = Date.parse(expiresAt) - Date.parse(notBefore);
  if (typeof parent !== 'string' || !parent || !(length > 0 && length <= WINDOW_HOURS * 3600000)) return [];
  let left = room;
  const able = batchable({ proposals, context, networkRoutes }), seen = new Set(list(written).map(x => String(x).toLowerCase()));
  return kinds.flatMap(kind => {
    const batch = { schema: BATCH_SCHEMA, day, mailbox: BATCH_BOXES[kind], not_before: notBefore, expires_at: expiresAt, actions: [] };
    for (const p of able[kind]) {
      const action = read(p.exact_payload), who = action.recipient_contact_id.toLowerCase();
      if (batch.actions.length >= Math.min(BATCH_MAX, caps[kind] ?? BATCH_MAX) || left < 1 || seen.has(who) || !trimmed(action)) continue;
      const payload_sha256 = payloadDigest(action), item = { action_id: `${p.proposal_id}-${payload_sha256.slice(0, 12)}`, payload_sha256, action: { ...action, mailbox: batch.mailbox } };
      if (payloadDigest(item.action) !== payload_sha256 || JSON.stringify({ ...batch, actions: [...batch.actions, item] }, null, 2).length > TEXT_MAX) continue;
      seen.add(who); batch.actions.push(item); left -= 1;
    }
    const n = batch.actions.length, [one, many, from] = WHAT[kind];
    return n ? [{
      proposal_id: batchId(kind, run_id),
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

export const BATCH_VERSION = '1.62.0';
/** Whether batches may be proposed and carried out: Control Center serves them, says who is in his network, and takes an email's own listing back. Pure. */
export function takesBatches(capabilities) {
  const f = capabilities?.features ?? {};
  return f.batch_actions === true && f.network_routes === true && f.withdrawn === true && list(capabilities?.schema_versions).includes(BATCH_VERSION);
}

/** The activity line naming the batches on his list, by box and run only, so a later run that day carries the same ones. */
export const BATCH_LINE = /^Day batches: /;
const batchLine = batches => {
  const n = batches.reduce((x, p) => x + readBatch(p).actions.length, 0);
  return `Day batches: ${batches.length} on his list, ${n} email${n === 1 ? '' : 's'} in all, sent only on one yes to that exact batch (${batches.map(p => p.proposal_id).join(', ')}).`;
};
const whoIn = b => b.actions.map(x => String(x.action.recipient_contact_id).toLowerCase());
const lower = v => String(v ?? '').toLowerCase();

/** The stored batch an id names, read back from the report of the run that made it, or null. */
async function storedBatch(cc, id) {
  const named = batchNamed(id);
  if (!named) return null;
  try {
    const stored = await cc.readReport(named.run_id);
    const p = list(stored?.report?.proposals).find(x => x?.proposal_id === id);
    return p && readBatch(p) ? p : null;
  } catch { return null; }
}

/**
 * This run's batches: { proposals, withdrawn, line, holds, outcome }. `proposals` is the run's list with each box's batch in place of the
 * emails it holds. A box he already answered today gets no second batch; one waiting on his list is carried as it is; an earlier day's
 * still waiting is taken back. Everyone in a batch he answered, yes or no, is left out of a new one and is not listed alone either.
 */
export async function proposeBatches({ cc, proposals, context, capabilities, decisions, recent, run_id, today, at, expiresAt, finish, withdrawnRoom }) {
  const networkRoutes = capabilities?.features?.network_routes === true;
  const able = batchable({ proposals, context, networkRoutes }), waiting = able.jonny.length + able.cold.length;
  const say = (reason, over = {}) => ({ proposals, withdrawn: [], line: null, holds: [], outcome: { shadow: false, batches: 0, emails: 0, refused: able.refused, reason }, ...over });
  // An email that may already be in a batch is not listed alone, because Control Center would draft it.
  const alone = reason => say(reason, { proposals: proposals.filter(p => !boxFor(p)), holds: waiting ? [{ reason, detail: `${waiting} email${waiting === 1 ? '' : 's'} left out of this report: what an earlier batch already asked could not be read, so none is listed twice.` }] : [] });
  if (!Array.isArray(decisions)) return alone('batch_decisions_unread');
  if (!Array.isArray(recent)) return alone('batch_history_unread');
  const plan = finish(standingPlan()), state = planState(decisions, plan.payload_sha256);
  const answered = new Map(decisions.map(d => [d?.proposal_id, d])), used = new Set();
  const named = [...new Set(recent.flatMap(r => list(r?.activity)).map(a => (typeof a === 'string' ? a : a?.line) ?? '').filter(l => BATCH_LINE.test(l)).flatMap(l => l.match(/gmo-(?:jonny|cold):[A-Za-z0-9:._-]*[A-Za-z0-9]/g) ?? []))].map(batchNamed).filter(Boolean);
  // Thirty days back, as his other answers are read.
  const recently = d => Date.parse(at) - Date.parse(d.decided_at) <= 30 * 86400000;
  const done = [...answered.values()].filter(recently).map(d => batchNamed(d.proposal_id)).filter(Boolean);
  const read = await Promise.all([...done, ...named.filter(n => !answered.has(n.id) && n.day === today)].map(async n => ({ ...n, proposal: await storedBatch(cc, n.id) })));
  if (read.some(r => !r.proposal)) return alone('batch_unread');
  for (const r of read) for (const who of whoIn(readBatch(r.proposal))) used.add(who);
  const live = p => Date.parse(p.expires_at) > Date.parse(at);
  const carried = Object.keys(BATCH_BOXES).flatMap(kind => read.filter(r => r.kind === kind && !answered.has(r.id) && live(r.proposal)).slice(0, 1).map(r => r.proposal));
  const taken = new Set(read.filter(r => r.day === today).map(r => r.kind)), stale = named.filter(n => !answered.has(n.id) && n.day < today);
  const notAsked = proposals.filter(p => !boxFor(p) || !used.has(lower(read_(p)?.recipient_contact_id)));
  let fresh = [], reason = null;
  if (!Array.isArray(context?.records?.drafts)) reason = 'batch_drafts_unread';
  else if (state !== 'approved') reason = state === 'ask' ? 'batch_plan_waits' : 'batch_plan_declined';
  else {
    // Nobody a draft names, and nobody another email in this report is for.
    const others = notAsked.filter(p => !boxFor(p)).map(p => read_(p)?.recipient_contact_id), written = [...used, ...context.records.drafts.map(d => d?.contact_id), ...others].filter(Boolean).map(lower);
    fresh = dayBatches({ proposals: notAsked, context, networkRoutes, run_id, room: Math.max(0, withdrawnRoom - stale.length), kinds: Object.keys(BATCH_BOXES).filter(k => !taken.has(k)), day: today, notBefore: at, expiresAt, parent: PLAN_ID, written, caps: BATCH_CAPS });
  }
  const batches = [...carried, ...fresh], inFresh = new Set(fresh.flatMap(p => whoIn(readBatch(p))));
  const listed = notAsked.filter(p => !boxFor(p) || !inFresh.has(lower(read_(p)?.recipient_contact_id)));
  const back = notAsked.filter(p => !listed.includes(p)).map(p => ({ proposal_id: p.proposal_id, reason: "It is in the day's batch, which carries its exact words, so it is not listed alone as well." }));
  const emails = batches.reduce((n, p) => n + readBatch(p).actions.length, 0);
  return {
    proposals: [...(state === 'ask' ? [plan] : []), ...batches, ...listed].slice(0, BATCH_MAX), line: batches.length ? batchLine(batches) : null,
    withdrawn: [...stale.map(n => ({ proposal_id: n.id, reason: 'Its day has passed. A new batch carries what still stands.' })), ...back],
    holds: reason === 'batch_plan_waits' && waiting ? [{ reason, detail: `${waiting} email${waiting === 1 ? ' keeps its' : 's keep their'} usual route: the plan that lets one approval cover a day's emails waits on his yes.` }] : [],
    outcome: { shadow: false, batches: batches.length, emails, refused: able.refused, reason }
  };
}
const read_ = p => read(p?.exact_payload);

/**
 * Carry out each batch he approved whose window is open, from the stored batch he approved and never from this run's words:
 * { verified, lines, holds, events }. Counts only.
 */
export async function carryOutBatches({ cc, decisions, at }) {
  const out = { verified: 0, lines: [], holds: [], events: [] };
  for (const decision of list(decisions).filter(d => ['approved', 'done'].includes(d?.decision) && batchNamed(d.proposal_id))) {
    // A window lasts 50 hours at most, so an older yes has nothing left to do.
    if (Date.parse(at) - Date.parse(decision.decided_at) > WINDOW_HOURS * 3600000) continue;
    const batch = await storedBatch(cc, decision.proposal_id);
    if (!batch) { out.holds.push({ reason: 'batch_unread', detail: 'A batch he approved could not be read back whole, so nothing in it was sent from here.' }); continue; }
    // Control Center marks a batch done itself once every email in it is settled: its receipts are then only read, and nothing is started.
    const finished = decision.decision === 'done', by = finished ? { executeAction: id => cc.actionReceipt(id) } : cc;
    const r = await carryOutBatch({ cc: by, batch, decision: { ...decision, decision: 'approved' }, at }), n = readBatch(batch).actions.length;
    if (r.reason === 'outside_window') continue;
    out.verified += r.verified.length;
    out.lines.push(`A day's batch he approved: ${r.verified.length} of ${n} emails sent and read back, ${r.held.length} refused by Control Center, ${r.open.length} not proved sent.`);
    if (r.state !== 'carried_out' || r.open.length) out.holds.push({ reason: 'batch_unproved', detail: `${r.open.length || n} email${(r.open.length || n) === 1 ? '' : 's'} in a batch he approved ${(r.open.length || n) === 1 ? 'is' : 'are'} not proved sent${r.reason ? ` (${r.reason.replaceAll('_', ' ')})` : ''}. None is counted, and none is sent again from here.` });
    else out.events.push({ event: 'batch_verified', proposal_id: batch.proposal_id, at, evidence_url: null });
  }
  return out;
}
