---
repo: krishanraja/growth-mindmake
product: Mindmake growth engine
as_of: 2026-12-24
head: 850cd5f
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

Leaders with a decision to make can meet Krish through someone they trust. His verdict and the source of each meeting show which introductions deserve follow-up.

## Where it is right now (as of 2026-12-24)

<!-- north-star-state {"week_of":"2026-12-21","week_target":1,"current":0,"current_as_of":"2026-11-08","current_source":"good_meetings, latest measured report","urgency":5,"urgency_reason":"no movement for 14 days"} --> **North Star number: U5, stalled.** Good meetings a week: 0 at the last measured reading (8 November 2026), against 1 this week and 20 by 29 March 2027. Everything else pauses unless it moves the number.

Building. The [meeting report update](docs/RELEASE.md) is on main. See [how to read the week](docs/OPERATIONS.md#meeting-coverage).

- the engine has a quality manual (docs/QUALITY_MANUAL.md): for each live part, what good means, what checks it, the last real result and the next change. Every pull request checks that the files it names exist and the checks it claims really run. (2026-12-24)
- Control Center wakes the live dispatch at about 05:10 UTC, on refills and after source merges. It owns approval and execution. Jonny reviews his drafts.
- **Last week's result is unknown.** The earlier calendar gap has a date. Only its own week is affected. The remaining reason is `meetings_unanswered`. A delivered report alone cannot settle the number.
- An unsigned spec leaves today's settings in force within policy bounds. The crew, section 12 checks and Reader Check remain in shadow. Phase 5 enforcement is off.

## What changed recently

- 2026-12-23: A duplicate could inflate the count and an older reading could look current. The pack now dates the last reading. A source refresh uses existing evidence and leaves execution and new research to the regular dispatch.
- 2026-12-21: The momentum read is done: Control Center serves the history; runs 252 to 258 cut both sourcing searches while the pool sat flat; runs 259 and 260 grew it.
- Older changes are in [docs/history/LOG.md](docs/history/LOG.md), word for word.

## What is next and what is waiting on Krish

- Next (2026-12-24): Check the suggested source and rate each held meeting in Control Center. Verify the held week's result on the next ordinary report.
- Waiting on Jonny: sending or binning those drafts.
- Waiting on Krish: signing the current week's spec on their list, which also names the drafts and the canon review; whether sourcing gets a seat in the research round; Google Analytics settings (key event `brief_submit`, custom dimensions `brief_route` and `brief_step`).
- North Star check (2026-12-24): holds.

### Existing integration gates to retain

- His Submit on one stage form, and the next context's `forms` showing it `submitted` or `confirmed`, or `not_sent` with why. No form has been submitted yet.
- Ten reach figures in a live report spot-checked against their sources.
- The Reader Check on a live report's drafts (`npm run reader -- brief --report <file>`), on a machine that keeps runtime/reader/ledger.json, so `calibrate` can score it once 20 sends are 7 days old.
- The Canva Cowork session finishes C1 and C2, after which this engine attaches `asset_ref` to the one-sheet's link (C3).
- Control Center's own Mindmake pilot drafts still left in his Gmail are binned from an operator session (`scripts/bin-pilot-drafts.mts` in control-center; his yes is given).
- The pinned `APPROVED_CANON` in `contracts/growth.ts` lapsed on 15 November by decision, so the snapshot route (`daily`, `plan`) and the full engine cycle are held until Krish reviews the current canon.

## Read next

- `docs/NORTH_STAR.md`: the North Star, its number and its weekly ladder.
- `README.md`: what this repository is and how it runs.
- [Trusted-distribution session handoff](docs/history/2026-10-27-growth-session-handoff.md): the 27 October checkpoint and later-policy precedence.

## Do not trust

The old trusted-distribution action manifests and Advisory links are historical until reconciled in Control Center. Older "not merged" or "not run live" notes do not override verified later merges and live runs. Read current capabilities and decisions before acting. The North Star number is Control Center's measured reading on the state line, never a figure written here by hand.
