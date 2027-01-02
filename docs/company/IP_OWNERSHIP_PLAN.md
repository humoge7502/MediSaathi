# IP Ownership Plan

**Document ID:** CO-003
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` · `HUMAN_APPROVAL_REQUIRED` — **no IP has been assigned to any entity; no patent has been filed**
**Date:** 2026-12-26

> **Two facts.** There is no company to own IP, and no assignment has occurred. Every
> line of code in this repository is currently owned by whoever wrote it, which for a
> sole founder is straightforward and becomes complicated the moment anyone else
> contributes.

---

## 1. What the company would own

| Asset class | What it is | Owned by company? |
|---|---|---|
| **Source code** | Two service tiers, the safety engine, the identity model | **No entity exists** |
| **Engine design** | The deterministic architecture, the severity law, the fail-closed patterns | **No entity exists** |
| **Rule corpus structure** | The schema, normalisation rules, alias law, confusables table | **No entity exists** |
| **Clinical content** | Interaction, contraindication and dose-cap rows | **No** — licensed from third parties, see §3 |
| **Documentation** | Specifications, governance, risk file | **No entity exists** |
| **Brand** | "MediSaathi", "Vaidya" | **Not registered** |
| **Patent material** | `docs/patent/` | **Status requires legal review** |

---

## 2. The assignment requirement

Every contributor must assign their work to the company. "Must" is not a preference:
an unassigned contribution means the company operates on code it does not own, which
fails acquisition diligence and can be challenged by a contributor's former employer.

| Contributor type | Instrument required | Status |
|---|---|---|
| Founder | Founder agreement with present IP assignment | **No agreement** |
| Employee | Employment agreement + invention assignment | **No employees** |
| Contractor | Contractor agreement with IP assignment | **No contractors** |
| Advisor | Advisor agreement with confidentiality and IP terms | **No advisors** |
| Open-source contributor | CLA or DCO | **Not applicable yet** |

### 2.1 Present assignment, not a promise to assign

The wording matters. "The founder agrees to assign" creates an obligation that must
be performed; "the founder hereby assigns" transfers the right immediately. **Only
the second survives if the founder later becomes uncooperative or incapacitated.**

### 2.2 The prior-inventions schedule

A list of anything a contributor owns that is *not* being assigned. Without it, the
boundary is ambiguous. This is the most commonly requested document in technology
acquisition diligence after the cap table.

---

## 3. Data is not owned — and must not be represented as owned

This is the distinction most likely to be misrepresented, deliberately or by
sloppiness.

| Asset | Ownership | Can it be sold as proprietary? |
|---|---|---|
| Interaction corpus (9,660 rows) | **Licensed** — CC BY-NC-SA 4.0 | **No.** And it cannot lawfully be used commercially at all today |
| WHO AWaRe classification | **Licensed** — CC BY-NC-SA 3.0 IGO | **No** |
| QT prolongation table | **Licensed** — terms unresolved | **No** |
| Brand catalogue | **Mixed / unverified** | **No** |
| Dose caps (305 rows) | Repository-authored (MIT) | Yes, subject to the MIT grant already made |
| Contraindications | **Mixed** — includes publisher copyright | **No** for the mixed portion |
| RxNorm mapping | **Licensed** — NLM terms | **No** |

**Any statement that the company owns a "proprietary medication database" would be
false today.** See `docs/data/DATA_LICENSING_REGISTER.md`.

### 3.1 What *could* become an owned asset

| Candidate | Why it would be ownable | Status |
|---|---|---|
| An in-house authored corpus | Original work by employed pharmacists, assigned | Not started |
| The governed rule registry | Original structure, versioning, clinical signatures | Not built |
| Annotated evaluation datasets | Original annotation by contracted clinicians | Not started |
| The evidence record | Original experimental results | Partly exists |
| Brand names and marks | Registration | Not filed |

**These are the assets a strategic acquirer would pay a premium for**, and none
exists yet. This is the same conclusion reached independently in
`docs/fundraising/CAP_TABLE_SCENARIOS.md` §6.1 and `UD-08`.

---

## 4. The open-source position

| Item | State |
|---|---|
| Repository licence | MIT, 28 lines, granted over "the Software" |
| Data carve-out | **None** — this is the gap |
| `NOTICE` file | **Absent** |
| Third-party dependency licence scan | **Not performed** |
| Copyleft dependencies | **Unknown** |

### 4.1 The gap that creates a risk the repository itself causes

A recipient receives MIT at the root and no data notice. The natural reading is that
MIT covers everything shipped, including the CC BY-NC-SA corpus. **That reading is
wrong, and the repository currently invites it.**

The fix is a `NOTICE` file distinguishing the MIT-licensed code from the
separately-licensed data. It takes an hour and requires legal approval of the wording.

### 4.2 The commercial-open-source tension

MIT on the source code means a competitor may fork the engine. That is a deliberate
choice and it is defensible **only if** the moat is elsewhere — the governed rule
registry, the licensed corpus, and the evidence base, not the source. If the founder's
view is that the engine itself is the moat, MIT is the wrong licence and this should
be reconsidered **before** any external contribution.

---

## 5. Patent position

| Question | Answer |
|---|---|
| Has anything been filed? | **Requires legal review** — `docs/patent/` contains material but no filing is recorded in this repository |
| Is any filing confirmed? | **No** |
| May it be described as a pending application? | **Only if counsel confirms a filing date and number** |
| What might be patentable? | Potentially the deterministic safety-plane architecture and the identity-decomposition method; patentability of software in India is restricted and requires specialist assessment |
| Is patent protection the right strategy? | Arguably not for a workflow product; the registry and corpus are stronger assets. Counsel should advise. |

**Do not describe the company as holding a patent or a pending application without a
filing number.** An investor who checks will find the discrepancy.

---

## 6. Trademark

| Mark | Use | Status |
|---|---|---|
| MediSaathi | Company / platform | **Not searched, not filed** |
| Vaidya | Product tier | **Not searched, not filed** |

A trademark search must precede the name reservation in
`INCORPORATION_CHECKLIST.md` step 2 — discovering a conflict after incorporation means
changing the name of an incorporated company.

---

## 7. Actions required

| # | Action | Owner | Priority |
|---|---|---|---|
| 1 | Decide structure (UD-02) | Founder + counsel | **1** |
| 2 | Incorporate | CS | **1** |
| 3 | Founder IP assignment, present-tense wording | Counsel | **1** |
| 4 | Prior-inventions schedule | Founder | **1** |
| 5 | Add `NOTICE` distinguishing code from data | Counsel approves wording | **2** |
| 6 | Trademark search, then file | Attorney | 2 |
| 7 | Confirm patent filing status | Patent attorney | 3 |
| 8 | Dependency licence scan | Engineering | 3 |
| 9 | Employment/contractor IP templates ready before first hire | Counsel | 3 |

---

## 8. Status summary

| Item | State |
|---|---|
| Company exists to own IP | **No** |
| IP assigned | **No** |
| Prior-inventions schedule | **No** |
| `NOTICE` file | **No** |
| Patent filed | **Not confirmed — requires legal review** |
| Trademark filed | **No** |
| Dependency licence scan | **No** |
| Owned proprietary data asset | **None** |
