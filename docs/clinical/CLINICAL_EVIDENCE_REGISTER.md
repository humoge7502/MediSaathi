# Clinical Evidence Register

**Document ID:** CLIN-006
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — this register records evidence status; it does not create evidence
**Date:** 2026-12-26

> **Purpose.** Every material clinical claim made anywhere about MediSaathi — in
> documentation, in a pitch, on a website, in a customer call — must appear here
> with its evidence grade. A claim that is not in this register is not supported.
> The register's value is that it makes overstatement visible.

---

## 1. Evidence grades

| Grade | Meaning | Acceptable use |
|---|---|---|
| **E1 — Independent validation** | Study with an independent reference standard and independent annotators, published or auditable | May be cited externally with the study reference |
| **E2 — External expert review** | Reviewed and signed by a qualified clinician not employed by the company | May be cited as "clinically reviewed", naming the reviewer and scope |
| **E3 — Internal test evidence** | Automated tests against the team's own fixtures | May be cited **internally only**; externally only as "tested", never as "validated" |
| **E4 — Synthetic evaluation** | Evaluation against generated or synthetic data | May be cited only with the word "synthetic" attached |
| **E5 — Design assertion** | A property claimed by design and not tested | Must not be cited as a capability |
| **E6 — No evidence** | Nothing supports the claim | Must not be made |

---

## 2. Claims register

### 2.1 Safety engine claims

| ID | Claim | Grade | Evidence | Permitted wording |
|---|---|---|---|---|
| CE-01 | The safety engine is deterministic: identical inputs and corpus produce identical findings | **E3** | Zero-I/O engine; frozen suites; `test_safety.py`, `test_safety_v2.py` | "deterministic by design and covered by tests" |
| CE-02 | The engine detects drug–drug interactions across 9,660 pairs | **E3** | Rule tests; `data/interactions.csv` measured at 9,660 rows | "checks 9,660 interaction pairs" — a count, not an accuracy claim |
| CE-03 | The engine detects contraindications across 1,267 rules and 43 condition codes | **E3** | Rule tests; measured | "checks 1,267 contraindication rules" |
| CE-04 | The engine enforces daily dose limits for 305 molecules | **E3** | `test_dose_caps.py`; measured | "checks daily maxima for 305 molecules" |
| CE-05 | Severity cannot be downgraded by the model | **E3** | `test_severity_law.py` | "the model cannot alter a severity" |
| CE-06 | Missing data never becomes a negative finding | **E3** | Refusal and uncertainty tests | "reports a gap rather than a clean result" |
| CE-07 | **The engine reduces medication errors** | **E6** | None | **Must not be claimed** |
| CE-08 | **The engine improves patient outcomes** | **E6** | None | **Must not be claimed** |
| CE-09 | **The engine has a measured sensitivity/specificity for interactions** | **E6** | None — no study (Study B not run) | **Must not be published** |

### 2.2 Medication identity claims

| ID | Claim | Grade | Evidence | Permitted wording |
|---|---|---|---|---|
| CE-10 | Brand, ingredient, salt, strength, formulation and route are modelled as distinct concepts | **E3** | Identity model; `molecule-identity` tests | "modelled separately, not conflated" |
| CE-11 | 2,836 brand rows are resolvable | **E3** | Measured corpus; identity tests | "2,836 brand rows in the catalogue" |
| CE-12 | Ambiguous identities are refused rather than guessed | **E3** | Confirm-queue and refusal tests | "refuses ambiguous identity rather than guessing" |
| CE-13 | **The system identifies medicines with X% accuracy** | **E6** | None — Study A not run | **Must not be published** |
| CE-14 | The system handles handwritten prescriptions | **E6** | Extraction is text-based in the validated path; no handwriting study | **Must not be claimed** — handwriting is a roadmap item |

### 2.3 Reconciliation claims

| ID | Claim | Grade | Evidence | Permitted wording |
|---|---|---|---|---|
| CE-15 | The engine identifies omissions, duplications, strength/route/form/frequency differences and unexplained changes | **E3** | Reconciliation tests | "identifies these discrepancy classes" |
| CE-16 | A pending review blocks a plan from starting | **E3** | `assertPlanAllowed`; queue tests | "a pending review blocks the plan" |
| CE-17 | **Reconciliation reduces discrepancies in practice** | **E6** | None — Study C/D not run | **Must not be claimed** |

### 2.4 AI / copilot claims

| ID | Claim | Grade | Evidence | Permitted wording |
|---|---|---|---|---|
| CE-18 | Copilot answers are restricted to retrieved corpus chunks with citations | **E3** | `copilot.test.ts`, `nlg-coverage` | "answers are grounded in retrieved sources" |
| CE-19 | Copilot refuses out-of-scope questions | **E3** | Refusal tests | "refuses out-of-scope questions" |
| CE-20 | Copilot resists prompt injection | **E3** | `test_redteam.py` (43 cases) | "prompt-injection resistance is tested" |
| CE-21 | **Copilot never produces a clinically incorrect statement** | **E6** | Cannot be proven by test | **Must not be claimed** |
| CE-22 | **Copilot is a substitute for clinical judgement** | **E6** | Explicitly out of intended use | **Must not be claimed** |

