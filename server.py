#!/usr/bin/env python3
"""StockVision Backend Server — zero external dependencies (Python 3.14 stdlib)."""

import csv
import gzip
import json
import mimetypes
import os
import pickle
import struct
import sys
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from forecasting import compute_market_outlook, forecast_security_mc

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DATA_DIR = os.path.join(ROOT_DIR, "data")
DATA_DIR = os.path.abspath(os.environ.get("DATA_DIR", DEFAULT_DATA_DIR))
STATIC_DIR = os.path.join(ROOT_DIR, "static")


def _resolve_data_file(filename):
    """Look in DATA_DIR (e.g. Render Persistent Disk) first, then local ./data."""
    primary = os.path.join(DATA_DIR, filename)
    if os.path.isfile(primary):
        return primary
    return os.path.join(DEFAULT_DATA_DIR, filename)


DASHBOARD_JSON = _resolve_data_file("dashboard_data.json")
SEC_INDEX_JSON = _resolve_data_file("securities_index.json")
PRICES_BIN = _resolve_data_file("prices.bin")
INTEGRATION_DIR = os.path.join(ROOT_DIR, "integration")
INT_MODELS_DIR = os.path.join(INTEGRATION_DIR, "models")
INT_ANALYTICS_DIR = os.path.join(INTEGRATION_DIR, "analytics")
INT_CHARTS_DIR = os.path.join(INT_ANALYTICS_DIR, "visualizations")
INT_RESEARCH_DIR = os.path.join(INTEGRATION_DIR, "research", "v1")

ALLOWED_CHARTS = {
    "01_exchange_bar.png": "Exchange Comparison — Record Counts",
    "02_annual_line.png": "Annual Market Activity Trajectory",
    "03_return_histogram.png": "Daily Return Distribution Histogram",
    "04_exchange_pie.png": "Exchange Record Share Split",
    "05_volume_turnover_scatter.png": "Volume vs Turnover Relationship",
    "06_return_boxplot.png": "Return Spread & Outlier Boxplot",
    "07_annual_heatmap.png": "Annual Market Activity Heatmap",
}

RECORD_FMT = "<IBBHfffffIdd"
RECORD_SIZE = struct.calcsize(RECORD_FMT)  # 48 bytes

# In-memory cached data
_dashboard_raw = b"{}"
_dashboard_gz = b""
_outlook_gz = b""
_securities = []
_sec_by_id = {}
_sec_by_sym_ex = {}
_sec_by_isin = {}
_isin_to_legacy = {}
_ml_metrics = {}
_ml_predictions = []
_ml_pred_by_sym = {}
_analytics_summary = {}
_research_models = {}
_research_screener = {}
_research_by_id = {}
_prices_lock = threading.Lock()
_prices_fh = None


def _safe_float(v, default=None):
    try:
        if v is None or v == "":
            return default
        x = float(v)
        return x if (x == x and x not in (float("inf"), float("-inf"))) else default
    except (ValueError, TypeError):
        return default


def _read_csv_rows(path, max_rows=None):
    if not os.path.isfile(path):
        return []
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        out = []
        for i, row in enumerate(reader):
            if max_rows is not None and i >= max_rows:
                break
            out.append(row)
        return out


