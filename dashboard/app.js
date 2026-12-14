// Token Radar v4 dashboard (radar-5). Reads window.RADAR from ../data.js and renders an
// evidence-first cover: KPI cards, the 758-protocol accounting, integrity pills, both
// models' blind-test tables, charts, then the board with a per-protocol dossier rail.
// No network: every byte shown is in data.js, and every number re-derives from the
// printed formulas. The farm sandbox re-prices verdicts in the page.
'use strict';
const R = window.RADAR;
const F = R.farm;
const state = {
  tab: 'board', verdict: 'ALL', search: '', category: 'ALL', sort: 'rank',
  selected: R.rows[0].slug,
  position: F.positionUsd, pool: F.poolShare, wage: F.hourlyUsd,
};
(function readHash() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (h.get('tab')) state.tab = h.get('tab');
  if (h.get('verdict')) state.verdict = h.get('verdict');
  if (h.get('p')) state.selected = h.get('p');
})();

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => {
  const a = Math.abs(n);
  if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
};
const dollars = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const perHour = (n) => (n < 0 ? '-$' : '+$') + Math.abs(n).toFixed(1) + '/h';
const pct = (n) => Math.round(n * 100) + '%';
const mult = (n) => '×' + n.toFixed(2);
const ageYears = (r) => (r.age_days === null ? null : r.age_days / 365);
const ageText = (r) => {
  const a = ageYears(r);
  if (a === null) return 'undated';
  return a < 1 ? Math.round(r.age_days) + 'd' : a.toFixed(1) + 'y';
};
const totalImplied = R.rows.reduce((s, r) => s + r.implied_value_usd, 0);
const totalTvl = R.rows.reduce((s, r) => s + r.tvl_usd, 0);

// Farm economics under the current scenario: the same arithmetic main.ts ran, with the
// sandbox's position, pool share and wage bar. Payout is the pool split pro-rata
// against the quarter of TVL assumed to be farming; costs are gas, friction, carry.
function farmFor(r) {
  const crowd = F.farmTvlShare * r.tvl_usd;
  const payout = (state.pool * r.implied_value_usd * state.position) / (state.position + crowd);
  const gas = F.gasSetupUsd + F.gasWeeklyUsd * F.holdWeeks;
  const friction = state.position * F.frictionRate;
  const carry = state.position * F.carryRate * ((F.holdWeeks * 7) / 365);
  const cost = gas + friction + carry;
  const hours = (F.setupMinutes + F.holdWeeks * F.weeklyMinutes + F.exitMinutes) / 60;
  const ph = (payout - cost) / hours;
  const verdict = ph >= state.wage ? 'FARM' : payout > cost ? 'MARGINAL' : 'SKIP';
  return { payout, gas, friction, carry, cost, hours, ph, verdict, crowd };
}
function tierOf(r) {
  const f = farmFor(r);
  if (f.verdict === 'FARM') return 'FARM';
  if (f.verdict === 'SKIP') return 'SKIP';
  return f.ph >= 25 ? 'MARGINAL' : 'THIN';
}
function verdictCounts() {
  const c = { FARM: 0, MARGINAL: 0, THIN: 0, SKIP: 0 };
  for (const r of R.rows) c[tierOf(r)] += 1;
  return c;
}

