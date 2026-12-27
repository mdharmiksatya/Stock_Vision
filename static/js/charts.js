/* StockVision — Plotly Financial Chart Factory */
window.SVCharts = (() => {
  const C = {
    bg: 'rgba(0,0,0,0)',
    grid: 'rgba(148, 163, 184, 0.09)',
    axis: '#94a3b8',
    text: '#e2e8f0',
    blue: '#3b82f6',
    blueBright: '#60a5fa',
    cyan: '#06b6d4',
    emerald: '#10b981',
    red: '#ef4444',
    amber: '#f59e0b',
    violet: '#8b5cf6',
    slate: '#64748b',
  };

  function baseLayout(overrides = {}) {
    return Object.assign({
      paper_bgcolor: C.bg,
      plot_bgcolor: C.bg,
      font: { family: "Inter, 'Segoe UI', sans-serif", color: C.axis, size: 11.5 },
      margin: { t: 18, r: 18, b: 42, l: 58 },
      hovermode: 'x unified',
      hoverlabel: {
        bgcolor: '#0d1626',
        bordercolor: 'rgba(59,130,246,0.45)',
        font: { family: "'JetBrains Mono', monospace", size: 11.5, color: '#f8fafc' },
      },
      legend: {
        orientation: 'h',
        yanchor: 'bottom',
        y: 1.02,
        xanchor: 'right',
        x: 1,
        bgcolor: 'rgba(0,0,0,0)',
        font: { size: 11, color: '#cbd5e1' },
      },
      xaxis: {
        gridcolor: C.grid,
        zerolinecolor: C.grid,
        linecolor: 'rgba(148,163,184,0.16)',
        tickfont: { size: 10.5, color: C.axis },
      },
      yaxis: {
        gridcolor: C.grid,
        zerolinecolor: 'rgba(148,163,184,0.18)',
        linecolor: 'rgba(0,0,0,0)',
        tickfont: { size: 10.5, color: C.axis },
      },
    }, overrides);
  }

  const config = {
    responsive: true,
    displaylogo: false,
    modeBarButtonsToRemove: ['lasso2d', 'select2d', 'toggleSpikelines', 'autoScale2d'],
  };

  function plot(elId, traces, layout) {
    const el = document.getElementById(elId);
    if (!el || typeof Plotly === 'undefined') return;
    Plotly.newPlot(el, traces, layout, config);
  }

  function movingAvg(arr, win) {
    const out = new Array(arr.length).fill(null);
    let sum = 0;
    let cnt = 0;
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (v != null && !isNaN(v)) { sum += v; cnt++; }
      if (i >= win) {
        const old = arr[i - win];
        if (old != null && !isNaN(old)) { sum -= old; cnt--; }
      }
      if (i >= win - 1 && cnt === win) out[i] = sum / win;
    }
    return out;
  }

  function turnoverArea(elId, dates, bseTurn, nseTurn, showMA) {
    const total = dates.map((_, i) => (bseTurn[i] || 0) + (nseTurn[i] || 0));
    const traces = [];
    if (bseTurn) {
      traces.push({
        x: dates, y: bseTurn, name: 'BSE Turnover (₹ Cr)', type: 'scatter', mode: 'lines',
        stackgroup: 'one', line: { width: 1.1, color: C.blue }, fillcolor: 'rgba(59,130,246,0.28)',
        hovertemplate: '₹ %{y:,.0f} Cr<extra>BSE</extra>',
      });
    }
    if (nseTurn) {
      traces.push({
        x: dates, y: nseTurn, name: 'NSE Turnover (₹ Cr)', type: 'scatter', mode: 'lines',
        stackgroup: 'one', line: { width: 1.1, color: C.cyan }, fillcolor: 'rgba(6,182,212,0.34)',
        hovertemplate: '₹ %{y:,.0f} Cr<extra>NSE</extra>',
      });
    }
    if (showMA) {
      traces.push({
        x: dates, y: movingAvg(total, 20), name: '20D Moving Avg', type: 'scatter', mode: 'lines',
        line: { width: 2.1, color: C.amber },
        hovertemplate: '₹ %{y:,.0f} Cr<extra>20D MA</extra>',
      });
    }
    plot(elId, traces, baseLayout({
      margin: { t: 24, r: 16, b: 36, l: 64 },
      yaxis: { gridcolor: C.grid, title: { text: '₹ Crore', font: { size: 11, color: C.axis } }, tickformat: ',.0f' },
      xaxis: { gridcolor: C.grid, rangeslider: { visible: false } },
    }));
  }

  function singleTurnoverArea(elId, dates, vals, color, label, showMA) {
    const traces = [{
      x: dates, y: vals, name: label, type: 'scatter', mode: 'lines',
      fill: 'tozeroy', line: { width: 1.6, color }, fillcolor: color === C.cyan ? 'rgba(6,182,212,0.22)' : 'rgba(59,130,246,0.22)',
      hovertemplate: '₹ %{y:,.0f} Cr<extra>' + label + '</extra>',
    }];
    if (showMA) {
      traces.push({
        x: dates, y: movingAvg(vals, 20), name: '20D Moving Avg', type: 'scatter', mode: 'lines',
        line: { width: 2.0, color: C.amber },
        hovertemplate: '₹ %{y:,.0f} Cr<extra>20D MA</extra>',
      });
    }
    plot(elId, traces, baseLayout({
      margin: { t: 24, r: 16, b: 36, l: 64 },
      yaxis: { gridcolor: C.grid, title: { text: '₹ Crore', font: { size: 11, color: C.axis } }, tickformat: ',.0f' },
    }));
  }

  function groupedYearBar(elId, years, bseVals, nseVals, unitLabel, fmt) {
    plot(elId, [
      {
        x: years, y: bseVals, name: 'BSE', type: 'bar',
        marker: { color: C.blue, line: { width: 0 }, opacity: 0.92 },
        hovertemplate: (fmt === 'cr' ? '₹ %{y:,.0f} Cr' : '%{y:,.0f}') + '<extra>BSE</extra>',
      },
      {
        x: years, y: nseVals, name: 'NSE', type: 'bar',
        marker: { color: C.cyan, line: { width: 0 }, opacity: 0.92 },
        hovertemplate: (fmt === 'cr' ? '₹ %{y:,.0f} Cr' : '%{y:,.0f}') + '<extra>NSE</extra>',
      },
    ], baseLayout({
      barmode: 'group',
      bargap: 0.24,
      bargroupgap: 0.08,
      margin: { t: 24, r: 14, b: 38, l: 62 },
      xaxis: { type: 'category', gridcolor: 'rgba(0,0,0,0)', tickfont: { size: 11 } },
      yaxis: { gridcolor: C.grid, title: { text: unitLabel, font: { size: 11, color: C.axis } } },
    }));
  }

  function breadthChart(elId, dates, adv, dec) {
    const net = dates.map((_, i) => adv[i] - dec[i]);
    const colors = net.map(v => v >= 0 ? 'rgba(16,185,129,0.72)' : 'rgba(239,68,68,0.72)');
    plot(elId, [
      {
        x: dates, y: net, name: 'Net Breadth (Adv − Dec)', type: 'bar',
        marker: { color: colors },
        hovertemplate: '%{y:+,d} stocks<extra>Net Breadth</extra>',
      },
      {
        x: dates, y: movingAvg(net, 10), name: '10D Avg', type: 'scatter', mode: 'lines',
        line: { color: C.blueBright, width: 1.8 },
        hovertemplate: '%{y:+,.0f}<extra>10D Avg</extra>',
      },
    ], baseLayout({
      margin: { t: 24, r: 14, b: 38, l: 54 },
      bargap: 0.1,
      yaxis: { gridcolor: C.grid, zerolinecolor: 'rgba(226,232,240,0.28)', zerolinewidth: 1 },
    }));
  }

  function nseShareArea(elId, dates, nseTurnPct, nseRowPct) {
    plot(elId, [
      {
        x: dates, y: nseTurnPct, name: 'NSE Turnover Share (%)', type: 'scatter', mode: 'lines',
        fill: 'tozeroy', line: { color: C.cyan, width: 2.2 }, fillcolor: 'rgba(6,182,212,0.16)',
        hovertemplate: '%{y:.1f}%<extra>Turnover Share</extra>',
      },
      {
        x: dates, y: nseRowPct, name: 'NSE Record Share (%)', type: 'scatter', mode: 'lines',
        line: { color: C.violet, width: 2.0, dash: 'dot' },
        hovertemplate: '%{y:.1f}%<extra>Record Share</extra>',
      },
    ], baseLayout({
      margin: { t: 26, r: 16, b: 38, l: 54 },
      yaxis: { gridcolor: C.grid, range: [0, 100], ticksuffix: '%' },
      shapes: [{
        type: 'line', x0: dates[0], x1: dates[dates.length - 1], y0: 50, y1: 50,
        line: { color: 'rgba(248,250,252,0.25)', width: 1, dash: 'dash' },
      }],
    }));
  }

  function ticketSizeLine(elId, months, bseTicket, nseTicket) {
    plot(elId, [
      {
        x: months, y: bseTicket, name: 'BSE Avg ₹/Trade', type: 'scatter', mode: 'lines',
        line: { color: C.blue, width: 2 },
        hovertemplate: '₹ %{y:,.0f}<extra>BSE</extra>',
      },
      {
        x: months, y: nseTicket, name: 'NSE Avg ₹/Trade', type: 'scatter', mode: 'lines',
        line: { color: C.cyan, width: 2 },
        hovertemplate: '₹ %{y:,.0f}<extra>NSE</extra>',
      },
    ], baseLayout({
      margin: { t: 26, r: 16, b: 38, l: 64 },
      yaxis: { gridcolor: C.grid, title: { text: '₹ per Trade', font: { size: 11 } }, tickformat: ',.0f' },
    }));
  }

  function shareDonut(elId, labels, values, colors, centerText) {
    plot(elId, [{
      labels, values, type: 'pie', hole: 0.64,
      marker: { colors, line: { color: '#121c2e', width: 2 } },
      textinfo: 'label+percent',
      textfont: { color: '#f8fafc', size: 11.5 },
      hovertemplate: '<b>%{label}</b><br>%{percent}<br>%{value:,.0f}<extra></extra>',
      sort: false,
    }], baseLayout({
      showlegend: false,
      hovermode: 'closest',
      margin: { t: 10, r: 10, b: 10, l: 10 },
      annotations: centerText ? [{
        text: centerText, showarrow: false,
        font: { size: 14, color: '#f8fafc', family: "'JetBrains Mono', monospace" },
      }] : [],
    }));
  }

  function dualHistory(elId, dates, turnCr, volM) {
    plot(elId, [
      {
        x: dates, y: turnCr, name: 'Daily Turnover (₹ Cr)', type: 'scatter', mode: 'lines',
        line: { color: C.blueBright, width: 1.5 }, fill: 'tozeroy', fillcolor: 'rgba(59,130,246,0.14)',
        yaxis: 'y',
        hovertemplate: '₹ %{y:,.0f} Cr<extra>Turnover</extra>',
      },
      {
        x: dates, y: volM, name: 'Daily Volume (M shares)', type: 'bar',
        marker: { color: 'rgba(6,182,212,0.34)' },
        yaxis: 'y2',
        hovertemplate: '%{y:,.0f} M<extra>Volume</extra>',
      },
    ], baseLayout({
      margin: { t: 24, r: 62, b: 44, l: 64 },
      xaxis: {
        gridcolor: C.grid,
        rangeslider: { visible: true, thickness: 0.08, bgcolor: 'rgba(8,13,24,0.8)', bordercolor: 'rgba(148,163,184,0.16)' },
      },
      yaxis: { gridcolor: C.grid, title: { text: '₹ Crore', font: { size: 11, color: C.blueBright } } },
      yaxis2: {
        overlaying: 'y', side: 'right', showgrid: false,
        title: { text: 'Vol (M)', font: { size: 11, color: C.cyan } },
        tickfont: { size: 10.5, color: C.cyan },
      },
    }));
  }

  function heatmap(elId, years, months, z, isReturn) {
    plot(elId, [{
      x: months, y: years, z, type: 'heatmap',
      colorscale: isReturn
        ? [[0, '#7f1d1d'], [0.35, '#ef4444'], [0.5, '#1e293b'], [0.65, '#10b981'], [1, '#065f46']]
        : [[0, '#0c1628'], [0.3, '#1e3a8a'], [0.65, '#2563eb'], [0.88, '#06b6d4'], [1, '#67e8f9']],
      zmid: isReturn ? 0 : undefined,
      xgap: 3, ygap: 3,
      hovertemplate: isReturn
        ? '<b>%{y} %{x}</b><br>Avg Return: %{z:+.3f}%<extra></extra>'
        : '<b>%{y} %{x}</b><br>Turnover: ₹ %{z:,.0f} Cr<extra></extra>',
      colorbar: {
        thickness: 12,
        tickfont: { color: C.axis, size: 10 },
        ticksuffix: isReturn ? '%' : '',
      },
    }], baseLayout({
      hovermode: 'closest',
      margin: { t: 14, r: 16, b: 36, l: 50 },
      xaxis: { side: 'bottom', gridcolor: 'rgba(0,0,0,0)' },
      yaxis: { type: 'category', autorange: 'reversed', gridcolor: 'rgba(0,0,0,0)' },
    }));
  }

  function dowBar(elId, labels, values, colors, suffix) {
    plot(elId, [{
      x: labels, y: values, type: 'bar',
      marker: { color: colors, line: { width: 0 } },
      hovertemplate: suffix === '%' ? '%{y:+.4f}%<extra></extra>' : '₹ %{y:,.0f} Cr<extra></extra>',
    }], baseLayout({
      showlegend: false,
      margin: { t: 18, r: 14, b: 36, l: 60 },
      xaxis: { gridcolor: 'rgba(0,0,0,0)' },
      yaxis: { gridcolor: C.grid, ticksuffix: suffix || '' },
    }));
  }

  function returnHist(elId, bins) {
    const colors = bins.map(b => {
      if (b.bin.startsWith('<') || b.bin.startsWith('-')) return 'rgba(239,68,68,0.78)';
      if (b.bin === '0%') return 'rgba(148,163,184,0.65)';
      return 'rgba(16,185,129,0.78)';
    });
    plot(elId, [{
      x: bins.map(b => b.bin), y: bins.map(b => b.count / 1e6), type: 'bar',
      marker: { color: colors },
      hovertemplate: '<b>%{x}</b><br>%{y:.2f}M records<extra></extra>',
    }], baseLayout({
      showlegend: false,
      margin: { t: 18, r: 14, b: 58, l: 56 },
      xaxis: { gridcolor: 'rgba(0,0,0,0)', tickangle: -32, tickfont: { size: 10 } },
      yaxis: { gridcolor: C.grid, title: { text: 'Records (M)', font: { size: 11 } } },
    }));
  }

  function treemap(elId, labels, parents, values, colors) {
    plot(elId, [{
      type: 'treemap',
      labels, parents, values,
      textinfo: 'label+value+percent root',
      textfont: { family: "Inter, sans-serif", color: '#f8fafc', size: 12 },
      marker: { colors, line: { width: 2, color: '#0d1424' } },
      hovertemplate: '<b>%{label}</b><br>Records: %{value:,.0f}<br>Share: %{percentRoot:.1%}<extra></extra>',
    }], baseLayout({
      hovermode: 'closest',
      margin: { t: 8, r: 8, b: 8, l: 8 },
    }));
  }

  function hBar(elId, labels, values, color, fmt) {
    plot(elId, [{
      y: labels, x: values, type: 'bar', orientation: 'h',
      marker: { color: Array.isArray(color) ? color : color, line: { width: 0 } },
      hovertemplate: fmt === 'pct'
        ? '<b>%{y}</b>: %{x:.1f}%<extra></extra>'
        : (fmt === 'cr' ? '<b>%{y}</b>: ₹ %{x:,.0f} Cr<extra></extra>' : '<b>%{y}</b>: %{x:,.0f}<extra></extra>'),
    }], baseLayout({
      showlegend: false,
      hovermode: 'closest',
      margin: { t: 10, r: 22, b: 36, l: 155 },
      xaxis: { gridcolor: C.grid, ticksuffix: fmt === 'pct' ? '%' : '', range: fmt === 'pct' ? [0, 105] : undefined },
      yaxis: { autorange: 'reversed', gridcolor: 'rgba(0,0,0,0)', tickfont: { size: 10.5 } },
    }));
  }

  function stackedFormatYear(elId, years, seriesList) {
    const palette = {
      BSE_OLD_14_COL: C.blue,
      NSE_OLD_WITH_TRADES: C.cyan,
      NEW_34_COL: C.emerald,
    };
    const traces = seriesList.map(s => ({
      x: years, y: s.values, name: s.name, type: 'bar',
      marker: { color: palette[s.name] || C.violet },
      hovertemplate: '%{y:,.0f} rows<extra>' + s.name + '</extra>',
    }));
    plot(elId, traces, baseLayout({
      barmode: 'stack',
      margin: { t: 28, r: 16, b: 38, l: 64 },
      xaxis: { type: 'category', gridcolor: 'rgba(0,0,0,0)' },
      yaxis: { gridcolor: C.grid, title: { text: 'Records', font: { size: 11 } } },
    }));
  }

  function candlestick(elId, rows, chartType, smaFlags) {
    const dates = rows.map(r => r[0]);
    const opens = rows.map(r => r[2]);
    const highs = rows.map(r => r[3]);
    const lows = rows.map(r => r[4]);
    const closes = rows.map(r => r[5]);
    const vols = rows.map(r => r[7]);
    const flags = rows.map(r => r[10]);

    const traces = [];
    if (chartType === 'candle') {
      traces.push({
        x: dates, open: opens, high: highs, low: lows, close: closes,
        type: 'candlestick', name: 'OHLC', yaxis: 'y',
        increasing: { line: { color: C.emerald, width: 1 }, fillcolor: C.emerald },
        decreasing: { line: { color: C.red, width: 1 }, fillcolor: C.red },
      });
    } else if (chartType === 'area') {
      traces.push({
        x: dates, y: closes, type: 'scatter', mode: 'lines', name: 'Close', yaxis: 'y',
        line: { color: C.blueBright, width: 2 },
        fill: 'tozeroy', fillcolor: 'rgba(59,130,246,0.16)',
        hovertemplate: '₹ %{y:,.2f}<extra>Close</extra>',
      });
    } else {
      traces.push({
        x: dates, y: closes, type: 'scatter', mode: 'lines', name: 'Close', yaxis: 'y',
        line: { color: C.blueBright, width: 2 },
        hovertemplate: '₹ %{y:,.2f}<extra>Close</extra>',
      });
    }

    if (smaFlags.sma20) {
      traces.push({
        x: dates, y: movingAvg(closes, 20), type: 'scatter', mode: 'lines', name: 'SMA 20', yaxis: 'y',
        line: { color: C.amber, width: 1.5 }, hovertemplate: '₹ %{y:,.2f}<extra>SMA 20</extra>',
      });
    }
    if (smaFlags.sma50) {
      traces.push({
        x: dates, y: movingAvg(closes, 50), type: 'scatter', mode: 'lines', name: 'SMA 50', yaxis: 'y',
        line: { color: C.cyan, width: 1.6 }, hovertemplate: '₹ %{y:,.2f}<extra>SMA 50</extra>',
      });
    }
    if (smaFlags.sma200) {
      traces.push({
        x: dates, y: movingAvg(closes, 200), type: 'scatter', mode: 'lines', name: 'SMA 200', yaxis: 'y',
        line: { color: C.violet, width: 1.8 }, hovertemplate: '₹ %{y:,.2f}<extra>SMA 200</extra>',
      });
    }

    // Highlight OHLC anomaly points if present
    const anomX = [], anomY = [];
    for (let i = 0; i < rows.length; i++) {
      if (flags[i] & 1) { anomX.push(dates[i]); anomY.push(closes[i]); }
    }
    if (anomX.length) {
      traces.push({
        x: anomX, y: anomY, type: 'scatter', mode: 'markers', name: 'OHLC Anomaly', yaxis: 'y',
        marker: { color: C.amber, size: 9, symbol: 'diamond', line: { color: '#080d18', width: 1.5 } },
        hovertemplate: '⚠ OHLC Anomaly @ ₹ %{y:,.2f}<extra></extra>',
      });
    }

    // Volume subplot
    const vColors = rows.map(r => r[5] >= r[2] ? 'rgba(16,185,129,0.45)' : 'rgba(239,68,68,0.45)');
    traces.push({
      x: dates, y: vols, type: 'bar', name: 'Volume', yaxis: 'y2',
      marker: { color: vColors },
      hovertemplate: '%{y:,.0f} shares<extra>Volume</extra>',
    });

    plot(elId, traces, baseLayout({
      margin: { t: 24, r: 18, b: 38, l: 64 },
      xaxis: { gridcolor: C.grid, rangeslider: { visible: false } },
      yaxis: { domain: [0.27, 1], gridcolor: C.grid, title: { text: 'Price (₹)', font: { size: 11 } } },
      yaxis2: { domain: [0, 0.2], gridcolor: 'rgba(0,0,0,0)', title: { text: 'Vol', font: { size: 10 } } },
    }));
  }

  function paretoBar(elId, labels, pcts) {
    plot(elId, [
      {
        x: labels, y: pcts, type: 'bar', name: 'Share of 12Y Turnover',
        marker: { color: [C.cyan, C.blue, C.blueBright, C.violet] },
        text: pcts.map(v => v.toFixed(1) + '%'),
        textposition: 'outside',
        textfont: { color: '#f8fafc', size: 12, family: "'JetBrains Mono', monospace" },
        hovertemplate: '<b>%{x}</b>: %{y:.2f}% of total turnover<extra></extra>',
      },
    ], baseLayout({
      showlegend: false,
      margin: { t: 26, r: 16, b: 36, l: 50 },
      xaxis: { gridcolor: 'rgba(0,0,0,0)' },
      yaxis: { gridcolor: C.grid, range: [0, Math.min(105, Math.max(...pcts) * 1.18)], ticksuffix: '%' },
    }));
  }

  function liquidityScatter(elId, topSecs) {
    const colorMap = { BSE: C.blue, NSE: C.cyan, BOTH: C.emerald };
    const maxTrd = Math.max(...topSecs.map(s => s.trd), 1);
    const labelSet = new Set([...topSecs].sort((a, b) => b.turnCr - a.turnCr).slice(0, 10).map(s => s.id));
    const traces = ['BOTH', 'NSE', 'BSE'].map(ex => {
      const grp = topSecs.filter(s => s.ex === ex);
      if (!grp.length) return null;
      return {
        x: grp.map(s => s.turnCr / 1e5),
        y: grp.map(s => s.avgAbsRet),
        text: grp.map(s => labelSet.has(s.id) ? (s.sym || s.key) : ''),
        customdata: grp.map(s => [s.sym || s.key, s.name, s.trd, s.turnCr]),
        mode: 'markers+text',
        textposition: 'top center',
        textfont: { size: 9.5, color: '#cbd5e1', family: "'JetBrains Mono', monospace" },
        type: 'scatter',
        name: ex === 'BOTH' ? 'Dual-Listed (BSE+NSE)' : ex,
        marker: {
          color: colorMap[ex],
          opacity: 0.85,
          size: grp.map(s => 11 + 26 * Math.sqrt(s.trd / maxTrd)),
          line: { width: 1.5, color: '#0d1424' },
        },
        hovertemplate: '<b>%{customdata[0]}</b><br>%{customdata[1]}<br>Turnover: ₹ %{customdata[3]:,.0f} Cr<br>Avg |Daily Return|: %{y:.2f}%<br>Trades: %{customdata[2]:,.0f}<extra></extra>',
      };
    }).filter(Boolean);

    plot(elId, traces, baseLayout({
      hovermode: 'closest',
      margin: { t: 24, r: 22, b: 48, l: 58 },
      xaxis: { gridcolor: C.grid, title: { text: '12-Year Turnover (₹ Lakh Crore)', font: { size: 11 } } },
      yaxis: { gridcolor: C.grid, title: { text: 'Avg |Daily Return| (%)', font: { size: 11 } }, ticksuffix: '%' },
    }));
  }

  function outlookAnnualFan(elId, histYears, histVals, fcRows, unitLabel, fmt) {
    const lastY = histYears[histYears.length - 1];
    const lastV = histVals[histVals.length - 1];
    const fy = [lastY, ...fcRows.map(r => r.year)];
    const base = [lastV, ...fcRows.map(r => r.base)];
    const bear = [lastV, ...fcRows.map(r => r.bear)];
    const bull = [lastV, ...fcRows.map(r => r.bull)];
    const p05 = [lastV, ...fcRows.map(r => r.p05)];
    const p95 = [lastV, ...fcRows.map(r => r.p95)];
    const ht = fmt === 'lcr' ? '₹ %{y:,.1f}L Cr' : (fmt === 'b' ? '%{y:,.1f}B' : '%{y:,.2f}M');
    plot(elId, [
      { x: fy, y: p95, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip' },
      { x: fy, y: p05, mode: 'lines', fill: 'tonexty', fillcolor: 'rgba(139,92,246,0.10)', line: { width: 0 }, name: '90% Band (P05–P95)', hoverinfo: 'skip' },
      { x: fy, y: bull, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip' },
      { x: fy, y: bear, mode: 'lines', fill: 'tonexty', fillcolor: 'rgba(59,130,246,0.20)', line: { width: 0 }, name: '80% Band (Bear–Bull)', hoverinfo: 'skip' },
      { x: histYears, y: histVals, name: 'Actual History', type: 'scatter', mode: 'lines+markers', line: { color: C.cyan, width: 2.6 }, marker: { size: 6, color: C.cyan }, hovertemplate: ht + '<extra>Actual</extra>' },
      { x: fy, y: base, name: 'Base Forecast', type: 'scatter', mode: 'lines+markers', line: { color: C.amber, width: 2.5, dash: 'dash' }, marker: { size: 7, color: C.amber, symbol: 'diamond' }, hovertemplate: ht + '<extra>Base</extra>' },
      { x: fy, y: bull, name: 'Bull (P90)', type: 'scatter', mode: 'lines', line: { color: C.emerald, width: 1.4, dash: 'dot' }, hovertemplate: ht + '<extra>Bull P90</extra>' },
      { x: fy, y: bear, name: 'Bear (P10)', type: 'scatter', mode: 'lines', line: { color: C.red, width: 1.4, dash: 'dot' }, hovertemplate: ht + '<extra>Bear P10</extra>' },
    ], baseLayout({
      margin: { t: 28, r: 18, b: 40, l: 64 },
      xaxis: { gridcolor: C.grid, dtick: 1 },
      yaxis: { gridcolor: C.grid, title: { text: unitLabel, font: { size: 11 } } },
    }));
  }

  function outlookMonthlyFan(elId, hist, fc) {
    const hX = hist.map(x => x.ym), hY = hist.map(x => x.val);
    const lastX = hX[hX.length - 1], lastY = hY[hY.length - 1];
    const fX = [lastX, ...fc.map(x => x.ym)];
    const fBase = [lastY, ...fc.map(x => x.base)];
    const fP10 = [lastY, ...fc.map(x => x.p10)];
    const fP90 = [lastY, ...fc.map(x => x.p90)];
    plot(elId, [
      { x: fX, y: fP90, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip' },
      { x: fX, y: fP10, mode: 'lines', fill: 'tonexty', fillcolor: 'rgba(59,130,246,0.20)', line: { width: 0 }, name: '80% Forecast Band', hoverinfo: 'skip' },
      { x: hX, y: hY, name: 'Actual Monthly (₹ Cr)', type: 'scatter', mode: 'lines', line: { color: C.blueBright, width: 2.2 }, hovertemplate: '₹ %{y:,.0f} Cr<extra>Actual</extra>' },
      { x: fX, y: fBase, name: 'Seasonal Forecast', type: 'scatter', mode: 'lines', line: { color: C.amber, width: 2.3, dash: 'dash' }, hovertemplate: '₹ %{y:,.0f} Cr<extra>Forecast</extra>' },
    ], baseLayout({
      margin: { t: 28, r: 18, b: 40, l: 68 },
      yaxis: { gridcolor: C.grid, title: { text: '₹ Crore / Month', font: { size: 11 } }, tickformat: ',.0f' },
    }));
  }

  function outlookBacktestChart(elId, months, actual, predicted) {
    plot(elId, [
      { x: months, y: actual, name: 'Actual', type: 'scatter', mode: 'lines+markers', line: { color: C.emerald, width: 2.2 }, marker: { size: 5 }, hovertemplate: '₹ %{y:,.0f} Cr<extra>Actual</extra>' },
      { x: months, y: predicted, name: 'Predicted (Out-of-Sample)', type: 'scatter', mode: 'lines+markers', line: { color: C.amber, width: 2.0, dash: 'dash' }, marker: { size: 5, symbol: 'diamond' }, hovertemplate: '₹ %{y:,.0f} Cr<extra>Predicted</extra>' },
    ], baseLayout({
      margin: { t: 26, r: 16, b: 40, l: 68 },
      yaxis: { gridcolor: C.grid, title: { text: '₹ Crore', font: { size: 11 } }, tickformat: ',.0f' },
    }));
  }

  function outlookSeasonalityBar(elId, seasonalIndex) {
    const mNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const vals = seasonalIndex.map(x => (x.mult - 1) * 100);
    plot(elId, [{
      x: seasonalIndex.map(x => mNames[x.month - 1]), y: vals, type: 'bar',
      marker: { color: vals.map(v => v >= 0 ? 'rgba(16,185,129,0.8)' : 'rgba(239,68,68,0.78)') },
      hovertemplate: '<b>%{x}</b>: %{y:+.1f}% vs annual trend<extra></extra>',
    }], baseLayout({
      showlegend: false,
      margin: { t: 20, r: 14, b: 36, l: 54 },
      xaxis: { gridcolor: 'rgba(0,0,0,0)' },
      yaxis: { gridcolor: C.grid, ticksuffix: '%', zerolinecolor: 'rgba(226,232,240,0.3)' },
    }));
  }

  function stockForecastCone(elId, fc) {
    const traces = [
      { x: fc.dates, y: fc.p95, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip' },
      { x: fc.dates, y: fc.p05, mode: 'lines', fill: 'tonexty', fillcolor: 'rgba(139,92,246,0.09)', line: { width: 0 }, name: 'P05–P95 (90%)', hoverinfo: 'skip' },
      { x: fc.dates, y: fc.p90, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip' },
      { x: fc.dates, y: fc.p10, mode: 'lines', fill: 'tonexty', fillcolor: 'rgba(59,130,246,0.18)', line: { width: 0 }, name: 'P10–P90 (80%)', hoverinfo: 'skip' },
      { x: fc.dates, y: fc.p75, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip' },
      { x: fc.dates, y: fc.p25, mode: 'lines', fill: 'tonexty', fillcolor: 'rgba(6,182,212,0.22)', line: { width: 0 }, name: 'P25–P75 (50%)', hoverinfo: 'skip' },
    ];
    (fc.samplePaths || []).forEach((p, idx) => {
      traces.push({
        x: fc.dates, y: p, mode: 'lines', showlegend: idx === 0, name: idx === 0 ? 'Sample Paths' : undefined,
        line: { color: 'rgba(203,213,225,0.20)', width: 0.9 }, hoverinfo: 'skip',
      });
    });
    traces.push(
      { x: fc.histDates, y: fc.histClose, name: 'Recent Close', type: 'scatter', mode: 'lines', line: { color: C.cyan, width: 2.2 }, hovertemplate: '₹ %{y:,.2f}<extra>Actual</extra>' },
      { x: fc.dates, y: fc.p50, name: 'Median (P50)', type: 'scatter', mode: 'lines', line: { color: C.amber, width: 2.4, dash: 'dash' }, hovertemplate: '₹ %{y:,.2f}<extra>Median P50</extra>' },
      { x: fc.dates, y: fc.p90, name: 'Bull (P90)', type: 'scatter', mode: 'lines', line: { color: C.emerald, width: 1.4, dash: 'dot' }, hovertemplate: '₹ %{y:,.2f}<extra>Bull P90</extra>' },
      { x: fc.dates, y: fc.p10, name: 'Bear (P10)', type: 'scatter', mode: 'lines', line: { color: C.red, width: 1.4, dash: 'dot' }, hovertemplate: '₹ %{y:,.2f}<extra>Bear P10</extra>' },
    );
    plot(elId, traces, baseLayout({
      margin: { t: 28, r: 18, b: 38, l: 64 },
      yaxis: { gridcolor: C.grid, title: { text: 'Price (₹)', font: { size: 11 } } },
    }));
  }

  function predVsActualScatter(elId, items) {
    const valid = items.filter(p => p.actual_return_pct != null);
    if (!valid.length) return;
    const minV = Math.min(...valid.map(p => Math.min(p.predicted_return_pct, p.actual_return_pct)), -5);
    const maxV = Math.max(...valid.map(p => Math.max(p.predicted_return_pct, p.actual_return_pct)), 5);
    const hits = valid.filter(p => p.dir_hit === true);
    const misses = valid.filter(p => p.dir_hit === false);
    plot(elId, [
      { x: [minV, maxV], y: [minV, maxV], mode: 'lines', name: 'Perfect Fit (y = x)', line: { color: 'rgba(248,250,252,0.28)', width: 1.3, dash: 'dash' }, hoverinfo: 'skip' },
      {
        x: hits.map(p => p.predicted_return_pct), y: hits.map(p => p.actual_return_pct),
        text: hits.map(p => p.symbol), name: `Direction Hit (${hits.length})`, mode: 'markers', type: 'scatter',
        marker: { color: C.emerald, size: 9, opacity: 0.85, line: { width: 1, color: '#0d1424' } },
        hovertemplate: '<b>%{text}</b><br>Predicted: %{x:+.2f}%<br>Actual: %{y:+.2f}%<extra>Hit</extra>',
      },
      {
        x: misses.map(p => p.predicted_return_pct), y: misses.map(p => p.actual_return_pct),
        text: misses.map(p => p.symbol), name: `Direction Miss (${misses.length})`, mode: 'markers', type: 'scatter',
        marker: { color: C.red, size: 9, opacity: 0.82, line: { width: 1, color: '#0d1424' } },
        hovertemplate: '<b>%{text}</b><br>Predicted: %{x:+.2f}%<br>Actual: %{y:+.2f}%<extra>Miss</extra>',
      },
    ], baseLayout({
      hovermode: 'closest',
      margin: { t: 28, r: 18, b: 48, l: 58 },
      xaxis: { gridcolor: C.grid, title: { text: 'Predicted Next-Day Return (%)', font: { size: 11 } }, ticksuffix: '%', zerolinecolor: 'rgba(148,163,184,0.28)' },
      yaxis: { gridcolor: C.grid, title: { text: 'Actual Next-Day Return (%)', font: { size: 11 } }, ticksuffix: '%', zerolinecolor: 'rgba(148,163,184,0.28)' },
    }));
  }

  function predMoversBar(elId, items) {
    const sorted = [...items].sort((a, b) => b.predicted_return_pct - a.predicted_return_pct);
    const pick = [...sorted.slice(0, 8), ...sorted.slice(-8)].filter((v, i, arr) => arr.findIndex(x => x.symbol === v.symbol) === i);
    pick.sort((a, b) => b.predicted_return_pct - a.predicted_return_pct);
    plot(elId, [{
      x: pick.map(p => p.symbol), y: pick.map(p => p.predicted_return_pct), type: 'bar',
      marker: { color: pick.map(p => p.predicted_return_pct >= 0 ? 'rgba(16,185,129,0.85)' : 'rgba(239,68,68,0.82)') },
      hovertemplate: '<b>%{x}</b><br>Predicted: %{y:+.2f}%<extra></extra>',
    }], baseLayout({
      showlegend: false,
      margin: { t: 18, r: 14, b: 64, l: 54 },
      xaxis: { gridcolor: 'rgba(0,0,0,0)', tickangle: -35, tickfont: { size: 10.5, family: "'JetBrains Mono', monospace" } },
      yaxis: { gridcolor: C.grid, ticksuffix: '%', zerolinecolor: 'rgba(226,232,240,0.28)' },
    }));
  }

  function predErrorHist(elId, items) {
    const errs = items.filter(p => p.actual_return_pct != null).map(p => p.actual_return_pct - p.predicted_return_pct);
    if (!errs.length) return;
    plot(elId, [{
      x: errs, type: 'histogram', nbinsx: 20, name: 'Residual (Actual − Predicted)',
      marker: { color: 'rgba(59,130,246,0.78)', line: { color: '#0d1424', width: 1 } },
      hovertemplate: 'Error bin: %{x:.1f}%<br>Count: %{y}<extra></extra>',
    }], baseLayout({
      showlegend: false,
      margin: { t: 20, r: 16, b: 44, l: 52 },
      xaxis: { gridcolor: C.grid, title: { text: 'Residual Error (Actual − Predicted, %)', font: { size: 11 } }, ticksuffix: '%' },
      yaxis: { gridcolor: C.grid, title: { text: 'Securities', font: { size: 11 } } },
    }));
  }

  function trainTestSplitBar(elId, trainN, testN, splitDate) {
    plot(elId, [
      { y: ['Chronological Split'], x: [trainN], name: `Training (${trainN.toLocaleString('en-IN')} rows · pre-${splitDate})`, type: 'bar', orientation: 'h', marker: { color: C.blue }, hovertemplate: '<b>Training Set</b><br>%{x:,.0f} records<extra></extra>' },
      { y: ['Chronological Split'], x: [testN], name: `Testing (${testN.toLocaleString('en-IN')} rows · post-${splitDate})`, type: 'bar', orientation: 'h', marker: { color: C.emerald }, hovertemplate: '<b>Testing Set</b><br>%{x:,.0f} records<extra></extra>' },
    ], baseLayout({
      barmode: 'stack',
      margin: { t: 38, r: 18, b: 36, l: 145 },
      xaxis: { gridcolor: C.grid, title: { text: 'Records', font: { size: 11 } } },
      yaxis: { gridcolor: 'rgba(0,0,0,0)' },
    }));
  }

  function horizonCompareBar(elId, horizonsObj) {
    const order = ['1', '5', '20', '60', '120'].filter(k => horizonsObj[k]);
    const labels = order.map(k => horizonsObj[k].label.replace(' Trading ', ' ').replace('Days', 'D').replace('Day', 'D'));
    const da = order.map(k => horizonsObj[k].directional_accuracy_pct);
    const mae = order.map(k => horizonsObj[k].test_mae);
    const bMae = order.map(k => horizonsObj[k].benchmark_zero_mae);
    plot(elId, [
      { x: labels, y: da, name: 'Directional Accuracy (%)', type: 'bar', yaxis: 'y', marker: { color: C.emerald, opacity: 0.86 }, hovertemplate: '<b>%{x}</b><br>Dir. Acc: %{y:.2f}%<extra></extra>' },
      { x: labels, y: mae, name: 'Model MAE (%)', type: 'scatter', mode: 'lines+markers', yaxis: 'y2', line: { color: C.blueBright, width: 2.3 }, marker: { size: 7 }, hovertemplate: '<b>%{x}</b><br>Model MAE: %{y:.2f}%<extra></extra>' },
      { x: labels, y: bMae, name: 'Naive Zero MAE (%)', type: 'scatter', mode: 'lines+markers', yaxis: 'y2', line: { color: C.amber, width: 1.8, dash: 'dash' }, marker: { size: 6, symbol: 'diamond' }, hovertemplate: '<b>%{x}</b><br>Zero-Ret Benchmark: %{y:.2f}%<extra></extra>' },
    ], baseLayout({
      margin: { t: 30, r: 58, b: 42, l: 54 },
      yaxis: { gridcolor: C.grid, range: [35, 75], ticksuffix: '%', title: { text: 'Dir. Acc %', font: { size: 11, color: C.emerald } } },
      yaxis2: { overlaying: 'y', side: 'right', showgrid: false, ticksuffix: '%', title: { text: 'MAE %', font: { size: 11, color: C.blueBright } } },
      shapes: [{ type: 'line', x0: -0.5, x1: labels.length - 0.5, y0: 50, y1: 50, line: { color: 'rgba(248,250,252,0.28)', width: 1, dash: 'dot' } }],
    }));
  }

  function multiHorizonForecastChart(elId, predsObj) {
    const order = ['1', '5', '20', '60', '120'].filter(k => predsObj[k]);
    const labels = order.map(k => k + 'D');
    const mid = order.map(k => predsObj[k].pred_return_pct);
    const errPlus = order.map(k => Math.max(0, predsObj[k].p90_return_pct - predsObj[k].pred_return_pct));
    const errMinus = order.map(k => Math.max(0, predsObj[k].pred_return_pct - predsObj[k].p10_return_pct));
    plot(elId, [{
      x: labels, y: mid, type: 'bar', name: 'Predicted Return (%)',
      marker: { color: mid.map(v => v >= 0 ? 'rgba(16,185,129,0.82)' : 'rgba(239,68,68,0.80)') },
      error_y: {
        type: 'data', symmetric: false,
        array: errPlus, arrayminus: errMinus,
        color: 'rgba(203,213,225,0.65)', thickness: 1.6, width: 6,
      },
      hovertemplate: '<b>%{x} Horizon</b><br>Pred. Return: %{y:+.2f}%<br>(Whiskers: Empirical P10–P90 band)<extra></extra>',
    }], baseLayout({
      showlegend: false,
      margin: { t: 22, r: 16, b: 38, l: 56 },
      xaxis: { gridcolor: 'rgba(0,0,0,0)' },
      yaxis: { gridcolor: C.grid, ticksuffix: '%', zerolinecolor: 'rgba(248,250,252,0.35)' },
    }));
  }

  return {
    C, turnoverArea, singleTurnoverArea, groupedYearBar, breadthChart,
    nseShareArea, ticketSizeLine, shareDonut, dualHistory, heatmap,
    dowBar, returnHist, treemap, hBar, stackedFormatYear, candlestick,
    paretoBar, liquidityScatter,
    outlookAnnualFan, outlookMonthlyFan, outlookBacktestChart, outlookSeasonalityBar, stockForecastCone,
    predVsActualScatter, predMoversBar, predErrorHist, trainTestSplitBar,
    horizonCompareBar, multiHorizonForecastChart,
  };
})();
