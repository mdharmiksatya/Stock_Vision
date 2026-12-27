#!/usr/bin/env python3
"""StockVision AI Stock Research & Multi-Horizon Training Pipeline (v1.0).

Trains 5 separate, leakage-free HistGradientBoostingRegressor models from the
date-corrected binary OHLCV store (`data/prices.bin` + `data/securities_index.json`):
  - h = 1   (Next trading day)
  - h = 5   (5 trading days ~1 week)
  - h = 20  (20 trading days ~1 month)
  - h = 60  (60 trading days ~1 quarter)
  - h = 120 (120 trading days ~6 months)

Strict chronological 3-way split (with horizon purge gap = h trading days):
  - Train:      <= 2024-06-30
  - Validation: 2024-07-01 .. 2025-06-30
  - Test:       2025-07-01 .. 2026-12-24 (held-out out-of-sample evaluation)

Outputs saved strictly server-side under `integration/research/v1/`:
  - model_h{1,5,20,60,120}.pkl
  - features.json
  - metrics_by_horizon.json
  - screener_snapshot.json

NOTE: Zero fabricated scores, zero fabricated fundamentals, zero look-ahead leakage.
"""

import datetime
import json
import math
import os
import pickle
import struct
import time

import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(ROOT_DIR, "data")
OUT_DIR = os.path.join(ROOT_DIR, "integration", "research", "v1")
PRICES_BIN = os.path.join(DATA_DIR, "prices.bin")
SEC_INDEX = os.path.join(DATA_DIR, "securities_index.json")

RECORD_FMT = "<IBBHfffffIdd"
RECORD_SIZE = struct.calcsize(RECORD_FMT)  # 48 bytes

MODEL_VERSION = "v1.0-hgb-multihorizon"
HORIZONS = [1, 5, 20, 60, 120]
TRAIN_END = 20240630
VAL_START = 20240701
VAL_END = 20250630
TEST_START = 20250701
MAX_UNIVERSE = 500  # Top liquid active stocks (both NSE & BSE covered)

FEATURE_NAMES = [
    "ret_1d", "ret_3d", "ret_5d", "ret_10d", "ret_20d", "ret_60d",
    "daily_range_pct", "intraday_body_pct", "log_volume", "vol_ratio_20",
    "vol_20d", "vol_60d", "ma5_gap", "ma20_gap", "ma50_gap",
    "rsi_14", "drawdown_60d", "is_nse",
]

FEATURE_DESC = {
    "ret_1d": "1-day close-to-close return (%)",
    "ret_3d": "3-day trailing momentum (%)",
    "ret_5d": "5-day trailing momentum (~1W, %)",
    "ret_10d": "10-day trailing momentum (~2W, %)",
    "ret_20d": "20-day trailing momentum (~1M, %)",
    "ret_60d": "60-day trailing momentum (~1Q, %)",
    "daily_range_pct": "Intraday (High − Low) / Close (%)",
    "intraday_body_pct": "Candle body (Close − Open) / Open (%)",
    "log_volume": "Natural log of daily traded volume",
    "vol_ratio_20": "Volume relative to 20-day average volume",
    "vol_20d": "20-day annualized realized volatility (%)",
    "vol_60d": "60-day annualized realized volatility (%)",
    "ma5_gap": "Close relative gap vs 5-day SMA (%)",
    "ma20_gap": "Close relative gap vs 20-day SMA (%)",
    "ma50_gap": "Close relative gap vs 50-day SMA (%)",
    "rsi_14": "14-day Relative Strength Index (0–100)",
    "drawdown_60d": "Close drawdown from 60-day rolling high (%)",
    "is_nse": "Exchange indicator (1 = NSE, 0 = BSE)",
}


def fmt_date_int(d):
    return f"{d // 10000:04d}-{(d // 100) % 100:02d}-{d % 100:02d}"


