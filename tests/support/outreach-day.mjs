/**
 * One synthetic dispatch for the outreach phone's three changes (Ruling,
 * Krish, 2026-12-28): the page behind each fact, one follow-up after 14 days
 * of silence, and skips. Every person, company, page and id is invented, under
 * reserved test names. Nothing here reaches a service.
 */
import { readFile } from 'node:fs/promises';
import { gateState } from '../../src/stages/compliance.mjs';
import { runDispatch, REPORT_SCHEMA } from '../../src/dispatch.mjs';
import { directiveFixture } from './engine-protocol-service.mjs';
import { canon } from './section12.mjs';

export const NOW = '2026-12-28T09:00:00.000Z';
export const D = 86400000;
export const ago = days => new Date(Date.parse(NOW) - days * D).toISOString();
export const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** Control Center's own id for a proposal: a UUID, never the engine's. */
export const cc = n => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
/** The policy as it is committed: its switches are what a real run reads. */
export const POLICY = JSON.parse(await readFile(new URL('../../config/policy.json', import.meta.url), 'utf8'));

/** The report schema as it was before 1.64.0: no `facts` on a proposal. */
export const EARLIER_SCHEMA = (() => { const s = structuredClone(REPORT_SCHEMA); delete s.properties.proposals.items.properties.facts; s.properties.schema_version.enum = s.properties.schema_version.enum.filter(v => v !== '1.64.0'); return s; })();

/** An earlier Control Center: follow-ups are taken; facts and skips are not. */
export const VERSIONS = ['1.6.0', '1.7.0', '1.8.0', '1.9.0', '1.10.0', '1.37.0', '1.38.0', '1.39.0'];
export const FEATURES = { context: true, rows: true, network_routes: true, mail_outcomes: true, recent_reports: true, follow_up: true, receipts: true };
/** Control Center since 28 December 2026: it says it takes facts and that it serves skips. */
export const LIVE = { features: { proposal_facts: true, skips: true }, versions: [...VERSIONS, '1.64.0'] };
/** The same for facts alone, with this engine's own switch turned on, which it is not. */
export const FACTS_ON = { features: { proposal_facts: true }, versions: LIVE.versions, policy: { ...POLICY, proposal_facts: { on: true } } };
export const SKIPS_ON = { features: { skips: true } };

export const person = (n, title, extra = {}) => ({ contact_id: id(n), network_tier: '2_core_network', current_title: title, current_company: `Harborline ${n}`, followers: null, plays: [], roles: [], mindmake_fit: 80, sells_competing_services: false,
  hook: 'Took two media software companies through a sale.', contacts: { id: id(n), full_name: `Avery Example${n}`, title, company: `Harborline ${n}`, company_domain: `harborline${n}.test`, status: 'active' }, ...extra });
/** A page about somebody, as the research desk stores one from a search: the start of its own text, and its day. */
export const page = (n, over = {}) => ({ title: `Harborline ${n} plans its next year`, url: `https://news.example.org/harborline-${n}`, snippet: `The trade press met this week. Harborline ${n} will give every team its own AI plan by March, said Avery Example${n}. The company then said that it wou`, published: '2026-12-20T08:00:00.000Z', ...over });
export const search = (n, evidence = [page(n)], over = {}) => ({ request_id: `cold:${id(n)}:2026-12`, kind: 'search', subject_ref: `contact:${id(n)}`, query: 'a search', status: 'answered', answer: null, requested_at: ago(2), answered_at: ago(2), evidence, ...over });
/** A note of his own, sent from his morning drafts. */
export const note = (n, days, over = {}) => ({ id: cc(500 + n), contact_id: id(n), job: 'morning', mailbox: 'krish', proposal_id: cc(n), created_at: ago(days + 0.1), sent_at: ago(days), replied_at: null, booked_at: null, recorded_at: null, published_at: null, opted_out_at: null, bounced_at: null, binned_at: null, visibility_target_id: null, ...over });
/** The feedback row for the proposal behind a draft. */
export const asked = (n, over = {}) => ({ id: cc(n), proposal_id: `gmw-${String(n).padStart(32, '0')}`, state: 'approved', stage: null, decided_at: ago(15), reference: 'network:relationship', row: 'network', subject_ref: `contact:${id(n)}`, carried_out: 'draft', reason_code: null, reason_text: null, amplifier_kind: null, features: null, reach: null, ...over });
export const contextOf = ({ network = [], amplifiers = [], routes = {}, drafts = [], feedback = [], research = [], records = {}, coverage = [] } = {}) => ({
  schema_version: '1.39.0', engine_id: 'growth-mindmake', product_slug: 'mindmake', observed_at: NOW,
  coverage: [{ source: 'advisory', available: true, complete: true }, { source: 'drafts', available: true, complete: true }, ...coverage],
  records: { advisory: [], visibility: [], guests: [], deals: [], brief_takers: [], ...records, drafts }, network, amplifier_candidates: amplifiers, feedback, research,
  routes: { ...Object.fromEntries([...network, ...amplifiers].map(p => [p.contact_id, { email: 'verified', in_network: true }])), ...routes },
});

/** One run over that context. `reports` are its own earlier reports, newest first, as Control Center stores them. */
export async function dispatchOnce({ context, features = {}, versions = VERSIONS, reportSchema, reports = [], coldEligibility, coldEmail = null, policy = POLICY, recordReader = async () => null, research = null, post = null, read = null } = {}) {
  const sent = [], reads = [];
  const caps = { activation: { state: 'active', activated_on: '2026-10-18' }, schema_versions: versions, features: { ...FEATURES, ...(coldEmail ? { cold_email: true } : {}), ...features }, ...(coldEmail ? { cold_email: coldEmail } : {}) };
  const client = {
    recordAttempt: async () => {}, directive: async () => directiveFixture({ schema_version: '1.9.0', week_goals: ['Have a clear plan for driving partnerships and visibility for Mindmake'] }), capabilities: async () => caps,
    context: async () => ({ ok: true, context }), decisions: async () => [],
    recentReports: async () => reports.map(r => ({ run_id: r.run_id, accepted_at: r.observed_at, status: r.status, activity: r.activity })),
    ...(research ? { research } : {}),
    postReport: async r => { sent.push(r); return post ? post(r) : { replayed: false }; },
    readReport: async run => { reads.push(run); if (read && sent[0]?.run_id === run) return read(sent[0]); const r = sent.find(x => x.run_id === run) ?? reports.find(x => x.run_id === run); if (!r) throw Object.assign(new Error('none'), { status: 404 }); return { accepted: true, run_id: run, payload_sha256: r.payload_sha256, mode: r.mode, report: r }; },
  };
  const result = await runDispatch({ cc: client, source: async () => { throw Error('Retired source must not run'); }, policy, registry: {}, attemptId: 'gma-outreach-day-1234', clock: () => NOW,
    canonReader: async () => canon, wordFiles: async () => [{ repo: 'krishanraja/growth-mindmake', path: 'src/stages/rows.mjs', sha: 'c'.repeat(40) }], recordReader,
    complianceReader: async ({ at, footer }) => gateState({ config: { version: 1, krish: {} }, optOuts: null, at, footer }), ...(coldEligibility ? { coldEligibility } : {}), ...(reportSchema ? { reportSchema } : {}) });
  return { result, report: sent[0], reads };
}
export const actionOf = p => JSON.parse(p.exact_payload);
