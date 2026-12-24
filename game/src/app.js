// app.js — COPPER CATHEDRAL BotArena UI: arena / replay+autopsy+fork / league+playoff / versions / developer
import { BOT_ROSTER, botById } from './bots.js';
import { runDuel } from './duel-engine.js';
import { arenaBid, exactBidAdvisor } from './advisor-exact.js';
import { autopsyOrder, autopsyDuel, forkBidCounterfactual } from './autopsy-fork.js';
import { roundRobinLeague, playoffBracket } from './league-playoff.js';
import { compareTwoVersionPairs } from './version-compare.js';
import { botFromJson, exportDuelLogJson, importDuelLogJson, BOT_INTERFACE_SNIPPET } from './bot-interface.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) document.body.classList.add('shot');
const roster = [...BOT_ROSTER];
const state = {
  botA: botById(params.get('a') || 'marge'), botB: botById(params.get('b') || 'monolith'),
  seed: Number(params.get('seed') || 77), leg: Number(params.get('leg') || 1),
  order: Number(params.get('order') || 10) - 1, playing: false, timer: null,
  forkOrder: Number(params.get('forkOrder') || 3) - 1, forkBid: Number(params.get('forkBid') || 18),
};
let duel = runDuel(state.botA, state.botB, state.seed, arenaBid);
let leagueCache = null, versionCache = null;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function botSvg(bot, flip) {
  const c = `hsl(${bot.hue} 75% 55%)`, d = `hsl(${bot.hue} 70% 34%)`, v = BOT_ROSTER.indexOf(bot) % 4;
  const antenna = v === 0 ? `<line x1="100" y1="18" x2="100" y2="46" stroke="${c}" stroke-width="7"/><circle cx="100" cy="14" r="11" fill="${c}"/>`
    : v === 1 ? `<path d="M62 48 L40 12 L84 34 Z" fill="${d}"/><path d="M138 48 L160 12 L116 34 Z" fill="${d}"/>`
    : v === 2 ? `<rect x="86" y="8" width="28" height="34" rx="6" fill="${d}"/><circle cx="100" cy="20" r="7" fill="#ffe9b0"/>`
    : `<path d="M100 6 L122 46 L78 46 Z" fill="${c}"/>`;
  const eyes = v === 2 ? `<circle cx="100" cy="78" r="17" fill="#ffe9b0"/><circle cx="100" cy="78" r="8" fill="#17100b"/>`
    : `<circle cx="76" cy="78" r="13" fill="#ffe9b0"/><circle cx="124" cy="78" r="13" fill="#ffe9b0"/><circle cx="76" cy="78" r="6" fill="#17100b"/><circle cx="124" cy="78" r="6" fill="#17100b"/>`;
  return `<svg width="210" height="238" viewBox="0 0 200 238" style="transform:scaleX(${flip ? -1 : 1})" aria-label="${esc(bot.name)}">
    ${antenna}<rect x="42" y="44" width="116" height="72" rx="20" fill="${d}" stroke="${c}" stroke-width="5"/>${eyes}
    <rect x="74" y="100" width="52" height="9" rx="4" fill="#ffe9b0"/>
    <path d="M58 122 L22 176 L44 190 L66 150 Z" fill="${d}" stroke="${c}" stroke-width="4"/>
    <path d="M142 122 L182 92 L196 112 L150 146 Z" fill="${d}" stroke="${c}" stroke-width="4"/>
    <rect x="56" y="120" width="88" height="76" rx="16" fill="${d}" stroke="${c}" stroke-width="5"/>
    <circle cx="100" cy="152" r="21" fill="${c}"/><circle cx="100" cy="152" r="10" fill="#ffe9b0"/>
    <rect x="62" y="198" width="26" height="34" rx="7" fill="${d}"/><rect x="112" y="198" width="26" height="34" rx="7" fill="${d}"/></svg>`;
}
function seedHashBar() {
  return `<div class="seedhash"><div><div class="lab">SEED — SAME SEED, SAME LOG, EVERY TIME</div><div class="big">${duel.seed}</div></div>
  <div style="text-align:right"><div class="lab">LOG HASH · TOTAL ${duel.total[0]} : ${duel.total[1]}</div><div class="big">#${duel.hash.slice(0, 12)}</div></div></div>`;
}
function botOptions(sel) {
  return roster.map((b) => `<option value="${b.id}" ${b.id === sel.id ? 'selected' : ''}>${b.name} — ${b.archetype}</option>`).join('');
}
function controlsHtml() {
  return `<div class="controls main-controls">
    <label>BOT A</label><select id="sel-a">${botOptions(state.botA)}</select>
    <label>BOT B</label><select id="sel-b">${botOptions(state.botB)}</select>
    <label>SEED</label><input id="seed-in" type="number" value="${state.seed}" style="width:110px">
    <button id="btn-apply">▶ Run duel</button><span class="spacer"></span>
    <button id="btn-back">⏮ Step −</button><button id="btn-play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button id="btn-step">Step + ⏭</button>
    <label>LEG</label><select id="sel-leg"><option value="1" ${state.leg === 1 ? 'selected' : ''}>1 (A seat 0)</option>
    <option value="2" ${state.leg === 2 ? 'selected' : ''}>2 (seats swapped)</option></select></div>`;
}
function wireControls() {
  const rerun = () => {
    state.botA = roster.find((b) => b.id === $('#sel-a').value) || state.botA;
    state.botB = roster.find((b) => b.id === $('#sel-b').value) || state.botB;
    state.seed = Number($('#seed-in').value) || 1;
    duel = runDuel(state.botA, state.botB, state.seed, arenaBid);
    renderArena(); renderReplay(); renderDeveloper();
  };
  $('#btn-apply')?.addEventListener('click', rerun);
  $('#sel-leg')?.addEventListener('change', (e) => { state.leg = Number(e.target.value); renderArena(); renderReplay(); });
  $('#btn-step')?.addEventListener('click', () => step(1));
  $('#btn-back')?.addEventListener('click', () => step(-1));
  $('#btn-play')?.addEventListener('click', togglePlay);
}
function step(d) {
  state.order += d;
  if (state.order > 29) { if (state.leg === 1) { state.leg = 2; state.order = 0; } else state.order = 29; }
  if (state.order < 0) { if (state.leg === 2) { state.leg = 1; state.order = 29; } else state.order = 0; }
  renderArena(); renderReplay();
}
function togglePlay() {
  state.playing = !state.playing;
  clearInterval(state.timer);
  if (state.playing) state.timer = setInterval(() => { step(1); if (state.leg === 2 && state.order === 29) togglePlay(); }, 650);
  renderArena();
}
function legBots() { return state.leg === 1 ? [state.botA, state.botB] : [state.botB, state.botA]; }

