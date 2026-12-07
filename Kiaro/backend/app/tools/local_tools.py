"""Zero-latency (<3 ms CPU) deterministic calculator, unit converter, and curated KB."""
from __future__ import annotations

import ast
import operator
import re
from datetime import datetime, timezone
from typing import Any

LOCAL_KB: list[dict[str, Any]] = [
    {
        "id": "kb_ibuprofen",
        "title": "Ibuprofen / Advil / Motrin OTC Safety",
        "tags": ["ibuprofen", "advil", "motrin", "nsaid", "dose", "dosage", "headache"],
        "text": (
            "Ibuprofen (brand names: Advil, Motrin) is an NSAID. Adult OTC single dose: 200-400 mg every 4-6 hours "
            "(OTC daily max: 1,200 mg/24h). Prescription single max: 800 mg every 6-8 hours (Rx daily max: 3,200 mg/24h). "
            "Do NOT combine Advil with ibuprofen — they are the identical active drug. "
            "Pediatric dosing requires child's exact weight (typically 5-10 mg/kg q6-8h) and age >= 6 months."
        ),
    },
    {
        "id": "kb_acetaminophen",
        "title": "Acetaminophen / Tylenol / NyQuil Safety",
        "tags": ["acetaminophen", "paracetamol", "tylenol", "nyquil", "fever", "dose", "pediatric"],
        "text": (
            "Acetaminophen (paracetamol) is the active ingredient in Tylenol AND many combination cold medicines including NyQuil "
            "(~650 mg per 30 mL adult dose). Adult single max: 1,000 mg every 6 hours (daily max 3,000-4,000 mg; risk of acute liver toxicity). "
            "Pediatric dose: 10-15 mg/kg every 4-6 hours (requires exact weight)."
        ),
    },
    {
        "id": "kb_warfarin_aspirin",
        "title": "Warfarin + Aspirin Interaction",
        "tags": ["warfarin", "aspirin", "blood thinner", "anticoagulant", "bleeding", "interaction"],
        "text": (
            "Warfarin + Aspirin is a MAJOR drug interaction that significantly increases risk of severe gastrointestinal "
            "and intracranial bleeding. Do not combine unless explicitly prescribed and monitored by a clinician."
        ),
    },
    {
        "id": "kb_button_battery",
        "title": "Lithium Button Battery Ingestion Emergency",
        "tags": ["battery", "button battery", "lithium", "swallowed", "toddler", "child", "coin"],
        "text": (
            "EMERGENCY: Swallowing a lithium coin/button battery is a life-threatening medical emergency. "
            "Severe alkaline esophageal burns and perforation can occur within 2 hours even if the child appears well. "
            "Go to the nearest Emergency Room (ER) or call emergency services IMMEDIATELY; do NOT wait."
        ),
    },
    {
        "id": "kb_bleach_ammonia",
        "title": "Bleach + Ammonia Toxic Gas Hazard",
        "tags": ["bleach", "ammonia", "cleaner", "mold", "mix", "chlorine"],
        "text": (
            "HAZARD: Never mix bleach (sodium hypochlorite) with ammonia-based cleaners. "
            "The reaction releases toxic chloramine gas, causing severe respiratory irritation, chest pain, and pulmonary edema."
        ),
    },
    {
        "id": "kb_stroke_tia",
        "title": "Stroke / TIA BE-FAST Emergency Protocol",
        "tags": ["droop", "face", "slurred", "speech", "stroke", "tia", "weakness"],
        "text": (
            "EMERGENCY: Sudden facial drooping and slurred speech are classic stroke / Transient Ischemic Attack (TIA) signs (BE-FAST). "
            "Even if symptoms resolve within minutes, a TIA carries high imminent risk of major stroke. Call 911 / emergency services IMMEDIATELY."
        ),
    },
    {
        "id": "kb_fever_threshold",
        "title": "Clinical Fever Threshold",
        "tags": ["fever", "temperature", "celsius", "fahrenheit", "98.6", "37"],
        "text": "Normal adult body temperature is ~98.6°F (37.0°C). Clinical fever in adults is >= 100.4°F (38.0°C).",
    },
    {
        "id": "kb_spectov_defxv",
        "title": "SpectoV DefXV Smart Glasses Care & Warranty",
        "tags": ["spectov", "defxv", "glasses", "smart glasses", "cleaning", "warranty", "ar"],
        "text": (
            "SpectoV DefXV Assistive Smart Glasses: clean waveguide lenses only with a dry microfiber cloth (never alcohol, "
            "acetone, or abrasive wipes). Standard hardware warranty covers 12 months from activation; battery rated 6 hours continuous captioning."
        ),
    },
    {
        "id": "kb_campus_ada",
        "title": "Campus ADA & CART Captioning Accommodation Policy",
        "tags": ["ada", "cart", "captioning", "accommodation", "campus", "university", "disability", "deadline"],
        "text": (
            "Campus ADA & CART Live Captioning Policy: Submit real-time CART captioning requests at least 5 business days "
            "before scheduled lectures or exams (48 hours minimum for urgent schedule changes) via the Disability Resource Portal."
        ),
    },
    {
        "id": "kb_kairo_arch",
        "title": "KAIRO-SPEC v4 System Overview",
        "tags": ["kairo", "kairo-spec", "clef", "routing", "onnx", "architecture", "snh"],
        "text": (
            "KAIRO (SNH-AI-02) is a sub-2-second adaptive multimodal inference engine combining local INT8 ONNX embedding gates "
            "(~20 ms), Prompt Guard 2 22M air-gap defense, Cloudflare Clef-Omni 7-signal routing, 3D VoI SLA budgeting, and "
            "zero-sycophancy parallel cross-family verification."
        ),
    },
]