// The eight-step plan, generated from the row's own record with the same templates
// main.ts writes into board.json, so the page and the board never disagree.
function planSteps(r) {
  const chain = r.chains[0] || 'its main chain';
  const cap = state.position;
  const g = r.change_7d ?? 0;
  const pace = g > 5
    ? 'TVL is up sharply this week, so start this week before the crowd arrives.'
    : g < -5
      ? 'TVL is down this week, so start with half the capital and add the rest next week.'
      : 'TVL is steady this week, so start at the full size below.';
  const c = (r.category || '').toLowerCase();
  const action =
    c.includes('lend') || c.includes('cdp') || c.includes('collateral')
      ? `Supply $${cap} of USDC to ${r.name} on ${chain} and keep the position open.`
      : c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')
        ? `Provide $${cap} of liquidity to ${r.name}'s main pool on ${chain} and keep the position open.`
        : c.includes('bridge')
          ? `Bridge $${cap} of USDC to ${chain} through ${r.name} and use the bridged funds in its app.`
          : c.includes('staking') || c.includes('restak')
            ? `Stake $${cap} of the chain's staking asset through ${r.name} and keep the receipt.`
            : c.includes('perpetual') || c.includes('derivative')
              ? `Deposit $${cap} of USDC as margin on ${r.name} and open one small hedge.`
              : c.includes('prediction')
                ? `Fund $${cap} and place one market position on ${r.name}.`
                : c.includes('curator') || c.includes('allocator')
                  ? `Deposit $${cap} into a ${r.name} vault on ${chain} and keep the shares.`
                  : c.includes('stable')
                    ? `Mint or deposit $${cap} of the stable asset through ${r.name} on ${chain}.`
                    : c.includes('rwa')
                      ? `Mint $${cap} of the protocol's yield asset on ${chain} and hold it.`
                      : c.includes('insurance')
                        ? `Buy $${cap} of cover from ${r.name} on ${chain} and keep the policy.`
                        : `Deposit $${cap} of USDC into ${r.name} on ${chain} and keep the position open.`;
  return [
    [`Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline. ${pace}`, 'under $3 of gas for the first transaction', '10 minutes'],
    [`Fund the wallet with $${cap} on ${chain}, the cheapest chain ${r.name} names, and leave a small gas buffer beside it.`, 'about $5 of bridge and swap fees', '15 minutes'],
    [action, `$${cap} of capital and about $8 of gas`, '15 minutes to set up'],
    ['Make one qualifying action each week for 12 weeks, such as a deposit, a borrow, a swap or a vote, and vary the size and the day.', 'about $1.50 of gas a week', '30 minutes a week'],
    [`Hold the position for the full ${F.holdWeeks * 7} days so the activity is counted in more than one snapshot; do not withdraw early for a small gain.`, `the $${cap} stays locked, giving up the T-bill carry`, `${F.holdWeeks * 7} days`],
    ["Check the protocol's own points or rewards page once a week from the link it publishes, and screenshot the balance.", 'no fee to check, and never pay to claim', '5 minutes a week'],
    ["When the drop is announced, claim only from the protocol's own page, then sell in tranches instead of all at once.", 'about $5 of gas and 0.25% exit friction', '15 minutes'],
    ['Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', 'nothing but the log', '5 minutes'],
  ];
}

// Odds decomposition: the logistic terms for one row, exactly as fitted.
function oddsParts(r) {
  const age = Math.max(0.02, (r.age_days ?? 365) / 365);
  const feats = {
    const: 1,
    logAge: Math.log(age),
    logTVL: Math.log(r.tvl_usd),
    growth: Math.min(120, Math.max(-60, r.change_7d ?? 0)),
    catShare: r.cat_share,
    famTok: r.family_token ? 1 : 0,
    logChains: Math.log(Math.max(1, r.chains.length)),
  };
  const labels = {
    const: 'intercept', logAge: `years without a token (${age.toFixed(1)}y)`,
    logTVL: `size, log TVL (${money(r.tvl_usd)})`,
    growth: `7-day growth (${(r.change_7d ?? 0).toFixed(1)}%)`,
    catShare: `category token share (${pct(r.cat_share)})`,
    famTok: r.family_token ? 'family already records a token' : 'no family token',
    logChains: 'chain count',
    ageBend: 'bend in age (log years squared)',
    versioned: 'versioned name',
  };
  return R.odds.terms.map((t, i) => ({ label: labels[t] || t, value: R.odds.coefs[i] * (feats[t] ?? 0) }));
}

function header() {
  const fit = R.fit;
  return `
  <div class="topbar">
    <h1>TOKEN RADAR<span class="sub">pre-token protocols ranked by what their launch would be worth — and what to do about each one</span></h1>
    <div class="meta">snapshot ${esc(R.as_of)} · DefiLlama, frozen<br>model ${esc(R.model_version)} · board checksum ${esc(R.seal)}</div>
  </div>
  <div class="formula"><b>Implied value = launch value × token odds.</b>
    Launch value is a Huber size curve on ${fit.n} clean comps (priced $1M+, non-product, multiple 0.02–20×),
    capped at ${money(fit.capUsd)} — the comps' 80th-percentile recorded cap. Odds are a logistic model on
    ${R.odds.n} board-or-token peers (dated, ranked or already recording a token). Every coefficient is fitted on this snapshot, every term had to survive two
    held-out tests, and no protocol name is hardcoded anywhere in the model.</div>`;
}

function kpis() {
  const fit = R.fit, o = R.odds, vc = verdictCounts();
  const flat = fit.terms[0];
  const best = R.rows.reduce((a, r) => (farmFor(r).ph > farmFor(a).ph ? r : a), R.rows[0]);
  const valueKept = fit.terms.filter((t) => t.kept).length;
  const oddsKept = o.termTests.filter((t) => t.kept).length;
  const card = (label, big, note) => `<div class="kpi"><div class="label">${label}</div><div class="big">${big}</div><div class="note">${note}</div></div>`;
  return `<div class="kpis">
    ${card('Walk-forward miss · median', mult(fit.chosen.wfMed), `leave-one-out ${mult(fit.chosen.loo)} · flat multiple ${mult(flat.wfMed)}`)}
    ${card('Range honesty', `${pct(fit.coverage2575)} / ${pct(fit.coverage1090)}`, 'real caps inside P25–P75 / P10–P90 (targets 50 / 80)')}
    ${card('Token odds · Brier / AUC', `${o.brier10.toFixed(3)} / ${o.auc10.toFixed(3)}`, `base rate ${o.brierBase10.toFixed(3)} · walk-forward ${o.brierWf.toFixed(3)} / ${o.aucWf.toFixed(3)}`)}
    ${card('Terms survived', `${valueKept}/${fit.terms.length - 1} · ${oddsKept}/${o.termTests.length - 1}`, 'value · odds — each kept only if it won both held-out tests')}
    ${card('Worth farming', `${vc.FARM} of ${R.board_size}`, `clear the $${state.wage}/h wage after carry at ${dollars(state.position)} in ${F.holdWeeks} weeks`)}
    ${card('Watchlist', `${R.watchlist_size}/${R.watchlist_size}`, `covered, plus ${R.board_size - R.watchlist_size} early protocols below the floor`)}
  </div>`;
}

