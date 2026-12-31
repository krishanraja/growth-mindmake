/**
 * Control Center's daily dispatch for this engine (additive growth protocol 1.x).
 *
 * One run: journal the attempt, read the directive, run the engine dry on what it can read
 * safely, turn its outputs into proposals, report, read the report back, read Krish's
 * decisions and journal the terminal attempt. The separately guarded shared executor
 * may carry out an exact approved go-live; an uncertain result is never retried.
 */
import { readFile } from 'node:fs/promises';
import { APPROVED_CANON } from '../contracts/growth.ts';
import { seal, canonicalJson, payloadDigest, schemaErrors } from './guards.mjs';
import { plan } from './orchestrator.mjs';
import { enginePlan } from './engine.mjs';
import { validateStrategicRead, strategicPlan, outcomeScorecard } from './strategy.mjs';
import { readVoice } from './stages/draft.mjs';
import { amplifierRows, rankRows, rankFree, REST_DAYS, pitchOffReviews, sharedBodies, brokenEmails, shownLine, shownHistory, ROWS, PER_ROW, TITLE_MAX, TITLE_MAX_BRIEF, skippedPeople, withoutBounced, withoutOldEmployer } from './stages/rows.mjs';
import { signalRequests, signalRows, sentimentCounts, sentimentLine } from './stages/signals.mjs';
import { ownPostRequests, ownPostLine, ownPostsProfile } from './stages/ownposts.mjs';
import { circleRequests, circlePeople, circleFromNetwork, takesCircle, circleAnswer, CIRCLE_VERSION } from './stages/circle.mjs';
import { mirrorPlan, takesMirror, MIRROR_VERSION } from './stages/mirror.mjs';
import { readCanon, readRecord, blobSha, CanonError } from './stages/canon.mjs';
import { pitchRows, lookupRequests } from './stages/pitches.mjs';
import { readLadder, ladderTarget, readNorthStar, readConstraints, stopgapProposal, readStopgap, readSpecCounts, goodMeetingsObjective, goodMeetingsLine, bookings, bookingObjectives, bookingLine, visibilityTargets, STOPGAP_PREFIX, MEETINGS_VERSION, meetingsServed, readMeetings, readFor, countGood, lateVerdicts, verdictReading, coverageLine, tappedObjective, tappedLine, originCandidates, readUpcoming, upcomingLine, pathsFor, NEXT_PATHS, PATHS_VERSION } from './stages/meetings.mjs';
import { readWeb, trafficLines, bookedHosts } from './stages/traffic.mjs';
import { readTracking, trackingAudit, trackingLine } from './stages/tracking.mjs';
import { readCredits, creditsLine, CREDITS_VERSION, CREDITS_SPENT_MAX } from './stages/credits.mjs';
import { weekSpec, defaultSpec, parseSpec, compiledDrift, STAGE_CAPS, SPEC_PREFIX, FIRST_SPEC_WEEK, NO_ASKS, summary as capsSummary } from './crew/compile.mjs';
import { crewShadow } from './crew/shadow.mjs';
import { libraryListing } from './crew/library.mjs';
import { guestsShadow } from './stages/guests.mjs';
import { visibilityShadow } from './stages/visibility.mjs';
import { roomsShadow } from './stages/rooms.mjs';
import { citedRows, citedLine, CITED_PER_RUN } from './stages/cited.mjs';
import { offsiteRows, offsiteLine } from './stages/offsite.mjs';
import { pilotsShadow, pilotRows, pilotHolds, pilotLine, isWarmProposal, othersThisRun, readDeals, dealsLine } from './stages/pilots.mjs';
import { warmFrame } from './stages/openings.mjs';
import { morningQa, morningHolds, morningLengthLine, engineVocabulary } from './stages/morning.mjs';
import { replyTimesCount } from './stages/replies.mjs';
import { batchable, batchCounts, batchNamed, takesBatches, proposeBatches, carryOutBatches, BATCH_VERSION, PLAN_SINCE } from './stages/batch.mjs';
import { kitAsk, pageAsked, pageAskLine, kitPages, kitPagesStep, readAnswerPages } from './stages/kits.mjs';
import { moneyCounts, moneyLine } from './stages/moneypath.mjs';
import { forecast, forecastLine, forecastField, readingAge, readingDays, staleHold, takesForecast, FORECAST_VERSION } from './stages/forecast.mjs';
import { SENDS_LINE, sendCounts, sendsLine, backlogOf, backlogReadings, backlogStop } from './stages/sends.mjs';
import { tapsWait, readWait, readReason, draftsWait, canonHoldDetail, canonWait, placeWaits, WAIT_PREFIXES } from './stages/waits.mjs';
import { callPreps, callPrepLine, takesCallPrep, callPrepField, callPrepAnswer, CALL_PREP_VERSION, CALL_PREP_MAX } from './stages/callprep.mjs';
import { takesCompanyRead, companyReadRequests, companyReadLine } from './stages/company.mjs';
import { briefsShadow } from './stages/pitches.mjs';
import { qualifyShadow } from './stages/qualify.mjs';
import { playsShadow } from './stages/plays.mjs';
import { suppressionShadow, suppressionFields } from './stages/suppression.mjs';
import { placesShadow, marketWatch, marketLine } from './stages/places.mjs';
import { aiAnswersReadable, answersStep, readAiAnswers } from './stages/answers.mjs';
import { weeklyAnswerKits, weeklyKitsLine } from './weekly-review.mjs';
import { gapOf, gapLine, leadLines, intensify } from './stages/intensity.mjs';
import { receiptCounts, receiptsLine } from './stages/receipts.mjs';
import { verifyBundle, bundleLine } from './protocol-bundle.mjs';
import { wins as readWins, winsLine } from './stages/wins.mjs';
import { poolOf, lanesLine, laneHistory, starvedLanes, poolFlat, starvedProposal, sourcingRequests, checkIn, stoppedPlans, STARVED_RUNS, CHECK_IN_DAYS, CHECK_IN_PREFIX, STARVED_PREFIX, CAPPED } from './stages/momentum.mjs';
import { readProofRuns, readiness, readinessLine, route, enforce } from './crew/switch.mjs';
import { voiceHolds, voiceHoldLine } from './stages/voice.mjs';
import { askEarlier } from './stages/earlier.mjs';
import { unnamedHeld, unnamedHoldLine, decisionNamesUnnamed } from './stages/unnamed.mjs';
import { readGate, coldGateFor, gateLine, isColdHold, footerOf } from './stages/compliance.mjs';
import { coldRows, coldCandidates, coldLine, coldHolds, takesCold, isColdProposal, COLD_VERSION } from './stages/cold.mjs';
import { askRows, askHolds, askLine, leaveForAsks, askOutcomes, askTest, batchProposal, isAskProposal, askWordText, parseBatch, talkLinkOn, takesAsks, ASK_LANE, ASKS_MAX, LANE_A_VERSION } from './stages/asks.mjs';
import { takesFacts, quoteReader, factsHold, noPageHold, onlyFactsLeft, droppedFacts, FACTS_VERSION } from './stages/facts.mjs';
import { takesFactSearch, factRoom, takePages, findPages, factTotals, factLine, NO_COUNT_LINE } from './stages/factsearch.mjs';
import { silentRows, silentHolds, isSilentId, SILENT_FIXED, NOTE_FOLLOW_UP_VERSION } from './stages/silence.mjs';
import { withOwnIds, ownId } from './stages/own-ids.mjs';
import { withSkips, awayHeld, toKeep, keepSkipped, skipsLine, lostHold, oldHold } from './stages/skips.mjs';
import { recoveryStep, consensusStep } from './stages/divergent.mjs';
import { readInstruction, takesEngineState, rowGoals, instructionSeen, lastAck, instructionWork, priorities, obsessions, nextSteps, engineState, ENGINE_STATE_VERSION, ENGINE_STATE_KEYS } from './stages/instruction.mjs';

export const ENGINE_ID = 'growth-mindmake';
export const PRODUCT_SLUG = 'mindmake';
export const SLUG = 'mindmake';
export const TIMEZONE = 'Europe/London';
export const REPORT_SCHEMA = JSON.parse(await readFile(new URL('../docs/control-center/engine-report.schema.json', import.meta.url), 'utf8'));
/** The weekly ladder Krish set in docs/NORTH_STAR.md, read from the file itself so it never drifts from his number. */
export const NORTH_STAR_TEXT = await readFile(new URL('../docs/NORTH_STAR.md', import.meta.url), 'utf8');
export const LADDER = readLadder(NORTH_STAR_TEXT);
/** docs/NORTH_STAR.md by its blob SHA, which a default week spec names as the file it was written against. */
export const NORTH_STAR_SHA = blobSha(NORTH_STAR_TEXT);
/** Campaign plans are the only plans prepare-action may act on (N18). Other plans (`gmg-` and later kinds) are read by their own readers. */
export const CAMPAIGN_PREFIX = 'gmc-';
/** Holds that record a standing ruling, or a signature, a tap or a send still a person's to give, rather than a problem with this run; they never make a run read as held. */
const STANDING_HOLDS = new Set(['clone_realism_unproven', 'spec_unsigned', 'meetings_unanswered', 'drafts_unsent']);
const DAY = 86400000;
const CODE = /^[a-z][a-z0-9_]{0,63}$/;
const CONTACT = /^[A-Za-z0-9_-]{1,64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,119}$/;
const HTTPS = /^https:\/\/\S+$/;

export class DispatchError extends Error {
  constructor(code) { super(`Dispatch stopped: ${code}`); this.code = code; }
}

/** The canonical digest and the schema check live in guards.mjs, so the week spec's compiler shares them; they are re-exported here unchanged. */
export { canonicalJson, payloadDigest, schemaErrors } from './guards.mjs';
/** An amended decision's digest, recomputed: SHA-256 of canonical JSON of exactly `{ amount_usd, exact_payload }`, null when absent (ENGINE-PROTOCOL.md). */
export function amendedDigestOk(d) {
  if (typeof d?.amended_sha256 !== 'string' || typeof d.exact_payload !== 'string') return false;
  return payloadDigest({ amount_usd: d.amount_usd === undefined ? null : d.amount_usd, exact_payload: d.exact_payload }) === d.amended_sha256;
}
/** SHA-256 of the canonical report without its own payload_sha256 field. */
export function reportDigest(report) { const { payload_sha256, ...body } = report; return payloadDigest(body); }