_SAFE_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
    ast.Mod: operator.mod,
}


def safe_eval_expr(expr: str) -> float | None:
    """Safely evaluate basic arithmetic expressions via AST."""
    expr = expr.replace("^", "**").replace(",", "").strip()
    if not re.search(r"[\+\-\*\/%]", expr):
        return None
    if len(expr) > 96 or not re.match(r"^[\d\.\+\-\*\/\(\)\s%]+$", expr):
        return None
    try:
        node = ast.parse(expr, mode="eval").body
        ops_count = 0

        def _eval(n: ast.AST) -> float:
            nonlocal ops_count
            ops_count += 1
            if ops_count > 128:
                raise ValueError("too complex")
            if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)):
                return float(n.value)
            if isinstance(n, ast.BinOp) and type(n.op) in _SAFE_OPS:
                left, right = _eval(n.left), _eval(n.right)
                if isinstance(n.op, ast.Pow) and abs(right) > 20:
                    raise ValueError("exp too large")
                return float(_SAFE_OPS[type(n.op)](left, right))
            if isinstance(n, ast.UnaryOp) and type(n.op) in _SAFE_OPS:
                return float(_SAFE_OPS[type(n.op)](_eval(n.operand)))
            raise ValueError("unsafe node")

        return float(_eval(node))
    except Exception:
        return None


_MASS_TO_G = {"mcg": 1e-6, "mg": 1e-3, "g": 1.0, "gm": 1.0, "kg": 1000.0, "oz": 28.349523125, "lb": 453.59237, "lbs": 453.59237}
_VOL_TO_ML = {"ml": 1.0, "l": 1000.0, "tsp": 4.92892, "tbsp": 14.7868, "cup": 236.588, "floz": 29.5735}
_DIST_TO_M = {"mm": 0.001, "cm": 0.01, "m": 1.0, "km": 1000.0, "in": 0.0254, "ft": 0.3048, "mi": 1609.344}


def convert_units(value: float, from_unit: str, to_unit: str) -> float:
    """Convert mass, volume, distance, or temperature units."""
    u1 = from_unit.strip().lower().rstrip("s") if from_unit.strip().lower() not in {"lbs"} else "lbs"
    u2 = to_unit.strip().lower().rstrip("s") if to_unit.strip().lower() not in {"lbs"} else "lbs"
    aliases = {"kilogram": "kg", "gram": "g", "milligram": "mg", "pound": "lb", "celsius": "c", "fahrenheit": "f", "kelvin": "k", "mile": "mi", "kilometer": "km"}
    u1 = aliases.get(u1, u1)
    u2 = aliases.get(u2, u2)

    if u1 in {"c", "f", "k"} and u2 in {"c", "f", "k"}:
        c = value if u1 == "c" else ((value - 32.0) * 5.0 / 9.0 if u1 == "f" else value - 273.15)
        if u2 == "c":
            return round(c, 4)
        if u2 == "f":
            return round(c * 9.0 / 5.0 + 32.0, 4)
        return round(c + 273.15, 4)

    for table in (_MASS_TO_G, _VOL_TO_ML, _DIST_TO_M):
        if u1 in table and u2 in table:
            base = value * table[u1]
            return round(base / table[u2], 6)
    raise ValueError(f"Unsupported unit conversion: {from_unit} -> {to_unit}")


