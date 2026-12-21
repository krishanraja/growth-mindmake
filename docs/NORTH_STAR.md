# North Star

Status: Current
Owner: Krish Raja
Last verified: 2026-12-21

> Near term, by 29 March 2027: every paid proof starts from a warm path or a room, never a list, and leaders arrive already asking for the brain because someone they trust told them.
>
> North Star, by March 2027: this engine plus a selling partner fill a full quarter of paid proofs in advance, and Krish's only selling job is the conversation itself.

Set by Krish on 18 October 2026. It is not reached yet. It is what every session in this repository works toward.

This repository serves [Mindmake's North Star](https://github.com/krishanraja/mindmake/blob/main/project-documentation/00_NORTH_STAR.md). The lines above are this repository's part of it.

## Why this matters

AI makes strong judgement stronger and weak judgement weaker. Mindmake builds the strong kind: a brain that runs on the leader's own judgement and standards, that they own, so they stay the one deciding. Every meeting this engine fills is a leader who could keep their judgement or hand it over (Ruling, Krish, 2026-11-17; evidence in docs/EVIDENCE.md).

## The number

**Good meetings a week, each marked good by Krish after it and traced to where it came from**: 20 by 29 March 2027, on a front-loaded weekly ladder. Checkpoints: 15 Feb 2027: 7; 29 Mar 2027: 20.

Ruling (Krish, 2026-10-27): "Anything that gets me good meetings counts towards my number, and we need to trace where it came from so we know what works." A meeting counts when he marks it good with one tap after it, whether it was with a buyer, a multiplier, a partner or a host. The engine pre-fills where it came from and he confirms; the path is recorded once and never rewritten. Qualified buyer conversations (authority, owned problem, active need, offer fit and an agreed next step) are reported as a subset beside it.

Ruling (Krish, 2026-12-21): "Sort out absolutely everything per your recommendation." Under it, the session that asked for a new date set this one: 29 March 2027, replacing 30 November 2026, which was missed. It restarts from one good meeting a week, because the last measured reading was 0, and ends with the quarter this engine is meant to fill. The target is unchanged.

```yaml north-star-metric
metric: "Good meetings a week, each marked good by Krish after it and traced to where it came from"
unit: count
direction: up
target: 20
deadline: 2027-03-29
ladder_shape: front-loaded
source: "Control Center calendar and Krish's good tap after each meeting, with its traced path, counted by this engine"
status: active
ladder:
  - [2027-01-04, 1]
  - [2027-01-11, 2]
  - [2027-01-18, 3]
  - [2027-01-25, 4]
  - [2027-02-01, 5]
  - [2027-02-08, 6]
  - [2027-02-15, 7]
  - [2027-02-22, 9]
  - [2027-03-01, 10]
  - [2027-03-08, 12]
  - [2027-03-15, 15]
  - [2027-03-22, 17]
  - [2027-03-29, 20]
```

Urgency (U1 to U5) is worked out every week from where the number stands against that week's target, by [the harness contract](https://github.com/krishanraja/ai-harness/blob/main/contract/north-star-metric.md). Set by Krish on 23 October 2026.

## How to use it

- Read it before any work, every session.
- Before you start, say which part of it the task moves. If the task moves nothing toward it, say so first and let Krish decide.
- Prefer the work that moves it furthest, and close each session by noting what moved.
- Only Krish changes this file. Record his ruling in the commit body as `Ruling (Krish, YYYY-MM-DD): ...`.
- When it is reached, say so and ask Krish for the next one.
