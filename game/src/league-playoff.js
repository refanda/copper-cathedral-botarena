// league-playoff.js — 16-bot round-robin: 240 duels (every pair, two seeds) + Elo + top-8 playoff
import { runDuel } from './duel-engine.js';
import { arenaBid } from './advisor-exact.js';

export function eloRatings(results, bots, k = 24) {
  const elo = Object.fromEntries(bots.map((b) => [b.id, 1500]));
  for (const r of results) {
    const ea = 1 / (1 + 10 ** ((elo[r.botB] - elo[r.botA]) / 400));
    const sa = r.winner === 'draw' ? 0.5 : r.winner === r.botA ? 1 : 0;
    elo[r.botA] += k * (sa - ea);
    elo[r.botB] += k * ((1 - sa) - (1 - ea));
  }
  return elo;
}
export function roundRobinLeague(bots, baseSeed = 20261228) {
  const table = Object.fromEntries(bots.map((b) => [b.id,
    { bot: b, w: 0, d: 0, l: 0, points: 0, scoreFor: 0, scoreAgainst: 0, duels: 0 }]));
  const results = [];
  let duelNo = 0;
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    for (let s = 0; s < 2; s++) { // two seeds per pair -> 120 pairs x 2 = 240 duels
      const seed = baseSeed + duelNo * 7919;
      const duel = runDuel(bots[i], bots[j], seed, arenaBid);
      duelNo++;
      results.push({ botA: bots[i].id, botB: bots[j].id, seed, total: duel.total, winner: duel.winner, hash: duel.hash });
      const A = table[bots[i].id], B = table[bots[j].id];
      A.duels++; B.duels++;
      A.scoreFor += duel.total[0]; A.scoreAgainst += duel.total[1];
      B.scoreFor += duel.total[1]; B.scoreAgainst += duel.total[0];
      if (duel.winner === 'draw') { A.d++; B.d++; A.points++; B.points++; }
      else if (duel.winner === bots[i].id) { A.w++; B.l++; A.points += 3; }
      else { B.w++; A.l++; B.points += 3; }
    }
  }
  const elo = eloRatings(results, bots);
  const standings = Object.values(table)
    .map((r) => ({ ...r, elo: Math.round(elo[r.bot.id]), avgScore: r.scoreFor / r.duels }))
    .sort((a, b) => b.points - a.points || b.elo - a.elo || b.avgScore - a.avgScore);
  return { standings, results, duelCount: results.length, baseSeed };
}
// Single-elimination playoff for the top 8 seeds: QF (1v8,4v5,2v7,3v6) -> SF -> final.
export function playoffBracket(standings, baseSeed = 20261228) {
  const top = standings.slice(0, 8).map((r) => r.bot);
  const play = (a, b, seed) => {
    const duel = runDuel(a, b, seed, arenaBid);
    const winnerBot = duel.winner === 'draw' ? (standings.findIndex((r) => r.bot.id === a.id)
      < standings.findIndex((r) => r.bot.id === b.id) ? a : b) : (duel.winner === a.id ? a : b);
    return { a, b, seed, total: duel.total, hash: duel.hash, winner: winnerBot,
             tiebreak: duel.winner === 'draw' ? 'draw → higher league seed advances' : null };
  };
  const qf = [play(top[0], top[7], baseSeed + 101), play(top[3], top[4], baseSeed + 202),
              play(top[1], top[6], baseSeed + 303), play(top[2], top[5], baseSeed + 404)];
  const sf = [play(qf[0].winner, qf[1].winner, baseSeed + 505), play(qf[2].winner, qf[3].winner, baseSeed + 606)];
  const final = play(sf[0].winner, sf[1].winner, baseSeed + 707);
  return { qf, sf, final, champion: final.winner };
}
