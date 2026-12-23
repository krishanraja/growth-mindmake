# Mindmake growth engine

**The weekly measure is the number of meetings Krish judges good after they happen.** The [North Star](docs/NORTH_STAR.md) sets the target. The report also shows how many of those good meetings have a recorded source and a dated verdict. A booking, an introduction or an email is activity.

Start with [current status](NOW.md), the [weekly review](#review-the-held-week) and the [release record](docs/RELEASE.md). The [October handoff](docs/history/2026-10-27-growth-session-handoff.md) is historical. Current rulings and Control Center decisions govern today's work.

An executable growth producer for relationships, introductions, researched named outreach, inbound, qualification, paid proof preparation, trust assets and speaking, with operating playbooks and outcome reporting. The current weekly ambition and ladder are in [the North Star](docs/NORTH_STAR.md). The original commercial baseline was **five qualified conversations per London week and at least one paid proof in the first 30 days after actual activation**. These are targets, not results claimed by the software; preserve the original activation window when measuring the first-month baseline.

This repository is the growth-mindmake producer. Since 2026-10-19 it reports to Control Center through the one growth engine protocol: [the Control Center brief](docs/CONTROL-CENTER-BRIEF.md) supersedes [the earlier handoff](docs/CONTROL-CENTRE-HANDOFF.md). [The release record](docs/RELEASE.md) keeps built, tested, merged, deployed and activated apart.

The mindmake repository keeps the website, free AI brief, lead delivery and capability. Control Center is the private operational store and single human dashboard. The publication's engine keeps editorial production. This repository creates no UI, second CRM or parallel action queue.

## Review the held week

1. Open the [meeting list in Control Center](https://controlcenter.krishraja.com/#/home?waiting=1&batch=meeting). Use the **How was your meeting?** card. Check the date and suggested source first. The verdict fixes the source, including an unknown one.
2. **Clear** means good, **Purge** means it was not good and **Bump** defers the decision. Only a deferral can be undone. A reminder about outstanding reviews is separate from the meeting card.
3. On the next ordinary report, read **Meeting coverage** for the Monday the meeting week began in London. Check how many held meetings have a verdict, then how many good meetings have a dated source attribution. The rolling 28-day list warns when a review is close to expiring.

An open verdict leaves the week unknown. A later answer changes the week the meeting happened. Duplicate deliveries count once. A meeting leaving the list says nothing about its quality. See [how to interpret the report](docs/OPERATIONS.md#meeting-coverage) and [how to verify a release](docs/RELEASE.md).

## Run the synthetic producer

Node 24 or later. No runtime dependencies, paid model calls or external credentials are needed for the demonstration.

```sh
npm ci
npm run contracts
npm run check
npm test
npm run conveyor
npm run demo -- --summary
npm run demo:review
npm run demo:engine
```

The demonstrations use invented people and businesses. The complete engine fixture contains eleven jobs across ten work types and all seven campaigns. Tests run each through HTTP capture, preparation, persistence and independent readback. The weekly review uses synthetic global outcomes and recorded feedback. Omit --summary from a fixture command to inspect its full artifacts. These tests do not establish a deployed dashboard or live account access. [The frozen manifest](contracts/manifest.json) identifies the seven interfaces for producer 2.0.0.

## The daily Control Center dispatch

Control Center wakes the engine daily at about 05:10 UTC (05:10 in London in winter, 06:10 in summer) and again when a row runs low. The [dispatch job](.github/workflows/operate.yml) runs on main.

A source merge also refreshes the report so the rows cite current files. This refresh uses existing evidence. It skips action preparation, execution, reconciliation and new research requests. It still requires an active engine and the normal checks on every proposed draft.

A regular dispatch follows these steps.

1. journals a started attempt before reading anything;
2. reads today's directive (Krish's instruction, `krish_instruction` at protocol 1.20.0; the week's goals; the number and its urgency; the `in_house` counts for Advisory, Network and Visibility; his approved voice rules; mindmake.co's traffic; the prepaid credits), then Control Center's capabilities, his decisions of the last 30 days, the cross-channel context (people, stages, shows, his held meetings, drafts and research) and the outcome windows;
3. puts his instruction first in the run's work: his words go before the week's goals, in memory only, so the rows that serve them say so and rank first;
4. builds the five rows of his widget (REACH OUT, NETWORK, VISIBILITY, EVENTS, PARTNERS), Jonny's podcast and speaking pitches and guest invites, and the stage forms, from Mindmake's canon read live; asks Control Center's research desk for addresses, openings, reach and new shows, inside its daily caps; holds two emails alike, a broken card sentence and anything that fails Control Center's voice check; and adds the week spec he signs, check-ins, asks for starved lanes and one ask a week for each thing that waits on a person (untapped meetings, unsent drafts, the lapsed canon review). No note is proposed to anyone Advisory already holds;
5. prepares an approved campaign plan's exact email through Control Center, and asks Control Center's shared executor to run a go-live email Krish approved exactly, counting it only on an independently verified receipt;
6. reports the number (good meetings, from his tap after each meeting), podcasts booked, stages confirmed, the outcome scorecard, the tracking check on mindmake.co (one line: where its measurement hides a visit's path, each check fail, watch, unknown or pass) and the engine's state (`priorities`, `obsessions`, `next_steps`, and its acks to his instruction) under a `run_id` per wake (`mindmake:<London date>:dispatch-<run number>`, or `merge-` and `manual-`), and reads it back by digest;
7. reads Krish's decisions and journals one terminal attempt.

It sends, posts and spends nothing itself and never drafts into Gmail: Control Center drafts Jonny's pitches into Jonny's box, and only its shared executor runs an email Krish approved. His instruction's words are never printed, logged or committed. Measures it cannot read are reported missing, with the reason, never zero. See [operations](docs/OPERATIONS.md#control-center-daily-dispatch).

## What the producer owns

`npm run engine` is the complete cycle, dry by default. It executes the campaign registry using explicitly selected, revisioned private jobs. It prepares warm and named cold notes with concrete comparisons; separate introduction opt-in requests; actual inbound responses; five-criterion qualification reviews; bounded proof scopes; paid delivery handoffs; selected founder or practice drafts; host pitches; reusable aids; and research tasks or proposed private enrichments. One shared capacity applies across all work. [Full scope and acceptance](docs/FULL-SCOPE.md) records each executable responsibility and its boundary.

The older `daily` command remains the bounded outbound compatibility interface. Use `engine` for the full portfolio. Research intake does not fetch source pages or discover prospects automatically. A source-owning operator supplies dated excerpts; research never creates outreach authority. Delivery remains in mindmake and editorial release remains with the publication owner.

It validates current commercial facts, private source coverage and public evidence; prepares bounded named recommendations, individual drafts and portable decision aids; and reports holds rather than invent opportunities. Warm routes and researched named cold work are both in scope. Agents prepare and Krish manually acts on exact approved wording and channel.

Outcome reporting remains separate from the bounded prospect page. A qualified conversation must have happened, with human confirmation of authority, owned problem, active need, offer fit and an agreed next step. Count each person once per London week. A paid proof requires a recorded payment outcome. The first-month measure remains inactive until the actual activation date exists.

Five new recommendations per run is the default and ten is the hard maximum, for the producer's own recommendations and the dispatch's campaign plans; the five rows, pitches, invites and forms have their own caps from the week spec in force, and a report carries at most 40 proposals. These are preparation limits, never sending quotas or assumed conversion rates. There are no generic sequences, automatic connection requests, auto-subscriptions, sends, posts, advertisements or spend.

## The consumer and the operating boundary

Control Center is the live consumer. The versioned contracts describe how it supplies global measures and source coverage, receives producer artifacts, exposes run health and persists feedback and weekly review. A successful handoff needs independent readback. Unsupported consumer capabilities remain explicitly pending.

The [operations guide](docs/OPERATIONS.md) covers producer checks, the dispatch loop and safe recovery. The [Control Center brief](docs/CONTROL-CENTER-BRIEF.md) and its [protocol](docs/control-center/ENGINE-PROTOCOL.md) own the API, reporting and Krish's one list. This repository keeps no schedule of its own: Control Center's daily wake-up starts the dispatch, and the activation date is read from Control Center, never invented.

Commercial language is pinned to reviewed Mindmake North Star and canon revisions. After 30 days without source review, the producer holds. A timestamp change alone never renews that review. Public Git contains code, sanitised rules and synthetic fixtures. Private output belongs only under ignored runtime/ and never enters CI artifacts.

Read [AGENTS.md](AGENTS.md), [the accepted brief](docs/BRIEF.md), [architecture](docs/ARCHITECTURE.md), [playbooks](docs/playbooks/README.md), [review prompts](prompts/README.md) and [the preserved source corpus](_corpus/README.md).
