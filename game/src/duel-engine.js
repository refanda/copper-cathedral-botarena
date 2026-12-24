// duel-engine.js — deterministic sealed-bid duel referee (rules fidelity core)
// 30 orders · 1-5 units · ceiling 8-28 · capacity 24/bot/leg · cost 3/unit
// bid integer > cost, <= ceiling, capacity sufficient, or pass. Lowest valid bid wins;
// tie -> fixed seat priority (seat 0 of the leg, shown in UI). Winner pays capacity,
// profit = bid - cost. Same sequence twice, seats swapped. Higher total wins.
export const ORDERS_PER_LEG = 30;
export const CAPACITY_PER_LEG = 24;
export const COST_PER_UNIT = 3;

export function seededRng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashString(text) { // cyrb53, deterministic across runs/platforms
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
export function generateOrders(seed) {
  const rng = seededRng(seed);
  return Array.from({ length: ORDERS_PER_LEG }, (_, i) => {
    const units = 1 + Math.floor(rng() * 5);
    const ceiling = 8 + Math.floor(rng() * 21); // 8..28
    return { index: i, units, ceiling, cost: COST_PER_UNIT * units };
  });
}
export function legalBids(order, capacity) {
  if (capacity < order.units) return [];
  const bids = [];
  for (let b = order.cost + 1; b <= order.ceiling; b++) bids.push(b);
  return bids;
}
export function isValidBid(bid, order, capacity) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacity >= order.units;
}
export function seatPriorityTieBreak(bidSeat0, bidSeat1) {
  // Fixed, displayed rule: on equal valid bids seat 0 (priority seat) wins the order.
  if (bidSeat0 === bidSeat1) return 0;
  return bidSeat0 < bidSeat1 ? 0 : 1;
}
export function refereeOrder(order, bidSeat0, bidSeat1, capSeat0, capSeat1) {
  const valid0 = isValidBid(bidSeat0, order, capSeat0);
  const valid1 = isValidBid(bidSeat1, order, capSeat1);
  let winnerSeat = -1, reason;
  if (valid0 && valid1) {
    winnerSeat = seatPriorityTieBreak(bidSeat0, bidSeat1);
    reason = bidSeat0 === bidSeat1
      ? `TIE ${bidSeat0} = ${bidSeat1} → seat-priority (seat 0) wins`
      : `lowest valid bid ${Math.min(bidSeat0, bidSeat1)} beats ${Math.max(bidSeat0, bidSeat1)}`;
  } else if (valid0 || valid1) {
    winnerSeat = valid0 ? 0 : 1;
    reason = `only seat ${winnerSeat} bid valid (>${order.cost}, ≤${order.ceiling}, capacity ok)`;
  } else {
    reason = `no valid bid (need integer >${order.cost} and ≤${order.ceiling} with ${order.units} capacity) → nobody`;
  }
  const winBid = winnerSeat === 0 ? bidSeat0 : winnerSeat === 1 ? bidSeat1 : null;
  return {
    index: order.index, units: order.units, ceiling: order.ceiling, cost: order.cost,
    bidSeat0: valid0 ? bidSeat0 : null, bidSeat1: valid1 ? bidSeat1 : null,
    rawBidSeat0: bidSeat0 ?? null, rawBidSeat1: bidSeat1 ?? null,
    winnerSeat, profit: winnerSeat >= 0 ? winBid - order.cost : 0, reason,
    tie: valid0 && valid1 && bidSeat0 === bidSeat1,
  };
}
// A leg: seat0 bot vs seat1 bot over the order sequence. bidFn(bot, state) -> bid|null.
// forkOverride: optional {orderIndex, seat, bid} replaces that seat's bid (counterfactual).
export function runLeg(orders, botSeat0, botSeat1, bidFn, seed, leg, forkOverride = null) {
  let cap0 = CAPACITY_PER_LEG, cap1 = CAPACITY_PER_LEG, score0 = 0, score1 = 0;
  const rows = [];
  for (const order of orders) {
    const remaining = orders.slice(order.index + 1);
    const mkState = (seat, cap, oppCap, score, oppScore, oppBot) => ({
      seed, leg, seat, order, capacity: cap, opponentCapacity: oppCap, opponentBot: oppBot,
      score, opponentScore: oppScore, ordersLeft: ORDERS_PER_LEG - order.index - 1,
      unitsLeftInSequence: remaining.reduce((s, o) => s + o.units, 0),
      history: rows,
    });
    let bid0 = bidFn(botSeat0, mkState(0, cap0, cap1, score0, score1, botSeat1));
    let bid1 = bidFn(botSeat1, mkState(1, cap1, cap0, score1, score0, botSeat0));
    if (forkOverride && forkOverride.orderIndex === order.index) {
      if (forkOverride.seat === 0) bid0 = forkOverride.bid; else bid1 = forkOverride.bid;
    }
    const row = refereeOrder(order, bid0, bid1, cap0, cap1);
    row.capBefore = [cap0, cap1];
    if (row.winnerSeat === 0) { cap0 -= order.units; score0 += row.profit; }
    if (row.winnerSeat === 1) { cap1 -= order.units; score1 += row.profit; }
    row.capAfter = [cap0, cap1];
    row.scoreAfter = [score0, score1];
    rows.push(row);
  }
  return { leg, seat0: botSeat0.id, seat1: botSeat1.id, rows, score: [score0, score1], capacityLeft: [cap0, cap1] };
}
// Full duel: same sequence twice, seats swapped, capacity reset to 24 each leg.
export function runDuel(botA, botB, seed, bidFn) {
  const orders = generateOrders(seed);
  const leg1 = runLeg(orders, botA, botB, bidFn, seed, 1);
  const leg2 = runLeg(orders, botB, botA, bidFn, seed, 2);
  const totalA = leg1.score[0] + leg2.score[1];
  const totalB = leg1.score[1] + leg2.score[0];
  const duel = {
    seed, botA: botA.id, botB: botB.id, orders, legs: [leg1, leg2],
    total: [totalA, totalB],
    winner: totalA === totalB ? 'draw' : totalA > totalB ? botA.id : botB.id,
  };
  duel.hash = hashLog(duel);
  return duel;
}
export function canonicalLog(duel) {
  return JSON.stringify({
    seed: duel.seed, a: duel.botA, b: duel.botB, total: duel.total,
    legs: duel.legs.map((l) => l.rows.map((r) => [r.units, r.ceiling, r.bidSeat0, r.bidSeat1, r.winnerSeat, r.profit])),
  });
}
export function hashLog(duel) { return hashString(canonicalLog(duel)); }
