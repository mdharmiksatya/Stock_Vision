#!/usr/bin/env python3
"""StockVision Statistical Forecasting & Scenario Simulation Engine.

Zero external dependencies (Python 3.14 stdlib math/random/statistics).
Provides:
  1. Market-level probabilistic forecasts (2027-2029) using Damped Log-Linear Trend
     + Residual Volatility Bands + Multiplicative Monthly Seasonality (Holt-Winters style).
  2. Walk-forward backtest (train 2015-2024, test held-out 2025-2026) reporting MAPE/RMSE.
  3. Per-security Monte Carlo Geometric Brownian Motion (GBM) scenario cones with
     automatic unadjusted corporate-action jump filtering (splits/bonuses) and
     historical cone coverage backtest.

IMPORTANT: All outputs are historical statistical projections, NOT financial advice.
"""

import datetime
import math
import random


def _mean(xs):
    return sum(xs) / len(xs) if xs else 0.0


def _std(xs, ddof=1):
    n = len(xs)
    if n <= ddof:
        return 0.0
    m = _mean(xs)
    return math.sqrt(sum((x - m) ** 2 for x in xs) / (n - ddof))


def _percentile(sorted_vals, p):
    if not sorted_vals:
        return 0.0
    k = (len(sorted_vals) - 1) * p
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return sorted_vals[int(k)]
    return sorted_vals[f] * (c - k) + sorted_vals[c] * (k - f)


def _linear_fit(xs, ys):
    """Ordinary least squares y = a + b*x."""
    n = len(xs)
    if n < 2:
        return (ys[-1] if ys else 0.0), 0.0
    mx = _mean(xs)
    my = _mean(ys)
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    den = sum((x - mx) ** 2 for x in xs)
    b = num / den if den > 1e-12 else 0.0
    a = my - b * mx
    return a, b


def _damped_log_trend_forecast(years, vals, horizon_years=3, phi=0.88):
    """Fit weighted log-linear trend (recent years weighted more heavily) and project
    with exponential damping factor phi so long-term projections stay realistic.

    Returns dict with forecast list, residual std, and annualized growth rates.
    """
    valid = [(y, v) for y, v in zip(years, vals) if v > 0]
    if len(valid) < 3:
        last_v = valid[-1][1] if valid else 0.0
        last_y = valid[-1][0] if valid else 2026
        return {
            "base": [{"year": last_y + h, "base": last_v, "bull": last_v, "bear": last_v, "p05": last_v, "p95": last_v}
                     for h in range(1, horizon_years + 1)],
            "cagrHist": 0.0,
            "slopePct": 0.0,
            "residStd": 0.0,
        }

    # Shift x so last observed year = 0
    last_y = valid[-1][0]
    xs = [y - last_y for y, _ in valid]
    ys = [math.log(v) for _, v in valid]

    # Recency weights (gentle decay 0.85^age)
    ws = [0.85 ** abs(x) for x in xs]
    sw = sum(ws)
    mx = sum(w * x for w, x in zip(ws, xs)) / sw
    my = sum(w * y for w, y in zip(ws, ys)) / sw
    num = sum(w * (x - mx) * (y - my) for w, x, y in zip(ws, xs, ys))
    den = sum(w * (x - mx) ** 2 for w, x in zip(ws, xs))
    b = num / den if den > 1e-12 else 0.0
    a = my - b * mx

    # Residual std on log scale (unweighted for honest spread)
    resids = [y - (a + b * x) for x, y in zip(xs, ys)]
    resid_std = _std(resids, ddof=2 if len(resids) > 2 else 1)

    # Also compute actual trailing 5Y CAGR and full-period CAGR
    full_cagr = ((valid[-1][1] / valid[0][1]) ** (1.0 / max(1, valid[-1][0] - valid[0][0])) - 1.0) * 100.0
    anchor = math.log(valid[-1][1])

    out = []
    cum_phi = 0.0
    for h in range(1, horizon_years + 1):
        cum_phi += phi ** h
        mu = anchor + b * cum_phi
        # Uncertainty widens with sqrt(h)
        sigma_h = resid_std * math.sqrt(h * 1.15)
        out.append({
            "year": last_y + h,
            "base": math.exp(mu),
            "bear": math.exp(mu - 1.2816 * sigma_h),  # P10 (80% interval lower)
            "bull": math.exp(mu + 1.2816 * sigma_h),  # P90 (80% interval upper)
            "p05": math.exp(mu - 1.6449 * sigma_h),   # P05 (90% interval lower)
            "p95": math.exp(mu + 1.6449 * sigma_h),   # P95 (90% interval upper)
        })

    return {
        "base": out,
        "cagrHist": round(full_cagr, 2),
        "slopePct": round((math.exp(b) - 1.0) * 100.0, 2),
        "residStd": round(resid_std, 4),
    }


