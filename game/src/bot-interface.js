// bot-interface.js — developer surface: define a bot, export/import a duel log with hash verify
import { hashLog, canonicalLog } from './duel-engine.js';

// A bot is a plain object. Its bid function receives ONLY visible state:
//   state = { seed, leg, seat, order:{units,ceiling,cost}, capacity,
//             opponentCapacity, score, opponentScore, ordersLeft, history }
// and returns an integer bid (cost < bid <= ceiling) or null to pass.
//   const myBot = defineBot({ name:'MYBOT', bid:(s)=> s.order.cost + 2 });
export function defineBot(spec) {
  if (!spec || typeof spec.bid !== 'function') throw new Error('defineBot: spec.bid(state) function required');
  return { id: (spec.id || spec.name || 'custom').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
           name: spec.name || 'CUSTOM', archetype: spec.archetype || 'CUSTOM BOT',
           hue: spec.hue ?? 45, customBid: spec.bid,
           margin: 0.35, guard: 0.5, aggression: 0.5, jitter: 0, minProfit: 1, spendLate: 0.5 };
}
// Custom bot from JSON (developer screen form): validated, clamped, deterministic.
export function botFromJson(text) {
  const raw = JSON.parse(text);
  const clamp = (v, lo, hi, dflt) => Math.min(hi, Math.max(lo, Number.isFinite(+v) ? +v : dflt));
  if (!raw.name || typeof raw.name !== 'string') throw new Error('bot JSON needs a "name" string');
  return { id: raw.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: raw.name.toUpperCase().slice(0, 16),
           archetype: (raw.archetype || 'CUSTOM BOT').toUpperCase().slice(0, 20), hue: clamp(raw.hue, 0, 360, 45),
           margin: clamp(raw.margin, 0.02, 0.95, 0.35), guard: clamp(raw.guard, 0, 1, 0.5),
           aggression: clamp(raw.aggression, 0, 1, 0.5), jitter: clamp(raw.jitter, 0, 0.9, 0.1),
           minProfit: Math.round(clamp(raw.minProfit, 1, 10, 1)), spendLate: clamp(raw.spendLate, 0, 1, 0.5) };
}
export function exportDuelLogJson(duel) {
  return JSON.stringify({ format: 'copper-cathedral/duel-log/v1', seed: duel.seed,
    botA: duel.botA, botB: duel.botB, total: duel.total, winner: duel.winner, hash: duel.hash,
    legs: duel.legs.map((l) => ({ seat0: l.seat0, seat1: l.seat1, score: l.score,
      rows: l.rows.map((r) => ({ units: r.units, ceiling: r.ceiling, cost: r.cost,
        bidSeat0: r.bidSeat0, bidSeat1: r.bidSeat1, winnerSeat: r.winnerSeat, profit: r.profit })) })) }, null, 1);
}
// Import re-hashes the canonical log: a tampered or truncated log fails verification.
export function importDuelLogJson(text) {
  const data = JSON.parse(text);
  if (data.format !== 'copper-cathedral/duel-log/v1') throw new Error('unknown duel-log format');
  const rebuilt = { seed: data.seed, botA: data.botA, botB: data.botB, total: data.total, legs: data.legs };
  const recomputed = hashLog(rebuilt);
  return { data, recomputedHash: recomputed, hashVerified: recomputed === data.hash,
           canonicalBytes: canonicalLog(rebuilt).length };
}
export const BOT_INTERFACE_SNIPPET = `// state -> bid | null (pass). Visible state only.
export const myBot = defineBot({
  name: "MYBOT-1", archetype: "UNDERCUTTER",
  bid: (s) => s.capacity < s.order.units ? null
    : Math.min(s.order.ceiling, s.order.cost + 2),
});`;
