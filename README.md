# Data engineering portfolio

Five small Python systems, each built around one way data pipelines go wrong: repeated files, broken rows, lost messages, half-written batches and models that look better than they are.

**[Try them in your browser](https://kartikeya-rana-2004.github.io/engineering-portfolio/)**

| Project | Problem | What it does |
| :--- | :--- | :--- |
| [CivicFlow](docs/civicflow.md) | Records repeat, change and arrive broken | Stores raw files, rejects bad rows with a reason, updates only what changed, and can keep every old version |
| [ContractWatch](docs/contractwatch.md) | A supplier changes a file without warning | Checks rows against a versioned contract and exits with an error when they don't match |
| [LedgerStream](docs/ledgerstream.md) | A database saves but its message is lost | Saves each change and its event in one transaction, then applies events once. A fault search tries to break it |
| [AWSFlow](docs/awsflow.md) | A cloud job stops halfway | Writes a completion marker last, so readers skip unfinished batches. A simulator kills the worker at every step |
| [DemandServe](docs/demandserve.md) | A model is tested on data it shouldn't have seen | Splits by date, compares with simple guesses, serves predictions over HTTP, and watches them for failures |

## Results

All of these come from saved runs in [`evidence/`](evidence/).

- **CivicFlow:** loaded 12,000 New York City service requests. It accepted 11,998 and rejected 2 that were closed before they were created. Loading the file again added 0 and left 11,998 unchanged.
- **AWSFlow:** accepted the same 11,998 rows in a local run against a stand-in for S3. It has not been deployed to AWS.
- **DemandServe:** roughly ties with a simple guess, as the table shows.

| Bike rental forecast, last 144 days of 2012 | Average miss | RMSE |
| :--- | ---: | ---: |
| DemandServe (ridge regression) | 898.5 | 1,242.9 |
| Same as yesterday | 891.4 | 1,295.1 |
| Same day last week | 1,218.7 | 1,777.9 |

The model has fewer very large misses. Its average miss is slightly worse than repeating yesterday's count.

### Trying to break them

`scripts/deep_checks.py` puts the systems through failures and saves what happened.

- **CivicFlow history:** 43 loads of the same 12,000 requests left 20,276 versions. Every one of the 42 earlier moments could be rebuilt exactly. New York doesn't publish old copies, so the past loads are rebuilt from the times each request was opened and closed.
- **LedgerStream fault search:** 600 random schedules of crashes, repeats and late messages, and the two databases agreed after every one. A simple "save, then send" model failed 1,100 of 2,000, and one that adds up every message failed 1,766 of 2,000.
- **AWSFlow crash points:** the worker was killed before each of its five writes. Reading the folder directly showed unfinished data. The committed view never did, and every retry ended with identical files.
- **DemandServe monitoring:** its 90% ranges held on 89.6% of 115 days, and it raised an alarm on the day Hurricane Sandy cut rentals to 22. Falling back to yesterday's count after an alarm lowered the average miss from 968.0 to 910.7. Always using yesterday's count gives 928.3. That is a small gain on one stretch of days, not proof.

## Run it

Run directly from the repository root (Python 3.11+):

```bash
# 1. Install optional ML serving dependency
pip install -r requirements-ml.txt

# 2. Run the complete automated test suite (81 unit tests across all 5 systems)
python -m unittest discover -s tests -v

# 3. Execute offline verification and export audit evidence
python scripts/verify.py

# 4. Ingest synthetic operational data through CivicFlow
python -m civicflow --input examples/requests.jsonl

# 5. Load the same file again (0 inserts, 3 unchanged)
python -m civicflow --input examples/requests.jsonl

# 6. Audit schema against data contract
python -m contractwatch examples/requests.jsonl --contract contracts/nyc311.json

# 7. Run the outbox and crash recovery demo
python -m ledgerstream

# 8. Repeat the failure checks on a file of NYC 311 requests (about a minute)
python scripts/deep_checks.py --rows data/bronze/BATCH_ID/records.jsonl
```

`tests/` has 81 unit tests. GitHub Actions runs them on Python 3.11, 3.12 and 3.13.

## Rebuild the page

`index.html` is one self-contained file built from `web/`. Edit the source in `web/src`, not `index.html`.

```bash
python scripts/export_site_data.py   # recalculates the page's data from evidence/
cd web
npm install
npm run build     # writes ../index.html
```

Third-party components and fonts are listed in [web/THIRD_PARTY.md](web/THIRD_PARTY.md).

The page's demos are TypeScript versions of the Python rules, in `web/src/ports.ts`. When the page loads, it checks its DemandServe predictions against the saved ones.

## Author

Kartikeya Rana, Applied Data Science, Penn State (graduated December 2026)

[LinkedIn](https://linkedin.com/in/kartikeyarana2004) · [GitHub](https://github.com/Kartikeya-Rana-2004) · [kartikeyarana2004@gmail.com](mailto:kartikeyarana2004@gmail.com)
