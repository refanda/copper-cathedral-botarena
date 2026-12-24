// bots.js — 16 deterministic reference bots, named archetypes, parametric policies
import { seededRng } from './duel-engine.js';

// margin: share of (ceiling-cost) the bot asks as profit · guard: capacity hoarding
// aggression: undercutting on big orders · jitter: seeded randomness width
// minProfit: pass below this profit · spendLate: dump capacity near the end
export const BOT_ROSTER = [
  { id: 'vesper',   name: 'VESPER-9',    archetype: 'SPRINT',          hue: 18,  margin: 0.22, guard: 0.2, aggression: 0.9, jitter: 0.10, minProfit: 1, spendLate: 0.9 },
  { id: 'marge',    name: 'MARGE-4',     archetype: 'MARGIN KEEPER',   hue: 42,  margin: 0.62, guard: 0.5, aggression: 0.2, jitter: 0.05, minProfit: 3, spendLate: 0.3 },
  { id: 'taktik',   name: 'TAKTIK-7',    archetype: 'TACTICIAN v3',    hue: 160, margin: 0.46, guard: 0.8, aggression: 0.6, jitter: 0.06, minProfit: 2, spendLate: 0.8 },
  { id: 'zufall',   name: 'ZUFALL-FIX',  archetype: 'SEEDED RANDOM',   hue: 265, margin: 0.45, guard: 0.1, aggression: 0.4, jitter: 0.85, minProfit: 1, spendLate: 0.5 },
  { id: 'sniper',   name: 'SNIPER-1',    archetype: 'UNDERCUTTER',     hue: 350, margin: 0.16, guard: 0.8, aggression: 1.0, jitter: 0.03, minProfit: 1, spendLate: 0.6 },
  { id: 'banker',   name: 'BANKER-24',   archetype: 'CAPACITY BANKER', hue: 95,  margin: 0.50, guard: 1.0, aggression: 0.1, jitter: 0.04, minProfit: 4, spendLate: 0.2 },
  { id: 'mirror',   name: 'MIRROR-3',    archetype: 'MIRROR',          hue: 190, margin: 0.48, guard: 0.4, aggression: 0.5, jitter: 0.12, minProfit: 2, spendLate: 0.5 },
  { id: 'gambler',  name: 'GAMBLER-13',  archetype: 'GAMBLER',         hue: 310, margin: 0.30, guard: 0.0, aggression: 0.7, jitter: 0.65, minProfit: 1, spendLate: 0.7 },
  { id: 'anvil',    name: 'ANVIL-8',     archetype: 'HEAVY ORDERS',    hue: 25,  margin: 0.40, guard: 0.6, aggression: 0.8, jitter: 0.08, minProfit: 2, spendLate: 0.4, bigOrderBias: 1 },
  { id: 'feather',  name: 'FEATHER-2',   archetype: 'FEATHERWEIGHT',   hue: 130, margin: 0.34, guard: 0.3, aggression: 0.6, jitter: 0.15, minProfit: 1, spendLate: 0.8, bigOrderBias: -1 },
  { id: 'oracle',   name: 'ORACLE-5',    archetype: 'EXACT ADVISOR',   hue: 48,  margin: 0.35, guard: 0.6, aggression: 0.6, jitter: 0.0,  minProfit: 1, spendLate: 0.9, usesAdvisor: true },
  { id: 'turtle',   name: 'TURTLE-6',    archetype: 'TURTLE',          hue: 110, margin: 0.70, guard: 0.9, aggression: 0.0, jitter: 0.03, minProfit: 5, spendLate: 0.1 },
  { id: 'viper',    name: 'VIPER-11',    archetype: 'VIPER',           hue: 145, margin: 0.32, guard: 0.5, aggression: 0.95, jitter: 0.20, minProfit: 1, spendLate: 0.85 },
  { id: 'ledger',   name: 'LEDGER-0',    archetype: 'ACCOUNTANT',      hue: 210, margin: 0.50, guard: 0.75, aggression: 0.3, jitter: 0.02, minProfit: 3, spendLate: 0.65 },
  { id: 'comet',    name: 'COMET-10',    archetype: 'COMET',           hue: 200, margin: 0.20, guard: 0.15, aggression: 0.85, jitter: 0.35, minProfit: 1, spendLate: 1.0 },
  { id: 'monolith', name: 'MONOLITH-16', archetype: 'MONOLITH',        hue: 280, margin: 0.55, guard: 0.85, aggression: 0.25, jitter: 0.05, minProfit: 3, spendLate: 0.35 },
];
export const botById = (id) => BOT_ROSTER.find((b) => b.id === id) || BOT_ROSTER[0];

// Deterministic per-order rng: same seed+leg+order+bot always draws the same number.
export function botRng(bot, state) {
  let h = (state.seed >>> 0) ^ Math.imul(state.leg, 0x9e3779b1) ^ Math.imul(state.order.index + 1, 0x85ebca6b);
  for (const c of bot.id) h = Math.imul(h ^ c.charCodeAt(0), 0xc2b2ae35);
  return seededRng(h >>> 0);
}
// Parametric sealed bid. rngValue in [0,1) supplied by caller so the exact advisor
// can enumerate the whole rng distribution instead of sampling it.
export function parametricBid(bot, state, rngValue) {
  const { order, capacity, opponentCapacity, ordersLeft, unitsLeftInSequence } = state;
  const headroom = order.ceiling - order.cost;
  if (headroom < 1 || capacity < order.units) return null;
  let frac = bot.margin;
  frac += (rngValue - 0.5) * 2 * bot.jitter;
  if (bot.bigOrderBias) frac -= bot.bigOrderBias * (order.units - 3) * 0.06;
  frac -= bot.aggression * Math.max(0, order.units - 3) * 0.03;
  // Capacity economics: scarce capacity -> charge more; surplus near the end -> spend it.
  const scarcity = capacity / Math.max(1, unitsLeftInSequence + order.units);
  if (scarcity < 0.35) frac += bot.guard * 0.22;
  if (ordersLeft <= 6 && capacity > unitsLeftInSequence * 0.5) frac -= bot.spendLate * 0.25;
  if (opponentCapacity < order.units) frac += 0.45; // opponent cannot take it: price up
  if (state.score < state.opponentScore && ordersLeft <= 8) frac -= 0.12; // chase
  frac = Math.min(1, Math.max(0.02, frac));
  const bid = order.cost + Math.max(1, Math.round(headroom * frac));
  if (bid > order.ceiling) return order.ceiling > order.cost ? order.ceiling : null;
  if (bid - order.cost < bot.minProfit && ordersLeft > 4) return null; // pass, keep capacity
  return bid;
}
export function referenceBid(bot, state) {
  return parametricBid(bot, state, botRng(bot, state)());
}
