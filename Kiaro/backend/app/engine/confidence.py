"""5-Fold CV Logistic Confidence Calibrator fitted on N=132 real KAIRO runs."""
from __future__ import annotations

import math
from typing import Any

from app.contracts import ConfidenceBreakdown

CALIB_BIAS = 2.0905
CALIB_WEIGHTS: dict[str, float] = {
    "truncated": -0.2607,
    "empty_ans": -0.2067,
    "irreducible_ambiguity": -0.1706,
    "complexity": -0.1344,
    "high_risk": +0.0973,
    "agree_pos": +0.0937,
    "reasoning_ratio": -0.0910,
    "router_entropy": -0.0883,
    "kb_grounded": +0.0804,
    "verified": +0.0792,
    "tool_match": +0.0490,
    "trap_risk": -0.0445,
    "web_grounded": -0.0186,
    "agree_neg": -0.0145,
}


def acceptance_threshold(high_risk: float) -> float:
    if high_risk >= 0.55:
        return 0.879
    if high_risk >= 0.30:
        return 0.850
    return 0.809


def calibrated_confidence(feats: dict[str, Any], answer: str) -> ConfidenceBreakdown:
    """Compute empirically calibrated P(correct | features) and 5-group UI factor scores."""
    cfa = feats.get("cross_family_agree", -1)
    vec = {
        "high_risk": float(feats.get("high_risk", 0.0)),
        "irreducible_ambiguity": float(feats.get("irreducible_ambiguity", 0.0)),
        "complexity": float(feats.get("complexity", 0.5)),
        "router_entropy": float(feats.get("router_entropy", 0.5)),
        "trap_risk": float(feats.get("trap_risk", 0.0)),
        "reasoning_ratio": float(feats.get("reasoning_ratio", 0.0)),
        "tool_match": float(feats.get("tool_match", 0.5)),
        "kb_grounded": float(feats.get("kb_grounded", 0)),
        "web_grounded": float(feats.get("web_grounded", 0)),
        "verified": float(feats.get("verified", 0)),
        "agree_pos": 1.0 if cfa == 1 else 0.0,
        "agree_neg": 1.0 if cfa == 0 else 0.0,
        "truncated": float(feats.get("truncated", 0)),
        "empty_ans": 1.0 if len((answer or "").strip()) < 3 else 0.0,
    }
    z = CALIB_BIAS + sum(CALIB_WEIGHTS[k] * vec[k] for k in CALIB_WEIGHTS)
    cal = round(1.0 / (1.0 + math.exp(-max(-20.0, min(20.0, z)))), 4)

    raw = 0.88
    if vec["truncated"] > 0:
        raw -= 0.35
    if vec["empty_ans"] > 0:
        raw -= 0.50
    if cfa == 0:
        raw -= 0.25
    elif cfa == 1:
        raw += 0.05
    raw = round(max(0.05, min(0.99, raw)), 4)

    factors = {
        "s_tool": round(vec["tool_match"], 3),
        "s_grounding": round(min(1.0, 0.4 + 0.35 * vec["kb_grounded"] + 0.25 * vec["web_grounded"]), 3),
        "s_verifier": round(0.95 if cfa == 1 else (0.25 if cfa == 0 else (0.75 if vec["verified"] else 0.65)), 3),
        "s_router": round(max(0.0, 1.0 - 0.5 * vec["router_entropy"] - 0.3 * vec["irreducible_ambiguity"]), 3),
        "s_answer_quality": round(max(0.0, 1.0 - 0.5 * vec["truncated"] - 0.5 * vec["empty_ans"] - 0.25 * vec["reasoning_ratio"]), 3),
    }

    return ConfidenceBreakdown(
        calibrated=cal,
        raw_heuristic=raw,
        threshold=acceptance_threshold(vec["high_risk"]),
        factors=factors,
    )
