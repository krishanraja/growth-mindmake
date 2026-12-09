Status: Krish named the second door "Build your AI business" on every surface (decision D2 in mindmake's mission pack, 18 November 2026). The engine reads the canon live, so `src/stages/canon.mjs` now reads the door under either name and either row key (`Revenue engine door` or `Business door`) before the canon changes, with tests for both. The matching changes to mindmake (canon, North Star, the `/ai-gtm` title, the site description, the mission pack) and ai-harness (commercial canon, brand profile) are prepared as patches outside this repository; they land only after this change merges, so no live run reads a name it cannot parse.

Changed: One name for the second door lets every LinkedIn post, pitch and proposal point a buyer at the same page; it moves no meeting by itself.

Next: merge this change, then apply the mindmake and ai-harness patches in sessions with write access to those repositories, running mindmake's route-lock gates there.

North Star check (2026-11-18): holds.
