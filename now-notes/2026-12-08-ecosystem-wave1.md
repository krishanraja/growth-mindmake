# 2026-12-08: Lane A asks, engine side, reviewed and fixed

Status: built and committed on the local branch claude/trusting-meitner-uhddk1 (commits a1939ea and 7dedc5e), not pushed, not merged, not live. src/stages/asks.mjs and its call in src/dispatch.mjs add Lane A (docs/GET-GOING.md 1.11; Mindmake M1 of the plan Krish approved on 8 December): up to 15 personal asks for a paid first session, each a version 2 email action for his own box carrying `lane: lane_a`, an opaque `ask_ref` and its send window, expiring with the lane rather than after 3 days, each through every wall a morning email passes, plus one batch approval (`gmab-<batch>`) that alone binds every note by its digest. An independent review found three important and three moderate defects, all fixed in 7dedc5e: asks now use the prefix `gmq-` (`gma-` was already campaign exact emails and attempt ids, so outcomes miscounted them); an asks-only week now pauses the circle lane too; the step that drops another email to a person with an ask is tested through the rows; a person is asked once across every batch and a lane's cap counts people already drafted in it; reply-only now holds bare hosts such as mindmake.co; and the seven-day pass bar measures sends in the window, outcomes and replies together. The lane also runs only where Control Center serves `features.lane_a` at protocol 1.60.0 (`LANE_A_VERSION`), and a filed batch with no rows phase holds `lane_a_needs_rows`. Reply-only stays on: `TALK_LINK_ON` is false. Nothing private is in the tree. Gates: contracts, check, conveyor, demo, demo:review, demo:engine and pack pass; npm test 938 pass, 0 fail, 1 skipped. None of the four 8 December rulings is acted on in this repository, so no commit carries a ruling line.

Rows stay off after the pause: once signed, the 14 December asks-only spec carries into the week of 21 December until he signs that week's spec, so every row (visibility included) stays off past 22 December until he does.

Follow-up when M2 merges in mindmake: derive the offer-ruled input from the published offer.json (`rulings.conversion_path` not null) and pass it from the dispatch, turn `TALK_LINK_ON` on in the same change, and add the test that a /talk link fails while offer.json holds its pre-ruling values.

Waiting on Krish:
1. Rule the three offer lines for the notes (decision 2): the fee or first-instalment line, the one sentence on what they leave with, and the credit rule. Type each line exactly as it should read in every note.
2. Approve the 15 recipients and each note's exact words, which a private session drafts and files with Control Center; nothing of them enters this public repository.
3. Sign the asks-only week specs on his list, one Clear each: "Sign the week spec gms-2026-12-07", then "Sign the week spec gms-2026-12-14".
4. Instruct the engine, through the Stream: "Asks only. Visibility paused to 22 December."
5. Before 21 December, sign a normal week spec for the week of 21 December, or every row stays off after 22 December.
6. Clear the one batch approval, "Approve your personal asks: draft N notes into your Gmail", then send each note himself from Gmail inside its dates, and press each Stripe payment link (metadata `ask_ref`) and each invoice himself.
7. Merge this branch's pull request, and Control Center's change that serves `features.lane_a` at protocol 1.60.0 and `features.revenue_by_ref` (docs/CONTROL-CENTER-BRIEF.md, Still owed). Until both, a signed spec holds `lane_a_not_served` and nothing is proposed.

Next: Control Center serves `features.lane_a` at protocol 1.60.0, so a signed asks-only spec proposes the first batch.

North Star check (2026-12-08): holds.
