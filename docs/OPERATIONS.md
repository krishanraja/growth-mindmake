# Operate the producer

This repository is the growth-mindmake producer. The trusted-distribution scope
accepted on 22 October includes the shared Control Center context, outcome and
approved-action flow. [RELEASE.md](RELEASE.md) owns completion status;
[CONTROL-CENTER-BRIEF.md](CONTROL-CENTER-BRIEF.md) owns the contract.

## Release the trusted-distribution cycle

These steps apply to a separately authorised consumer rollout. For the current meeting report, start with [the release record](RELEASE.md) and [the normal dispatch](#control-center-daily-dispatch). Inspect the existing receipt to verify a merge. Do not start a new job to prove the previous one ran.

1. Verify the Control Center repository, production project/domain, database
   binding and current known-good deployment together. Record the exact rollback
   revision privately. Obtain the named production-release approval.
2. Release Control Center's additive protocol and action journal migration.
   Read back the registry: autonomous mode, ten held intros, original five
   qualified conversations and one paid proof, and the unchanged activation date.
   Verify the new context/outcome feature flags with the engine's managed bearer.
3. Release this producer after the consumer is ready. The existing dispatch
   uses `CONTROL_CENTER_ENGINE_TOKEN`; no local browser session or new schedule
   is required. Its legacy snapshot credential is no longer needed for the
   shared context path.
4. Run one bounded preparation canary with a distinct run kind. Read the exact
   stored report, native references, missing coverage and attempt back. A restart
   reads that day's existing report rather than repeating actions.
5. Review the finished campaign plan in Control Center. Its approval permits
   preparing the exact go-live, which needs its own approval. The first supported
   connector is plain zero-cost email without assets. Other routes stay blocked.
   Test real delivery only on the exact approved recipient and action.
6. Independently read the verified provider receipt and the native lifecycle
   completed by Control Center's existing done-check sweep. A submitted, claimed
   or unknown action never triggers a resend. Reconcile known provider ids with
   the executor's reconciliation operation. Unknown provider ids need a human
   investigation, not another send.

Rollback stops approved execution by restoring handcrafted mode and the known-good
deployment/producer revision. Keep the private action journal and all draft
history. Preserve the original activation date and commercial outcomes.

The weekly review is included in daily reports with a stable London-week identity.
The fortnightly rebalance cadence is explicit; the initial allocation remains
70/30 until enough observed outcomes justify a change. Missing correspondence,
transcripts, recognition outcomes or costs must be shown as unknown, never zero.

## Local verification

Use Node 24 or later from this repository:

```sh
npm ci
npm run contracts
npm run check
npm test
npm run conveyor
npm run demo -- --summary
npm run demo:review
npm run demo:engine
npm run mutate
npm run check:manual
```

`npm test` includes tests/dispatch.test.mjs, which runs the whole dispatch loop against a local stand-in for the protocol (tests/support/engine-protocol-service.mjs): the worked example's digest, schema-valid reports, replay, a 409 conflict, a 401, a lost response, `engine_inactive`, decisions and the CLI's redaction.

The demos use fixed synthetic fixtures and clocks. They prove reproducible full-engine preparation, the older outbound interface and weekly review, not current production state. The test harness owns its synthetic consumer and records no live person or commercial outcome. Keep fixture evidence separate from private operational evidence. The contracts command independently compares all seven source files with the frozen manifest; do not renew a digest to conceal a mismatch.

CI (.github/workflows/ci.yml) runs those checks, `npm run mutate` and the check on [the quality manual](QUALITY_MANUAL.md) (`npm run check:manual`) on every pull request and push to main. Its `fold` job closes sessions out: on a push to main it runs ai-harness's closeout hook (`.claude/hooks/harness-closeout.mjs --fold`, read from ai-harness main at run time) on the newest main, which writes each note in now-notes/ into NOW.md (its status under "Where it is right now", its next action and North Star check under "What is next", its change under "What changed recently") and removes the note, then commits `docs(closeout): ...` as the Actions bot. A session therefore writes `now-notes/YYYY-MM-DD-<slug>.md` (`Status:`, `Next:`, optionally `Changed:`, and `North Star check (YYYY-MM-DD): holds.`) and leaves NOW.md alone, so two pull requests never conflict over it.

## Private artifacts and managed access

.env.example documents symbolic variable names. The application does not load a local .env automatically. Never paste credential values into a command, prompt, report or repository. The manual Actions runner uses the existing repository growth secret through its configured runtime interface; a managed binding is not proof that a consumer implements this release's contracts.

Optional private plan output may be written only under ignored runtime/. Ignoring a file does not make it safe to upload, include in a pull request or publish as a CI artifact. Live terminal output and raw reports require the same privacy discipline. CI should print counts and opaque identities only.

## Readiness and execution

Readiness is a read-only capability check. It checks the consumer's advertised features, exact contract digests and activation state. Doctor additionally reads and validates the bounded snapshot, buyer definition and current canon. A dry weekly review separately requires complete, current global review context. None creates a draft, attempt, feedback record, schedule or activation date. A successful authenticated read establishes only the capability actually checked.

| Command | Producer behaviour |
| --- | --- |
| `npm run readiness` | Read capabilities and compare contract digests/features; no writes. Incompatible advertised support returns a non-ready result. |
| `npm run doctor` | Validate the source snapshot and read-only capabilities; no writes. |
| `npm run engine -- --summary` | Read the complete selected job context and prepare a dry cycle across all campaigns and lifecycle work. |
| `npm run engine -- --commit --summary` | After separate consumer rollout and actual activation, journal, persist and independently read back the complete private work batch. |
| `npm run daily` | Prepare a dry plan from the bounded source page; selected-page outcome counts remain provisional. |
| `npm run weekly-review -- --summary` | Read complete global review context and prepare a dry review; no writes. |
| `npm run daily -- --commit` | After separate consumer readiness and canonical activation, journal an attempt and persist a daily batch with independent readback. |
| `npm run weekly-review -- --commit --summary` | Under the same gates, journal an attempt and persist/read back one weekly review. |

The commands above are the older manual modes; the canon pinned for the snapshot route (`daily`, `plan`) lapsed on 15 November 2026. The live daily run is the `dispatch` job, below.

Write-enabled commands describe future consumer execution. Do not run them against live Control Center. A readiness success does not activate anything. Selected-context and selected-page measures must never be presented as the global commercial scorecard.

Daily and weekly execution remain explicit manual modes. Dry run is the default. A write-enabled mode belongs only to a separately authorised consumer rollout after the handoff is implemented. Unsupported endpoints remain consumer-pending; do not switch credentials, invent a source or silently omit the missing behaviour.

The Actions workflow defaults to a dry `engine` run. `readiness` and `dispatch` both refuse `--commit`. Readiness is read-only. A dispatch still journals an attempt and can post a report. Even a synthetic dispatch uses its configured service. Use the local stand-in through `node --test tests/dispatch.test.mjs tests/meeting-coverage.test.mjs tests/regression/dispatch-held.test.mjs` to exercise the protocol without operational access.

## Control Center daily dispatch

Control Center writes the directive at 05:10 UTC daily (05:10 London in winter, 06:10 in summer). The `cc-growth-directive` event carries `directive_id` and `engine_id`. The `dispatch` job in .github/workflows/operate.yml runs with a ten-minute timeout, `contents: read` permission and a shared concurrency group. It starts on main without waiting for approval to gather evidence.

| Trigger | Report id | Work allowed |
| --- | --- | --- |
| Daily wake or refill | `mindmake:<London date>:dispatch-<run number>` | Regular dispatch. Every new wake has its own id. |
| Direct source merge | `mindmake:<London date>:merge-<run number>` | Refresh the rows that cite changed files. |
| Auto-merge by `github-actions[bot]` | `mindmake:<London date>:manual-<run number>` | The same source refresh, started by the merge workflow. |
| Separately authorised human run | `mindmake:<London date>:manual-<run number>` | Regular dispatch. The legacy `commit` flag cannot authorise an action. |

A refresh records `Source refresh.` in the private activity, reads available evidence and reports proposals behind the existing checks. It cannot prepare an exact action from an approval, execute it, reconcile it, commission research or change the tracked questions. A missing opening still holds its draft. The next regular wake handles outstanding work under its own authority. A repeated run id reuses its verified report. A different London date produces a different id even with the same run number.

| Binding | Where | Use |
| --- | --- | --- |
| `GITHUB_SHA` and `GITHUB_ACTOR` | GitHub runner | Source revision and original actor. The bot's manual run is a refresh. The actor never grants approval. |
| `CONTROL_CENTER_URL` | repository variable | The HTTPS origin. Required. |
| `CONTROL_CENTER_ENGINE_TOKEN` | repository secret | This engine's own `gen1_` bearer for `/api/growth/engines/mindmake/`. Required. Never printed. |
| `GROWTH_ENGINE_TOKEN` | repository secret (optional) | The shared growth credential for the bounded snapshot page. If it is only an environment secret, the run cannot see it and holds with `source_credential_unavailable`. |

If either required binding is missing the job says which and exits non-zero before anything is read or written. A wake-up naming another engine is refused the same way.

A regular dispatch proceeds in this order.

1. `POST attempts` with `status: started` and a fresh `gma-` id, before any source is read. If even that is refused, the job fails with the code (for example `unauthorized`) and nothing else happens.
2. `GET directive`. A directive for another engine is `directive_invalid`. A live wake first checks its run id. If the report already exists, verify its identity and digest and stop. Otherwise read `GET capabilities`. Only `active` can start live work. A held engine journals one `engine_held` report without proposals, reads it back and stops. Paused, inactive and unconfirmed activation stop before planning or using earlier approvals.
3. Krish's instruction (`krish_instruction`, protocol 1.20.0) goes first in the run's work: his words go before the week's goals, in memory only, so the rows that serve them say so and rank first. Nothing acts on it while Control Center holds the engine. His words are never printed, logged or committed.
4. `GET decisions` for the last 30 days (the Monday ask, the week spec and approved plans come from here), then, where `features.context` is served, the cross-channel context (people, stages, shows, his held meetings, drafts, research and routes) and, where `features.outcomes` is, the outcome windows. A part that cannot be read becomes a hold, never an empty result. Only where the context is not served does the run read one snapshot page with the shared growth credential and prepare notes dry with the same `plan` that `daily` uses; the full engine cycle runs only on a context Control Center supplies.
5. Plan: the week spec in force (signed, else last week's signed spec, else today's settings, `spec_unsigned`), raised to the policy's bounds at U3 and above with no signed spec; the five rows, Jonny's podcast and speaking pitches and guest invites, and the stage forms, from Mindmake's canon read live; the research desk's lookups, openings, reach and new shows, in rounds of up to twenty sent ten a call, inside its daily caps; two emails alike, a broken card sentence and anything Control Center's voice check refuses, held; and the asks only Krish answers (the week spec, a check-in on an open plan, a starved lane, and what waits on a person: last week's meetings with no tap, a box whose drafts nobody sent for a week, the lapsed canon review, said in the words of the check-in or plan already on his list, or as a plan of its own when there is none; src/stages/waits.mjs). An approved `gmc-` campaign plan is prepared as its exact email through Control Center, and a go-live email he approved exactly is run by Control Center's shared executor and counted only on an independently verified receipt.
6. Build the report exactly to engine-report.schema.json and check it against that schema before sending: at most 40 proposals, the lowest-ranked row actions cut first. Its first activity line is his instruction by id and digest (when one is open), then the gap, the lanes and what was shown. It carries the engine's state (`priorities`, `obsessions`, `next_steps`) and its acks to his instruction where `features.engine_state` is served, and `found_routes`, `circle`, `mirror`, `origin_candidates`, `withdrawn`, `suppression` and `taxonomy` each only where its own flag is. `payload_sha256` is the SHA-256 of canonical JSON without that field; tests prove it reproduces the worked example. `POST reports` with `Idempotency-Key: <run_id>`, then `GET reports/<run_id>` and compare the digest.
7. `GET decisions?since=<seven days ago>`. An approval counts only when its digest equals the payload in this report; the summary prints how many match and how many changed.
8. `POST attempts` with exactly one terminal state and the same id: `succeeded`, `failed` with a lower_snake code, or `unknown`.