def load_integration():
    global _ml_metrics, _ml_predictions, _ml_pred_by_sym, _analytics_summary

    # 1. Model metrics + safe feature metadata (NEVER expose .pkl bytes or server paths!)
    metrics_path = os.path.join(INT_MODELS_DIR, "stockvision_metrics.json")
    features_path = os.path.join(INT_MODELS_DIR, "stockvision_features.pkl")
    model_path = os.path.join(INT_MODELS_DIR, "stockvision_model.pkl")
    preds_path = os.path.join(INT_MODELS_DIR, "stockvision_predictions.csv")

    features = []
    if os.path.isfile(features_path):
        try:
            with open(features_path, "rb") as f:
                raw_feats = pickle.load(f)
            if isinstance(raw_feats, (list, tuple)):
                features = [str(x) for x in raw_feats]
        except Exception as exc:
            print(f"[StockVision] WARNING: Could not read features metadata: {exc}")

    # Check whether sklearn is available for live inference (keep model private either way)
    sklearn_available = False
    model_loaded = False
    if os.path.isfile(model_path):
        try:
            import sklearn  # noqa: F401
            sklearn_available = True
            with open(model_path, "rb") as f:
                _ = pickle.load(f)
            model_loaded = True
        except Exception:
            model_loaded = False

    base_metrics = {}
    if os.path.isfile(metrics_path):
        with open(metrics_path, "r", encoding="utf-8-sig") as f:
            base_metrics = json.load(f)

    # 2. Predictions CSV (actual real predictions, linked to security IDs)
    preds = []
    pred_by_sym = {}
    raw_rows = _read_csv_rows(preds_path)
    for r in raw_rows:
        sym = (r.get("SYMBOL") or "").strip().upper()
        ex = (r.get("EXCHANGE") or "").strip().upper()
        sec = _sec_by_sym_ex.get((sym, ex)) or _sec_by_sym_ex.get((sym, "ANY"))
        cur_close = _safe_float(r.get("current_close"), 0.0)
        pred_ret = _safe_float(r.get("predicted_return_pct"), 0.0)
        pred_close = _safe_float(r.get("predicted_next_close"), 0.0)
        actual_ret = _safe_float(r.get("target_return"), None)
        daily_range = _safe_float(r.get("daily_range"), 0.0)
        days_old = int(_safe_float(r.get("days_old"), 0) or 0)
        status = (r.get("prediction_status") or "UNKNOWN").strip().upper()
        is_high_vol = (abs(pred_ret) >= 3.0) or (daily_range >= 0.05)
        dir_hit = None
        if actual_ret is not None:
            dir_hit = (pred_ret > 0) == (actual_ret > 0)
        item = {
            "trade_date": (r.get("trade_date") or "").strip(),
            "next_date": (r.get("next_date") or "").strip(),
            "exchange": ex,
            "symbol": sym,
            "sec_id": sec["id"] if sec else None,
            "name": sec["name"] if sec else sym,
            "isin": sec.get("isin", "") if sec else "",
            "current_close": round(cur_close, 2),
            "predicted_return_pct": round(pred_ret, 3),
            "predicted_next_close": round(pred_close, 2),
            "actual_return_pct": round(actual_ret, 3) if actual_ret is not None else None,
            "dir_hit": dir_hit,
            "daily_range_pct": round(daily_range * 100.0, 2),
            "log_volume": round(_safe_float(r.get("log_volume"), 0.0), 2),
            "ma5_gap_pct": round(_safe_float(r.get("ma5_gap"), 0.0) * 100.0, 2),
            "ma20_gap_pct": round(_safe_float(r.get("ma20_gap"), 0.0) * 100.0, 2),
            "days_old": days_old,
            "status": status,
            "high_volatility": is_high_vol,
        }
        preds.append(item)
        if status == "FRESH":
            pred_by_sym[(sym, ex)] = item
            pred_by_sym.setdefault((sym, "ANY"), item)

    _ml_predictions = preds
    _ml_pred_by_sym = pred_by_sym

    fresh_preds = [p for p in preds if p["status"] == "FRESH"]
    stale_count = len(preds) - len(fresh_preds)
    hit_eval = [p for p in fresh_preds if p["dir_hit"] is not None]
    hits = sum(1 for p in hit_eval if p["dir_hit"])
    ex_counts = {}
    for p in fresh_preds:
        ex_counts[p["exchange"]] = ex_counts.get(p["exchange"], 0) + 1

    _ml_metrics = {
        "model": base_metrics.get("model", "Unknown"),
        "training_records": base_metrics.get("training_records", 0),
        "testing_records": base_metrics.get("testing_records", 0),
        "securities_trained": base_metrics.get("securities", 0),
        "split_date": (base_metrics.get("split_date") or "")[:10],
        "mae_percent_return": round(float(base_metrics.get("MAE_percent_return", 0.0)), 4),
        "rmse_percent_return": round(float(base_metrics.get("RMSE_percent_return", 0.0)), 4),
        "r2": round(float(base_metrics.get("R2", 0.0)), 4),
        "directional_accuracy_pct": round(float(base_metrics.get("directional_accuracy_percent", 0.0)), 2),
        "features": features,
        "feature_count": len(features),
        "model_artifact_present": os.path.isfile(model_path),
        "live_inference_enabled": model_loaded and sklearn_available,
        "latest_data_date": "2026-12-24",
        "prediction_horizon": "Next trading day (t+1)",
        "total_predictions_in_file": len(preds),
        "fresh_predictions_count": len(fresh_preds),
        "stale_predictions_excluded": stale_count,
        "bullish_count": sum(1 for p in fresh_preds if p["predicted_return_pct"] > 0),
        "bearish_count": sum(1 for p in fresh_preds if p["predicted_return_pct"] < 0),
        "high_vol_count": sum(1 for p in fresh_preds if p["high_volatility"]),
        "exchanges_covered": ex_counts,
        "actual_eval_count": len(hit_eval),
        "actual_dir_hits": hits,
        "actual_dir_accuracy_pct": round(hits / len(hit_eval) * 100.0, 2) if hit_eval else None,
        "avg_predicted_return_pct": round(sum(p["predicted_return_pct"] for p in fresh_preds) / len(fresh_preds), 3) if fresh_preds else 0.0,
    }
    print(f"[StockVision] Loaded ML integration: {_ml_metrics['model']}, {len(fresh_preds)} FRESH preds, {_ml_metrics['directional_accuracy_pct']}% dir acc")

    # 3. Real analytics CSVs & visualization chart inventory
    insights_text = ""
    ins_path = os.path.join(INT_ANALYTICS_DIR, "stockvision_eda_insights.txt")
    if os.path.isfile(ins_path):
        with open(ins_path, "r", encoding="utf-8", errors="replace") as f:
            insights_text = f.read().strip()

    charts = []
    for fname, title in ALLOWED_CHARTS.items():
        fp = os.path.join(INT_CHARTS_DIR, fname)
        if os.path.isfile(fp):
            charts.append({"file": fname, "title": title, "url": f"/api/analytics/chart/{fname}"})

    _analytics_summary = {
        "masterMatching": _read_csv_rows(os.path.join(INT_ANALYTICS_DIR, "historical_master_matching.csv")),
        "missingIdentifiers": _read_csv_rows(os.path.join(INT_ANALYTICS_DIR, "historical_missing_identifiers.csv")),
        "sourceFormatSummary": _read_csv_rows(os.path.join(INT_ANALYTICS_DIR, "historical_source_format_summary.csv")),
        "exchangeSummary": _read_csv_rows(os.path.join(INT_ANALYTICS_DIR, "dashboard_exchange_summary.csv")),
        "annualSummary": _read_csv_rows(os.path.join(INT_ANALYTICS_DIR, "dashboard_annual_summary.csv")),
        "instrumentAnalysis": _read_csv_rows(os.path.join(INT_ANALYTICS_DIR, "eda_instrument_analysis.csv")),
        "robustReturns2026": [r for r in _read_csv_rows(os.path.join(INT_ANALYTICS_DIR, "robust_return_analytics.csv")) if r.get("YEAR") == "2026"],
        "edaInsightsText": insights_text,
        "charts": charts,
    }
    print(f"[StockVision] Loaded {len(charts)} analytics visualization PNGs and CSV summaries.")

    # 4. Multi-horizon Research & Opportunity Screener artifacts (server-side only)
    global _research_models, _research_screener, _research_by_id
    rm_path = os.path.join(INT_RESEARCH_DIR, "metrics_by_horizon.json")
    rs_path = os.path.join(INT_RESEARCH_DIR, "screener_snapshot.json")
    if os.path.isfile(rm_path):
        with open(rm_path, "r", encoding="utf-8") as f:
            _research_models = json.load(f)
        print(f"[StockVision] Loaded multi-horizon metrics ({_research_models.get('model_version')}, {len(_research_models.get('horizons', {}))} horizons).")
    if os.path.isfile(rs_path):
        with open(rs_path, "r", encoding="utf-8") as f:
            _research_screener = json.load(f)
        _research_by_id = {it["sec_id"]: it for it in _research_screener.get("items", [])}
        print(f"[StockVision] Loaded Opportunity Screener snapshot ({len(_research_by_id)} securities).")