def _compute_monthly_forecast(month_rows, horizon_months=24, phi=0.90):
    """Multiplicative seasonality + damped log-linear trend over monthly series."""
    if len(month_rows) < 24:
        return {"hist": [], "forecast": [], "backtest": None, "seasonalIndex": []}

    # month_rows sorted by ym: [(ym, val), ...]
    yms = [r[0] for r in month_rows]
    vals = [max(1.0, r[1]) for r in month_rows]
    n = len(vals)

    # Trailing 12-month centered trend to extract seasonal indices
    log_vals = [math.log(v) for v in vals]
    by_m = {m: [] for m in range(1, 13)}
    for i in range(6, n - 6):
        local_avg = _mean(log_vals[i - 6 : i + 6])
        m_num = int(yms[i][5:7])
        by_m[m_num].append(log_vals[i] - local_avg)
    raw_s = {m: (_mean(by_m[m]) if by_m[m] else 0.0) for m in range(1, 13)}
    s_mean = _mean(list(raw_s.values()))
    seas = {m: raw_s[m] - s_mean for m in range(1, 13)}

    # Deseasonalized log series
    deseas = [log_vals[i] - seas[int(yms[i][5:7])] for i in range(n)]
    # Weighted linear fit (emphasize recent 5 years smoothly)
    xs = [i - (n - 1) for i in range(n)]
    ws = [0.975 ** abs(x) for x in xs]
    sw = sum(ws)
    mx = sum(w * x for w, x in zip(ws, xs)) / sw
    my = sum(w * y for w, y in zip(ws, deseas)) / sw
    b = sum(w * (x - mx) * (y - my) for w, x, y in zip(ws, xs, deseas)) / max(1e-12, sum(w * (x - mx) ** 2 for w, x in zip(ws, xs)))
    a = my - b * mx

    # Estimate residual volatility from recent 36 months (or all)
    recent_res = [deseas[i] - (a + b * xs[i]) for i in range(max(0, n - 48), n)]
    sigma_m = _std(recent_res, ddof=1)

    last_y = int(yms[-1][:4])
    last_m = int(yms[-1][5:7])
    anchor = a  # smoothed level at last observed month

    fc = []
    cum_phi = 0.0
    for h in range(1, horizon_months + 1):
        cum_phi += phi ** h
        mm = last_m + h
        fy = last_y + (mm - 1) // 12
        fm = ((mm - 1) % 12) + 1
        mu = anchor + b * cum_phi + seas[fm]
        sig = sigma_m * math.sqrt(1.0 + 0.14 * h)
        fc.append({
            "ym": f"{fy:04d}-{fm:02d}",
            "base": round(math.exp(mu), 1),
            "p10": round(math.exp(mu - 1.2816 * sig), 1),
            "p90": round(math.exp(mu + 1.2816 * sig), 1),
            "p05": round(math.exp(mu - 1.6449 * sig), 1),
            "p95": round(math.exp(mu + 1.6449 * sig), 1),
        })

    # Walk-forward backtest: train on everything before last 12 months, test last 12
    bt = None
    if n >= 36:
        cut = n - 12
        tr_xs = [i - (cut - 1) for i in range(cut)]
        tr_deseas = deseas[:cut]
        tr_ws = [0.975 ** abs(x) for x in tr_xs]
        tsw = sum(tr_ws)
        tmx = sum(w * x for w, x in zip(tr_ws, tr_xs)) / tsw
        tmy = sum(w * y for w, y in zip(tr_ws, tr_deseas)) / tsw
        tb = sum(w * (x - tmx) * (y - tmy) for w, x, y in zip(tr_ws, tr_xs, tr_deseas)) / max(1e-12, sum(w * (x - tmx) ** 2 for w, x in zip(tr_ws, tr_xs)))
        ta = tmy - tb * tmx
        preds, actuals, apes = [], [], []
        cp = 0.0
        for h in range(1, 13):
            cp += phi ** h
            idx = cut - 1 + h
            fm = int(yms[idx][5:7])
            p_val = math.exp(ta + tb * cp + seas[fm])
            a_val = vals[idx]
            preds.append(round(p_val, 1))
            actuals.append(round(a_val, 1))
            apes.append(abs(a_val - p_val) / a_val * 100.0)
        rmse = math.sqrt(_mean([(a - p) ** 2 for a, p in zip(actuals, preds)]))
        bt = {
            "months": yms[cut:],
            "actual": actuals,
            "predicted": preds,
            "mape": round(_mean(apes), 2),
            "rmse": round(rmse, 1),
        }

    return {
        "hist": [{"ym": yms[i], "val": round(vals[i], 1)} for i in range(max(0, n - 60), n)],
        "forecast": fc,
        "backtest": bt,
        "seasonalIndex": [{"month": m, "mult": round(math.exp(seas[m]), 3)} for m in range(1, 13)],
        "monthlySigma": round(sigma_m, 4),
    }