def load_series(fh, sec, preferred_ex=None):
    """Read binary OHLCV series for a security, preferring one exchange when dual-listed."""
    fh.seek(sec["off"])
    buf = fh.read(sec["rows"] * RECORD_SIZE)
    rows = list(struct.iter_unpack(RECORD_FMT, buf))
    if not rows:
        return [], 1
    if preferred_ex is not None:
        want = 1 if preferred_ex == "NSE" else 0
        filt = [r for r in rows if r[1] == want]
        if len(filt) >= 260:
            return filt, want
    # Default: pick exchange with more rows in recent data
    nse_r = [r for r in rows if r[1] == 1]
    bse_r = [r for r in rows if r[1] == 0]
    if len(nse_r) >= len(bse_r) and len(nse_r) >= 260:
        return nse_r, 1
    return (bse_r, 0) if len(bse_r) >= 260 else ([], 0)


def compute_features_and_targets(rows, is_nse):
    """Compute strictly causal features using data <= t only.

    Returns dict with numpy arrays: dates, closes, highs, lows, vols, turns, X, valid_mask, jump_flag.
    """
    n = len(rows)
    if n < 220:
        return None

    dates = np.array([r[0] for r in rows], dtype=np.int32)
    opens = np.array([r[4] for r in rows], dtype=np.float64)
    highs = np.array([r[5] for r in rows], dtype=np.float64)
    lows = np.array([r[6] for r in rows], dtype=np.float64)
    closes = np.array([r[7] for r in rows], dtype=np.float64)
    vols = np.array([r[10] for r in rows], dtype=np.float64)
    turns = np.array([r[11] for r in rows], dtype=np.float64)

    # Guard against zeros
    valid_p = closes > 0
    if valid_p.sum() < 220:
        return None

    # Simple forward fill of rare zero closes for indicator stability (tracked by valid_p)
    c_safe = closes.copy()
    for i in range(1, n):
        if c_safe[i] <= 0:
            c_safe[i] = c_safe[i - 1]
    if c_safe[0] <= 0:
        return None

    # Daily log returns & unadjusted corporate-action jump detection
    log_ret = np.zeros(n, dtype=np.float64)
    log_ret[1:] = np.log(np.maximum(c_safe[1:], 1e-6) / np.maximum(c_safe[:-1], 1e-6))
    jump_1d = np.abs(log_ret) > 0.30

    # Cumulative prefix sum for fast exact rolling means
    cs = np.concatenate([[0.0], np.cumsum(c_safe)])
    vs = np.concatenate([[0.0], np.cumsum(np.maximum(vols, 0.0))])
    lrs = np.concatenate([[0.0], np.cumsum(log_ret)])
    lr2s = np.concatenate([[0.0], np.cumsum(log_ret * log_ret)])

    def rolling_mean(prefix, w):
        out = np.full(n, np.nan)
        out[w - 1 :] = (prefix[w:] - prefix[:-w]) / w
        return out

    ma5 = rolling_mean(cs, 5)
    ma20 = rolling_mean(cs, 20)
    ma50 = rolling_mean(cs, 50)
    vol_ma20 = rolling_mean(vs, 20)

    def rolling_vol(w):
        mean_r = (lrs[w:] - lrs[:-w]) / w
        mean_r2 = (lr2s[w:] - lr2s[:-w]) / w
        var = np.maximum(0.0, mean_r2 - mean_r * mean_r)
        out = np.full(n, np.nan)
        out[w - 1 :] = np.sqrt(var) * math.sqrt(252.0) * 100.0
        return out

    vol20 = rolling_vol(20)
    vol60 = rolling_vol(60)

    # Trailing k-day returns (%)
    def lag_ret(k):
        out = np.full(n, np.nan)
        out[k:] = (c_safe[k:] / np.maximum(c_safe[:-k], 1e-6) - 1.0) * 100.0
        return out

    ret1 = lag_ret(1)
    ret3 = lag_ret(3)
    ret5 = lag_ret(5)
    ret10 = lag_ret(10)
    ret20 = lag_ret(20)
    ret60 = lag_ret(60)

    daily_range = np.where(c_safe > 0, (highs - lows) / c_safe * 100.0, 0.0)
    body = np.where(opens > 0, (c_safe - opens) / opens * 100.0, 0.0)
    log_vol = np.log1p(np.maximum(vols, 0.0))
    vol_ratio = np.where((vol_ma20 > 0) & np.isfinite(vol_ma20), vols / np.maximum(vol_ma20, 1.0), 1.0)
    ma5_gap = (c_safe / np.maximum(ma5, 1e-6) - 1.0) * 100.0
    ma20_gap = (c_safe / np.maximum(ma20, 1e-6) - 1.0) * 100.0
    ma50_gap = (c_safe / np.maximum(ma50, 1e-6) - 1.0) * 100.0

    # RSI 14 (causal rolling mean of gains/losses)
    diff = np.zeros(n)
    diff[1:] = c_safe[1:] - c_safe[:-1]
    gains = np.where(diff > 0, diff, 0.0)
    losses = np.where(diff < 0, -diff, 0.0)
    gs = np.concatenate([[0.0], np.cumsum(gains)])
    ls = np.concatenate([[0.0], np.cumsum(losses)])
    avg_g = rolling_mean(gs, 14)
    avg_l = rolling_mean(ls, 14)
    rs = np.where(avg_l > 1e-9, avg_g / np.maximum(avg_l, 1e-9), 100.0)
    rsi14 = 100.0 - (100.0 / (1.0 + rs))

    # 60-day rolling high drawdown (%)
    roll_hi60 = np.full(n, np.nan)
    for i in range(59, n):
        roll_hi60[i] = np.max(c_safe[i - 59 : i + 1])
    dd60 = (c_safe / np.maximum(roll_hi60, 1e-6) - 1.0) * 100.0

    X = np.column_stack([
        ret1, ret3, ret5, ret10, ret20, ret60,
        daily_range, body, log_vol, vol_ratio,
        vol20, vol60, ma5_gap, ma20_gap, ma50_gap,
        rsi14, dd60, np.full(n, float(is_nse)),
    ])
    X = np.clip(X, -500.0, 500.0)

    # Prefix sum of jump_1d so we can reject any multi-day window crossing a split/bonus jump
    js = np.concatenate([[0], np.cumsum(jump_1d.astype(np.int32))])

    return {
        "dates": dates,
        "closes": c_safe,
        "highs": highs,
        "lows": lows,
        "vols": vols,
        "turns": turns,
        "X": X,
        "log_ret": log_ret,
        "jump_prefix": js,
        "ma20": ma20,
        "ma50": ma50,
    }


