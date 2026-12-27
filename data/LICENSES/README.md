# data/LICENSES — full upstream licence texts

Added 2026-12-27 to satisfy the attribution obligation in CC BY / CC BY-NC-SA:
a recipient should receive the licence text, not only a URL (tracker P1-13).

| File | Licence | Applies to (in this repository) | Source | Retrieved |
|---|---|---|---|---|
| `CC-BY-NC-SA-4.0.txt` | CC BY-NC-SA 4.0 International | the DDInter-derived component of `data/interactions.csv` (9,656 of 9,660 rows) | <https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.txt> | 2026-12-27 |
| `CC-BY-NC-SA-3.0-IGO.txt` | CC BY-NC-SA 3.0 IGO | the WHO AWaRe classification column `aware_class` in `data/brands.csv` | <https://creativecommons.org/licenses/by-nc-sa/3.0/igo/legalcode> (HTML converted to plain text) | 2026-12-27 |

SHA-256 of the LF-normalised text (what git stores; `.gitattributes` checks
`data/**` out as CRLF on Windows, so hash the LF form):

- `CC-BY-NC-SA-4.0.txt` — `e66c269d4819aaab34b49ef5220c4ddab6756f21bb5180761a4eb8561f2b7bbd`
- `CC-BY-NC-SA-3.0-IGO.txt` — `1cdf7f25c0327c0eabfbd3f43f802567be5d5106b072157d9a13097a14277b7b`

## What is not here

- **CredibleMeds** QT categories: proprietary, commercial use requires a licence
  from the rights holder — no licence is held, so no text to bundle. See `NOTICE`.
- **openFDA / FDA SPL**: US Government work (not subject to domestic copyright);
  attribution recorded in `NOTICE`.
- **MedlinePlus / NHS**: terms and attribution described in `NOTICE`.
- **Jan Aushadhi (PMBJP) catalogue**: no explicit open licence — the absence of
  a licence is not permission; see `docs/DATASET_REGISTER.md` and HRD-01.

## Effect

The presence of these texts does **not** grant any right beyond the licences
themselves. **CC BY-NC-SA 4.0 and 3.0 IGO both prohibit commercial use** and
require ShareAlike; `tools/check_dataset_approval.py` fails a commercial build
for that reason. The full licence text is supplied for compliance; it changes
no conclusion in `docs/DATA_QUARANTINE_REGISTER.md`.

The machine-readable provenance remains `data/sources.json` (what a dataset is)
and `data/dataset_approval.json` (whether it is approved for a use).
