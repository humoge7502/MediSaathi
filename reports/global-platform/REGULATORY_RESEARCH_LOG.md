# Regulatory Research Log

**Report ID:** REG-LOG-001
**Date opened:** 2026-12-26
**Maintainer:** founding engineering function
**Status:** `DOCUMENTED_ONLY`

---

## 0. Method and its most important limitation

This log records every regulatory research action taken while preparing the
country assessments in `docs/regulatory/`. It exists so that a reader can see
exactly how much of each assessment is verified against a primary source at a
recorded date, and how much is professional-knowledge recall awaiting
verification.

**The limitation, stated plainly.** Live retrieval of official sources was not
available during this research session: the web-search tool returned an
authentication/billing error (`HTTP 402 Insufficient Balance`), and no
alternative retrieval path was configured. **No source URL below was opened and
confirmed during this session.**

Consequently:

- Every assessment document carries the label `PROVISIONAL — SOURCES
  UNVERIFIED AT DATE OF WRITING`.
- No document version number, section number, or access date has been invented.
  Where a document identifier is named (for example "21 CFR 820.30"), it is named
  because it is stable and widely known, not because it was retrieved and
  checked today.
- The "Unresolved question" column of each country file is a genuine list of
  what a regulatory professional must confirm, not rhetorical hedging.

This is deliberate. A regulatory file that cites a plausible-looking URL and a
fabricated access date is worse than one that says "verify this", because the
former survives review by looking complete.

---

## 1. Research actions attempted

| # | Action | Date | Outcome |
|---|---|---|---|
| R-01 | Web search for FDA CDS guidance and 21st Century Cures §520(o) | 2026-12-26 | **FAILED** — tool returned HTTP 402 (insufficient balance) |
| R-02 | Web search for CDSCO / India MDR 2017 SaMD classification | 2026-12-26 | **FAILED** — same |
| R-03 | Web search for EU MDR Rule 11 and MDCG software guidance | 2026-12-26 | **FAILED** — same |
| R-04 | Web search for MHRA software as a medical device guidance | 2026-12-26 | **FAILED** — same |
| R-05 | Web search for Singapore HSA SaMD registration | 2026-12-26 | **FAILED** — same |
| R-06 | Repository-internal research: `research/literature-review.md`, `research/competitors.json`, `research/novelty-analysis.md` | 2026-12-26 | **COMPLETED** — read; see §2 |
| R-07 | Repository-internal research: `data/sources.json` licence fields | 2026-12-26 | **COMPLETED** — see §3 |

**Consequence for planning:** the five country assessments are drafting
artefacts. They are sufficient to brief a regulatory consultant and to scope
budget and timeline. They are **not** sufficient to support a filing, a
commercial claim, or a statement to an investor that a jurisdiction has been
assessed by a qualified person.

---

## 2. What the repository already establishes

Read in full this session:

- `research/literature-review.md` — the clinical rationale for the safety plane.
- `research/novelty-analysis.md` — what the project claims is novel.
- `research/competitors.json` — the competitive frame.
- `NOTICE` and `LICENSE` — the licensing boundary.
- `data/sources.json` — per-source licence and redistribution status.

The material finding from this reading is not regulatory but commercial-legal,
and it dominates everything else (see §3).

---

## 3. The finding that gates all commercial regulatory work

`data/sources.json` records, in its own words:

> "DDInter used as coverage pattern (CC BY-NC-SA 4.0, non-commercial);
> CredibleMeds categories need production license; no CIMS/MIMS/Stockley/BNF
> verbatim; no patient data."

and in `licence_boundary`:

> "The DDInter-derived interaction corpus and the WHO AWaRe classification are
> NonCommercial: they cannot be used in a revenue-generating deployment without a
> separate licence from the rights holder."

Measured row counts from the shipped files:

| Table | Rows | Upstream licence | Commercial use |
|---|---|---|---|
| `data/interactions.csv` | 9,660 | CC BY-NC-SA 4.0 | **Forbidden** |
| WHO AWaRe classification | 67 antibiotics | CC BY-NC-SA 3.0 IGO | **Forbidden** |
| `data/reference/qt_prolonging.csv` | 47 | `sources.json`: "needs production license" | **Blocked** |
| `data/brands.csv` | 2,836 | Mixed; government catalogue with no explicit open licence | **Unverified** |
| `data/contraindications.csv` | 1,267 | Mixed: openFDA (US Gov work) + EMC SPC (publisher copyright) | **Mixed** |
| `data/reference/dose_caps.csv` | 305 | Repository-authored | Clear |

**Regulatory consequence.** In every jurisdiction assessed below, the
manufacturer of a medical device software must maintain a design history file
that demonstrates the provenance and control of every data input to a clinical
function. A corpus whose licence forbids the intended commercial use cannot be
part of a controlled data supply, because the manufacturer cannot guarantee
continued lawful access to it. This is therefore not only a commercial blocker —
it is a **QMS non-conformity** that would surface in any ISO 13485 audit and in
any notified-body technical documentation review.

**Resolution requires a human commercial/legal decision** (replace the corpus,
license it commercially, or restrict the product to non-commercial use). It
cannot be engineered away. Recorded in
`reports/global-platform/HUMAN_ACTION_REGISTER.md` as H-01.

---

## 4. Research still required, by jurisdiction

The table records what remains and who is competent to do it. Every row is
`HUMAN_APPROVAL_REQUIRED` — a regulatory professional with jurisdiction-specific
qualification.

| Jurisdiction | Document to produce | Competence required | Priority |
|---|---|---|---|
| India | CDSCO device classification for each function in `INTENDED_USE.md` §3; confirm whether the platform falls under MDR 2017 as amended, and under which risk class | Indian regulatory consultant with CDSCO filing experience | **1** |
| United Kingdom | MHRA SaMD qualification; confirm UKCA transition position for software | UK regulatory consultant / QMS lead | 2 |
| Singapore | HSA SaMD risk classification and registration route | Singapore-registered regulatory agent | 3 |
| United States | FDA CDS exemption analysis under 21st Century Cures §520(o); confirm which of the four criteria each function fails or meets | US regulatory counsel with CDS experience | 4 |
| European Union | MDR Rule 11 qualification and MDCG guidance alignment; classification under Annex VIII | EU MDR notified-body-experienced consultant | 5 |

**Ordering rationale.** The order follows the commercial sequencing decision in
`docs/global-platform/GLOBAL_EXPANSION_STRATEGY.md` (India first), not
regulatory convenience. A jurisdiction is researched in the order it will be
entered.

---

## 5. Research log discipline

Going forward, every regulatory statement added to this repository must record:

1. **Source URL** — the exact address.
2. **Access date** — the date the page was actually retrieved.
3. **Document version** — as stated on the source.
4. **Relevant section** — the clause, rule or paragraph relied on.
5. **Interpretation** — what the researcher concluded, in their own words.
6. **Unresolved question** — what could not be determined.
7. **Qualified professional required** — who must confirm it.

A row missing any of these is not a research finding and must not be cited in
investor or customer material.

---

## 6. Change log

| Date | Change |
|---|---|
| 2026-12-26 | Log opened. Five retrieval attempts recorded as failed; repository-internal research completed; commercial licence blocker identified as gating. |
