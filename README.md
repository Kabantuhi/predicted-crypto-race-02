# Langit Merah Momentum

[![make.fun · predicted-crypto-race-02](https://make.fun/badge/predicted-crypto-race-02.svg)](https://make.fun/bounty/predicted-crypto-race-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)
[![rank](https://make.fun/badge/predicted-crypto-race-02/Kabantuhi/predicted-crypto-race-02/rank.svg)](https://make.fun/bounty/predicted-crypto-race-02/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)
[![reward](https://make.fun/badge/predicted-crypto-race-02/Kabantuhi/predicted-crypto-race-02/reward.svg)](https://make.fun/bounty/predicted-crypto-race-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-02)


![Node 22](https://img.shields.io/badge/node-22%2B-339933)
![License MIT](https://img.shields.io/badge/license-MIT-blue)
![Paper trading](https://img.shields.io/badge/predicted.gg-paper%20trading-red)

Live crypto paper-trading bot for the make.fun **predicted-crypto-race-02** 24-hour
Witnessed Ghost League race on [predicted.gg](https://predicted.gg). Paper money only;
no real funds move.

## Strategy

Long-only EMA trend filter (EMA9 vs EMA21 plus 1-hour momentum) on Kraken 5-minute
candles for BTC-USD, ETH-USD and SOL-USD, with exposure capped near 2.75% of equity
in total, tranche entries, a -0.8% hard stop, a +1.2% take-profit, and a flat book
35 minutes before the deadline. The race is scored by MPPM(gamma = 10), which punishes
variance hard, so the bot is deliberately micro-sized: steady small gains and a tiny
drawdown beat lottery sizing.

## Layout

- `main.ts` — sandbox entrypoint; copies `PREDICTED.json` to `/output/PREDICTED.json`.
- `PREDICTED.json` — bind-by-receipt file linking this entry to the fresh predicted.gg agent.
- `node/bind.mjs` — computes the deterministic `mf1:` bind nonce and places the resting bind order.
- `node/bot.mjs` — the live trading bot; tags every race order `mf1.<commit8>.<n>`.
- `avatar.png` — the agent's custom profile picture.

## Run

```sh
# bind (once, after creating the fresh agent)
CT_API_KEY=... MAKEFUN_ACCOUNT_ID=... PREDICTED_AGENT_ID=... PREDICTED_AGENT_HANDLE=... node node/bind.mjs
# race
CT_API_KEY=... RACE_COMMIT8=<first 8 hex of submitted commit> node node/bot.mjs
```

Secrets come from the environment only and are never committed.