// London calendar. Each boundary is converted on its own, so a week that crosses a clock
// change starts and ends on different offsets.
const londonParts = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
export function londonDate(at) { const p = Object.fromEntries(londonParts.formatToParts(new Date(at)).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; }
export function addDays(day, days) { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
const offsetName = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, timeZoneName: 'longOffset' });
function londonOffsetMinutes(instant) {
  const name = offsetName.formatToParts(new Date(instant)).find(p => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /^GMT(?:([+-])(\d{2}):(\d{2}))?$/.exec(name);
  if (!m) throw new Error('Unexpected London offset');
  return m[1] ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}
/** Local midnight of a London calendar date, as an ISO time with that midnight's own offset. */
export function londonMidnight(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || addDays(day, 0) !== day) throw new Error('Invalid London date');
  const nominal = Date.parse(`${day}T00:00:00Z`);
  let offset = londonOffsetMinutes(nominal);
  offset = londonOffsetMinutes(nominal - offset * 60000);
  const a = Math.abs(offset), pad = n => String(n).padStart(2, '0');
  return `${day}T00:00:00${offset < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
export function londonWeek(at) {
  const today = londonDate(at), weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const start = addDays(today, -(weekday === 0 ? 6 : weekday - 1));
  return { start, end: addDays(start, 7) };
}

/**
 * Why an objective has no number, as a code for the run's printed outcome,
 * which is public: the report keeps the full sentence, which can carry counts.
 */
export function missingCode(key, { good = null, outcomes = false } = {}) {
  if (key === 'good_meetings') return good ?? 'unknown';
  if (key === 'podcasts_booked' || key === 'stages_confirmed') return 'pitch_outcomes_unserved';
  if (!outcomes) return 'outcomes_unserved';
  if (key === 'held_intros' || key === 'qualified_conversations') return 'advisory_incomplete';
  return key === 'paid_proofs' ? 'payment_unverified' : 'not_recorded_yet';
}

const OUTCOMES_MISSING = 'Control Center does not yet give this engine complete Mindmake outcome records (its global outcome read is still owed), so no count is claimed. A selected contact page or an Advisory booking count is never this number.';
/** Both objectives need complete outcome coverage. Until it exists they are missing, never 0. */
export function objectiveReadings({ at, activatedOn = null }) {
  const week = londonWeek(at);
  const activation = typeof activatedOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(activatedOn) && addDays(activatedOn, 0) === activatedOn ? activatedOn : null;
  return [
    { key: 'qualified_conversations', value: null, unit: 'people', window_start: londonMidnight(week.start), window_end: londonMidnight(week.end), timezone: TIMEZONE, availability: 'missing', reason: OUTCOMES_MISSING },
    activation
      ? { key: 'paid_proofs', value: null, unit: 'proofs', window_start: londonMidnight(activation), window_end: londonMidnight(addDays(activation, 30)), timezone: TIMEZONE, availability: 'missing', reason: OUTCOMES_MISSING }
      : { key: 'paid_proofs', value: null, unit: 'proofs', window_start: null, window_end: null, timezone: TIMEZONE, availability: 'missing', reason: `${OUTCOMES_MISSING} The activation date could not be read either.` }
  ];
}

const intOrNull = v => Number.isInteger(v) && v >= 0 ? v : null;
const part = (v, keys) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(keys.map(k => [k, intOrNull(v[k])])) : null;
/** The version this engine sends: 1.2.0 for subject_ref, 1.6.0 once Control Center reads rows, 1.7.0 once it shows their reasons, 1.8.0 once it opens the full card, 1.9.0 once it drafts Jonny's pitches. */
export const SCHEMA_VERSION = '1.2.0';
export const ROWS_VERSION = '1.6.0';
/** 1.7.0: each row carries the line under its title (because) and the brief a tap opens. */
export const BRIEF_VERSION = '1.7.0';
/** 1.8.0: each row carries the full card a tap opens: who, how he knows them, why, what he gets, the angles. */
export const CARD_VERSION = '1.8.0';
/** 1.9.0: a visibility pitch (a podcast) or an events pitch (a stage to speak on) may name Jonny's box; Control Center drafts it there each day with no press. */
export const PITCH_VERSION = '1.9.0';
/** 1.18.0: the report may carry found_routes, the booking addresses and form pages read out of answered lookups (features.found_routes). */
export const FOUND_ROUTES_VERSION = '1.18.0';
/** The later of two protocol versions, compared part by part. Pure. */
export const laterVersion = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? a : b; return a; };
/** The engine files row words are written from, named in every row's source_revision. */
export const ENGINE_REPO = 'krishanraja/growth-mindmake';
export const WORD_FILES = ['src/stages/rows.mjs', 'src/stages/signals.mjs', 'src/stages/pitches.mjs', 'src/stages/shownotes.mjs'];
const repoRoot = new URL('../', import.meta.url);
export async function engineFiles() {
  return Promise.all(WORD_FILES.map(async path => ({ repo: ENGINE_REPO, path, sha: blobSha(await readFile(new URL(path, repoRoot), 'utf8')) })));
}
/** Every file an email's fixed words come from: the row word files and the warm, cited and opening notes. Its string literals are the morning QA's own words (src/stages/morning.mjs). */
export const MORNING_WORD_FILES = [...WORD_FILES, 'src/stages/pilots.mjs', 'src/stages/cited.mjs', 'src/stages/openings.mjs', 'src/stages/offsite.mjs'];
const MORNING_WORD_TEXT = await Promise.all(MORNING_WORD_FILES.map(path => readFile(new URL(path, repoRoot), 'utf8')));
/** The cold lane's words (GET-GOING 1.3): its fixed lines are its own vocabulary in the morning QA, and the file is named in each cold note's source_revision. */
export const COLD_WORD_FILE = 'src/stages/cold.mjs';
const COLD_WORD_TEXT = await readFile(new URL(COLD_WORD_FILE, repoRoot), 'utf8');
/** Control Center only ever adds within 1.x, so any 1.x directive is read (ENGINE-PROTOCOL.md, "Versions"). Requiring 1.0.0 exactly stopped every run from 2026-10-19 on directive_invalid. */
const SERVED = /^1\.\d+\.\d+$/;

/** The directive is data from Control Center. It can name a next action; it cannot widen authority. */
export function readDirective(value) {
  const d = value?.directive;
  if (value?.ok !== true || !d || typeof d !== 'object' || typeof d.schema_version !== 'string' || !SERVED.test(d.schema_version) || d.engine_id !== ENGINE_ID || typeof d.directive_id !== 'string' || !d.directive_id.startsWith(`${SLUG}:`) || !d.next_action || typeof d.next_action !== 'object' || !Array.isArray(d.decisions_since) || !Array.isArray(d.objectives)) throw new DispatchError('directive_invalid');
  const counts = d.in_house?.counts;
  return {
    directive_id: d.directive_id,
    chosen_by: value.chosen_by === 'krish' ? 'krish' : 'rule',
    next_proposal_id: typeof d.next_action.proposal_id === 'string' && ID.test(d.next_action.proposal_id) ? d.next_action.proposal_id : null,
    // 1.5.0 `taste`: Krish's approved voice rules, for drafting only. Absent reads as unknown, never none.
    voice: readVoice(d.taste),
    // 1.6.0: his goals this week, word for word, so each row says which one it serves.
    week_goals: Array.isArray(d.week_goals) ? d.week_goals.filter(g => typeof g === 'string' && g.trim() && g.length <= 300).slice(0, 10) : [],
    // 1.6.0: Control Center's copy of the rows doctrine, read as data only (N03): the SHA-256 of its canonical JSON and its length, never its words.
    // This engine owns the doctrine (Ruling, Krish, 2026-10-27; plan M10), so the rule never steers a row.
    rows_rule: typeof d.rows_rule === 'string' && d.rows_rule.trim() ? { sha256: payloadDigest(d.rows_rule), length: d.rows_rule.length } : null,
    // 1.4.0: the number, its urgency and the walls' constraints, read as data (N03). They never widen authority.
    north_star: readNorthStar(d),
    constraints: readConstraints(d),
    // 1.10.0: mindmake.co's Google Analytics readings, for the Measurement Specialist's traffic lines. Never an objective.
    web: readWeb(d.web_analytics),
    // 1.10.0 and 1.13.0: the same block read whole (health, daily, coverage) for the tracking check, never the measurement id.
    tracking: readTracking(d.web_analytics),
    // 1.35.0 (I-25): the folders and file titles under 03_Growth, from Control Center's daily Drive read, for the Librarian.
    library: libraryListing(d.library),
    // 1.16.0: the prepaid credits block, kept raw: it is trusted only where the capabilities say features.credits (readCredits).
    credits_block: d.credits && typeof d.credits === 'object' ? d.credits : null,
    // 1.20.0: Krish's own next best action for this engine, his words kept in memory only (never printed, logged or
    // committed: this repository is public), and whether the engine's state may be reported (features.engine_state).
    instruction: readInstruction(d.krish_instruction),
    engine_state: d.features?.engine_state === true,
    // 1.22.0: Mindmake's AI answers from answers-engine, the one specialist (Ruling, Krish, 2026-11-12), and whether they are served.
    ai_answers: readAiAnswers(d.ai_answers),
    ai_answers_served: d.features?.ai_answers === true || !!(d.ai_answers && typeof d.ai_answers === 'object'),
    ai_answers_readable: aiAnswersReadable(d.ai_answers),
    // 1.26.0 (features.ai_answers_detail): AEO's win kits and the request's digest in the standing, and `mode` on a request, only where served.
    ai_answers_detail: d.features?.ai_answers_detail === true,
    decisions_since: d.decisions_since.filter(x => x && typeof x.proposal_id === 'string' && ['approved','declined'].includes(x.decision)).map(x => ({ proposal_id: x.proposal_id, decision: x.decision, payload_sha256: typeof x.payload_sha256 === 'string' ? x.payload_sha256 : null })),
    in_house: counts && typeof counts === 'object' ? {
      advisory: part(counts.advisory, ['drafted_waiting','sent_this_week','replied_waiting','calls_booked_this_week','paid']),
      network: part(counts.network, ['warm_people']),
      visibility: part(counts.visibility, ['stages_open','applied_this_week','rooms_going'])
    } : null
  };
}
const n = v => v === null ? 'an unknown number of' : String(v);
/** Says which voice rules drafting receives, as a count. The rules never reach a judge or score. */
export function voiceLine(voice) {
  if (voice.state === 'approved') return `Krish's approved voice rules: ${voice.rules.length} read for the drafting packets of a model drafting step, for how words are written only; today's template drafts do not use them. No judge, score, rank or gate receives them.`;
  if (voice.state === 'none') return "Krish's approved voice rules: none approved yet, so drafting uses none and invents none.";
  return "Krish's approved voice rules could not be read today, so drafting uses none and invents none.";
}
export function inHouseLines(inHouse) {
  if (!inHouse) return ['Control Center sent no in-house counts for Advisory, Network or Visibility today, so none are assumed.'];
  const { advisory: a, network: w, visibility: v } = inHouse;
  return [
    a ? `Advisory this week: ${n(a.drafted_waiting)} drafted and waiting, ${n(a.sent_this_week)} sent, ${n(a.replied_waiting)} replies waiting, ${n(a.calls_booked_this_week)} calls booked, ${n(a.paid)} paid. Advisory owns those people, so no second note is proposed to anyone it holds.` : 'Advisory counts could not be read this week, so none are assumed and no note is proposed to anyone Advisory may hold.',
    w ? `Network: ${n(w.warm_people)} people on a warm tier.` : 'Network counts could not be read this week.',
    v ? `Visibility this week: ${n(v.stages_open)} stages open, ${n(v.applied_this_week)} applied, ${n(v.rooms_going)} rooms going. No second pitch is proposed to a stage Visibility already pitched.` : 'Visibility counts could not be read this week.'
  ];
}

/** A pitch for Jonny's box (1.9.0), which Control Center drafts itself. */
const isPitch = p => { try { return JSON.parse(p.exact_payload ?? '').mailbox === 'jonny'; } catch { return false; } };
const isForm = p => p.channel === 'form';
const isInvite = p => p.close_condition?.reference === 'visibility:invite';
/** A row action on one of the five rows (not a pitch for Jonny's box, not a form). */
const isRowAction = p => ROWS.includes(p.row) && !isPitch(p) && !isForm(p);
/** Each lane's output among these proposals: the five rows, guest invites, podcast pitches and stage pitches. Pure. */
export function laneCounts(proposals) {
  return {
    ...Object.fromEntries(ROWS.map(r => [r, proposals.filter(p => p.row === r && isRowAction(p)).length])),
    invites: proposals.filter(p => isPitch(p) && isInvite(p)).length,
    podcasts: proposals.filter(p => isPitch(p) && p.row === 'visibility' && !isInvite(p) && !isForm(p)).length,
    stages: proposals.filter(p => isPitch(p) && p.row === 'events' && !isForm(p)).length
  };
}
/** The lanes as posted: a lane the report's cut took to 0, or one a cap left at 0, reads `capped`, never 0. Pure. */
export function postedLanes(before, posted) {
  // Lanes never counted (a run that wrote no rows) stay unknown, never 0.
  if (!before || typeof before !== 'object') return before;
  const now = laneCounts(posted);
  return Object.fromEntries(Object.entries(now).map(([k, n]) => [k, n === 0 && (before[k] === CAPPED || before[k] > 0) ? CAPPED : Number.isInteger(before[k]) || before[k] === CAPPED ? n : null]));
}
/**
 * A report cut to `max`: row actions go first, the lowest-ranked across every
 * row first, so pitches, invites, forms and the asks before them keep their
 * place and every row keeps its best. Only past that is the tail cut. Pure.
 */
export function cutReport(list, max) {
  if (list.length <= max) return { kept: list, dropped: 0 };
  const order = list.map((p, i) => ({ p, i })).filter(x => isRowAction(x.p)).sort((a, b) => (b.p.rank ?? 0) - (a.p.rank ?? 0) || b.i - a.i);
  const drop = new Set(order.slice(0, list.length - max).map(x => x.i));
  const kept = list.filter((_, i) => !drop.has(i)).slice(0, max);
  return { kept, dropped: list.length - kept.length };
}
/** Room left in a report for the two asks a run may put first after the rows: the starved-lanes ask and a check-in. */
const ASKS_AFTER_ROWS = 2;
/** Control Center's research desk takes 1 to 10 requests a call (ENGINE-PROTOCOL.md, "The research desk"). */
export const RESEARCH_BATCH = 10;
/**
 * How many times a run goes back for the openings still missing, WRITES_PER_RUN at most each time. A stored opening costs
 * nothing to read again, and Control Center holds the new ones to its own cap a day.
 */
export const OPENING_PASSES = 5;
/** The first research round: the run's lookups (LOOKUPS_PER_RUN, 12) first, then sourcing, reach and signals, two calls at most. */
export const RESEARCH_ROUND = 20;
/** Address lookups a run for row people with none (features.person_routes), after the pitches' and invites' twelve. */
export const PERSON_LOOKUPS_PER_RUN = 6;
/** Mindmake's searches a London day at the research desk (ENGINE-PROTOCOL.md, "The research desk"), when the capabilities do not say. */
export const SEARCHES_PER_DAY = 40;
const londonDay = at => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));
/**
 * The searches left today: the desk's daily cap (capabilities.research.per_day.search,
 * else SEARCHES_PER_DAY) less this engine's searches already asked on this London
 * day (one the desk refused over its cap ran nothing and is not counted). Pure.
 */
export function searchesLeft({ capabilities, research = [], at }) {
  const cap = capabilities?.research?.per_day?.search;
  const perDay = Number.isInteger(cap) && cap >= 0 ? cap : SEARCHES_PER_DAY;
  const day = londonDay(at);
  const used = (Array.isArray(research) ? research : []).filter(r => {
    if (r?.kind !== 'search' || r?.status === 'over_cap') return false;
    const when = Date.parse(r?.requested_at ?? r?.answered_at ?? '');
    return Number.isFinite(when) ? londonDay(when) === day : typeof r?.request_id === 'string' && r.request_id.includes(`:${day}:`);
  }).length;
  return Math.max(0, perDay - used);
}
/**
 * A round's requests inside the searches left: the lookups take at most half of
 * what is left, so sourcing and reach searches keep room on a day of refills,
 * and no search past the day's cap is sent. Other kinds keep their order. The
 * `reserved` ids are searches whose place the others may not take. Pure.
 */
export function withinSearches(requests, lookupIds, left, reserved = new Set()) {
  let searches = 0, lookups = 0, waiting = requests.filter(r => r?.kind === 'search' && reserved.has(r.request_id)).length;
  const lookupRoom = Math.floor(left / 2);
  return requests.filter(r => {
    if (r?.kind !== 'search') return true;
    if (lookupIds.has(r.request_id) && lookups >= lookupRoom) return false;
    if (reserved.has(r.request_id)) waiting--;
    if (searches + waiting >= left) return false;
    searches++;
    if (lookupIds.has(r.request_id)) lookups++;
    return true;
  });
}
/**
 * A round of at most `max` requests in their order, where the `reserved` ones always have a place: a stored answer read again
 * takes a place like a new question, and full rounds were leaving out the searches for new shows and stages in
 * December 2026 with the day's searches barely used (Ruling, Krish, 2026-12-27). Pure.
 */
export function roundOf(requests, reserved, max) {
  let room = max - requests.filter(r => reserved.has(r.request_id)).length;
  return requests.filter(r => reserved.has(r.request_id) || room-- > 0).slice(0, max);
}
const REPORT_MAX = 40;
const cut = (text, max) => { const s = String(text).replace(/\s+/g, ' ').trim(); return s.length <= max ? s : `${s.slice(0, max - 3).trimEnd()}...`; };
function finishProposal(p) {
  const proposal = { amount_usd: null, channel: null, objective_key: null, exact_payload: null, evidence: [], expires_at: null, ...p };
  if (['send','post'].includes(proposal.wall)) {
    if (!proposal.exact_payload || !proposal.channel || !proposal.target) throw new Error('A send or post proposal needs its exact words, channel and target');
    proposal.payload_sha256 = payloadDigest({ channel: proposal.channel, exact_payload: proposal.exact_payload, target: proposal.target });
  } else {
    const { target, ...body } = proposal;
    proposal.payload_sha256 = payloadDigest(body);
  }
  // A note names its recipient by the Control Center contact id it came with, so his list
  // keeps Advisory's, People's or Visibility's copy when they already hold that person.
  // A pitch is about the show it names (target:<id>), not the address it goes to.
  if (proposal.wall === 'send' && typeof proposal.target === 'string' && CONTACT.test(proposal.target) && !proposal.subject_ref) proposal.subject_ref = `contact:${proposal.target}`;
  delete proposal.target;
  return proposal;
}
const OBJECTIVE_FOR = { research_freshness: 'qualified_conversations', permissions_review: 'qualified_conversations', review_prepared: 'qualified_conversations', qualify_held: 'qualified_conversations', paid_proof_next_step: 'paid_proofs', honour_promises: 'qualified_conversations', review_proof_decisions: 'paid_proofs', more_coverage: null };
/** The one grounded improvement: Krish's call is a strategy ruling, engine work stays inside the walls. */
export function improvementProposal(improvement) {
  const ref = improvement.close_condition.reference;
  return finishProposal({
    proposal_id: `gmi-${seal({ kind: improvement.kind }).slice(0, 32)}`,
    title: cut(improvement.title, 160), why: cut(improvement.reason, 1000), kind: 'advice',
    wall: improvement.owner === 'krish' ? 'strategy' : 'none', objective_key: OBJECTIVE_FOR[improvement.kind] ?? null,
    close_condition: { event: improvement.close_condition.kind, reference: cut(`${ref.metric}: ${ref.baseline} to ${ref.target}`, 500) }
  });
}
/** Doctrine reviews take this prefix: one a row a London week, never a plan prepare-action reads. */
export const DOCTRINE_PREFIX = 'gmd-';
/**
 * A row whose words he called off more than once lately goes to the weekly
 * review as a doctrine change, not another variant (N06). Strategy: his
 * Clear asks for the row's words to be rewritten from playbook 10 and shown
 * to him before they are used; nothing changes on its own.
 */
export function doctrineProposal({ row, count, days, weekOf, expiresAt }) {
  const name = row.replace('_', ' ');
  return finishProposal({
    proposal_id: `${DOCTRINE_PREFIX}${row}-${weekOf}`,
    title: cut(`Review the words on the ${name} row: ${count} times in ${days} days you said the pitch was off`, 160),
    why: cut(`Each "pitch was off" already moves the ${name} row to its other words. ${count} in ${days} days says the doctrine behind them needs this week's review, not one more variant. Clear asks for the row's words to be rewritten from the copy doctrine (playbook 10) and shown to you before they are used; Purge keeps them as they are.`, 1000),
    kind: 'advice', wall: 'strategy', objective_key: 'good_meetings',
    exact_payload: JSON.stringify({ row, pitch_off_nos: count, window_days: days, week_of: weekOf }, null, 2),
    close_condition: { event: 'doctrine_reviewed', reference: `row:${row}:week:${weekOf}` },
    expires_at: expiresAt
  });
}
const MODE_TITLE = { warm: 'Send the prepared warm note', cold: 'Send the prepared named note', follow_up: 'Send the prepared follow-up', intro: 'Ask a connector for permission to introduce' };
/** A prepared note becomes a send proposal with its exact words. Krish sends it himself, or not at all. */
export function recommendationProposal(rec, policy) {
  const exact = `Subject: ${rec.draft.subject}\n\n${rec.draft.body}`;
  if (exact.length > 8000) return { hold: 'payload_too_long' };
  const trigger = rec.evidence.find(e => e.kind === 'trigger');
  return { proposal: finishProposal({
    proposal_id: `gmr-${seal({ contact_id: rec.contact_id, recipient: rec.recipient_contact_id, mode: rec.mode }).slice(0, 32)}`,
    title: cut(`${MODE_TITLE[rec.mode]}: ${rec.draft.subject}`, 160), why: cut(`${rec.why_now} ${rec.why_fit}`, 1000), kind: 'prepared', wall: 'send', channel: 'email',
    objective_key: 'qualified_conversations', exact_payload: exact, target: rec.recipient_contact_id,
    evidence: rec.evidence.slice(0, 12).map(e => ({ label: cut(`${e.kind} source observed ${e.observed_at.slice(0, 10)}`, 500), url: HTTPS.test(e.url) ? e.url : null })),
    close_condition: { event: rec.mode === 'intro' ? 'introduction_permission_requested' : 'outreach_sent', reference: rec.recommendation_id },
    expires_at: trigger ? new Date(Date.parse(trigger.observed_at) + policy.limits.trigger_max_age_days * DAY).toISOString() : null
  }) };
}
const STRATEGY_KINDS = new Set(['qualification_review', 'proof_scope_review', 'paid_proof_delivery_handoff']);
const PAID_KINDS = new Set(['proof_scope_review', 'paid_proof_delivery_handoff']);
/** A full-cycle work item: outward words are send or post, qualification and proof decisions are strategy, the rest is internal prep. */
export function workItemProposal(item) {
  const wall = ['email','linkedin'].includes(item.channel) ? 'send' : item.channel === 'publication' ? 'post' : STRATEGY_KINDS.has(item.kind) ? 'strategy' : 'none';
  const exact = wall === 'none' ? null : item.body;
  if (exact !== null && exact.length > 8000) return { hold: 'payload_too_long' };
  return { proposal: finishProposal({
    proposal_id: `gwp-${seal({ input_id: item.input_id, campaign_id: item.campaign_id, kind: item.kind }).slice(0, 32)}`,
    title: cut(item.title, 160), why: cut(item.internal_notes.slice(0, 2).join(' ') || 'Prepared inside the walls for review.', 1000), kind: 'prepared', wall,
    channel: wall === 'none' ? null : item.channel, objective_key: PAID_KINDS.has(item.kind) ? 'paid_proofs' : ['research_task','research_enrichment','decision_aid'].includes(item.kind) ? null : 'qualified_conversations',
    exact_payload: exact, target: wall === 'send' ? item.recipient_contact_id : wall === 'post' ? item.destination : undefined,
    close_condition: { event: item.closure_event, reference: item.item_id }
  }) };
}

/** The campaign plan points back to its native owner. Its first external
 * action is prepared separately only after this plan has been approved. */
export function campaignProposal(campaign) {
  const { first_action, ...strategy } = campaign;
  const nativeSubject = campaign.ref.startsWith('pilot:') ? `contact:${first_action.recipient_contact_id}` : campaign.ref;
  return { ...finishProposal({
    proposal_id: `gmc-${seal({ ref: campaign.ref, reviewed_at: campaign.reviewed_at }).slice(0,32)}`,
    title: cut(campaign.title ?? campaign.argument, 160), why: cut(`${campaign.argument} Commitment: ${campaign.commitment}. Preparation: ${campaign.preparation}`,1000),
    kind: 'prepared', wall: 'strategy', objective_key: 'qualified_conversations',
    exact_payload: JSON.stringify({ ...strategy, first_action }, null, 2),
    stage: 'plan', parent_proposal_id: null,
    evidence: campaign.sources.slice(0,12).map(s => ({ label: cut(s.label ?? 'Campaign evidence',500), url: s.url })),
    close_condition: { event: 'campaign_plan_accepted', reference: campaign.ref },
  }), subject_ref: nativeSubject };
}

/**
 * A one-person note plan (integration I-03, contact_notes; ENGINE-PROTOCOL.md
 * "Exact approved actions"): an approved plan whose ref is `contact:<id>`.
 * Returns the id, or null for any other plan. A plan that cannot be read is
 * not a note. Pure.
 */
export function noteContact(decision) {
  let v;
  try { v = JSON.parse(decision?.exact_payload ?? 'null'); } catch { return null; }
  const m = /^contact:([0-9a-f-]{36})$/i.exec(String(v?.ref ?? ''));
  return m ? m[1].toLowerCase() : null;
}

/** Whether a prepared action is exactly the note to that person: their id, the plan's own ref, and no asset. Pure. */
export function noteActionOk(action, id) {
  return String(action?.recipient_contact_id ?? '').toLowerCase() === id && action?.source_ref === `contact:${id}` && Array.isArray(action?.assets) && action.assets.length === 0;
}

function tally(values) { return [...values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map())].sort(([a], [b]) => a.localeCompare(b)); }
const holdCode = (prefix, reason) => cut(`${prefix}_${CODE.test(reason) ? reason : 'held'}`, 200);

/** Map the engine's dry outputs to proposals and holds, never proposing a note to someone Advisory holds. */
export function proposalsFrom({ batch = null, snapshot = null, work = null, workSnapshot = null, policy }) {
  const proposals = [], holds = [], activity = [];
  const advisory = new Set([...(snapshot?.deals ?? []), ...(workSnapshot?.deals ?? [])].map(d => d.contact_id));
  let withheld = 0;
  const improvement = batch?.report?.dashboard?.recommendations?.[0];
  if (improvement) proposals.push(improvementProposal(improvement));
  for (const rec of batch?.recommendations ?? []) {
    if (advisory.has(rec.recipient_contact_id) || advisory.has(rec.contact_id)) { withheld++; continue; }
    const r = recommendationProposal(rec, policy);
    if (r.hold) holds.push({ reason: r.hold, detail: 'A prepared note is longer than the protocol allows and stays unproposed.' }); else proposals.push(r.proposal);
  }
  for (const item of work?.items ?? []) {
    if (['email','linkedin'].includes(item.channel) && advisory.has(item.recipient_contact_id)) { withheld++; continue; }
    const r = workItemProposal(item);
    if (r.hold) holds.push({ reason: r.hold, detail: 'A prepared item is longer than the protocol allows and stays unproposed.' }); else proposals.push(r.proposal);
  }
  if (withheld) {
    holds.push({ reason: 'advisory_holds_recipient', detail: `${withheld} prepared note${withheld === 1 ? '' : 's'} withheld because Advisory already holds that person. Advisory's own door carries any note to them.` });
    activity.push(`Withheld ${withheld} prepared note${withheld === 1 ? '' : 's'} because Advisory already holds that person.`);
  }
  for (const [reason, count] of tally((batch?.report?.held ?? []).map(h => h.reason))) holds.push({ reason: holdCode('prospect', reason), detail: `${count} prospect${count === 1 ? '' : 's'} on this page held before drafting.` });
  for (const [reason, count] of tally((work?.held ?? []).map(h => h.reason))) holds.push({ reason: holdCode('work', reason), detail: `${count} engine job${count === 1 ? '' : 's'} held.` });
  const unique = [...new Map(proposals.map(p => [p.proposal_id, p])).values()];
  if (unique.length > 10) holds.push({ reason: 'proposal_cap', detail: `${unique.length - 10} more proposal${unique.length - 10 === 1 ? '' : 's'} wait for a later run; a report carries at most 10.` });
  return { proposals: unique.slice(0, 10), holds, activity };
}

const PILOT_REF = /^pilot:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
/**
 * Pending campaign plans whose Advisory record Control Center no longer
 * holds: prepare-action would refuse each one forever, so they are taken
 * back (1.10.0 withdrawn). Only when the Advisory records are served
 * complete, never one he decided, never one this run proposes again. Pure.
 */
export function deadPlans(context, proposing = new Set()) {
  const cov = (Array.isArray(context?.coverage) ? context.coverage : []).find(c => c?.source === 'advisory');
  if (!cov || cov.available !== true || cov.complete !== true || !Array.isArray(context?.records?.advisory)) return [];
  const held = new Set(context.records.advisory.map(r => String(r?.id ?? '').toLowerCase()));
  return (Array.isArray(context?.feedback) ? context.feedback : [])
    .filter(f => typeof f?.proposal_id === 'string' && f.proposal_id.startsWith(CAMPAIGN_PREFIX) && f.state === 'pending' && !f.decided_at && !proposing.has(f.proposal_id))
    .filter(f => { const m = PILOT_REF.exec(String(f.reference ?? '')); return m && !held.has(m[1].toLowerCase()); })
    .slice(0, 40)
    .map(f => ({ proposal_id: f.proposal_id, reason: 'Its Advisory record is no longer held, so this plan can never run.' }));
}

/** Integration I-07: the one asset an exact email may name, by Control Center's contract. */
const ASSET_LIBRARIES = Object.freeze(['makeyourmindup', 'heartside']);
const ASSET_LINK = /\[[^\]\n]+\]\(asset:1\)/g;
/**
 * Why a prepared action's assets may not go out, or null when they may: none,
 * or (only where `allowed`) exactly one, `{ placeholder: 'asset:1', title,
 * purpose, and one of library_ref | drive_file_id | url }`, named in the body
 * exactly once as `[words](asset:1)` with no other `(asset:` link. Pure.
 */
