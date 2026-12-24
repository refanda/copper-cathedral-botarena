// Unit tests: rules fidelity, determinism, advisor exactness, league breadth, JSON hash.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateOrders, refereeOrder, runDuel, legalBids } from '../game/src/duel-engine.js';
import { BOT_ROSTER, botById } from '../game/src/bots.js';
import { arenaBid, exactBidAdvisor } from '../game/src/advisor-exact.js';
import { autopsyDuel, forkBidCounterfactual } from '../game/src/autopsy-fork.js';
import { roundRobinLeague, playoffBracket } from '../game/src/league-playoff.js';
import { compareTwoVersionPairs } from '../game/src/version-compare.js';
import { exportDuelLogJson, importDuelLogJson, botFromJson } from '../game/src/bot-interface.js';

test('orders: 30, units 1-5, ceiling 8-28, cost 3/unit, deterministic', () => {
  const a = generateOrders(77), b = generateOrders(77);
  assert.deepEqual(a, b); assert.equal(a.length, 30);
  for (const o of a) { assert.ok(o.units >= 1 && o.units <= 5); assert.ok(o.ceiling >= 8 && o.ceiling <= 28); assert.equal(o.cost, 3 * o.units); }
});
test('referee: lowest valid wins, tie seat-priority, invalid/none handling', () => {
  const o = { index: 0, units: 3, ceiling: 18, cost: 9 };
  assert.equal(refereeOrder(o, 16, 16, 24, 24).winnerSeat, 0); // tie -> seat 0
  assert.equal(refereeOrder(o, 16, 16, 24, 24).profit, 7);
  assert.equal(refereeOrder(o, 15, 16, 24, 24).winnerSeat, 0);
  assert.equal(refereeOrder(o, 9, 16, 24, 24).winnerSeat, 1); // bid == cost invalid
  assert.equal(refereeOrder(o, 19, 16, 24, 24).winnerSeat, 1); // above ceiling invalid
  assert.equal(refereeOrder(o, 12, 13, 2, 24).winnerSeat, 1); // capacity insufficient
  assert.equal(refereeOrder(o, null, null, 24, 24).winnerSeat, -1); // nobody
  assert.deepEqual(legalBids(o, 24), [10, 11, 12, 13, 14, 15, 16, 17, 18]);
  assert.deepEqual(legalBids(o, 2), []);
});
test('duel: seats swap, capacity resets, same seed same hash', () => {
  const d1 = runDuel(botById('marge'), botById('monolith'), 77, arenaBid);
  const d2 = runDuel(botById('marge'), botById('monolith'), 77, arenaBid);
  assert.equal(d1.hash, d2.hash); assert.deepEqual(d1.total, d2.total);
  assert.equal(d1.legs[0].seat0, 'marge'); assert.equal(d1.legs[1].seat0, 'monolith');
  assert.deepEqual(d1.legs[0].rows[9].bidSeat0, 16); assert.equal(d1.legs[0].rows[9].tie, true);
  for (const leg of d1.legs) for (const r of leg.rows) assert.ok(r.capAfter[0] >= 0 && r.capAfter[1] >= 0);
});
test('advisor: exact P(win) monotone, optimal marked, regret >= 0', () => {
  const duel = runDuel(botById('marge'), botById('monolith'), 77, arenaBid);
  const row = duel.legs[0].rows[9];
  const adv = exactBidAdvisor(botById('marge'), { seed: 77, leg: 1, seat: 0, order: duel.orders[9],
    capacity: row.capBefore[0], opponentCapacity: row.capBefore[1], score: 20, opponentScore: 27,
    ordersLeft: 20, unitsLeftInSequence: 60, opponentBot: botById('monolith'), history: [] });
  assert.ok(adv.rows.length > 0); assert.ok(adv.optimal);
  for (let i = 1; i < adv.rows.length; i++) assert.ok(adv.rows[i].pWin <= adv.rows[i - 1].pWin + 1e-9);
  for (const r of adv.rows) { assert.ok(r.pWin >= 0 && r.pWin <= 1); assert.ok(r.regret >= -1e-9); }
});
test('autopsy + fork cascade recomputes later orders', () => {
  const A = botById('marge'), B = botById('monolith');
  const duel = runDuel(A, B, 77, arenaBid);
  const aut = autopsyDuel(duel, 'marge');
  assert.equal(aut.totalProfit, duel.total[0]); assert.ok(aut.totalRegret >= 0);
  const fork = forkBidCounterfactual(duel, A, B, arenaBid, 1, 2, 0, 18);
  assert.ok(fork.changedOrders.length >= 1);
  assert.notDeepEqual(fork.forked.score, fork.original.score);
});
test('league: 16 bots, 240 duels, playoff champion from top 8', () => {
  const league = roundRobinLeague(BOT_ROSTER);
  assert.equal(league.duelCount, 240); assert.equal(league.standings.length, 16);
  for (const r of league.standings) assert.equal(r.w + r.d + r.l, 30);
  const playoff = playoffBracket(league.standings);
  assert.ok(league.standings.slice(0, 8).some((r) => r.bot.id === playoff.champion.id));
});
test('version compare: two pairs, v3 beats v1 on identical conditions', () => {
  const [p1, p2] = compareTwoVersionPairs();
  assert.equal(p1.duels, 15); assert.equal(p2.duels, 15);
  assert.ok(p1.delta > 0 && p2.delta > 0, `deltas ${p1.delta}, ${p2.delta}`);
});
test('JSON export/import hash verifies; tamper fails; custom bot validates', () => {
  const duel = runDuel(botById('taktik'), botById('oracle'), 42, arenaBid);
  const json = exportDuelLogJson(duel);
  assert.equal(importDuelLogJson(json).hashVerified, true);
  const tampered = json.replace('"total": [', '"total": [999,');
  assert.equal(importDuelLogJson(tampered).hashVerified, false);
  const bot = botFromJson('{"name":"X-1","margin":9,"jitter":-2}');
  assert.equal(bot.margin, 0.95); assert.equal(bot.jitter, 0);
  assert.throws(() => botFromJson('{}'));
});
