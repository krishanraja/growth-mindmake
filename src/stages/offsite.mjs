import { actionFor, caseFor, cardFor, channelOf, cleanName, companyAsWritten, fitHold, fitOf, hasFullName, rowProposal, servesOf, titleCase, titleFor, TITLE_MAX, FIT_FLOOR } from './rows.mjs';
import { readKits } from './answers.mjs';
import { hostKey, worksAt, CITED_PER_RUN } from './cited.mjs';
import { companySite, companyReadOnFile } from './company.mjs';

/**
 * Off-site targets from AEO's win kits (Ruling, Krish, 2026-12-15: off-site
 * citation routes prepared up to the send). A kit Control Center serves under
 * `features.ai_answers_detail` names, in `off_site[]`, the third-party places
 * AI assistants cite for a buyer question Mindmake loses. Each becomes a
 * prepared target: the page cited first (`url`, else its host), the route
 * that could win it (`route`, else one read from `source_type`), why it wins
 * (`why`, else the host and its type), and the lane that prepares it:
 *
 *   - a person Control Center already serves at that host, with an address:
 *     one REACH OUT email in his own box, in the route's words, drafted by the
 *     morning lane for his send, through the same-words rule, the morning QA,
 *     the voice check and the in_network rule every row passes. It shares
 *     CITED_PER_RUN with the cited-page notes: one such note a run.
 *   - nobody held there: the research desk's free read of that site
 *     (`company_read`), inside its existing per-run and daily caps, last in
 *     the round; never a paid lookup.
 *   - an answer thread: counted, since no lane here posts in a thread.
 *
 * A place that already mentions Mindmake is skipped unless the route is a
 * correction. Only Mindmake's own kits are written to; its portfolio's are
 * counted. Nothing sends, posts or spends, and only counts leave this stage
 * in the report: a kit's words stay in the run's memory.
 */