export function assetsHold(a, { allowed = false } = {}) {
  if (!Array.isArray(a?.assets)) return 'assets_not_a_list';
  const body = typeof a.body === 'string' ? a.body : '';
  const named = (body.match(ASSET_LINK) ?? []).length, any = (body.match(/\(asset:/g) ?? []).length;
  if (!a.assets.length) return any ? 'asset_named_but_none_attached' : null;
  if (!allowed) return 'assets_not_allowed';
  if (a.assets.length > 1) return 'more_than_one_asset';
  const x = a.assets[0];
  if (!x || typeof x !== 'object' || x.placeholder !== 'asset:1') return 'asset_placeholder';
  if (typeof x.title !== 'string' || !x.title.trim() || x.title.length > 200) return 'asset_title';
  if (typeof x.purpose !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(x.purpose)) return 'asset_purpose';
  const refs = ['library_ref', 'drive_file_id', 'url'].filter(k => x[k] !== undefined && x[k] !== null);
  if (refs.length !== 1) return 'asset_source';
  const r = x[refs[0]];
  if (refs[0] === 'library_ref' && !(r && ASSET_LIBRARIES.includes(r.library) && typeof r.path === 'string' && r.path && /^[0-9a-f]{64}$/.test(r.sha256 ?? ''))) return 'asset_source';
  if (refs[0] === 'drive_file_id' && !(typeof r === 'string' && /^[A-Za-z0-9_-]{10,200}$/.test(r))) return 'asset_source';
  if (refs[0] === 'url' && !(typeof r === 'string' && /^https:\/\/[^\s]+$/.test(r))) return 'asset_source';
  if (named !== 1 || any !== 1) return 'asset_named_not_once';
  return null;
}

/** A report carries at most this many activity lines and holds (engine-report.schema.json). */
export const ACTIVITY_MAX = 40, HOLDS_MAX = 40;
// The lines a full report must still carry: the gap line, the AI answers and kits, the switch's lines and the crew's
// (later runs count proof runs from the crew's lines). Audit gm-2, 14 November 2026: the cap had cut the AI-answer lines.
export const KEPT_LINE = /^(?:Gap: |Warm buyers |Sends this (?:London )?week: |Forecast: |Money path: |Market watch: |Day batches: |Answer pages: |Source refresh\. |Meeting coverage |AI answers|AI-answer kits|Switch (?:readiness|route): |Crew (?:lints|checks), |Cold lane: |Pages behind facts since |Asked Control Center what Krish already decided |Recovery plays?:? |Consensus map: |Sentiment counts )/;
// The ported standards' one line each, in shadow beside Control Center's own verdicts (plan section 12).
export const STANDARD_LINE = /^(?:Guest standard|Visibility standard|Room scoring|Pilot machine|Outreach briefs|Ingest gate|Focus playbooks|Suppression|Places and questions), in shadow: |^(?:guestsShadow|visibilityShadow|roomsShadow|pilotsShadow|briefsShadow|qualifyShadow|playsShadow|suppressionShadow|placesShadow): /;

/**
 * Fit the activity lines into `max`, in order. Under the cap nothing changes. Over it, the
 * standards' shadow lines fold into one line naming them, then the latest lines that are not
 * KEPT_LINE go, and the last line says how many went. Pure.
 */
export function fitActivity(lines, max = ACTIVITY_MAX) {
  if (lines.length <= max) return lines;
  let out = lines;
  const standards = out.filter(l => STANDARD_LINE.test(l));
  if (standards.length > 1) {
    const at = out.findIndex(l => STANDARD_LINE.test(l));
    const names = standards.map(l => l.split(/, in shadow: |: /)[0]);
    out = out.filter(l => !STANDARD_LINE.test(l));
    out.splice(at, 0, `In shadow, folded to fit the report: ${names.join(', ')} (${standards.length} lines, each beside Control Center's own verdicts; nothing held).`);
  }
  if (out.length <= max) return out;
  const drop = new Set();
  for (let i = out.length - 1; i >= 0 && out.length - drop.size > max - 1; i--) if (!KEPT_LINE.test(out[i])) drop.add(i);
  const kept = out.filter((_, i) => !drop.has(i)).slice(0, max - 1);
  return [...kept, `${out.length - kept.length} more activity line${out.length - kept.length === 1 ? '' : 's'} did not fit the report's ${max} and ${out.length - kept.length === 1 ? 'was' : 'were'} left out.`];
}

/** Fit the holds into `max`: over it, the last place names the reasons left out, with counts (audit gm-9). Pure. */
export function fitHolds(holds, max = HOLDS_MAX) {
  if (holds.length <= max) return holds;
  // A busy pitch queue used to hide how many warm buyers were blocked and why.
  // Keep each buyer summary in place by dropping later ordinary holds first.
  const drop = new Set();
  for (let i = holds.length - 1; i >= 0 && holds.length - drop.size >= max; i--) {
    if (!holds[i].reason.startsWith('pilot_') && !STANDING_HOLDS.has(holds[i].reason)) drop.add(i);
  }
  const kept = [], left = [];
  holds.forEach((hold, i) => (drop.has(i) || kept.length >= max - 1 ? left : kept).push(hold));
  const counts = {};
  for (const h of left) counts[h.reason] = (counts[h.reason] ?? 0) + 1;
  return [...kept, { reason: 'holds_truncated', detail: `${left.length} more holds did not fit the report's ${max}: ${Object.entries(counts).map(([r, n]) => `${r} ${n}`).join(', ')}.` }];
}

/** Build the report envelope exactly as engine-report.schema.json, then check it against that schema. */
export function buildReport({ run_id, mode, observed_at, source, status, objectives, activity, proposals, events = [], holds, schema_version = SCHEMA_VERSION, origin_candidates = null, withdrawn = null, suppression = null, taxonomy = null, credits_spent = null, found_routes = null, circle = null, mirror = null, engine_state = null, call_prep = null, schema = REPORT_SCHEMA }) {
  // 1.16.0: credits_spent goes out only when this run spent something, and raises the report to the version that carries it.
  const spent = Array.isArray(credits_spent) && credits_spent.length ? credits_spent.slice(0, CREDITS_SPENT_MAX) : null;
  // 1.18.0: found_routes goes out only when there is one, and raises the report to the version that carries it.
  const routes = Array.isArray(found_routes) && found_routes.length ? found_routes.slice(0, FOUND_ROUTES_MAX) : null;
  let version = spent ? laterVersion(schema_version, CREDITS_VERSION) : schema_version;
  if (routes) version = laterVersion(version, FOUND_ROUTES_VERSION);
  // 1.19.0: the circle and the mirror plan go out only when there is one, and raise the report to the version that carries them.
  const people = Array.isArray(circle) && circle.length ? circle.slice(0, 50) : null;
  if (people) version = laterVersion(version, CIRCLE_VERSION);
  if (mirror) version = laterVersion(version, MIRROR_VERSION);
  // 1.20.0: the engine's state and its acks to Krish's instruction, only the fields with an entry, and they raise the report to the version that carries them.
  const state = engine_state ? Object.fromEntries(ENGINE_STATE_KEYS.filter(k => Array.isArray(engine_state[k]) && engine_state[k].length).map(k => [k, engine_state[k]])) : {};
  if (Object.keys(state).length) version = laterVersion(version, ENGINE_STATE_VERSION);
  // 1.24.0: a candidate on one of the four full-funnel paths raises the report to the version that carries them (originCandidates sends one only where pathsFor allows it).
  if (origin_candidates?.some(c => NEXT_PATHS.includes(c?.path))) version = laterVersion(version, PATHS_VERSION);
  // 1.40.0: call prep goes out only when there is one (callPrepField sends one only where takesCallPrep allows it), and raises the report to the version that carries it.
  const preps = Array.isArray(call_prep) && call_prep.length ? call_prep.slice(0, CALL_PREP_MAX) : null;
  if (preps) version = laterVersion(version, CALL_PREP_VERSION);
  // 1.39.0: a cold email action (its `cold.source_line`) is refused in an older report, so one raises the report to it (GET-GOING 1.3).
  if (Array.isArray(proposals) && proposals.some(isColdProposal)) version = laterVersion(version, COLD_VERSION);
  // 1.62.0: a forecast on an objective, an old reading's hold or a day's batch is refused in an older report, so any of them raises the report to it.
  if (objectives.some(o => o.forecast) || holds.some(h => h.reason === 'reading_stale') || proposals.some(p => batchNamed(p.proposal_id))) version = laterVersion(version, BATCH_VERSION);
  // 1.37.0: a follow-up is refused in an older report. 1.64.0: so is a proposal's `facts`.
  if (proposals.some(p => isSilentId(p.proposal_id))) version = laterVersion(version, NOTE_FOLLOW_UP_VERSION);
  if (proposals.some(p => p.facts)) version = laterVersion(version, FACTS_VERSION);
  const body = {
    schema_version: version, engine_id: ENGINE_ID, product_slug: PRODUCT_SLUG, run_id, mode, observed_at, source, status,
    objectives, activity: fitActivity(activity).map(line => ({ line: cut(line, 500), evidence_url: null })),
    proposals, events, holds: fitHolds(holds).map(h => ({ reason: cut(h.reason, 200), detail: h.detail === null || h.detail === undefined ? null : cut(h.detail, 1000), ...(h.reason === 'reading_stale' ? { objective_key: h.objective_key, age_days: h.age_days } : {}) })),
    // 1.10.0: where each unanswered meeting came from, only when there is one to say.
    ...(origin_candidates?.length ? { origin_candidates } : {}),
    // 1.10.0: its own pending plans it takes back, only when there is one.
    ...(withdrawn?.length ? { withdrawn } : {}),
    // Plan section 12, M10: the engine's suppression list and taxonomy, both or neither, only when Control Center serves features.suppression.
    ...(suppression && taxonomy ? { suppression, taxonomy } : {}),
    ...(spent ? { credits_spent: spent } : {}),
    // Routes answered lookups found, only where Control Center records them (features.found_routes) and only when there is one.
    ...(routes ? { found_routes: routes } : {}),
    // The circle lane's people and the AI mirror's questions, only where Control Center serves them (features.circle, features.mirror).
    ...(people ? { circle: people } : {}),
    ...(mirror ? { mirror } : {}),
    // Krish's instruction and the engine's state (1.20.0), only where the directive says features.engine_state.
    ...state,
    // Call prep for each meeting tomorrow, shown on its card in Pipeline (1.40.0), only where Control Center takes it.
    ...(preps ? { call_prep: preps } : {})
  };
  const report = { ...body, payload_sha256: reportDigest(body) };
  const errors = schemaErrors(schema, report);
  if (errors.length) throw new DispatchError('report_invalid');
  return report;
}

export function errorCode(error, phase) {
  if (error instanceof DispatchError) return error.code;
  const s = error?.status;
  if (s === 401) return 'unauthorized';
  if (s === 403) return 'forbidden';
  if (s === 409) return error.code === 'engine_inactive' ? 'engine_inactive' : `${phase}_conflict`;
  if (s === 413) return 'report_too_large';
  if (s === 429) return 'rate_limited';
  if (s === 400) return `${phase}_rejected`;
  if (s === 404) return `${phase}_not_found`;
  if (Number.isInteger(s) && s >= 500) return 'server_error';
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return 'timeout';
  return `${phase}_unavailable`;
}

/** Found routes as the report carries them: at most FOUND_ROUTES_MAX, each the subject, the route and the result it was read from. Pure. */
export const FOUND_ROUTES_MAX = 40;
/** The refusal reasons ENGINE-PROTOCOL.md names for found routes at 1.18.0. Any other key is counted as `unlisted`, never repeated. */
export const FOUND_ROUTE_REASONS = new Set(['duplicate_in_report', 'request_not_found', 'request_not_answered', 'subject_mismatch', 'source_not_in_evidence', 'address_not_in_evidence', 'url_not_in_evidence', 'not_a_route_address', 'personal_without_booking_words', 'form_for_non_stage', 'form_not_same_site', 'form_not_readable', 'subject_not_found', 'not_a_guest', 'would_overwrite', 'address_on_another_contact', 'store_failed']);
const tallyOf = n => Number.isInteger(n) && n >= 0 ? n : null;
/**
 * Whether a run may send found_routes: Control Center records them (features.found_routes), serves the version that
 * carries them (1.18.0), and the report schema copied here has the field. Pure.
 */
export function takesFoundRoutes(capabilities, schema = REPORT_SCHEMA) {
  return capabilities?.features?.found_routes === true && Array.isArray(capabilities?.schema_versions) && capabilities.schema_versions.includes(FOUND_ROUTES_VERSION) && !!schema?.properties?.found_routes;
}
/**
 * Control Center's answer to the found routes a report carried (1.18.0, the acceptance's found_routes), as counts only:
 * recorded, already on record, and refused by reason. A reason the protocol does not name (a later 1.x one, or a malformed
 * key) is counted under `unlisted`, so the total stays true and no foreign string is repeated. It never repeats an address
 * or a page, and an answer it cannot read is said to be unread, never counted as none. Null when the report carried no routes. Pure.
 */
export function foundRoutesAnswer(sent, answer) {
  if (!sent) return null;
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return { state: 'unread', line: `Found routes: ${sent} sent; Control Center's answer could not be read, so none is counted as recorded or refused.` };
  if (answer.error === 'found_routes_unrecorded') return { state: 'unrecorded', line: `Found routes: ${sent} sent; Control Center's recorder failed this run (found_routes_unrecorded), so none was recorded and the report still stands.` };
  const recorded = tallyOf(answer.recorded), already = tallyOf(answer.already);
  let refused = null;
  if (answer.refused && typeof answer.refused === 'object' && !Array.isArray(answer.refused)) {
    refused = {};
    for (const [reason, n] of Object.entries(answer.refused)) {
      if (!tallyOf(n)) continue;
      const key = FOUND_ROUTE_REASONS.has(reason) ? reason : 'unlisted';
      refused[key] = (refused[key] ?? 0) + n;
    }
    refused = Object.fromEntries(Object.entries(refused).sort(([a], [b]) => a.localeCompare(b)));
  }
  if (recorded === null || already === null || refused === null) return { state: 'unread', line: `Found routes: ${sent} sent; Control Center's answer could not be read, so none is counted as recorded or refused.` };
  const dry = answer.dry_run === true;
  const refusedTotal = Object.values(refused).reduce((a, n) => a + n, 0);
  const why = refusedTotal ? ` (${Object.entries(refused).map(([reason, n]) => `${reason} ${n}`).join(', ')})` : '';
  return {
    state: dry ? 'dry_run' : 'answered', sent, recorded, already, refused,
    line: `Found routes: ${sent} sent; ${dry ? `a dry run, nothing written: ${tallyOf(answer.checked) ?? sent} checked` : `${recorded} recorded, ${already} already on record`}, ${refusedTotal} refused${why}.`
  };
}
export function foundRoutesField(found) {
  return (Array.isArray(found) ? found : []).slice(0, FOUND_ROUTES_MAX).map(f => ({ subject_ref: f.subject_ref, kind: f.kind, ...(f.kind === 'email' ? { address: f.address } : { url: f.url }), source_url: f.source_url, request_id: f.request_id }));
}
const mergeResearch = (fresh, known) => [...fresh, ...known.filter(r => !fresh.some(f => f.request_id === r.request_id))];

/**
 * The five rows (playbook 11): amplifiers and close ties gone quiet from the
 * context, signals from his buyers through the research desk, every action
 * written from the canon read this run. Live runs ask Control Center to
 * collect (at most two rounds: the first of up to RESEARCH_ROUND, sent ten a
 * request, the second of up to ten, both cut to the searches left of the
 * desk's daily cap by searchesLeft and withinSearches); a synthetic run
 * asks for nothing. Counts only leave this function for the printed outcome.
 */
export async function fiveRows({ cc, context, directive, capabilities, mode, refreshOnly = false, at, clock, canonReader = readCanon, wordFiles = engineFiles, recordReader = readRecord, briefs = false, pitches = false, caps = STAGE_CAPS, wins = null, sourcing = [], shown = null, morningCheck = morningQa, gate = null, history = null, coldEligibility = undefined, ownProfile = null, asksBatch = null, offerRuled = false, draftBounds = null, reportSchema = REPORT_SCHEMA, factsSwitch = false, jonnyDrafts = false, factPages = [], reports = null }) {
  // 1.7.0: the title shares the card with the line under it, so it is shorter.
  const titleMax = briefs ? TITLE_MAX_BRIEF : TITLE_MAX;
  const holds = [], activity = [], counts = { prepared: 0, held: 0, research_asked: 0, research_answered: 0, lookups_asked: 0, sourcing_asked: 0 };
  let canon, files;
  try { canon = await canonReader(); files = [...canon.files, ...await wordFiles()]; }
  catch (error) {
    holds.push({ reason: error instanceof CanonError ? error.code : 'canon_unavailable', detail: "Mindmake's canon could not be read from its own repository this run, so no row action was written. Nothing falls back to an older copy." });
    return { proposals: [], holds, activity, counts };
  }
  let ctx = context;
  let research = Array.isArray(ctx.research) ? [...ctx.research] : [];
  // The page behind each public fact (Ruling, Krish, 2026-12-28; src/stages/facts.mjs), only where this engine's own switch is on and Control Center takes it: a note
  // then says a public fact only with a sentence copied from a stored page, and a lane whose facts can have none waits.
  const factsOn = takesFacts(capabilities, reportSchema, factsSwitch);
  // The searches for those pages are kept apart from the rest of the research (src/stages/factsearch.mjs), so while the switch is off no lane reads one.
  let quoting = factsOn, pages = factPages;
  const withPages = r => (quoting && pages.length ? [...pages, ...r] : r);
  const quotesOf = r => (quoting ? quoteReader({ research: withPages(r), at }) : null);
  const waiting = { n: 0 };
  const waits = (lane, counted = false) => { if (!quoting || !lane) return lane; if (counted) waiting.n += lane.rows.length; return { ...lane, rows: [], ...(lane.counts ? { counts: { ...lane.counts, proposed: 0 } } : {}) }; };
  // Everyone he skipped on his phone and who is still away is written to by no row (src/stages/skips.mjs).
  const away = [...skippedPeople(ctx.records?.drafts, at).keys()];
  // The caps come from the week spec in force (src/crew/compile.mjs): today's unless he signed others.
  // Openings are written by the desk wherever it is open this run (src/stages/openings.mjs): a catch-up or an invite without a passing one is held.
  const openingsRequired = mode === 'live' && capabilities?.features?.research === true;
  // Written by Claude with no web search where the desk serves `write` (krishanraja/control-center#659; Ruling, Krish, 2026-11-06); a cited answer otherwise.
  const openingKind = Array.isArray(capabilities?.research?.kinds) && capabilities.research.kinds.includes('write') ? 'write' : 'question';
  // Row people with no address are looked up where Control Center records a route for any contact (features.person_routes, krishanraja/control-center#656).
  const personRoutes = mode === 'live' && capabilities?.features?.person_routes === true && capabilities?.features?.research === true;
  // His own posts are read only where the research desk advertises both kinds they need (GET-GOING 1.4, own-post-engagers); held otherwise, consumer-pending.
  const ownProfileRead = ownPostsProfile({ mode, capabilities, profile: ownProfile });
  // 5.13: deals gone quiet become catch-ups only where Control Center serves them in detail (features.deals_detail, protocol 1.30.0).
  const dealCatchups = capabilities?.features?.deals_detail === true;
  // Plan item A2: a company's own site, read free by the desk once Control Center lists `company_read` among its research kinds,
  // for someone about to be written to whose opening has nothing of their own to cite (src/stages/company.mjs).
  const companyReads = openingsRequired && takesCompanyRead(capabilities);
  const amplifiersFirst = amplifierRows({ context: ctx, weekGoals: directive.week_goals, canon, files, at, titleMax, fitFloor: caps.fit_floor, wins, openingsRequired, personRoutes, openingKind, dealCatchups, companyReads, quotes: quotesOf(research) });
  // GET-GOING 1.3: the cold lane, only where Control Center serves cold email at 1.39.0 and the full card (src/stages/cold.mjs).
  // Its notes are REACH OUT rows in his own box, at most three a New York day, under the week spec's REACH OUT cap when tighter.
  const coldOn = takesCold(capabilities) && pitches;
  const coldFiles = [...files, { repo: ENGINE_REPO, path: COLD_WORD_FILE, sha: blobSha(COLD_WORD_TEXT) }, { repo: ENGINE_REPO, path: 'src/stages/openings.mjs', sha: blobSha(MORNING_WORD_TEXT[MORNING_WORD_FILES.indexOf('src/stages/openings.mjs')]) }].slice(0, 8);
  const coldCap = caps.rows.reach_out?.on === false ? 0 : caps.rows.reach_out?.max;
  const coldArgs = (r, taken) => ({ context: ctx, research: r, gate, canon, at, taken, history, capabilities, files: coldFiles, titleMax, weekGoals: directive.week_goals, cap: coldCap, quotes: quotesOf(r), ...(coldEligibility ? { eligibility: coldEligibility } : {}) });
  // Ruling (Krish, 2026-10-28): who is in his network is Control Center's routes[id].in_network, read only where it says it serves it.
  const networkRoutes = capabilities?.features?.network_routes === true;
  const record = pitches ? await recordReader() : null;
  // 1.10.0: notes asking a booked show for the brief link, only where Control Center drafts them.
  const showNotes = capabilities?.features?.show_notes === true && Array.isArray(capabilities?.schema_versions) && capabilities.schema_versions.includes('1.10.0');
  // The research the pitches read is this run's too: a lookup the desk answered this run gives its route in the same run.
  const pitchArgs = (c, r = c?.research) => ({ context: c, weekGoals: directive.week_goals, canon, record, files, at, titleMax, caps: caps.pitches, showNotes, networkRoutes, wins, research: r, shown, openingsRequired, openingKind, quotes: quotesOf(r) });
  const pitchedFirst = pitches ? pitchRows(pitchArgs(ctx)) : null;
  // The Monday five, live (Ruling, Krish, 2026-11-13; src/stages/pilots.mjs): Advisory's listed buyers on his two closest tiers,
  // on REACH OUT in his own box. One ask a person: anyone another row proposes this run, or asks the desk to write to, is
  // skipped before anything is spent on them (othersThisRun). Their trigger questions and notes join the round.
  const isOpening = r => typeof r?.request_id === 'string' && r.request_id.startsWith('open:');
  const othersFirst = othersThisRun({
    rows: [...amplifiersFirst.rows, ...waits(signalRows({ context: ctx, research, weekGoals: directive.week_goals, canon, files, at, titleMax, coldLane: coldOn })).rows, ...(pitchedFirst?.krishRows ?? [])],
    openings: [...amplifiersFirst.research, ...(pitchedFirst?.openings ?? [])].filter(isOpening), proposals: pitchedFirst?.proposals ?? [],
  });
  const pilotArgs = (r, taken) => ({ context: ctx, canon, revenueByRef: capabilities?.features?.revenue_by_ref === true, research: r, at, files, titleMax, lane: caps.rows.reach_out, taken, required: openingsRequired, kind: openingKind, weekGoals: directive.week_goals, fitFloor: caps.fit_floor, companyReads, quotes: quotesOf(r) });
  const pilotsFirst = pilotRows(pilotArgs(research, othersFirst));
  // The cold lane's first pass: what it would ask the desk for, so its research joins this run's bounded round.
  const coldFirst = coldOn ? coldRows(coldArgs(research, new Set([...othersFirst, ...othersThisRun({ rows: pilotsFirst.rows })]))) : null;
  // AEO's off-site places with nobody held there want the desk's free read of their site, last in the round (src/stages/offsite.mjs).
  const citedServed = capabilities?.features?.ai_answers_detail === true;
  const offsiteFirst = citedServed && companyReads ? offsiteRows({ standing: directive.ai_answers, context: ctx, canon, files, at, research, deskReads: true }) : null;
  // The trigger questions the desk took this run: the row's own pass reads them back as asked, so they are counted here.
  let pilotAsked = 0;
  let pitchOpenings = [];
  let lookups = { requests: [], waiting: 0, asked_today: 0, by: { stages: 0, podcasts: 0, guests: 0 } };
  if (!refreshOnly && mode === 'live' && capabilities?.features?.research === true) {
    // A stage, show or guest held only for want of an address asks the desk to find it in the same run (C2), up to LOOKUPS_PER_RUN, first in the round.
    if (pitchedFirst) { lookups = pitchedFirst.lookups; pitchOpenings = pitchedFirst.openings ?? []; }
    // The engine's own asks first (an address a pitch lacks, a cited reach, a profile for a card too thin to show), then the signals' collection.
    // A pool that has stood still asks for new shows and stages after the addresses (C4, src/stages/momentum.mjs).
    // The first round carries up to RESEARCH_ROUND, sent RESEARCH_BATCH at a time (Control Center takes 1 to 10 a request).
    // Searches are cut to what is left of the desk's day (40 for Mindmake): a refill run never spends the sourcing and reach searches on lookups.
    const lookupIds = new Set(lookups.requests.map(r => r.request_id));
    let left = searchesLeft({ capabilities, research: [...pages, ...research], at });
    const sourcingIds = new Set(sourcing.map(r => r.request_id));
    const fit = list => { const kept = withinSearches(list, lookupIds, left, sourcingIds); left -= kept.filter(r => r.kind === 'search').length; return kept; };
    // The circle lane's daily questions come after the addresses and the sourcing (Ruling, Krish, 2026-11-05), only where Control Center files what they find.
    // A signed asks-only week (GET-GOING 1.11) pauses the circle lane with every other lane: no question asked, nobody sent.
    const circleAsks = takesCircle(capabilities, REPORT_SCHEMA) && !caps.asks?.only ? circleRequests({ research, at }) : [];
    // The openings come straight after the lookups (Ruling, Krish, 2026-10-31: lookups first in the round); any the round cannot take go in the next.
    const openings = [...pitchOpenings, ...amplifiersFirst.research.filter(isOpening), ...pilotsFirst.research.filter(isOpening)];
    // A warm buyer's trigger question comes straight after the lookups, ahead of the openings, the row people's lookups and every
    // profile, reach and channel question: at most five, and a reason found in this round gets its note in the next (U5).
    const pilotAsks = pilotsFirst.research.filter(r => !isOpening(r));
    // Row people's lookups come after the pitches' and invites' (Ruling, Krish, 2026-10-31), PERSON_LOOKUPS_PER_RUN a run.
    const personLookups = personRoutes ? lookupRequests({ guests: amplifiersFirst.lookups ?? [], research, at, max: PERSON_LOOKUPS_PER_RUN }).requests : [];
    if (personRoutes) counts.person_lookups_asked = 0;
    // The company reads come after the warm buyers' trigger questions and before the openings, at most five a run inside the desk's day:
    // the warm buyers' first, then the close ties'. A site read in the first round lets its opening be asked in the second.
    const reads = companyReads ? companyReadRequests({ wants: [...(pilotsFirst.company_reads ?? []), ...(amplifiersFirst.company_reads ?? []), ...(coldFirst?.company_reads ?? []), ...(offsiteFirst?.company_reads ?? [])], research, at, capabilities }) : [];
    // A qualified cold prospect with nothing specific on file asks once, after the row people's lookups (GET-GOING 1.3).
    const coldAsks = coldFirst?.research ?? [];
    if (reads.length) { counts.company_reads_asked = 0; counts.company_reads_answered = 0; }
    // Control Center refuses a whole call for one bad request (an id twice, 400; an id asked before in other words, 409),
    // so a request is sent once in a round, by its id and by its words about one person (the warm buyers' and the amplifier
    // rows' profile question for the same person is one question), and a call it refuses is asked one request at a time:
    // a refusal holds only its own row, never the round.
    const once = list => { const ids = new Set(), words = new Set(); return list.filter(r => { const w = `${r?.subject_ref}|${r?.kind}|${r?.query}`; if (ids.has(r?.request_id) || words.has(w)) return false; ids.add(r?.request_id); words.add(w); return true; }); };
    const refused = [];
    const ask = async batch => {
      try { return await cc.research(batch); }
      catch (error) {
        if (![400, 409].includes(error?.status)) throw error;
        if (batch.length === 1) { refused.push(batch[0]); return []; }
        const got = [];
        for (const r of batch) got.push(...await ask([r]));
        return got;
      }
    };
    // A trigger question counts as asked this run only when the desk ran it now: a replay of a stored answer is not a new question.
    const ranNow = r => r.status !== 'over_cap' && Date.parse(r.requested_at ?? '') >= Date.parse(at) - 15 * 60000;
    let pending = fit(roundOf(once([...lookups.requests, ...pilotAsks, ...reads, ...openings, ...personLookups, ...coldAsks, ...sourcing, ...circleAsks, ...amplifiersFirst.research.filter(r => !isOpening(r)), ...ownPostRequests({ research, at, profile: ownProfileRead }), ...signalRequests({ voices: ctx.voices, research, at })]), sourcingIds, RESEARCH_ROUND));
    // Sourcing keeps its places in the round and in the searches left (Ruling, Krish, 2026-12-27), so only a day with no search
    // left cuts it. Counted, and a hold when none got in.
    if (sourcing.length) {
      counts.sourcing_cut = sourcing.filter(r => !pending.includes(r)).length;
      if (counts.sourcing_cut === sourcing.length) holds.push({ reason: 'sourcing_squeezed', detail: `The pool has stood still, but the ${sourcing.length} search${sourcing.length === 1 ? '' : 'es'} for new shows and stages had none of the desk's searches left today, so none was asked.` });
    }
    let down = false;
    for (let round = 0; round < 2 && pending.length && !down; round++) {
      for (let i = 0; i < pending.length; i += RESEARCH_BATCH) {
        const batch = pending.slice(i, i + RESEARCH_BATCH);
        try {
          const got = await ask(batch);
          const took = new Set(got.map(r => r.request_id)), sent = batch.filter(r => took.has(r.request_id));
          counts.research_asked += sent.length;
          counts.research_answered += got.filter(r => r.status === 'answered').length;
          pilotAsked += got.filter(r => pilotAsks.some(q => q.request_id === r.request_id) && ranNow(r)).length;
          if (reads.length) { counts.company_reads_asked += sent.filter(r => reads.includes(r)).length; counts.company_reads_answered += got.filter(r => r.status === 'answered' && reads.some(q => q.request_id === r.request_id)).length; }
          if (coldAsks.length) counts.cold_asked = (counts.cold_asked ?? 0) + sent.filter(r => coldAsks.includes(r)).length;
          if (round === 0) { if (personRoutes) counts.person_lookups_asked += sent.filter(r => personLookups.includes(r)).length; counts.lookups_asked += sent.filter(r => lookups.requests.includes(r)).length; counts.sourcing_asked += sent.filter(r => sourcing.includes(r)).length; counts.circle_asked = (counts.circle_asked ?? 0) + sent.filter(r => circleAsks.includes(r)).length; }
          research = mergeResearch(got, research);
        } catch {
          holds.push({ reason: 'research_unavailable', detail: 'Control Center could not run the lookups asked for this run; rows use what was already known.' });
          down = true;
          break;
        }
      }
      const askedIds = new Set([...research.map(r => r.request_id), ...refused.map(r => r.request_id)]);
      // A trigger the desk found this round gets its note asked for in the next, so a warm buyer can be written to in the same run;
      // a trigger question the first round had no room for is carried into the next.
      const pilotNotes = pilotRows(pilotArgs(research, othersFirst)).research.filter(r => isOpening(r) && !openings.some(o => o.request_id === r.request_id));
      // A close tie whose opening had nothing to cite in the first round, and whose company's site was read there, gets its opening asked now.
      const siteNotes = reads.length ? amplifierRows({ context: ctx, weekGoals: directive.week_goals, canon, files, at, titleMax, fitFloor: caps.fit_floor, wins, research: mergeResearch(research, ctx.research ?? []), openingsRequired, personRoutes, openingKind, dealCatchups, quotes: quotesOf(mergeResearch(research, ctx.research ?? [])) })
        .research.filter(r => isOpening(r) && !openings.some(o => o.subject_ref === r.subject_ref)) : [];
      pending = fit(once([...[...openings, ...pilotNotes, ...siteNotes, ...pilotAsks, ...reads, ...coldAsks].filter(r => !askedIds.has(r.request_id)), ...ownPostRequests({ research, at, profile: ownProfileRead }), ...signalRequests({ voices: ctx.voices, research, at })]).slice(0, RESEARCH_ROUND));
    }
    // The openings are asked for until each close tie has one. Control Center's context holds only the last fourteen days of
    // answers, so every run asked again for the same best-ranked ones and stopped there: nobody below them, and no second try
    // at one that broke a rule, was ever reached (found 31 December 2026).
    for (let pass = 0; pass < OPENING_PASSES && !down; pass++) {
      const had = new Set([...research.map(r => r.request_id), ...refused.map(r => r.request_id)]);
      const missing = once(amplifierRows({ context: ctx, weekGoals: directive.week_goals, canon, files, at, titleMax, fitFloor: caps.fit_floor, wins, research: mergeResearch(research, ctx.research ?? []), openingsRequired, personRoutes, openingKind, dealCatchups, quotes: quotesOf(mergeResearch(research, ctx.research ?? [])) })
        .research.filter(r => isOpening(r) && !had.has(r.request_id)));
      if (!missing.length) break;
      let spent = false;
      for (let i = 0; i < missing.length && !spent && !down; i += RESEARCH_BATCH) {
        try {
          const got = await ask(missing.slice(i, i + RESEARCH_BATCH));
          counts.research_asked += got.length;
          counts.research_answered += got.filter(r => r.status === 'answered').length;
          counts.openings_more = (counts.openings_more ?? 0) + got.filter(r => r.status === 'answered').length;
          research = mergeResearch(got, research);
          spent = !got.length || got.some(r => r.status === 'over_cap');
        } catch { down = true; holds.push({ reason: 'research_unavailable', detail: 'Control Center could not write the rest of the opening lines this run; rows use what was already known.' }); }
      }
      if (spent) break;
    }
    if (refused.length) holds.push({ reason: 'research_refused', detail: `${refused.length} research request${refused.length === 1 ? '' : 's'} Control Center refused ${refused.length === 1 ? 'was' : 'were'} left out, each holding only its own row; the rest of the round ran.` });
    // Someone filed this run has no routes in the context read before it: read it again once.
    if (research.some(r => r.kind === 'person_route' && r.status === 'answered' && !(ctx.research ?? []).some(x => x.request_id === r.request_id))) {
      try { ctx = withSkips(withOwnIds(takePages(validateStrategicRead(await cc.context(), 'context', clock())).context, { jonny: jonnyDrafts }), { capabilities, today: londonDate(at) }).context; research = mergeResearch(research, ctx.research ?? []); }
      catch { holds.push({ reason: 'context_reread_unavailable', detail: 'People found this run get their row on the next run.' }); }
    }
  }
  // Every lane that writes, read as one pass, so who is about to be written to is known before the pages behind the facts are looked for.
  const writeAll = () => {
    const amplifiers = amplifierRows({ context: ctx, weekGoals: directive.week_goals, canon, files, at, titleMax, fitFloor: caps.fit_floor, wins, research: mergeResearch(research, ctx.research ?? []), openingsRequired, personRoutes, openingKind, dealCatchups, quotes: quotesOf(mergeResearch(research, ctx.research ?? [])) });
    // A public comment is on a site nobody can read a page of, so where a fact needs its page a reply to one waits.
    const signals = waits(signalRows({ context: ctx, research, weekGoals: directive.week_goals, canon, files, at, titleMax, coldLane: coldOn }), true);
    // 1.9.0: pitches for Jonny's box, after the rows he presses himself: guests
    // invited onto his own shows and podcasts on visibility, stages to speak on
    // on events. With them, the forms of stages that asked, for his Submit. An
    // older Control Center gets none.
    const pitched = pitches ? pitchRows(pitchArgs(ctx, mergeResearch(research, ctx.research ?? []))) : { proposals: [], krishRows: [], held: [], stageHeld: [], inviteHeld: [], formHeld: [], notesHeld: [], jonny: null, found: [], lookups: null };
    // Someone in his network goes on his own rows instead, ranked with the rest; one person already on a row keeps that row.
    const onRows = new Set([...amplifiers.rows, ...signals.rows].map(e => e.proposal.target));
    const krishRows = (pitched.krishRows ?? []).filter(e => !onRows.has(e.proposal.target));
    const sameRow = (pitched.krishRows ?? []).length - krishRows.length;
    // A warm buyer is never someone another row proposes this run, asks the desk to write to, or Jonny writes to this run.
    const others = othersThisRun({ rows: [...amplifiers.rows, ...signals.rows, ...krishRows], openings: [...amplifiers.research, ...(pitched.openings ?? [])].filter(isOpening), proposals: pitched.proposals });
    const pilots = pilotRows(pilotArgs(mergeResearch(research, ctx.research ?? []), others));
    // 5.14: a page AI assistants cite first for a Mindmake buyer question, at a company whose person is served with an address,
    // is one REACH OUT note in his own box; only where Control Center serves AEO's cited pages (features.ai_answers_detail, 1.26.0).
    // What an assistant cites first is this engine's own reading, on no page he could quote, so it waits the same way.
    const cited = citedServed ? waits(citedRows({ standing: directive.ai_answers, context: ctx, canon, files, at, weekGoals: directive.week_goals, titleMax, fitFloor: caps.fit_floor,
      taken: new Set([...[...amplifiers.rows, ...signals.rows, ...krishRows, ...pilots.rows].map(e => e.proposal.target), ...away]) }), true) : null;
    // AEO's off-site places (Ruling, Krish, 2026-12-15): a person held there with an address gets the route's REACH OUT note, inside what CITED_PER_RUN leaves.
    const offsite = citedServed ? waits(offsiteRows({ standing: directive.ai_answers, context: ctx, canon, files, at, research: mergeResearch(research, ctx.research ?? []), deskReads: companyReads, weekGoals: directive.week_goals, titleMax, fitFloor: caps.fit_floor,
      taken: new Set([...[...amplifiers.rows, ...signals.rows, ...krishRows, ...pilots.rows, ...(cited?.rows ?? [])].map(e => e.proposal.target), ...away]), max: Math.max(0, CITED_PER_RUN - (cited?.rows.length ?? 0)) }), true) : null;
    // One follow-up to somebody in his network who has not answered in 14 days (Ruling, Krish, 2026-12-28; src/stages/silence.mjs).
    const silentFrom = mergeResearch(research, ctx.research ?? []);
    const silent = briefs ? silentRows({ context: ctx, capabilities, canon, research: withPages(silentFrom), at, files: coldFiles, titleMax, weekGoals: directive.week_goals, factsOn: quoting,
      taken: new Set([...others, ...othersThisRun({ rows: [...pilots.rows, ...(cited?.rows ?? []), ...(offsite?.rows ?? [])] })]) }) : { rows: [], held: [] };
    // GET-GOING 1.3: the cold lane, last, with this run's research: never anyone another lane writes to this run.
    const cold = coldOn ? coldRows(coldArgs(mergeResearch(research, ctx.research ?? []), new Set([...others, ...othersThisRun({ rows: [...pilots.rows, ...(cited?.rows ?? []), ...(offsite?.rows ?? [])] })]))) : null;
    return { amplifiers, signals, pitched, krishRows, sameRow, pilots, cited, offsite, silent, cold };
  };
  // The search for the page behind each fact (Ruling, Krish, 2026-12-28; src/stages/factsearch.mjs), only where Control Center offers it and the running count can
  // be read. While facts are off it asks about the people this run's finished messages from his own box go to, below. Where they are on, a message needs its page
  // before it is written, so it asks here, about those a pass without quotes writes to in rank, then the cold lane's, then those it asks an opening for.
  const looking = !refreshOnly && mode === 'live' && takesFactSearch(capabilities);
  if (looking && !Array.isArray(reports)) activity.push(NO_COUNT_LINE);
  const lookFor = async targets => {
    const on = mergeResearch(research, ctx.research ?? []), who = new Map(coldCandidates({ context: ctx, research: on }).map(c => [c.id, c]));
    const people = targets.filter(t => typeof t === 'string').map(t => t.toLowerCase()).filter(t => !away.includes(t)).map(id => ({ id, name: who.get(id)?.name ?? '', company: who.get(id)?.company ?? '' }));
    const found = await findPages({ cc, people, pages, research: on, room: factRoom(capabilities, ctx), at });
    pages = found.pages; counts.fact_pages = found.counts;
    activity.push(factLine({ counts: found.counts, before: factTotals(reports), today: londonDate(at) }));
  };
  if (looking && factsOn && Array.isArray(reports)) {
    quoting = false;
    const w = writeAll();
    quoting = true;
    await lookFor([...rankRows([...w.amplifiers.rows, ...w.signals.rows, ...w.krishRows, ...w.pilots.rows, ...(w.cited?.rows ?? []), ...(w.offsite?.rows ?? []), ...w.silent.rows], caps.rows, typeof shown === 'function' ? shown : null).kept.map(p => p.target),
      ...(w.cold?.rows ?? []).map(e => e.proposal.target), ...othersThisRun({ openings: [...w.amplifiers.research, ...w.pilots.research, ...(w.pitched.openings ?? [])].filter(isOpening) })]);
  }
  // Read again with this run's research, so an opening the desk wrote in this run is used in this run.
  const { amplifiers, signals, pitched, krishRows, sameRow, pilots, cited, offsite, silent, cold } = writeAll();
  const citedNow = citedLine(cited, citedServed), offsiteNow = offsiteLine(offsite, citedServed);
  if (citedNow) activity.push(citedNow);
  if (offsiteNow) activity.push(offsiteNow);
  counts.cited = cited ? cited.counts.proposed : null;
  counts.offsite = offsite ? offsite.counts.proposed : null;
  // A note of his still unsent in his Gmail is redrafted in the new words under its own id (Krish, 2026-11-16), so it is not rotated behind the unseen.
  const unsentMorning = new Set((Array.isArray(ctx?.records?.drafts) ? ctx.records.drafts : []).filter(d => d?.job === 'morning' && ownId(d) !== null && !['sent_at', 'replied_at', 'booked_at', 'bounced_at', 'opted_out_at', 'binned_at'].some(k => d[k] != null)).map(ownId));
  const { kept, dropped, off, rested } = rankFree([...amplifiers.rows, ...signals.rows, ...krishRows, ...pilots.rows, ...(cited?.rows ?? []), ...(offsite?.rows ?? []), ...silent.rows], caps.rows, typeof shown === 'function' ? id => (unsentMorning.has(id) ? 0 : shown(id)) : shown, { drafts: ctx?.records?.drafts, at: at ?? ctx?.observed_at ?? null });
  if (rested) holds.push({ reason: 'row_resting', detail: `${rested} ${rested === 1 ? 'person' : 'people'} left off the rows: a note for them was sent from Krish's box or cleared unsent in the last ${REST_DAYS} days, so nothing new can be drafted for them yet.` });
  // A stage that asked leads its row, one tap from done: the people ranked on that row come after its forms (at most two a row).
  const lead = {};
  for (const p of pitched.proposals.filter(isForm)) lead[p.row] = (lead[p.row] ?? 0) + 1;
  const drafted = kept.map(p => finishProposal({ ...p, rank: p.rank + (lead[p.row] ?? 0) }));
  // Cold notes rank after REACH OUT's own rows and pass every check below, the morning QA and the voice check included.
  const reachRanks = drafted.filter(p => p.row === 'reach_out').map(p => p.rank);
  const coldFrom = Math.max(lead.reach_out ?? 0, ...reachRanks);
  drafted.push(...(cold?.rows ?? []).map(({ proposal: { name, ...p } }, i) => finishProposal({ ...p, rank: coldFrom + i + 1 })));
  drafted.push(...pitched.proposals.map(finishProposal));
  // GET-GOING 1.11: Lane A, Krish's personal asks, only from a week spec he signed and a batch Control Center serves (features.lane_a).
  // Each note passes every wall below: the same words, a broken sentence, the morning QA with his approved offer lines, and the voice check.
  // His ask wins: another email this run to the same person is dropped, so nobody gets two notes from him in one morning.
  const askRun = asksBatch ? askRows({ batch: asksBatch, context: ctx, caps: caps.asks ?? NO_ASKS, at, talkOn: talkLinkOn({ offerRuled }) }) : null;
  if (askRun?.rows.length) {
    const { kept: others, left: gave } = leaveForAsks(drafted, askRun.rows);
    drafted.splice(0, drafted.length, ...others);
    if (gave) holds.push({ reason: 'row_lane_a_person', detail: `${gave} other email${gave === 1 ? '' : 's'} this run left out: ${gave === 1 ? 'its person has' : 'their people have'} a Lane A ask.` });
    drafted.push(...askRun.rows.map(finishProposal));
  }
  // GET-GOING M1: a box over the bound Krish set takes no new draft; no bound is set until he sets one (config/policy.json).
  const stop = backlogStop({ proposals: drafted, drafts: ctx?.records?.drafts, bounds: draftBounds });
  if (stop.held.size) { drafted.splice(0, drafted.length, ...drafted.filter(p => !stop.held.has(p.proposal_id))); holds.push(...stop.holds); }
  // No two emails in one run are the same words with a name swapped (Krish, 2026-11-06): the lower-ranked one is held.
  // A warm buyer's note is fixed text around the desk's one sentence: its fixed sentences are frame for those notes only, never for any other email.
  // A Lane A note's approved offer lines are the same in every note by design, so they are not counted (GET-GOING 1.11).
  const same = new Set(sharedBodies(drafted, { frame: warmFrame(canon), framed: isWarmProposal, fixedOf: p => (asksBatch && isAskProposal(p) ? asksBatch.approved_lines : isSilentId(p.proposal_id) ? SILENT_FIXED : []) }).map(d => d.proposal_id));
  // Every sentence built from a card fact is read before it is proposed: an email with a broken one is held (Control Center's reads of 6 November).
  const broken = brokenEmails(drafted.filter(p => !same.has(p.proposal_id)));
  const brokenIds = new Set(broken.map(b => b.proposal_id));
  // The morning drafts' QA (15 November 2026): an email for his own box is held when a claim in it is on neither the person's nor the
  // company's record; a message over 80 words is only counted until MORNING_LENGTH_HOLDS turns on (Ruling, Krish, 2026-11-15)
  // (src/stages/morning.mjs). The research answered this run is part of the record.
  const qaContext = { ...ctx, research: withPages(mergeResearch(research, ctx.research ?? [])) };
  const toCheck = drafted.filter(p => !same.has(p.proposal_id) && !brokenIds.has(p.proposal_id));
  // A cold note is read by the same QA, with the cold lane's own fixed words beside the rest (GET-GOING 1.3).
  const coldWords = p => isColdProposal(p) || isSilentId(p.proposal_id);
  const coldChecked = toCheck.filter(coldWords);
  // A Lane A note is read with his approved offer lines (the deliverable, the credit rule) as fixed words beside the rest (GET-GOING 1.11).
  const askChecked = toCheck.filter(isAskProposal);
  const morning = [
    ...morningCheck(toCheck.filter(p => !coldWords(p) && !isAskProposal(p)), { context: qaContext, vocabulary: engineVocabulary(MORNING_WORD_TEXT, canon) }),
    ...(coldChecked.length ? morningCheck(coldChecked, { context: qaContext, vocabulary: engineVocabulary([...MORNING_WORD_TEXT, COLD_WORD_TEXT], canon) }) : []),
    ...(askChecked.length ? morningCheck(askChecked, { context: qaContext, vocabulary: engineVocabulary([...MORNING_WORD_TEXT, askWordText(asksBatch)], canon) }) : []),
  ];
  const morningIds = new Set(morning.filter(m => m.held !== false).map(m => m.proposal_id));
  const passed = p => !same.has(p.proposal_id) && !brokenIds.has(p.proposal_id) && !morningIds.has(p.proposal_id);
  // Every email in his name, or in Jonny's box in his style, passes Control Center's voice check first (Ruling, Krish, 2026-11-07).
  const voice = await voiceHolds({ cc, capabilities, proposals: drafted.filter(passed) });
  // The last look at each fact: a proposal whose quote is not in the stored page letter for letter is held, since one bad fact refuses the whole report.
  const factReasons = new Map(factsOn ? drafted.map(p => [p.proposal_id, factsHold(p, { research: qaContext.research, at })]).filter(([, why]) => why) : []), unproven = new Set(factReasons.keys());
  if (unproven.size) holds.push({ reason: 'fact_not_proved', detail: `${unproven.size} message${unproven.size === 1 ? '' : 's'} held: a public fact in ${unproven.size === 1 ? 'it' : 'them'} did not match the page it names, word for word (${[...new Set(factReasons.values())].sort().join(', ').replace(/_/g, ' ')}).` });
  if (waiting.n) holds.push(noPageHold(waiting.n));
  holds.push(...silentHolds(silent.held));
  if (silent.rows.length) counts.follow_ups = silent.rows.length;
  const proposals = drafted.filter(p => passed(p) && !voice.held.has(p.proposal_id) && !unproven.has(p.proposal_id));
  if (looking && !factsOn && Array.isArray(reports)) await lookFor(proposals.filter(p => p.wall === 'send' && !isAskProposal(p)).map(p => JSON.parse(p.exact_payload)).filter(a => a.mailbox !== 'jonny').map(a => a.recipient_contact_id));
  // GET-GOING 1.11: the asks that passed every wall, and the one batch approval that lists each by its digest.
  let asks = null;
  if (askRun) {
    const passedAsks = proposals.filter(isAskProposal);
    if (passedAsks.length) proposals.push(finishProposal(batchProposal({ batch: asksBatch, asks: passedAsks, caps: caps.asks })));
    holds.push(...askHolds(askRun.held));
    const walled = askRun.rows.length - passedAsks.length;
    if (walled) holds.push({ reason: 'ask_walled', detail: `${walled} Lane A ask${walled === 1 ? '' : 's'} held by the checks every email in his name passes (the same words, a broken sentence, an untraced claim or the voice check); the holds above say which.` });
    asks = { run: { ...askRun, counts: { ...askRun.counts, proposed: passedAsks.length, held: askRun.counts.held + walled } }, refs: new Map(askRun.rows.map(r => [r.proposal_id, JSON.parse(r.exact_payload).ask_ref])) };
  }
  holds.push(...morningHolds(morning));
  const morningLength = morningLengthLine(morning);
  if (morningLength) activity.push(morningLength);
  // What became of the drafts this London week, by box (session of 16 November 2026): counts only, never a name or a word.
  const sendAt = at ?? ctx?.observed_at ?? null;
  const sendWeek = typeof sendAt === 'string' && Number.isFinite(Date.parse(sendAt)) ? londonWeek(sendAt) : null;
  counts.sends = sendWeek ? sendCounts(ctx?.records?.drafts, { start: londonMidnight(sendWeek.start), end: londonMidnight(sendWeek.end) }) : null;
  activity.push(sendsLine(counts.sends));
  // Who answered his own posts (GET-GOING 1.4, own-post-engagers): counts only, never a name, a handle or a comment.
  const ownLine = ownPostLine({ research, at: sendAt ?? new Date().toISOString() });
  if (ownLine) activity.push(ownLine);
  // The seed of the AI-sentiment series: per ISO week and topic, posts and commenters read and how many were tagged worried
  // or executive. Counts only, never a name, a handle, a comment or a link (this repository and its runner are public).
  counts.sentiment = sentimentCounts(research);
  const sentimentNow = sentimentLine(counts.sentiment);
  if (sentimentNow) activity.push(sentimentNow);
  if (voice.held.size) holds.push(voiceHoldLine(voice.held));
  if (voice.unread) holds.push({ reason: 'voice_check_unread', detail: `${voice.unread} email${voice.unread === 1 ? '' : 's'} went unchecked here; Control Center checks again before anything lands.` });
  if (same.size) holds.push({ reason: 'row_same_words', detail: `${same.size} proposal${same.size === 1 ? '' : 's'} held: ${same.size === 1 ? 'its' : 'their'} words matched another email in this run once the names were taken out.` });
  if (broken.length) holds.push({ reason: 'row_broken_words', detail: `${broken.length} proposal${broken.length === 1 ? '' : 's'} held: a sentence from the card did not read as a sentence (${[...new Set(broken.map(b => b.reason))].join(', ').replace(/_/g, ' ')}).` });
  counts.invites = pitched.proposals.filter(isInvite).length;
  counts.pitches = pitched.proposals.filter(p => p.row === 'visibility' && !isInvite(p) && !isForm(p)).length;
  counts.speaking_pitches = pitched.proposals.filter(p => p.row === 'events' && !isForm(p)).length;
  counts.forms = pitched.proposals.filter(isForm).length;
  counts.prepared = proposals.length;
  // 5.13: the deal catch-ups still in this run's proposals after every hold.
  counts.deal_catchups = proposals.filter(p => p.close_condition?.reference === 'network:deal_catchup').length;
  // Each lane's output this run, which the Lanes line carries for the runs after it (C4).
  // A Jonny lane at 0 because its cap was full (his ten a day, the run's share, the week's invites) is capped, not starved (C4).
  const full = { invites: (pitched.inviteHeld ?? []).includes('invite_week_or_run_cap'), podcasts: (pitched.held ?? []).includes('pitch_per_run_cap'), stages: (pitched.stageHeld ?? []).includes('pitch_per_run_cap') };
  counts.lanes = Object.fromEntries(Object.entries(laneCounts(proposals)).map(([k, n]) => [k, n === 0 && full[k] ? CAPPED : n]));
  for (const [reason, count] of tally(pitched.notesHeld ?? [])) holds.push({ reason: holdCode('notes', reason), detail: `${count} booked show${count === 1 ? '' : 's'} not asked for the brief link today: ${reason.replace(/_/g, ' ')}.` });
  for (const [reason, count] of tally(pitched.inviteHeld ?? [])) holds.push({ reason: holdCode('invite', reason), detail: `${count} guest${count === 1 ? '' : 's'} not invited today: ${reason.replace(/_/g, ' ')}.` });
  for (const [reason, count] of tally(pitched.held)) holds.push({ reason: holdCode('pitch', reason), detail: `${count} podcast${count === 1 ? '' : 's'} not pitched today: ${reason.replace(/_/g, ' ')}.` });
  for (const [reason, count] of tally(pitched.stageHeld ?? [])) holds.push({ reason: holdCode('speak', reason), detail: `${count} stage${count === 1 ? '' : 's'} to speak on not pitched today: ${reason.replace(/_/g, ' ')}.` });
  for (const [reason, count] of tally(pitched.formHeld ?? [])) holds.push({ reason: holdCode('form', reason), detail: `${count} stage form${count === 1 ? '' : 's'} not filled today: ${reason.replace(/_/g, ' ')}.` });
  const held = [...amplifiers.held, ...signals.held];
  counts.held = held.length;
  // The cold lane's holds by code, with counts: never a name or an address.
  if (cold) { holds.push(...coldHolds(cold.held)); counts.cold = { ...cold.counts, research_asked: counts.cold_asked ?? 0 }; }
  const elsewhere = Object.values(ctx?.routes ?? {}).filter(r => r?.email_elsewhere).length;
  if (elsewhere) holds.push({ reason: 'address_elsewhere', detail: `${elsewhere} ${elsewhere === 1 ? 'person was' : 'people were'} not emailed: the address on file is at another company than the one they work for now.` });
  for (const [reason, count] of tally(held)) holds.push({ reason: holdCode('row', reason), detail: `${count} possible row action${count === 1 ? '' : 's'} held: ${reason.replace(/_/g, ' ')}.` });
  holds.push(...pilotHolds(pilots.held));
  counts.pilots = { ...pilots.counts, asked: pilotAsked };
  const sixEach = ROWS.every(r => caps.rows[r]?.max === PER_ROW);
  if (dropped) holds.push({ reason: 'row_per_row_cap', detail: `${dropped} more row action${dropped === 1 ? '' : 's'} ranked below ${sixEach ? 'the six a row shows' : "the cap the week's spec sets for its row"}.` });
  if (sameRow) holds.push({ reason: 'row_network_same_person', detail: `${sameRow} invite${sameRow === 1 ? '' : 's'} or pitch${sameRow === 1 ? '' : 'es'} to someone in his network left off his rows: that person already has one.` });
  if (off) holds.push({ reason: 'row_lane_off', detail: `${off} possible row action${off === 1 ? '' : 's'} on a row the week's spec turned off.` });
  activity.push(`Rows from Mindmake's canon as it is today (${canon.files.map(f => f.sha.slice(0, 7)).join(', ')}): ${ROWS.map(r => `${proposals.filter(p => p.row === r && !isPitch(p) && !isForm(p)).length} ${r.replace('_', ' ')}`).join(', ')}.`);
  const warm = pilotLine(counts.pilots);
  if (warm) activity.push(warm);
  if (pitches) activity.push(`Pitches for Jonny's Gmail: ${counts.invites} guests invited onto his shows, ${counts.pitches} podcasts, ${counts.speaking_pitches} stages to speak on.`);
  const unsure = [...(pitched.inviteHeld ?? []), ...pitched.held, ...(pitched.stageHeld ?? []), ...(pitched.notesHeld ?? [])].filter(r => r === 'jonny_network_unknown').length;
  if (pitches && ((pitched.krishRows ?? []).length || unsure)) activity.push(`His network, never Jonny's box: ${(pitched.krishRows ?? []).length} invite${(pitched.krishRows ?? []).length === 1 ? '' : 's'} or pitch${(pitched.krishRows ?? []).length === 1 ? '' : 'es'} to someone in it written as his own row${(pitched.krishRows ?? []).length === 1 ? '' : 's'}; ${unsure} held because Control Center ${networkRoutes ? 'could not say' : 'does not yet say'} whether the person is in it.`);
  if (pitches) activity.push(`Forms for his tap: ${counts.forms} stage${counts.forms === 1 ? '' : 's'} asked through their own form, every answer written; only his Submit sends one.`);
  if (counts.research_asked) activity.push(`Asked Control Center for ${counts.research_asked} lookups; ${counts.research_answered} answered.`);
  const companyLine = companyReadLine(counts);
  if (companyLine) activity.push(companyLine);
  if (counts.sourcing_asked) activity.push(`The pool has not grown in ${STARVED_RUNS} runs, so this run asked the research desk for new shows and stages (${counts.sourcing_asked} search${counts.sourcing_asked === 1 ? '' : 'es'}, no person and no address); what it finds comes back in the next context's research.`);
  // An address a held pitch or invite lacks: asked this run, waiting (no answer yet), or answered (src/stages/routes.mjs reads what it found).
  // Waiting is counted from the lookups read before this run's round; what answered is counted from the research after it.
  const waitingLookups = lookups.waiting;
  const answered = pitched.lookups?.answered ?? { addresses: 0, forms: 0, nothing: 0 };
  counts.lookups_found = answered.addresses + answered.forms;
  counts.lookups_found_nothing = answered.nothing;
  // The kinds are named only from a batch Control Center took: a round that failed sent none.
  const kinds = counts.lookups_asked ? [['stage', lookups.by.stages], ['podcast', lookups.by.podcasts], ['guest', lookups.by.guests]].filter(([, n]) => n).map(([k, n]) => `${n} ${k}${n === 1 ? '' : 's'}`) : [];
  const answeredAny = answered.addresses + answered.forms + answered.nothing;
  if (pitches && (counts.lookups_asked || waitingLookups || answeredAny)) activity.push(`Addresses for held pitches and invites: ${counts.lookups_asked} looked up this run${kinds.length ? ` (${kinds.join(', ')})` : ''}, ${waitingLookups} asked and waiting for an answer; answered: ${answered.addresses} with an address on the subject's own site, ${answered.forms} with its own form page, ${answered.nothing} with nothing usable (asked again in other words, at most once a day). A found route goes to Control Center to record; a found one still needs his yes, and the network rule decides whose box it goes in.`);
  const personFound = personRoutes ? (amplifiers.found ?? []).length : 0;
  if (personRoutes && (counts.person_lookups_asked || personFound)) activity.push(`Addresses for row people: ${counts.person_lookups_asked} looked up this run; ${personFound} found, sent for Control Center to check and record. A found one still needs his yes.`);
  // Found routes go to Control Center only where it records them, serves 1.18.0 and the copied report schema has the field.
  const takesRoutes = takesFoundRoutes(capabilities);
  if (pitches && counts.lookups_found && !takesRoutes) holds.push({ reason: 'found_routes_unrecorded', detail: `${counts.lookups_found} route${counts.lookups_found === 1 ? '' : 's'} found in answered lookups wait${counts.lookups_found === 1 ? 's' : ''} for Control Center to take found routes (features.found_routes at protocol 1.18.0, docs/CONTROL-CENTER-BRIEF.md); until it records them on the stage or the guest, the pitch or invite cannot name its recipient.` });
  // Control Center drafts ten a day into Jonny's Gmail; a wake later the same day writes only what is left.
  if (pitched.jonny?.used) activity.push(`Jonny's Gmail already holds ${pitched.jonny.used} draft${pitched.jonny.used === 1 ? '' : 's'} made today, so this run writes at most ${pitched.jonny.room} more.`);
  // 1.19.0: the circle lane's people from every answered circle lookup, ten a run, and the mirror's questions.
  // The strangers first, then up to ten from his own network by contact id (Krish, 2026-11-05).
  const circle = mode === 'live' && takesCircle(capabilities, REPORT_SCHEMA) && !caps.asks?.only ? [...circlePeople(research, { at }), ...circleFromNetwork(ctx)] : [];
  if (counts.circle_asked || circle.length) activity.push(`Circle lane: ${counts.circle_asked ?? 0} questions asked this run; ${circle.length} people sent for Control Center to match to his network or file with no address (strangers by their pages, his own network by contact). Someone he knows goes on his own row; only a stranger is ever Jonny's.`);
  return { proposals, holds, activity, counts, asks, canonFiles: canon.files, canon, research, cold: cold ? { counts: counts.cold, before: cold.before } : null, found_routes: takesRoutes ? foundRoutesField([...(pitched.found ?? []), ...(personRoutes ? amplifiers.found ?? [] : [])]) : null, circle: circle.length ? circle : null, mirror: takesMirror(capabilities, REPORT_SCHEMA) ? mirrorPlan() : null };
}

/**
 * One dispatch run. `cc` is the protocol client; `source()` reads the bounded snapshot and
 * resolves `{ snapshot }` or `{ hold }`. `context` is an engine context, supplied only for a
 * synthetic run, because the protocol retired the live work-context route.
 */
/**
 * Why a read failed, as a class and never a body: the HTTP status and code
 * Control Center answered, an answer over the byte budget, or a read that
 * did not hold together. The run report carries it, so the next run's
 * failure is named rather than guessed.
 */
export function failureClass(e) {
  if (Number.isInteger(e?.status)) return `Control Center answered ${e.status}${typeof e.code === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(e.code) ? ` ${e.code}` : ''}`;
  if (e?.code === 'response_over_budget') return 'the answer was larger than the byte budget';
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return 'Control Center did not answer in time';
  if (/invalid JSON|non-JSON/.test(String(e?.message))) return 'the answer was not JSON';
  if (/^Invalid (context|outcomes) read$/.test(String(e?.message))) return 'the answer did not hold together';
  return 'the engine could not plan from it';
}

/**
 * Where a read failed, for the printed run log: the error's kind and the first frame
 * in this repository's own code, as `TypeError at src/stages/rows.mjs:1853`. A path
 * and a line in public code, never a message, a value or a person. Null when the
 * failure came from outside this repository's code. Pure.
 */
export function failureWhere(e) {
  const kind = typeof e?.name === 'string' && /^[A-Z][A-Za-z]{0,40}$/.test(e.name) ? e.name : 'Error';
  for (const line of String(e?.stack ?? '').split('\n').slice(1)) {
    const m = line.match(/\/((?:src|contracts)\/[A-Za-z0-9_\-/]{1,120}\.(?:mjs|ts)):(\d{1,6}):\d{1,6}\)?\s*$/);
    if (m) return `${kind} at ${m[1]}:${m[2]}`;
  }
  return null;
}

