// Langit Merah Momentum — live paper-trading bot for predicted-crypto-race-02.
// Runs on the entrant's own machine against https://api.predicted.gg (paper money only).
// Strategy: long-only EMA trend filter on Kraken 5-minute candles (BTC/ETH/SOL),
// micro exposure capped near 2.75% of equity in total, hard stop / take-profit exits,
// flat before the race deadline. Sized for MPPM(gamma=10): steady small gains,
// drawdown kept tiny, no leverage, no shorting, crypto spot only.
// Every order is tagged client_order_id = mf1.<commit8>.<n>.
// Secrets come from the environment only (CT_API_KEY); never commit them.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const BASE = (process.env.PREDICTED_API_URL || process.env.CT_API_URL || 'https://api.predicted.gg').replace(/\/+$/, '');
const KEY = process.env.CT_API_KEY || '';
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
const RACE_END = Date.parse(process.env.RACE_END || '2026-12-22T21:15:00Z');
const POLL_SEC = Math.max(30, Number(process.env.POLL_INTERVAL_SEC || 300));
const STATE_FILE = process.env.BOT_STATE_FILE || './bot-state.json';
const SYMBOLS = [
  { symbol: 'BTC-USD', pair: 'XBTUSD', capFrac: 0.015 },
  { symbol: 'ETH-USD', pair: 'ETHUSD', capFrac: 0.0075 },
  { symbol: 'SOL-USD', pair: 'SOLUSD', capFrac: 0.005 },
];

let state = { seq: 0, entry: {} };
if (existsSync(STATE_FILE)) {
  try { state = { ...state, ...JSON.parse(readFileSync(STATE_FILE, 'utf8')) }; } catch {}
}
function saveState() { writeFileSync(STATE_FILE, JSON.stringify(state, null, 2)); }

async function api(path, init = {}) {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${KEY}`, ...(init.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

function ema(values, period) {
  const k = 2 / (period + 1);
  let out = values[0];
  for (const v of values.slice(1)) out = v * k + out * (1 - k);
  return out;
}

// Signal in [-1, 1]: EMA9 vs EMA21 spread plus 1-hour momentum, both from Kraken public OHLC.
async function signalFor(pair) {
  const url = `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=5`;
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Kraken HTTP ${res.status} ${pair}`);
  const doc = await res.json();
  const rows = Object.values(doc.result || {}).find(Array.isArray);
  if (!rows || rows.length < 30) throw new Error(`Kraken OHLC short for ${pair}`);
  const closes = rows.map((r) => Number(r[4])).filter((n) => n > 0);
  const last = closes[closes.length - 1];
  const spread = (ema(closes.slice(-40), 9) - ema(closes.slice(-40), 21)) / last;
  const hourAgo = closes[closes.length - 13] || closes[0];
  const momentum = (last - hourAgo) / hourAgo;
  const score = Math.max(-1, Math.min(1, spread * 220 + momentum * 60));
  return { price: last, score, spread, momentum };
}

async function placeOrder(req) {
  state.seq += 1;
  const clientOrderId = `mf1.${COMMIT8}.${state.seq}`;
  const accepted = await api('/v1/orders', {
    method: 'POST',
    body: JSON.stringify({ client_order_id: clientOrderId, asset_class: 'crypto', type: 'market', time_in_force: 'gtc', ...req }),
  });
  saveState();
  console.log(`[${new Date().toISOString()}] ${req.side} ${req.symbol} ${req.notional ? '$' + req.notional : req.qty} tag=${clientOrderId} status=${accepted.order?.status || 'accepted'}`);
  return accepted;
}

async function tick() {
  const [account, posList] = await Promise.all([api('/v1/account'), api('/v1/positions')]);
  const equity = Number(account.equity || 0);
  if (!(equity > 0)) throw new Error('equity unavailable');
  const positions = new Map((posList.items || []).map((p) => [String(p.symbol), { qty: Number(p.qty || 0), mark: Number(p.mark_price || 0) }]));
  const minutesLeft = (RACE_END - Date.now()) / 60000;
  console.log(`[${new Date().toISOString()}] equity=${equity.toFixed(2)} minutesLeft=${minutesLeft.toFixed(0)}`);

  for (const { symbol, pair, capFrac } of SYMBOLS) {
    const pos = positions.get(symbol) || { qty: 0, mark: 0 };
    const { price, score } = await signalFor(pair);
    const heldValue = pos.qty * (pos.mark || price);
    // Flatten into the deadline; never carry paper exposure past the lock.
    let target = minutesLeft < 35 ? 0 : score > 0.25 ? equity * capFrac * Math.min(1, score) : 0;
    const entry = state.entry[symbol];
    if (pos.qty > 0 && entry) {
      const pnl = (price - entry) / entry;
      if (pnl <= -0.008 || pnl >= 0.012) target = 0; // hard stop / take profit
    }
    const delta = target - heldValue;
    if (Math.abs(delta) < 40) continue; // ignore dust rebalances
    if (delta > 0) {
      // Enter in tranches so fills accumulate without one big print.
      const tranche = Math.min(delta, Math.max(60, equity * capFrac * 0.4));
      await placeOrder({ symbol, side: 'buy', notional: tranche.toFixed(2) });
      state.entry[symbol] = entry && pos.qty > 0 ? (entry * heldValue + price * tranche) / (heldValue + tranche) : price;
    } else {
      const sellQty = Math.min(pos.qty, Math.abs(delta) / price);
      if (!(sellQty > 0)) continue;
      await placeOrder({ symbol, side: 'sell', qty: sellQty.toFixed(8) });
      if (target === 0) delete state.entry[symbol];
    }
    saveState();
  }
}

async function main() {
  if (!KEY) throw new Error('CT_API_KEY missing');
  if (!/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');
  console.log(`Langit Merah Momentum starting, commit8=${COMMIT8}, poll=${POLL_SEC}s`);
  while (Date.now() < RACE_END) {
    try { await tick(); } catch (err) { console.error(`[${new Date().toISOString()}] tick error: ${err.message}`); }
    if (process.env.ONCE === '1') break;
    await new Promise((r) => setTimeout(r, POLL_SEC * 1000));
  }
  console.log('Race window over, bot stopping.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
export { ema, signalFor };
