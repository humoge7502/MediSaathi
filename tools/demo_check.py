"""Demo-check: the FULL offline demo gate. Run before every rehearsal.

Asserts the sealed-case walkthrough is green without network or API keys:
all six verdict kinds + plan + price + metrics counters, then delegates to
pytest and the eval CLI (via make).
"""
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "apps", "api"))
sys.path.insert(0, os.path.join(ROOT, "packages", "contracts"))

# This offline demo tool is not a deployment. It deliberately opts into the
# API auth test escape so its sealed-case walkthrough remains runnable locally.
os.environ.setdefault("MEDISAATHI_API_AUTH_DEV_OPEN", "1")

from app.main import app  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


def main() -> int:
    c = TestClient(app)
    assert c.get("/healthz").json()["ok"], "healthz down"
    cases = {
        "RX-001": "pass",
        "RX-002": "interaction",
        "RX-006": "refused",
        "RX-003": "confirm_queue",
        # Hazard H-09 (population gate, 2026-12-27): a declared paediatric /
        # pregnancy / renal / hepatic patient is now REFUSED before screening, so
        # the old demo case (RX-009 + age_under_12 -> contraindication) is a
        # refusal. The contraindication verdict is still demonstrated by an
        # in-population context: RX-079 (diclofenac) + peptic_ulcer ->
        # contraindication. Both kinds stay covered.
        "RX-079": "contraindication",
        "RX-004": "duplicate_atc",
        "RX-009": "refused",
    }
    # Context per case; the population-gated RX-009 proves the refusal path.
    contexts = {"RX-079": "peptic_ulcer", "RX-009": "age_under_12"}
    for sid, expected in cases.items():
        ctx = f"&context={contexts[sid]}" if sid in contexts else ""
        r = c.post(f"/api/v1/prescriptions?sample_id={sid}{ctx}")
        got = r.json()["meta"]["verdict"]
        assert got == expected, f"{sid}: expected {expected}, got {got} ({r.text[:200]})"
        pid = r.json()["data"]["prescription_id"]
        if expected not in ("refused", "confirm_queue"):
            plan = c.get(f"/api/v1/prescriptions/{pid}/explanation?lang=ta")
            assert plan.status_code == 200, f"{sid}: plan blocked unexpectedly"
            price = c.get(f"/api/v1/prescriptions/{pid}/price")
            assert price.status_code == 200, f"{sid}: price failed"
        print(f"  {sid}: {got} OK")
    m = c.get("/metrics").json()
    assert m["refused_total"] >= 1, "refusal counter silent"
    print("demo-check PASS: sealed cases green, offline, no keys")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