def compute_market_outlook(dashboard_data):
    """Build complete 2027-2029 Market Outlook payload from dashboard_data.json."""
    yex = dashboard_data.get("yearExchange", [])
    mex = dashboard_data.get("monthExchange", [])
    years = sorted({r["year"] for r in yex})

    def sum_year(field, ex_filter=None):
        out = []
        for y in years:
            rows = [r for r in yex if r["year"] == y and (ex_filter is None or r["ex"] == ex_filter)]
            out.append(sum(r[field] for r in rows))
        return out

    # Convert turnover to Lakh Crore (1e12 rupees), volume to K Crore (1e10 shares), trades to Billions (1e9)
    turn_all = [v / 1e12 for v in sum_year("turnover")]
    turn_bse = [v / 1e12 for v in sum_year("turnover", "BSE")]
    turn_nse = [v / 1e12 for v in sum_year("turnover", "NSE")]
    rows_all = [v / 1e6 for v in sum_year("rows")]  # Millions
    rows_bse = [v / 1e6 for v in sum_year("rows", "BSE")]
    rows_nse = [v / 1e6 for v in sum_year("rows", "NSE")]
    trades_all = [v / 1e9 for v in sum_year("trades")]  # Billions
    vol_all = [v / 1e10 for v in sum_year("volume")]  # K Cr shares

    fc_turn_all = _damped_log_trend_forecast(years, turn_all, 3, phi=0.88)
    fc_turn_bse = _damped_log_trend_forecast(years, turn_bse, 3, phi=0.88)
    fc_turn_nse = _damped_log_trend_forecast(years, turn_nse, 3, phi=0.88)
    fc_rows_all = _damped_log_trend_forecast(years, rows_all, 3, phi=0.86)
    fc_trades_all = _damped_log_trend_forecast(years, trades_all, 3, phi=0.88)
    fc_vol_all = _damped_log_trend_forecast(years, vol_all, 3, phi=0.86)

    # Walk-forward annual backtest: train 2015-2024 -> predict 2025 & 2026
    annual_bt = None
    if len(years) >= 8:
        tr_years = years[:-2]
        te_years = years[-2:]
        bt_turn = _damped_log_trend_forecast(tr_years, turn_all[:-2], 2, phi=0.88)["base"]
        bt_rows = _damped_log_trend_forecast(tr_years, rows_all[:-2], 2, phi=0.86)["base"]
        bt_trades = _damped_log_trend_forecast(tr_years, trades_all[:-2], 2, phi=0.88)["base"]

        def _err(preds, acts):
            apes = [abs(a - p) / a * 100.0 for p, a in zip(preds, acts) if a > 0]
            return round(_mean(apes), 2)

        annual_bt = {
            "testYears": te_years,
            "turnover": {
                "actual": [round(x, 2) for x in turn_all[-2:]],
                "predicted": [round(x["base"], 2) for x in bt_turn],
                "bear": [round(x["bear"], 2) for x in bt_turn],
                "bull": [round(x["bull"], 2) for x in bt_turn],
                "mape": _err([x["base"] for x in bt_turn], turn_all[-2:]),
            },
            "rows": {
                "actual": [round(x, 3) for x in rows_all[-2:]],
                "predicted": [round(x["base"], 3) for x in bt_rows],
                "mape": _err([x["base"] for x in bt_rows], rows_all[-2:]),
            },
            "trades": {
                "actual": [round(x, 2) for x in trades_all[-2:]],
                "predicted": [round(x["base"], 2) for x in bt_trades],
                "mape": _err([x["base"] for x in bt_trades], trades_all[-2:]),
            },
        }

    # Monthly turnover forecast (in ₹ Crore for clean readability)
    m_map = {}
    for r in mex:
        m_map[r["ym"]] = m_map.get(r["ym"], 0.0) + r["turnover"] / 1e7
    m_rows = sorted(m_map.items())
    monthly_fc = _compute_monthly_forecast(m_rows, horizon_months=24, phi=0.90)

    # Projected NSE turnover share (2027-2029)
    ex_share_fc = []
    for b, n in zip(fc_turn_bse["base"], fc_turn_nse["base"]):
        tot = b["base"] + n["base"]
        ex_share_fc.append({
            "year": b["year"],
            "nseSharePct": round(n["base"] / tot * 100.0, 2) if tot > 0 else 0,
            "bseSharePct": round(b["base"] / tot * 100.0, 2) if tot > 0 else 0,
            "nseTurnLCr": round(n["base"], 2),
            "bseTurnLCr": round(b["base"], 2),
        })

    return {
        "years": years,
        "lastYear": years[-1] if years else 2026,
        "history": {
            "turnoverAllLCr": [round(x, 2) for x in turn_all],
            "turnoverBseLCr": [round(x, 2) for x in turn_bse],
            "turnoverNseLCr": [round(x, 2) for x in turn_nse],
            "rowsAllM": [round(x, 3) for x in rows_all],
            "rowsBseM": [round(x, 3) for x in rows_bse],
            "rowsNseM": [round(x, 3) for x in rows_nse],
            "tradesAllB": [round(x, 2) for x in trades_all],
            "volAllKCr": [round(x, 2) for x in vol_all],
        },
        "forecasts": {
            "turnoverAll": fc_turn_all,
            "turnoverBse": fc_turn_bse,
            "turnoverNse": fc_turn_nse,
            "rowsAll": fc_rows_all,
            "tradesAll": fc_trades_all,
            "volAll": fc_vol_all,
        },
        "exchangeShareForecast": ex_share_fc,
        "monthlyTurnover": monthly_fc,
        "backtestAnnual": annual_bt,
        "methodology": {
            "annualModel": "Recency-Weighted Damped Log-Linear Trend (φ = 0.88) with P10–P90 / P05–P95 residual bands",
            "monthlyModel": "Multiplicative Seasonal Decomposition + Damped Log-Linear Trend (φ = 0.90)",
            "disclaimer": "Statistical scenario projections derived strictly from historical 2015–2026 Bhavcopy data. Not financial or investment advice.",
            "datesCorrected": bool(dashboard_data.get("kpis", {}).get("datesCorrected", False)),
        },
    }