Objectives: `good_meetings` (meetings he marked good with his one tap after each, last London week, from the held meetings Control Center serves at 1.10.0; his Monday answer stands in only while they are not served), `podcasts_booked` (this London week) and `stages_confirmed` (the last fourteen days), both from the pitch outcomes in the context, and, from the outcome windows, `qualified_conversations` (people, the London week from Monday 00:00 to the next Monday 00:00, each boundary on its own offset), `paid_proofs` (proofs, 30 London days from the activation date Control Center records) and the rest of the scorecard. Each is measured only when its source is complete; otherwise `value: null`, `availability: missing`, with the reason. A selected page, a booking count or an `in_house` Advisory count is never reported as a conversation or a proof.

**What he already decided (`src/stages/earlier.mjs`).** Before a report goes, the engine asks Control Center what Krish already decided about each question in it that needs him, by its title (`POST earlier`, only where the capabilities say `features.earlier_answers: true`). The answer is codes, dates and this engine's own proposal ids, never his words. A strategy question goes unasked only when his newest answer to the same title was No ("not now" does not count) or when the same title is already waiting for him under another id. An ask whose title comes back over other content (`sameTitleAgain` in src/dispatch.mjs) is never judged by its title. A send, a post, a spend, a go-live and a check-in always go, because the title is not the whole of what he would be approving; a close match is counted and never decides anything. One activity line says what was left out by id and date, and how many could not be checked: a failed read sends every question as before and is never taken as "nothing found". An earlier answer is never a permission.