def load_data():
    global _dashboard_raw, _dashboard_gz, _outlook_gz, _securities, _sec_by_id, _sec_by_isin, _isin_to_legacy, _prices_fh
    if os.path.exists(DASHBOARD_JSON):
        with open(DASHBOARD_JSON, "rb") as f:
            raw = f.read()
        if raw.startswith(b"\xef\xbb\xbf"):
            raw = raw[3:]
        _dashboard_raw = raw
        _dashboard_gz = gzip.compress(_dashboard_raw, compresslevel=6)
        print(f"[StockVision] Loaded dashboard_data.json ({len(_dashboard_raw)/1e6:.2f} MB, gzip {len(_dashboard_gz)/1e6:.2f} MB)")
        try:
            dash_obj = json.loads(_dashboard_raw.decode("utf-8"))
            outlook_obj = compute_market_outlook(dash_obj)
            outlook_raw = json.dumps(outlook_obj, separators=(",", ":")).encode("utf-8")
            _outlook_gz = gzip.compress(outlook_raw, compresslevel=6)
            print(f"[StockVision] Precomputed Market Outlook forecast ({len(outlook_raw)/1e3:.1f} KB)")
        except Exception as exc:
            print(f"[StockVision] WARNING: Failed to compute outlook: {exc}")
    else:
        print("[StockVision] WARNING: dashboard_data.json not found yet.")

    if os.path.exists(SEC_INDEX_JSON):
        with open(SEC_INDEX_JSON, "r", encoding="utf-8-sig") as f:
            _securities = json.load(f)
        for s in _securities:
            _sec_by_id[s["id"]] = s
            sym = (s.get("sym") or "").strip().upper()
            ex = (s.get("ex") or "").strip().upper()
            if sym:
                if ex == "BOTH":
                    _sec_by_sym_ex[(sym, "NSE")] = s
                    _sec_by_sym_ex[(sym, "BSE")] = s
                elif ex:
                    _sec_by_sym_ex[(sym, ex)] = s
                prev = _sec_by_sym_ex.get((sym, "ANY"))
                if prev is None or s.get("turn", 0) > prev.get("turn", 0):
                    _sec_by_sym_ex[(sym, "ANY")] = s
            isin = s.get("isin", "")
            if isin:
                _sec_by_isin.setdefault(isin, []).append(s["id"])
            mapped = s.get("mappedIsin", "")
            if mapped:
                _isin_to_legacy.setdefault(mapped, []).append(s["id"])
        print(f"[StockVision] Loaded {len(_securities):,} securities into search index.")

    load_integration()

    if os.path.isfile(PRICES_BIN):
        _prices_fh = open(PRICES_BIN, "rb")
        sz = os.path.getsize(PRICES_BIN)
        print(f"[StockVision] Opened prices.bin ({sz/1e6:.1f} MB, record size {RECORD_SIZE} bytes)")
    else:
        _prices_fh = None
        print("[StockVision] WARNING: prices.bin not found in DATA_DIR or ./data — running in lightweight mode (candlestick/MC endpoints return 503; all other 10 pages & AI Screener remain active).")