### 2.5 Security and privacy claims

| ID | Claim | Grade | Evidence | Permitted wording |
|---|---|---|---|---|
| CE-23 | All patient-data routes require authentication | **E3** | `auth-gate.ts`; 11 routes guarded; 550 web + 518 API tests | "authentication is enforced on every patient-data route" |
| CE-24 | Tenants are isolated at the application layer | **E3** | `tests/tenancy.test.ts` (405 lines) | "application-layer tenant isolation is tested" |
| CE-25 | Sessions expire and can be revoked | **E3** | Idle 8h + absolute 30d caps; revocation on logout | "sessions expire and revoke" |
| CE-26 | Passwords are stored with a memory-hard KDF | **E3** | scrypt N=2^15 r=8 p=1 | "passwords are stored with scrypt" |
| CE-27 | **HIPAA compliant** | **E6** | Partial controls; no BAA, no breach process, no risk analysis | **Must not be claimed** |
| CE-28 | **GDPR compliant** | **E6** | 4 of 32 obligations met | **Must not be claimed** |
| CE-29 | **DPDP compliant** | **E6** | No consent artefact, no notice, no DPO | **Must not be claimed** |
| CE-30 | **ISO 27001 certified / SOC 2 attested** | **E6** | No audit has occurred | **Must not be claimed** |

### 2.6 Product and regulatory claims

| ID | Claim | Grade | Evidence | Permitted wording |
|---|---|---|---|---|
| CE-31 | The platform has four integrated product tiers | **E3** | Feature inventory | "four tiers in one platform" |
| CE-32 | A FHIR adapter exists | **E3** | `apps/api/app/fhir.py`; FHIR tests | "a FHIR adapter exists and is tested" |
| CE-33 | **ABDM integration is complete** | **E6** | No authorization, no sandbox validation | **Must not be claimed** |
| CE-34 | **The product is a certified medical device** | **E6** | No submission, no clearance | **Must not be claimed** |
| CE-35 | **The product is clinically validated** | **E6** | No study run | **Must not be claimed** |
| CE-36 | **The product is production-ready for patient data** | **E6** | Privacy matrix: 4/32; no encryption at rest; no retention | **Must not be claimed** |

### 2.7 Performance claims

| ID | Claim | Grade | Evidence | Permitted wording |
|---|---|---|---|---|
| CE-37 | The deterministic plane responds in sub-millisecond p50 | **E3** | Bench harness exists; **not run this session** | Must be re-measured before citing; currently `IMPLEMENTED_NOT_INDEPENDENTLY_VALIDATED` |
| CE-38 | Cross-tier parity holds at 164/164 corpus law v12 | **E3** | Parity harness exists; **not re-executed this session** | Same caveat — must be re-run before citing |

---

## 3. The prohibition list, restated

These claims appear most often in early-stage health-tech material and are all
unsupported here. Each is a statement that would be false today:

1. "Clinically validated" — no study has been run.
2. "Reduces medication errors" — no outcome data.
3. "HIPAA/GDPR/DPDP compliant" — no programme, 4 of 32 controls.
4. "ISO 13485 certified", "SOC 2 Type II" — no audit.
5. "CE marked", "FDA cleared", "CDSCO approved" — no submission.
6. "ABDM integrated" — no authorization.
7. "Used by [hospital]" — no customer exists.
8. "Trained on N prescriptions" — no training on real prescriptions has occurred.
9. "Pharmacist-approved rules" — no pharmacist has reviewed any rule.
10. "AI-powered diagnosis" — diagnosis is explicitly out of intended use.

---

## 4. Register discipline

1. **A new claim requires a new row before it is used.** The row is written first,
   then the claim is used.
2. **A grade change requires evidence.** Moving CE-13 from E6 to E3 requires the
   study, not an optimistic edit.
3. **The register is reviewed at every release.** Any claim whose supporting test
   was removed is downgraded at the same time.
4. **Marketing material is checked against this register, not against the
   repository.** A feature existing in code does not license a claim about its
   clinical effect.

---

## 5. Summary tally

| Grade | Count | Character |
|---|---|---|
| E1 — Independent validation | **0** | — |
| E2 — External expert review | **0** | — |
| E3 — Internal test evidence | 22 | The engine works as specified |
| E6 — No evidence | 12 | All outcome, compliance and validation claims |
| **Total claims registered** | **38** | |

**Zero of thirty-eight registered claims are independently validated or externally
reviewed.** The twenty-two E3 claims describe what the software does. None
describes what it achieves for a patient.