Three of the run's steps wait on what Control Center says it serves (Ruling, Krish, 2026-12-28). With `features.proposal_facts` at 1.64.0 and this engine's own switch on (`proposal_facts.on` in config/policy.json, false while the searches below are only counted), each message from his own box carries the page, the copied sentence and the day behind each public fact, and a message whose fact has no page is counted under `fact_no_page`. With `features.skips`, the message to somebody he skipped is read back from the last ten reports and sent again unchanged with a later expiry; one that is not found there is counted under `skipped_message_not_found`, and if the skips could not be read, nobody he already has a message to is written to that run. With `features.follow_up`, a note he sent 14 to 28 days ago with no answer may get one follow-up, two a run at most, and every reason one was not written is a hold that starts `follow_up_`.

With `features.fact_searches` and a `fact_searches` part in the context that says `ready`, the run searches for a public page about each person its finished messages from Krish's own box go to: one search a person, never twice in 30 days, and no more than Control Center says are left of the day's 25 cents. While the switch for facts is off, no lane reads what comes back, so no message changes. One activity line keeps the count: `Pages behind facts since <day>: <n> searched, <n> with a sentence to use (<n> in his own voice); the rest: <reason> <n>, ...`, then this run alone. Each run adds its own numbers to the newest line in its last ten reports, so it reads one line for the whole week. "In his own voice" counts the sentences that can be retold as "I read that ..."; a note to somebody in his network needs one of those. When the earlier reports cannot be read, nobody is searched that run, and the line says so.