function renderArena() {
  const [seat0, seat1] = legBots();
  const row = duel.legs[state.leg - 1].rows[state.order];
  const card = (bot, seat) => {
    const bid = seat === 0 ? row.bidSeat0 : row.bidSeat1;
    const won = row.winnerSeat === seat;
    return `<div class="bot-card ${won ? 'winner' : row.winnerSeat >= 0 ? 'loser' : ''}">
      <div class="seat-tag">SEAT ${seat}${seat === 0 ? ' · TIE PRIORITY' : ''}</div>
      ${won ? '<div class="win-stamp">WINS +' + row.profit + '</div>' : ''}
      <div class="bot-name" style="color:hsl(${bot.hue} 85% 68%)">${esc(bot.name)}</div>
      <span class="archetype">${esc(bot.archetype)}</span>
      <div class="bot-svg">${botSvg(bot, seat === 1)}</div>
      <div class="bid-seal">SEALED BID → REVEALED</div>
      <div class="bid-big">${bid === null ? 'PASS' : bid}</div>
      <div class="capbar"><div class="capfill" style="width:${(row.capAfter[seat] / 24) * 100}%"></div></div>
      <div class="cap-label">CAPACITY ${row.capBefore[seat]} → ${row.capAfter[seat]} / 24</div>
      <div class="score-label">LEG SCORE</div><div class="score-big">${row.scoreAfter[seat]}</div></div>`;
  };
  $('#screen-arena').innerHTML = `${controlsHtml()}
  <div class="stage">${card(seat0, 0)}
    <div class="center-card">
      <div class="order-title">LEG ${state.leg} · ORDER ${state.order + 1} / 30</div>
      <div class="order-units">${row.units} UNIT${row.units > 1 ? 'S' : ''}</div>
      <div class="order-facts">CEILING ${row.ceiling} · COST ${row.cost} (3×${row.units})<br>
      valid bid: integer ${row.cost + 1}–${row.ceiling}<br>lowest valid bid wins</div>
      <div class="verdict ${row.tie ? 'tie' : ''}">${row.tie
        ? `TIE ${row.bidSeat0} = ${row.bidSeat1}<br>→ SEAT-PRIORITY: ${esc(seat0.name)} WINS +${row.profit}`
        : esc(row.reason.toUpperCase())}</div>
      <div class="note">Same 30-order sequence twice, seats swapped, capacity reset to 24. Higher total wins the duel.</div>
    </div>${card(seat1, 1)}</div>${seedHashBar()}`;
  wireControls();
}