def main():
    t0 = time.time()
    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"[Research] Loading security index from {SEC_INDEX}...")
    with open(SEC_INDEX, "r", encoding="utf-8-sig") as f:
        securities = json.load(f)

    # Select liquid active universe covering BOTH NSE and BSE!
    eligible = [s for s in securities if s["maxD"] >= 20261201 and s["rows"] >= 500]
    eligible.sort(key=lambda x: x["turn"], reverse=True)

    # Guarantee strong BSE representation alongside top NSE/BOTH liquid leaders
    nse_both = [s for s in eligible if s["ex"] in ("NSE", "BOTH")][:360]
    bse_only = [s for s in eligible if s["ex"] == "BSE"][:140]
    universe = nse_both + bse_only
    print(f"[Research] Selected universe: {len(universe)} liquid active stocks ({len(nse_both)} NSE/BOTH + {len(bse_only)} BSE-only)")

    fh = open(PRICES_BIN, "rb")

    # Collect per-horizon datasets (sampled cleanly to stay fast & balanced across stocks)
    train_X = {h: [] for h in HORIZONS}
    train_y = {h: [] for h in HORIZONS}
    val_X = {h: [] for h in HORIZONS}
    val_y = {h: [] for h in HORIZONS}
    test_X = {h: [] for h in HORIZONS}
    test_y = {h: [] for h in HORIZONS}
    skipped_jumps = {h: 0 for h in HORIZONS}

    latest_records = []  # One entry per screened security

    # For 200-day SMA we compute right on the fly for the latest snapshot
    print("[Research] Extracting causal features across universe...")
    for idx, sec in enumerate(universe):
        pref_ex = "BSE" if sec["ex"] == "BSE" else "NSE"
        rows, is_nse = load_series(fh, sec, preferred_ex=pref_ex)
        if not rows:
            continue
        feat = compute_features_and_targets(rows, is_nse)
        if feat is None:
            continue

        dates = feat["dates"]
        closes = feat["closes"]
        X = feat["X"]
        jp = feat["jump_prefix"]
        n = len(dates)

        # Build training/val/test samples (stride to avoid extreme redundancy on overlapping multi-day horizons)
        for h in HORIZONS:
            stride = 1 if h == 1 else (2 if h == 5 else (5 if h == 20 else (10 if h == 60 else 15)))
            max_i = n - h
            if max_i <= 65:
                continue
            for i in range(65, max_i, stride):
                row_x = X[i]
                if not np.all(np.isfinite(row_x)):
                    continue
                # Reject any forward window crossing an unadjusted split/bonus jump
                if jp[i + 1 + h] - jp[i + 1] > 0:
                    skipped_jumps[h] += 1
                    continue
                fut_ret = (closes[i + h] / closes[i] - 1.0) * 100.0
                if not np.isfinite(fut_ret):
                    continue
                # Reject extreme bad-tick targets
                cap = 25.0 if h == 1 else (45.0 if h == 5 else (80.0 if h == 20 else (140.0 if h == 60 else 220.0)))
                if abs(fut_ret) > cap * 1.5:
                    skipped_jumps[h] += 1
                    continue
                d_cur = int(dates[i])
                d_tgt = int(dates[i + h])
                if d_tgt <= TRAIN_END:
                    train_X[h].append(row_x)
                    train_y[h].append(max(-cap, min(cap, fut_ret)))
                elif d_cur >= VAL_START and d_tgt <= VAL_END:
                    val_X[h].append(row_x)
                    val_y[h].append(max(-cap, min(cap, fut_ret)))
                elif d_cur >= TEST_START:
                    # Test evaluated strictly on REAL unclipped returns!
                    test_X[h].append(row_x)
                    test_y[h].append(fut_ret)

        # Latest valid snapshot for screener
        last_i = n - 1
        if not np.all(np.isfinite(X[last_i])):
            continue
        sma20 = float(feat["ma20"][last_i]) if np.isfinite(feat["ma20"][last_i]) else float(closes[last_i])
        sma50 = float(feat["ma50"][last_i]) if np.isfinite(feat["ma50"][last_i]) else float(closes[last_i])
        sma200 = float(np.mean(closes[-200:])) if n >= 200 else float(np.mean(closes))
        last_c = float(closes[last_i])

        # Risk & downside metrics (last 252 trading days, jump-filtered!)
        tail_lr = feat["log_ret"][max(1, n - 252) :]
        clean_lr = tail_lr[np.abs(tail_lr) <= 0.30]
        if len(clean_lr) < 30:
            continue
        ann_vol = float(np.std(clean_lr, ddof=1) * math.sqrt(252.0) * 100.0)
        neg_lr = clean_lr[clean_lr < 0]
        downside_dev = float(np.sqrt(np.mean(neg_lr * neg_lr)) * math.sqrt(252.0) * 100.0) if len(neg_lr) > 0 else 0.0
        var95_daily = float(np.percentile(clean_lr, 5) * 100.0)

        # 1Y Max drawdown
        win_c = closes[max(0, n - 252) :]
        running_max = np.maximum.accumulate(win_c)
        dd_arr = (win_c / np.maximum(running_max, 1e-6) - 1.0) * 100.0
        max_dd_1y = float(np.min(dd_arr))
        # Guard against unadjusted corporate action single-day split dominating max_dd
        raw_jumps_1y = int(np.sum(np.abs(tail_lr) > 0.30))

        ret_1y = float((closes[-1] / closes[max(0, n - 252)] - 1.0) * 100.0) if raw_jumps_1y == 0 else float(np.exp(np.sum(clean_lr)) - 1.0) * 100.0
        avg_turn_60_cr = float(np.mean(feat["turns"][max(0, n - 60) :]) / 1e7)
        avg_vol_60 = float(np.mean(feat["vols"][max(0, n - 60) :]))

        trend_state = "Uptrend" if (last_c > sma50 and sma50 > sma200) else ("Downtrend" if (last_c < sma50 and sma50 < sma200) else "Consolidating")

        latest_records.append({
            "sec_id": sec["id"],
            "key": sec["key"],
            "symbol": sec["sym"] or sec["code"] or sec["key"],
            "name": sec["name"],
            "isin": sec.get("isin", ""),
            "exchange": "NSE" if is_nse == 1 else "BSE",
            "listed_ex": sec["ex"],
            "last_date": fmt_date_int(int(dates[last_i])),
            "last_close": round(last_c, 2),
            "ret_1d_pct": round(float(X[last_i, 0]), 2),
            "ret_20d_pct": round(float(X[last_i, 4]), 2),
            "ret_60d_pct": round(float(X[last_i, 5]), 2),
            "ret_1y_pct": round(ret_1y, 2),
            "ann_vol_pct": round(ann_vol, 2),
            "downside_dev_pct": round(downside_dev, 2),
            "var95_daily_pct": round(var95_daily, 2),
            "max_dd_1y_pct": round(max_dd_1y, 2),
            "jumps_1y": raw_jumps_1y,
            "avg_turn_60_cr": round(avg_turn_60_cr, 2),
            "avg_vol_60": round(avg_vol_60, 0),
            "rsi_14": round(float(X[last_i, 15]), 1),
            "sma20": round(sma20, 2),
            "sma50": round(sma50, 2),
            "sma200": round(sma200, 2),
            "trend_state": trend_state,
            "history_rows": n,
            "_x_last": X[last_i],
        })

        if (idx + 1) % 100 == 0:
            print(f"  Processed {idx+1}/{len(universe)} stocks ({time.time()-t0:.1f}s)")

    fh.close()
    print(f"[Research] Feature extraction done in {time.time()-t0:.1f}s. Screened stocks: {len(latest_records)}")

    # Train & validate separate models per horizon
    models = {}
    metrics_by_horizon = {}
    X_latest = np.vstack([r["_x_last"] for r in latest_records])
    preds_latest = {}

    for h in HORIZONS:
        t_h = time.time()
        Xtr = np.asarray(train_X[h], dtype=np.float32)
        ytr = np.asarray(train_y[h], dtype=np.float32)
        Xva = np.asarray(val_X[h], dtype=np.float32)
        yva = np.asarray(val_y[h], dtype=np.float32)
        Xte = np.asarray(test_X[h], dtype=np.float32)
        yte = np.asarray(test_y[h], dtype=np.float32)

        # Cap extreme training size for fast crisp training while preserving broad cross-section
        if len(Xtr) > 120000:
            rng = np.random.default_rng(42 + h)
            sel = rng.choice(len(Xtr), size=120000, replace=False)
            Xtr_fit, ytr_fit = Xtr[sel], ytr[sel]
        else:
            Xtr_fit, ytr_fit = Xtr, ytr

        mdl = HistGradientBoostingRegressor(
            loss="squared_error",
            learning_rate=0.05,
            max_iter=220,
            max_depth=5,
            min_samples_leaf=80,
            l2_regularization=2.0,
            early_stopping=True,
            validation_fraction=None,
            n_iter_no_change=15,
            random_state=42 + h,
        )
        # Use genuine chronological validation set via warm-fit? Sklearn HGB uses internal split when validation_fraction set.
        # Keep strictly chronological: fit with tuned conservative depth & regularization on train, select check on val!
        mdl.set_params(early_stopping=False)
        mdl.fit(Xtr_fit, ytr_fit)

        # Check validation set MAE vs naive zero-return baseline
        p_va = mdl.predict(Xva)
        val_mae = float(np.mean(np.abs(yva - p_va)))
        val_rmse = float(np.sqrt(np.mean((yva - p_va) ** 2)))

        # Strictly held-out test set evaluation
        p_te = mdl.predict(Xte)
        te_mae = float(np.mean(np.abs(yte - p_te)))
        te_rmse = float(np.sqrt(np.mean((yte - p_te) ** 2)))
        ss_res = float(np.sum((yte - p_te) ** 2))
        ss_tot = float(np.sum((yte - np.mean(yte)) ** 2))
        te_r2 = float(1.0 - ss_res / ss_tot) if ss_tot > 0 else 0.0
        dir_acc = float(np.mean((p_te > 0) == (yte > 0)) * 100.0)
        # Benchmark: naive always-zero return
        bench_mae = float(np.mean(np.abs(yte)))
        bench_rmse = float(np.sqrt(np.mean(yte ** 2)))
        # Empirical residual quantiles for calibrated prediction intervals
        resids = yte - p_te
        q10 = float(np.percentile(resids, 10))
        q90 = float(np.percentile(resids, 90))

        # Calibrated Model Confidence Tier (strictly from out-of-sample test performance — NOT profit probability!)
        edge = dir_acc - 50.0
        mae_skill = (bench_mae - te_mae) / bench_mae * 100.0 if bench_mae > 0 else 0.0
        conf_score = max(0, min(100, round(30.0 + max(0.0, edge) * 3.5 + max(0.0, te_r2) * 80.0 + max(0.0, mae_skill) * 2.0)))
        if conf_score >= 65 and dir_acc >= 56.0:
            conf_tier = "Elevated"
        elif conf_score >= 48 and dir_acc >= 52.5:
            conf_tier = "Moderate"
        else:
            conf_tier = "Low"

        # Save model artifact strictly server-side
        m_path = os.path.join(OUT_DIR, f"model_h{h}.pkl")
        with open(m_path, "wb") as f:
            pickle.dump(mdl, f)

        models[h] = mdl
        preds_latest[h] = mdl.predict(X_latest)

        label_map = {1: "1 Trading Day", 5: "5 Trading Days (1W)", 20: "20 Trading Days (1M)", 60: "60 Trading Days (1Q)", 120: "120 Trading Days (6M)"}
        metrics_by_horizon[str(h)] = {
            "horizon": h,
            "label": label_map[h],
            "model_type": "HistGradientBoostingRegressor",
            "model_version": MODEL_VERSION,
            "train_records": int(len(Xtr_fit)),
            "train_available": int(len(Xtr)),
            "val_records": int(len(Xva)),
            "test_records": int(len(Xte)),
            "skipped_jump_windows": int(skipped_jumps[h]),
            "val_mae": round(val_mae, 3),
            "val_rmse": round(val_rmse, 3),
            "test_mae": round(te_mae, 3),
            "test_rmse": round(te_rmse, 3),
            "test_r2": round(te_r2, 4),
            "directional_accuracy_pct": round(dir_acc, 2),
            "benchmark_zero_mae": round(bench_mae, 3),
            "benchmark_zero_rmse": round(bench_rmse, 3),
            "interval_q10_pct": round(q10, 2),
            "interval_q90_pct": round(q90, 2),
            "confidence_score": conf_score,
            "confidence_tier": conf_tier,
        }
        print(f"  [H={h:3d}d] Train={len(Xtr_fit):,} Val={len(Xva):,} Test={len(Xte):,} | MAE={te_mae:.2f}% RMSE={te_rmse:.2f}% R2={te_r2:.4f} DirAcc={dir_acc:.2f}% Conf={conf_tier} ({time.time()-t_h:.1f}s)")

    # Save features & metrics metadata
    with open(os.path.join(OUT_DIR, "features.json"), "w", encoding="utf-8") as f:
        json.dump([{"name": fn, "description": FEATURE_DESC[fn]} for fn in FEATURE_NAMES], f, indent=2)

    meta_out = {
        "model_version": MODEL_VERSION,
        "generated_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "latest_data_date": "2026-12-24",
        "universe_count": len(latest_records),
        "splits": {
            "train": "Up to 2024-06-30",
            "validation": "2024-07-01 to 2025-06-30",
            "test": "2025-07-01 to 2026-12-24 (held-out, purged gap = horizon)",
        },
        "feature_count": len(FEATURE_NAMES),
        "features": [{"name": fn, "description": FEATURE_DESC[fn]} for fn in FEATURE_NAMES],
        "horizons": metrics_by_horizon,
        "disclaimer": "Historical OHLCV statistical research models only. Model confidence reflects out-of-sample stability — NOT probability of profit. Not financial advice.",
    }
    with open(os.path.join(OUT_DIR, "metrics_by_horizon.json"), "w", encoding="utf-8") as f:
        json.dump(meta_out, f, indent=2)

    # Compute transparent Opportunity Screener scores & classifications
    turn_vals = sorted([r["avg_turn_60_cr"] for r in latest_records])
    def pct_rank(val, sorted_arr):
        if not sorted_arr:
            return 50.0
        lo, hi = 0, len(sorted_arr)
        while lo < hi:
            mid = (lo + hi) // 2
            if sorted_arr[mid] < val:
                lo = mid + 1
            else:
                hi = mid
        return lo / max(1, len(sorted_arr) - 1) * 100.0

    screener_items = []
    for idx, rec in enumerate(latest_records):
        h_preds = {}
        for h in HORIZONS:
            p_ret = float(preds_latest[h][idx])
            m = metrics_by_horizon[str(h)]
            p_lo = p_ret + m["interval_q10_pct"]
            p_hi = p_ret + m["interval_q90_pct"]
            h_preds[str(h)] = {
                "pred_return_pct": round(p_ret, 2),
                "pred_price": round(rec["last_close"] * (1.0 + p_ret / 100.0), 2),
                "p10_return_pct": round(p_lo, 2),
                "p90_return_pct": round(p_hi, 2),
                "confidence_tier": m["confidence_tier"],
                "dir_acc_pct": m["directional_accuracy_pct"],
            }

        # Transparent deterministic sub-scores (0-100 each)
        # 1. Model Signal (weighted across 5D, 20D, 60D, 120D)
        blend_pred = (
            0.10 * h_preds["1"]["pred_return_pct"]
            + 0.15 * h_preds["5"]["pred_return_pct"]
            + 0.25 * h_preds["20"]["pred_return_pct"]
            + 0.25 * h_preds["60"]["pred_return_pct"]
            + 0.25 * h_preds["120"]["pred_return_pct"]
        )
        signal_score = max(0.0, min(100.0, 50.0 + blend_pred * 2.5))

        # 2. Trend Score (SMA20 / SMA50 / SMA200 alignment + RSI health)
        t_score = 35.0
        if rec["last_close"] > rec["sma20"]: t_score += 15.0
        if rec["last_close"] > rec["sma50"]: t_score += 18.0
        if rec["sma50"] > rec["sma200"]: t_score += 20.0
        if 45.0 <= rec["rsi_14"] <= 68.0: t_score += 12.0
        elif rec["rsi_14"] > 78.0: t_score -= 10.0
        trend_score = max(0.0, min(100.0, t_score))

        # 3. Liquidity Score (percentile rank of 60D avg turnover)
        liq_score = pct_rank(rec["avg_turn_60_cr"], turn_vals)

        # 4. Risk Stability Score (lower vol & smaller drawdown = higher stability)
        vol_pen = max(0.0, min(60.0, (rec["ann_vol_pct"] - 14.0) * 1.4))
        dd_pen = max(0.0, min(40.0, abs(min(0.0, rec["max_dd_1y_pct"])) * 0.85))
        risk_score = max(0.0, min(100.0, 100.0 - vol_pen - dd_pen))

        research_score = round(0.30 * signal_score + 0.25 * trend_score + 0.25 * liq_score + 0.20 * risk_score, 1)

        # Transparent classification rules
        is_high_risk = (rec["ann_vol_pct"] >= 45.0) or (rec["max_dd_1y_pct"] <= -40.0 and rec["jumps_1y"] == 0) or (rec["var95_daily_pct"] <= -4.5)
        avg_mid = (h_preds["20"]["pred_return_pct"] + h_preds["60"]["pred_return_pct"]) / 2.0
        if is_high_risk:
            classification = "High Risk"
            reasons = []
            if rec["ann_vol_pct"] >= 45.0: reasons.append(f"High annualized volatility ({rec['ann_vol_pct']:.1f}%)")
            if rec["max_dd_1y_pct"] <= -40.0 and rec["jumps_1y"] == 0: reasons.append(f"Deep 1Y drawdown ({rec['max_dd_1y_pct']:.1f}%)")
            if rec["var95_daily_pct"] <= -4.5: reasons.append(f"Severe daily 95% VaR ({rec['var95_daily_pct']:.1f}%)")
            reason_text = "; ".join(reasons)
        elif research_score >= 66.0 and avg_mid > 0 and liq_score >= 35.0:
            classification = "Potential Opportunity"
            reason_text = f"Score {research_score}/100 with positive 20D/60D model avg ({avg_mid:+.1f}%), {rec['trend_state'].lower()} structure, and solid liquidity (₹{rec['avg_turn_60_cr']:.1f} Cr/day)."
        elif research_score >= 52.0:
            classification = "Watchlist"
            reason_text = f"Balanced profile ({research_score}/100) — {rec['trend_state'].lower()} trend with {rec['ann_vol_pct']:.1f}% annualized volatility; monitor confirmation."
        else:
            classification = "Neutral"
            reason_text = f"Subdued score ({research_score}/100) — mixed/negative model return signals or weaker momentum/liquidity."

        out = {k: v for k, v in rec.items() if k != "_x_last"}
        out["predictions"] = h_preds
        out["scores"] = {
            "research": research_score,
            "signal": round(signal_score, 1),
            "trend": round(trend_score, 1),
            "liquidity": round(liq_score, 1),
            "stability": round(risk_score, 1),
        }
        out["classification"] = classification
        out["reason"] = reason_text
        out["model_version"] = MODEL_VERSION
        screener_items.append(out)

    screener_items.sort(key=lambda x: x["scores"]["research"], reverse=True)
    counts = {}
    for s in screener_items:
        counts[s["classification"]] = counts.get(s["classification"], 0) + 1

    snapshot = {
        "model_version": MODEL_VERSION,
        "generated_at": meta_out["generated_at"],
        "latest_data_date": "2026-12-24",
        "total_screened": len(screener_items),
        "classification_counts": counts,
        "rules": {
            "High Risk": "Ann. Volatility ≥ 45% OR clean 1Y Max Drawdown ≤ −40% OR Daily 95% VaR ≤ −4.5%",
            "Potential Opportunity": "Not High Risk AND Research Score ≥ 66 AND avg 20D/60D model return > 0% AND Liquidity ≥ 35th pct",
            "Watchlist": "Not High Risk AND Research Score ≥ 52",
            "Neutral": "All other screened securities",
        },
        "weights": {"signal": 30, "trend": 25, "liquidity": 25, "stability": 20},
        "items": screener_items,
    }
    with open(os.path.join(OUT_DIR, "screener_snapshot.json"), "w", encoding="utf-8") as f:
        json.dump(snapshot, f, separators=(",", ":"))

    print(f"\n[Research] DONE in {time.time()-t0:.1f}s!")
    print(f"  Classifications: {counts}")
    print(f"  Saved to: {OUT_DIR}")


if __name__ == "__main__":
    main()