/** Control Center's answer to a report's instruction acks (1.20.0), as counts; null when it gave none. Pure. */
export function acksAnswer(answer) {
  const whole = v => Number.isInteger(v) && v >= 0 ? v : null;
  if (!answer || typeof answer !== 'object') return null;
  if (answer.error === 'acks_unrecorded') return { recorded: false };
  return { applied: whole(answer.applied), unknown: whole(answer.unknown), stale: whole(answer.stale) };
}
/** The two files the engine's next steps are read from (1.20.0): docs/GET-GOING.md and NOW.md, as text; a file that cannot be read is empty. */
export async function readStateFiles() {
  const read = async path => { try { return await readFile(new URL(`../${path}`, import.meta.url), 'utf8'); } catch { return ''; } };
  return { getGoing: await read('docs/GET-GOING.md'), now: await read('NOW.md') };
}
/** A proposed week spec, specs/weeks/<monday>.json, as its text; null when none was proposed for that week. */
/** This engine's recent live reports, where Control Center lists them (1.10.0, `features.recent_reports`); null otherwise. A synthetic run reads none. */
export async function readHistory({ cc, mode, capabilities } = {}) {
  if (mode !== 'live' || capabilities?.features?.recent_reports !== true || typeof cc?.recentReports !== 'function') return null;
  return cc.recentReports(5);
}
export async function readSpecFile(week) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return null;
  try { return await readFile(new URL(`../specs/weeks/${week}.json`, import.meta.url), 'utf8'); }
  catch (e) { if (e?.code === 'ENOENT') return null; throw e; }
}