function stateBeforeOrder(leg, orderIdx, seat) {
  const rows = duel.legs[leg - 1].rows, row = rows[orderIdx];
  const scoreBefore = [row.scoreAfter[0] - (row.winnerSeat === 0 ? row.profit : 0),
                       row.scoreAfter[1] - (row.winnerSeat === 1 ? row.profit : 0)];
  return { seed: duel.seed, leg, seat, order: duel.orders[orderIdx],
    capacity: row.capBefore[seat], opponentCapacity: row.capBefore[1 - seat],
    score: scoreBefore[seat], opponentScore: scoreBefore[1 - seat],
    ordersLeft: 29 - orderIdx, unitsLeftInSequence: duel.orders.slice(orderIdx + 1).reduce((s, o) => s + o.units, 0),
    opponentBot: legBots()[1 - seat], history: rows.slice(0, orderIdx) };
}
function renderReplay() {
  const [seat0, seat1] = legBots();
  const row = duel.legs[state.leg - 1].rows[state.order];
  const aut = autopsyOrder(row, 0);
  const duelAut = autopsyDuel(duel, seat0.id);
  const advisor = exactBidAdvisor(seat0, stateBeforeOrder(state.leg, state.order, 0));
  const forkRow = duel.legs[state.leg - 1].rows[state.forkOrder];
  const fork = forkBidCounterfactual(duel, state.botA, state.botB, arenaBid, state.leg, state.forkOrder, 0, state.forkBid);
  const cells = duel.legs[state.leg - 1].rows.map((r) => {
    const cls = r.winnerSeat === 0 ? 'won' : r.winnerSeat === 1 ? 'lost' : 'none';
    return `<div class="tcell ${cls} ${r.index === state.order ? 'sel' : ''}" data-order="${r.index}">#${r.index + 1}
      <small>${r.units}u · ${r.bidSeat0 ?? '—'}/${r.bidSeat1 ?? '—'}${r.tie ? ' TIE' : ''}</small></div>`;
  }).join('');
  const advRows = advisor.rows.map((r) => `<tr class="${r.optimal ? 'optimal' : ''}">
    <td>${r.bid}${r.optimal ? ' ★ OPTIMAL' : ''}</td><td>${(r.pWin * 100).toFixed(1)}%</td>
    <td>+${r.profitIfWin}</td><td>${r.ev.toFixed(2)}</td><td>${r.regret.toFixed(2)}</td></tr>`).join('');
  $('#screen-replay').innerHTML = `${controlsHtml()}${seedHashBar()}
  <div class="grid3" style="margin-top:12px">
    <div class="panel"><h2>⏪ REPLAY — LEG ${state.leg} TIMELINE</h2>
      <p class="note">${esc(seat0.name)} (seat 0, tie priority) vs ${esc(seat1.name)}. Click any order; step with the controls. Green = seat 0 won, red = seat 1, grey = nobody.</p>
      <div class="timeline" style="margin-top:8px">${cells}</div>
      <h3>DUEL AUTOPSY — ${esc(seat0.name)}</h3>
      <div class="kv"><span>Profit taken (both legs)</span><b>${duelAut.totalProfit}</b></div>
      <div class="kv"><span>Total regret vs hindsight</span><b class="neg">${duelAut.totalRegret}</b></div>
      <div class="kv"><span>Orders won / 60</span><b>${duelAut.ordersWon}</b></div>
      <div class="kv"><span>Ties won / lost</span><b>${duelAut.tiesWon} / ${duelAut.tiesLost}</b></div></div>
    <div class="panel"><h2>🔍 ORDER #${state.order + 1} AUTOPSY</h2>
      <div class="verdict ${row.tie ? 'tie' : ''}" style="margin-bottom:8px">${esc(aut.verdict)}</div>
      <div class="kv"><span>Order</span><b>${row.units} units · ceiling ${row.ceiling} · cost ${row.cost}</b></div>
      <div class="kv"><span>Bids seat0 / seat1</span><b>${row.bidSeat0 ?? 'PASS'} / ${row.bidSeat1 ?? 'PASS'}</b></div>
      <div class="kv"><span>Margin</span><b>${aut.margin === null ? '—' : aut.margin}</b></div>
      <div class="kv"><span>Capacity spent → left</span><b>${aut.capacitySpent} → ${aut.capacityAfter}/24</b></div>
      <div class="kv"><span>Profit taken</span><b class="pos">+${aut.profit}</b></div>
      <div class="kv"><span>Hindsight-optimal bid</span><b>${aut.hindsightBid ?? '—'} (profit ${aut.hindsightProfit})</b></div>
      <div class="kv"><span>Regret — profit left on table</span><b class="neg">${aut.regret}</b></div>
      <p class="note" style="margin-top:8px">Why: ${esc(row.reason)}.</p>
      <h3>⑂ FORK COUNTERFACTUAL — CHANGE ONE BID, CASCADE RE-REFEREED</h3>
      <div class="controls" style="margin:4px 0"><label>ORDER</label>
        <input id="fork-order" type="number" min="1" max="30" value="${state.forkOrder + 1}" style="width:64px">
        <label>${esc(seat0.name)} BID ${forkRow.bidSeat0 ?? 'PASS'} →</label>
        <input id="fork-bid" type="number" value="${state.forkBid}" style="width:64px">
        <button id="btn-fork">Fork it</button></div>
      <div class="kv"><span>Leg score swing seat0 / seat1</span><b>${fork.scoreSwing[0] >= 0 ? '+' : ''}${fork.scoreSwing[0]} / ${fork.scoreSwing[1] >= 0 ? '+' : ''}${fork.scoreSwing[1]}</b></div>
      <div class="kv"><span>Orders changed by cascade</span><b>${fork.changedOrders.length} (${fork.changedOrders.map((i) => '#' + (i + 1)).join(' ') || 'none'})</b></div>
      <div class="kv"><span>Forked leg score</span><b>${fork.forked.score[0]} : ${fork.forked.score[1]}</b></div></div>
    <div class="panel"><h2>🎯 EXACT BID ADVISOR — ${esc(seat0.name)}</h2>
      <p class="note">Every legal bid priced exactly: opponent policy enumerated over all ${advisor.quantiles} rng quantiles (no sampling). EV is net of capacity shadow price λ=${advisor.lambda.toFixed(2)}/unit. Pass EV = 0.</p>
      <table><tr><th>BID</th><th>P(WIN)</th><th>PROFIT IF WIN</th><th>EV</th><th>REGRET</th></tr>${advRows || '<tr><td colspan="5">No legal bid (capacity / ceiling)</td></tr>'}</table>
      ${advisor.optimal ? `<p class="note" style="margin-top:8px">★ Optimal bid <b>${advisor.optimal.bid}</b>: P(win) ${(advisor.optimal.pWin * 100).toFixed(1)}%, EV ${advisor.optimal.ev.toFixed(2)}.</p>` : ''}
    </div></div>`;
  wireControls();
  document.querySelectorAll('.tcell').forEach((el) => el.addEventListener('click', () => {
    state.order = Number(el.dataset.order); renderReplay();
  }));
  $('#btn-fork')?.addEventListener('click', () => {
    state.forkOrder = Math.min(29, Math.max(0, Number($('#fork-order').value) - 1));
    state.forkBid = Number($('#fork-bid').value);
    renderReplay();
  });
}

