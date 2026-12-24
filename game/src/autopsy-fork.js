// autopsy-fork.js — margin autopsy (every point explained) + fork counterfactual cascade
import { runLeg, generateOrders } from './duel-engine.js';

// Autopsy one refereed order from seat `seat`'s perspective: margin, tie, capacity,
// profit taken, profit left on the table vs the hindsight-optimal bid, and regret.
export function autopsyOrder(row, seat) {
  const myBid = seat === 0 ? row.bidSeat0 : row.bidSeat1;
  const oppBid = seat === 0 ? row.bidSeat1 : row.bidSeat0;
  const iWon = row.winnerSeat === seat;
  // Hindsight optimum: cheapest bid that would still have won this order.
  let hindsight = null;
  if (oppBid === null) hindsight = row.cost + 1 <= row.ceiling ? row.cost + 1 : null;
  else if (seat === 0) hindsight = Math.min(oppBid, row.ceiling); // tie wins for seat 0
  else hindsight = oppBid - 1 > row.cost ? oppBid - 1 : null;
  const hindsightProfit = hindsight !== null && hindsight > row.cost ? hindsight - row.cost : 0;
  const myProfit = iWon ? row.profit : 0;
  return {
    index: row.index, myBid, oppBid, iWon, tie: row.tie,
    margin: myBid !== null && oppBid !== null ? Math.abs(myBid - oppBid) : null,
    capacitySpent: iWon ? row.units : 0,
    capacityAfter: row.capAfter[seat],
    profit: myProfit, hindsightBid: hindsight, hindsightProfit,
    profitLeftOnTable: Math.max(0, hindsightProfit - myProfit),
    regret: Math.max(0, hindsightProfit - myProfit),
    verdict: row.winnerSeat === -1 ? 'NOBODY — no valid bid'
      : row.tie ? (iWon ? 'WON ON TIE — seat priority' : 'LOST ON TIE — seat priority against you')
      : oppBid === null ? 'WON — opponent passed / no valid bid' : myBid === null ? 'LOST — you passed' : iWon ? `WON by ${Math.abs(myBid - oppBid)}` : `LOST by ${Math.abs(myBid - oppBid)}`,
    reason: row.reason,
  };
}
export function autopsyDuel(duel, botId) {
  const rows = [];
  duel.legs.forEach((leg, li) => {
    const seat = leg.seat0 === botId ? 0 : 1;
    leg.rows.forEach((row) => rows.push({ leg: li + 1, seat, ...autopsyOrder(row, seat) }));
  });
  return {
    rows,
    totalProfit: rows.reduce((s, r) => s + r.profit, 0),
    totalRegret: rows.reduce((s, r) => s + r.regret, 0),
    tiesWon: rows.filter((r) => r.tie && r.iWon).length,
    tiesLost: rows.filter((r) => r.tie && !r.iWon).length,
    ordersWon: rows.filter((r) => r.iWon).length,
  };
}
// Fork: change ONE bid, re-referee the whole leg — later bots react to the new
// capacity/score state, so the cascade (not just that order) is recomputed.
export function forkBidCounterfactual(duel, botA, botB, bidFn, legNumber, orderIndex, seat, newBid) {
  const orders = generateOrders(duel.seed);
  const seat0Bot = legNumber === 1 ? botA : botB;
  const seat1Bot = legNumber === 1 ? botB : botA;
  const original = duel.legs[legNumber - 1];
  const forked = runLeg(orders, seat0Bot, seat1Bot, bidFn, duel.seed, legNumber,
    { orderIndex, seat, bid: newBid });
  const changedOrders = forked.rows
    .filter((r, i) => r.winnerSeat !== original.rows[i].winnerSeat || r.profit !== original.rows[i].profit
      || r.bidSeat0 !== original.rows[i].bidSeat0 || r.bidSeat1 !== original.rows[i].bidSeat1)
    .map((r) => r.index);
  return {
    leg: legNumber, orderIndex, seat, newBid, forked, original,
    changedOrders,
    scoreSwing: [forked.score[0] - original.score[0], forked.score[1] - original.score[1]],
    capacitySwing: [forked.capacityLeft[0] - original.capacityLeft[0],
                    forked.capacityLeft[1] - original.capacityLeft[1]],
  };
}
