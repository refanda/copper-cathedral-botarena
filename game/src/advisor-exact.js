// advisor-exact.js — exact bid-pricing advisor: P(win) / EV / regret for every legal bid
// No sampling: the opponent policy is enumerated over its full seeded-rng distribution
// (200 equal quantiles), so every probability below is an exact count, not an estimate.
import { legalBids } from './duel-engine.js';
import { parametricBid } from './bots.js';

export const ADVISOR_QUANTILES = 200;

export function opponentBidDistribution(opponentBot, state) {
  // Mirror the state to the opponent's seat, then enumerate its rng quantiles.
  const oppState = {
    ...state, seat: 1 - state.seat, capacity: state.opponentCapacity,
    opponentCapacity: state.capacity, score: state.opponentScore,
    opponentScore: state.score, opponentBot: null,
  };
  const dist = new Map(); // bid|null -> count
  for (let q = 0; q < ADVISOR_QUANTILES; q++) {
    const bid = parametricBid(opponentBot, oppState, (q + 0.5) / ADVISOR_QUANTILES);
    dist.set(bid, (dist.get(bid) || 0) + 1);
  }
  return dist;
}
// For each legal bid: exact P(win) incl. seat-priority ties, EV = P(win)*(bid-cost),
// profit-if-win, and regret vs the EV-optimal bid. Pass is priced too (EV 0).
export function capacityShadowPrice(state) {
  // Value of 1 capacity unit later: high while orders are plentiful, ~0 if it would expire.
  const demand = state.unitsLeftInSequence + state.order.units;
  return 1.6 * Math.min(1, demand / Math.max(1, state.capacity * 3));
}
export function exactBidAdvisor(bot, state) {
  const dist = opponentBidDistribution(state.opponentBot, state);
  const iAmSeat0 = state.seat === 0;
  const lambda = capacityShadowPrice(state);
  const rows = legalBids(state.order, state.capacity).map((bid) => {
    let winCount = 0;
    for (const [oppBid, count] of dist) {
      if (oppBid === null || bid < oppBid || (bid === oppBid && iAmSeat0)) winCount += count;
    }
    const pWin = winCount / ADVISOR_QUANTILES;
    const profitIfWin = bid - state.order.cost;
    // EV net of capacity: winning spends units that could earn lambda each later.
    return { bid, pWin, profitIfWin, evGross: pWin * profitIfWin,
             ev: pWin * (profitIfWin - lambda * state.order.units) };
  });
  const best = rows.reduce((m, r) => (r.ev > (m?.ev ?? -1e9) ? r : m), null);
  for (const r of rows) { r.regret = best ? best.ev - r.ev : 0; r.optimal = r === best; }
  return { rows, optimal: best, passEv: 0, lambda, quantiles: ADVISOR_QUANTILES };
}
export function advisorBid(bot, state) {
  const { optimal } = exactBidAdvisor(bot, state);
  if (!optimal || optimal.ev <= 0.02) return null; // passing beats a near-zero-EV win
  return optimal.bid;
}
// Unified bid function used by arena, league and replay: ORACLE-5 bids the exact optimum.
import { referenceBid } from './bots.js';
export function arenaBid(bot, state) {
  if (bot.usesAdvisor && state.opponentBot && !state.opponentBot.usesAdvisor) return advisorBid(bot, state);
  return referenceBid(bot, state);
}