A fact Control Center leaves out of a report no longer ends the run as `readback_mismatch`. The report is read back against the digest Control Center says it kept, it may differ from the one sent by left-out facts and by nothing else, and the run's outcome counts them by reason under `facts_dropped`.

No follow-up of any kind, after silence or after an opened link, goes to a message sent more than 28 days ago (Ruling, Krish, 2026-12-28). A follow-up he skipped is let go, and counted under `skipped_follow_up_too_old`, when its first message will be older than that on the day the person comes back; a skip lasts 14 days, so most skipped follow-ups end there. An unsent draft in Jonny's box is not matched to its proposal, so nothing writes it again or replaces it, while `jonny_drafts.rewrite_unsent` in config/policy.json is false (Ruling, Krish, 2026-12-28).

Every row and pitch proposal (`gmw-` and `gmp-`: the five rows, podcast and speaking pitches, guest invites and stage forms) names `good_meetings` as its `objective_key` (`OBJECTIVE` in src/stages/rows.mjs, `north_star.objective` in config/policy.json), the number docs/NORTH_STAR.md counts, so Control Center's directive rule weighs them by that gap. Qualified conversations stay a reported subset with their 5/1 registry lock; buyer notes, work items and campaign plans keep their own objectives.

A podcast or stage held only for `no_booking_address`, and a guest held only for `no_email` or `no_contact`, files a `search` lookup for the address in the same live run (at most twelve, first in the research round of up to twenty sent ten a call, the kinds taking turns; never again while Control Center's context holds one waiting or answered, otherwise at most once a London day, each attempt under its own id). The hold keeps its code until Control Center records the address; the run's summary counts `lookups_asked` inside `research_asked` and an activity line says how many were asked and how many wait. Playbook 11 has the rule.

The activity lines carry his instruction by id and digest, the gap, the directive id and who chose it, the week's `in_house` counts for Advisory, Network and Visibility (a part that could not be read is said to be unknown, never zero), page counts, holds by reason and the decisions read. They never name a person. The job log prints one JSON summary of counts, codes and opaque ids only.

## Meeting coverage

Read the private `Meeting coverage` line beside `good_meetings`. It gives two different views. The **closed London week** runs from Monday 00:00 inclusive to the following Monday 00:00 exclusive, each with its own offset. The **review list** covers the last 28 elapsed days. A gap in the wider read can spare a whole week only when Control Center dates every missing meeting outside it.

| What to check | How to read it | What to do |
| --- | --- | --- |
| Held and reviewed | Count unique `meeting_id` values by `held_at`. A cancellation never enters the held feed. Reviewed means an explicit yes or no. | Resolve unanswered cards before comparing sources. No held meetings on a complete week means zero and no review rate. |
| Good and attributed | Every explicit good verdict counts on a fully answered week. A known recorded path and a verdict timestamp after the meeting are both required for the attributed subset. | Keep unknown paths, pending paths and sourced answers without a verdict time visible. An assist cannot supply the primary source. |
| Unanswered or incomplete | Confirmed positives are a lower bound. The objective stays missing. Unreadable rows, conflicting copies, a row-count mismatch and a clipped week each prevent a final value. | Check the reason on the report. Preserve the last verified reading with its own date. Wait for a consistent read. |
| Expiring reviews | The report flags unanswered meetings with less than seven days left, including those with at most 24 hours. | Review urgent cards first. A falling backlog can mean records aged out. |
| Late verdicts | A fresh read counts the verdict once in the week the meeting happened. A replay preserves the report originally stored under that id. | Verify the next ordinary read of that week. For older weeks consult a complete historical receipt. Never add a late answer to the current week. |

Open the [meeting list](https://controlcenter.krishraja.com/#/home?waiting=1&batch=meeting) and check the date and source on the **How was your meeting?** card. **Clear** records good. **Purge** records a negative verdict. **Bump** defers it. Only Bump can be undone. If the source looks wrong, defer while checking the evidence. An unknown source can be recorded permanently. A pending source may be filled from the original choice when the next calendar read succeeds. Clearing a general reminder cannot settle an individual meeting.

### Who owns the evidence

| Handoff | Owner | Evidence boundary |
| --- | --- | --- |
| Audience, relationship or signal, relevant asset and proposed path | Growth engine | Rank eligible contacts, apply suppression, consent, opt-out and source checks, and propose one reviewable action. A suggested path is provisional. |
| Offer, brief and payment | Mindmake | Keep the product journey and confirmed money collected. A brief, proposal or invoice alone proves no payment. |
| Calendar, review cards, execution and receipts | Control Center | Keep one decision queue, record the original path and store verified results. Execution still requires approval for the exact action. |
| Draft review and meeting quality | The named sender reviews the draft. Krish alone judges the meeting. | A meeting with a buyer, partner, host or multiplier can count. Qualified buyer conversations require all five conditions below. |
| Weekly measurement and comparison | Growth engine | Follow the recorded path through held meetings and later outcomes. A return visit, repeat meeting or later payment needs its own evidence. |

Compare source rates only after verifying eligible contact counts, consent, review coverage, attribution and matching observation windows for each source. Report time spent and cash collected separately, using the dates observed. Missing denominators or follow-up mean the comparison is inconclusive. Attribution alone cannot establish incremental lift. A comparison grants no increase in outreach.

### Failures and recovery

Submit once. A refusal (400, 403, 413, 429 or 5xx) ends `failed`. A payload conflict or lost response gets one readback and no resend. A conflicting digest is `report_conflict`. An unconfirmed lost response is `unknown` with `readback_unconfirmed`. A changed body fails verification. Preserve the last verified report and reconcile the original run id in Control Center. A manual dispatch creates a new id and requires its own authority.

What a decision means. A yes is Krish's approval of one exact payload. The engine still sends nothing itself: a go-live email he approved exactly is run only by Control Center's shared executor and counted only on its verified receipt, a row action is carried out by his own press on his widget (Draft, Message or Submit), and Jonny's pitches are drafted into Jonny's box for Jonny to send. A changed payload is a new ask and returns to his list when it is reported.

## Outcome records

The consumer must supply global Mindmake outcome coverage independently of a bounded prospect page. For a qualified conversation, a human must confirm authority, an owned problem, active need, offer fit and an agreed next step. A held call with any of these missing stays pending qualification. A booking, prepared draft or friendly reply never qualifies. A proposal or invoice without confirmed payment never becomes a paid proof.

GROWTH_LAUNCH_DATE is an optional legacy date hint in YYYY-MM-DD form. Write-enabled execution uses the consumer's canonical activation state and requires that state to be active with the actual activation date. If the hint is supplied it must match; it cannot activate the engine or override the consumer. The first-month window covers 30 London calendar dates including actual activation day. Leave the hint absent before activation. Repository creation, a demo fixture and a workflow dispatch cannot establish activation.

## Recovery and visibility

A producer failure before draft ingestion must remain visible through its attempt protocol once the consumer implements it. Show the stage, safe reason, coverage limitation, last success and next recovery action. Do not expose private evidence or credentials in heartbeat summaries. An unknown network outcome remains unknown until its authoritative record can be read.

No write retries happen blindly. Use the durable attempt/run/review identity supplied by the actual run to inspect the consumer receipt before another mutation. A synthetic or private artifact proves preparation; a persisted receipt proves the corresponding private write. Neither proves sending, qualification, payment or business success.

Recovery reads use `node src/cli.mjs resume --run-id RUN_ID`, `node src/cli.mjs attempt --attempt-id ATTEMPT_ID` and `node src/cli.mjs review-resume --review-id REVIEW_ID`. Replace each symbolic ID with the opaque identity actually reported by that operation. These commands read existing records and never repeat the original write. Missing or unreachable readback remains unknown.

For a complete engine cycle use `node src/cli.mjs work-resume --run-id RUN_ID`. It verifies the entire stored WorkBatch and distinct destination records without repeating the write. A successful batch can contain prepared and held jobs, including explicit capacity deferrals. No item silently disappears. A research collection task is work to obtain evidence, not a verified enrichment or a prospect action.

Weekly review also reads channel attribution, overdue promises, awaiting proposal decisions, observed founder effort and one recorded experiment. Unknown effort remains null. Overdue promises and existing commercial decisions take priority over new acquisition. A recorded experiment observation can show its target was observed; it never establishes causation or manufactures a conversation or payment.

Feedback and weekly reviews must persist with stable source references and independent readback. A repeated run must preserve the prior human decision. Do not reset an existing deal, overwrite a human draft or mark a skipped item as completed to make a new artifact appear.

## Paid accounts audit (read only)

`npm run ads-audit -- --export <file>` audits an ad account from an export file Krish chooses, on his own machine. It contacts no ad platform, changes nothing and spends nothing, and neither the dispatch nor CI runs it. Paid media stays excluded for Mindmake (playbook 10) until he rules otherwise: this reads an account, it never proposes starting one.

Setup: none beyond this repository's Node. It has no dependency, no key, no connector and no network call, so it costs nothing to run. A live account would need an export: from the platform's own reports, or later from a read-only connector he approves.

The file is one of two forms, refused whole when anything in it is wrong, so there is never a partial audit:

- **JSON**, `{"format": "ads-export/1", "accounts": [...]}`. Each account gives `platform`, `account_ref`, `currency` (three letters), `window` (`start`, `end`), `campaigns[]` (`id`, `name`, `status`, `spend`, `impressions`, `clicks`, `conversions`, `conversion_value`, `final_urls`) and, where it has them, `attribution` (`click_days`, `view_days`), `auto_tagging`, `search_terms[]` (`campaign_id`, `term`, `spend`, `clicks`, `conversions`) and `conversion_actions[]` (`name`, `primary`, `enabled`, `counting` one or every, `source` website, lead_form, import, call, app or other, `has_value`). fixtures/ads/export.synthetic.json is a complete example.
- **CSV**, one row per campaign over one window, with the columns `platform, account_ref, currency, window_start, window_end, campaign_id, spend` required and `campaign_name, status, impressions, clicks, conversions, conversion_value, click_days, view_days, auto_tagging, final_url` optional. Any other column is refused, so a misspelt header never reads as a missing figure. fixtures/ads/campaigns.synthetic.csv is an example.

A figure the file leaves out is unknown, never zero, and every check that needs it says `unknown` with what would settle it. Bounds: 5 MB, 20 accounts, 2,000 campaigns and 20,000 search terms.

What it reports, per account: campaigns that spent at least the account's own cost per conversion with none, search terms likewise, spend on impressions nobody clicked, campaigns costing more than twice the account's own average, zero conversions, primary conversion actions (none, duplicated, counting every lead), no imported outcome (a good meeting never reaches the platform), no conversion value, landing addresses off mindmake.co or untraceable, and more conversions than clicks. Across accounts it adds conversions only when every window and attribution match, and never adds spend across currencies. Waste at stake counts each flagged campaign once. There is no health score.

Output: `runtime/ads/audit-<time>.json` and `.md` (git ignores runtime/; `--out` must stay inside it). The terminal shows counts and the two paths only, never a figure or a campaign name. Every recommendation is a draft: nothing changes until Krish says yes and makes the change himself in the platform. `--at <ISO time>` fixes the report's time, so the same file gives the same report byte for byte.

## Refresh commercial truth

Read current mindmake North Star, canon and proof permissions. Compare the source revisions with APPROVED_CANON in contracts/growth.ts. Resolve changed offers, links and restrictions before changing copy. Update reviewed content, source references and review timestamp together only after the review; then rerun contract parity and behavioural checks. The producer holds after 30 days without that review.

## Consumer rollout

The downstream owner follows the single handoff: prepare rollback, apply and read back additive schema before app promotion, verify least privilege and contract identity, exercise the acceptance matrix, and only then propose deployment and activation under their own authority. That work remains outside this task. Never purge historical contacts, evidence, feedback or run records as cleanup.