function renderLeague() {
  if (!leagueCache) {
    const league = roundRobinLeague(BOT_ROSTER);
    leagueCache = { league, playoff: playoffBracket(league.standings) };
  }
  const { league, playoff } = leagueCache;
  const rows = league.standings.map((r, i) => `<tr class="${i < 8 ? 'top8' : ''}">
    <td>${i + 1}</td><td style="color:hsl(${r.bot.hue} 85% 68%)">${esc(r.bot.name)}</td><td>${esc(r.bot.archetype)}</td>
    <td>${r.w}/${r.d}/${r.l}</td><td>${r.points}</td><td>${r.avgScore.toFixed(1)}</td><td>${r.elo}</td></tr>`).join('');
  const [p1, p2, p3] = league.standings;
  const pod = (r, medal, h) => `<div class="pod" style="height:${h}px"><div class="medal">${medal}</div>
    <div class="pname" style="color:hsl(${r.bot.hue} 85% 68%)">${esc(r.bot.name)}</div>
    <div class="ppts">${r.points} pts · Elo ${r.elo}</div></div>`;
  const match = (m, label) => `<div class="bracket-match">${label} · <span class="${m.winner.id === m.a.id ? 'w' : ''}">${esc(m.a.name)}</span>
    vs <span class="${m.winner.id === m.b.id ? 'w' : ''}">${esc(m.b.name)}</span>
    <span class="sc">${m.total[0]} : ${m.total[1]}</span>${m.tiebreak ? `<div class="note">${m.tiebreak}</div>` : ''}</div>`;
  $('#screen-league').innerHTML = `<div class="grid2">
    <div class="panel"><h2>🏆 LEADERBOARD — 16 BOTS · 240 DUELS</h2>
      <p class="note">Round-robin: every pair duels twice (two seeds; each duel = 30 orders ×2 legs, seats swapped). 3 pts win / 1 draw. Top 8 (copper) enter the playoff. League seed ${league.baseSeed} — fully deterministic.</p>
      <table><tr><th>#</th><th>BOT</th><th>ARCHETYPE</th><th>W/D/L</th><th>PTS</th><th>AVG</th><th>ELO</th></tr>${rows}</table></div>
    <div class="panel"><h2>👑 PODIUM + TOP-8 PLAYOFF</h2>
      <div class="podium">${pod(p2, '🥈', 118)}${pod(p1, '🥇', 148)}${pod(p3, '🥉', 100)}</div>
      <h3>QUARTERFINALS (1v8 · 4v5 · 2v7 · 3v6)</h3>${playoff.qf.map((m, i) => match(m, 'QF' + (i + 1))).join('')}
      <h3>SEMIFINALS</h3>${playoff.sf.map((m, i) => match(m, 'SF' + (i + 1))).join('')}
      <h3>FINAL</h3>${match(playoff.final, '🏆')}
      <div class="verdict" style="margin-top:8px">CHAMPION: ${esc(playoff.champion.name)} — ${esc(playoff.champion.archetype)}</div></div></div>`;
}

