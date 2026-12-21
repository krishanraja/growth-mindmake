---
repo: krishanraja/growth-mindmake
product: Mindmake growth engine
as_of: 2026-12-21
head: 5d3d7ff
lifecycle: building
production_url: none
state_doc: README.md
history_log: docs/history/LOG.md
truth_files: [docs/NORTH_STAR.md]
authority_order: [docs/NORTH_STAR.md, README.md]
steward: https://github.com/krishanraja/ai-harness/blob/main/docs/steward/RUNBOOK.md
---

# Mindmake growth engine: where it is right now

## What it is

Mindmake's growth engine: relationships, introductions, researched named outreach, inbound and speaking, prepared for Krish to send.

## Who it is for and why it matters for Mindmake

The leaders who buy Mindmake's paid proofs. This is the engine that fills Krish's calendar with the right conversations.

## Where it is right now (as of 2026-12-21)

<!-- north-star-state {"week_of":"2026-11-30","week_target":20,"current":0,"current_as_of":"2026-11-08","current_source":"good_meetings, latest measured report, read from Control Center on 2026-12-21","urgency":5,"urgency_reason":"past the deadline, off target"} --> **North Star number: U5, stalled.** Good meetings a week, each marked good by Krish after it and traced to where it came from: 0 at the last measured reading (8 November 2026), against 20 by 30 November 2026. Deadline missed. Everything else pauses unless it moves the number.

Lifecycle: building. The detail is in `README.md`.

- The daily dispatch runs live: Control Center wakes it at about 05:10 UTC and again when a row of Krish's widget runs low, and a merge to main that changes `src/` runs it at once. It prepares the five rows, Jonny's pitches and invites and the stage forms, and reports the number, the bookings and the engine's state (README.md, "The daily Control Center dispatch").
- Nothing here sends, posts or spends. Control Center drafts Jonny's pitches into Jonny's Gmail each day for Jonny to send; every other action waits on Krish's own press, and an approved exact email runs only through Control Center's shared executor.
- **The number has gone unread.** It comes from Krish's one tap after each meeting (protocol 1.10.0). In every run sampled (one a day, 28 November to 21 December) the live report gave good meetings as missing; podcasts booked and stages confirmed read as measured. If still missing once all are tapped, a session fixes the reason the report gives.
- **Sending is the gap.** In the same runs no prepared draft had been sent from either box.
- The current week's spec is unsigned, so every run holds `spec_unsigned` and runs on today's settings, raised to the policy's bounds at U5. The 9 November spec expired unsigned on 15 November. Nothing has switched to Phase 5's enforcing route.
- In shadow, never evidence: the crew's lints and checks, the stages moved out of Control Center (plan section 12) and the Reader Check.

## What changed recently

- 2026-12-21: The momentum read is done: Control Center serves the history; runs 252 to 258 cut both sourcing searches while the pool sat flat; runs 259 and 260 grew it.
- Older changes are in [docs/history/LOG.md](docs/history/LOG.md), word for word.

## What is next and what is waiting on Krish

- Next (2026-12-21): Krish taps good or not good on every held meeting on their Control Center list, so the next live report reads good meetings as measured.
- Waiting on Krish: sending or binning the prepared drafts in Gmail (Jonny does the same in Jonny's box); signing the current week's spec on their list; a new date or ladder for the North Star number; whether sourcing gets a seat in the research round; Google Analytics settings (key event `brief_submit`, custom dimensions `brief_route` and `brief_step`).
- North Star check (2026-12-21): recalibration proposed. The 30 November deadline passed off target and no reading has been measured since 8 November; Krish sets the new date or ladder.

### Existing integration gates to retain

- His Submit on one stage form, and the next context's `forms` showing it `submitted` or `confirmed`, or `not_sent` with why. No form has been submitted yet.
- Ten reach figures in a live report spot-checked against their sources.
- The Reader Check on a live report's drafts (`npm run reader -- brief --report <file>`), on a machine that keeps runtime/reader/ledger.json, so `calibrate` can score it once 20 sends are 7 days old.
- The Canva Cowork session finishes C1 and C2, after which this engine attaches `asset_ref` to the one-sheet's link (C3).
- Control Center's own Mindmake pilot drafts still left in his Gmail are binned from an operator session (`scripts/bin-pilot-drafts.mts` in control-center; his yes is given).
- The pinned `APPROVED_CANON` in `contracts/growth.ts` lapsed on 15 November by decision. Only the snapshot route (`daily`, `plan`) needs it, and that route waits on Krish's review of the current canon; the live dispatch does not use it.

## Read next

- `docs/NORTH_STAR.md`: the North Star, its number and its weekly ladder.
- `README.md`: what this repository is and how it runs.
- [Trusted-distribution session handoff](docs/history/2026-10-27-growth-session-handoff.md): the 27 October checkpoint and later-policy precedence.

## Do not trust

The old trusted-distribution action manifests and Advisory links are historical until reconciled in Control Center. Older "not merged" or "not run live" notes do not override verified later merges and live runs. Read current capabilities and decisions before acting. The North Star number is Control Center's measured reading on the state line, never a figure written here by hand.
