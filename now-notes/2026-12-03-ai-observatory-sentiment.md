# 2026-12-03: sentiment counts from the signals reads

Status: src/stages/signals.mjs no longer throws its tags away. `sentimentCounts` counts, per ISO week and topic slug, the topic posts read, the commenters read under them and how many were tagged worried or executive by icpOf's own rules; the dispatch carries them as `counts.sentiment` and one `Sentiment counts` activity line in the report (kept by `KEPT_LINE`). Counts only: no name, handle, comment or link, because this repository and its runner are public. The report schema is Control Center's and is unchanged; the line rides the existing activity field and, like the tracking and sends lines, is left out of the golden digests, so every recorded report still matches. The NOW.md trim test in tests/rulings.test.mjs (868) failed before this change and still does. This is the seed of the AI-sentiment series in the AI observatory plan. Tested in tests/sentiment-counts.test.mjs.

Next: the observatory's weekly reader parses the `Sentiment counts` line from this engine's reports in Control Center, until the measurements route takes the counts directly.

North Star check (2026-12-03): holds.