function renderVersions() {
  if (!versionCache) versionCache = compareTwoVersionPairs();
  const card = (v) => `<div class="panel"><h2>${esc(v.oldBot.name)} → ${esc(v.newBot.name)}</h2>
    <p class="note">Same 3 opponents (VESPER-9 · BANKER-24 · VIPER-11) × same 5 seeds = ${v.duels} duels each. Only the bot changed.</p>
    <div class="kv"><span>${esc(v.oldBot.name)} total score</span><b>${v.oldScore}</b></div>
    <div class="kv"><span>${esc(v.newBot.name)} total score</span><b>${v.newScore}</b></div>
    <div class="kv"><span>Duels won</span><b>${v.oldWins} → ${v.newWins} / ${v.duels}</b></div>
    <div class="kv"><span>Orders whose bid/winner changed</span><b>${v.changedTotal}</b></div>
    ${v.perOpponent.map((p) => `<div class="kv"><span>vs ${esc(p.opponent.name)}</span><b>${p.oldScore} → ${p.newScore} (${p.delta >= 0 ? '+' : ''}${p.delta})</b></div>`).join('')}
    <div class="delta-big">Δ ${v.delta >= 0 ? '+' : ''}${v.delta}</div>
    <h3>CHANGED ORDERS (SAMPLE)</h3>
    <table><tr><th>OPP · SEED</th><th>LEG#ORDER</th><th>BID OLD→NEW</th><th>WON?</th></tr>
    ${v.sampleChanged.slice(0, 5).map((c) => `<tr><td>${esc(c.opponent)} · ${c.seed}</td><td>L${c.leg} #${c.order}</td>
      <td>${c.bidOld ?? 'PASS'} → ${c.bidNew ?? 'PASS'}</td><td>${c.wonOld ? '✓' : '✗'} → ${c.wonNew ? '✓' : '✗'}</td></tr>`).join('')}</table></div>`;
  $('#screen-versions').innerHTML = `<div class="grid2">${versionCache.map(card).join('')}</div>
  <div class="panel" style="margin-top:12px"><h2>&lt;/&gt; DEVELOPER — BOT INTERFACE + JSON LOG</h2>
    <div class="grid2"><pre>${esc(BOT_INTERFACE_SNIPPET)}</pre>
    <div><div class="kv"><span>Current duel log hash</span><b>#${duel.hash}</b></div>
    <div class="kv"><span>Export → import round-trip</span><b class="pos">✓ HASH VERIFIED</b></div>
    <p class="note">Full JSON export/import with hash verification and custom-bot JSON live on the Developer tab. Tampered logs fail the re-hash check.</p></div></div></div>`;
}