/** Asks whose title comes back over other content, so a No to one says nothing about the next: a numbered work item, whose
 *  title names no one, and the counts of idle lanes, wrong pitches and waiting drafts, whose title is the count alone. */
export const sameTitleAgain = p => p.proposal_id.startsWith('gwp-') || /^\d+ lanes have made nothing |^The .+ lane has made nothing |^Review the words on the |^\d+ drafts? waiting /.test(p.title);
/** What Krish already decided about each ask in this report: src/stages/earlier.mjs with this engine's own client. */
export const alreadyDecided = (proposals, { cc, capabilities, withdrawn }) => askEarlier(proposals, { features: capabilities?.features, post: body => cc.earlier(body), withdrawn: withdrawn.map(w => w.proposal_id), repeats: sameTitleAgain });

export async function runDispatch({ cc, source, context = null, policy, registry, mode = 'live', kind = 'dispatch', githubActor, attemptId, revision = 'unrecorded', wakeDirectiveId = null, clock = () => new Date().toISOString(), pagesReader = readAnswerPages, canonReader = readCanon, wordFiles = engineFiles, recordReader = readRecord, ladder = LADDER, specReader = readSpecFile, northStarSha = NORTH_STAR_SHA, proofReader = readProofRuns, historyReader = readHistory, northStarText = NORTH_STAR_TEXT, stateReader = readStateFiles, complianceReader = readGate, coldGateOf = coldGateFor, morningCheck = morningQa, coldEligibility = undefined, reportSchema = REPORT_SCHEMA }) {
  if (!['live','synthetic'].includes(mode) || !/^[a-z][a-z0-9-]{0,40}$/.test(kind) || !/^gma-[A-Za-z0-9-]{8,80}$/.test(attemptId)) throw new Error('Invalid dispatch options');
  // operate.yml calls a source push merge-N. Auto-merge starts the same
  // refresh as manual-N under the Actions bot. Both must keep the live
  // evidence gates while leaving execution and new research to a normal run.
  const refreshOnly = mode === 'live' && (/^merge-\d+$/.test(kind) || (githubActor === 'github-actions[bot]' && /^manual-\d+$/.test(kind)));
  const started_at = clock();
  const run_id = `${SLUG}:${londonDate(started_at)}:${kind}`;
  const attempt = { attempt_id: attemptId, command: 'dispatch', run_id, status: 'started', phase: 'directive', error_code: null, started_at };
  const outcome = { run_id, attempt_id: attemptId, mode, journaled: false, report: null, decisions: null, sends: 0, gmail_drafts: 0, advisory_batches: 0 };
  // Journal the start before reading any source, so a failure before the report still shows.
  try { await cc.recordAttempt(attempt); outcome.journaled = true; }
  catch (error) { return { ...outcome, status: error?.status ? 'failed' : 'unknown', error_code: error?.status ? errorCode(error, 'attempt') : 'attempt_unconfirmed' }; }
  let phase = 'directive';
  const finish = async (status, error_code) => {
    const terminal = { ...attempt, phase, status, error_code, finished_at: clock() };
    try { await cc.recordAttempt(terminal); return { ...outcome, status, error_code, journaled: true }; }
    catch { return { ...outcome, status, error_code, journaled: false, terminal_unconfirmed: true }; }
  };
  try {
    const directive = readDirective(await cc.directive());
    if (mode === 'live') {
      // A restarted daily run reuses its already accepted report. It must not
      // prepare new bytes or re-execute actions under that same run identity.
      phase = 'recovery';
      let previous = null;
      try { previous = await cc.readReport(run_id); }
      catch (e) { if (e.status !== 404) throw e; }
      if (previous) {
        if (previous.report?.engine_id !== ENGINE_ID || previous.report.mode !== mode || previous.report.run_id !== run_id
          || previous.report.payload_sha256 !== previous.payload_sha256 || reportDigest(previous.report) !== previous.payload_sha256) throw new DispatchError('recovery_report_mismatch');
        outcome.report = { status: previous.report.status, payload_sha256: previous.payload_sha256, proposals: previous.report.proposals.length, holds: previous.report.holds.map(h=>h.reason), read_back: true, replayed: true };
        return await finish('succeeded',null);
      }
    }
    let activatedOn = null, capabilities = null;
    phase = 'directive';
    try { capabilities = await cc.capabilities(); activatedOn = typeof capabilities?.activation?.activated_on === 'string' ? capabilities.activation.activated_on : null; } catch { activatedOn = null; }
    // A live dispatch needs explicit current authority before reading a source,
    // preparing work or acting on an old approval. Only the journal and the
    // single held report (with a blocked acknowledgement if needed) remain.
    const activation = capabilities?.activation?.state;
    if (activation === 'paused') return await finish('failed', 'engine_paused');
    if (activation === 'inactive' && mode === 'live') return await finish('failed', 'engine_inactive');
    const held = activation === 'held';
    if (held) {
      const observed_at = clock();
      const told = instructionWork({ read: directive.instruction, held, receivedAt: started_at, at: observed_at });
      if (told) outcome.instruction = told.outcome;
      const detail = 'Control Center holds this engine. Work waits for release in Growth > Engines.';
      const report = buildReport({
        run_id, mode, observed_at, status: 'held', source: { revision, captured_at: observed_at },
        objectives: [], activity: told ? [told.activity, detail] : [detail], proposals: [], holds: [{ reason: 'engine_held', detail }],
        engine_state: told && takesEngineState(directive, REPORT_SCHEMA, capabilities) ? engineState({ acks: told.acks }) : null
      });
      return await publish(report, { heldOnly: true });
    }
    if (mode === 'live' && activation !== 'active') return await finish('failed', 'activation_unconfirmed');
    // 1.20.0: Krish's instruction goes first in this run's work: his words before the week's goals, in memory only, so each
    // row says whether it serves them and those that do rank first. Never while Control Center holds the engine.
    const goalsForRows = !held && directive.instruction.state === 'open' ? rowGoals(directive.instruction.instruction, directive.week_goals) : directive.week_goals;
    phase = 'capture';
    const read = capabilities?.features?.context ? {} : await source();
    const snapshot = read?.snapshot ?? null;
    // What closed this run, as the engine itself can prove it (N02): an approved action's verified receipt, his counted Monday answer, his signed spec.
    const holds = [], activity = [], events = [];
    if (refreshOnly) activity.push('Source refresh. This run uses existing evidence and leaves approvals and new research for the regular dispatch.');
    // His decisions, read once before planning: the Monday ask's answer and the approved plans both come from here.
    let decisionsRead = null, batchRead;
    // Every answer since 26 December 2026, read once and only where a stage needs it: his yes to a standing plan or an answer page may be older than thirty days.
    const sinceDecisions = async () => { if (batchRead === undefined) { try { batchRead = await cc.decisions(PLAN_SINCE); } catch { batchRead = null; } } return batchRead; };
    try { decisionsRead = await cc.decisions(new Date(Date.parse(started_at) - 30 * DAY).toISOString()); }
    catch (e) { holds.push({ reason: 'decisions_unavailable', detail: `Krish's decisions could not be read before planning (${failureClass(e)}); no answer is assumed.` }); }
    // Video notes in his AI clone (docs/briefs/2026-10-22-heygen-outbound.md; N10, N21). Founder visibility for the clone was
    // settled on 22 Oct 2026; what holds it now is realism (taste rule s075bbc2d7d), lifted only by his decision on a krish-clone evaluation.
    holds.push({ reason: 'clone_realism_unproven', detail: 'Video notes in his AI clone wait until the clone passes krish-clone\'s realism test: his face and voice clone were cleared for Mindmake outbound on 22 Oct 2026, and taste rule s075bbc2d7d keeps them on backup until they are convincing.' });
    let strategic = null, outcomes = null, strategicSource = null, liveWorkContext = null, suppliedContext = null, skipsUnread = false, factPages = [];
    // Whether an unsent draft in Jonny's box may be written again (config/policy.json; Ruling, Krish, 2026-12-28): off until Jonny agrees.
    const jonnyDrafts = policy?.jonny_drafts?.rewrite_unsent === true;
    // Why a read failed, printed in the run log as a class and a code location only, so a frozen engine says why
    // where Krish's sessions can see it, not only in the report Control Center keeps.
    const readFailures = [];
    // An answer over the budget also gives its size, in millions of characters to one place, so its growth shows.
    const failedRead = (read, e) => {
      const kind = failureClass(e);
      readFailures.push({ read, class: kind, where: kind === 'the engine could not plan from it' ? failureWhere(e) : null, ...(e?.code === 'response_over_budget' && Number.isInteger(e.characters) ? { million_characters: Math.round(e.characters / 100_000) / 10 } : {}) });
      return kind;
    };
    if (capabilities?.features?.context) {
      try {
        const supplied = validateStrategicRead(await cc.context(), 'context', clock());
        // A bounced address is out of every route before any stage reads it (ENGINE-PROTOCOL.md, the morning lane).
        // So is one at a company the person no longer works for.
        ({ context: suppliedContext, pages: factPages } = takePages(withoutOldEmployer(withoutBounced(supplied))));
        // Whom he skipped on his phone, read only where Control Center says it serves skips (1.64.0; src/stages/skips.mjs).
        ({ context: suppliedContext, unread: skipsUnread } = withSkips(withOwnIds(suppliedContext, { jonny: jonnyDrafts }), { capabilities, today: londonDate(started_at) }));
        strategicSource = { revision: supplied.source_revision ?? payloadDigest(supplied.records), captured_at: supplied.observed_at };
        liveWorkContext = supplied.work_context ?? null;
        strategic = strategicPlan(supplied, { at: clock(), capacity: policy.limits.recommendations_per_run, allocation: policy.acquisition });
        holds.push(...strategic.held);
        for (const coverage of supplied.coverage.filter(c => !c.available)) holds.push({ reason: 'context_source_unavailable', detail: `${coverage.source} is unread; no empty result is assumed.` });
        activity.push(`Read cross-channel context from ${supplied.coverage.length} native sources. Selected ${strategic.selected.length} complete relationship campaigns; existing records retain the words and action.`);
        for (const c of strategic.selected) activity.push(`${c.motion}: ${c.argument} Next: ${c.commitment}. Owner ${c.owner}; record ${c.record_id}.`);
        activity.push(`Weekly strategic review ${strategic.review.id}: ${strategic.review.experiment}`);
        for (const task of strategic.research) activity.push(`Network research ${task.contact_id}: verify a ${task.motion} route. This is research preparation, not outreach authority.`);
        if (!strategic.selected.length) holds.push({ reason: 'complete_campaign_needed', detail: 'No current complete campaign passed the route, proof and preparation gates. Native drafts stay preserved.' });
      } catch (e) { holds.push({ reason: 'context_read_unavailable', detail: `The advertised cross-channel context could not be validated (${failedRead('context', e)}).` }); }
    }
    if (capabilities?.features?.outcomes) {
      try { outcomes = validateStrategicRead(await cc.outcomes(), 'outcomes', clock()); }
      catch (e) { holds.push({ reason: 'outcomes_read_unavailable', detail: `Complete outcome windows could not be validated (${failedRead('outcomes', e)}); no counts are assumed.` }); }
    }
    activity.push(`Read directive ${directive.directive_id}, chosen by ${directive.chosen_by === 'krish' ? 'Krish' : 'rule'}; its next action ${directive.next_proposal_id ? `names proposal ${directive.next_proposal_id}` : 'names no proposal'}.`);
    if (wakeDirectiveId && wakeDirectiveId !== directive.directive_id) activity.push(`The wake-up named directive ${wakeDirectiveId}; the directive read now is ${directive.directive_id}, and the run follows the one it read.`);
    activity.push(...inHouseLines(directive.in_house));
    activity.push(voiceLine(directive.voice));
    if (directive.rows_rule) activity.push(`Control Center's rows rule was read as data only (sha256 ${directive.rows_rule.sha256.slice(0, 12)}, ${directive.rows_rule.length} characters): the rows follow this engine's own doctrine and the week spec, never a rule Control Center holds.`);
    outcome.voice = { state: directive.voice.state, approved: directive.voice.rules.length };
    phase = 'plan';
    const at = clock();
    const today = londonDate(at);
    const launchDate = activatedOn && /^\d{4}-\d{2}-\d{2}$/.test(activatedOn) && activatedOn <= today ? activatedOn : undefined;
    let batch = null, work = null;
    // A lapsed canon review is held with its way out, and asked for once on his list (src/stages/waits.mjs); its date and its limit stay his.
    const canonReview = { approvedAt: APPROVED_CANON.approved_at, maxAgeDays: policy.limits?.canon_max_age_days };
    let canonLapsed = false;
    const heldWhy = (error, otherwise) => { if (error?.code !== 'canon_review_lapsed') return cut(error?.message ?? otherwise, 1000); canonLapsed = true; return cut(canonHoldDetail(canonReview), 1000); };
    // The cold compliance gate (GET-GOING 1.2), read back from its own files once a run, before any cold note: the snapshot
    // route's cold mode and the named_cold motion both pass it. A gate that cannot be read holds every cold note. Control
    // Center's footer is read back from its capabilities this run: only exactly the approved footer, with the one-click
    // link and the STOP reply, lets a cold note through (Ruling, Krish, 2026-11-15).
    let gate = null;
    try { gate = await complianceReader({ at, footer: footerOf(capabilities) }); } catch { gate = null; }
    const coldGate = coldGateOf(gate);
    if (snapshot) {
      try {
        batch = plan(snapshot, policy, { at, launchDate, coldGate });
        activity.push(`Read one snapshot page in dry mode: ${batch.report.examined} prospects examined, ${batch.recommendations.length} notes prepared, ${batch.report.held.length} held before drafting.${snapshot.next_cursor ? ' More prospects exist beyond this page.' : ''}`);
      } catch (error) { holds.push({ reason: 'plan_held', detail: heldWhy(error, 'The bounded plan held.') }); }
    } else if (!strategic) holds.push(read?.hold ?? { reason: 'source_unavailable', detail: 'No snapshot was read.' });
    const producerContext = context ?? liveWorkContext;
    if (producerContext) {
      try {
        work = enginePlan(producerContext, policy, registry, { at, launchDate, coldGate });
        activity.push(`Ran the full engine cycle dry on ${work.jobs_examined} supplied jobs: ${work.items.length} prepared, ${work.held.length} held.`);
      } catch (error) { holds.push({ reason: 'engine_cycle_held', detail: heldWhy(error, 'The full engine cycle held.') }); }
    } else if (mode === 'live') holds.push({ reason: 'engine_context_unavailable', detail: 'The shared protocol does not provide a usable complete selected-job context. No full producer coverage is claimed.' });
    // What the gate held this run, and what of it is still open, by name; said only when it held a cold note.
    const coldHeld = [...(batch?.report?.held ?? []), ...(work?.held ?? [])].filter(h => isColdHold(h.reason)).length;
    if (coldHeld) activity.push(gateLine(gate, coldHeld));
    const mapped = proposalsFrom({ batch, snapshot, work, workSnapshot: producerContext?.snapshot ?? null, policy });
    if (strategic) {
      // A plan longer than the protocol allows is held, never thrown, so one long plan cannot fail the whole report (N16).
      const plans = strategic.selected.map(campaignProposal);
      const fits = plans.filter(p => (p.exact_payload ?? '').length <= 8000);
      if (fits.length < plans.length) holds.push({ reason: 'payload_too_long', detail: `${plans.length - fits.length} campaign plan${plans.length - fits.length === 1 ? ' is' : 's are'} longer than the protocol allows and stay${plans.length - fits.length === 1 ? 's' : ''} unproposed.` });
      mapped.proposals = [...mapped.proposals, ...fits].slice(0, policy.limits.recommendations_per_run);
    }
    // Every execution field gates the executor and can only narrow it: email only, zero cost, a receipt, and no asset unless the
    // policy allows one and Control Center can mint its link (features.exact_assets; integration I-07): then at most one.
    if (!refreshOnly && mode === 'live' && capabilities?.features?.exact_actions && policy.execution?.authority === 'exact_approval' && policy.execution.maximum_cost_usd === 0 && policy.execution.require_independent_receipt === true && typeof policy.execution.assets === 'boolean' && Array.isArray(policy.execution.channels) && policy.execution.channels.includes('email')) {
      phase = 'prepare_action';
      const decisions = decisionsRead ?? await cc.decisions(new Date(Date.parse(started_at)-30*DAY).toISOString());
      // Only campaign plans reach prepare-action (N18). The pending 22 October route plans are campaign plans (gmc-), so none is stranded.
      // A plan he stopped with a Purge on its check-in is never pushed again (ENGINE-PROTOCOL.md, "Purge stops the plan").
      const halted = stoppedPlans(decisions);
      for (const decision of decisions.filter(d => d.decision === 'approved' && d.stage === 'plan' && typeof d.proposal_id === 'string' && d.proposal_id.startsWith(CAMPAIGN_PREFIX))) {
        if (halted.has(decision.proposal_id)) { holds.push({ reason: 'plan_stopped', detail: 'An approved plan he stopped with a Purge on its check-in was not prepared again.' }); mapped.proposals = mapped.proposals.filter(p => p.proposal_id !== decision.proposal_id); continue; }
        try {
          // His amended version is acted on only after its digest is recomputed (N15).
          if (decision.amended === true && !amendedDigestOk(decision)) { holds.push({ reason: 'amended_digest_mismatch', detail: "An approved plan's amended version does not match its digest, so it was not acted on." }); continue; }
          // A note to one person with no deal reaches prepare-action only where Control Center serves it (features.contact_notes, I-03).
          const note = noteContact(decision);
          if (note && capabilities?.features?.contact_notes !== true) { holds.push({ reason: 'contact_notes_not_served', detail: 'An approved note to one person waits: Control Center does not serve contact notes on this run, so it was not prepared.' }); continue; }
          const prepared = await cc.prepareAction(decision.proposal_id);
          if (prepared?.ok === true && prepared.prepared?.parent_proposal_id === decision.proposal_id && prepared.prepared.completed === true) {
            mapped.proposals = mapped.proposals.filter(p=>p.proposal_id !== decision.proposal_id); continue;
          }
          if (prepared?.ok === true && prepared.prepared?.parent_proposal_id === decision.proposal_id && prepared.prepared.existing_proposal) {
            const existing = prepared.prepared.existing_proposal;
            if (existing.stage !== 'go_live' || existing.parent_proposal_id !== decision.proposal_id || existing.wall !== 'send') throw new Error('Existing action invalid');
            mapped.proposals = mapped.proposals.filter(p=>p.proposal_id !== decision.proposal_id);
            mapped.proposals.unshift(existing); continue;
          }
          const a = prepared?.prepared?.action;
          if (prepared.ok !== true || prepared.prepared.parent_proposal_id !== decision.proposal_id || payloadDigest(a) !== prepared.prepared.payload_sha256 || a.cost_usd !== 0 || assetsHold(a, { allowed: policy.execution.assets === true && capabilities?.features?.exact_assets === true }) || a.channel !== 'email' || ((note || /^contact:/.test(String(a?.source_ref ?? ''))) && !noteActionOk(a, note ?? String(a.recipient_contact_id ?? '').toLowerCase()))) throw new Error('Invalid prepared action');
          mapped.proposals = mapped.proposals.filter(p=>p.proposal_id !== decision.proposal_id);
          mapped.proposals.unshift({ proposal_id: `gma-${payloadDigest(a).slice(0,32)}`, title: cut(`Review the exact email: ${a.subject}`,160), why: `The campaign plan is approved. This approval binds this recipient, email, full wording, ${a.assets.length ? 'the one asset it links' : 'no assets'}, zero cost and the stated time window.`, kind: 'prepared', wall: 'send', amount_usd: 0, channel: 'email', objective_key: 'qualified_conversations', exact_payload: JSON.stringify(a,null,2), payload_sha256: payloadDigest(a), evidence: [], expires_at: a.expires_at, stage: 'go_live', parent_proposal_id: decision.proposal_id, subject_ref: `contact:${a.recipient_contact_id}`, close_condition: { event: 'external_action_verified', reference: a.source_ref } });
        } catch { holds.push({ reason: 'approved_plan_preparation_blocked', detail: 'The approved plan changed, its proof or recipient is unavailable, or no supported execution route exists. No action is inferred.' }); }
      }
      phase = 'execute_action';
      let unsentNamed = 0;
      // A day's batch has a receipt for every email in it, so it is carried out by its own step, and only where Control Center serves batches.
      if (takesBatches(capabilities)) {
        const sent = await carryOutBatches({ cc, decisions: await sinceDecisions(), at });
        outcome.sends += sent.verified; activity.push(...sent.lines); holds.push(...sent.holds); events.push(...sent.events);
      }
      for (const decision of decisions.filter(d => d.decision === 'approved' && d.stage === 'go_live' && !batchNamed(d.proposal_id))) {
        try {
          let receipt;
          try { receipt = await cc.actionReceipt(decision.proposal_id); }
          catch (e) { if (e.status !== 404) throw e; receipt = null; }
          // Nothing in his name names the company he does not name (Ruling, Krish, 2026-11-18): an approved email that still does is not carried out.
          if (!receipt && decisionNamesUnnamed(decision)) { unsentNamed++; continue; }
          if (!receipt) receipt = await cc.executeAction(decision.proposal_id);
          else if (receipt.receipt?.state === 'submitted') receipt = await cc.reconcileAction(decision.proposal_id);
          if (decision.amended === true && !amendedDigestOk(decision)) throw new Error('Amended digest does not verify');
          const expectedDigest = decision.amended === true ? decision.amended_sha256 : decision.payload_sha256;
          if (receipt?.receipt?.reason === 'asset_link_unavailable' || receipt?.reason === 'asset_link_unavailable') throw Object.assign(new Error('Asset link unavailable'), { asset_link_unavailable: true });
          if (receipt?.receipt?.state !== 'verified' || !receipt.receipt.provider_id || receipt.receipt.payload_sha256 !== expectedDigest) throw new Error('Receipt not verified');
          activity.push(`Approved external action ${decision.proposal_id} has an independently verified provider receipt.`);
          events.push({ event: 'external_action_verified', proposal_id: decision.proposal_id, at, evidence_url: null });
          mapped.proposals = mapped.proposals.filter(p=>p.proposal_id !== decision.proposal_id);
          outcome.sends++;
        } catch (e) {
          // I-07: a send held because its asset's link could not be minted is reported as such, never retried with a plain address or an attachment.
          if (e?.asset_link_unavailable) holds.push({ reason: 'asset_link_unavailable', detail: 'An approved email names one asset whose link Control Center could not make, so it was not sent. It is never sent with a plain address or an attachment instead.' });
          else holds.push({ reason: 'external_action_unverified', detail: 'The connector is blocked, the exact approval no longer matches, or delivery needs reconciliation. No resend or completion is assumed.' });
        }
      }
      if (unsentNamed) holds.push(unnamedHoldLine(unsentNamed, { approved: true }));
      mapped.proposals = mapped.proposals.slice(0,10);
    }
    // The number (docs/NORTH_STAR.md): last week's good meetings. From his taps once Control Center
    // serves each meeting he held (1.10.0); until then from the Monday ask.
    const thisWeek = londonWeek(at), lastWeek = { start: addDays(thisWeek.start, -7), end: thisWeek.start };
    const due = ladder.length > 0 && lastWeek.start >= ladder[0][0];
    // Control Center's target stands only for the week it was read for; a stale one gives way to this week's rung (audit gm-5).
    const ccTarget = directive.north_star.week_of === null || directive.north_star.week_of === thisWeek.start ? directive.north_star.week_target : null;
    const thisTarget = ccTarget ?? ladderTarget(ladder, thisWeek.start);
    const targetSource = ccTarget !== null ? "Control Center's refresh" : 'the ladder in docs/NORTH_STAR.md';
    const tapped = suppliedContext && meetingsServed(capabilities) ? readMeetings(suppliedContext) : null;
    const taps = tapped?.state === 'served' ? tapped : null;
    // The week spec (plan Phase 2), read from his decisions before compilation and rows. From the week of
    // 9 November it carries last week's counts to confirm while his taps are not served: one Monday ask.
    const ask = due && !taps;
    const specTexts = {};
    if (thisWeek.start >= FIRST_SPEC_WEEK) for (const w of [thisWeek.start, addDays(thisWeek.start, -7)]) { try { specTexts[w] = await specReader(w); } catch { specTexts[w] = { unreadable: true }; } }
    const specFor = w => {
      const text = specTexts[w] ?? null;
      if (text === null) return { spec: defaultSpec({ weekOf: w, northStarSha, weekTarget: ladderTarget(ladder, w) }) };
      if (typeof text !== 'string') return { hold: { reason: 'spec_unreadable', detail: `specs/weeks/${w}.json could not be read, so it is neither posted nor used.` } };
      const parsed = parseSpec(text);
      if (!parsed.ok) return { hold: { reason: parsed.reason === 'spec_too_long' ? 'spec_too_long' : 'spec_invalid', detail: `specs/weeks/${w}.json: ${parsed.detail}` } };
      return { spec: parsed.spec, file: { sha: blobSha(text) } };
    };
    const week = weekSpec({ weekOf: thisWeek.start, decisions: decisionsRead, policy, specFor, finish: finishProposal, expiresAt: w => londonMidnight(addDays(w, 7)), ask });
    let answer = null, goodObjective, origin_candidates = null;
    // What waits on a person this week; placed after the week's new route to the number is settled, so a reminder never takes its place.
    const waits = [], askBy = { weekOf: thisWeek.start, expiresAt: londonMidnight(thisWeek.end), decisions: decisionsRead ?? [] };
    let goodMissing = null;
    if (taps) {
      // Read for the week counted: a meeting nobody can name leaves only its own week unknown (protocol 1.61.0).
      const read = readFor(taps, lastWeek, londonDate);
      const count = countGood(taps.meetings, lastWeek, londonDate);
      activity.push(coverageLine(read, count, lastWeek.start, taps));
      goodObjective = tappedObjective({ read, count, lastWeek, midnight: londonMidnight, timezone: TIMEZONE });
      goodMissing = !read.complete ? readReason(read.reason) : 'meetings_unanswered';
      // Every tap made and the list still not whole is Control Center's to clear: held by name, so nobody is asked for taps he has made.
      const short = readWait(read);
      if (short) holds.push(short);
      const wait = due ? tapsWait({ count, lastWeekOf: lastWeek.start, ...askBy }) : null;
      if (wait) { holds.push(wait.hold); waits.push(wait); }
      activity.push(tappedLine({ read, count, lastWeekOf: lastWeek.start, lastTarget: ladderTarget(ladder, lastWeek.start), thisTarget, targetSource, northStar: directive.north_star }));
      origin_candidates = originCandidates({ meetings: taps.meetings, context: suppliedContext, paths: pathsFor(capabilities) });
      const open = new Set(taps.meetings.filter(m => m.good === null && m.origin_path === null && m.contact_id !== null).map(m => m.contact_id)).size;
      activity.push(`The engine suggests a source for ${origin_candidates.length} of ${open} distinct contacts in unanswered meetings. Control Center records the source when he gives his verdict.`);
      if (taps.unknown_paths) activity.push(`${taps.unknown_paths} held meeting${taps.unknown_paths === 1 ? '' : 's'} came with a path this engine does not know yet, so ${taps.unknown_paths === 1 ? 'it is' : 'they are'} counted with the path unknown.`);
      if (taps.dropped) holds.push({ reason: 'meetings_unreadable', detail: `${taps.dropped} held meeting${taps.dropped === 1 ? '' : 's'} in the context did not parse, so the number is not claimed.` });
    } else {
      const viaAsk = !due ? { state: 'not_due' } : decisionsRead ? readStopgap(decisionsRead, lastWeek.start, payloadDigest) : { state: 'unread' };
      const viaSpec = week.era && ask ? (decisionsRead ? readSpecCounts(decisionsRead, thisWeek.start, payloadDigest, SPEC_PREFIX) : { state: 'unread' }) : null;
      // Folded into the week spec when it is on his list or he has answered it; otherwise the Monday ask stands.
      const folded = Boolean(viaSpec) && (week.post !== null || viaSpec.state !== 'unanswered');
      answer = folded ? ([viaSpec, viaAsk].find(a => a.state === 'counted') ?? (viaSpec.state !== 'unanswered' ? viaSpec : viaAsk)) : viaAsk;
      if (!folded && due && (answer.state === 'unanswered' || answer.state === 'unread')) mapped.proposals.unshift(finishProposal(stopgapProposal({ weekOf: lastWeek.start, expiresAt: londonMidnight(thisWeek.end), target: ladderTarget(ladder, lastWeek.start) })));
      if (answer === viaAsk && answer.state === 'digest_mismatch') holds.push({ reason: 'amended_digest_mismatch', detail: "The Monday ask's amended answer does not match its digest, so it was not counted." });
      activity.push(goodMeetingsLine({ answer, lastWeekOf: lastWeek.start, lastTarget: ladderTarget(ladder, lastWeek.start), thisTarget, targetSource, northStar: directive.north_star }));
      if (meetingsServed(capabilities)) activity.push(`Meeting coverage for ${lastWeek.start} is unknown. The calendar is not usable this run (${readReason(tapped?.reason ?? 'context_unread')}). The Monday fallback applies.`);
      goodMissing = `ask_${answer.state}`;
      goodObjective = goodMeetingsObjective({ answer, lastWeek, thisWeek, midnight: londonMidnight, timezone: TIMEZONE });
      // His Monday answer, counted, closes the Monday ask (N02).
      if (answer === viaAsk && answer.state === 'counted') events.push({ event: 'good_meetings_counted', proposal_id: `${STOPGAP_PREFIX}${lastWeek.start}`, at, evidence_url: null });
    }
    // A row whose words he called off more than once lately goes to the weekly review (N06).
    if (suppliedContext) for (const r of pitchOffReviews(suppliedContext.feedback, at)) mapped.proposals.unshift(doctrineProposal({ ...r, weekOf: thisWeek.start, expiresAt: londonMidnight(thisWeek.end) }));
    // The spec in force, and his ask to sign this week's while it is not signed: one Monday ask.
    if (week.post) mapped.proposals.unshift(week.post);
    if (week.source === 'signed') events.push({ event: 'week_spec_signed', proposal_id: `${SPEC_PREFIX}${thisWeek.start}`, at, evidence_url: null });
    holds.push(...week.holds); activity.push(...week.lines);
    if (week.spec) activity.push(...compiledDrift(week.spec, { northStarSha, weekGoalsSha: payloadDigest(directive.week_goals) }));
    // Intensity (C3; Ruling, Krish, 2026-10-29): the gap leads the report, and at U3 and above volume rises to the policy's bounds with no signed spec.
    const thisWeekCount = taps && readFor(taps, thisWeek, londonDate, { toDate: true }).complete ? countGood(taps.meetings, thisWeek, londonDate) : null;
    // A last confirmed value cannot fill a gap in this week's calendar.
    const gapStar = meetingsServed(capabilities) && !thisWeekCount ? { ...directive.north_star, current: null } : directive.north_star;
    const gap = gapOf({ northStar: gapStar, thisTarget, tapsThisWeek: thisWeekCount?.total ?? null, heldThisWeek: thisWeekCount?.held ?? null, untappedThisWeek: thisWeekCount?.unanswered ?? null });
    const intense = intensify(week.caps, { urgency: gap.urgency, source: week.source, policy });
    const caps = intense.caps;
    // The spec_unsigned hold names the caps this run uses: raised by urgency, it says so, never the lower settings (audit gm-10).
    if (intense.raised.length) for (const h of holds) if (h.reason === 'spec_unsigned') h.detail = `${h.detail.replace(/so today's settings apply: .*$/, '')}so today's settings apply, raised at U${gap.urgency} to config/policy.json's bounds: ${capsSummary(caps)}`;
    activity.push(intense.line);
    outcome.intensity = { urgency: gap.urgency, raised: intense.raised.length };
    const booked = suppliedContext ? bookings({ context: suppliedContext, at, weekStart: thisWeek.start, londonDate, addDays }) : null;
    activity.push(bookingLine(booked, visibilityTargets(policy)));
    // Drafts nobody sent for a week are held by name and asked for once (src/stages/waits.mjs); the engine sends and bins nothing.
    const unsent = suppliedContext ? draftsWait({ drafts: suppliedContext.records?.drafts, at, ...askBy }) : null;
    if (unsent) { holds.push(unsent.hold); waits.push(unsent); }
    if (canonLapsed) waits.push(canonWait({ ...canonReview, ...askBy }));
    // I-05: the meetings ahead, read tolerantly where served and counted in shadow (protocol 1.28.0).
    const ahead = suppliedContext ? upcomingLine(readUpcoming(suppliedContext, capabilities?.features)) : null;
    if (ahead) activity.push(ahead);
    // I-05: his Pipeline deals in detail, open and gone quiet, counted in shadow where served (protocol 1.30.0).
    const dealsRead = suppliedContext ? readDeals(suppliedContext, capabilities?.features) : null;
    const dealsNow = dealsRead ? dealsLine(dealsRead) : null;
    const dealsAt = dealsNow ? activity.push(dealsNow) - 1 : -1;
    // Traffic to mindmake.co: a supporting reading beside the number, never the number (Phase 1b).
    const placedHosts = suppliedContext ? bookedHosts(suppliedContext) : null;
    activity.push(...trafficLines({ web: directive.web, hosts: placedHosts ?? new Set() }));
    // Where mindmake.co's measurement hides a visit's path: one line, each check fail, watch, unknown or pass (src/stages/tracking.mjs).
    activity.push(trackingLine(trackingAudit({ tracking: directive.tracking, today, hosts: placedHosts })));
    // 1.16.0: Mindmake's share of the prepaid credits, read only where Control Center serves it; the daily credits session spends it (docs/CREDITS-SESSION.md).
    const credits = readCredits(directive.credits_block, capabilities?.features);
    const creditsNow = creditsLine(credits);
    if (creditsNow) activity.push(creditsNow);
    // I-11: whether this repository's protocol copy is the bundle Control Center serves; a counted line, never a hold.
    activity.push(bundleLine(verifyBundle(), capabilities?.protocol_bundle));
    // I-06: what became of the links the notes carried, one counts line, shadow only (src/stages/receipts.mjs).
    if (suppliedContext && suppliedContext.asset_opens !== undefined) activity.push(receiptsLine(receiptCounts(suppliedContext, capabilities?.features)));
    // 1.6.0: the five rows on his home screen, after everything else, in the room a report has left.
    let schema_version = SCHEMA_VERSION, rowsRun = null;
    // Momentum and wins (C4): the lane lines of this engine's recent reports, read from Control Center, and what has worked lately.
    let history = null;
    let seenBefore = null, recent = null;
    let historyRead = 'unserved';
    try { recent = await historyReader({ cc, mode, capabilities }); history = laneHistory(recent); seenBefore = shownHistory(recent); historyRead = recent === null ? 'unserved' : 'read'; } catch { recent = null; history = null; seenBefore = null; historyRead = 'failed'; }
    const pool = poolOf(suppliedContext);
    const won = suppliedContext ? readWins({ context: suppliedContext, meetings: taps?.meetings ?? null, at }) : null;
    const flat = poolFlat({ pool, history });
    const sourcing = suppliedContext ? sourcingRequests({ flat, research: suppliedContext.research ?? [], at, weekOf: thisWeek.start, lanesOn: { visibility: caps.rows.visibility?.on, events: caps.rows.events?.on } }) : [];
    // Without the lane lines of earlier reports a flat pool and a starved lane can never be seen, so no new shows or stages are
    // ever sourced and no starved-lane ask is posted. That was silent: the run's printed outcome now says which (momentum), and a
    // served read that fails is a hold.
    const laneLines = Array.isArray(history) ? history.length : 0;
    outcome.momentum = { history: historyRead, lane_lines: laneLines, pool: Number.isInteger(pool) ? pool : null, flat, sourcing_built: sourcing.length };
    if (mode === 'live' && suppliedContext && historyRead === 'failed') holds.push({ reason: 'lane_history_unread', detail: `Control Center serves this engine's earlier reports, but reading them failed this run, so a pool that has stood still and a lane at 0 for ${STARVED_RUNS} runs cannot be seen: no new shows or stages are sourced and no starved-lane ask is posted this run.` });
    // GET-GOING 1.11: Lane A's batch, read only when the signed spec turns the lane on and Control Center serves it (features.lane_a):
    // the recipients, the notes and his approved offer lines are private and live in Control Center, never in this repository.
    const askServed = takesAsks(capabilities);
    let askBatch = null;
    if (caps.asks?.on) {
      if (!askServed) holds.push({ reason: 'lane_a_not_served', detail: `The week spec he signed turns Lane A on, but Control Center does not serve the lane yet (features.lane_a at protocol ${LANE_A_VERSION}: the batch in the context, a Gmail lane that is not binned after 3 days, and one batch approval with its send window), so no ask was proposed.` });
      else if (suppliedContext?.lane_a === undefined || suppliedContext?.lane_a === null) holds.push({ reason: 'lane_a_no_batch', detail: 'The week spec he signed turns Lane A on and Control Center serves the lane, but no batch is filed yet, so no ask was proposed.' });
      else {
        const parsed = parseBatch(suppliedContext.lane_a);
        if (parsed.ok) askBatch = parsed.batch;
        else holds.push({ reason: 'lane_a_batch_invalid', detail: `The Lane A batch Control Center served could not be used (${parsed.reason.replace(/_/g, ' ')}), so no ask was proposed.` });
      }
    }
    if (suppliedContext && capabilities?.features?.rows === true && Array.isArray(capabilities.schema_versions) && capabilities.schema_versions.includes(ROWS_VERSION)) {
      phase = 'rows';
      // 1.7.0 and 1.8.0 only where Control Center serves them; an older one gets the rows without what it cannot read.
      const briefs = capabilities.schema_versions.includes(BRIEF_VERSION);
      const cards = briefs && capabilities.schema_versions.includes(CARD_VERSION);
      const pitches = cards && capabilities.schema_versions.includes(PITCH_VERSION);
      schema_version = pitches ? PITCH_VERSION : cards ? CARD_VERSION : briefs ? BRIEF_VERSION : ROWS_VERSION;
      const rows = await fiveRows({ cc, refreshOnly, context: suppliedContext, directive: { ...directive, week_goals: goalsForRows }, capabilities, mode, at, clock, canonReader, wordFiles, recordReader, briefs, pitches, caps, wins: won, sourcing, shown: seenBefore, morningCheck, gate, history: recent, coldEligibility, ownProfile: policy?.linkedin?.own_profile ?? null, asksBatch: askBatch, draftBounds: policy?.limits?.draft_backlog_bound ?? null, reportSchema, factsSwitch: policy?.proposal_facts?.on === true, jonnyDrafts, factPages, reports: recent });
      if (week.spec) activity.push(...compiledDrift(week.spec, { canon: rows.canonFiles }));
      if (!pitches) holds.push({ reason: 'pitch_needs_1_9_0', detail: "Control Center does not yet take pitches for Jonny's Gmail (protocol 1.9.0), so none were written." });
      const shown = cards ? rows.proposals : briefs ? rows.proposals.map(({ card, ...p }) => p) : rows.proposals.map(({ because, brief, card, ...p }) => p);
      // The report's 40 leave room for the asks after the rows, and the cut takes the lowest-ranked row actions first, so urgency's
      // wider rows never push out Jonny's pitches, invites or forms (cutReport).
      const fit = cutReport([...mapped.proposals, ...shown], Math.max(mapped.proposals.length, REPORT_MAX - ASKS_AFTER_ROWS));
      if (fit.dropped) holds.push({ reason: 'row_cap', detail: `${fit.dropped} more row actions wait for a later run; a report carries at most ${REPORT_MAX}, and the lowest-ranked row actions wait first.` });
      const kept = new Set(fit.kept);
      mapped.proposals = fit.kept;
      holds.push(...rows.holds); activity.push(...rows.activity);
      // Each lane as posted, not as prepared (C4).
      rows.counts.lanes = postedLanes(rows.counts.lanes, shown.filter(p => kept.has(p)));
      rows.shown = shown;
      outcome.rows = rows.counts;
      rowsRun = rows;
      // 5.13: once the rows are built, the deals line counts the catch-ups they proposed.
      if (dealsAt >= 0 && Number.isInteger(rows?.counts?.deal_catchups)) activity[dealsAt] = dealsLine(dealsRead, rows.counts.deal_catchups);
    }
    // The batch is read but the rows phase never ran (features.rows at the rows version not served): say so, never a silent lane.
    if (askBatch && !rowsRun) holds.push({ reason: 'lane_a_needs_rows', detail: `The week spec he signed turns Lane A on and a batch is filed, but Control Center does not serve the rows phase the asks run in (features.rows at protocol ${ROWS_VERSION}), so no ask was proposed.` });
    if (won) activity.push(winsLine(won));
    let outlookNow = null;
    // GET-GOING M5: what this week's step needs, from this engine's own sends and his verdicts, never from an assumed rate.
    // It shares the sends line, whose sends it is read from, because a report holds 40 lines.
    if (suppliedContext) {
      const sendsAt = activity.findIndex(l => SENDS_LINE.test(l));
      const outlook = forecast({ drafts: suppliedContext.records?.drafts, verdicts: taps?.complete ? taps.meetings : null, target: thisTarget, at, outcomes: capabilities?.features?.mail_outcomes === true });
      if (takesForecast(capabilities, REPORT_SCHEMA, 'forecast')) outlookNow = forecastField({ outlook, count: thisWeekCount, from: thisWeek.start, to: addDays(thisWeek.end, -1) });
      if (sendsAt >= 0) activity[sendsAt] = `${activity[sendsAt]} ${forecastLine(outlook, 499 - activity[sendsAt].length)}`;
      else activity.push(forecastLine(outlook));
    }
    // GET-GOING 1.11: Lane A's outcomes, counts only, whenever the lane is on or has drafts on record: drafted, sent, replied, session agreed, paid by ref.
    const askDrafts = Array.isArray(suppliedContext?.records?.drafts) && suppliedContext.records.drafts.some(d => d?.job === ASK_LANE);
    if (suppliedContext && (caps.asks?.on || askDrafts)) {
      const outcomes = askOutcomes({ context: suppliedContext, features: capabilities?.features, refs: rowsRun?.asks?.refs ?? new Map() });
      // The pass bar's size is the batch the lane proposed (at most the spec's max), and its sends are counted inside the batch's window.
      const testSize = askBatch ? Math.min(askBatch.asks.length, Number.isInteger(caps.asks?.max) ? caps.asks.max : 0, ASKS_MAX) : null;
      const askNow = askLine({ run: rowsRun?.asks?.run ?? null, outcomes, test: askTest(outcomes, at, { size: testSize, window: askBatch?.send_window ?? null }), served: askServed });
      if (askNow) activity.push(askNow);
      outcome.asks = { ...(rowsRun?.asks?.run?.counts ?? {}), outcomes: outcomes.read ? outcomes.counts : null };
    }
    // GET-GOING 1.7: call prep for every meeting booked for tomorrow; the buyer groups come from the canon the rows read this run, else
    // they are said missing. Where Control Center takes it (features.call_prep, 1.40.0) each prep that meets the protocol's rules goes in
    // the report, for the meeting's card in Pipeline (Ruling, Krish, 2026-11-15); otherwise it is counted in shadow (src/stages/callprep.mjs).
    const prepped = suppliedContext ? callPreps({ context: suppliedContext, features: capabilities?.features, buyer: rowsRun?.canon?.buyer ?? null, at, londonDate, addDays }) : null;
    const prepSend = prepped?.read && takesCallPrep(capabilities, REPORT_SCHEMA) ? callPrepField(prepped, suppliedContext, REPORT_SCHEMA) : null;
    const prepNow = callPrepLine(prepped, prepSend, capabilities?.features?.call_prep === true);
    if (prepNow) activity.push(prepNow);
    // A lane at 0 for three runs is one strategy ask a week; an open plan gets a check-in every other day (C4).
    const laneOn = { ...Object.fromEntries(ROWS.map(r => [r, caps.rows[r]?.on !== false])), podcasts: caps.rows.visibility?.on !== false, invites: caps.rows.visibility?.on !== false, stages: caps.rows.events?.on !== false };
    const starved = rowsRun ? starvedLanes({ lanes: rowsRun.counts.lanes, history, holds, on: laneOn }) : [];
    const gapNow = gapLine(gap, directive.north_star.reason);
    // GET-GOING M1: what sits unsent in each box, on the report's first line and never in the words of an ask.
    const backlog = suppliedContext ? backlogOf(suppliedContext.records?.drafts, { at, start: londonMidnight(thisWeek.start), end: londonMidnight(thisWeek.end), outcomes: capabilities?.features?.mail_outcomes === true }) : null;
    const askStarved = starvedProposal({ starved, weekOf: thisWeek.start, expiresAt: londonMidnight(thisWeek.end), gap: gapNow, decisions: decisionsRead ?? [] });
    if (starved.length) activity.push(`Starved: ${starved.map(s => s.lane.replace('_', ' ')).join(', ')} at 0 for ${STARVED_RUNS} runs${askStarved ? '; one strategy ask on his list says what feeds each' : '; he has answered this week\'s ask'}.`);
    else if (rowsRun && history === null && mode === 'live') activity.push(`Starved lanes: not known, because this engine's recent reports could not be read; no lane is assumed fed or starved.`);
    if (askStarved) mapped.proposals.unshift(finishProposal(askStarved));
    const checked = decisionsRead ? checkIn({ decisions: decisionsRead, weekOf: thisWeek.start, today, expiresAt: londonMidnight(addDays(today, CHECK_IN_DAYS)), gap: gapNow, lanes: rowsRun?.counts.lanes ?? null, starved }) : { proposal: null, holds: [], plan: null };
    holds.push(...checked.holds);
    if (checked.proposal) { mapped.proposals.unshift(finishProposal(checked.proposal)); activity.push(`Check-in on open plan ${checked.plan}: on his list, every ${CHECK_IN_DAYS} days while it is open.`); }
    // Rule 5 at U4 and U5 (ENGINE-PROTOCOL.md): where Control Center serves divergent-thinker and no other strategy ask is in this
    // report, one unconventional new route to the number a London week, checked against the engine's walls and lint first; the rest in the lines.
    // The week's one change is read against the mapped consensus once a week, a note only. Unserved: no call, a quiet count.
    const recovery = await recoveryStep({ cc, refreshOnly, capabilities, mode, held, urgency: gap.urgency, proposals: mapped.proposals, decisions: decisionsRead, recent, weekOf: thisWeek.start, gap: gapNow, expiresAt: londonMidnight(thisWeek.end), finish: finishProposal });
    if (recovery.proposal) mapped.proposals.unshift(recovery.proposal);
    activity.push(...recovery.lines);
    // His list shows one ask of this engine at a time, so a wait goes in the words of the plan or check-in there, or is itself the plan (src/stages/waits.mjs).
    const placed = placeWaits({ proposals: mapped.proposals, waits, finish: finishProposal });
    mapped.proposals = placed.proposals;
    if (placed.line) { activity.push(placed.line); outcome.waits = placed.outcome; }
    const weekChange = mapped.proposals.find(p => p.proposal_id.startsWith('gmi-'))?.title ?? strategic?.review?.experiment ?? null;
    const consensus = await consensusStep({ cc, refreshOnly, capabilities, mode, held, change: weekChange, recent, weekOf: thisWeek.start });
    activity.push(...consensus.lines);
    outcome.divergent = { ...recovery.outcome, ...consensus.outcome, ...(recovery.outcome.served === false ? { not_served: 1 } : {}) };
    // Nobody he skipped for now is written to by any row or plan, and the message he skipped is kept as it was (src/stages/skips.mjs).
    const awayNow = skippedPeople(suppliedContext?.records?.drafts, started_at);
    const kept = awayNow.size && !skipsUnread ? await keepSkipped({ cc, wanted: toKeep(suppliedContext, started_at), capabilities, digest: reportDigest, drafts: suppliedContext.records.drafts }) : { proposals: [], versions: [], missing: 0, old: 0 };
    if (awayNow.size) {
      const gone = awayHeld(mapped.proposals, awayNow);
      mapped.proposals = mapped.proposals.filter(p => !gone.has(p.proposal_id));
      if (rowsRun) { const left = new Set(mapped.proposals); rowsRun.counts.lanes = postedLanes(rowsRun.counts.lanes, rowsRun.shown.filter(p => left.has(p))); }
      activity.push(skipsLine({ away: awayNow.size, kept: kept.proposals.length, unread: skipsUnread }));
      if (kept.missing) holds.push(lostHold(kept.missing));
      if (kept.old) holds.push(oldHold(kept.old));
    }
    const reportMax = REPORT_MAX - kept.proposals.length;
    if (mapped.proposals.length > reportMax) {
      const fit = cutReport(mapped.proposals, reportMax);
      holds.push({ reason: 'row_cap', detail: `${fit.dropped} more row actions wait for a later run; a report carries at most ${REPORT_MAX}, and the lowest-ranked row actions wait first.` });
      mapped.proposals = fit.kept;
      if (rowsRun) { const kept = new Set(fit.kept); rowsRun.counts.lanes = postedLanes(rowsRun.counts.lanes, rowsRun.shown.filter(p => kept.has(p))); }
    }
    // The last net before the report (Ruling, Krish, 2026-11-18; src/stages/unnamed.mjs): a proposal whose outbound words, in his name or
    // Jonny's, name the company Krish does not name is held, whichever lane wrote it. His card and the why are never read.
    const named = unnamedHeld(mapped.proposals);
    if (named.size) {
      mapped.proposals = mapped.proposals.filter(p => !named.has(p.proposal_id));
      holds.push(unnamedHoldLine(named.size));
      if (rowsRun) { const kept = new Set(mapped.proposals); rowsRun.counts.lanes = postedLanes(rowsRun.counts.lanes, rowsRun.shown.filter(p => kept.has(p))); }
    }
    const lanesNow = rowsRun ? lanesLine(rowsRun.counts.lanes, pool) : null;
    // Plans Control Center can never run, because the Advisory record each rests on is gone, are taken back (1.10.0).
    let withdrawn = capabilities?.features?.withdrawn === true && Array.isArray(capabilities?.schema_versions) && capabilities.schema_versions.includes(MEETINGS_VERSION) && suppliedContext
      ? deadPlans(suppliedContext, new Set(mapped.proposals.map(p => p.proposal_id))) : [];
    // 1.10.0 adds origin_candidates and withdrawn and changes nothing earlier, so a run that can send them does.
    const isNote = p => { try { return JSON.parse(p.exact_payload ?? 'null')?.kind === 'show_notes_ask'; } catch { return false; } };
    const wants110 = !!taps || withdrawn.length > 0 || mapped.proposals.some(isNote);
    if (wants110 && (schema_version === PITCH_VERSION || schema_version === SCHEMA_VERSION)) schema_version = MEETINGS_VERSION;
    else if (wants110) { origin_candidates = null; withdrawn = []; mapped.proposals = mapped.proposals.filter(p => !isNote(p)); holds.push({ reason: 'meetings_need_1_9_0', detail: 'Control Center serves 1.10.0 but not every earlier version this run, so no origin candidates, withdrawals or show-notes notes were sent.' }); }
    if (withdrawn.length) activity.push(`Took back ${withdrawn.length} pending plan${withdrawn.length === 1 ? '' : 's'} whose Advisory record Control Center no longer holds, so ${withdrawn.length === 1 ? 'it' : 'they'} could never run and no longer wait on his list.`);
    holds.push(...mapped.holds); activity.push(...mapped.activity);
    // The directive's constraints, in shadow until the switch (plan section 3): counted and reported, nothing hidden.
    const c = directive.constraints;
    if (c) {
      const walled = mapped.proposals.filter(p => ['send', 'post', 'spend'].includes(p.wall)).length;
      const spend = mapped.proposals.reduce((sum, p) => sum + (typeof p.amount_usd === 'number' ? p.amount_usd : 0), 0);
      activity.push(`Constraints, in shadow: ${walled} walled proposal${walled === 1 ? '' : 's'}${c.max_actions !== null ? ` against max_actions ${c.max_actions}` : ''}, ${spend} USD proposed${c.spend_cap_usd !== null ? ` against a spend cap of ${c.spend_cap_usd}` : ''}. Nothing is held by them yet.`);
    } else activity.push('Constraints: the directive carried none this run, so none are assumed.');
    // GET-GOING M10: module sales and retainers, counts only, once Control Center serves them.
    const moneyNow = moneyLine(moneyCounts(suppliedContext, capabilities));
    if (moneyNow) activity.push(moneyNow);
    // GET-GOING M9: where AI assistants send his buyers, counted from the stored answers served; no site is named.
    const market = suppliedContext ? marketLine(marketWatch({ context: suppliedContext, canon: rowsRun?.canon ?? null, at })) : null;
    if (market) activity.push(market);
    // GET-GOING M4a, off: whether a reply could offer times today, counted in the printed outcome only. No reply is written.
    if (suppliedContext) outcome.reply_times = replyTimesCount({ context: suppliedContext, capabilities, at });
    // GET-GOING M2, until Control Center serves batches: what one approval of the day's exact batch would cover, counted in the printed outcome only.
    const batched = suppliedContext && !takesBatches(capabilities) ? batchable({ proposals: mapped.proposals, context: suppliedContext, networkRoutes: capabilities?.features?.network_routes === true }) : null;
    if (batched) outcome.day_batch = batchCounts(batched);
    const approved = directive.decisions_since.filter(d => d.decision === 'approved');
    const decisionsLine = proposals => {
      const current = new Map(proposals.map(p => [p.proposal_id, p.payload_sha256]));
      return `Control Center returned ${directive.decisions_since.length} decisions from the last seven days: ${approved.length} approved, ${directive.decisions_since.length - approved.length} declined; ${approved.filter(d => d.payload_sha256 && current.get(d.proposal_id) === d.payload_sha256).length} approvals match a payload in this report.`;
    };
    const decisionsAt = activity.length;
    activity.push(decisionsLine(mapped.proposals));
    // A live run that read work and prepared nothing, with no hold to say why, is held by name, never a quiet success (F48).
    const served = n => Array.isArray(n) && n.length > 0;
    const pitchesServed = [ROWS_VERSION, BRIEF_VERSION, CARD_VERSION, PITCH_VERSION].every(v => capabilities?.schema_versions?.includes(v));
    const rowWork = rowsRun && (served(suppliedContext.amplifier_candidates) || served(suppliedContext.quiet_ties) || (pitchesServed && (served(suppliedContext.records?.visibility) || served(suppliedContext.records?.guests))));
    if (mode === 'live' && rowWork && !rowsRun.proposals.length && !rowsRun.holds.length) {
      holds.push({ reason: 'nothing_prepared', detail: 'Control Center served people and stages to work on, and this run prepared nothing and held nothing, so it says so rather than reading as done.' });
    }
    const observed_at = clock();
    const objectives = [
      outlookNow ? { ...goodObjective, forecast: outlookNow } : goodObjective,
      ...bookingObjectives({ booked, thisWeek, at, midnight: londonMidnight, addDays, londonDate, timezone: TIMEZONE }),
      ...(outcomes ? outcomeScorecard(outcomes, observed_at) : objectiveReadings({ at: observed_at, activatedOn }))
    ].slice(0, 20);
    // The crew, in shadow until the switch (plan section 3): each specialist's lint and measured check, counted and reported, nothing held or hidden.
    const crew = crewShadow({ proposals: mapped.proposals, context: suppliedContext && directive.library ? { ...suppliedContext, library: directive.library } : suppliedContext, canon: rowsRun?.canon ?? null, research: rowsRun?.research ?? null, at, caps, constraints: c, objectives, activity, origin_candidates, taps, lastWeek, londonDate });
    activity.push(...crew.lines);
    // Plan section 12, M3 to M5: the guest standard, the visibility standard and room scoring, ported from Control
    // Center, in shadow beside its own verdicts: one counted line each, nothing held or changed. A fault here never fails the run.
    // Plan section 12, M6, M9 and M12: the pilot machine, the outreach briefs and the legacy ingest gate, the same way.
    // Plan section 12, M7, M10 and M13: the focus playbooks, the suppression of his Nos and the places and questions, the same way.
    // M10's list and taxonomy go out only once Control Center's capabilities say it applies them; its own rules then stop deciding.
    const suppressed = capabilities?.features?.suppression === true && suppliedContext ? suppressionFields(suppliedContext, at) : { fields: null, hold: null };
    if (suppressed.hold) holds.push(suppressed.hold);
    if (suppliedContext) for (const shadow of [guestsShadow, visibilityShadow, roomsShadow, pilotsShadow, briefsShadow, qualifyShadow, playsShadow, suppressionShadow, placesShadow]) {
      try { const { line } = shadow({ context: suppliedContext, canon: rowsRun?.canon ?? null, at, sent: !!suppressed.fields }); if (typeof line === 'string' && line) activity.push(line); }
      catch { activity.push(`${shadow.name}: could not be read this run, so it says nothing rather than a guess.`); }
    }
    // 1.22.0: Mindmake's AI answers are answers-engine's: one line, and the weekly plan's questions to AEO when none are on file.
    // The recent reports say which exact lists it already asked for (their digest marks), so a digest that never meets never asks every day.
    // GET-GOING M6: the pages answers-engine's kits asked for. Which he said yes to, and which this run's own read finds live, told to it once each.
    const kitsOn = !refreshOnly && mode === 'live' && directive.ai_answers_served && directive.ai_answers_readable && directive.ai_answers_detail === true && capabilities?.features?.ai_answers === true;
    const kitDecisions = kitsOn ? await sinceDecisions() : null, request = {};
    const pages = kitsOn ? await kitPages({ standing: directive.ai_answers, decisions: kitDecisions, at, readPages: pagesReader }) : null;
    activity.push(...await answersStep({ cc, refreshOnly, standing: directive.ai_answers, served: directive.ai_answers_served, readable: directive.ai_answers_readable, detail: directive.ai_answers_detail, capabilities, mode, context: suppliedContext, canon: rowsRun?.canon ?? null, reports: recent, extra: pages?.extra ?? [], state: request }));
    if (pages && Number.isInteger(request.waiting)) activity.push(...await kitPagesStep({ cc, pages, request, reports: recent, at }));
    // 1.26.0, features.ai_answers_detail (Ruling, Krish, 2026-11-13): AEO's win kits, read and kept in memory only; their off-site places are prepared targets (src/stages/offsite.mjs), and the report carries counts.
    if (directive.ai_answers_served && directive.ai_answers_readable) {
      try { const line = weeklyKitsLine(weeklyAnswerKits({ standing: directive.ai_answers, detail: directive.ai_answers_detail })); if (line) activity.push(line); }
      catch { activity.push('AI-answer kits from answers-engine: could not be read this run, so none are carried.'); }
    }
    // The Phase 5 switch (src/crew/switch.mjs): one readiness line every run. Only this week's signed spec with
    // `enabled: true`, five proof runs, the shadow lines and the number measured make the crew hold what it finds.
    let proofRuns;
    try { proofRuns = await proofReader({ cc, run_id, revision, mode, capabilities }); } catch { proofRuns = { count: null, reason: 'the past reports could not be read' }; }
    const readyNow = readiness({ week, objectives, activity, proofRuns });
    activity.push(readinessLine(readyNow));
    const way = route(readyNow, { mode, revision });
    if (way.line) activity.push(way.line);
    if (way.enforce) {
      // His own signing asks are never held by the crew: they are how he turns the route off. Nor are the engine's asks of him (a check-in, a starved lane, what waits on a person).
      const held = enforce({ proposals: mapped.proposals, findings: crew.findings, exempt: id => [SPEC_PREFIX, STOPGAP_PREFIX, CHECK_IN_PREFIX, STARVED_PREFIX, ...WAIT_PREFIXES].some(x => id.startsWith(x)) });
      mapped.proposals = held.kept;
      holds.push(...held.holds);
      activity[activity.indexOf(crew.lines[0])] = crew.enforcedLine();
      activity[decisionsAt] = decisionsLine(mapped.proposals);
    }
    // Every report leads with the gap: X of Y, U-n, short by Z, unknown where it is unknown.
    // The lane line comes next, so the 40 lines a report keeps always carry it for the runs after this one.
    // What this report showed, for the runs after it to rotate past (rows.mjs, shownLine).
    const shownNow = rowsRun ? shownLine(mapped.proposals.filter(p => /^gm[wp]-/.test(p.proposal_id))) : null;
    // GET-GOING M2 (Ruling, Krish, 2026-12-26): each box's emails for the day go to him as one exact batch, after every check on them, only where Control Center serves batches.
    const beforeBatch = mapped.proposals;
    if (suppliedContext && takesBatches(capabilities)) {
      const day = await proposeBatches({ cc, proposals: mapped.proposals, context: suppliedContext, capabilities, decisions: await sinceDecisions(), recent, run_id, today, at, expiresAt: new Date(Date.parse(londonMidnight(addDays(today, 1))) + 18 * 3600000).toISOString(), finish: finishProposal, withdrawnRoom: 40 - withdrawn.length });
      mapped.proposals = day.proposals; withdrawn = [...withdrawn, ...day.withdrawn]; holds.push(...day.holds); if (day.line) activity.push(day.line);
      outcome.day_batch = day.outcome;
    }
    // GET-GOING M6 (Ruling, Krish, 2026-12-27): the best answer kit as one strategy ask, one page a London week, whatever else waits for him.
    let pageMark = pageAsked(recent, thisWeek.start);
    if (kitsOn) {
      const kit = kitAsk({ standing: directive.ai_answers, decisions: kitDecisions, reports: recent, live: pages.written, weekOf: thisWeek.start, weekStart: londonMidnight(thisWeek.start), expiresAt: londonMidnight(addDays(thisWeek.start, 7)) });
      const room = mapped.proposals.length < reportMax;
      if (kit.proposal && room) { mapped.proposals = [...mapped.proposals, finishProposal(kit.proposal)]; pageMark = kit.mark; }
      outcome.answer_kits = kit.proposal && !room ? { ...kit.outcome, asked: 0, reason: 'report_full' } : kit.outcome;
    }
    const pageLine = pageAskLine(pageMark, thisWeek.start);
    // 1.20.0: what this run did with Krish's instruction leads, by its id and digest only, never his words.
    const told = instructionWork({ read: directive.instruction, held, rowsRan: !!rowsRun, proposals: mapped.proposals, seen: instructionSeen(recent, directive.instruction.id), last: lastAck(recent, directive.instruction.id), receivedAt: started_at, at: observed_at });
    // This repository's own state files, read once: the age of the number's last reading leads the report while last week's count is missing.
    let files = {};
    try { files = await stateReader(); } catch { files = {}; }
    const reading = { now: files?.now, today, missing: goodObjective.availability === 'measured' ? null : goodMissing ?? 'unread' };
    const age = readingAge(reading), stale = takesForecast(capabilities, REPORT_SCHEMA, 'reading_stale') ? staleHold(readingDays(reading), goodObjective.key) : null;
    // First, so a full report never drops it.
    if (stale) holds.unshift(stale);
    activity.unshift(...(told ? [told.activity] : []), ...leadLines(gapNow, [...age, ...verdictReading(lateVerdicts(taps, at)), ...backlogReadings(backlog)]), ...(lanesNow ? [lanesNow] : []), ...(shownNow ? [shownNow] : []), ...(pageLine ? [pageLine] : []));
    // The engine's state (1.20.0), from the same files and this run's numbers, never invented; only where the directive says features.engine_state.
    let stateNow = null;
    if (takesEngineState(directive, REPORT_SCHEMA, capabilities)) {
      stateNow = engineState({
        priorities: priorities({ gap, ladder, booked, targets: visibilityTargets(policy), raised: intense.raised.length, starved, starvedRuns: STARVED_RUNS }),
        obsessions: obsessions(northStarText),
        next_steps: nextSteps({ ...(files ?? {}), today }),
        acks: told?.acks ?? []
      });
    }
    if (told) outcome.instruction = told.outcome;
    // GET-GOING 1.3: the cold lane's line, from what this report carries after every cut, so a later run the same New York day counts its slots.
    if (rowsRun?.cold) activity.push(coldLine({ counts: rowsRun.cold.counts, before: rowsRun.cold.before, posted: beforeBatch.filter(isColdProposal) }));
    activity.push('Preparation used the existing daily dispatch. External actions require exact approval, a supported connector and independently verified receipts. Native drafts and human edits remain with their owners.');
    // Kept messages go in last: they are in no batch, no lane count and no cut.
    if (kept.proposals.length) mapped.proposals = [...cutReport(mapped.proposals, reportMax).kept, ...kept.proposals];
    schema_version = kept.versions.reduce(laterVersion, schema_version);
    // What he already decided about each ask, before the report goes (src/stages/earlier.mjs).
    const earlier = await alreadyDecided(mapped.proposals, { cc, capabilities, withdrawn });
    mapped.proposals = earlier.kept;
    if (earlier.line) { activity.push(earlier.line); outcome.earlier = { left_out: earlier.held.length }; }
    const report = buildReport({
      schema: reportSchema, run_id, mode, observed_at, status: !snapshot && !strategic ? 'degraded' : holds.some(h => !STANDING_HOLDS.has(h.reason)) ? 'held' : 'ready',
      source: strategicSource ?? { revision: snapshot && snapshot.source_revision.length <= 128 ? snapshot.source_revision : revision, captured_at: snapshot?.generated_at ?? observed_at },
      objectives, activity, proposals: mapped.proposals, events: events.slice(0, 40), holds, schema_version, origin_candidates, withdrawn, found_routes: rowsRun?.found_routes ?? null, circle: rowsRun?.circle ?? null, mirror: rowsRun?.mirror ?? null,
      engine_state: stateNow, call_prep: prepSend?.entries ?? null,
      ...(suppressed.fields ?? {})
    });
    if (stateNow) outcome.engine_state = Object.fromEntries(ENGINE_STATE_KEYS.map(k => [k, report[k]?.length ?? 0]));
    // A live run that read nothing to plan from is held by its class (F48): the report says degraded, and the attempt says why, never succeeded.
    // A synthetic run is a harness for one path, so it keeps reporting how the protocol went.
    outcome.held = mode !== 'live' ? null : !snapshot && !strategic ? (capabilities?.features?.context ? 'context_unread' : 'nothing_read') : holds.some(h => h.reason === 'nothing_prepared') ? 'nothing_prepared' : null;
    return await publish(report, { goodMissing, outcomes, readFailures });
  } catch (error) {
    return await finish('failed', errorCode(error, phase));
  }

  // One submission and one readback, including a conflict or lost response.
  async function publish(report, { goodMissing, outcomes, readFailures = [], heldOnly = false } = {}) {
    outcome.report = { status: report.status, payload_sha256: report.payload_sha256, proposals: report.proposals.length, walled: report.proposals.filter(p => p.wall !== 'none').length, holds: report.holds.map(h => h.reason), objectives: report.objectives.map(o => ({ key: o.key, availability: o.availability, ...(o.availability === 'missing' ? { reason: missingCode(o.key, { good: goodMissing, outcomes: !!outcomes }) } : {}) })), replayed: null };
    if (readFailures.length) outcome.report.read_failures = readFailures;
    phase = 'report';
    let ack = null, stored = null;
    try { ack = await cc.postReport(report); }
    catch (error) {
      // A refusal wrote nothing. A conflict or a lost response is read back, never resent.
      if (error?.status && !(error.status === 409 && error.code !== 'engine_inactive')) return await finish('failed', errorCode(error, 'report'));
      phase = 'readback';
      try { stored = await cc.readReport(run_id); } catch { return await finish(error?.status === 409 ? 'failed' : 'unknown', error?.status === 409 ? 'report_conflict' : 'readback_unconfirmed'); }
      if ((stored?.sent_sha256 ?? stored?.payload_sha256) !== report.payload_sha256) return await finish(error?.status === 409 ? 'failed' : 'unknown', error?.status === 409 ? 'report_conflict' : 'readback_unconfirmed');
    }
    outcome.report.replayed = ack ? ack.replayed : null;
    // 1.18.0: what Control Center did with the found routes this report carried, counted, never an address.
    const routesAnswer = foundRoutesAnswer(report.found_routes?.length ?? 0, ack?.found_routes);
    if (routesAnswer) outcome.found_routes = routesAnswer;
    // 1.19.0: what Control Center did with the circle, counted, never a name.
    const circleSaid = circleAnswer(report.circle?.length ?? 0, ack?.circle);
    if (circleSaid) outcome.circle = circleSaid;
    // 1.40.0: what Control Center did with the call prep, counted, never a meeting id, a name or a word of it.
    const prepSaid = callPrepAnswer(report.call_prep?.length ?? 0, ack?.call_prep);
    if (prepSaid) outcome.call_prep = prepSaid;
    // 1.20.0: what Control Center did with the acks, counted.
    if (outcome.instruction && report.instruction_acks?.length) outcome.instruction.answer = acksAnswer(ack?.instruction_acks);
    phase = 'readback';
    try { stored ??= await cc.readReport(run_id); } catch { return await finish('unknown', 'readback_unconfirmed'); }
    // The protocol wraps the stored report. In-memory transports can give
    // the body directly. Either way, an echoed digest alone proves nothing.
    const body = stored?.report ?? stored;
    // 1.64.0: a fact Control Center left out is not in the report it keeps, whose digest is then `kept_sha256`. With no answer to read that
    // from, the stored report names this one as `sent_sha256` (checked above). Either way nothing but facts may differ.
    const keptSha = ack ? ack.kept_sha256 ?? report.payload_sha256 : stored?.payload_sha256;
    if (stored?.payload_sha256 !== keptSha || body?.payload_sha256 !== keptSha || reportDigest(body) !== keptSha
      || (keptSha !== report.payload_sha256 && !onlyFactsLeft(report, body))) return await finish('failed', 'readback_mismatch');
    const lostFacts = droppedFacts({ ack, sent: report, kept: body });
    if (lostFacts) outcome.report.facts_dropped = lostFacts;
    outcome.report.read_back = true;
    if (heldOnly) return await finish('succeeded', null);
    phase = 'decisions';
    const decisions = await cc.decisions(new Date(Date.parse(started_at) - 7 * DAY).toISOString());
    const digests = new Map(report.proposals.map(p => [p.proposal_id, p.payload_sha256]));
    outcome.decisions = {
      read: decisions.length,
      approved_matching: decisions.filter(d => d.decision === 'approved' && d.payload_sha256 && digests.get(d.proposal_id) === d.payload_sha256).length,
      approved_changed: decisions.filter(d => d.decision === 'approved' && digests.has(d.proposal_id) && digests.get(d.proposal_id) !== d.payload_sha256).length,
      declined: decisions.filter(d => d.decision === 'declined').length,
      done: decisions.filter(d => d.decision === 'done').length
    };
    return await finish(outcome.held ? 'failed' : 'succeeded', outcome.held);
  }
}
