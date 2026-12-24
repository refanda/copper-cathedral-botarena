// version-compare.js — same opponents, same seeds: what did the upgrade actually change?
import { runDuel } from './duel-engine.js';
import { arenaBid } from './advisor-exact.js';
import { botById } from './bots.js';

// TAKTIK lineage: v1 naive margin -> v2 capacity-aware -> v3 advisor-chasing endgame.
export const TAKTIK_VERSIONS = [
  { ...botById('taktik'), id: 'taktik-v1', name: 'TAKTIK v1', archetype: 'NAIVE MARGIN', margin: 0.20, guard: 0.1, aggression: 0.2, jitter: 0.20, minProfit: 1, spendLate: 0.2 },
  { ...botById('taktik'), id: 'taktik-v2', name: 'TAKTIK v2', archetype: 'CAPACITY-AWARE', margin: 0.38, guard: 0.6, aggression: 0.4, jitter: 0.10, minProfit: 2, spendLate: 0.5 },
  { ...botById('taktik'), id: 'taktik-v3', name: 'TAKTIK v3', archetype: 'TACTICIAN', margin: 0.46, guard: 0.8, aggression: 0.6, jitter: 0.06, minProfit: 2, spendLate: 0.8 },
];
export const COMPARE_OPPONENTS = ['vesper', 'banker', 'viper'].map(botById);
export const COMPARE_SEEDS = [11, 222, 3333, 44444, 555555];

export function changedOrders(duelOld, duelNew) {
  const changed = [];
  duelOld.legs.forEach((leg, li) => leg.rows.forEach((row, oi) => {
    const n = duelNew.legs[li].rows[oi];
    const myOld = leg.seat0 === duelOld.botA ? row.bidSeat0 : row.bidSeat1;
    const myNew = duelNew.legs[li].seat0 === duelNew.botA ? n.bidSeat0 : n.bidSeat1;
    if (myOld !== myNew || row.winnerSeat !== n.winnerSeat) {
      changed.push({ leg: li + 1, order: oi + 1, bidOld: myOld, bidNew: myNew,
                     wonOld: row.winnerSeat === (leg.seat0 === duelOld.botA ? 0 : 1),
                     wonNew: n.winnerSeat === (duelNew.legs[li].seat0 === duelNew.botA ? 0 : 1) });
    }
  }));
  return changed;
}
// One version pair vs 3 opponents x 5 seeds = 15 duels each, identical conditions.
export function compareBotVersions(oldBot, newBot, opponents = COMPARE_OPPONENTS, seeds = COMPARE_SEEDS) {
  let oldScore = 0, newScore = 0, oldWins = 0, newWins = 0, changedTotal = 0;
  const perOpponent = [], sampleChanged = [];
  for (const opp of opponents) {
    let oS = 0, nS = 0;
    for (const seed of seeds) {
      const dOld = runDuel(oldBot, opp, seed, arenaBid);
      const dNew = runDuel(newBot, opp, seed, arenaBid);
      oS += dOld.total[0]; nS += dNew.total[0];
      if (dOld.winner === oldBot.id) oldWins++;
      if (dNew.winner === newBot.id) newWins++;
      const ch = changedOrders(dOld, dNew);
      changedTotal += ch.length;
      if (sampleChanged.length < 8) sampleChanged.push(...ch.slice(0, 8 - sampleChanged.length)
        .map((c) => ({ ...c, opponent: opp.name, seed })));
    }
    perOpponent.push({ opponent: opp, oldScore: oS, newScore: nS, delta: nS - oS });
    oldScore += oS; newScore += nS;
  }
  return { oldBot, newBot, duels: opponents.length * seeds.length, oldScore, newScore,
           delta: newScore - oldScore, oldWins, newWins, changedTotal, perOpponent, sampleChanged };
}
export function compareTwoVersionPairs() {
  return [compareBotVersions(TAKTIK_VERSIONS[0], TAKTIK_VERSIONS[1]),
          compareBotVersions(TAKTIK_VERSIONS[1], TAKTIK_VERSIONS[2])];
}
