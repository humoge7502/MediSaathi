# Regulatory Research Log

**Report ID:** REG-LOG-001
**Date opened:** 2026-12-26
**Last updated:** 2026-12-28
**Maintainer:** founding engineering function
**Status:** `DOCUMENTED_ONLY`

---

## 0. Method and its most important limitation

This log records every regulatory research action taken while preparing the
country assessments in `docs/regulatory/`. It exists so that a reader can see
exactly how much of each assessment is verified against a primary source at a
recorded date, and how much is professional-knowledge recall awaiting
verification.

**Status (2026-12-28).** The limitation recorded below applied to the
2026-12-26 pass. On 2026-12-28 the official CDSCO Medical Device Software
guidance was retrieved directly from cdsco.gov.in and its text verified
(actions R-08–R-11; §7). The statutory MDR-2017 text and all other jurisdictions
remain unverified at source.

**The limitation at the 2026-12-26 pass, recorded for history.** Live retrieval
of official sources was not available then: the web-search tool returned an
authentication/billing error (`HTTP 402 Insufficient Balance`), and no
alternative retrieval path was configured. No source URL below was opened and
confirmed on that date.

Consequently (as at that pass):

- Every assessment document carried the label `PROVISIONAL — SOURCES UNVERIFIED
  AT DATE OF WRITING`. The India assessment is now v0.2 with its one verified
  instrument recorded in §2.1; the other country assessments keep that label.
- No document version number, section number, or access date was invented at
  that time. Where a document identifier was named (for example "21 CFR
  820.30"), it was named because it is stable and widely known, not because it
  had been retrieved and checked then.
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
| R-08 | Retrieve CDSCO Public Notices page and locate the Medical Device Software guidance | 2026-12-28 | **COMPLETED** — HTTP 200; entry 30 lists "Guidance document on Medical Device Software under MDR-2017", release date 2026-Jul-21, 1589 KB, with a PDF download link |
| R-09 | Download the official CDSCO guidance PDF, hash it and extract text | 2026-12-28 | **COMPLETED** — HTTP 200; 1,626,215 bytes; 92 PDF pages; SHA-256 `1733B7A1F2F58A92B89A066D22678A3735B00518A3C6C66EA8BAB98553EBBFFE`; metadata `/ModDate D:20260721073153Z`; page-by-page text extracted |
| R-10 | Read and record the primary guidance sections | 2026-12-28 | **COMPLETED** — Doc No. CDSCO/MD/GD/MDSW/01/2026; §1–§2, §4.9–§4.11, §5–§7, §9, §12.4.2 and §12.5 read; findings in `docs/regulatory/INDIA_REGULATORY_ASSESSMENT.md` §2.1; no classification made |
| R-11 | Render and OCR the image-only page 1 circular and cross-check the document metadata | 2026-12-28 | **COMPLETED** — Circular F. No. MED-16028/2/2025-eoffice, dated 21 JUL 2026, subject "Guidance Document on Medical Device Software under MDR-2017 - Reg.", signed by Dr Rajeev Singh Raghuvanshi, Drugs Controller General (I). Local OCR produced 38 text items with high confidence on the file number/date; date matches the Public Notices listing and PDF metadata |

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
| India | CDSCO device classification for each function in `INTENDED_USE.md` §3, risk class and licence route under MDR-2017. The CDSCO MDSW guidance text is now verified (`docs/regulatory/INDIA_REGULATORY_ASSESSMENT.md` §2.1); the remaining task is the function-by-function determination and filing strategy | Indian regulatory consultant with CDSCO filing experience | **1** |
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
| 2026-12-28 | India primary source retrieved: official CDSCO MDSW guidance PDF (Doc No. CDSCO/MD/GD/MDSW/01/2026; SHA-256 recorded in §7) and Public Notices listing with release date 2026-Jul-21; image-only PDF page 1 circular (F. No. MED-16028/2/2025-eoffice, dated 21 JUL 2026) OCR-read. Actions R-08–R-11 added; §7 verification record added. Classification, licence route and approval remain undecided. |

---

## 7. Primary-source verification record — CDSCO MDSW guidance (2026-12-28)

| Field | Verified value |
|---|---|
| Title | Guidance Document on Medical Device Software |
| Document number | CDSCO/MD/GD/MDSW/01/2026 |
| Issuer | Central Drugs Standard Control Organization (Medical Devices & IVD Division), Ministry of Health and Family Welfare, Govt. of India |
| Issuing circular | F. No. MED-16028/2/2025-eoffice, dated 21 JUL 2026, subject "Guidance Document on Medical Device Software under MDR-2017 - Reg."; signed by Dr Rajeev Singh Raghuvanshi, Drugs Controller General (I); PDF page 1 (image-only; OCR-read) |
| Official listing | CDSCO Public Notices, entry 30: "Guidance document on Medical Device Software under MDR-2017", release date 2026-Jul-21, 1589 KB |
| Public Notices URL | https://www.cdsco.gov.in/opencms/opencms/en/Notifications/Public-Notices |
| Official PDF URL | https://www.cdsco.gov.in/opencms/export/sites/CDSCO_WEB/Pdf-documents/Guidance-document-on-Medical-Device-Software-under-MDR-2017.pdf |
| Retrieved | 2026-12-28T12:21:33Z; HTTP 200; 1,626,215 bytes |
| Integrity | SHA-256 `1733B7A1F2F58A92B89A066D22678A3735B00518A3C6C66EA8BAB98553EBBFFE`; PDF metadata `/ModDate D:20260721073153Z` |
| Extent | 92 PDF pages; numbered guidance ends at "Page 62 of 62", followed by Annexure A |
| Method | Direct HTTP download; page-by-page embedded-text extraction for the body; page 1 rendered and OCR-read locally for the circular; Public Notices HTML checked for the listing row and date |

**Verified in the primary text:** intended-use statement; scope and
medical-device-software definitions; §5.2 illustrative exclusions and their
qualification; risk classes A–D and standalone classification matrix;
quality-management-system expectations; technical-file, software-lifecycle,
risk-management, ACP, AI/ML validation and change-control expectations;
clinical evidence; licensing route descriptions; post-market surveillance,
vigilance and change-notification requirements.

**Limits of this verification:** this is a check of the guidance text and the
circular page only. The statutory MDR-2017 text was not retrieved; the guidance
does not classify MediSaathi; no licence, approval, clinical validation or data
right is created by this record. The first PDF page is image-only; the file
number, date, subject and signatory were read by local OCR (38 text items; high
confidence on the file number and date) and the date was cross-checked against
the official Public Notices listing and PDF metadata. The OCR text is not
committed; the official PDF URL and SHA-256 allow re-verification. No secondary
commentary is needed for the circular details.

The section-by-section findings and the resulting readiness gaps are recorded
in `docs/regulatory/INDIA_REGULATORY_ASSESSMENT.md` §2.1.
