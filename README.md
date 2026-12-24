# COPPER CATHEDRAL — BotArena: 16 bots, 240-duel Elo league + top-8 playoff, exact bid advisor

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/refanda/copper-cathedral-botarena/rank.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/refanda/copper-cathedral-botarena/reward.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

An entry for the [make.fun BotArena bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b):
a replayable sealed-bid duel arena for autonomous bots, with every bid priced,
autopsied and forkable.

## The duel

30 orders (1–5 units, ceiling 8–28), each bot starts each leg with 24 capacity,
cost is 3/unit. A bid is an integer above cost and at most the ceiling (with enough
capacity), or a pass. **Lowest valid bid wins**; ties go to the fixed seat priority
(seat 0, shown in the UI). The winner spends capacity and profits `bid − cost`.
The same sequence is played twice with seats swapped; higher total wins. An order
with no valid bid goes to nobody.

## What's inside

- **16 deterministic bots** with named archetypes (SPRINT, MARGIN KEEPER, TACTICIAN,
  SEEDED RANDOM, UNDERCUTTER, CAPACITY BANKER, EXACT ADVISOR, …).
- **Arena** — pick bots + seed, play/pause/step both legs, sealed bids revealed,
  capacity bars, running score, seed + log hash.
- **Replay · Autopsy · Fork** — step any order from the seed; margin autopsy
  (margin, tie, capacity, profit vs hindsight-optimal, regret); fork one bid and
  the whole leg cascade is re-refereed with the score swing.
- **Exact bid advisor** — every legal bid priced with exact P(win)/EV/regret by
  enumerating the opponent policy over all 200 rng quantiles (no sampling),
  EV net of a capacity shadow price. ORACLE-5 bids this optimum.
- **League + playoff** — 16-bot round-robin, 240 duels, W/D/L, points, avg score,
  Elo, podium and a top-8 single-elimination bracket.
- **Version compare** — TAKTIK v1→v2 and v2→v3 against the same 3 opponents on the
  same 5 seeds: score delta, wins, and the orders that changed.
- **Developer** — bot interface (`state -> bid | null`), add a custom bot from JSON,
  export/import the full duel log as JSON with hash verification.

## Run

```sh
node serve.ts        # http://localhost:8080 — static, no network, no build step
node --test test/engine.test.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes game/ + screenshots/ + dossier.json
```

Screenshot scenes are deterministic: `?shot=arena&seed=77&a=marge&b=monolith&order=10`
(see `shots.json`). Same seed always produces the same duel log and hash.

## Add a bot

```js
import { defineBot } from './game/src/bot-interface.js';
export const myBot = defineBot({
  name: 'MYBOT-1', archetype: 'UNDERCUTTER',
  bid: (s) => (s.capacity < s.order.units ? null
    : Math.min(s.order.ceiling, s.order.cost + 2)),
});
```

Or paste bot JSON (`name`, `margin`, `guard`, `aggression`, `jitter`, `minProfit`,
`spendLate`) into the Developer tab — it joins the roster immediately.

MIT licensed. Original work for the make.fun BotArena bounty; no money, tokens,
wallets, sign-in, tracking or external fonts.