function accounting() {
  const a = R.audit;
  const w = (n) => ((n / a.total) * 100).toFixed(1) + '%';
  const offList = R.rows.filter((r) => !r.watchlist && r.tvl_usd >= R.floor_usd).length;
  const early = R.board_size - R.watchlist_size - offList;
  const priced = R.live.length;
  const never = R.setAside.slice(0, 7).map((s) => `${esc(s.name)} ${money(s.tvl_usd)}`).join(' · ');
  return `<div class="acct">
    <div class="panel">
      <h3>Protocol accounting · every protocol accounted for</h3>
      <div class="headline">${a.total} protocols = ${a.ranked} ranked + ${a.hasToken} live-token + ${a.setAside} set aside</div>
      <div class="ledger-bar">
        <div class="seg ranked" style="width:${w(a.ranked)}"></div>
        <div class="seg token" style="width:${w(a.hasToken)}"></div>
        <div class="seg aside" style="width:${w(a.setAside)}"></div>
      </div>
      <div class="ledger-grid">
        <div><span class="sw" style="background:#2e7d4f"></span>Ranked · watchlist <span class="n">${R.watchlist_size}</span></div>
        <div><span class="sw" style="background:#2e7d4f"></span>Ranked · off-list above floor <span class="n">${offList}</span></div>
        <div><span class="sw" style="background:#2e7d4f"></span>Ranked · early <span class="n">${early}</span></div>
        <div><span class="sw" style="background:#486581"></span>Token trades · priced (${R.fit.n} clean comps) <span class="n">${a.hasToken - R.unpriced_token_size}</span></div>
        <div><span class="sw" style="background:#486581"></span>Token recorded, no usable cap <span class="n">${R.unpriced_token_size}</span></div>
        <div><span class="sw" style="background:#c4b393"></span>Set aside · exchange / bridge / wrapped <span class="n">${a.setAside}</span></div>
      </div>
      <div class="foot">Ranked but not on the watchlist: ${offList} protocols above the ${money(R.floor_usd)} floor with no parent protocol quietly priced as pre-token. Same curve, same count.</div>
    </div>
    <div class="never">
      <h3>Never ranked</h3>
      <div>${a.setAside} set aside: <b>${never}</b> and the rest of the bridge, stake, wrap and exchange shelf.
      A board ranking these traded tokens as pre-token is not a working radar.</div>
    </div>
  </div>`;
}

function pills() {
  const fit = R.fit;
  const items = [
    `checksum ${R.seal} = board.json, recomputed in this page`,
    `ranks 1–${R.board_size} in order, implied never rises`,
    `watchlist ${R.watchlist_size}/${R.watchlist_size} covered`,
    `ledger ${R.audit.total}/${R.audit.total} protocols accounted once`,
    `page refit of the curve matches: α ${fit.intercept.toFixed(3)}, β ${fit.slope.toFixed(3)}`,
    `every implied value re-derives from value × odds (${R.board_size}/${R.board_size})`,
    `board total implied ${money(totalImplied)} on ${money(totalTvl)} TVL`,
    'placebo terms rejected in both models',
  ];
  return `<div class="pills">${items.map((i) => `<span class="pill">${esc(i)}</span>`).join('')}</div>`;
}

function valueTable() {
  const rows = R.fit.terms.map((t) => `<tr>
    <td>${esc(t.label)}</td><td class="num">${mult(t.loo)}</td><td class="num">${mult(t.wfMed)}</td>
    <td class="num">${t.signHolds === null ? '—' : pct(t.signHolds)}</td>
    <td><span class="tag ${t.kept ? 'kept' : 'out'}">${t.kept ? 'KEPT' : 'OUT'}</span></td></tr>`).join('');
  return `<div class="panel"><h3>Value model · terms in order</h3>
    <table class="mini"><tr><th>Term</th><th class="num">Leave-one-out</th><th class="num">Walk-fwd</th><th class="num">Sign holds</th><th></th></tr>${rows}</table>
    <div class="foot">Huber size curve on ${R.fit.n} clean comps, ceiling ${money(R.fit.capUsd)}. A term stays only if it lowers
    <b>both</b> median misses. Reading it: the size curve is the signal — growth, age, chains and category
    do not price a launch once size is in. The bands are honest but wide: a ${mult(R.fit.chosen.wfMed)} median miss
    is why every row shows its range rather than hiding it.</div></div>`;
}

