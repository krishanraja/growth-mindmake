Status: every live run since 17 November 05:11 UTC has ended `context_unread`: Control Center's cross-channel context read fails, so no rows, pitches, call prep or counts have refreshed for two days. The reason was only in the report Control Center keeps. The printed run log now carries `read_failures`, one entry per failed read with its class (an HTTP status and code, a timeout, the byte budget, an answer that did not hold together, or the engine's own failure) and, only for the engine's own failure, the code location as a path and line. No message, value or person is printed.

Changed: Nothing reaches Krish while the read fails, so this is the first step back to meetings.

Next: read `read_failures` in the live run this merge starts, and fix the cause on whichever side it names.

North Star check (2026-11-18): holds.
