/* StockVision — Premium Indian Stock Market Intelligence SPA */
(() => {
  'use strict';

  const PAGE_META = {
    overview:    { title: 'Market Overview',      sub: 'Consolidated equity analytics across BSE & NSE cash markets' },
    exchanges:   { title: 'Exchange Analytics',   sub: 'Head-to-head comparison of BSE and NSE liquidity, growth & market share' },
    historical:  { title: 'Historical Analysis',  sub: '12-year trading cycles, seasonality heatmaps, return distributions & peak sessions' },
    instruments: { title: 'Instrument Insights',  sub: 'Breakdown across instrument classes, trading series & market segments' },
    screener:    { title: 'Opportunity Screener', sub: 'AI Stock Research & Multi-Horizon Opportunity Screener (1D / 5D / 20D / 60D / 120D · Not financial advice)' },
    predictions: { title: 'AI Stock Predictions', sub: 'Real model-generated next-session estimates from stockvision_predictions.csv (Not live / not guaranteed)' },
    modelperf:   { title: 'Model Performance',    sub: 'Chronological evaluation metrics & feature schema from HistGradientBoostingRegressor' },
    explorer:    { title: 'Security Explorer',    sub: 'Search & chart OHLCV history across all 25,721 unique BSE & NSE securities' },
    quality:     { title: 'Data Quality',         sub: 'Schema lineage, completeness audit, OHLC anomalies & forensic date verification' },
    insights:    { title: 'Market Insights',      sub: 'Automated quantitative findings derived directly from 17.33M historical records' },
    outlook:     { title: 'Market Outlook',       sub: 'Statistical 2027–2029 scenario forecasts, seasonal bands & walk-forward backtests' },
  };

  const ICONS = {
    db:       `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>`,
    bse:      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 9h1m4 0h1m-6 4h1m4 0h1"/></svg>`,
    nse:      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>`,
    layers:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
    rupee:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M6 3h12"/><path d="M6 8h12"/><path d="m6 13 8.5 8"/><path d="M6 13h3a4 4 0 0 0 0-8"/></svg>`,
    vol:      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><line x1="6" y1="20" x2="6" y2="14"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="18" y1="20" x2="18" y2="10"/></svg>`,
    cal:      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    shield:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    check:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
  };

  const state = {
    data: null,
    activePage: 'overview',
    rendered: {},
    ovRange: 'ALL',
    ovEx: 'ALL',
    ovMA: true,
    ovMoverTab: 'active',
    hmMode: 'return',
    wlQuery: '',
    wlEx: 'ALL',
    wlIt: 'ALL',
    wlSort: 'turn',
    wlOffset: 0,
    wlLimit: 30,
    selectedSecId: null,
    secHistoryCache: {},
    secRange: '1Y',
    secEx: 'ALL',
    secChartType: 'candle',
    secSma: { sma20: true, sma50: true, sma200: false },
    anomFilterEx: 'ALL',
    anomFilterReason: 'ALL',
    anomQuery: '',
    outlookData: null,
    outlookMetric: 'turnoverAll',
    secFcDays: 252,
    secFcLookback: 756,
    mlMetrics: null,
    mlPreds: null,
    analyticsSummary: null,
    predQ: '',
    predEx: 'ALL',
    predStatus: 'FRESH',
    predHighVol: false,
    predSort: 'predicted_return_pct',
    predDir: 'desc',
    scrQ: '',
    scrEx: 'ALL',
    scrCls: 'ALL',
    scrSort: 'score',
    scrDir: 'desc',
    scrModels: null,
    secMetaCache: {},
  };

  // Helpers
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const fmtInt = n => Math.round(n || 0).toLocaleString('en-IN');
  const fmtShort = n => {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return String(Math.round(n));
  };
  const fmtINR = rupees => {
    const cr = (rupees || 0) / 1e7;
    if (cr >= 1e5) return '₹ ' + (cr / 1e5).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + 'L Cr';
    if (cr >= 1e3) return '₹ ' + cr.toLocaleString('en-IN', { maximumFractionDigits: 0 }) + ' Cr';
    if (cr >= 1) return '₹ ' + cr.toFixed(2) + ' Cr';
    const lakh = (rupees || 0) / 1e5;
    if (lakh >= 1) return '₹ ' + lakh.toFixed(2) + ' L';
    return '₹ ' + Math.round(rupees || 0).toLocaleString('en-IN');
  };
  const fmtCr = cr => {
    if (cr >= 1e5) return '₹ ' + (cr / 1e5).toFixed(2) + 'L Cr';
    if (cr >= 100) return '₹ ' + Math.round(cr).toLocaleString('en-IN') + ' Cr';
    return '₹ ' + (cr || 0).toFixed(1) + ' Cr';
  };
  const fmtVol = shares => {
    const cr = (shares || 0) / 1e7;
    if (cr >= 1e5) return (cr / 1e5).toFixed(2) + ' Lakh Cr';
    if (cr >= 1e3) return (cr / 1e3).toFixed(2) + 'K Cr';
    if (cr >= 1) return cr.toFixed(2) + ' Cr';
    return (shares / 1e5).toFixed(1) + ' L';
  };
  const fmtDate = iso => {
    if (!iso || iso.length < 10) return iso || '—';
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const [y, m, d] = iso.split('-');
    return `${parseInt(d,10)} ${months[parseInt(m,10)-1]} ${y}`;
  };
  const fmtDateInt = di => {
    if (!di) return '—';
    const s = String(di);
    return `${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}`;
  };
  const fmtPct = v => (v >= 0 ? '+' : '') + (v || 0).toFixed(2) + '%';
  const exChip = ex => {
    if (ex === 'BOTH') return `<span class="chip green">BSE+NSE</span>`;
    if (ex === 'NSE') return `<span class="chip cyan">NSE</span>`;
    return `<span class="chip blue">BSE</span>`;
  };

  function kpiCard({ label, value, icon, accent, glow, iconBg, iconColor, footLeft, chipText, chipClass }) {
    return `
      <div class="kpi-card" style="--kpi-accent:${accent};--kpi-glow:${glow};--kpi-icon-bg:${iconBg};--kpi-icon-color:${iconColor};">
        <div class="kpi-head">
          <div class="kpi-label">${esc(label)}</div>
          <div class="kpi-icon">${ICONS[icon]}</div>
        </div>
        <div class="kpi-value">${esc(value)}</div>
        <div class="kpi-foot">
          <span>${esc(footLeft)}</span>
          ${chipText ? `<span class="chip ${chipClass || 'blue'}">${esc(chipText)}</span>` : ''}
        </div>
      </div>`;
  }

  function resizeVisibleCharts() {
    document.querySelectorAll('.page.active .js-plotly-plot').forEach(el => {
      try { Plotly.Plots.resize(el); } catch (_) {}
    });
  }

  function sliceDaily(dates, arr, range) {
    if (range === 'ALL' || !dates.length) return { dates, arr };
    const last = dates[dates.length - 1];
    const yr = parseInt(last.slice(0, 4), 10);
    let cutoff = '2015-01-01';
    if (range === '1Y') cutoff = (yr - 1) + last.slice(4);
    else if (range === '3Y') cutoff = (yr - 3) + last.slice(4);
    else if (range === '5Y') cutoff = (yr - 5) + last.slice(4);
    const idx = dates.findIndex(d => d >= cutoff);
    const start = idx >= 0 ? idx : 0;
    return { dates: dates.slice(start), arr: arr.slice(start) };
  }

  // Navigate
  function navigate(page) {
    if (!PAGE_META[page]) return;
    state.activePage = page;
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + page));
    document.getElementById('headerPageTitle').textContent = PAGE_META[page].title;
    document.getElementById('headerPageSub').textContent = PAGE_META[page].sub;
    document.getElementById('appShell').classList.remove('mobile-open');

    if (state.data && !state.rendered[page]) {
      renderPage(page);
      state.rendered[page] = true;
    }
    setTimeout(resizeVisibleCharts, 40);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function openSecurity(secId) {
    state.selectedSecId = secId;
    state.secEx = 'ALL';
    navigate('explorer');
    loadAndRenderSecurity(secId);
  }

  function renderPage(page) {
    if (page === 'overview') renderOverview();
    else if (page === 'exchanges') renderExchanges();
    else if (page === 'historical') renderHistorical();
    else if (page === 'instruments') renderInstruments();
    else if (page === 'screener') renderScreener();
    else if (page === 'predictions') renderPredictions();
    else if (page === 'modelperf') renderModelPerformance();
    else if (page === 'explorer') renderExplorerShell();
    else if (page === 'quality') renderQuality();
    else if (page === 'insights') renderInsights();
    else if (page === 'outlook') renderOutlook();
  }

  // ================= PAGE 1: MARKET OVERVIEW =================
  function renderOverview() {
    const D = state.data;
    const K = D.kpis;
    const bsePct = (K.bseRows / K.totalRows * 100).toFixed(1);
    const nsePct = (K.nseRows / K.totalRows * 100).toFixed(1);
    const validPct = (K.validRows / K.totalRows * 100).toFixed(4);
    const yrs = [...new Set(D.yearExchange.map(x => x.year))].sort();
    const y2015 = D.yearExchange.filter(x => x.year === yrs[0]).reduce((a, b) => a + b.rows, 0);
    const yLast = D.yearExchange.filter(x => x.year === yrs[yrs.length - 1]).reduce((a, b) => a + b.rows, 0);
    const growthPct = ((yLast - y2015) / y2015 * 100).toFixed(0);

    const kpisHtml = `
      <div class="kpi-grid">
        ${kpiCard({ label:'Total Historical Records', value:fmtShort(K.totalRows), icon:'db', accent:'linear-gradient(90deg,#3b82f6,#60a5fa)', glow:'rgba(59,130,246,0.2)', iconBg:'rgba(59,130,246,0.16)', iconColor:'#60a5fa', footLeft:`${fmtInt(K.totalRows)} rows`, chipText:`+${growthPct}% vs ${yrs[0]}`, chipClass:'green' })}
        ${kpiCard({ label:'BSE Records', value:fmtShort(K.bseRows), icon:'bse', accent:'linear-gradient(90deg,#2563eb,#3b82f6)', glow:'rgba(37,99,235,0.2)', iconBg:'rgba(59,130,246,0.16)', iconColor:'#93c5fd', footLeft:`${fmtInt(K.uniqueSourceFiles)} total files`, chipText:`${bsePct}% share`, chipClass:'blue' })}
        ${kpiCard({ label:'NSE Records', value:fmtShort(K.nseRows), icon:'nse', accent:'linear-gradient(90deg,#0891b2,#06b6d4)', glow:'rgba(6,182,212,0.22)', iconBg:'rgba(6,182,212,0.16)', iconColor:'#67e8f9', footLeft:`2015→2026 growth`, chipText:`${nsePct}% share`, chipClass:'cyan' })}
        ${kpiCard({ label:'Unique Securities', value:fmtInt(K.uniqueKeys), icon:'layers', accent:'linear-gradient(90deg,#7c3aed,#8b5cf6)', glow:'rgba(139,92,246,0.2)', iconBg:'rgba(139,92,246,0.16)', iconColor:'#c4b5fd', footLeft:`${fmtInt(K.uniqueIsins)} ISINs`, chipText:`${fmtInt(K.uniqueSymbols)} symbols`, chipClass:'violet' })}
        ${kpiCard({ label:'Total Turnover', value:fmtINR(K.totalTurnover), icon:'rupee', accent:'linear-gradient(90deg,#059669,#10b981)', glow:'rgba(16,185,129,0.2)', iconBg:'rgba(16,185,129,0.16)', iconColor:'#34d399', footLeft:`${fmtShort(K.totalTrades)} trades`, chipText:`Avg ₹${Math.round(K.totalTurnover / K.totalTrades).toLocaleString('en-IN')}/trd`, chipClass:'green' })}
        ${kpiCard({ label:'Trading Volume', value:fmtVol(K.totalVolume), icon:'vol', accent:'linear-gradient(90deg,#0284c7,#38bdf8)', glow:'rgba(56,189,248,0.18)', iconBg:'rgba(56,189,248,0.15)', iconColor:'#7dd3fc', footLeft:'Cumulative shares traded', chipText:'Cash Market', chipClass:'slate' })}
        ${kpiCard({ label:'Historical Coverage', value:`${fmtInt(K.uniqueDates)} Days`, icon:'cal', accent:'linear-gradient(90deg,#3b82f6,#06b6d4)', glow:'rgba(59,130,246,0.16)', iconBg:'rgba(59,130,246,0.14)', iconColor:'#93c5fd', footLeft:`${K.minDate} → ${K.maxDate}`, chipText:`${yrs.length} Years`, chipClass:'blue' })}
        ${kpiCard({ label:'Data Quality Alerts', value:fmtInt(K.dqAlerts), icon:'shield', accent:'linear-gradient(90deg,#d97706,#f59e0b)', glow:'rgba(245,158,11,0.2)', iconBg:'rgba(245,158,11,0.16)', iconColor:'#fbbf24', footLeft:'REVIEW_OHLC flags', chipText:`${validPct}% valid`, chipClass:'amber' })}
      </div>`;

    document.getElementById('page-overview').innerHTML = `
      ${kpisHtml}

      <div id="ovAiStrip" class="mb-18"></div>

      <div class="card mb-18">
        <div class="card-head">
          <div>
            <h2 class="card-title">Daily Market Turnover &amp; Liquidity Trend</h2>
            <div class="card-sub">Stacked BSE + NSE cash-market turnover (₹ Crore) with optional 20-day moving average</div>
          </div>
          <div class="ctrl-row">
            <div class="seg-group" id="ovExGroup">
              <button class="seg-btn active" data-val="ALL">ALL</button>
              <button class="seg-btn" data-val="BSE">BSE</button>
              <button class="seg-btn" data-val="NSE">NSE</button>
            </div>
            <div class="seg-group" id="ovRangeGroup">
              <button class="seg-btn" data-val="1Y">1Y</button>
              <button class="seg-btn" data-val="3Y">3Y</button>
              <button class="seg-btn" data-val="5Y">5Y</button>
              <button class="seg-btn active" data-val="ALL">ALL</button>
            </div>
            <button class="toggle-btn active" id="ovMAToggle">20D MA</button>
          </div>
        </div>
        <div class="chart-box tall" id="ovTurnoverChart"></div>
      </div>

      <div class="grid-12-8">
        <div class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">Annual Turnover Expansion (BSE vs NSE)</h2>
              <div class="card-sub">Yearly cumulative turnover in ₹ Lakh Crore across 2015–2026</div>
            </div>
          </div>
          <div class="chart-box" id="ovYearTurnChart"></div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">Recent Market Breadth (1Y)</h2>
              <div class="card-sub">Daily net advancing minus declining securities (All exchanges)</div>
            </div>
          </div>
          <div class="chart-box" id="ovBreadthChart"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Market Movers &amp; Liquidity Leaders</h2>
            <div class="card-sub">Click any security to open full OHLCV candlestick history in Security Explorer</div>
          </div>
          <div class="seg-group" id="ovMoverGroup">
            <button class="seg-btn active" data-val="active">Top 12Y Liquidity</button>
            <button class="seg-btn" data-val="gainers">Latest Gainers (${fmtDate(K.maxDate)})</button>
            <button class="seg-btn" data-val="losers">Latest Losers (${fmtDate(K.maxDate)})</button>
          </div>
        </div>
        <div class="table-wrap" id="ovMoversTable"></div>
      </div>
    `;

    // Wire Overview controls
    const redrawTurnover = () => {
      const bseS = sliceDaily(D.dailyDates, D.dailyBse, state.ovRange);
      const nseS = sliceDaily(D.dailyDates, D.dailyNse, state.ovRange);
      if (state.ovEx === 'ALL') {
        SVCharts.turnoverArea('ovTurnoverChart', bseS.dates, bseS.arr.map(x => x[0]), nseS.arr.map(x => x[0]), state.ovMA);
      } else if (state.ovEx === 'BSE') {
        SVCharts.singleTurnoverArea('ovTurnoverChart', bseS.dates, bseS.arr.map(x => x[0]), SVCharts.C.blue, 'BSE Turnover', state.ovMA);
      } else {
        SVCharts.singleTurnoverArea('ovTurnoverChart', nseS.dates, nseS.arr.map(x => x[0]), SVCharts.C.cyan, 'NSE Turnover', state.ovMA);
      }
    };
    redrawTurnover();

    document.querySelectorAll('#ovExGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#ovExGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.ovEx = b.dataset.val; redrawTurnover();
    }));
    document.querySelectorAll('#ovRangeGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#ovRangeGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.ovRange = b.dataset.val; redrawTurnover();
    }));
    document.getElementById('ovMAToggle').addEventListener('click', e => {
      state.ovMA = !state.ovMA;
      e.currentTarget.classList.toggle('active', state.ovMA);
      redrawTurnover();
    });

    // Annual turnover bar
    const bseY = yrs.map(y => ((D.yearExchange.find(x => x.year === y && x.ex === 'BSE') || {}).turnover || 0) / 1e12);
    const nseY = yrs.map(y => ((D.yearExchange.find(x => x.year === y && x.ex === 'NSE') || {}).turnover || 0) / 1e12);
    SVCharts.groupedYearBar('ovYearTurnChart', yrs.map(String), bseY, nseY, '₹ Lakh Cr', 'num');

    // Breadth (1Y)
    const brS = sliceDaily(D.dailyDates, D.dailyAll, '1Y');
    SVCharts.breadthChart('ovBreadthChart', brS.dates, brS.arr.map(x => x[4]), brS.arr.map(x => x[5]));

    const renderMovers = () => {
      const list = state.ovMoverTab === 'gainers' ? D.topGainersLatest
        : (state.ovMoverTab === 'losers' ? D.topLosersLatest : D.topSecurities.slice(0, 12));
      document.getElementById('ovMoversTable').innerHTML = `
        <table class="data-table">
          <thead><tr>
            <th>#</th><th>Security</th><th>Exchange</th>
            <th class="num">Last Close</th><th class="num">Latest Return</th>
            <th class="num">12Y Turnover</th><th class="num">Total Trades</th><th class="num">Records</th>
          </tr></thead>
          <tbody>
            ${list.map((s, i) => `
              <tr class="clickable" data-secid="${s.id}">
                <td class="mono muted">${i + 1}</td>
                <td><div class="sym-cell"><span class="sym-main">${esc(s.sym || s.key)}</span><span class="sym-sub">${esc(s.name)}</span></div></td>
                <td>${exChip(s.ex)}</td>
                <td class="num">₹ ${s.lc.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td class="num ${s.lr >= 0 ? 'pos' : 'neg'}">${fmtPct(s.lr)}</td>
                <td class="num">${fmtCr(s.turnCr)}</td>
                <td class="num">${fmtShort(s.trd)}</td>
                <td class="num">${fmtInt(s.rows)}</td>
              </tr>`).join('')}
          </tbody>
        </table>`;
      document.querySelectorAll('#ovMoversTable tr.clickable').forEach(tr =>
        tr.addEventListener('click', () => openSecurity(parseInt(tr.dataset.secid, 10))));
    };
    renderMovers();
    document.querySelectorAll('#ovMoverGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#ovMoverGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.ovMoverTab = b.dataset.val; renderMovers();
    }));

    // Live AI Model status strip on Overview (from real /api/ml/metrics)
    ensureMlMetrics().then(M => {
      const box = document.getElementById('ovAiStrip');
      if (!box || !M) return;
      box.innerHTML = `
        <div class="ai-est-banner" style="margin-bottom:0;cursor:pointer" id="ovAiJump">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="chip green">AI MODEL ACTIVE</span>
              <span class="chip slate mono">${esc(M.model)}</span>
              <span class="chip blue mono">Data: ${esc(M.latest_data_date)}</span>
            </div>
            <div style="font-size:12px;color:var(--muted);margin-top:4px">
              Trained on ${fmtInt(M.training_records)} rows · Tested chronologically on ${fmtInt(M.testing_records)} rows (${M.securities_trained} securities) · Click to view AI Stock Predictions →
            </div>
          </div>
          <div class="ai-est-metrics">
            <div class="ai-est-item"><div class="al">Dir. Accuracy</div><div class="av pos">${M.directional_accuracy_pct.toFixed(2)}%</div></div>
            <div class="ai-est-item"><div class="al">Fresh Preds</div><div class="av">${M.fresh_predictions_count}</div></div>
            <div class="ai-est-item"><div class="al">MAE / RMSE</div><div class="av">${M.mae_percent_return.toFixed(2)}% / ${M.rmse_percent_return.toFixed(2)}%</div></div>
            <div class="ai-est-item"><div class="al">R² Score</div><div class="av">${M.r2.toFixed(4)}</div></div>
          </div>
        </div>`;
      document.getElementById('ovAiJump').addEventListener('click', () => navigate('predictions'));
    });
  }

  // ================= PAGE 2: EXCHANGE ANALYTICS =================
  function renderExchanges() {
    const D = state.data;
    const bse = D.exchanges.find(x => x.key === 'BSE') || {};
    const nse = D.exchanges.find(x => x.key === 'NSE') || {};
    const totalTurn = bse.turnover + nse.turnover;
    const totalRows = bse.rows + nse.rows;
    const yrs = [...new Set(D.yearExchange.map(x => x.year))].sort();

    document.getElementById('page-exchanges').innerHTML = `
      <div class="grid-2">
        <div class="ex-compare-card bse">
          <div class="ex-compare-top">
            <div>
              <div class="ex-compare-name" style="color:#93c5fd">BSE — Bombay Stock Exchange</div>
              <div class="card-sub">Asia's oldest exchange · ${D.kpis.minDate} to ${D.kpis.maxDate}</div>
            </div>
            <span class="chip blue">${(bse.rows/totalRows*100).toFixed(1)}% of rows</span>
          </div>
          <div class="ex-stat-grid">
            <div class="ex-stat-item"><div class="label">Records</div><div class="val">${fmtShort(bse.rows)}</div></div>
            <div class="ex-stat-item"><div class="label">Total Turnover</div><div class="val">${fmtINR(bse.turnover)}</div></div>
            <div class="ex-stat-item"><div class="label">Turnover Share</div><div class="val">${(bse.turnover/totalTurn*100).toFixed(1)}%</div></div>
            <div class="ex-stat-item"><div class="label">Total Trades</div><div class="val">${fmtShort(bse.trades)}</div></div>
            <div class="ex-stat-item"><div class="label">Avg ₹ / Trade</div><div class="val">₹${Math.round(bse.turnover/bse.trades).toLocaleString('en-IN')}</div></div>
            <div class="ex-stat-item"><div class="label">OHLC Alerts</div><div class="val amber">${fmtInt(bse.anom)}</div></div>
          </div>
        </div>

        <div class="ex-compare-card nse">
          <div class="ex-compare-top">
            <div>
              <div class="ex-compare-name" style="color:#67e8f9">NSE — National Stock Exchange</div>
              <div class="card-sub">India's primary liquidity venue · ${D.kpis.minDate} to ${D.kpis.maxDate}</div>
            </div>
            <span class="chip cyan">${(nse.rows/totalRows*100).toFixed(1)}% of rows</span>
          </div>
          <div class="ex-stat-grid">
            <div class="ex-stat-item"><div class="label">Records</div><div class="val">${fmtShort(nse.rows)}</div></div>
            <div class="ex-stat-item"><div class="label">Total Turnover</div><div class="val">${fmtINR(nse.turnover)}</div></div>
            <div class="ex-stat-item"><div class="label">Turnover Share</div><div class="val">${(nse.turnover/totalTurn*100).toFixed(1)}%</div></div>
            <div class="ex-stat-item"><div class="label">Total Trades</div><div class="val">${fmtShort(nse.trades)}</div></div>
            <div class="ex-stat-item"><div class="label">Avg ₹ / Trade</div><div class="val">₹${Math.round(nse.turnover/nse.trades).toLocaleString('en-IN')}</div></div>
            <div class="ex-stat-item"><div class="label">OHLC Alerts</div><div class="val amber">${fmtInt(nse.anom)}</div></div>
          </div>
        </div>
      </div>

      <div class="card mb-18">
        <div class="card-head">
          <div>
            <h2 class="card-title">NSE Market Share Evolution (Monthly, 2015–2026)</h2>
            <div class="card-sub">Comparing NSE's share of total equity turnover vs total traded security-day records</div>
          </div>
        </div>
        <div class="chart-box" id="exShareChart"></div>
      </div>

      <div class="grid-3">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Turnover Split</h2><div class="card-sub">Cumulative ₹ value</div></div></div>
          <div class="chart-box sm" id="exDonutTurn"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Trade Count Split</h2><div class="card-sub">Cumulative executed trades</div></div></div>
          <div class="chart-box sm" id="exDonutTrades"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Record Count Split</h2><div class="card-sub">Security-day rows</div></div></div>
          <div class="chart-box sm" id="exDonutRows"></div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Yearly Records Growth</h2><div class="card-sub">Annual security-day rows logged per exchange</div></div></div>
          <div class="chart-box" id="exYearRows"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Average Ticket Size Trend (₹ / Trade)</h2><div class="card-sub">Monthly turnover divided by executed trades</div></div></div>
          <div class="chart-box" id="exTicketChart"></div>
        </div>
      </div>
    `;

    const months = [...new Set(D.monthExchange.map(x => x.ym))].sort();
    const nseTurnPct = [], nseRowPct = [], bseTicket = [], nseTicket = [];
    months.forEach(ym => {
      const b = D.monthExchange.find(x => x.ym === ym && x.ex === 'BSE') || { turnover:0, rows:0, trades:1 };
      const n = D.monthExchange.find(x => x.ym === ym && x.ex === 'NSE') || { turnover:0, rows:0, trades:1 };
      nseTurnPct.push((b.turnover + n.turnover) > 0 ? n.turnover / (b.turnover + n.turnover) * 100 : 0);
      nseRowPct.push((b.rows + n.rows) > 0 ? n.rows / (b.rows + n.rows) * 100 : 0);
      bseTicket.push(b.trades > 0 ? b.turnover / b.trades : 0);
      nseTicket.push(n.trades > 0 ? n.turnover / n.trades : 0);
    });
    SVCharts.nseShareArea('exShareChart', months, nseTurnPct, nseRowPct);
    SVCharts.shareDonut('exDonutTurn', ['BSE','NSE'], [bse.turnover, nse.turnover], [SVCharts.C.blue, SVCharts.C.cyan], 'TURNOVER');
    SVCharts.shareDonut('exDonutTrades', ['BSE','NSE'], [bse.trades, nse.trades], [SVCharts.C.blue, SVCharts.C.cyan], 'TRADES');
    SVCharts.shareDonut('exDonutRows', ['BSE','NSE'], [bse.rows, nse.rows], [SVCharts.C.blue, SVCharts.C.cyan], 'RECORDS');
    SVCharts.groupedYearBar('exYearRows', yrs.map(String),
      yrs.map(y => ((D.yearExchange.find(x => x.year === y && x.ex === 'BSE') || {}).rows || 0)),
      yrs.map(y => ((D.yearExchange.find(x => x.year === y && x.ex === 'NSE') || {}).rows || 0)), 'Records', 'num');
    SVCharts.ticketSizeLine('exTicketChart', months, bseTicket, nseTicket);
  }

  // ================= PAGE 3: HISTORICAL ANALYSIS =================
  function renderHistorical() {
    const D = state.data;
    const peak = D.peakTurnoverDays[0] || {};
    let peakVolIdx = 0;
    D.dailyAll.forEach((d, i) => { if (d[1] > D.dailyAll[peakVolIdx][1]) peakVolIdx = i; });
    const avgTurn = D.dailyAll.reduce((a, b) => a + b[0], 0) / D.dailyAll.length;
    const avgTrades = D.dailyAll.reduce((a, b) => a + b[2], 0) / D.dailyAll.length;

    document.getElementById('page-historical').innerHTML = `
      <div class="kpi-grid">
        ${kpiCard({ label:'Peak Turnover Session', value:fmtCr(peak.turnoverCr), icon:'rupee', accent:'linear-gradient(90deg,#10b981,#34d399)', glow:'rgba(16,185,129,0.2)', iconBg:'rgba(16,185,129,0.16)', iconColor:'#34d399', footLeft:`Date: ${fmtDate(peak.date)}`, chipText:`Avg Ret ${fmtPct(peak.avgRet)}`, chipClass: peak.avgRet >= 0 ? 'green' : 'red' })}
        ${kpiCard({ label:'Peak Volume Session', value:`${fmtInt(D.dailyAll[peakVolIdx][1])} M`, icon:'vol', accent:'linear-gradient(90deg,#06b6d4,#38bdf8)', glow:'rgba(6,182,212,0.2)', iconBg:'rgba(6,182,212,0.16)', iconColor:'#67e8f9', footLeft:`Date: ${fmtDate(D.dailyDates[peakVolIdx])}`, chipText:'Shares', chipClass:'cyan' })}
        ${kpiCard({ label:'Avg Daily Turnover', value:fmtCr(avgTurn), icon:'nse', accent:'linear-gradient(90deg,#3b82f6,#60a5fa)', glow:'rgba(59,130,246,0.18)', iconBg:'rgba(59,130,246,0.15)', iconColor:'#93c5fd', footLeft:'BSE + NSE combined', chipText:`${D.dailyDates.length} days`, chipClass:'blue' })}
        ${kpiCard({ label:'Avg Daily Trades', value:fmtShort(avgTrades), icon:'layers', accent:'linear-gradient(90deg,#8b5cf6,#a78bfa)', glow:'rgba(139,92,246,0.18)', iconBg:'rgba(139,92,246,0.15)', iconColor:'#c4b5fd', footLeft:'Executed trades / session', chipText:'2015–2026', chipClass:'violet' })}
      </div>

      <div class="card mb-18">
        <div class="card-head">
          <div>
            <h2 class="card-title">12-Year Historical Turnover &amp; Trading Volume</h2>
            <div class="card-sub">Drag the interactive range slider below to zoom into any market regime (e.g., 2020 crash, 2024 election peak)</div>
          </div>
        </div>
        <div class="chart-box tall" id="histDualChart"></div>
      </div>

      <div class="card mb-18">
        <div class="card-head">
          <div>
            <h2 class="card-title">Month × Year Seasonality Matrix</h2>
            <div class="card-sub">Calendar heatmap aggregated across all BSE &amp; NSE securities</div>
          </div>
          <div class="seg-group" id="hmModeGroup">
            <button class="seg-btn active" data-val="return">Avg Daily Return (%)</button>
            <button class="seg-btn" data-val="turnover">Total Turnover (₹ Cr)</button>
          </div>
        </div>
        <div class="chart-box tall" id="histHeatmap"></div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Day-of-Week Effect</h2><div class="card-sub">Mean daily return (%) across trading weekdays</div></div></div>
          <div class="chart-box sm" id="histDowChart"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Daily Return Distribution (All 17.3M Rows)</h2><div class="card-sub">Empirical distribution of single-session stock returns</div></div></div>
          <div class="chart-box sm" id="histRetDist"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Top 12 Peak Turnover Sessions (2015–2026)</h2><div class="card-sub">Highest combined BSE + NSE cash-market value days in the archive</div></div></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>#</th><th>Trade Date</th><th class="num">Turnover</th><th class="num">Volume (M)</th><th class="num">Trades</th><th class="num">Active Rows</th><th class="num">Adv / Dec</th><th class="num">Mean Return</th></tr></thead>
            <tbody>
              ${D.peakTurnoverDays.map((d, i) => `
                <tr>
                  <td class="mono muted">${i+1}</td>
                  <td class="mono"><strong>${d.date}</strong></td>
                  <td class="num">${fmtCr(d.turnoverCr)}</td>
                  <td class="num">${fmtInt(d.volumeM)} M</td>
                  <td class="num">${fmtShort(d.trades)}</td>
                  <td class="num">${fmtInt(d.rows)}</td>
                  <td class="num"><span class="pos">${fmtInt(d.adv)}</span> / <span class="neg">${fmtInt(d.dec)}</span></td>
                  <td class="num ${d.avgRet >= 0 ? 'pos' : 'neg'}">${fmtPct(d.avgRet)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    SVCharts.dualHistory('histDualChart', D.dailyDates, D.dailyAll.map(d => d[0]), D.dailyAll.map(d => d[1]));

    const drawHeatmap = () => {
      const years = [...new Set(D.monthExchange.map(x => x.ym.slice(0,4)))].sort();
      const mLabels = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      const z = years.map(y => mLabels.map((_, mi) => {
        const ym = `${y}-${String(mi+1).padStart(2,'0')}`;
        const items = D.monthExchange.filter(x => x.ym === ym);
        if (!items.length) return null;
        if (state.hmMode === 'return') {
          const totalR = items.reduce((a, b) => a + b.rows, 0);
          return totalR > 0 ? items.reduce((a, b) => a + b.avgRet * b.rows, 0) / totalR : 0;
        }
        return items.reduce((a, b) => a + b.turnover, 0) / 1e7;
      }));
      SVCharts.heatmap('histHeatmap', years, mLabels, z, state.hmMode === 'return');
    };
    drawHeatmap();
    document.querySelectorAll('#hmModeGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#hmModeGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.hmMode = b.dataset.val; drawHeatmap();
    }));

    const dowOrder = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    const dowData = dowOrder.map(k => D.dow.find(x => x.day === k)).filter(Boolean);
    SVCharts.dowBar('histDowChart', dowData.map(x => x.day), dowData.map(x => x.avgRet),
      dowData.map(x => x.avgRet >= 0 ? 'rgba(16,185,129,0.82)' : 'rgba(239,68,68,0.82)'), '%');
    SVCharts.returnHist('histRetDist', D.returnHist);
  }

  // ================= PAGE 4: INSTRUMENT INSIGHTS =================
  function renderInstruments() {
    const D = state.data;
    const itMeta = {
      Q: { label: 'Q — Equity (BSE Legacy)', desc: 'Legacy BSE Bhavcopy equity classification' },
      STK: { label: 'STK — Stock (UDiFF New)', desc: 'SEBI unified 2024+ equity stock tag' },
      '(Unspecified)': { label: 'Unspecified (NSE Legacy)', desc: 'Pre-2024 NSE Bhavcopy rows (mostly EQ/BE)' },
      D: { label: 'D — Debentures / Debt', desc: 'BSE debt & debenture instruments' },
      B: { label: 'B — Bonds', desc: 'BSE bond securities' },
      P: { label: 'P — Preference Shares', desc: 'BSE preference share issues' },
      I: { label: 'I — IDR / Other', desc: 'Indian Depository Receipts & misc' },
    };

    document.getElementById('page-instruments').innerHTML = `
      <div class="grid-12-8">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Instrument Type Composition Treemap</h2><div class="card-sub">Proportional share of all 17.33M records by exchange instrument classification</div></div></div>
          <div class="chart-box tall" id="instTreemap"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Segment Coverage</h2><div class="card-sub">Cash Market (CM) explicitly populated in NEW_34_COL schema</div></div></div>
          <div class="chart-box sm" id="instSegDonut"></div>
          <div style="margin-top:12px;font-size:12px;color:var(--muted);line-height:1.55;">
            <strong style="color:var(--text)">Note:</strong> 100% of <span class="mono">OPEN_INTEREST</span> and <span class="mono">CHANGE_IN_OPEN_INTEREST</span> values are blank — confirming this archive covers pure <strong>Cash / Spot Market</strong> instruments with no F&amp;O derivative contracts.
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Top 15 Series by Record Count</h2><div class="card-sub">EQ (NSE rolling), A/B/X/XT (BSE groups), SM (SME), GB (G-Secs), etc.</div></div></div>
          <div class="chart-box tall" id="instSeriesBar"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Turnover by Instrument Class (₹ Lakh Cr)</h2><div class="card-sub">Liquidity concentration across instrument types</div></div></div>
          <div class="chart-box tall" id="instTurnBar"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Detailed Instrument Breakdown</h2><div class="card-sub">Exact counts, liquidity, average return and OHLC anomalies per instrument type</div></div></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Instrument Type</th><th>Description</th><th class="num">Records</th><th class="num">Share</th><th class="num">Turnover</th><th class="num">Trades</th><th class="num">Avg Return</th><th class="num">Anomalies</th></tr></thead>
            <tbody>
              ${D.instrumentTypes.map(it => {
                const m = itMeta[it.key] || { label: it.key, desc: '—' };
                return `<tr>
                  <td><span class="chip blue">${esc(it.key)}</span></td>
                  <td>${esc(m.desc)}</td>
                  <td class="num">${fmtInt(it.rows)}</td>
                  <td class="num">${(it.rows / D.kpis.totalRows * 100).toFixed(2)}%</td>
                  <td class="num">${fmtINR(it.turnover)}</td>
                  <td class="num">${fmtShort(it.trades)}</td>
                  <td class="num ${it.avgRet >= 0 ? 'pos' : 'neg'}">${fmtPct(it.avgRet)}</td>
                  <td class="num ${it.anom > 0 ? 'amber' : 'muted'}">${fmtInt(it.anom)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const palette = ['#3b82f6','#10b981','#06b6d4','#8b5cf6','#f59e0b','#ec4899','#64748b'];
    SVCharts.treemap('instTreemap',
      ['All Records', ...D.instrumentTypes.map(x => x.key)],
      ['', ...D.instrumentTypes.map(() => 'All Records')],
      [0, ...D.instrumentTypes.map(x => x.rows)],
      ['#0d1424', ...D.instrumentTypes.map((_, i) => palette[i % palette.length])]
    );

    SVCharts.shareDonut('instSegDonut',
      D.segments.map(s => s.key === '(Blank)' ? 'Legacy (Unlabeled)' : s.key + ' (Cash Market)'),
      D.segments.map(s => s.rows),
      [SVCharts.C.slate, SVCharts.C.emerald],
      'SEGMENT'
    );

    const topSeries = D.series.slice(0, 15);
    SVCharts.hBar('instSeriesBar', topSeries.map(x => x.key), topSeries.map(x => x.rows), SVCharts.C.cyan, 'num');
    SVCharts.hBar('instTurnBar', D.instrumentTypes.map(x => x.key), D.instrumentTypes.map(x => x.turnover / 1e7), SVCharts.C.blue, 'cr');
  }

  // ================= PAGE 5: SECURITY EXPLORER =================
  function renderExplorerShell() {
    document.getElementById('page-explorer').innerHTML = `
      <div class="explorer-grid">
        <div class="watchlist-panel">
          <div class="watchlist-controls">
            <input type="text" class="input" id="wlSearchInput" placeholder="Search symbol, name, ISIN, BSE code…" value="${esc(state.wlQuery)}" />
            <div class="watchlist-filters">
              <select class="select" id="wlExSelect">
                <option value="ALL">All Exchanges</option>
                <option value="BOTH">Dual-Listed (BOTH)</option>
                <option value="NSE">NSE Listed</option>
                <option value="BSE">BSE Listed</option>
              </select>
              <select class="select" id="wlSortSelect">
                <option value="turn">Sort: Turnover</option>
                <option value="vol">Sort: Volume</option>
                <option value="trd">Sort: Trades</option>
                <option value="rows">Sort: Records</option>
                <option value="lr">Sort: Latest Ret</option>
                <option value="anom">Sort: Anomalies</option>
              </select>
            </div>
            <div class="watchlist-count">
              <span id="wlCountLabel">Loading securities…</span>
              <span class="mono muted" id="wlPageLabel"></span>
            </div>
          </div>
          <div class="watchlist-list" id="wlList"></div>
          <div class="watchlist-pager">
            <button class="toggle-btn" id="wlPrev">← Prev</button>
            <button class="toggle-btn" id="wlNext">Next →</button>
          </div>
        </div>

        <div id="secDetailPane">
          <div class="card"><div class="loading-screen" style="min-height:360px"><div class="spinner"></div><div class="loading-sub">Loading security chart studio…</div></div></div>
        </div>
      </div>
    `;

    let debounce;
    document.getElementById('wlSearchInput').addEventListener('input', e => {
      clearTimeout(debounce);
      debounce = setTimeout(() => { state.wlQuery = e.target.value; state.wlOffset = 0; fetchWatchlist(); }, 180);
    });
    document.getElementById('wlExSelect').addEventListener('change', e => { state.wlEx = e.target.value; state.wlOffset = 0; fetchWatchlist(); });
    document.getElementById('wlSortSelect').addEventListener('change', e => { state.wlSort = e.target.value; state.wlOffset = 0; fetchWatchlist(); });
    document.getElementById('wlPrev').addEventListener('click', () => {
      if (state.wlOffset >= state.wlLimit) { state.wlOffset -= state.wlLimit; fetchWatchlist(); }
    });
    document.getElementById('wlNext').addEventListener('click', () => {
      state.wlOffset += state.wlLimit; fetchWatchlist();
    });

    fetchWatchlist().then(() => {
      if (state.selectedSecId == null && state.data.topSecurities.length) {
        state.selectedSecId = state.data.topSecurities[0].id;
      }
      if (state.selectedSecId != null) loadAndRenderSecurity(state.selectedSecId);
    });
  }

  async function fetchWatchlist() {
    const qs = new URLSearchParams({
      q: state.wlQuery, ex: state.wlEx, it: state.wlIt,
      sort: state.wlSort, dir: 'desc', limit: String(state.wlLimit), offset: String(state.wlOffset),
    });
    const res = await fetch('/api/securities?' + qs.toString());
    const data = await res.json();
    (data.items || []).forEach(it => { state.secMetaCache[it.id] = it; });
    document.getElementById('wlCountLabel').textContent = `${fmtInt(data.total)} matches`;
    const p1 = Math.floor(data.offset / data.limit) + 1;
    const pAll = Math.max(1, Math.ceil(data.total / data.limit));
    document.getElementById('wlPageLabel').textContent = `${p1}/${pAll}`;
    document.getElementById('wlPrev').disabled = data.offset === 0;
    document.getElementById('wlNext').disabled = data.offset + data.limit >= data.total;

    document.getElementById('wlList').innerHTML = data.items.map(s => `
      <div class="wl-item ${s.id === state.selectedSecId ? 'active' : ''}" data-secid="${s.id}">
        <div class="wl-left">
          <div class="wl-sym">${esc(s.sym || s.key)} ${exChip(s.ex)}</div>
          <div class="wl-name">${esc(s.name)}</div>
        </div>
        <div class="wl-right">
          <div class="wl-price">₹${s.lc.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
          <div class="wl-ret ${s.lr >= 0 ? 'pos' : 'neg'}">${fmtPct(s.lr)}</div>
        </div>
      </div>`).join('') || `<div class="modal-empty">No matching securities found.</div>`;

    document.querySelectorAll('#wlList .wl-item').forEach(el => el.addEventListener('click', () => {
      const id = parseInt(el.dataset.secid, 10);
      state.selectedSecId = id;
      state.secEx = 'ALL';
      document.querySelectorAll('#wlList .wl-item').forEach(x => x.classList.toggle('active', parseInt(x.dataset.secid,10) === id));
      loadAndRenderSecurity(id);
    }));
  }

  async function loadAndRenderSecurity(secId) {
    const pane = document.getElementById('secDetailPane');
    if (!pane) return;
    pane.innerHTML = `<div class="card"><div class="loading-screen" style="min-height:420px"><div class="spinner"></div><div class="loading-sub">Streaming binary OHLCV history…</div></div></div>`;

    let payload = state.secHistoryCache[secId];
    if (!payload) {
      let res;
      try {
        res = await fetch(`/api/security/${secId}`);
      } catch (_) {
        res = null;
      }
      if (!res || !res.ok) {
        let errMsg = `Could not load security #${secId}.`;
        let isUnavailable = false;
        if (res) {
          isUnavailable = res.status === 503;
          try {
            const errBody = await res.json();
            if (errBody && errBody.error) errMsg = errBody.error;
          } catch (_) {}
        }
        const cached = state.secMetaCache[secId];
        const metaHeader = cached ? `
          <div class="sec-hero">
            <div>
              <h2 class="sec-hero-name">${esc(cached.name)}</h2>
              <div class="sec-hero-meta">
                <span class="mono" style="font-weight:700;color:var(--accent-bright)">${esc(cached.sym || cached.key)}</span>
                ${exChip(cached.ex)}
                ${cached.isin ? `<span class="chip slate mono">ISIN: ${esc(cached.isin)}</span>` : (cached.mappedIsin ? `<span class="chip violet mono">Mapped ISIN: ${esc(cached.mappedIsin)}</span>` : '')}
                ${cached.code ? `<span class="chip slate mono">Code: ${esc(cached.code)}</span>` : ''}
                ${cached.it ? `<span class="chip slate">${esc(cached.it)}</span>` : ''}
                ${cached.ser ? `<span class="chip slate">Series ${esc(cached.ser)}</span>` : ''}
              </div>
            </div>
            <div class="sec-price-block">
              <div class="sec-price">₹ ${cached.lc.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
              <div class="mono ${cached.lr >= 0 ? 'pos' : 'neg'}" style="font-size:13px;font-weight:700;margin-top:3px">
                ${fmtPct(cached.lr)} <span class="muted" style="font-weight:500">· ${fmtDate(fmtDateInt(cached.maxD))}</span>
              </div>
            </div>
          </div>
          <div class="sec-metrics-strip sec-metrics-strip-6">
            <div class="mini-metric"><div class="ml">All-Time High</div><div class="mv">₹${cached.ath.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div></div>
            <div class="mini-metric"><div class="ml">All-Time Low</div><div class="mv">₹${cached.atl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div></div>
            <div class="mini-metric"><div class="ml">Total Turnover</div><div class="mv">${fmtINR(cached.turn)}</div></div>
            <div class="mini-metric"><div class="ml">Total Trades</div><div class="mv">${fmtShort(cached.trd)}</div></div>
            <div class="mini-metric"><div class="ml">Avg |Daily Ret|</div><div class="mv">${cached.avgAbsRet.toFixed(2)}%</div></div>
            <div class="mini-metric"><div class="ml">History Span</div><div class="mv">${fmtInt(cached.rows)} rows</div></div>
          </div>` : '';
        pane.innerHTML = `
          <div class="card mb-18">
            ${metaHeader}
            <div class="unavailable-panel tall">
              <div class="unavailable-icon">${ICONS.shield}</div>
              <div class="unavailable-title">${isUnavailable ? 'Historical Price Data Temporarily Unavailable' : 'Unable to Load Historical Data'}</div>
              <div class="unavailable-desc">${esc(errMsg)} ${isUnavailable ? 'Stock search, summary statistics, AI Predictions, and the 500-stock AI Screener remain fully available.' : ''}</div>
              ${isUnavailable ? `<div class="unavailable-meta">HTTP 503 · No chart data fabricated or substituted</div>` : ''}
            </div>
          </div>
          <div class="card">
            <div class="card-head">
              <div>
                <h2 class="card-title">Monte Carlo Price Scenario Cone <span class="chip violet" style="margin-left:6px">PROBABILISTIC</span></h2>
                <div class="card-sub">Requires full historical OHLCV price history to calibrate volatility and drift</div>
              </div>
            </div>
            <div class="unavailable-panel">
              <div class="unavailable-icon">${ICONS.shield}</div>
              <div class="unavailable-title">Monte Carlo Forecast Unavailable</div>
              <div class="unavailable-desc">${isUnavailable ? 'Historical price series are temporarily unavailable on this server, so simulated price paths cannot be computed right now.' : esc(errMsg)}</div>
              ${isUnavailable ? `<div class="unavailable-meta">HTTP 503 · No forecast data fabricated</div>` : ''}
            </div>
          </div>`;
        return;
      }
      payload = await res.json();
      state.secHistoryCache[secId] = payload;
    }

    const m = payload.meta;
    const isDual = m.ex === 'BOTH';
    if (state.secEx === 'ALL' && isDual) state.secEx = 'NSE';

    const ap = payload.aiPrediction;
    const aiBannerHtml = ap ? `
      <div class="ai-est-banner ${ap.predicted_return_pct < 0 ? 'neg' : ''}">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="chip ${ap.predicted_return_pct>=0?'green':'red'}">AI MODEL ESTIMATE</span>
            <span class="chip slate mono">${esc(ap.exchange)} · ${esc(ap.status)}</span>
            ${ap.high_volatility ? `<span class="chip amber">HIGH VOLATILITY</span>` : ''}
          </div>
          <div style="font-size:11.5px;color:var(--muted);margin-top:4px">
            From <span class="mono">${esc(ap.trade_date)}</span> → Target <span class="mono">${esc(ap.next_date)}</span> · Historical estimate, not guaranteed / not live price.
          </div>
        </div>
        <div class="ai-est-metrics">
          <div class="ai-est-item"><div class="al">Pred. Return</div><div class="av ${ap.predicted_return_pct>=0?'pos':'neg'}">${fmtPct(ap.predicted_return_pct)}</div></div>
          <div class="ai-est-item"><div class="al">Pred. Next Close</div><div class="av">₹${ap.predicted_next_close.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</div></div>
          ${ap.actual_return_pct != null ? `<div class="ai-est-item"><div class="al">Actual Return</div><div class="av ${ap.actual_return_pct>=0?'pos':'neg'}">${fmtPct(ap.actual_return_pct)}</div></div>` : ''}
        </div>
      </div>` : '';

    const relatedHtml = payload.related.length ? `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;">
        <span style="font-size:11px;color:var(--muted)">Cross-format linked identity:</span>
        ${payload.related.map(r => `<button class="toggle-btn" data-relid="${r.id}">↗ ${esc(r.key)} (${esc(r.ex)}, ${r.minD.slice(0,4)}–${r.maxD.slice(0,4)}, ${fmtInt(r.rows)} rows)</button>`).join('')}
      </div>` : '';

    pane.innerHTML = `
      <div class="card mb-18">
        ${aiBannerHtml}
        <div class="sec-hero">
          <div>
            <h2 class="sec-hero-name">${esc(m.name)}</h2>
            <div class="sec-hero-meta">
              <span class="mono" style="font-weight:700;color:var(--accent-bright)">${esc(m.sym || m.key)}</span>
              ${exChip(m.ex)}
              ${m.isin ? `<span class="chip slate mono">ISIN: ${esc(m.isin)}</span>` : (m.mappedIsin ? `<span class="chip violet mono">Mapped ISIN: ${esc(m.mappedIsin)}</span>` : '')}
              ${m.code ? `<span class="chip slate mono">Code: ${esc(m.code)}</span>` : ''}
              ${m.it ? `<span class="chip slate">${esc(m.it)}</span>` : ''}
              ${m.ser ? `<span class="chip slate">Series ${esc(m.ser)}</span>` : ''}
              ${m.anom > 0 ? `<span class="chip amber">⚠ ${m.anom} OHLC flag${m.anom>1?'s':''}</span>` : `<span class="chip green">✓ Clean OHLC</span>`}
            </div>
            ${relatedHtml}
          </div>
          <div class="sec-price-block">
            <div class="sec-price">₹ ${m.lc.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            <div class="mono ${m.lr >= 0 ? 'pos' : 'neg'}" style="font-size:13px;font-weight:700;margin-top:3px">
              ${fmtPct(m.lr)} <span class="muted" style="font-weight:500">· ${fmtDate(fmtDateInt(m.maxD))}</span>
            </div>
          </div>
        </div>

        <div class="sec-metrics-strip">
          <div class="mini-metric"><div class="ml">All-Time High</div><div class="mv">₹${m.ath.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div></div>
          <div class="mini-metric"><div class="ml">All-Time Low</div><div class="mv">₹${m.atl.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div></div>
          <div class="mini-metric"><div class="ml">Total Turnover</div><div class="mv">${fmtINR(m.turn)}</div></div>
          <div class="mini-metric"><div class="ml">Total Trades</div><div class="mv">${fmtShort(m.trd)}</div></div>
          <div class="mini-metric"><div class="ml">Avg |Daily Ret|</div><div class="mv">${m.avgAbsRet.toFixed(2)}%</div></div>
          <div class="mini-metric"><div class="ml">History Span</div><div class="mv">${fmtInt(m.rows)} rows</div></div>
        </div>

        <div class="card-head" style="margin-bottom:10px">
          <div class="ctrl-row">
            ${isDual ? `
              <div class="seg-group" id="secExGroup">
                <button class="seg-btn ${state.secEx==='NSE'?'active':''}" data-val="NSE">NSE</button>
                <button class="seg-btn ${state.secEx==='BSE'?'active':''}" data-val="BSE">BSE</button>
              </div>` : ''}
            <div class="seg-group" id="secTypeGroup">
              <button class="seg-btn ${state.secChartType==='candle'?'active':''}" data-val="candle">Candles</button>
              <button class="seg-btn ${state.secChartType==='line'?'active':''}" data-val="line">Line</button>
              <button class="seg-btn ${state.secChartType==='area'?'active':''}" data-val="area">Area</button>
            </div>
            <div class="seg-group" id="secRangeGroup">
              ${['3M','6M','1Y','3Y','5Y','ALL'].map(r => `<button class="seg-btn ${state.secRange===r?'active':''}" data-val="${r}">${r}</button>`).join('')}
            </div>
          </div>
          <div class="ctrl-row">
            <button class="toggle-btn ${state.secSma.sma20?'active':''}" data-sma="sma20">SMA 20</button>
            <button class="toggle-btn ${state.secSma.sma50?'active':''}" data-sma="sma50">SMA 50</button>
            <button class="toggle-btn ${state.secSma.sma200?'active':''}" data-sma="sma200">SMA 200</button>
          </div>
        </div>

        <div class="chart-box xl" id="secCandleChart"></div>
      </div>

      <div class="card mb-18">
        <div class="card-head">
          <div>
            <h2 class="card-title">Monte Carlo Price Scenario Cone <span class="chip violet" style="margin-left:6px">PROBABILISTIC</span></h2>
            <div class="card-sub">600 Geometric Brownian Motion paths with automatic corporate-action jump filtering — not financial advice</div>
          </div>
          <div class="ctrl-row">
            <div class="seg-group" id="fcHorizonGroup">
              <button class="seg-btn ${state.secFcDays===63?'active':''}" data-days="63">3M</button>
              <button class="seg-btn ${state.secFcDays===126?'active':''}" data-days="126">6M</button>
              <button class="seg-btn ${state.secFcDays===252?'active':''}" data-days="252">1Y</button>
              <button class="seg-btn ${state.secFcDays===504?'active':''}" data-days="504">2Y</button>
            </div>
            <div class="seg-group" id="fcLookbackGroup">
              <button class="seg-btn ${state.secFcLookback===252?'active':''}" data-lb="252">1Y Vol</button>
              <button class="seg-btn ${state.secFcLookback===756?'active':''}" data-lb="756">3Y Vol</button>
              <button class="seg-btn ${state.secFcLookback===1260?'active':''}" data-lb="1260">5Y Vol</button>
            </div>
          </div>
        </div>
        <div id="secFcBody"><div class="loading-sub" style="padding:20px 0">Running Monte Carlo simulation…</div></div>
      </div>

      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Recent Daily OHLCV Ledger</h2><div class="card-sub">Showing latest 25 sessions for the selected exchange &amp; range</div></div></div>
        <div class="table-wrap scroll-y" id="secLedgerTable"></div>
      </div>
    `;

    pane.querySelectorAll('[data-relid]').forEach(b => b.addEventListener('click', () => openSecurity(parseInt(b.dataset.relid, 10))));

    const drawSec = () => {
      let rows = payload.rows;
      if (state.secEx === 'BSE' || state.secEx === 'NSE') rows = rows.filter(r => r[1] === state.secEx);
      if (!rows.length) rows = payload.rows;

      // Range filter relative to security's max date
      if (state.secRange !== 'ALL' && rows.length) {
        const last = rows[rows.length - 1][0];
        const dt = new Date(last + 'T00:00:00Z');
        if (state.secRange === '3M') dt.setUTCMonth(dt.getUTCMonth() - 3);
        else if (state.secRange === '6M') dt.setUTCMonth(dt.getUTCMonth() - 6);
        else if (state.secRange === '1Y') dt.setUTCFullYear(dt.getUTCFullYear() - 1);
        else if (state.secRange === '3Y') dt.setUTCFullYear(dt.getUTCFullYear() - 3);
        else if (state.secRange === '5Y') dt.setUTCFullYear(dt.getUTCFullYear() - 5);
        const cut = dt.toISOString().slice(0, 10);
        const filtered = rows.filter(r => r[0] >= cut);
        if (filtered.length > 0) rows = filtered;
      }

      SVCharts.candlestick('secCandleChart', rows, state.secChartType, state.secSma);

      const recent = rows.slice(-25).reverse();
      document.getElementById('secLedgerTable').innerHTML = `
        <table class="data-table">
          <thead><tr><th>Date</th><th>Ex</th><th class="num">Open</th><th class="num">High</th><th class="num">Low</th><th class="num">Close</th><th class="num">Return</th><th class="num">Volume</th><th class="num">Turnover</th><th class="num">Trades</th><th>Status</th></tr></thead>
          <tbody>
            ${recent.map(r => `
              <tr>
                <td class="mono">${r[0]}</td>
                <td>${exChip(r[1])}</td>
                <td class="num">${r[2].toFixed(2)}</td>
                <td class="num">${r[3].toFixed(2)}</td>
                <td class="num">${r[4].toFixed(2)}</td>
                <td class="num"><strong>${r[5].toFixed(2)}</strong></td>
                <td class="num ${r[11]==null?'muted':(r[11]>=0?'pos':'neg')}">${r[11]==null?'—':fmtPct(r[11])}</td>
                <td class="num">${fmtInt(r[7])}</td>
                <td class="num">${fmtINR(r[8])}</td>
                <td class="num">${fmtInt(r[9])}</td>
                <td>${(r[10]&1)?'<span class="chip amber">REVIEW</span>':'<span class="chip green">VALID</span>'}</td>
              </tr>`).join('')}
          </tbody>
        </table>`;
    };
    drawSec();

    pane.querySelectorAll('#secExGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      pane.querySelectorAll('#secExGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.secEx = b.dataset.val; drawSec();
    }));
    pane.querySelectorAll('#secTypeGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      pane.querySelectorAll('#secTypeGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.secChartType = b.dataset.val; drawSec();
    }));
    pane.querySelectorAll('#secRangeGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      pane.querySelectorAll('#secRangeGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.secRange = b.dataset.val; drawSec();
    }));
    pane.querySelectorAll('[data-sma]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.sma; state.secSma[k] = !state.secSma[k]; b.classList.toggle('active', state.secSma[k]); drawSec();
    }));

    const loadFc = async () => {
      const body = document.getElementById('secFcBody');
      if (!body) return;
      body.innerHTML = `<div class="loading-sub" style="padding:20px 0">Simulating 600 forward price paths…</div>`;
      const exQ = isDual ? state.secEx : m.ex;
      let r, fc = null;
      try {
        r = await fetch(`/api/forecast/${secId}?exchange=${encodeURIComponent(exQ)}&days=${state.secFcDays}&sims=600&lookback=${state.secFcLookback}`);
        fc = await r.json();
      } catch (_) {
        r = null;
      }
      if (!r || !r.ok || !fc || fc.error) {
        const isUnavailable = r && r.status === 503;
        const msg = (fc && fc.error) ? fc.error : 'Forecast unavailable for this security.';
        body.innerHTML = `
          <div class="unavailable-panel">
            <div class="unavailable-icon">${ICONS.shield}</div>
            <div class="unavailable-title">${isUnavailable ? 'Monte Carlo Forecast Temporarily Unavailable' : 'Forecast Unavailable'}</div>
            <div class="unavailable-desc">${esc(msg)}</div>
            ${isUnavailable ? `<div class="unavailable-meta">HTTP 503 · No forecast data fabricated</div>` : ''}
          </div>`;
        return;
      }
      const chgP10 = (fc.endBearP10 / fc.lastClose - 1) * 100;
      const chgP50 = (fc.endMedianP50 / fc.lastClose - 1) * 100;
      const chgP90 = (fc.endBullP90 / fc.lastClose - 1) * 100;
      body.innerHTML = `
        <div class="sec-metrics-strip sec-metrics-strip-3" style="margin-bottom:12px">
          <div class="mini-metric"><div class="ml">Bear (P10)</div><div class="mv neg">₹${fc.endBearP10.toLocaleString('en-IN',{maximumFractionDigits:2})}</div><div class="mono neg" style="font-size:10.5px">${fmtPct(chgP10)}</div></div>
          <div class="mini-metric"><div class="ml">Median (P50)</div><div class="mv amber">₹${fc.endMedianP50.toLocaleString('en-IN',{maximumFractionDigits:2})}</div><div class="mono amber" style="font-size:10.5px">${fmtPct(chgP50)}</div></div>
          <div class="mini-metric"><div class="ml">Bull (P90)</div><div class="mv pos">₹${fc.endBullP90.toLocaleString('en-IN',{maximumFractionDigits:2})}</div><div class="mono pos" style="font-size:10.5px">${fmtPct(chgP90)}</div></div>
          <div class="mini-metric"><div class="ml">P(Higher)</div><div class="mv">${fc.probHigherPct.toFixed(1)}%</div></div>
          <div class="mini-metric"><div class="ml">Ann. Volatility</div><div class="mv">${fc.annualizedVolPct.toFixed(1)}%</div></div>
          <div class="mini-metric"><div class="ml">80% Cone Test</div><div class="mv">${fc.backtest80PctCoverage != null ? fc.backtest80PctCoverage + '%' : 'N/A'}</div></div>
        </div>
        <div class="chart-box" style="min-height:320px" id="secFcChart"></div>
        <div style="margin-top:8px;font-size:11.5px;color:var(--muted);display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <span>Calibrated on <strong>${fc.cleanReturns}</strong> clean daily log returns (model drift: <span class="mono">${fmtPct(fc.modelAnnualDriftPct)}</span>/yr, shrunk toward 6% market prior).</span>
          <span>${fc.excludedJumps > 0 ? `<span class="chip amber">${fc.excludedJumps} split/jump day${fc.excludedJumps>1?'s':''} filtered</span>` : `<span class="chip green">0 unadjusted jump days</span>`}</span>
        </div>`;
      SVCharts.stockForecastCone('secFcChart', fc);
    };
    loadFc();
    pane.querySelectorAll('#fcHorizonGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      pane.querySelectorAll('#fcHorizonGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.secFcDays = parseInt(b.dataset.days, 10); loadFc();
    }));
    pane.querySelectorAll('#fcLookbackGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      pane.querySelectorAll('#fcLookbackGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.secFcLookback = parseInt(b.dataset.lb, 10); loadFc();
    }));
  }

  // ================= PAGE 6: DATA QUALITY =================
  function renderQuality() {
    const D = state.data;
    const K = D.kpis;
    const validPct = (K.validRows / K.totalRows * 100).toFixed(4);

    document.getElementById('page-quality').innerHTML = `
      <div class="callout emerald">
        <div class="callout-icon">${ICONS.check}</div>
        <div>
          <div class="callout-title">Dataset Integrity: ${validPct}% Valid OHLC Records · 0 Malformed CSV Rows</div>
          <div class="callout-body">
            Out of <strong>${fmtInt(K.totalRows)}</strong> records spanning <strong>${fmtInt(K.uniqueSourceFiles)}</strong> Bhavcopy files,
            <strong>${fmtInt(K.validRows)}</strong> pass all OHLC consistency checks. Only <strong>${fmtInt(K.dqAlerts)}</strong> rows (${(K.dqAlerts/K.totalRows*100).toFixed(4)}%)
            are flagged <span class="mono">REVIEW_OHLC</span>, and all ${fmtInt(K.dqAlerts)} are inspectable below.
          </div>
        </div>
      </div>

      ${K.dateMismatchRows > 0 ? `
      <div class="callout ${K.datesCorrected ? 'emerald' : ''}">
        <div class="callout-icon">${K.datesCorrected ? ICONS.check : ICONS.shield}</div>
        <div>
          <div class="callout-title">Forensic Audit ${K.datesCorrected ? 'Resolved' : 'Finding'}: ${fmtInt(K.dateMismatchRows)} Rows ${K.datesCorrected ? 'Corrected' : 'Have Date Mismatch'} Between <span class="mono">STANDARD_TRADE_DATE</span> and <span class="mono">SOURCE_FILE</span></div>
          <div class="callout-body">
            Detected across <strong>${fmtInt(K.dateMismatchFiles)}</strong> <span class="mono">NEW_34_COL</span> files (e.g., <span class="mono">bse_20240708.csv</span> stored as <span class="mono">2024-08-07</span> — a DD/MM vs MM/DD parsing swap).
            ${K.datesCorrected ? '<strong>StockVision has automatically corrected all dates from verified <span class="mono">SOURCE_FILE</span> filenames</strong> in its analytics store and forecasts without altering your original CSV in Downloads.' : 'Inspect the sample mismatches table below before running event studies around those dates.'}
          </div>
        </div>
      </div>` : ''}

      <div class="grid-12-8">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Source Format Schema Evolution (2015–2026)</h2><div class="card-sub">Transition from legacy BSE/NSE Bhavcopy layouts to SEBI's unified NEW_34_COL (UDiFF) standard</div></div></div>
          <div class="chart-box" id="dqFormatChart"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">OHLC Anomaly Breakdown</h2><div class="card-sub">${fmtInt(K.dqAlerts)} flagged records by validation rule</div></div></div>
          <div class="chart-box" id="dqReasonDonut"></div>
        </div>
      </div>

      <div class="card mb-18">
        <div class="card-head"><div><h2 class="card-title">30-Column Completeness Audit</h2><div class="card-sub">Non-empty fill rate (%) across all 17,326,735 rows</div></div></div>
        <div class="chart-box" style="min-height:580px" id="dqCompletenessChart"></div>
      </div>

      ${D.dateMismatchSamples.length ? `
      <div class="card mb-18">
        <div class="card-head"><div><h2 class="card-title">Date Mismatch Audit Samples (${fmtInt(K.dateMismatchFiles)} affected files)</h2><div class="card-sub">Comparing parsed STANDARD_TRADE_DATE against date encoded in SOURCE_FILE filename</div></div></div>
        <div class="table-wrap scroll-y" style="max-height:280px">
          <table class="data-table">
            <thead><tr><th>Exchange</th><th>Source Format</th><th>Source File</th><th>Date in Filename</th><th>Parsed STANDARD_TRADE_DATE</th><th>Sample Security Key</th></tr></thead>
            <tbody>
              ${D.dateMismatchSamples.map(s => `
                <tr>
                  <td>${exChip(s.ex)}</td>
                  <td><span class="chip slate">${esc(s.fmt)}</span></td>
                  <td class="mono">${esc(s.file)}</td>
                  <td class="mono pos">${esc(s.fileDate)}</td>
                  <td class="mono amber">${esc(s.stdDate)}</td>
                  <td class="mono muted">${esc(s.key)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>` : ''}

      <div id="dqIntegrationTables" class="mb-18"></div>

      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">OHLC Anomaly Explorer (All ${fmtInt(D.anomalies.length)} Flagged Records)</h2>
            <div class="card-sub">Filter every REVIEW_OHLC record from final_dataset.csv by exchange, reason, or search term</div>
          </div>
          <div class="ctrl-row">
            <input type="text" class="input" id="anomSearch" placeholder="Filter symbol / name / file…" style="width:190px" />
            <select class="select" id="anomEx">
              <option value="ALL">All Exchanges</option>
              <option value="BSE">BSE</option>
              <option value="NSE">NSE</option>
            </select>
            <select class="select" id="anomReason">
              <option value="ALL">All Reasons</option>
              ${D.anomalyReasons.map(r => `<option value="${esc(r.key)}">${esc(r.key)} (${r.rows})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="table-wrap scroll-y" id="anomTableWrap"></div>
      </div>
    `;

    // Stacked format chart
    const years = [...new Set(D.formatYear.map(x => x.year))].sort();
    const fmts = [...new Set(D.formatYear.map(x => x.fmt))];
    SVCharts.stackedFormatYear('dqFormatChart', years.map(String), fmts.map(f => ({
      name: f,
      values: years.map(y => ((D.formatYear.find(x => x.year === y && x.fmt === f) || {}).rows || 0)),
    })));

    SVCharts.shareDonut('dqReasonDonut',
      D.anomalyReasons.map(r => r.key),
      D.anomalyReasons.map(r => r.rows),
      [SVCharts.C.amber, SVCharts.C.red, SVCharts.C.violet],
      `${K.dqAlerts}\nFLAGS`
    );

    // Completeness bar colored by fill tier
    const compColors = D.completeness.map(c => c.fillPct >= 99 ? SVCharts.C.emerald : (c.fillPct >= 50 ? SVCharts.C.blue : (c.fillPct > 0 ? SVCharts.C.amber : SVCharts.C.slate)));
    SVCharts.hBar('dqCompletenessChart', D.completeness.map(c => c.col), D.completeness.map(c => c.fillPct), compColors, 'pct');

    // Filterable anomaly table
    const renderAnoms = () => {
      const q = state.anomQuery.trim().toUpperCase();
      const rows = D.anomalies.filter(a => {
        if (state.anomFilterEx !== 'ALL' && a.ex !== state.anomFilterEx) return false;
        if (state.anomFilterReason !== 'ALL' && a.reason !== state.anomFilterReason) return false;
        if (q && !(a.key + ' ' + a.sym + ' ' + a.name + ' ' + a.file).toUpperCase().includes(q)) return false;
        return true;
      });
      document.getElementById('anomTableWrap').innerHTML = `
        <table class="data-table compact">
          <thead><tr><th>Date</th><th>Ex</th><th>Security</th><th>Reason</th><th class="num">Open</th><th class="num">High</th><th class="num">Low</th><th class="num">Close</th><th class="num">Volume</th><th>Source</th></tr></thead>
          <tbody>
            ${rows.map(a => `
              <tr>
                <td class="mono">${a.date}</td>
                <td>${exChip(a.ex)}</td>
                <td><div class="sym-cell"><span class="sym-main">${esc(a.sym || a.key)}</span><span class="sym-sub">${esc(a.name)}</span></div></td>
                <td><span class="chip amber">${esc(a.reason)}</span></td>
                <td class="num">${a.o.toFixed(2)}</td>
                <td class="num">${a.h.toFixed(2)}</td>
                <td class="num">${a.l.toFixed(2)}</td>
                <td class="num"><strong>${a.c.toFixed(2)}</strong></td>
                <td class="num">${fmtInt(a.vol)}</td>
                <td class="mono muted">${esc(a.file)}</td>
              </tr>`).join('') || `<tr><td colspan="10" style="text-align:center;padding:24px;color:var(--muted)">No matching anomalies.</td></tr>`}
          </tbody>
        </table>`;
    };
    renderAnoms();
    document.getElementById('anomSearch').addEventListener('input', e => { state.anomQuery = e.target.value; renderAnoms(); });
    document.getElementById('anomEx').addEventListener('change', e => { state.anomFilterEx = e.target.value; renderAnoms(); });
    document.getElementById('anomReason').addEventListener('change', e => { state.anomFilterReason = e.target.value; renderAnoms(); });

    // Load real analytics CSVs (master matching, missing identifiers, source format summary)
    ensureAnalytics().then(A => {
      const box = document.getElementById('dqIntegrationTables');
      if (!box || !A) return;
      const mm = A.masterMatching || [];
      const mi = A.missingIdentifiers || [];
      const sf = A.sourceFormatSummary || [];
      box.innerHTML = `
        <div class="grid-2">
          <div class="card">
            <div class="card-head"><div><h2 class="card-title">Historical Master Matching</h2><div class="card-sub">From <span class="mono">historical_master_matching.csv</span></div></div></div>
            <div class="table-wrap">
              <table class="data-table compact">
                <thead><tr><th>Ex</th><th>Format</th><th class="num">Total</th><th class="num">Matched</th><th class="num">Match Rate</th></tr></thead>
                <tbody>
                  ${mm.map(r => `<tr>
                    <td>${exChip(r.EXCHANGE)}</td>
                    <td><span class="chip slate">${esc(r.SOURCE_FORMAT)}</span></td>
                    <td class="num">${fmtInt(Number(r.TOTAL_RECORDS))}</td>
                    <td class="num">${fmtInt(Number(r.MATCHED_RECORDS))}</td>
                    <td class="num"><span class="chip ${Number(r.MATCH_RATE_PERCENT)>=90?'green':'amber'}">${Number(r.MATCH_RATE_PERCENT).toFixed(2)}%</span></td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><div><h2 class="card-title">Missing Identifiers Audit</h2><div class="card-sub">From <span class="mono">historical_missing_identifiers.csv</span></div></div></div>
            <div class="table-wrap">
              <table class="data-table compact">
                <thead><tr><th>Ex</th><th class="num">Symbol</th><th class="num">Code</th><th class="num">ISIN</th><th class="num">Segment</th><th class="num">InstType</th></tr></thead>
                <tbody>
                  ${mi.map(r => `<tr>
                    <td>${exChip(r.EXCHANGE)}</td>
                    <td class="num">${fmtShort(Number(r.MISSING_SYMBOL))}</td>
                    <td class="num">${fmtShort(Number(r.MISSING_SECURITY_CODE))}</td>
                    <td class="num">${fmtShort(Number(r.MISSING_ISIN))}</td>
                    <td class="num">${fmtShort(Number(r.MISSING_SEGMENT))}</td>
                    <td class="num">${fmtShort(Number(r.MISSING_INSTRUMENT_TYPE))}</td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
            <div style="margin-top:12px">
              <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);margin-bottom:6px">Unique Identifiers by Source Format</div>
              <div class="table-wrap">
                <table class="data-table compact">
                  <thead><tr><th>Ex</th><th>Format</th><th class="num">Symbols</th><th class="num">Codes</th><th class="num">ISINs</th></tr></thead>
                  <tbody>
                    ${sf.map(r => `<tr>
                      <td>${exChip(r.EXCHANGE)}</td>
                      <td class="mono muted">${esc(r.SOURCE_FORMAT)}</td>
                      <td class="num">${fmtInt(Number(r.SYMBOLS))}</td>
                      <td class="num">${fmtInt(Number(r.SECURITY_CODES))}</td>
                      <td class="num">${fmtInt(Number(r.ISINS))}</td>
                    </tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>`;
    });
  }

  // ================= PAGE 7: MARKET INSIGHTS =================
  function renderInsights() {
    const D = state.data;
    const K = D.kpis;
    const bse = D.exchanges.find(x => x.key === 'BSE');
    const nse = D.exchanges.find(x => x.key === 'NSE');
    const nseTurnShare = (nse.turnover / (bse.turnover + nse.turnover) * 100).toFixed(1);
    const nse2015 = D.yearExchange.find(x => x.year === 2015 && x.ex === 'NSE').rows;
    const nse2026 = D.yearExchange.find(x => x.year === 2026 && x.ex === 'NSE').rows;
    const bse2015 = D.yearExchange.find(x => x.year === 2015 && x.ex === 'BSE').rows;
    const bse2026 = D.yearExchange.find(x => x.year === 2026 && x.ex === 'BSE').rows;
    const nseGrowth = ((nse2026 - nse2015) / nse2015 * 100).toFixed(0);
    const bseGrowth = ((bse2026 - bse2015) / bse2015 * 100).toFixed(0);

    const insights = [
      { k: 'LIQUIDITY CONCENTRATION', t: 'Extreme Pareto Concentration in Indian Equities', p: `Out of ${fmtInt(K.uniqueKeys)} unique security keys traded between 2015 and 2026, just the Top 50 stocks account for ${K.paretoTop50Pct.toFixed(1)}% of all cash-market turnover — and the Top 500 capture ${K.paretoTop500Pct.toFixed(1)}%.`, m: `Top 10: ${K.paretoTop10Pct.toFixed(1)}% · Top 50: ${K.paretoTop50Pct.toFixed(1)}%` },
      { k: 'VENUE DOMINANCE', t: `NSE Captures ${nseTurnShare}% of Cumulative Turnover With Fewer Rows`, p: `While BSE logs ${fmtShort(bse.rows)} records (${(bse.rows/K.totalRows*100).toFixed(1)}% of total rows) due to a larger universe of small-cap & SME listings, NSE dominates institutional cash-market value.`, m: `NSE ₹${Math.round(nse.turnover/nse.trades).toLocaleString('en-IN')}/trade vs BSE ₹${Math.round(bse.turnover/bse.trades).toLocaleString('en-IN')}/trade` },
      { k: 'MARKET EXPANSION', t: 'Listing & Participation Velocity Accelerated Post-2020', p: `Annual traded security-day records surged from ${fmtShort(nse2015)} (2015) to ${fmtShort(nse2026)} (2026) on NSE (+${nseGrowth}%), outpacing BSE's growth (+${bseGrowth}%) from ${fmtShort(bse2015)} to ${fmtShort(bse2026)}.`, m: `NSE +${nseGrowth}% · BSE +${bseGrowth}%` },
      { k: 'SCHEMA & IDENTITY', t: 'Cross-Format Security Linking Bridges Legacy & UDiFF Data', p: `In 2024, Indian exchanges transitioned to SEBI's unified 34-column UDiFF Bhavcopy format (NEW_34_COL), switching BSE identifiers from numeric codes to ISINs. StockVision automatically links ${fmtInt(K.linkedOldBseCount)} legacy BSE codes to their modern ISINs.`, m: `${fmtInt(K.linkedOldBseCount)} legacy BSE codes mapped` },
      { k: 'DATA HYGIENE', t: '99.9976% Clean OHLC Integrity Across 12 Years', p: `Only ${fmtInt(K.dqAlerts)} of ${fmtInt(K.totalRows)} records trigger REVIEW_OHLC flags (led by LOW_ABOVE_CLOSE & HIGH_BELOW_CLOSE rounding/settlement artifacts). Zero rows are structurally malformed.`, m: `${fmtInt(K.dqAlerts)} anomalies flagged` },
      { k: 'ASSET CLASS PROFILE', t: 'Pure Cash/Spot Market Dataset (Zero F&O)', p: `100% of OPEN_INTEREST and CHANGE_IN_OPEN_INTEREST columns are blank across all 17.33M records. Dashboard metrics are therefore cleanly focused on equity & cash-market analytics without derivative distortions.`, m: `${fmtInt(K.uniqueDates)} trading dates · 0 F&O rows` },
    ];

    document.getElementById('page-insights').innerHTML = `
      <div class="insight-grid">
        ${insights.map((ins, i) => `
          <div class="insight-card">
            <div class="insight-num">0${i+1}</div>
            <div>
              <div class="insight-kicker">${esc(ins.k)}</div>
              <div class="insight-title">${esc(ins.t)}</div>
              <p class="insight-text">${esc(ins.p)}</p>
              <span class="insight-metric">${esc(ins.m)}</span>
            </div>
          </div>`).join('')}
      </div>

      <div class="grid-8-12">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Pareto Turnover Concentration</h2><div class="card-sub">% of 12-year cumulative turnover held by top N securities</div></div></div>
          <div class="chart-box" id="insParetoChart"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Liquidity vs Volatility Map (Top 35 Securities)</h2><div class="card-sub">Bubble size represents total executed trades; click leaderboard below to chart</div></div></div>
          <div class="chart-box" id="insScatterChart"></div>
        </div>
      </div>

      <div class="card mb-18">
        <div class="card-head"><div><h2 class="card-title">Top 35 Most Liquid Securities (2015–2026)</h2><div class="card-sub">Ranked by cumulative 12-year turnover · Click any row to open Security Explorer</div></div></div>
        <div class="table-wrap scroll-y">
          <table class="data-table">
            <thead><tr><th>#</th><th>Security</th><th>Ex</th><th class="num">12Y Turnover</th><th class="num">Total Volume (M)</th><th class="num">Total Trades</th><th class="num">Avg |Return|</th><th class="num">Last Close</th><th class="num">Records</th></tr></thead>
            <tbody>
              ${D.topSecurities.map((s, i) => `
                <tr class="clickable" data-secid="${s.id}">
                  <td class="mono muted">${i+1}</td>
                  <td><div class="sym-cell"><span class="sym-main">${esc(s.sym || s.key)}</span><span class="sym-sub">${esc(s.name)}</span></div></td>
                  <td>${exChip(s.ex)}</td>
                  <td class="num">${fmtCr(s.turnCr)}</td>
                  <td class="num">${fmtInt(s.volM)} M</td>
                  <td class="num">${fmtShort(s.trd)}</td>
                  <td class="num">${s.avgAbsRet.toFixed(2)}%</td>
                  <td class="num">₹ ${s.lc.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td class="num">${fmtInt(s.rows)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div id="insGalleryMount"></div>
    `;

    SVCharts.paretoBar('insParetoChart', ['Top 10','Top 50','Top 100','Top 500'],
      [K.paretoTop10Pct, K.paretoTop50Pct, K.paretoTop100Pct, K.paretoTop500Pct]);
    SVCharts.liquidityScatter('insScatterChart', D.topSecurities);
    document.querySelectorAll('#page-insights tr.clickable').forEach(tr =>
      tr.addEventListener('click', () => openSecurity(parseInt(tr.dataset.secid, 10))));

    // Load real EDA insights text & 7 PNG visualization charts
    ensureAnalytics().then(A => {
      const mount = document.getElementById('insGalleryMount');
      if (!mount || !A) return;
      mount.innerHTML = `
        ${A.edaInsightsText ? `
        <div class="card mb-18">
          <div class="card-head"><div><h2 class="card-title">Verified EDA Insights Report</h2><div class="card-sub">Loaded directly from <span class="mono">stockvision_eda_insights.txt</span></div></div></div>
          <pre class="eda-pre">${esc(A.edaInsightsText)}</pre>
        </div>` : ''}
        ${A.charts && A.charts.length ? `
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Archived Analytics Visualizations (${A.charts.length} PNG Charts)</h2><div class="card-sub">Click any chart from <span class="mono">analytics/visualizations/</span> to enlarge</div></div></div>
          <div class="gallery-grid">
            ${A.charts.map(c => `
              <div class="gallery-card" data-limg="${esc(c.url)}" data-ltitle="${esc(c.title)}">
                <img src="${esc(c.url)}" alt="${esc(c.title)}" loading="lazy" />
                <div class="gallery-cap">${esc(c.title)}<span>ZOOM ↗</span></div>
              </div>`).join('')}
          </div>
        </div>` : ''}`;
      mount.querySelectorAll('.gallery-card').forEach(card => card.addEventListener('click', () => {
        document.getElementById('lightboxImg').src = card.dataset.limg;
        document.getElementById('lightboxTitle').textContent = card.dataset.ltitle;
        document.getElementById('chartLightbox').hidden = false;
      }));
    });
  }

  // ================= PAGE 8: MARKET OUTLOOK (FORECAST) =================
  async function renderOutlook() {
    const el = document.getElementById('page-outlook');
    el.innerHTML = `<div class="card"><div class="loading-screen" style="min-height:360px"><div class="spinner"></div><div class="loading-title">Computing 2027–2029 Market Outlook</div><div class="loading-sub">Running damped log-linear models, seasonal decomposition &amp; walk-forward backtests…</div></div></div>`;

    let O = state.outlookData;
    if (!O) {
      const res = await fetch('/api/outlook?v=3', { cache: 'no-store' });
      if (!res.ok) {
        el.innerHTML = `<div class="card"><div class="modal-empty">Could not load Market Outlook forecast engine.</div></div>`;
        return;
      }
      O = await res.json();
      state.outlookData = O;
    }

    const fc27 = O.forecasts.turnoverAll.base[0];
    const fc29 = O.forecasts.turnoverAll.base[2];
    const bt = O.backtestAnnual;
    const mbt = O.monthlyTurnover.backtest;

    el.innerHTML = `
      <div class="callout">
        <div class="callout-icon">${ICONS.shield}</div>
        <div>
          <div class="callout-title">Probabilistic Statistical Projections — Not Financial Advice</div>
          <div class="callout-body">
            ${esc(O.methodology.disclaimer)} Market-wide turnover and participation trends are modeled from <strong>date-corrected</strong> 2015–${O.lastYear} data (${O.methodology.datesCorrected ? '444 swapped NEW_34_COL files fixed via SOURCE_FILE' : 'raw dates'}). Individual stock Monte Carlo scenario cones are available inside <strong>Security Explorer</strong>.
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        ${kpiCard({ label:`${fc27.year} Base Turnover Forecast`, value:`₹ ${fc27.base.toLocaleString('en-IN',{maximumFractionDigits:1})}L Cr`, icon:'rupee', accent:'linear-gradient(90deg,#8b5cf6,#a78bfa)', glow:'rgba(139,92,246,0.2)', iconBg:'rgba(139,92,246,0.16)', iconColor:'#c4b5fd', footLeft:`Bear ₹${fc27.bear.toFixed(0)}L · Bull ₹${fc27.bull.toFixed(0)}L`, chipText:`CAGR ${O.forecasts.turnoverAll.cagrHist}%`, chipClass:'violet' })}
        ${kpiCard({ label:`${fc29.year} Base Turnover Forecast`, value:`₹ ${fc29.base.toLocaleString('en-IN',{maximumFractionDigits:1})}L Cr`, icon:'nse', accent:'linear-gradient(90deg,#06b6d4,#38bdf8)', glow:'rgba(6,182,212,0.2)', iconBg:'rgba(6,182,212,0.16)', iconColor:'#67e8f9', footLeft:`Bear ₹${fc29.bear.toFixed(0)}L · Bull ₹${fc29.bull.toFixed(0)}L`, chipText:'3Y Horizon', chipClass:'cyan' })}
        ${kpiCard({ label:'Backtest Error (Annual)', value: bt ? `${bt.turnover.mape.toFixed(1)}%` : 'N/A', icon:'check', accent:'linear-gradient(90deg,#10b981,#34d399)', glow:'rgba(16,185,129,0.2)', iconBg:'rgba(16,185,129,0.16)', iconColor:'#34d399', footLeft: bt ? `Held-out ${bt.testYears.join(' & ')} MAPE` : '—', chipText: bt ? `Rows ${bt.rows.mape}%` : '', chipClass:'green' })}
        ${kpiCard({ label:'Backtest Error (Monthly)', value: mbt ? `${mbt.mape.toFixed(1)}%` : 'N/A', icon:'cal', accent:'linear-gradient(90deg,#3b82f6,#60a5fa)', glow:'rgba(59,130,246,0.18)', iconBg:'rgba(59,130,246,0.15)', iconColor:'#93c5fd', footLeft:'Last 12M out-of-sample MAPE', chipText:`RMSE ₹${mbt ? Math.round(mbt.rmse).toLocaleString('en-IN') : '—'} Cr`, chipClass:'blue' })}
      </div>

      <div class="card mb-18">
        <div class="card-head">
          <div>
            <h2 class="card-title">Annual Market Projection (2015–2029)</h2>
            <div class="card-sub">Damped log-linear trend (φ = 0.88) with 80% (Bear–Bull) &amp; 90% (P05–P95) residual uncertainty bands</div>
          </div>
          <div class="seg-group" id="olMetricGroup">
            <button class="seg-btn active" data-m="turnoverAll">Turnover (₹L Cr)</button>
            <button class="seg-btn" data-m="turnoverNse">NSE Turnover</button>
            <button class="seg-btn" data-m="turnoverBse">BSE Turnover</button>
            <button class="seg-btn" data-m="tradesAll">Trades (B)</button>
            <button class="seg-btn" data-m="rowsAll">Records (M)</button>
          </div>
        </div>
        <div class="chart-box tall" id="olAnnualChart"></div>
      </div>

      <div class="grid-12-8">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">24-Month Seasonal Turnover Forecast</h2><div class="card-sub">Trailing 5Y actual monthly turnover + multiplicative seasonal projection (₹ Cr)</div></div></div>
          <div class="chart-box" id="olMonthlyChart"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Monthly Seasonality Factor</h2><div class="card-sub">Historical turnover deviation (%) relative to annual trend</div></div></div>
          <div class="chart-box" id="olSeasonChart"></div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Out-of-Sample Monthly Backtest</h2><div class="card-sub">Model trained before last 12 months vs actual observed turnover (MAPE: ${mbt ? mbt.mape.toFixed(1) + '%' : '—'})</div></div></div>
          <div class="chart-box" id="olBtChart"></div>
        </div>

        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Projected Annual Scenarios (2027–2029)</h2><div class="card-sub">Total cash-market turnover (₹ Lakh Cr) &amp; projected exchange split</div></div></div>
          <div class="table-wrap">
            <table class="data-table compact">
              <thead><tr><th>Year</th><th class="num">Bear</th><th class="num">Base</th><th class="num">Bull</th><th class="num">NSE %</th><th class="num">BSE %</th></tr></thead>
              <tbody>
                ${O.forecasts.turnoverAll.base.map((r, i) => {
                  const sh = O.exchangeShareForecast[i] || {};
                  return `<tr>
                    <td class="mono"><strong>${r.year}</strong></td>
                    <td class="num neg">₹${r.bear.toFixed(1)}L</td>
                    <td class="num amber"><strong>₹${r.base.toFixed(1)}L</strong></td>
                    <td class="num pos">₹${r.bull.toFixed(1)}L</td>
                    <td class="num"><span class="chip cyan">${sh.nseSharePct}%</span></td>
                    <td class="num"><span class="chip blue">${sh.bseSharePct}%</span></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          ${bt ? `
          <div style="margin-top:14px">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);margin-bottom:8px">Annual Walk-Forward Backtest (Trained 2015–${O.lastYear-2})</div>
            <div class="table-wrap">
              <table class="data-table compact">
                <thead><tr><th>Year</th><th class="num">Actual Turnover</th><th class="num">Predicted</th><th class="num">80% Band</th><th class="num">Error</th></tr></thead>
                <tbody>
                  ${bt.testYears.map((y, i) => {
                    const a = bt.turnover.actual[i], p = bt.turnover.predicted[i];
                    const err = (p - a) / a * 100;
                    return `<tr>
                      <td class="mono">${y}</td>
                      <td class="num">₹ ${a.toFixed(1)}L Cr</td>
                      <td class="num">₹ ${p.toFixed(1)}L Cr</td>
                      <td class="num muted">${bt.turnover.bear[i].toFixed(0)}–${bt.turnover.bull[i].toFixed(0)}</td>
                      <td class="num ${Math.abs(err)<=15?'pos':'amber'}">${fmtPct(err)}</td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>` : ''}
        </div>
      </div>
    `;

    const drawAnnual = () => {
      const m = state.outlookMetric;
      const map = {
        turnoverAll: { vals: O.history.turnoverAllLCr, fc: O.forecasts.turnoverAll.base, unit: '₹ Lakh Crore', fmt: 'lcr' },
        turnoverNse: { vals: O.history.turnoverNseLCr, fc: O.forecasts.turnoverNse.base, unit: '₹ Lakh Crore', fmt: 'lcr' },
        turnoverBse: { vals: O.history.turnoverBseLCr, fc: O.forecasts.turnoverBse.base, unit: '₹ Lakh Crore', fmt: 'lcr' },
        tradesAll:   { vals: O.history.tradesAllB,     fc: O.forecasts.tradesAll.base,   unit: 'Billion Trades', fmt: 'b' },
        rowsAll:     { vals: O.history.rowsAllM,       fc: O.forecasts.rowsAll.base,     unit: 'Million Records', fmt: 'm' },
      };
      const cfg = map[m];
      SVCharts.outlookAnnualFan('olAnnualChart', O.years, cfg.vals, cfg.fc, cfg.unit, cfg.fmt);
    };
    drawAnnual();
    document.querySelectorAll('#olMetricGroup .seg-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#olMetricGroup .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); state.outlookMetric = b.dataset.m; drawAnnual();
    }));

    SVCharts.outlookMonthlyFan('olMonthlyChart', O.monthlyTurnover.hist, O.monthlyTurnover.forecast);
    SVCharts.outlookSeasonalityBar('olSeasonChart', O.monthlyTurnover.seasonalIndex);
    if (mbt) SVCharts.outlookBacktestChart('olBtChart', mbt.months, mbt.actual, mbt.predicted);
  }

  // ================= INTEGRATION LOADERS =================
  async function ensureAnalytics() {
    if (state.analyticsSummary) return state.analyticsSummary;
    try {
      const r = await fetch('/api/analytics/summary?v=5', { cache: 'no-store' });
      if (!r.ok) return null;
      state.analyticsSummary = await r.json();
      return state.analyticsSummary;
    } catch (_) { return null; }
  }
  async function ensureMlMetrics() {
    if (state.mlMetrics) return state.mlMetrics;
    try {
      const r = await fetch('/api/ml/metrics?v=5', { cache: 'no-store' });
      if (!r.ok) return null;
      state.mlMetrics = await r.json();
      return state.mlMetrics;
    } catch (_) { return null; }
  }

  // ================= PAGE: AI STOCK PREDICTIONS =================
  async function renderPredictions() {
    const el = document.getElementById('page-predictions');
    el.innerHTML = `<div class="card"><div class="loading-screen" style="min-height:340px"><div class="spinner"></div><div class="loading-sub">Loading verified model predictions…</div></div></div>`;
    const M = await ensureMlMetrics();
    const res = await fetch('/api/ml/predictions?status=ALL&v=5', { cache: 'no-store' });
    const P = await res.json();
    state.mlPreds = P;
    const S = P.summary || {};

    el.innerHTML = `
      <div class="callout">
        <div class="callout-icon">${ICONS.shield}</div>
        <div>
          <div class="callout-title">Model-Generated Next-Session Estimates — Not Live Prices or Financial Advice</div>
          <div class="callout-body">
            Loaded directly from <strong><span class="mono">stockvision_predictions.csv</span></strong> generated by <strong>${esc(S.model || 'HistGradientBoostingRegressor')}</strong>.
            Latest available market data date: <strong class="mono">${esc(P.latest_data_date || '2026-12-24')}</strong>.
            Stale predictions are excluded by default (<span class="mono">${S.stale_count || 0}</span> stale in file). Positive estimates are <strong>not</strong> guaranteed BUY recommendations.
            ${M && M.exchanges_covered && !M.exchanges_covered.BSE ? '<strong>Note:</strong> The saved prediction file currently covers <strong>NSE</strong> securities only (0 BSE predictions).' : ''}
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        ${kpiCard({ label:'Fresh Predictions', value:fmtInt(S.fresh_count), icon:'layers', accent:'linear-gradient(90deg,#10b981,#34d399)', glow:'rgba(16,185,129,0.2)', iconBg:'rgba(16,185,129,0.16)', iconColor:'#34d399', footLeft:`${S.bullish_count} Positive · ${S.bearish_count} Negative`, chipText:'FRESH ONLY', chipClass:'green' })}
        ${kpiCard({ label:'Model Dir. Accuracy', value:`${(S.directional_accuracy_pct||0).toFixed(2)}%`, icon:'check', accent:'linear-gradient(90deg,#3b82f6,#60a5fa)', glow:'rgba(59,130,246,0.2)', iconBg:'rgba(59,130,246,0.16)', iconColor:'#60a5fa', footLeft:'Chronological test set', chipText:`${fmtInt(M?M.testing_records:0)} rows`, chipClass:'blue' })}
        ${kpiCard({ label:'Batch Hit Rate', value: S.actual_dir_accuracy_pct != null ? `${S.actual_dir_accuracy_pct.toFixed(1)}%` : 'N/A', icon:'nse', accent:'linear-gradient(90deg,#06b6d4,#38bdf8)', glow:'rgba(6,182,212,0.2)', iconBg:'rgba(6,182,212,0.16)', iconColor:'#67e8f9', footLeft:`Evaluated vs CSV target_return`, chipText:`${S.actual_eval_count || 0} rows`, chipClass:'cyan' })}
        ${kpiCard({ label:'High-Volatility Flags', value:fmtInt(S.high_vol_count), icon:'shield', accent:'linear-gradient(90deg,#d97706,#f59e0b)', glow:'rgba(245,158,11,0.2)', iconBg:'rgba(245,158,11,0.16)', iconColor:'#fbbf24', footLeft:'|Pred Ret| ≥ 3% or Range ≥ 5%', chipText:'Elevated Risk', chipClass:'amber' })}
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Predicted vs Actual Next-Day Return</h2><div class="card-sub">Green = direction matched actual CSV target_return · Red = missed</div></div></div>
          <div class="chart-box" id="predScatterChart"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Top &amp; Bottom Predicted Movers</h2><div class="card-sub">8 highest and 8 lowest model return estimates (not recommendations)</div></div></div>
          <div class="chart-box" id="predMoversChart"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">AI Prediction Table (<span id="predMatchCount">${P.items.length}</span> Securities)</h2>
            <div class="card-sub">Click any linked row to open its full 12-year OHLCV candlestick chart in Security Explorer</div>
          </div>
          <div class="ctrl-row">
            <input type="text" class="input" id="predSearch" placeholder="Search symbol / name…" style="width:175px" />
            <select class="select" id="predExSel">
              <option value="ALL">All Exchanges</option>
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
            <select class="select" id="predStatusSel">
              <option value="FRESH" selected>Status: FRESH Only</option>
              <option value="ALL">Status: All</option>
              <option value="STALE">Status: STALE Only</option>
            </select>
            <select class="select" id="predSortSel">
              <option value="predicted_return_pct">Sort: Pred. Return %</option>
              <option value="predicted_next_close">Sort: Pred. Close</option>
              <option value="daily_range_pct">Sort: Daily Range</option>
              <option value="actual_return_pct">Sort: Actual Return</option>
              <option value="symbol">Sort: Symbol</option>
            </select>
            <button class="toggle-btn" id="predDirBtn" title="Toggle sort direction">DESC ↓</button>
            <button class="toggle-btn" id="predVolBtn">High Vol Only</button>
          </div>
        </div>
        <div class="table-wrap scroll-y" style="max-height:500px" id="predTableWrap"></div>
      </div>
    `;

    const drawPredTable = async () => {
      const qs = new URLSearchParams({
        q: state.predQ, ex: state.predEx, status: state.predStatus,
        high_vol: state.predHighVol ? '1' : '0',
        sort: state.predSort, dir: state.predDir,
      });
      const r = await fetch('/api/ml/predictions?' + qs.toString(), { cache: 'no-store' });
      const data = await r.json();
      document.getElementById('predMatchCount').textContent = String(data.total);
      SVCharts.predVsActualScatter('predScatterChart', data.items);
      if (data.items.length) SVCharts.predMoversBar('predMoversChart', data.items);

      document.getElementById('predTableWrap').innerHTML = `
        <table class="data-table compact">
          <thead><tr>
            <th>Symbol</th><th>Ex</th><th>Trade → Next</th>
            <th class="num">Cur. Close</th><th class="num">Pred. Close</th>
            <th class="num">Pred. Return</th><th class="num">Actual Return</th>
            <th class="num">Day Range</th><th>Dir. Hit</th><th>Volatility</th><th>Status</th>
          </tr></thead>
          <tbody>
            ${data.items.map(p => `
              <tr class="${p.sec_id != null ? 'clickable' : ''}" ${p.sec_id != null ? `data-psecid="${p.sec_id}"` : ''}>
                <td><div class="sym-cell"><span class="sym-main">${esc(p.symbol)}</span><span class="sym-sub">${esc(p.name)}</span></div></td>
                <td>${exChip(p.exchange)}</td>
                <td class="mono muted">${esc(p.trade_date)} → ${esc(p.next_date)}</td>
                <td class="num">₹${p.current_close.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td>
                <td class="num"><strong>₹${p.predicted_next_close.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></td>
                <td class="num ${p.predicted_return_pct>=0?'pos':'neg'}"><strong>${fmtPct(p.predicted_return_pct)}</strong></td>
                <td class="num ${p.actual_return_pct==null?'muted':(p.actual_return_pct>=0?'pos':'neg')}">${p.actual_return_pct==null?'—':fmtPct(p.actual_return_pct)}</td>
                <td class="num">${p.daily_range_pct.toFixed(2)}%</td>
                <td>${p.dir_hit==null?'<span class="muted">—</span>':(p.dir_hit?'<span class="chip green">HIT</span>':'<span class="chip red">MISS</span>')}</td>
                <td>${p.high_volatility?'<span class="chip amber">HIGH VOL</span>':'<span class="chip slate">Normal</span>'}</td>
                <td><span class="chip ${p.status==='FRESH'?'green':'amber'}">${esc(p.status)}</span></td>
              </tr>`).join('') || `<tr><td colspan="11" style="text-align:center;padding:28px;color:var(--muted)">No matching predictions found for this filter (${state.predEx==='BSE' ? 'saved model predictions CSV currently contains NSE rows only' : 'try widening filters'}).</td></tr>`}
          </tbody>
        </table>`;
      document.querySelectorAll('#predTableWrap tr.clickable').forEach(tr =>
        tr.addEventListener('click', () => openSecurity(parseInt(tr.dataset.psecid, 10))));
    };
    drawPredTable();

    let pDeb;
    document.getElementById('predSearch').addEventListener('input', e => { clearTimeout(pDeb); pDeb = setTimeout(() => { state.predQ = e.target.value; drawPredTable(); }, 160); });
    document.getElementById('predExSel').addEventListener('change', e => { state.predEx = e.target.value; drawPredTable(); });
    document.getElementById('predStatusSel').addEventListener('change', e => { state.predStatus = e.target.value; drawPredTable(); });
    document.getElementById('predSortSel').addEventListener('change', e => { state.predSort = e.target.value; drawPredTable(); });
    document.getElementById('predDirBtn').addEventListener('click', e => {
      state.predDir = state.predDir === 'desc' ? 'asc' : 'desc';
      e.currentTarget.textContent = state.predDir === 'desc' ? 'DESC ↓' : 'ASC ↑';
      drawPredTable();
    });
    document.getElementById('predVolBtn').addEventListener('click', e => {
      state.predHighVol = !state.predHighVol;
      e.currentTarget.classList.toggle('active', state.predHighVol);
      drawPredTable();
    });
  }

  // ================= PAGE: MODEL PERFORMANCE =================
  async function renderModelPerformance() {
    const el = document.getElementById('page-modelperf');
    const M = await ensureMlMetrics();
    if (!M) {
      el.innerHTML = `<div class="card"><div class="modal-empty">Could not load model metrics from backend.</div></div>`;
      return;
    }
    const r = await fetch('/api/ml/predictions?status=FRESH&v=5', { cache: 'no-store' });
    const P = await r.json();
    const totalSplit = (M.training_records || 0) + (M.testing_records || 0);
    const featDesc = {
      ret0: 'Current session daily return (t)',
      ret_lag1: '1-day lagged daily return (t−1)',
      ret_lag2: '2-day lagged daily return (t−2)',
      ret_lag3: '3-day lagged daily return (t−3)',
      ret_lag4: '4-day lagged daily return (t−4)',
      ret_lag5: '5-day lagged daily return (t−5)',
      daily_range: 'Intraday normalized (High − Low) / Close',
      log_volume: 'Natural log of traded share volume',
      ma5_gap: 'Close relative gap vs 5-day moving average',
      ma20_gap: 'Close relative gap vs 20-day moving average',
    };

    el.innerHTML = `
      <div class="callout emerald">
        <div class="callout-icon">${ICONS.check}</div>
        <div>
          <div class="callout-title">Saved Model Connected: <span class="mono">${esc(M.model)}</span> · Artifacts Kept Strictly Server-Side</div>
          <div class="callout-body">
            Trained across <strong>${fmtInt(M.securities_trained)}</strong> securities using <strong>${M.feature_count}</strong> engineered price/volume features.
            Model binaries (<span class="mono">.pkl</span>) are never exposed to the browser or static routes.
            Prediction horizon: <strong>${esc(M.prediction_horizon)}</strong> · Latest data date: <strong class="mono">${esc(M.latest_data_date)}</strong>.
            ${M.live_inference_enabled ? 'Live server-side inference active.' : 'Serving verified predictions from <span class="mono">stockvision_predictions.csv</span> (install <span class="mono">scikit-learn</span> in Python 3.14 to enable live re-scoring).'}
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        ${kpiCard({ label:'MAE (% Return)', value:`${M.mae_percent_return.toFixed(2)}%`, icon:'db', accent:'linear-gradient(90deg,#3b82f6,#60a5fa)', glow:'rgba(59,130,246,0.2)', iconBg:'rgba(59,130,246,0.16)', iconColor:'#60a5fa', footLeft:'Mean Absolute Error', chipText:'Test Set', chipClass:'blue' })}
        ${kpiCard({ label:'RMSE (% Return)', value:`${M.rmse_percent_return.toFixed(2)}%`, icon:'shield', accent:'linear-gradient(90deg,#8b5cf6,#a78bfa)', glow:'rgba(139,92,246,0.2)', iconBg:'rgba(139,92,246,0.16)', iconColor:'#c4b5fd', footLeft:'Root Mean Squared Error', chipText:'Outlier-sensitive', chipClass:'violet' })}
        ${kpiCard({ label:'R² Score', value:M.r2.toFixed(4), icon:'nse', accent:'linear-gradient(90deg,#06b6d4,#38bdf8)', glow:'rgba(6,182,212,0.2)', iconBg:'rgba(6,182,212,0.16)', iconColor:'#67e8f9', footLeft:'Explained return variance', chipText:'Return target', chipClass:'cyan' })}
        ${kpiCard({ label:'Directional Accuracy', value:`${M.directional_accuracy_pct.toFixed(2)}%`, icon:'check', accent:'linear-gradient(90deg,#10b981,#34d399)', glow:'rgba(16,185,129,0.2)', iconBg:'rgba(16,185,129,0.16)', iconColor:'#34d399', footLeft:'Sign accuracy (up vs down)', chipText:`${fmtInt(M.testing_records)} test rows`, chipClass:'green' })}
      </div>

      <div class="card mb-18">
        <div class="card-head">
          <div>
            <h2 class="card-title">Chronological Train / Test Split (No Data Leakage)</h2>
            <div class="card-sub">Strict time-ordered cutoff on <strong class="mono">${esc(M.split_date)}</strong>: ${fmtInt(M.training_records)} training rows (${(M.training_records/totalSplit*100).toFixed(1)}%) → ${fmtInt(M.testing_records)} future test rows (${(M.testing_records/totalSplit*100).toFixed(1)}%)</div>
          </div>
        </div>
        <div class="chart-box" style="min-height:140px" id="mpSplitChart"></div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Prediction Residual Distribution (Fresh Batch)</h2><div class="card-sub">Actual − Predicted return (%) across ${P.items.length} real prediction rows</div></div></div>
          <div class="chart-box" id="mpErrorHist"></div>
        </div>

        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Exact Model Input Features (${M.feature_count})</h2><div class="card-sub">Verified directly from <span class="mono">stockvision_features.pkl</span> in exact training order</div></div></div>
          <div class="table-wrap">
            <table class="data-table compact">
              <thead><tr><th>#</th><th>Feature Name</th><th>Description</th></tr></thead>
              <tbody>
                ${M.features.map((f, i) => `
                  <tr>
                    <td class="mono muted">${i+1}</td>
                    <td class="mono" style="color:var(--accent-bright);font-weight:700">${esc(f)}</td>
                    <td>${esc(featDesc[f] || 'Engineered historical feature')}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    SVCharts.trainTestSplitBar('mpSplitChart', M.training_records, M.testing_records, M.split_date);
    SVCharts.predErrorHist('mpErrorHist', P.items);
  }

  // ================= PAGE 11: AI STOCK RESEARCH & OPPORTUNITY SCREENER =================
  function clsBadge(cls) {
    if (cls === 'Potential Opportunity') return `<span class="chip green">Potential Opportunity</span>`;
    if (cls === 'Watchlist') return `<span class="chip blue">Watchlist</span>`;
    if (cls === 'High Risk') return `<span class="chip red">High Risk</span>`;
    return `<span class="chip slate">Neutral</span>`;
  }
  function scorePill(v) {
    const c = v >= 66 ? 'hi' : (v >= 52 ? 'mid' : (v >= 38 ? 'low' : 'risk'));
    return `<span class="score-pill ${c}">${Number(v).toFixed(1)}</span>`;
  }

  async function renderScreener() {
    const el = document.getElementById('page-screener');
    el.innerHTML = `<div class="card"><div class="loading-screen" style="min-height:360px"><div class="spinner"></div><div class="loading-title">Loading AI Stock Research &amp; Opportunity Screener</div><div class="loading-sub">Loading 5 validated multi-horizon models &amp; transparent research scores…</div></div></div>`;

    const [mRes, sRes] = await Promise.all([
      fetch('/api/research/models?v=6', { cache: 'no-store' }),
      fetch('/api/research/screener?limit=500&v=6', { cache: 'no-store' }),
    ]);
    if (!mRes.ok || !sRes.ok) {
      el.innerHTML = `<div class="card"><div class="modal-empty">Multi-horizon research models are not available yet.</div></div>`;
      return;
    }
    const M = await mRes.json();
    const S = await sRes.json();
    state.scrModels = M;
    const cc = S.classification_counts || {};
    const hOrder = ['1', '5', '20', '60', '120'];

    el.innerHTML = `
      <div class="callout">
        <div class="callout-icon">${ICONS.shield}</div>
        <div>
          <div class="callout-title">Research &amp; Screening Tool Only — Not an Automated Investment Advisor</div>
          <div class="callout-body">
            ${esc(M.disclaimer)} Model Version: <span class="mono"><strong>${esc(M.model_version)}</strong></span> · Latest data date: <strong class="mono">${esc(S.latest_data_date)}</strong>.
            Classifications are transparent mathematical formulas from historical <strong>NSE &amp; BSE OHLCV</strong> only — <strong>no company fundamentals (revenue/profit/debt/EPS/P/E) are fabricated</strong>.
          </div>
        </div>
      </div>

      <div class="kpi-grid kpi-grid-5">
        ${kpiCard({ label:'Screened Universe', value:fmtInt(S.total_screened), icon:'layers', accent:'linear-gradient(90deg,#3b82f6,#60a5fa)', glow:'rgba(59,130,246,0.2)', iconBg:'rgba(59,130,246,0.16)', iconColor:'#60a5fa', footLeft:'Active NSE + BSE liquid', chipText:'5 Horizons', chipClass:'blue' })}
        ${kpiCard({ label:'Potential Opportunity', value:fmtInt(cc['Potential Opportunity']||0), icon:'nse', accent:'linear-gradient(90deg,#059669,#10b981)', glow:'rgba(16,185,129,0.2)', iconBg:'rgba(16,185,129,0.16)', iconColor:'#34d399', footLeft:'Not a guaranteed BUY', chipText:'Score ≥ 66', chipClass:'green' })}
        ${kpiCard({ label:'Watchlist', value:fmtInt(cc['Watchlist']||0), icon:'cal', accent:'linear-gradient(90deg,#0284c7,#38bdf8)', glow:'rgba(56,189,248,0.18)', iconBg:'rgba(56,189,248,0.15)', iconColor:'#7dd3fc', footLeft:'Balanced trend/risk', chipText:'Score ≥ 52', chipClass:'cyan' })}
        ${kpiCard({ label:'Neutral', value:fmtInt(cc['Neutral']||0), icon:'db', accent:'linear-gradient(90deg,#475569,#64748b)', glow:'rgba(148,163,184,0.16)', iconBg:'rgba(148,163,184,0.14)', iconColor:'#cbd5e1', footLeft:'Mixed/subdued signals', chipText:'Monitor', chipClass:'slate' })}
        ${kpiCard({ label:'High Risk', value:fmtInt(cc['High Risk']||0), icon:'shield', accent:'linear-gradient(90deg,#dc2626,#ef4444)', glow:'rgba(239,68,68,0.2)', iconBg:'rgba(239,68,68,0.16)', iconColor:'#f87171', footLeft:'Vol ≥ 45% / Deep DD', chipText:'Elevated Risk', chipClass:'red' })}
      </div>

      <div id="researchDetailMount"></div>

      <div class="grid-12-8">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Multi-Horizon Out-of-Sample Validation</h2><div class="card-sub">Strict chronological split: Train ≤ 2024-06-30 · Val 2024-07→2025-06 · Held-out Test 2025-07→2026-12</div></div></div>
          <div class="chart-box" id="scrHorizonChart"></div>
        </div>
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Confidence &amp; Accuracy by Horizon</h2><div class="card-sub">Model confidence ≠ probability of profit</div></div></div>
          <div class="table-wrap">
            <table class="data-table compact">
              <thead><tr><th>Horizon</th><th class="num">MAE</th><th class="num">R²</th><th class="num">Dir. Acc</th><th>Conf.</th></tr></thead>
              <tbody>
                ${hOrder.map(k => {
                  const h = M.horizons[k];
                  if (!h) return '';
                  const ccCls = h.confidence_tier === 'Elevated' ? 'green' : (h.confidence_tier === 'Moderate' ? 'blue' : 'amber');
                  return `<tr>
                    <td class="mono"><strong>${k}D</strong></td>
                    <td class="num">${h.test_mae.toFixed(2)}%</td>
                    <td class="num">${h.test_r2.toFixed(3)}</td>
                    <td class="num ${h.directional_accuracy_pct>=53?'pos':'muted'}">${h.directional_accuracy_pct.toFixed(1)}%</td>
                    <td><span class="chip ${ccCls}">${h.confidence_tier}</span></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div style="margin-top:10px;font-size:11px;color:var(--muted);line-height:1.5">
            Weights: <strong>Signal 30%</strong> · <strong>Trend 25%</strong> · <strong>Liquidity 25%</strong> · <strong>Risk Stability 20%</strong>. Each horizon uses a purged chronological gap equal to its forecast length.
          </div>
        </div>
      </div>

      <div class="rule-grid">
        <div class="rule-card"><strong class="pos">Potential Opportunity</strong>${esc((S.rules||{})['Potential Opportunity']||'')}</div>
        <div class="rule-card"><strong class="accent">Watchlist</strong>${esc((S.rules||{})['Watchlist']||'')}</div>
        <div class="rule-card"><strong style="color:var(--text-secondary)">Neutral</strong>${esc((S.rules||{})['Neutral']||'')}</div>
        <div class="rule-card"><strong class="neg">High Risk</strong>${esc((S.rules||{})['High Risk']||'')}</div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Stock Opportunity Screener (<span id="scrMatchCount">${S.matched}</span> Securities)</h2>
            <div class="card-sub">Click any row to open its full Stock Research Detail (candlesticks, 5-horizon forecast cone, downside risk &amp; score explanation)</div>
          </div>
          <div class="ctrl-row">
            <input type="text" class="input" id="scrSearch" placeholder="Search symbol / name / ISIN…" style="width:185px" />
            <select class="select" id="scrEx">
              <option value="ALL">All Exchanges</option>
              <option value="NSE">NSE</option>
              <option value="BSE">BSE</option>
            </select>
            <select class="select" id="scrCls">
              <option value="ALL">All Classifications</option>
              <option value="Potential Opportunity">Potential Opportunity</option>
              <option value="Watchlist">Watchlist</option>
              <option value="Neutral">Neutral</option>
              <option value="High Risk">High Risk</option>
            </select>
            <select class="select" id="scrSort">
              <option value="score">Sort: Research Score</option>
              <option value="h1">Sort: 1D Pred %</option>
              <option value="h5">Sort: 5D Pred %</option>
              <option value="h20">Sort: 20D Pred %</option>
              <option value="h60">Sort: 60D Pred %</option>
              <option value="h120">Sort: 120D Pred %</option>
              <option value="vol">Sort: Ann. Volatility</option>
              <option value="dd">Sort: 1Y Max DD</option>
              <option value="turn">Sort: Avg Turnover</option>
            </select>
            <button class="toggle-btn" id="scrDirBtn">DESC ↓</button>
          </div>
        </div>
        <div class="table-wrap scroll-y" style="max-height:540px" id="scrTableWrap"></div>
      </div>
    `;

    SVCharts.horizonCompareBar('scrHorizonChart', M.horizons);

    const drawTable = async () => {
      const qs = new URLSearchParams({
        q: state.scrQ, ex: state.scrEx, cls: state.scrCls,
        sort: state.scrSort, dir: state.scrDir, limit: '500',
      });
      const r = await fetch('/api/research/screener?' + qs.toString(), { cache: 'no-store' });
      const data = await r.json();
      document.getElementById('scrMatchCount').textContent = String(data.matched);
      document.getElementById('scrTableWrap').innerHTML = `
        <table class="data-table compact">
          <thead><tr>
            <th>Security</th><th>Ex</th><th>Score</th><th>Classification</th>
            <th class="num">Close</th>
            <th class="num">1D</th><th class="num">5D</th><th class="num">20D</th><th class="num">60D</th><th class="num">120D</th>
            <th class="num">Ann Vol</th><th class="num">1Y DD</th><th class="num">60D Turn</th><th>Trend</th>
          </tr></thead>
          <tbody>
            ${data.items.map(s => {
              const p = s.predictions;
              const fCell = v => `<td class="num ${v>=0?'pos':'neg'}">${v>=0?'+':''}${v.toFixed(1)}%</td>`;
              return `<tr class="clickable" data-rsid="${s.sec_id}">
                <td><div class="sym-cell"><span class="sym-main">${esc(s.symbol)}</span><span class="sym-sub">${esc(s.name)}</span></div></td>
                <td>${exChip(s.exchange)}</td>
                <td>${scorePill(s.scores.research)}</td>
                <td>${clsBadge(s.classification)}</td>
                <td class="num">₹${s.last_close.toLocaleString('en-IN',{maximumFractionDigits:2})}</td>
                ${fCell(p['1'].pred_return_pct)}${fCell(p['5'].pred_return_pct)}${fCell(p['20'].pred_return_pct)}${fCell(p['60'].pred_return_pct)}${fCell(p['120'].pred_return_pct)}
                <td class="num ${s.ann_vol_pct>=45?'neg':'muted'}">${s.ann_vol_pct.toFixed(1)}%</td>
                <td class="num ${s.max_dd_1y_pct<=-35?'neg':'muted'}">${s.max_dd_1y_pct.toFixed(1)}%</td>
                <td class="num">₹${s.avg_turn_60_cr.toFixed(1)}Cr</td>
                <td><span class="chip ${s.trend_state==='Uptrend'?'green':(s.trend_state==='Downtrend'?'red':'slate')}">${s.trend_state}</span></td>
              </tr>`;
            }).join('') || `<tr><td colspan="14" style="text-align:center;padding:28px;color:var(--muted)">No securities match these filters.</td></tr>`}
          </tbody>
        </table>`;
      document.querySelectorAll('#scrTableWrap tr.clickable').forEach(tr =>
        tr.addEventListener('click', () => openResearchDetail(parseInt(tr.dataset.rsid, 10))));
    };
    drawTable();

    let sDeb;
    document.getElementById('scrSearch').addEventListener('input', e => { clearTimeout(sDeb); sDeb = setTimeout(() => { state.scrQ = e.target.value; drawTable(); }, 160); });
    document.getElementById('scrEx').addEventListener('change', e => { state.scrEx = e.target.value; drawTable(); });
    document.getElementById('scrCls').addEventListener('change', e => { state.scrCls = e.target.value; drawTable(); });
    document.getElementById('scrSort').addEventListener('change', e => { state.scrSort = e.target.value; drawTable(); });
    document.getElementById('scrDirBtn').addEventListener('click', e => {
      state.scrDir = state.scrDir === 'desc' ? 'asc' : 'desc';
      e.currentTarget.textContent = state.scrDir === 'desc' ? 'DESC ↓' : 'ASC ↑';
      drawTable();
    });
  }

  async function openResearchDetail(secId) {
    const mount = document.getElementById('researchDetailMount');
    if (!mount) return;
    mount.innerHTML = `<div class="card research-detail-drawer"><div class="loading-sub" style="padding:24px;text-align:center">Loading stock research dossier…</div></div>`;
    mount.scrollIntoView({ behavior: 'smooth', block: 'start' });

    let dRes, hRes;
    const [dSettle, hSettle] = await Promise.allSettled([
      fetch(`/api/research/stock/${secId}?v=6`, { cache: 'no-store' }),
      fetch(`/api/security/${secId}`, { cache: 'no-store' }),
    ]);
    dRes = dSettle.status === 'fulfilled' ? dSettle.value : null;
    hRes = hSettle.status === 'fulfilled' ? hSettle.value : null;
    if (!dRes || !dRes.ok) {
      mount.innerHTML = `<div class="card research-detail-drawer"><div class="modal-empty">Could not load research detail for #${secId}.</div></div>`;
      return;
    }
    const D = await dRes.json();
    let H = null;
    let histUnavailableMsg = '';
    let histStatus = null;
    if (hRes && hRes.ok) {
      try { H = await hRes.json(); } catch (_) { H = null; }
    } else if (hRes) {
      histStatus = hRes.status;
      try {
        const errBody = await hRes.json();
        histUnavailableMsg = (errBody && errBody.error) || '';
      } catch (_) {}
    }
    const s = D.stock;
    const sc = s.scores;
    const hasHistRows = Boolean(H && Array.isArray(H.rows) && H.rows.length > 0);

    mount.innerHTML = `
      <div class="card research-detail-drawer">
        <div class="card-head">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <h2 class="card-title" style="font-size:18px">${esc(s.name)} <span class="mono accent">(${esc(s.symbol)})</span></h2>
              ${exChip(s.exchange)}${clsBadge(s.classification)}${scorePill(sc.research)}
            </div>
            <div class="card-sub" style="margin-top:4px">${esc(s.reason)}</div>
          </div>
          <div class="ctrl-row">
            <button class="toggle-btn" id="rdOpenExplorer">Full Explorer ↗</button>
            <button class="modal-close" id="rdClose">CLOSE ✕</button>
          </div>
        </div>

        <div class="sec-metrics-strip sec-metrics-strip-6" style="margin-bottom:14px">
          <div class="mini-metric"><div class="ml">Last Close</div><div class="mv">₹${s.last_close.toLocaleString('en-IN',{maximumFractionDigits:2})}</div></div>
          <div class="mini-metric"><div class="ml">1Y Return</div><div class="mv ${s.ret_1y_pct>=0?'pos':'neg'}">${fmtPct(s.ret_1y_pct)}</div></div>
          <div class="mini-metric"><div class="ml">Ann. Vol</div><div class="mv">${s.ann_vol_pct.toFixed(1)}%</div></div>
          <div class="mini-metric"><div class="ml">1Y Max DD</div><div class="mv neg">${s.max_dd_1y_pct.toFixed(1)}%</div></div>
          <div class="mini-metric"><div class="ml">Daily 95% VaR</div><div class="mv neg">${s.var95_daily_pct.toFixed(2)}%</div></div>
          <div class="mini-metric"><div class="ml">60D Turnover</div><div class="mv">₹${s.avg_turn_60_cr.toFixed(1)}Cr</div></div>
        </div>

        <div class="grid-12-8" style="margin-bottom:14px">
          <div>
            <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);margin-bottom:6px">1-Year Candlestick + SMA 20 / 50 / 200</div>
            ${hasHistRows
              ? `<div class="chart-box" style="min-height:310px" id="rdCandleChart"></div>`
              : `<div class="unavailable-panel tall">
                   <div class="unavailable-icon">${ICONS.shield}</div>
                   <div class="unavailable-title">Historical Price Chart Temporarily Unavailable</div>
                   <div class="unavailable-desc">${esc(histUnavailableMsg || 'Historical OHLCV records are not currently mounted on this server.')} All research scores, 5-horizon predictions, risk statistics, and fundamentals disclosures below are loaded from verified backend data.</div>
                   <div class="unavailable-meta">${histStatus ? `HTTP ${histStatus} · ` : ''}No chart data fabricated or substituted</div>
                 </div>`}
          </div>
          <div>
            <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);margin-bottom:6px">5-Horizon Model Return Estimate (P10–P90 Band)</div>
            <div class="chart-box" style="min-height:310px" id="rdHorizonChart"></div>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:0">
          <div>
            <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);margin-bottom:10px">Transparent Research Score Breakdown</div>
            <div class="score-bar-row"><span>Model Signal (30%)</span><div class="score-bar-track"><div class="score-bar-fill green" style="width:${sc.signal}%"></div></div><span class="mono" style="text-align:right">${sc.signal}</span></div>
            <div class="score-bar-row"><span>Trend State (25%)</span><div class="score-bar-track"><div class="score-bar-fill" style="width:${sc.trend}%"></div></div><span class="mono" style="text-align:right">${sc.trend}</span></div>
            <div class="score-bar-row"><span>Liquidity (25%)</span><div class="score-bar-track"><div class="score-bar-fill violet" style="width:${sc.liquidity}%"></div></div><span class="mono" style="text-align:right">${sc.liquidity}</span></div>
            <div class="score-bar-row"><span>Risk Stability (20%)</span><div class="score-bar-track"><div class="score-bar-fill amber" style="width:${sc.stability}%"></div></div><span class="mono" style="text-align:right">${sc.stability}</span></div>
          </div>
          <div style="padding:13px 15px;border-radius:10px;background:rgba(8,13,24,0.65);border:1px solid rgba(148,163,184,0.12);font-size:12px;color:var(--text-secondary);line-height:1.6">
            <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#fbbf24;margin-bottom:5px">Data Availability &amp; Fundamentals Disclosure</div>
            <div><strong>Available:</strong> Historical ${esc(s.exchange)} OHLCV (${fmtInt(s.history_rows)} rows), SMAs (<span class="mono">20: ₹${s.sma20}</span> · <span class="mono">50: ₹${s.sma50}</span> · <span class="mono">200: ₹${s.sma200}</span>), RSI(14): <span class="mono">${s.rsi_14}</span>, Downside Dev: <span class="mono">${s.downside_dev_pct}%</span>.</div>
            <div style="margin-top:6px;color:var(--muted)"><strong>Fundamentals:</strong> ${esc(D.fundamentals.message)}</div>
            <div style="margin-top:6px;color:var(--dim);font-size:11px">Model: <span class="mono">${esc(D.model_version)}</span> · Data as of <span class="mono">${esc(D.latest_data_date)}</span></div>
          </div>
        </div>
      </div>`;

    document.getElementById('rdClose').addEventListener('click', () => { mount.innerHTML = ''; });
    document.getElementById('rdOpenExplorer').addEventListener('click', () => openSecurity(secId));

    if (hasHistRows) {
      let rows = H.rows.filter(r => r[1] === s.exchange);
      if (!rows.length) rows = H.rows;
      const recent = rows.slice(-252);
      SVCharts.candlestick('rdCandleChart', recent, 'candle', { sma20: true, sma50: true, sma200: true });
    }
    SVCharts.multiHorizonForecastChart('rdHorizonChart', s.predictions);
  }

  // ================= GLOBAL QUICK SEARCH MODAL =================
  function openSearchModal() {
    const m = document.getElementById('searchModal');
    m.hidden = false;
    const inp = document.getElementById('modalSearchInput');
    inp.focus();
    inp.select();
    runModalSearch(inp.value);
  }
  function closeSearchModal() {
    document.getElementById('searchModal').hidden = true;
  }
  async function runModalSearch(q) {
    const box = document.getElementById('modalSearchResults');
    const qs = new URLSearchParams({ q: q || '', limit: '12', sort: 'turn', dir: 'desc' });
    const res = await fetch('/api/securities?' + qs.toString());
    const data = await res.json();
    (data.items || []).forEach(it => { state.secMetaCache[it.id] = it; });
    box.innerHTML = data.items.map(s => `
      <div class="wl-item" data-msecid="${s.id}">
        <div class="wl-left">
          <div class="wl-sym">${esc(s.sym || s.key)} ${exChip(s.ex)}</div>
          <div class="wl-name" style="max-width:360px">${esc(s.name)} ${s.isin ? '· ' + esc(s.isin) : ''}</div>
        </div>
        <div class="wl-right">
          <div class="wl-price">₹${s.lc.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div>
          <div class="wl-ret ${s.lr >= 0 ? 'pos' : 'neg'}">${fmtPct(s.lr)}</div>
        </div>
      </div>`).join('') || `<div class="modal-empty">No matching securities found for "${esc(q)}".</div>`;

    box.querySelectorAll('[data-msecid]').forEach(el => el.addEventListener('click', () => {
      closeSearchModal();
      openSecurity(parseInt(el.dataset.msecid, 10));
    }));
  }

  // ================= BOOTSTRAP =================
  async function init() {
    // Nav & chrome events
    document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => navigate(b.dataset.page)));
    document.getElementById('brandHome').addEventListener('click', () => navigate('overview'));
    document.getElementById('sidebarToggle').addEventListener('click', () => {
      document.getElementById('appShell').classList.toggle('collapsed');
      setTimeout(resizeVisibleCharts, 260);
    });
    document.getElementById('mobileMenuBtn').addEventListener('click', () => {
      document.getElementById('appShell').classList.toggle('mobile-open');
    });
    window.addEventListener('resize', () => {
      clearTimeout(window.__svRes);
      window.__svRes = setTimeout(resizeVisibleCharts, 120);
    });

    // Quick search modal
    document.getElementById('quickSearchBtn').addEventListener('click', openSearchModal);
    document.getElementById('modalCloseBtn').addEventListener('click', closeSearchModal);
    document.getElementById('searchModal').addEventListener('click', e => { if (e.target.id === 'searchModal') closeSearchModal(); });
    document.getElementById('lightboxClose').addEventListener('click', () => { document.getElementById('chartLightbox').hidden = true; });
    document.getElementById('chartLightbox').addEventListener('click', e => { if (e.target.id === 'chartLightbox') e.currentTarget.hidden = true; });
    let mDeb;
    document.getElementById('modalSearchInput').addEventListener('input', e => {
      clearTimeout(mDeb);
      mDeb = setTimeout(() => runModalSearch(e.target.value), 140);
    });
    window.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearchModal(); }
      else if (e.key === 'Escape') { closeSearchModal(); document.getElementById('chartLightbox').hidden = true; }
    });

    // Load data
    try {
      const res = await fetch('/api/dashboard?v=2', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      state.data = data;
      const K = data.kpis;
      document.getElementById('hdrLastDate').textContent = 'Updated ' + fmtDate(K.maxDate);
      document.getElementById('hdrBseTag').textContent = fmtShort(K.bseRows);
      document.getElementById('hdrNseTag').textContent = fmtShort(K.nseRows);
      document.getElementById('navAlertBadge').textContent = String(K.dqAlerts);
      document.getElementById('sidebarFooterSub').textContent = `BSE + NSE · ${K.minDate.slice(0,4)}–${K.maxDate.slice(0,4)}`;

      // Sync prediction badge count from live API
      ensureMlMetrics().then(M => {
        if (M && document.getElementById('navPredBadge')) {
          document.getElementById('navPredBadge').textContent = String(M.fresh_predictions_count || 0);
        }
      });

      document.getElementById('loadingScreen').style.display = 'none';
      navigate('overview');
    } catch (err) {
      document.getElementById('loadingScreen').innerHTML = `
        <div style="color:#f87171;font-size:16px;font-weight:700">Failed to initialize StockVision</div>
        <div class="loading-sub">${esc(err.message)}</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