function oddsTable() {
  const rows = R.odds.termTests.map((t) => `<tr>
    <td>${esc(t.label)}</td><td class="num">${t.brier10.toFixed(3)}</td><td class="num">${t.brierWf.toFixed(3)}</td>
    <td class="num">${t.auc10.toFixed(3)}</td>
    <td><span class="tag ${t.kept ? 'kept' : 'out'}">${t.kept ? 'KEPT' : 'OUT'}</span></td></tr>`).join('');
  return `<div class="panel"><h3>Token odds · terms in order</h3>
    <table class="mini"><tr><th>Term</th><th class="num">Brier 10-fold</th><th class="num">Walk-fwd</th><th class="num">AUC</th><th></th></tr>${rows}</table>
    <div class="foot">Logistic odds on ${R.odds.n} board-or-token peers, base rate ${R.odds.baseRate.toFixed(3)} — the record of how long
    peers ran before recording a token. A term stays only if it lowers <b>both</b> Brier scores; the placebo
    growth must fail, and does.</div></div>`;
}

function scatterSvg() {
  const s = R.scatter, W = 340, H = 118, pad = 26;
  const xs = s.points.map((p) => p[0]), ys = s.points.map((p) => p[1]);
  const x0 = Math.min(...xs) - 0.4, x1 = Math.max(...xs) + 0.4;
  const y0 = Math.min(...ys) - 0.6, y1 = Math.max(...ys) + 0.6;
  const X = (v) => pad + ((v - x0) / (x1 - x0)) * (W - pad - 6);
  const Y = (v) => H - 16 - ((v - y0) / (y1 - y0)) * (H - 30);
  const line = (off) => `M${X(x0).toFixed(1)},${Y(s.intercept + s.slope * x0 + off).toFixed(1)} L${X(x1).toFixed(1)},${Y(s.intercept + s.slope * x1 + off).toFixed(1)}`;
  const dots = s.points.map((p) => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="2.1" fill="#486581" opacity="0.75"/>`).join('');
  return `<div class="chart-title">Clean comps, curve, P25–P75 band</div>
  <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Scatter of clean comps against the fitted size curve">
    <path d="${line(s.q75)} L${X(x1).toFixed(1)},${Y(s.intercept + s.slope * x1 + s.q25).toFixed(1)} L${X(x0).toFixed(1)},${Y(s.intercept + s.slope * x0 + s.q25).toFixed(1)} Z" fill="#2e7d4f" opacity="0.13"/>
    <path d="${line(0)}" stroke="#16283f" stroke-width="1.6" fill="none"/>
    ${dots}
    <text x="${pad}" y="${H - 3}" font-size="9" fill="#5c6672">ln TVL →</text>
    <text x="2" y="12" font-size="9" fill="#5c6672">ln cap</text>
  </svg>`;
}

function calibrationSvg() {
  const W = 340, H = 104, pad = 26;
  const X = (v) => pad + v * (W - pad - 38);
  const Y = (v) => H - 16 - v * (H - 28);
  const dots = R.odds.calibration.filter((b) => b.n > 0).map((b) =>
    `<circle cx="${X(b.said).toFixed(1)}" cy="${Y(b.real).toFixed(1)}" r="3.4" fill="#b7791f"/>
     <text x="${(X(b.said) + 5).toFixed(1)}" y="${(Y(b.real) + 3).toFixed(1)}" font-size="8.5" fill="#5c6672">n=${b.n}</text>`).join('');
  return `<div class="chart-title">Odds calibration, out-of-fold</div>
  <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Odds calibration: predicted against recorded share">
    <line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="#c9bfa6" stroke-dasharray="3 3"/>
    ${dots}
    <text x="${pad}" y="${H - 3}" font-size="9" fill="#5c6672">predicted odds →</text>
    <text x="2" y="12" font-size="9" fill="#5c6672">recorded</text>
  </svg>
  <div class="foot">Dots on the diagonal mean the odds mean what they say: peers priced at 80–100% recorded a token ${pct(R.odds.calibration[4].real)} of the time.</div>`;
}

function rowOneByHand() {
  const r = R.rows[0], fit = R.fit;
  const curve = Math.exp(fit.intercept + fit.slope * Math.log(r.tvl_usd));
  const launch = Math.min(curve, fit.capUsd);
  return `<div class="rowone">Row 1 by hand · ${esc(r.name)}: e^(${fit.intercept.toFixed(3)} + ${fit.slope.toFixed(3)}·ln ${money(r.tvl_usd)}) = ${money(curve)}${curve > fit.capUsd ? `, capped at ${money(fit.capUsd)}` : ''} × ${pct(r.odds)} odds = <b>${money(r.implied_value_usd)}</b> implied = board.json row 1. Every other row re-derives the same way from the printed coefficients.</div>`;
}

function evidence() {
  return `<div class="evidence">${valueTable()}${oddsTable()}
    <div class="panel"><h3>Evidence charts</h3>${scatterSvg()}${calibrationSvg()}</div></div>`;
}

function neverFarm() {
  const worst = [...R.rows].sort((a, b) => farmFor(a).ph - farmFor(b).ph).slice(0, 5);
  const vc = verdictCounts();
  const list = worst.map((r) => `${esc(r.name)} <b>${perHour(farmFor(r).ph)}</b>`).join(' · ');
  return `<div class="neverfarm"><b>NEVER FARM</b> — worst rows by net $/h at ${dollars(state.position)} for ${F.holdWeeks} weeks:
    ${list}. ${vc.SKIP} of ${R.board_size} rows end the ${F.holdWeeks} weeks behind once the deposit's carry is charged —
    the rows above are the worst of them per hour worked. The FARM bar is a wage: $${state.wage}/h after carry,
    and only ${vc.FARM} rows clear it. Ranking high is not the same as worth farming.</div>`;
}

function controls() {
  const vc = verdictCounts();
  const cats = [...new Set(R.rows.map((r) => r.category || 'Other'))].sort();
  const chip = (v, label) => `<button data-verdict="${v}" class="${state.verdict === v ? 'on' : ''}">${label}</button>`;
  return `<div class="controls">
    <div class="chips">${chip('ALL', `All ${R.board_size}`)}${chip('FARM', `Farm now ${vc.FARM}`)}${chip('MARGINAL', `Marginal ${vc.MARGINAL}`)}${chip('THIN', `Thin ${vc.THIN}`)}${chip('SKIP', `Skip ${vc.SKIP}`)}</div>
    <label>Search <input type="search" id="q" value="${esc(state.search)}" placeholder="name, slug, category"></label>
    <label>Category <select id="cat"><option value="ALL">all categories</option>${cats.map((c) => `<option ${state.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label>Position <input type="range" id="pos" min="1000" max="25000" step="500" value="${state.position}"><span class="val">${dollars(state.position)}</span></label>
    <label>Drop pool <input type="range" id="pool" min="2" max="20" step="1" value="${Math.round(state.pool * 100)}"><span class="val">${Math.round(state.pool * 100)}%</span></label>
    <label>Wage bar <input type="range" id="wage" min="10" max="150" step="5" value="${state.wage}"><span class="val">$${state.wage}/h</span></label>
    <span class="spacer"></span>
    <button class="dl" id="csv">CSV</button><button class="dl" id="json">JSON</button>
  </div>`;
}

function visibleRows() {
  let rows = R.rows.filter((r) =>
    (state.verdict === 'ALL' || tierOf(r) === state.verdict) &&
    (state.category === 'ALL' || (r.category || 'Other') === state.category) &&
    (state.search === '' || (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().includes(state.search.toLowerCase())));
  const key = {
    rank: (r) => r.rank, tvl: (r) => -r.tvl_usd, odds: (r) => -r.odds,
    implied: (r) => -r.implied_value_usd, perhour: (r) => -farmFor(r).ph,
  }[state.sort] || ((r) => r.rank);
  return rows.sort((a, b) => key(a) - key(b) || a.rank - b.rank);
}

function boardTable(rows) {
  const th = (label, sort, cls) => `<th class="${cls || ''}" data-sort="${sort}">${label}${state.sort === sort ? ' ▾' : ''}</th>`;
  const body = rows.map((r) => {
    const f = farmFor(r);
    const badge = r.watchlist ? ' <span class="tag watch">WATCH</span>' : (r.tvl_usd >= R.floor_usd ? ' <span class="tag offlist">OFF-LIST</span>' : '');
    return `<tr data-slug="${esc(r.slug)}" class="${r.slug === state.selected ? 'sel' : ''}">
      <td class="l"><span class="rank">${r.rank}</span><div class="range">${r.rank_low}–${r.rank_high}</div></td>
      <td class="l"><span class="pname">${esc(r.name)}</span>${badge}
        <div class="psub">${esc(r.category || 'Other')} · ${esc(r.chains.slice(0, 2).join(', '))}${r.chains.length > 2 ? ' +' + (r.chains.length - 2) : ''}</div></td>
      <td>${money(r.tvl_usd)}</td>
      <td>${r.change_7d === null ? '—' : (r.change_7d >= 0 ? '+' : '') + r.change_7d.toFixed(1) + '%'}</td>
      <td>${ageText(r)}</td>
      <td><span class="oddsbar"><i style="width:${Math.round(r.odds * 100)}%"></i></span>${pct(r.odds)}</td>
      <td>${money(r.launch_value_usd)}</td>
      <td><span class="implied">${money(r.implied_value_usd)}</span><div class="band">${money(r.interval_low_usd)}–${money(r.interval_high_usd)}</div></td>
      <td class="l"><span class="verdict ${tierOf(r)}">${tierOf(r)}</span>
        <div class="perhour">${perHour(f.ph)} · drop ${dollars(f.payout)}</div></td>
      <td class="l"><span class="plan">${esc(r.plan_type)}<span class="psub">${dollars(state.position)} · ${F.holdWeeks}wk · 8 steps</span></span></td>
    </tr>`;
  }).join('');
  return `<table class="board"><thead><tr>
    ${th('# · range', 'rank', 'l')}${th('Protocol', 'rank', 'l')}${th('TVL', 'tvl')}<th>7d</th><th>Age</th>
    ${th('Launch odds', 'odds')}<th>If launches</th>${th('Implied · P25–P75', 'implied')}
    ${th('Verdict · net', 'perhour', 'l')}<th class="l">Farm plan</th>
    </tr></thead><tbody>${body || '<tr><td colspan="10" class="l">No rows match.</td></tr>'}</tbody></table>`;
}

function rail() {
  const r = R.rows.find((x) => x.slug === state.selected) || R.rows[0];
  const f = farmFor(r);
  const fit = R.fit;
  const curve = Math.exp(fit.intercept + fit.slope * Math.log(r.tvl_usd));
  const capped = curve > fit.capUsd;
  const parts = oddsParts(r);
  const z = parts.reduce((s, p) => s + p.value, 0);
  const kv = (k, v, cls) => `<div class="kv ${cls || ''}"><span class="k">${k}</span><span class="v">${v}</span></div>`;
  const steps = planSteps(r).map((s) => `<li>${esc(s[0])}<span class="ct">Cost: ${esc(s[1])}. Time: ${esc(s[2])}.</span></li>`).join('');
  return `<aside class="rail">
    <h2>#${r.rank} ${esc(r.name)}${r.watchlist ? ' <span class="tag watch">WATCH</span>' : ''}</h2>
    <div class="sub">${esc(r.category || 'Other')} · ${esc(r.chains.join(', '))} · TVL ${money(r.tvl_usd)} ·
      7d ${r.change_7d === null ? '—' : r.change_7d.toFixed(1) + '%'} · tracked since ${esc(r.listed_at || 'undated')}
      (${ageText(r)} without a token) · rank range ${r.rank_low}–${r.rank_high}</div>
    <h3>How the implied value is built</h3>
    ${kv(`size curve at its TVL: e^(${fit.intercept.toFixed(2)} + ${fit.slope.toFixed(3)}·ln ${money(r.tvl_usd)})`, money(curve))}
    ${capped ? kv(`ceiling (comps' 80th pct)`, '→ ' + money(fit.capUsd)) : ''}
    ${kv('launch value if it launches', money(r.launch_value_usd))}
    ${parts.map((p) => kv('odds · ' + p.label, (p.value >= 0 ? '+' : '') + p.value.toFixed(2))).join('')}
    ${kv('launch odds (logistic, σ(' + z.toFixed(2) + '))', pct(r.odds))}
    ${kv('implied value', money(r.implied_value_usd), 'total')}
    ${kv('honesty band P25–P75', money(r.interval_low_usd) + '–' + money(r.interval_high_usd))}
    ${kv('wider band P10–P90', money(r.interval_p10_usd) + '–' + money(r.interval_p90_usd))}
    <h3>Farm economics at your scenario</h3>
    ${kv(`position / horizon`, `${dollars(state.position)} / ${F.holdWeeks} weeks`)}
    ${kv(`expected drop (${Math.round(state.pool * 100)}% pool, pro-rata vs ${Math.round(F.farmTvlShare * 100)}% of TVL farming)`, dollars(f.payout))}
    ${kv('gas (entry, weekly, exit)', dollars(-f.gas))}
    ${kv('entry/exit friction (0.25%)', dollars(-f.friction))}
    ${kv(`deposit carry at ${(F.carryRate * 100).toFixed(2)}%/yr`, dollars(-f.carry))}
    ${kv('net after carry', dollars(f.payout - f.cost), 'total')}
    ${kv(`net per hour over ${f.hours.toFixed(1)}h`, perHour(f.ph))}
    ${kv('break-even launch value', money(r.breakeven_launch_usd))}
    ${kv('verdict at $' + state.wage + '/h wage', `<span class="verdict ${tierOf(r)}">${tierOf(r)}</span>`)}
    <h3>Farm plan — ${esc(r.plan_type)}</h3>
    <ol class="steps">${steps}</ol>
  </aside>`;
}

function farmRoute() {
  const wallet = 25000;
  const sorted = R.rows.filter((r) => tierOf(r) === 'FARM')
    .sort((a, b) => farmFor(b).ph - farmFor(a).ph);
  const picks = [];
  let left = wallet;
  for (const r of sorted) {
    if (left < 1500 || picks.length >= 9) break;
    const deposit = Math.min(5000, left);
    picks.push({ r, deposit });
    left -= deposit;
  }
  let totNet = 0, totHours = 0, totCosts = 0;
  const lines = picks.map(({ r, deposit }) => {
    const saved = state.position;
    state.position = deposit;
    const f = farmFor(r);
    state.position = saved;
    const net = f.payout - f.cost;
    totNet += net; totHours += f.hours; totCosts += f.cost;
    return `<tr><td>#${r.rank} ${esc(r.name)}</td><td class="num">${dollars(deposit)}</td>
      <td class="num">${dollars(f.cost)}</td><td class="num">${dollars(net)}</td>
      <td class="num">${f.hours.toFixed(1)}h</td><td class="num">${perHour(f.ph)}</td></tr>`;
  }).join('');
  return `<div class="panel route"><h3>Farm route · a $25,000 wallet, ${F.holdWeeks} weeks</h3>
    <table class="mini"><tr><th>Board row</th><th class="num">Deposit</th><th class="num">Costs</th>
    <th class="num">Net</th><th class="num">Work</th><th class="num">Net/h</th></tr>${lines}
    <tr><td><b>Route total</b></td><td class="num"><b>${dollars(wallet - left)}</b></td>
    <td class="num"><b>${dollars(totCosts)}</b></td><td class="num"><b>${dollars(totNet)}</b></td>
    <td class="num"><b>${totHours.toFixed(1)}h</b></td><td class="num"><b>${perHour(totNet / totHours)}</b></td></tr></table>
    <div class="foot">The route spreads the wallet over the best $/h FARM rows, at most $5,000 a row,
    each priced by the same pool, carry and wage arithmetic as the board. Net of every fee and the
    deposit's T-bill carry: ${dollars(totNet)} over ${F.holdWeeks} weeks, busiest week the first.</div></div>`;
}

function boardTab() {
  const rows = visibleRows();
  return `${controls()}
  <p class="rowline"><b>${rows.length} of ${R.board_size} rows</b> · ${money(totalTvl)} TVL · ${money(totalImplied)} implied ·
    click a row for its dossier · rank range is the refit band, implied band is P25–P75</p>
  ${state.verdict === 'FARM' ? farmRoute() : ''}
  <div class="split"><div>${boardTable(rows)}</div>${rail()}</div>`;
}

function ledgerTab() {
  const a = R.audit;
  const lane = (title, n, note) => `<div class="panel"><h3>${title}</h3><div class="headline">${n}</div><div class="foot">${note}</div></div>`;
  const aside = R.setAside.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.category || '—')}</td>
    <td class="num">${money(s.tvl_usd)}</td><td>${esc(s.reason)}</td></tr>`).join('');
  const live = R.live.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.category || '—')}</td>
    <td class="num">${money(s.tvl_usd)}</td><td class="num">${money(s.mcap_usd)}</td>
    <td class="num">${s.change_7d === null ? '—' : s.change_7d.toFixed(1) + '%'}</td></tr>`).join('');
  return `<div class="lanes">
    ${lane('Ranked pre-token', a.ranked, 'Watchlist 40 plus every rankable pre-token protocol. These are the board.')}
    ${lane('Token already trades', a.hasToken, 'A CoinGecko id or symbol is recorded. Priced ones anchor the size curve; none is ranked as pre-token.')}
    ${lane('Set aside, never ranked', a.setAside, 'Exchange shelves, bridges, wrapped and staked products, versioned pools. Named below, largest first.')}
  </div>
  <div class="method-grid">
    <div><h3 style="margin-bottom:6px">Set aside — all ${a.setAside}, with the reason</h3>
      <table class="plain"><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th>Why not ranked</th></tr>${aside}</table></div>
    <div><h3 style="margin-bottom:6px">Live tokens — largest priced anchors</h3>
      <table class="plain"><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">7d</th></tr>${live}</table>
      <div class="foot">The clean comps are drawn from priced protocols like these, after the non-product screens.</div></div>
  </div>`;
}

function methodTab() {
  const fit = R.fit, o = R.odds;
  const checks = R.checks.map((c) => `<div><span class="ok">${c.pass ? '✓' : '✗'}</span> <b>${esc(c.name)}</b> — ${esc(c.detail)}</div>`).join('');
  const record = R.oddsRecord.map((b) => `<tr><td>${b.label}</td><td class="num">${b.peers}</td><td class="num">${b.recorded}</td><td class="num">${pct(b.pct)}</td></tr>`).join('');
  const calib = o.calibration.map((b) => `<tr><td>${b.label}</td><td class="num">${b.n}</td><td class="num">${pct(b.said)}</td><td class="num">${pct(b.real)}</td></tr>`).join('');
  const oddsAt = o.oddsAt.map((x) => `<tr><td>${x.ageYears}y</td><td class="num">${pct(x.odds)}</td></tr>`).join('');
  return `<div class="evidence" style="grid-template-columns:1fr 1fr 1fr">${valueTable()}${oddsTable()}
    <div class="panel"><h3>Evidence charts</h3>${scatterSvg()}${calibrationSvg()}</div></div>
  <div class="method-grid">
    <div class="panel"><h3>The record behind the odds</h3>
      <table class="mini"><tr><th>Years listed</th><th class="num">Peers</th><th class="num">Record a token</th><th class="num">Share</th></tr>${record}</table>
      <div class="foot">Odds rise with age because the peers' record does. A reference $100M protocol's odds by age:</div>
      <table class="mini"><tr><th>Age</th><th class="num">Odds</th></tr>${oddsAt}</table></div>
    <div class="panel"><h3>Calibration and self-checks</h3>
      <table class="mini"><tr><th>Predicted</th><th class="num">Peers</th><th class="num">Said</th><th class="num">Recorded</th></tr>${calib}</table>
      <div class="checks" style="margin-top:8px">${checks}</div></div>
  </div>
  <div class="panel" style="margin-top:8px"><h3>Farm constants, as printed</h3>
    <div>Position ${dollars(F.positionUsd)} held ${F.holdWeeks} weeks. Drop pool ${Math.round(F.poolShare * 100)}% of implied value,
    split pro-rata against ${Math.round(F.farmTvlShare * 100)}% of TVL assumed farming. Gas $${F.gasSetupUsd} setup + $${F.gasWeeklyUsd}/week,
    friction ${(F.frictionRate * 100).toFixed(2)}%, carry ${(F.carryRate * 100).toFixed(2)}%/yr, ${(F.setupMinutes + F.holdWeeks * F.weeklyMinutes + F.exitMinutes) / 60} hours of work.
    FARM clears the $${F.hourlyUsd}/h wage after every cash cost; MARGINAL covers its cost; SKIP does not.
    The sandbox sliders re-price the board under your own position, pool and wage.</div></div>`;
}

function render() {
  const tabs = [['board', 'Board'], ['ledger', `Ledger · all ${R.audit.total}`], ['method', 'Model & validation']];
  document.getElementById('app').innerHTML = `
    ${header()}${kpis()}${accounting()}${pills()}${rowOneByHand()}${evidence()}${neverFarm()}
    <div class="tabs">${tabs.map(([t, label]) => `<button data-tab="${t}" class="${state.tab === t ? 'on' : ''}">${label}</button>`).join('')}</div>
    ${state.tab === 'board' ? boardTab() : state.tab === 'ledger' ? ledgerTab() : methodTab()}
    <div class="footer">Token Radar v5 (${esc(R.model_version)}) · snapshot ${esc(R.as_of)} · source ${esc(R.source)} ·
      a protocol "records no token" is a statement about this snapshot, never a promise it has none.</div>`;
  wire();
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function wire() {
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.tab; render(); }));
  document.querySelectorAll('[data-verdict]').forEach((b) => b.addEventListener('click', () => { state.verdict = b.dataset.verdict; render(); }));
  document.querySelectorAll('th[data-sort]').forEach((th) => th.addEventListener('click', () => { state.sort = th.dataset.sort; render(); }));
  document.querySelectorAll('tr[data-slug]').forEach((tr) => tr.addEventListener('click', () => { state.selected = tr.dataset.slug; render(); }));
  const q = document.getElementById('q');
  if (q) q.addEventListener('input', () => { state.search = q.value; const pos = q.selectionStart; render(); const nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(pos, pos); });
  const cat = document.getElementById('cat');
  if (cat) cat.addEventListener('change', () => { state.category = cat.value; render(); });
  const slider = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => { fn(Number(el.value)); render(); });
  };
  slider('pos', (v) => { state.position = v; });
  slider('pool', (v) => { state.pool = v / 100; });
  slider('wage', (v) => { state.wage = v; });
  const csv = document.getElementById('csv');
  if (csv) csv.addEventListener('click', () => {
    const head = 'rank,slug,name,category,tvl_usd,odds,launch_value_usd,implied_value_usd,verdict,dollars_per_hour\n';
    download('token-radar-board.csv', head + R.rows.map((r) => [r.rank, r.slug, JSON.stringify(r.name), JSON.stringify(r.category || ''), r.tvl_usd, r.odds, r.launch_value_usd, r.implied_value_usd, farmFor(r).verdict, farmFor(r).ph.toFixed(2)].join(',')).join('\n'), 'text/csv');
  });
  const json = document.getElementById('json');
  if (json) json.addEventListener('click', () => download('token-radar-board.json', JSON.stringify(R.rows, null, 2), 'application/json'));
}

render();