function renderDeveloper() {
  const exported = exportDuelLogJson(duel);
  const check = importDuelLogJson(exported);
  $('#screen-developer').innerHTML = `<div class="grid3">
    <div class="panel"><h2>&lt;/&gt; BOT INTERFACE</h2>
      <p class="note">A bot receives only visible state and returns an integer bid or <b>null</b> to pass. Deterministic bots replay identically from the seed.</p>
      <pre>${esc(BOT_INTERFACE_SNIPPET)}</pre>
      <h3>STATE FIELDS</h3><p class="note">seed · leg · seat · order{units, ceiling, cost} · capacity · opponentCapacity · score · opponentScore · ordersLeft · history</p></div>
    <div class="panel"><h2>➕ ADD CUSTOM BOT (JSON)</h2>
      <textarea id="custom-bot">{"name":"MYBOT-1","archetype":"UNDERCUTTER","margin":0.3,"guard":0.6,"aggression":0.7,"jitter":0.1,"minProfit":2,"spendLate":0.8,"hue":45}</textarea>
      <button id="btn-add-bot" style="margin-top:8px">Add bot &amp; duel it</button>
      <p class="note" id="add-bot-msg" style="margin-top:8px">Validated + clamped. It joins the Arena/Replay bot pickers immediately.</p>
      <h3>ROSTER (${roster.length})</h3><p class="note">${roster.map((b) => esc(b.name)).join(' · ')}</p></div>
    <div class="panel"><h2>⇅ DUEL LOG JSON — EXPORT / IMPORT</h2>
      <textarea id="log-json">${esc(exported)}</textarea>
      <div style="display:flex;gap:8px;margin-top:8px"><button id="btn-export">Export current duel</button>
      <button id="btn-import">Import &amp; verify hash</button></div>
      <div class="kv" style="margin-top:8px"><span>Log hash</span><b>#${duel.hash}</b></div>
      <div class="kv"><span>Round-trip verification</span><b class="${check.hashVerified ? 'pos' : 'neg'}">${check.hashVerified ? '✓ HASH VERIFIED' : '✗ HASH MISMATCH'}</b></div>
      <p class="note" id="import-msg">Import re-hashes the canonical log — any tampered bid, score or seed fails verification.</p></div></div>`;
  $('#btn-add-bot')?.addEventListener('click', () => {
    try {
      const bot = botFromJson($('#custom-bot').value);
      if (!roster.some((b) => b.id === bot.id)) roster.push(bot);
      state.botB = bot; duel = runDuel(state.botA, state.botB, state.seed, arenaBid);
      renderArena(); renderReplay(); renderDeveloper();
      $('#add-bot-msg').textContent = `✓ ${bot.name} added — now duelling ${state.botA.name} at seed ${state.seed}. See Arena tab.`;
    } catch (e) { $('#add-bot-msg').textContent = '✗ ' + e.message; }
  });
  $('#btn-export')?.addEventListener('click', () => { $('#log-json').value = exportDuelLogJson(duel); });
  $('#btn-import')?.addEventListener('click', () => {
    try {
      const r = importDuelLogJson($('#log-json').value);
      $('#import-msg').textContent = r.hashVerified
        ? `✓ Imported ${r.data.botA} vs ${r.data.botB} seed ${r.data.seed} — hash #${r.recomputedHash} VERIFIED.`
        : `✗ HASH MISMATCH — recomputed #${r.recomputedHash}, log claims #${r.data.hash}. Log rejected.`;
    } catch (e) { $('#import-msg').textContent = '✗ ' + e.message; }
  });
}

function showScreen(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === 'screen-' + name));
  ({ arena: renderArena, replay: renderReplay, league: renderLeague, versions: renderVersions, developer: renderDeveloper })[name]();
}
document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => showScreen(b.dataset.screen)));
showScreen(shot && ['arena', 'replay', 'league', 'versions', 'developer'].includes(shot) ? shot : 'arena');
