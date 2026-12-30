# Mindmake growth engine

**The weekly measure is the number of meetings Krish judges good after they happen.** The [North Star](docs/NORTH_STAR.md) sets the target. The report also shows how many of those good meetings have a recorded source and a dated verdict. A booking, an introduction or an email is activity.

Start with [current status](NOW.md), the [weekly review](#review-the-held-week) and the [release record](docs/RELEASE.md). Current rulings and Control Center decisions govern today's work.

The engine proposes introductions, outreach, responses, speaking opportunities and paid proof work. Control Center stores private evidence and owns the decision queue and execution. Mindmake owns the site, offer, brief, delivery and payment. The publication team owns editorial production.

The original commercial targets were five qualified conversations per London week and at least one paid proof in the first 30 days after activation. Keep that original window. The weekly meeting measure includes conversations with multipliers, partners and hosts as well as buyers. The contract in force is the [Control Center brief](docs/CONTROL-CENTER-BRIEF.md).

## Review the held week

1. Open the [meeting list in Control Center](https://controlcenter.krishraja.com/#/home?waiting=1&batch=meeting). Use the **How was your meeting?** card. Check the date and suggested source first. The verdict fixes the source, including an unknown one.
2. **Clear** means good, **Purge** means it was not good and **Bump** defers the decision. Only a deferral can be undone. A reminder about outstanding reviews is separate from the meeting card.
3. On the next ordinary report, read **Meeting coverage** for the Monday the meeting week began in London. Check how many held meetings have a verdict, then how many good meetings have a recorded source and a verdict date. The rolling 28-day list warns when a review is close to expiring.

An open verdict leaves the week unknown. A later answer belongs to the week the meeting happened. Duplicate deliveries count once. A meeting leaving the list says nothing about its quality. See [how to interpret the report](docs/OPERATIONS.md#meeting-coverage) and [how to verify a release](docs/RELEASE.md).

## Run the synthetic producer

Node 24 or later. No runtime dependencies, paid model calls or external credentials are needed for the demonstration.

```sh
npm ci
npm run contracts
npm run check
npm test
npm run conveyor
npm run mutate
npm run check:manual
npm run demo -- --summary
npm run demo:review
npm run demo:engine
```

The demonstrations use invented people and businesses. The complete engine fixture contains eleven jobs across ten work types and all seven campaigns. Tests run each through HTTP capture, preparation, persistence and independent readback. The weekly review uses synthetic global outcomes and recorded feedback. Omit `--summary` from a fixture command to inspect its full artifacts. These tests do not establish a deployed dashboard or live account access. [The frozen manifest](contracts/manifest.json) identifies the seven interfaces for producer 2.0.0.

## The daily Control Center dispatch

Control Center wakes the engine daily at about 05:10 UTC (05:10 in London in winter, 06:10 in summer) and again when a row runs low. The [dispatch job](.github/workflows/operate.yml) runs on main.

A source merge also refreshes the report so the rows cite current files. This refresh uses existing evidence. It skips action preparation, execution, reconciliation and new research requests. It still requires an active engine and the normal checks on every proposed draft.

The regular dispatch has five steps.

1. **Check the run.** Journal the attempt, read the directive and look for an accepted report under this run id. Reuse a verified report. Otherwise check activation before any work.
2. **Read the evidence.** Read the past 30 days of decisions, the people, meetings, drafts and outcomes that Control Center supplies, and the current Mindmake guidance. Krish's instruction takes priority over the week's goals. Its words stay out of logs and Git.
3. **Prepare proposals.** Rank the five rows for Reach Out, Network, Visibility, Events and Partners. Prepare guest invites, pitches, stage forms and the weekly decisions. Ask the research desk within its limits. Hold incomplete or repetitive drafts and any wording that fails the voice check.
4. **Respect each approval.** Control Center can prepare an exact email from an approved plan. Execution requires Krish's separate approval for the finished action. Count it only after independent verification of the provider receipt. Jonny reviews his drafts in his own mailbox.
5. **Verify the report.** Report meeting coverage, bookings, the outcome scorecard, tracking quality and engine state. Read the stored report back by id and digest, check matching decisions and journal one terminal result. Missing evidence stays unknown.

The [operator guide](docs/OPERATIONS.md#control-center-daily-dispatch) gives the run ids, recovery steps and exact limits. A manual dispatch can write reports even with the workflow's commit switch off. Use the synthetic tests above for local verification.

## What the producer owns

`npm run engine` is the complete cycle, dry by default. It executes the campaign registry using explicitly selected, revisioned private jobs. It prepares warm and named cold notes with concrete comparisons; separate introduction opt-in requests; actual inbound responses; five-criterion qualification reviews; bounded proof scopes; paid delivery handoffs; selected founder or practice drafts; host pitches; reusable aids; and research tasks or proposed private enrichments. One shared capacity applies across all work. [Full scope and acceptance](docs/FULL-SCOPE.md) records each executable responsibility and its boundary.

The older `daily` command remains the bounded outbound compatibility interface. Use `engine` for the full portfolio. Research intake does not fetch source pages or discover prospects automatically. A source-owning operator supplies dated excerpts; research never creates outreach authority. Delivery remains in mindmake and editorial release remains with the publication owner.

It validates current commercial facts, private source coverage and public evidence; prepares bounded named recommendations, individual drafts and portable decision aids; and reports holds rather than invent opportunities. Warm routes and researched named cold work are both in scope. Agents prepare and Krish manually acts on exact approved wording and channel.

Outcome reporting remains separate from the bounded prospect page. A qualified conversation must have happened, with human confirmation of authority, owned problem, active need, offer fit and an agreed next step. Count each person once per London week. A paid proof requires a recorded payment outcome. Anchor the first-month measure to the actual activation date recorded by Control Center.

Five new recommendations per run is the default and ten is the hard maximum, for the producer's own recommendations and the dispatch's campaign plans; the five rows, pitches, invites and forms have their own caps from the week spec in force, and a report carries at most 40 proposals. These are preparation limits, never sending quotas or assumed conversion rates. There are no generic sequences, automatic connection requests, auto-subscriptions, sends, posts, advertisements or spend.

## The consumer and the operating boundary

Control Center is the live consumer. The versioned contracts describe how it supplies global measures and source coverage, receives producer artifacts, exposes run health and persists feedback and weekly review. A successful handoff needs independent readback. Unsupported consumer capabilities remain explicitly pending.

The [operations guide](docs/OPERATIONS.md) covers producer checks, the dispatch loop and safe recovery. The [Control Center brief](docs/CONTROL-CENTER-BRIEF.md) and its [protocol](docs/control-center/ENGINE-PROTOCOL.md) own the API, reporting and Krish's one list. This repository keeps no schedule of its own: Control Center's daily wake-up starts the dispatch, and the activation date is read from Control Center, never invented.

Commercial language is pinned to reviewed Mindmake North Star and canon revisions. After 30 days without source review, the producer holds. A timestamp change alone never renews that review. Public Git contains code, sanitised rules and synthetic fixtures. Private output belongs only under ignored runtime/ and never enters CI artifacts.

## Every current document

| Read this | For |
| --- | --- |
| [NOW.md](NOW.md) | Where the engine is today and what is waiting on whom. The closeout fold writes it |
| [North Star](docs/NORTH_STAR.md) | The one number, its deadline and its weekly ladder |
| [Quality manual](docs/QUALITY_MANUAL.md) | What good means for each part, its check, its last result and how to make it better. Read it before improving anything |
| [Strategy](docs/STRATEGY.md) | The thesis, the four lanes and the way from interest to a meeting |
| [Get going](docs/GET-GOING.md) | The build steps, done and open, and the checks each one needs |
| [AGENTS.md](AGENTS.md) | The rules every session follows |
| [Rulings](docs/RULINGS.md) | What Krish has decided, in his words, with dates |
| [Owners](docs/OWNERS.md) | The one file that owns each responsibility |
| [Operations](docs/OPERATIONS.md) | Running, checking and recovering the engine |
| [Release record](docs/RELEASE.md) | What was built, tested, merged and seen live, newest first |
| [Architecture](docs/ARCHITECTURE.md), [the accepted brief](docs/BRIEF.md) and [full scope](docs/FULL-SCOPE.md) | How the producer was built and what each executable part covers. The brief and scope are the October 2026 build's own record |
| [Control Center brief](docs/CONTROL-CENTER-BRIEF.md) and [engine protocol](docs/control-center/ENGINE-PROTOCOL.md) | The contract with Control Center. The protocol is a copy it owns |
| [Playbooks](docs/playbooks/README.md) and [review prompts](prompts/README.md) | How each motion is worked and how a draft is reviewed |
| [Evidence register](docs/EVIDENCE.md) | Every outside figure the engine may quote, with its source and date |
| [Commercial plan](docs/COMMERCIAL-PLAN.md) | The route from a first meeting to paid work |
| [Drive library](docs/DRIVE.md) | Where files are kept in Drive and Canva, and how they are named |
| [Calls session](docs/CALLS-SESSION.md) | Writing up each call he holds. Not scheduled until Control Center has a private place for the notes |
| [Credits session](docs/CREDITS-SESSION.md) | The daily session that spends the prepaid credits |
| [Codex task card](docs/codex/TASK-CARD.md) | Handing one bounded task to Codex |
| [Source corpus](_corpus/README.md) | The original material Krish supplied, kept unedited |

`docs/history/` and `docs/CONTROL-CENTRE-HANDOFF.md` are dated records. Do not work from them. `docs/briefs/` holds the approved plan and dated briefs. Open one only when [GET-GOING](docs/GET-GOING.md) or the [rulings](docs/RULINGS.md) name it.
