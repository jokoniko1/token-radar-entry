[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/jokoniko1/token-radar-entry/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/jokoniko1/token-radar-entry/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar — Build the best token launch radar

A program that ranks every pre-token protocol in the sealed DefiLlama snapshot by the implied
value of a token it may one day issue, and shows a reader how to farm each one.

## The model (radar-2)

Implied value = TVL × 0.25 × growth × maturity × chains, all from the snapshot's own figures:

- **Base** — TVL × 0.25: a token is worth a quarter of the protocol's TVL.
- **Growth** — the seven-day TVL change, clamped to −60%…+120%, with a one-week spike above +60%
  discounted by three quarters, because one week of inflows is weak evidence of momentum.
- **Maturity** — 0.6 + age/3y × 0.4: a protocol that has run for years with no token counts more
  than a month-old one (unknown age counts as 365 days).
- **Chains** — 1 + 0.015 per chain, up to ten: a protocol live on many chains reaches more
  future holders.

No protocol name is ever special-cased. The board ranks **all 178 launch candidates** — the whole
40-protocol watchlist plus every rankable protocol below the $50M floor (138 early finds) —
strongest first. A protocol above the floor that the watchlist leaves out is left out on purpose:
the watchlist's rule already judged it a wrapped, staked or bridged product of a token that
trades, or a pool of another protocol. Protocols whose token already trades are set aside on the
Live tab at their market caps, never mixed into the ranking.

## The farm plan

Each row carries six concrete steps with what they cost and how long they take: a fresh wallet,
the category's own action (supply, provide liquidity, bridge, stake, hedge, vote…) with capital
tiered by TVL ($50–$250) and gas by chain, a weekly qualifying action, a hold of 30–60 days by
age, a claim-safety check, and a farm log.

## The dashboard

A static page, no framework and no network: a sortable, filterable board (search, category,
chain, watchlist-only), a detail view for every protocol that recomputes its implied value in
front of you and shows its model breakdown and farm plan, and the Live token view. The page
verifies itself on load: every row's farm plan must match the board exactly.

## Run it

`main.ts` uses only the Node 22 standard library (no network, no packages). It reads
`/input/snapshot.json` and writes `/output/board.json`, `/output/data.js`, `/output/dashboard/`,
`/output/screenshots/` and `/output/dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

An implied value is this entry's own claim from the snapshot's figures. It does not predict
whether or when a token is issued, or what it would trade at.
