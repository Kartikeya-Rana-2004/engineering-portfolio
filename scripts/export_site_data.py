"""Collect the checked-in evidence the portfolio page shows. Nothing is typed in by hand.

    python scripts/export_site_data.py
"""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]


def load(name):
    return json.loads((ROOT / name).read_text(encoding="utf8"))


def main():
    real, demand = load("evidence/real-data-verification.json"), load("evidence/demandserve-evaluation.json")
    page = (ROOT / "evidence" / "dashboard.html").read_text(encoding="utf8")
    boroughs = [[name, int(n.replace(",", ""))] for name, n in re.findall(r'<span>([^<]+)</span><div class="bar"[^>]*></div><b>([\d,]+)</b>', page)]
    assert sum(n for _, n in boroughs) == real["silver_rows"], "borough counts must add up to the loaded rows"

    template = load("infra/awsflow/template.json")
    tables = [r["Properties"]["TableInput"] for r in template["Resources"].values() if r["Type"] == "AWS::Glue::Table"]
    projection = next({k: v for k, v in t["Parameters"].items() if k.startswith("projection")} for t in tables if "projection.enabled" in t.get("Parameters", {}))

    def lines(name):
        return [json.loads(x) for x in (ROOT / "examples" / name).read_text(encoding="utf8").splitlines() if x.strip()]

    out = {
        "real": real, "boroughs": boroughs,
        "contract": load("contracts/nyc311.json"), "good": lines("requests.jsonl"), "bad": lines("bad-requests.jsonl"),
        "projection": projection, "model": load("models/demandserve.json"),
        "demand": {k: demand[k] for k in ("test", "split", "test_start", "test_end")},
        "days": [[d["date"], d["actual"], d["predicted"]] for d in demand["test_predictions"]],
        "aws": {k: v for k, v in load("evidence/awsflow-public-data-verification.json").items() if k in ("accepted", "rejected", "partitions")},
    }
    (ROOT / "web" / "src" / "data" / "evidence.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False), encoding="utf8")
    print(boroughs, len(out["days"]), "days")


if __name__ == "__main__":
    main()
