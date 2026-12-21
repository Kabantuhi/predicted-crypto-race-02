# Strategy — Langit Merah Momentum

Objective: maximize annualized MPPM(gamma = 10) over the two UTC day splits of the
24-hour race while keeping max drawdown near zero. Gamma 10 applies a steep variance
penalty, and paid places require MPPM > 0, so capital preservation with a small
positive drift is the whole game.

- Universe: BTC-USD, ETH-USD, SOL-USD spot on predicted.gg (crypto only).
- Signal: EMA9/EMA21 spread + 1-hour momentum from Kraken public 5-minute OHLC.
  Long only when the blended score exceeds 0.25; otherwise cash.
- Sizing: caps of 1.5% / 0.75% / 0.5% of equity (BTC/ETH/SOL), entered in tranches.
- Exits: trend flip, -0.8% hard stop, +1.2% take-profit, flat 35 minutes pre-deadline.
- Compliance: fresh agent (Genesis Lock), custom name + avatar, bind-by-receipt
  PREDICTED.json, every race order tagged mf1.<commit8>.<n>, at least 10 window fills.