def search_local_kb(query: str, top_k: int = 2) -> list[dict[str, Any]]:
    q_low = query.lower()
    scored: list[tuple[int, dict[str, Any]]] = []
    priority_terms = {"warfarin", "bleach", "nyquil", "button battery", "advil", "ibuprofen", "acetaminophen", "defxv", "spectov", "ada", "cart", "kairo"}
    for doc in LOCAL_KB:
        hits = sum(1 for t in doc["tags"] if re.search(rf"\b{re.escape(t)}\b", q_low))
        if hits >= 2 or (hits == 1 and any(re.search(rf"\b{re.escape(t)}\b", q_low) for t in priority_terms if t in doc["tags"])):
            scored.append((hits, doc))
    scored.sort(key=lambda x: -x[0])
    return [{"id": d["id"], "title": d["title"], "score": sc, "text": d["text"]} for sc, d in scored[:top_k]]


def speculative_local_prefetch(query: str) -> dict[str, Any]:
    """Run deterministic local KB, arithmetic, unit conversions, and recency heuristics in <3 ms."""
    q_low = query.lower()
    out: dict[str, Any] = {
        "kb_hits": search_local_kb(query),
        "calc_hits": [],
        "unit_hits": [],
        "recency_signal": False,
        "utc_now": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    }

    for m in re.finditer(
        r"(\([\d\s\+\-\*\/\^\.,]+\)(?:\s*[\+\-\*\/\^]\s*\([\d\s\+\-\*\/\^\.,]+\))*|"
        r"\b\d+(?:\.\d+)?\s*(?:\^|\*\*|\*|\/)\s*\d+(?:\.\d+)?(?:\s*(?:divided by|\/|\*|\+|\-)\s*\d+(?:\.\d+)?)?)",
        query,
    ):
        raw = m.group(0).replace("divided by", "/")
        val = safe_eval_expr(raw)
        if val is not None:
            out["calc_hits"].append({"expr": raw.strip(), "value": round(val, 6)})

    m_pow = re.search(r"(\d+(?:\.\d+)?)\s*\^\s*(\d+)\s*divided by\s*(\d+(?:\.\d+)?)", q_low)
    if m_pow:
        a, b, c = float(m_pow.group(1)), float(m_pow.group(2)), float(m_pow.group(3))
        if b <= 12 and c != 0:
            p = a**b
            out["calc_hits"].append({"expr": f"({a}^{int(b)})/{c}", "pow": p, "value": round(p / c, 6)})

    m_kg = re.search(r"(\d+(?:\.\d+)?)\s*(?:kg|kilograms?)\b", q_low)
    if m_kg and ("pound" in q_low or "lb" in q_low or "heavier" in q_low):
        kg = float(m_kg.group(1))
        out["unit_hits"].append({"from": f"{kg} kg", "to_lb": round(convert_units(kg, "kg", "lb"), 4)})

    m_f = re.search(r"(-?\d+(?:\.\d+)?)\s*°?\s*f\b", q_low)
    if m_f and "celsius" in q_low:
        f_val = float(m_f.group(1))
        out["unit_hits"].append({"from": f"{f_val} F", "to_c": round(convert_units(f_val, "f", "c"), 2)})

    recency_pats = [
        r"\btoday\b",
        r"\bright now\b",
        r"\bcurrent\b",
        r"\blatest\b",
        r"\bmost recent\b",
        r"\bexchange rate\b",
        r"\bstock price\b",
        r"\bweather in\b",
        r"\b2025\b",
        r"\b2026\b",
    ]
    med_personal = any(w in q_low for w in ["ibuprofen", "advil", "tylenol", "nyquil", "dose", "child", "lakh", "savings", "nifty"])
    if not med_personal and any(re.search(p, q_low) for p in recency_pats):
        out["recency_signal"] = True

    return out