/** The routes AEO may name; `none` is a place with no route that wins. */
export const OFFSITE_ROUTES = Object.freeze(['comparison_inclusion', 'listing', 'guest_piece', 'correction', 'answer_thread', 'none']);
/** An older kit carries no route: the place's type says which one could win it. */
const ROUTE_OF_TYPE = { listicle: 'comparison_inclusion', review: 'comparison_inclusion', directory: 'listing', forum: 'answer_thread', news: 'guest_piece' };
/** The routes a note to a person prepares; the desk reads the site of each when nobody is held there. */
const WRITTEN = new Set(['comparison_inclusion', 'listing', 'guest_piece', 'correction']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hostOfUrl = u => { try { return hostKey(new URL(u).hostname); } catch { return ''; } };
/** Whether a place already names or links Mindmake. */
const mentioned = m => m === 'link' || m === 'name';

/** The route an off-site item takes: AEO's own, else one read from its type, else none. Pure. */
export function routeOf(o) {
  if (OFFSITE_ROUTES.includes(o?.route)) return o.route;
  return ROUTE_OF_TYPE[o?.source_type] ?? 'none';
}

/**
 * Every off-site item of every kit served, as a prepared target, best kit first: the page cited first (an https
 * `url` on that host, else the host's home page), the route, why (AEO's, at most 200 characters, else the host and
 * its type) and whether it already mentions us. One target a host a question. Pure.
 */
export function offsiteTargets(standing) {
  const out = [], seen = new Set();
  for (const k of readKits(standing).kits) {
    const question = k.question ?? k.title;
    for (const o of k.off_site) {
      const host = hostKey(o.host) || hostOfUrl(o.url ?? '');
      if (!host || seen.has(`${k.kit_id}|${host}`)) continue;
      seen.add(`${k.kit_id}|${host}`);
      const url = typeof o.url === 'string' && /^https:\/\//.test(o.url) && hostOfUrl(o.url) === host ? o.url : null;
      out.push({
        kit_id: k.kit_id, product: k.product, question, host, url, page: url ?? `https://${host}/`, source_type: o.source_type ?? 'unknown',
        route: routeOf(o), why: (typeof o.why === 'string' && o.why.length <= 200 ? o.why : null) ?? `${host} (${o.source_type ?? 'unknown'}) is where the assistants look for this question and Mindmake is absent.`,
        mention: typeof o.mention === 'string' ? o.mention : null, mention_ok: typeof o.mention_ok === 'boolean' ? o.mention_ok : null,
      });
    }
  }
  return out;
}

/** The ask a route makes, in fixed words. Pure. */
const ASK = {
  comparison_inclusion: 'Would you consider including Mindmake when you next update it? I am glad to send whatever would help.',
  listing: 'Would you consider listing Mindmake there? I am glad to send the details in whatever form suits you.',
  guest_piece: 'Would a short piece from us on that question be useful to your readers?',
  correction: 'It mentions Mindmake; if anything there has moved on, I am glad to send a short, current description.',
};

/** The words: his own line first, then the fact (the question and the page), then the route's one ask. Nothing about the person is invented. Pure. */
export function offsiteWords({ question, page, host, route }, canon) {
  const brain = String(canon?.brain ?? '').replace(/[.!?]+$/, '');
  return {
    subject: `Your page on ${host}`,
    lines: [
      `One question we work on at Mindmake${brain ? ` (${brain.charAt(0).toLowerCase()}${brain.slice(1)})` : ''} is "${question.replace(/["]+/g, '').replace(/[?.!\s]+$/, '')}?"`,
      `When someone asks an AI assistant that, one of the first sources it cites is your page at ${page}.`,
      ASK[route],
    ],
  };
}

/**
 * This run's off-site targets: the REACH OUT notes, the sites the desk is wanted to read (`company_reads`, each
 * { site, score }, scored to come last in the round), and why every other target is not a note. `taken` is everyone
 * another row proposes this run; `max` what is left of CITED_PER_RUN after the cited-page notes; `deskReads` whether
 * the desk takes company reads this run (no site is wanted otherwise). Pure.
 */
export function offsiteRows({ standing, context, canon, files, at, research = [], deskReads = false, weekGoals = [], titleMax = TITLE_MAX, fitFloor = FIT_FLOOR, taken = new Set(), max = CITED_PER_RUN }) {
  const targets = offsiteTargets(standing);
  const held = [], rows = [], company_reads = [];
  const counts = { targets: targets.length, proposed: 0, desk_wanted: 0, read_on_file: 0 };
  if (!targets.length) return { rows, held, counts, company_reads };
  const people = [...(context?.quiet_ties ?? []), ...(context?.network ?? []), ...(context?.amplifier_candidates ?? [])]
    .filter(p => typeof p?.contact_id === 'string' && UUID.test(p.contact_id) && !['do_not_contact', 'closed'].includes(p.contacts?.status));
  const routes = context?.routes ?? {};
  const used = new Set(taken);
  for (const t of targets) {
    if (t.product !== 'mindmake') { held.push('offsite_portfolio'); continue; }
    if (t.route === 'none') { held.push('offsite_no_route'); continue; }
    if (t.route === 'answer_thread') { held.push('offsite_thread_no_lane'); continue; }
    if (t.route === 'correction' ? !mentioned(t.mention) || t.mention_ok === true : mentioned(t.mention)) { held.push(t.route === 'correction' ? 'offsite_nothing_to_correct' : 'offsite_already_mentioned'); continue; }
    const there = people.filter(p => worksAt(p, t.host) && !used.has(p.contact_id)).sort((a, b) => (fitOf(b) ?? -1) - (fitOf(a) ?? -1));
    if (!there.length) {
      const site = companySite(t.host);
      if (site && companyReadOnFile(research, site, at)) counts.read_on_file++;
      else if (deskReads && site && WRITTEN.has(t.route) && !company_reads.some(w => w.site === site)) company_reads.push({ site, score: -1 - company_reads.length });
      held.push('offsite_nobody_held_there'); continue;
    }
    if (rows.length >= max) { held.push('offsite_per_run_cap'); continue; }
    const c = there.find(p => ['verified', 'unchecked'].includes(routes[p.contact_id]?.email) && channelOf(routes[p.contact_id], 'reach_out')?.channel === 'email');
    if (!c) { held.push('offsite_no_address'); continue; }
    if (fitHold(c, fitFloor)) { held.push('low_fit'); continue; }
    const name = cleanName(c.contacts?.full_name ?? '');
    if (!hasFullName(name)) { held.push('no_full_name'); continue; }
    const id = c.contact_id, fit = fitOf(c);
    const company = companyAsWritten(c.current_company ?? c.contacts?.company ?? '', [c.who, c.hook, c.why_them]);
    const title = titleCase(cleanName(c.current_title ?? c.contacts?.title ?? ''));
    const serves = servesOf('reach_out', weekGoals);
    const reach = { value: null, band: 'unknown', basis: 'a place AI assistants cite for a buyer question, not an audience', source_url: t.page, as_of: at };
    const evidence = [{ label: `Cited by AI assistants for one of Mindmake's buyer questions, route ${t.route} (answers-engine win kit)`, url: t.page }];
    const card = cardFor({ c, id, name, title, company, ask: 'cited', kind: null, reach, fit, serves, canon, at, extraSources: [t.page] });
    if (!card) { held.push('thin_card'); continue; }
    const told = caseFor({ c, name, company, ask: 'cited', kind: null, reach, fit, serves, at });
    used.add(id);
    rows.push({ score: 1 + (fit ?? 0) / 100, proposal: rowProposal({
      row: 'reach_out', ask: 'cited', contactId: id, name, at, files, play: `offsite_${t.route}`, month: at.slice(0, 7),
      title: titleFor('cited', null, name, company, titleMax),
      why: `${name} works at ${t.host}, a place AI assistants cite for one of Mindmake's buyer questions (route: ${t.route.replace(/_/g, ' ')}). ${t.why}${fit !== null ? ` Mindmake fit ${fit} of 100.` : ''}`,
      because: told.because, brief: told.brief, card,
      action: actionFor('email', id, name, offsiteWords(t, canon)),
      reach, kind: null, features: { sector: null, topic: null, seniority: null }, serves, evidence,
    }) });
  }
  counts.proposed = rows.length;
  counts.desk_wanted = company_reads.length;
  return { rows, held, counts, company_reads };
}

/** One activity line, counts only (never a host, a name or a kit's words), or null when kits are not served. Pure. */
export function offsiteLine(r, served) {
  if (!served) return null;
  if (!r?.counts?.targets) return "Off-site targets from AEO's kits: none served this run.";
  const by = new Map();
  for (const h of r.held) by.set(h, (by.get(h) ?? 0) + 1);
  const why = [...by].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k.replace(/^offsite_/, '').replace(/_/g, ' ')} ${n}`).join(', ');
  const desk = r.counts.desk_wanted ? `, ${r.counts.desk_wanted} site${r.counts.desk_wanted === 1 ? '' : 's'} wanted from the desk's free reads` : '';
  return `Off-site targets from AEO's kits: ${r.counts.targets} prepared; ${r.counts.proposed} written as REACH OUT notes for his own box${desk}${why ? `; not written: ${why}` : ''}.`;
}