def fmt_date_int(d):
    y = d // 10000
    m = (d // 100) % 100
    day = d % 100
    return f"{y:04d}-{m:02d}-{day:02d}"


def read_security_history(sec_id, exchange_filter="ALL", from_d=0, to_d=99999999):
    sec = _sec_by_id.get(sec_id)
    if not sec or _prices_fh is None:
        return None

    offset = sec["off"]
    count = sec["rows"]
    raw_len = count * RECORD_SIZE

    with _prices_lock:
        _prices_fh.seek(offset)
        buf = _prices_fh.read(raw_len)

    want_ex = None
    if exchange_filter == "BSE":
        want_ex = 0
    elif exchange_filter == "NSE":
        want_ex = 1

    rows = []
    for rec in struct.iter_unpack(RECORD_FMT, buf):
        date_int, ex_byte, flags, _pad, o, h, l, c, pc, trades, vol, turn = rec
        if want_ex is not None and ex_byte != want_ex:
            continue
        if date_int < from_d or date_int > to_d:
            continue
        ret = ((c - pc) / pc * 100.0) if pc > 0 else None
        rows.append([
            fmt_date_int(date_int),
            "NSE" if ex_byte == 1 else "BSE",
            round(o, 2),
            round(h, 2),
            round(l, 2),
            round(c, 2),
            round(pc, 2),
            round(vol, 0),
            round(turn, 2),
            trades,
            flags,
            round(ret, 2) if ret is not None else None,
        ])

    # Linked securities (same ISIN or legacy BSE code mapped to this ISIN)
    related = []
    isin = sec.get("isin") or sec.get("mappedIsin") or ""
    if isin:
        for rid in _sec_by_isin.get(isin, []) + _isin_to_legacy.get(isin, []):
            if rid != sec_id:
                r = _sec_by_id.get(rid)
                if r:
                    related.append({
                        "id": r["id"],
                        "key": r["key"],
                        "sym": r["sym"],
                        "name": r["name"],
                        "ex": r["ex"],
                        "rows": r["rows"],
                        "minD": fmt_date_int(r["minD"]),
                        "maxD": fmt_date_int(r["maxD"]),
                    })

    sym = (sec.get("sym") or "").strip().upper()
    ai_pred = None
    if sym:
        ai_pred = _ml_pred_by_sym.get((sym, "NSE")) or _ml_pred_by_sym.get((sym, "BSE")) or _ml_pred_by_sym.get((sym, "ANY"))

    return {
        "meta": sec,
        "related": related,
        "aiPrediction": ai_pred,
        "count": len(rows),
        "rows": rows,
    }


class StockVisionHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        # Suppress noisy static asset logs; keep errors/API concise
        if args and "/api/" in str(args[0]):
            sys.stdout.write(f"[API] {args[0]}\n")

    def _send_bytes(self, body, content_type="application/json; charset=utf-8", status=200, gzipped=False, cache="no-cache"):
        accept_enc = self.headers.get("Accept-Encoding", "")
        if not gzipped and len(body) > 1024 and "gzip" in accept_enc:
            body = gzip.compress(body, compresslevel=5)
            gzipped = True
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if gzipped:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, obj, status=200):
        body = json.dumps(obj, separators=(",", ":")).encode("utf-8")
        self._send_bytes(body, "application/json; charset=utf-8", status=status)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            return self._send_json({
                "status": "ok",
                "securities": len(_securities),
                "hasPrices": _prices_fh is not None,
                "dashboardBytes": len(_dashboard_raw),
            })

        if path == "/api/dashboard":
            accept_enc = self.headers.get("Accept-Encoding", "")
            if _dashboard_gz and "gzip" in accept_enc:
                return self._send_bytes(_dashboard_gz, "application/json; charset=utf-8", gzipped=True, cache="no-store")
            return self._send_bytes(_dashboard_raw, "application/json; charset=utf-8", gzipped=False, cache="no-store")

        if path == "/api/ml/metrics":
            return self._send_json(_ml_metrics)

        if path == "/api/ml/predictions":
            q = (qs.get("q", [""])[0] or "").strip().upper()
            ex = (qs.get("ex", ["ALL"])[0] or "ALL").upper()
            status = (qs.get("status", ["FRESH"])[0] or "FRESH").upper()
            vol_only = (qs.get("high_vol", ["0"])[0] or "0") in ("1", "true", "yes")
            sort_by = qs.get("sort", ["predicted_return_pct"])[0]
            direction = (qs.get("dir", ["desc"])[0] or "desc").lower()

            items = _ml_predictions
            if status == "FRESH":
                items = [p for p in items if p["status"] == "FRESH"]
            elif status == "STALE":
                items = [p for p in items if p["status"] != "FRESH"]
            if ex in ("NSE", "BSE"):
                items = [p for p in items if p["exchange"] == ex]
            if vol_only:
                items = [p for p in items if p["high_volatility"]]
            if q:
                items = [p for p in items if q in p["symbol"] or q in p["name"].upper() or q in p["isin"].upper()]

            sort_map = {
                "predicted_return_pct": lambda p: p["predicted_return_pct"],
                "predicted_next_close": lambda p: p["predicted_next_close"],
                "current_close": lambda p: p["current_close"],
                "daily_range_pct": lambda p: p["daily_range_pct"],
                "actual_return_pct": lambda p: p["actual_return_pct"] if p["actual_return_pct"] is not None else -9999,
                "symbol": lambda p: p["symbol"],
            }
            kf = sort_map.get(sort_by, sort_map["predicted_return_pct"])
            items = sorted(items, key=kf, reverse=(direction != "asc"))
            return self._send_json({
                "total": len(items),
                "stale_excluded": status == "FRESH",
                "latest_data_date": "2026-12-24",
                "summary": {
                    "model": _ml_metrics.get("model"),
                    "directional_accuracy_pct": _ml_metrics.get("directional_accuracy_pct"),
                    "fresh_count": _ml_metrics.get("fresh_predictions_count"),
                    "stale_count": _ml_metrics.get("stale_predictions_excluded"),
                    "bullish_count": _ml_metrics.get("bullish_count"),
                    "bearish_count": _ml_metrics.get("bearish_count"),
                    "high_vol_count": _ml_metrics.get("high_vol_count"),
                    "actual_dir_accuracy_pct": _ml_metrics.get("actual_dir_accuracy_pct"),
                    "actual_eval_count": _ml_metrics.get("actual_eval_count"),
                    "exchanges_covered": _ml_metrics.get("exchanges_covered"),
                },
                "items": items,
            })

        if path == "/api/analytics/summary":
            return self._send_json(_analytics_summary)

        if path == "/api/research/models":
            if not _research_models:
                return self._send_json({"error": "Multi-horizon models not trained yet"}, status=503)
            return self._send_json(_research_models)

        if path == "/api/research/screener":
            if not _research_screener:
                return self._send_json({"error": "Screener snapshot not available"}, status=503)
            q = (qs.get("q", [""])[0] or "").strip().upper()
            ex = (qs.get("ex", ["ALL"])[0] or "ALL").upper()
            cls_f = (qs.get("cls", ["ALL"])[0] or "ALL").strip()
            sort_by = qs.get("sort", ["score"])[0]
            direction = (qs.get("dir", ["desc"])[0] or "desc").lower()
            try:
                limit = max(1, min(600, int(qs.get("limit", ["500"])[0])))
            except ValueError:
                limit = 500

            items = _research_screener.get("items", [])
            if ex in ("NSE", "BSE"):
                items = [x for x in items if x["exchange"] == ex]
            if cls_f != "ALL":
                items = [x for x in items if x["classification"].lower() == cls_f.lower()]
            if q:
                items = [x for x in items if q in x["symbol"].upper() or q in x["name"].upper() or q in x.get("isin", "").upper()]

            smap = {
                "score": lambda x: x["scores"]["research"],
                "h1": lambda x: x["predictions"]["1"]["pred_return_pct"],
                "h5": lambda x: x["predictions"]["5"]["pred_return_pct"],
                "h20": lambda x: x["predictions"]["20"]["pred_return_pct"],
                "h60": lambda x: x["predictions"]["60"]["pred_return_pct"],
                "h120": lambda x: x["predictions"]["120"]["pred_return_pct"],
                "vol": lambda x: x["ann_vol_pct"],
                "dd": lambda x: x["max_dd_1y_pct"],
                "turn": lambda x: x["avg_turn_60_cr"],
                "ret1y": lambda x: x["ret_1y_pct"],
                "symbol": lambda x: x["symbol"],
            }
            kf = smap.get(sort_by, smap["score"])
            items = sorted(items, key=kf, reverse=(direction != "asc"))
            return self._send_json({
                "model_version": _research_screener.get("model_version"),
                "generated_at": _research_screener.get("generated_at"),
                "latest_data_date": _research_screener.get("latest_data_date"),
                "total_screened": _research_screener.get("total_screened"),
                "classification_counts": _research_screener.get("classification_counts"),
                "rules": _research_screener.get("rules"),
                "weights": _research_screener.get("weights"),
                "matched": len(items),
                "items": items[:limit],
            })

        if path.startswith("/api/research/stock/"):
            raw_id = path.split("/api/research/stock/", 1)[1].strip()
            try:
                sec_id = int(raw_id)
            except ValueError:
                return self._send_json({"error": "Invalid security id"}, status=400)
            entry = _research_by_id.get(sec_id)
            if not entry:
                return self._send_json({"error": "Security not in screened research universe"}, status=404)
            return self._send_json({
                "stock": entry,
                "model_version": _research_models.get("model_version"),
                "latest_data_date": _research_models.get("latest_data_date"),
                "horizons_meta": _research_models.get("horizons", {}),
                "fundamentals": {
                    "status": "UNAVAILABLE_OHLCV_ONLY",
                    "message": "Company financial statements (revenue, profit, debt, EPS, P/E valuation) are not present in the historical NSE/BSE OHLCV dataset and are never fabricated.",
                },
                "disclaimer": _research_models.get("disclaimer"),
            })

        if path.startswith("/api/analytics/chart/"):
            fname = path.split("/api/analytics/chart/", 1)[1].strip()
            if fname not in ALLOWED_CHARTS:
                return self._send_bytes(b"Not found", "text/plain", status=404)
            fp = os.path.join(INT_CHARTS_DIR, fname)
            if not os.path.isfile(fp):
                return self._send_bytes(b"Not found", "text/plain", status=404)
            with open(fp, "rb") as f:
                img = f.read()
            return self._send_bytes(img, "image/png", cache="max-age=3600")

        if path == "/api/outlook":
            if not _outlook_gz:
                return self._send_json({"error": "Outlook unavailable"}, status=503)
            accept_enc = self.headers.get("Accept-Encoding", "")
            if "gzip" in accept_enc:
                return self._send_bytes(_outlook_gz, "application/json; charset=utf-8", gzipped=True, cache="no-store")
            return self._send_bytes(gzip.decompress(_outlook_gz), "application/json; charset=utf-8", gzipped=False, cache="no-store")

        if path.startswith("/api/forecast/"):
            raw_id = path.split("/api/forecast/", 1)[1].strip()
            try:
                sec_id = int(raw_id)
                days = max(21, min(756, int(qs.get("days", ["252"])[0])))
                sims = max(100, min(1500, int(qs.get("sims", ["600"])[0])))
                lookback = max(60, min(3500, int(qs.get("lookback", ["756"])[0])))
            except ValueError:
                return self._send_json({"error": "Invalid forecast parameters"}, status=400)
            ex = (qs.get("exchange", ["ALL"])[0] or "ALL").upper()
            hist = read_security_history(sec_id, ex)
            if hist is None:
                if _prices_fh is None:
                    return self._send_json({"error": "Historical price store (prices.bin) is not mounted on this server."}, status=503)
                return self._send_json({"error": "Security not found"}, status=404)
            rows = hist["rows"]
            if ex == "ALL" and hist["meta"]["ex"] == "BOTH":
                nse_rows = [r for r in rows if r[1] == "NSE"]
                if len(nse_rows) >= 30:
                    rows = nse_rows
            fc = forecast_security_mc(rows, days=days, sims=sims, lookback=lookback)
            fc["meta"] = {"id": hist["meta"]["id"], "sym": hist["meta"]["sym"], "name": hist["meta"]["name"], "ex": ex}
            return self._send_json(fc, status=400 if "error" in fc else 200)

        if path == "/api/securities":
            q = (qs.get("q", [""])[0] or "").strip().upper()
            ex = (qs.get("ex", ["ALL"])[0] or "ALL").upper()
            it = (qs.get("it", ["ALL"])[0] or "ALL").upper()
            sort_by = qs.get("sort", ["turn"])[0]
            direction = qs.get("dir", ["desc"])[0].lower()
            try:
                limit = max(1, min(200, int(qs.get("limit", ["40"])[0])))
                offset = max(0, int(qs.get("offset", ["0"])[0]))
            except ValueError:
                limit, offset = 40, 0

            items = _securities
            if ex != "ALL":
                if ex == "BSE":
                    items = [s for s in items if s["ex"] in ("BSE", "BOTH")]
                elif ex == "NSE":
                    items = [s for s in items if s["ex"] in ("NSE", "BOTH")]
                elif ex == "BOTH":
                    items = [s for s in items if s["ex"] == "BOTH"]

            if it != "ALL":
                if it == "BLANK":
                    items = [s for s in items if not s["it"]]
                else:
                    items = [s for s in items if s["it"].upper() == it]

            if q:
                exact = []
                prefix = []
                contains = []
                for s in items:
                    sym = s["sym"].upper()
                    name = s["name"].upper()
                    key = s["key"].upper()
                    code = s["code"].upper()
                    isin = s["isin"].upper()
                    if sym == q or code == q or key == q or isin == q:
                        exact.append(s)
                    elif sym.startswith(q) or name.startswith(q) or code.startswith(q):
                        prefix.append(s)
                    elif q in sym or q in name or q in key or q in code or q in isin or q in s.get("mappedIsin", "").upper():
                        contains.append(s)
                exact.sort(key=lambda x: x["turn"], reverse=True)
                prefix.sort(key=lambda x: x["turn"], reverse=True)
                contains.sort(key=lambda x: x["turn"], reverse=True)
                items = exact + prefix + contains
            else:
                key_map = {
                    "turn": lambda x: x["turn"],
                    "vol": lambda x: x["vol"],
                    "trd": lambda x: x["trd"],
                    "rows": lambda x: x["rows"],
                    "lr": lambda x: x["lr"],
                    "lc": lambda x: x["lc"],
                    "name": lambda x: x["name"].upper(),
                    "anom": lambda x: x["anom"],
                }
                kf = key_map.get(sort_by, key_map["turn"])
                items = sorted(items, key=kf, reverse=(direction != "asc"))

            total = len(items)
            page = items[offset : offset + limit]
            return self._send_json({"total": total, "offset": offset, "limit": limit, "items": page})

        if path.startswith("/api/security/"):
            raw_id = path.split("/api/security/", 1)[1].strip()
            try:
                sec_id = int(raw_id)
            except ValueError:
                return self._send_json({"error": "Invalid security id"}, status=400)
            ex = (qs.get("exchange", ["ALL"])[0] or "ALL").upper()
            try:
                from_d = int((qs.get("from", ["0"])[0] or "0").replace("-", ""))
                to_d = int((qs.get("to", ["99999999"])[0] or "99999999").replace("-", ""))
            except ValueError:
                from_d, to_d = 0, 99999999
            data = read_security_history(sec_id, ex, from_d, to_d)
            if data is None:
                if _prices_fh is None:
                    return self._send_json({"error": "Historical price store (prices.bin) is not mounted on this server."}, status=503)
                return self._send_json({"error": "Security not found"}, status=404)
            return self._send_json(data)

        # Static file serving (hardened with os.path.commonpath)
        rel = path.lstrip("/")
        if not rel or rel == "index.html":
            rel = "index.html"
        real_static = os.path.realpath(STATIC_DIR)
        full_path = os.path.realpath(os.path.join(real_static, rel))
        try:
            in_static = os.path.commonpath([real_static, full_path]) == real_static
        except ValueError:
            in_static = False
        if not in_static:
            return self._send_bytes(b"Forbidden", "text/plain", status=403)
        if not os.path.isfile(full_path):
            # SPA fallback
            full_path = os.path.join(real_static, "index.html")
        if not os.path.isfile(full_path):
            return self._send_bytes(b"Not found", "text/plain", status=404)

        ctype, _ = mimetypes.guess_type(full_path)
        if not ctype:
            ctype = "application/octet-stream"
        if full_path.endswith(".js"):
            ctype = "application/javascript; charset=utf-8"
        elif full_path.endswith(".css"):
            ctype = "text/css; charset=utf-8"
        elif full_path.endswith(".html"):
            ctype = "text/html; charset=utf-8"
        elif full_path.endswith(".svg"):
            ctype = "image/svg+xml"

        cache = "max-age=86400" if "/vendor/" in full_path.replace("\\", "/") else "no-cache"
        with open(full_path, "rb") as f:
            data = f.read()
        self._send_bytes(data, ctype, cache=cache)


def main():
    port = int(os.environ.get("PORT", "8050"))
    host = os.environ.get("HOST", "0.0.0.0")
    load_data()
    server = ThreadingHTTPServer((host, port), StockVisionHandler)
    print(f"[StockVision] Dashboard live at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[StockVision] Shutting down.")
        server.server_close()


if __name__ == "__main__":
    main()
