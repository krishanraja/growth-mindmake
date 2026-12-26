# Quality manual

**What this repository makes.** The daily work that wins Mindmake a good meeting: emails for Krish to send, pitches and invites for Jonny to send, questions before a call, and an honest count of what came of it. It sends nothing itself. Control Center shows the work, holds the private records and carries out an approved action.

**What 11 out of 10 means.** Krish approves 20 first notes and sends them. Before each one goes, the Reader Check predicts whether it will get a reply. Seven days later the notes it said yes to have been answered at least twice as often as the notes it said no to. The rules also agree with Krish on at least 36 of 40 past openings he passed or refused. The 20 notes and the twice-as-often test are the Reader Check's own stop rule, set before its first run ([the reader check](playbooks/07-scorecard-and-experiments.md)). The 40 and the 36 are proposals from the review of 24 December. Krish has not ruled on them, and that set does not exist yet.

**Where it stands, 24 December 2026.** The last measured count is 0 good meetings, on 8 November. The target is 1 this week and 20 a week by 29 March 2027. Last week's result is unknown until Krish rates the meetings he held ([NOW.md](../NOW.md)). Every pull request tests the rules that hold a bad line. Nothing here has yet shown that a note earns a reply.

## How to use this

1. Pick one part below and read its entry, then the file it links to. That file holds the rule; this page points to it.
2. Follow [The loop](#the-loop). Change one thing.
3. Prove it with the named check, then with the named judge on a real draft.
4. Write the new reading into **Last result** with its date and evidence. If something got through, add a row to the misses table.

This repository is public. Examples here are invented or fixed text from the code. Real people, addresses and drafts stay in Control Center.

Two commands do most of the work on a pull request. `npm test` runs every test. `npm run mutate` breaks 187 rules one at a time and fails if any break goes unnoticed. [Auto-merge](../.github/workflows/auto-merge.yml) merges Krish's own pull requests and the Actions bot's as soon as every check is green, so a weak check lets a bad line reach him the next morning.

## The parts

### Krish's own notes

Reach-outs, introductions, catch-ups and partner emails, on his widget or already drafted in his Gmail. Built in `src/stages/rows.mjs`, `src/stages/openings.mjs` and `src/stages/morning.mjs`.

- **Bar.** Says why he is writing and why them, then asks for a quick chat. His own line comes first and the fact about them second (Krish, 10 December). One true fact, no praise, nothing about their career. No two notes in a run share more than one sentence (`SHARED_SENTENCES_MAX`). He aims at 20 minutes of sending a day ([the plan of 16 November](RULINGS.md)).
- **Good.** The order he gave on 6 November: "I'd sincerely reach out and say, "It's been a long time. Here's why I'm reaching out. Here's why I thought of you. Would you be open to a quick chat?""
- **Bad.** 6 November, catch-ups that opened on past jobs: "Those are really stupid sentences. I'm just telling them about their career history. Who would do that in real life?" 10 December: ""You've sat in the CRO seat" is absolutely not what I would say in an email."
- **Check.** Blocks the merge: `npm test` runs `tests/openings.test.mjs`, `tests/openers.test.mjs`, `tests/fresh.test.mjs` and `tests/morning.test.mjs`, and `npm run mutate` breaks each rule on a written sentence. They miss a written catch-up that opens on the person ("Your work on ... came up"): only Control Center's voice check, run live, can hold that one. They cannot tell a dull note from a good one.
- **Judge.** Krish, by sending it, editing it or pressing No. The Reader Check is the independent reader: a fresh reader who sees only the card and the exact words (`npm run reader`). It has not read a live draft yet.
- **Last result.** 6 November, run merge-67: 22 emails, no two sharing more than one sentence ([RELEASE.md](RELEASE.md)). Replies: never measured, because no prepared draft had been sent in the runs sampled from 28 November to 21 December ([STRATEGY.md](STRATEGY.md)).
- **Raise it.** Run the Reader Check on the waiting notes before they go, because its answer has to come first. The steps are at the top of `scripts/reader.mjs`, and its private ledger must be kept. Then get 20 sent, and compare the ledger with the replies once they are 7 days old. Next, make `validCatchUp` in `src/stages/openings.mjs` refuse an opening on the person, with the bad line above as its test.
- **Stop when.** He sends a day's notes unedited. If 20 sent notes bring fewer than 3 replies, change who is written to before touching the words again.

### Warm buyer notes

The five a week for leaders who match the buyer. Built in `src/stages/pilots.mjs`.

- **Bar.** The person leads a media, entertainment, sport, arts or creative business, as Mindmake's canon says that day. There is a cited reason to write now, under 90 days old. At most 5 a run (`MONDAY_BATCH`). Krish's line comes first, then one sentence from that reason.
- **Good.** A studio founder with a dated, public reason to write is chosen; a coaching founder is not (`tests/pilots.test.mjs`, "the one buyer leads a business in the canon's sectors").
- **Bad.** 17 December, two false buyers passed. A senior vice president was read as a president, and a vendor selling to publishers was read as a media business (commit 2e485fa).
- **Check.** Blocks the merge: `npm test` runs `tests/pilots.test.mjs` and `tests/openings.test.mjs`. They prove the rules on invented people. They do not measure how many real people the rules get wrong.
- **Judge.** Krish's No on a card.
- **Last result.** 14 November: the written sentence failed the fixed rules for all three warm buyers, so none was offered ([LOG.md](history/LOG.md)). No later count is recorded here.
- **Raise it.** Record each No that means "wrong person" as an invented twin in `tests/pilots.test.mjs`. Then read a week of `not_canon_sector` and `sector_unknown` counts in the report and fix whichever holds more real buyers.
- **Stop when.** Four weeks pass with no wrong person. If no cited reason can be found for a person in a month, leave them out.

### Pitches and invites from Jonny

Podcast pitches, speaking pitches and guest invites, drafted in Jonny's Gmail. Built in `src/stages/pitches.mjs`.

- **Bar.** Says why Krish suits that room, then who he is in one sentence, then one easy ask. A speaking pitch gives krishraja.com and mindmake.co once each; a podcast pitch gives only makeyourmindup.ai (Krish, 16 November). At most 10 a run. The targets are 2 podcasts booked a week and 1 stage a fortnight (Krish, 27 October; `config/policy.json`).
- **Good.** The invented pitches in `tests/warmer.test.mjs`: a first name, one message told for the room, one ask, "Thanks either way".
- **Bad.** Before 16 November a pitch could greet "Hi there". Krish then asked for warmer, more respectful words, and unsent drafts were rewritten (commit dd62a5f).
- **Check.** Blocks the merge: `npm test` runs `tests/pitches.test.mjs`, `tests/warmer.test.mjs`, `tests/openers.test.mjs` and `tests/network.test.mjs`. The last keeps Jonny from writing to anyone in Krish's network. None of them reads whether a producer would say yes.
- **Judge.** Jonny reads each draft before he sends it. The show or stage decides.
- **Last result.** 21 December: every draft waiting was in Jonny's box and none had been sent in the runs sampled since 28 November ([STRATEGY.md](STRATEGY.md)). From 26 December the first line of each daily report says how many wait in each box, how old the oldest is and when one was last sent; no reading of it is recorded here yet. Bookings: read live in Control Center.
- **Raise it.** Agree with Jonny a day to send or bin what is waiting. Then use the answers: the open finding N05 in `invariants/register.json` says the engine does not yet learn which shows reply.
- **Stop when.** Ten pitches wait unsent. Write no more until they are sent or binned. The engine can enforce this from the limit in `config/policy.json` (`limits.draft_backlog_bound`), which is empty until Krish sets it.

### Finding people and addresses

New shows and stages, missing addresses and who is worth asking next. Built in `src/stages/momentum.mjs`, `src/stages/routes.mjs` and `src/dispatch.mjs`.

- **Bar.** Each daily run asks for new shows and stages when the pool stands still for three runs. A missing address gets one bounded lookup, at most 12 a run (`LOOKUPS_PER_RUN`; Krish, 31 October). An address is used only when it is clearly theirs.
- **Good.** Runs 259 and 260, which grew the pool after seven runs of standing flat ([NOW.md](../NOW.md), 21 December).
- **Bad.** 19 December: every daily run was green while the pitch, invite and stage lanes stood still for over a week. The engine never asked for new ones, and no log said why ([LOG.md](history/LOG.md)).
- **Check.** Blocks the merge: `npm test` runs `tests/momentum.test.mjs`, `tests/lookups.test.mjs` and `tests/routes.test.mjs`. They prove the ask is made and a cut one is reported. They do not check that what comes back is worth having.
- **Judge.** Control Center's stored judgement of each show, stage and guest, made apart from this code. Krish's No is last.
- **Last result.** 21 December: runs 252 to 258 cut both searches while the pool stayed flat. Runs 259 and 260 grew it.
- **Raise it.** Read the `Lanes:` and momentum lines of the next seven daily runs. If a search is cut again, raise its place in the round in `src/dispatch.mjs` before adding a new source.
- **Stop when.** More is waiting to be sent than Krish and Jonny send in a week. Today it is, so finding more is not the constraint.

### The count of good meetings

What each week came to, and where each meeting came from. Built in `src/stages/meetings.mjs`.

- **Bar.** A meeting counts once, in the London week it was held, and only on Krish's own verdict. A week with an unanswered meeting is unknown, never zero ([North Star](NORTH_STAR.md)).
- **Good.** The first test in `tests/meeting-coverage.test.mjs`, on five invented records: one good meeting delivered twice, one with no source, one bad and one unanswered. It reports two confirmed, one with a source, and the week as unknown.
- **Bad.** Before 23 December a duplicate delivery could raise the count, and a partial read could look like a zero (commit 850cd5f).
- **Check.** Blocks the merge: `npm test` runs `tests/meeting-coverage.test.mjs`, `tests/meetings.test.mjs` and `tests/origin-paths.test.mjs`. They cannot see a meeting that never reached Control Center.
- **Judge.** Krish alone, with one tap on each meeting he held.
- **Last result.** 22 December, run 266: every held meeting was read. The week stays unknown until he taps ([LOG.md](history/LOG.md)). From 26 December the first line of each daily report says how many meetings have waited more than a day for his tap and how old the oldest is; no reading of it is recorded here yet.
- **Raise it.** After he taps, compare the next daily report with his calendar for that week, meeting by meeting. Then trace any good one with no source.
- **Stop when.** Four weeks in a row close with every meeting answered and every source known. Change the counting rule only on his word.

### Questions before a call

One page the day before a meeting, shown on that meeting in Pipeline. Built in `src/stages/callprep.mjs`.

- **Bar.** Every fact is marked said, inferred or missing, with its source. At most five questions, drawn from what is missing and their own record.
- **Good.** The invented meeting in `tests/callprep.test.mjs`, where what the record cannot say is marked missing.
- **Bad.** No real one has been rejected yet. The planted fault is a guess shown as a fact, and the test refuses it.
- **Check.** Blocks the merge: `npm test` runs `tests/callprep.test.mjs`, and `npm run mutate` breaks 19 of its rules. Whether the questions help in the room is not checked.
- **Judge.** Krish, after the meeting.
- **Last result.** Never measured. It is sent only where Control Center says it takes it; whether tomorrow's meeting has one is read live on the meeting in Pipeline.
- **Raise it.** After the next three meetings ask him which question he used. Remove the kind he never uses.
- **Stop when.** He uses at least two of the questions in three meetings running.

### Notes to people who commented in public

Emails in Krish's box to a likely buyer who commented on a public post about AI. Built in `src/stages/signals.mjs`.

- **Bar.** The person is his buyer, the card names the post, and Krish's own line comes first with their comment second (Krish, 10 December).
- **Good.** The cold note's wording: "A comment of yours on a public LinkedIn post about AI is why you came to mind", placed after his own line (`SIGNAL_LINE` in `src/stages/cold.mjs`).
- **Bad.** The note this part still writes. It opens "Saw your comment under ...", which Krish ruled out on 10 December. The cold note was rewritten that day and this one was missed.
- **Check.** Blocks the merge: `npm test` runs `tests/rows.test.mjs` and `tests/sentiment-counts.test.mjs` on who is chosen, the one link and the card. It misses the opening: `tests/rows.test.mjs` expects the old words. Control Center's voice check, run live, is the only thing that can hold them.
- **Judge.** Krish, by sending or pressing No.
- **Last result.** Never measured in this repository. How many were held is read live in the daily report, under `voice_refused`.
- **Raise it.** Rewrite both entries in `SIGNAL_WORDS` to open on `BUILDING_LINE`, and add them to `tests/openers.test.mjs`. Show Krish the new note before it merges, because it changes words he sends.
- **Stop when.** Ten sent notes bring no answer. Then give their places to introductions.

### What AI assistants say about Mindmake

The buyer questions this engine asks AEO-Engine to track, and the cited pages worth approaching. Built in `src/stages/answers.mjs`, `src/stages/cited.mjs` and `src/stages/offsite.mjs`.

- **Bar.** Up to 25 questions a buyer would type, none about a retired offer. A cited page becomes an email only when a named person there has an address.
- **Good.** The list drawn from the live canon in `tests/answers.test.mjs`.
- **Bad.** 13 November: the plan was cut to twelve questions, a cap meant for something else (commit 31df913).
- **Check.** Blocks the merge: `npm test` runs `tests/answers.test.mjs`, `tests/cited.test.mjs` and `tests/offsite.test.mjs`. They do not measure whether an answer names Mindmake; AEO-Engine does.
- **Judge.** AEO-Engine, a separate repository, reads the answers.
- **Last result.** Read live on the Control Center tile. No reading is recorded here.
- **Raise it.** Take the question where a rival is cited most and prepare one approach to that page.
- **Stop when.** A question brings no cited page we could reach after two readings. Drop it.

## The loop

The build steps and their checks are in [GET-GOING.md](GET-GOING.md). [OWNERS.md](OWNERS.md) names the file that owns each rule. For any change to words, read [the copy doctrine](playbooks/10-copy-and-offer-doctrine.md) first.

1. Write the bad line as a failing test, with an invented person.
2. Change the one file that owns it. Run its test, then the list under Checks in [GET-GOING.md](GET-GOING.md).
3. Add the break to `invariants/mutations.json` so a later edit cannot remove the rule unseen.
4. A merge that changes `src/` starts a live refresh within minutes. Merge word changes after the morning run, then read five real cards in Control Center.

## Focus on

- **Sending.** None of the drafts prepared between 28 November and 21 December had been sent in the runs sampled ([STRATEGY.md](STRATEGY.md)). More drafts will not change the number.
- **Krish's taps on held meetings.** Without them no week can be measured ([NOW.md](../NOW.md)).
- **First lines.** Thirteen commits corrected them between 6 November and 10 December, from 3f7826a to 7df5d71.
- **The Reader Check.** It is the only planned link between a draft and a reply, and it has never read a live draft.
- **The rules still in shadow.** The crew's checks count faults and hold nothing (`src/crew/switch.mjs`).

## Avoid

- **Opening on the person or praising them.** Krish made it a hard fail on 10 December (commit 7df5d71).
- **Naming his former employer.** Ruled out on 18 November (commit 856665d).
- **Loosening who counts as a buyer.** Two gates were added on 17 December (commits cf8f638 and 2e485fa).
- **Adding a lane before 20 notes are sent.** There are ten specialists in `crew/index.json` and no reply rate.
- **Growing the session pack.** It has a hard 36 KB limit and was trimmed again and again (commits 81dca48, d53e9a2, ed9d944, 4fffc51).

## Misses that became checks

| Date | What got through | What stops it now |
| --- | --- | --- |
| 6 November | Catch-ups that told people their own career | `tests/openings.test.mjs` |
| 6 November | Six of eight catch-ups were one template with the names changed | `tests/fresh.test.mjs` |
| 10 December | Emails that opened on the person | `tests/openers.test.mjs`, for fixed openings and pitches |
| 17 December | Vendors and vice presidents taken for buyers | `tests/pilots.test.mjs` |
| 19 December | Green runs while three lanes stood still | `tests/momentum.test.mjs` and the momentum line in every run |
| 23 December | A meeting delivered twice could count twice | `tests/meeting-coverage.test.mjs` |
| 24 December | Seven rules on a written sentence could be deleted with every test still green: praise, research words, a new number, a broken sentence, length, no reason to write, and hearsay | `tests/openings.test.mjs` and 29 new breaks in `npm run mutate` |
| 24 December | A written catch-up that opens on the person passes this engine's own rules | no check yet |
| 24 December | Every note to a public commenter opens "Saw your comment", ruled out on 10 December (`src/stages/signals.mjs`) | no check yet |
| 24 December | A partner email to an AI trainer opens on what their company does (`src/stages/rows.mjs`) | no check yet |
| 25 December | The ask for a new plan was titled a "recovery play", and a long idea could cut off the line saying nothing is sent | `tests/divergent.test.mjs` and five new breaks in `npm run mutate` |

## Open

- **Replies.** No note has a measured reply rate. Krish and Jonny: send what is waiting.
- **Last week's count.** Krish: rate each held meeting in Control Center.
- **The 40 openings.** The next session collects them privately from drafts he passed or refused, with invented twins here. It costs him one reading of about 40 lines.
- **The three openings with no check.** The next session rewrites them and adds each to `tests/openers.test.mjs`. Krish sees the new words first, because they go out in his name. The cost is one short read.
- **Evidence figures.** [EVIDENCE.md](EVIDENCE.md) asks for a re-check every 30 days and was last checked on 17 November. The next session.
- **Built and not reaching anyone.** The cold email lane, the personal asks waiting on a signed week spec, the list of people who answered his own posts, and LinkedIn posts. Speaker forms are ready, and none has been submitted yet. Leave them until sending moves.