def forecast_security_mc(rows, days=252, sims=600, lookback=756, seed=42):
    """Run Monte Carlo Geometric Brownian Motion forecast on a security's close series.

    Each element of rows is [date_iso, exchange, o, h, l, c, pc, vol, turn, trades, flags, ret].
    Automatically excludes extreme unadjusted jumps (|daily log return| > 0.30) such as
    stock splits/bonuses when calibrating drift and volatility.
    """
    valid = [r for r in rows if r[5] and r[5] > 0]
    if len(valid) < 30:
        return {"error": "Insufficient trading history (need at least 30 sessions) for reliable scenario simulation."}

    # Window for parameter estimation
    sample = valid[-lookback:] if (lookback > 0 and len(valid) > lookback) else valid
    log_rets = []
    excluded_jumps = 0
    for i in range(1, len(sample)):
        p0 = sample[i - 1][5]
        p1 = sample[i][5]
        if p0 <= 0 or p1 <= 0:
            continue
        lr = math.log(p1 / p0)
        if abs(lr) > 0.30:  # ~-26% to +35% single-day unadjusted jump (likely split/bonus)
            excluded_jumps += 1
            continue
        log_rets.append(lr)

    if len(log_rets) < 20:
        return {"error": "Too few clean daily return observations after corporate-action jump filtering."}

    mu_d = _mean(log_rets)
    sig_d = _std(log_rets, ddof=1)
    # Damp extreme drift slightly so multi-year projections stay grounded
    # (cap annualized raw drift to [-25%, +35%] before Bayesian shrinkage 65% toward market-neutral 6%)
    ann_drift_raw = mu_d * 252.0
    ann_drift_capped = max(-0.25, min(0.35, ann_drift_raw))
    ann_drift_used = 0.65 * ann_drift_capped + 0.35 * 0.06
    mu_adj = ann_drift_used / 252.0
    ann_vol = sig_d * math.sqrt(252.0)

    last_date_str = valid[-1][0]
    last_close = valid[-1][5]
    last_dt = datetime.date.fromisoformat(last_date_str)

    # Generate future business-day dates (Mon-Fri)
    fut_dates = []
    cur = last_dt
    while len(fut_dates) < days:
        cur += datetime.timedelta(days=1)
        if cur.weekday() < 5:
            fut_dates.append(cur.isoformat())

    # Simulate GBM paths (deterministic seed per security + horizon for reproducibility)
    rng = random.Random(seed + days + int(last_close * 100) % 997)
    drift_term = mu_adj - 0.5 * (sig_d ** 2)

    # Store quantiles at sampled time steps (every ~5 days for fast JSON + smooth curve)
    step = 1 if days <= 90 else (2 if days <= 180 else (5 if days <= 360 else 7))
    sample_idx = list(range(0, days, step))
    if sample_idx[-1] != days - 1:
        sample_idx.append(days - 1)
    sample_set = set(sample_idx)
    idx_pos = {idx: pos for pos, idx in enumerate(sample_idx)}

    cols = [[] for _ in range(len(sample_idx))]
    sample_paths = []
    terminal = []
    for s_i in range(sims):
        log_p = math.log(last_close)
        keep_path = s_i < 5
        path_pts = [round(last_close, 2)] if keep_path else None
        for d_i in range(days):
            z = rng.gauss(0.0, 1.0)
            log_p += drift_term + sig_d * z
            if d_i in sample_set:
                val = math.exp(log_p)
                cols[idx_pos[d_i]].append(val)
                if keep_path:
                    path_pts.append(round(val, 2))
        terminal.append(math.exp(log_p))
        if keep_path:
            sample_paths.append(path_pts)

    dates_out = [last_date_str] + [fut_dates[i] for i in sample_idx]
    p05, p10, p25, p50, p75, p90, p95 = [last_close], [last_close], [last_close], [last_close], [last_close], [last_close], [last_close]
    for col in cols:
        col.sort()
        p05.append(round(_percentile(col, 0.05), 2))
        p10.append(round(_percentile(col, 0.10), 2))
        p25.append(round(_percentile(col, 0.25), 2))
        p50.append(round(_percentile(col, 0.50), 2))
        p75.append(round(_percentile(col, 0.75), 2))
        p90.append(round(_percentile(col, 0.90), 2))
        p95.append(round(_percentile(col, 0.95), 2))

    terminal.sort()
    prob_up = sum(1 for v in terminal if v > last_close) / sims * 100.0
    prob_plus20 = sum(1 for v in terminal if v >= last_close * 1.20) / sims * 100.0
    prob_minus20 = sum(1 for v in terminal if v <= last_close * 0.80) / sims * 100.0

    # Simple historical cone coverage backtest (check prior 126-day windows inside valid series)
    bt_hits, bt_total = 0, 0
    if len(valid) >= 320:
        for end_i in range(252, len(valid), 42):
            start_i = end_i - 126
            if start_i < 60:
                continue
            p_start = valid[start_i][5]
            p_end = valid[end_i][5]
            # Estimate vol on trailing window before start_i
            w_rets = []
            for j in range(max(1, start_i - 126), start_i + 1):
                if valid[j - 1][5] > 0 and valid[j][5] > 0:
                    lr = math.log(valid[j][5] / valid[j - 1][5])
                    if abs(lr) <= 0.30:
                        w_rets.append(lr)
            if len(w_rets) >= 30:
                ws = _std(w_rets, ddof=1)
                wm = _mean(w_rets)
                lo = p_start * math.exp((wm - 0.5 * ws * ws) * 126 - 1.2816 * ws * math.sqrt(126))
                hi = p_start * math.exp((wm - 0.5 * ws * ws) * 126 + 1.2816 * ws * math.sqrt(126))
                bt_total += 1
                if lo <= p_end <= hi:
                    bt_hits += 1

    # Recent historical context (last 120 trading days) so cone connects seamlessly
    hist_ctx = valid[-120:]
    return {
        "lastDate": last_date_str,
        "lastClose": round(last_close, 2),
        "days": days,
        "sims": sims,
        "lookbackUsed": len(sample),
        "cleanReturns": len(log_rets),
        "excludedJumps": excluded_jumps,
        "annualizedVolPct": round(ann_vol * 100.0, 2),
        "rawAnnualDriftPct": round(ann_drift_raw * 100.0, 2),
        "modelAnnualDriftPct": round(ann_drift_used * 100.0, 2),
        "probHigherPct": round(prob_up, 1),
        "probPlus20Pct": round(prob_plus20, 1),
        "probMinus20Pct": round(prob_minus20, 1),
        "endBearP10": p10[-1],
        "endMedianP50": p50[-1],
        "endBullP90": p90[-1],
        "endP05": p05[-1],
        "endP95": p95[-1],
        "histDates": [r[0] for r in hist_ctx],
        "histClose": [round(r[5], 2) for r in hist_ctx],
        "dates": dates_out,
        "p05": p05, "p10": p10, "p25": p25, "p50": p50, "p75": p75, "p90": p90, "p95": p95,
        "samplePaths": sample_paths,
        "backtest80PctCoverage": round(bt_hits / bt_total * 100.0, 1) if bt_total > 0 else None,
        "backtestWindows": bt_total,
    }
