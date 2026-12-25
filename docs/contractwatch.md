# ContractWatch: data contracts and drift gates

Independent module with a JSONL CLI. CivicFlow consumes the same validation engine before changing its warehouse.

```bash
python3 -m contractwatch examples/requests.jsonl --contract contracts/nyc311.json --output data/good-report.json
python3 -m contractwatch examples/bad-requests.jsonl --contract contracts/nyc311.json --output data/bad-report.json
```

The second command intentionally exits 1. Inspect the report for invalid timestamps, type changes, unknown columns, and inconsistent temporal relationships. Raw rejected payloads are available through the library API; the CLI report contains counts/reasons rather than payloads.

Contracts support `string`, `number`, `integer`, and ISO timestamp values; required fields; optional enums and numeric bounds; allow/reject unknown fields; and `gte` comparisons between timestamps. No automatic type coercion is performed. Malformed JSONL/configuration exits with an error rather than being treated as an accepted record.

## Sampled drift comparison

Create a baseline observed profile:

```bash
python3 -c 'import json; from pathlib import Path; r=json.loads(Path("data/good-report.json").read_text()); Path("data/baseline.json").write_text(json.dumps(r["profile"]))'
python3 -m contractwatch examples/bad-requests.jsonl --contract contracts/nyc311.json --baseline data/baseline.json
```

Removed fields and changed observed types are errors; added fields are warnings; missingness increases above the configured tolerance are errors. The contract may independently reject added fields. `--null-tolerance 0.1` means an increase of more than 10 percentage points, not a relative 10% increase. Missingness here counts missing keys and JSON nulls; empty strings are handled by required-field validation.

## Breaking files on purpose

A check that has never failed hasn't been tested. `contractwatch/breakages.py` damages a good file in 12 ways that happen to real files, then sends it past four sets of checks: none, types only, the whole contract, and the contract plus `habits`. `habits` compares the whole file with the last good one: its size, how much of each column is empty, and the share of each value.

Results on 23 real files of 500 requests each (`evidence/contractwatch-breakages.json`):

- The contract stopped every damaged row for 8 of the 12, even when only 2% of rows were damaged. Checking types alone stopped 2 of the 12.
- `habits` stopped 3 more when the whole file was damaged: closing dates gone, every borough set to Bronx, and an empty file. It misses smaller damage. With 10% of the closing dates gone it noticed 10 files of 23, and with half the boroughs wrong it noticed 5.
- Nothing notices a clock that is five hours off. Every row is still valid and the file looks normal.
- No good file was stopped by mistake. The limit for shares was set after seeing that a normal file can differ from the last one by up to 0.30, so it isn't an independent test of false alarms.

## Drafting a contract

`python -m contractwatch.infer rows.jsonl` writes a first contract from rows you trust: types, required fields, short lists of allowed values, the id, and which date always comes later. It only proposes rules that every row follows, and a person should read it before using it.

This tool doesn't report model-performance drift. It loads the input batch in memory; it is designed for bounded batches rather than unbounded streams.
