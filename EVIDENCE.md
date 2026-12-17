# U1 RescueDeck — evidence pack (what is verified, what is not)

Written for reviewers. **Honest headline: no physical U1 validation yet.** This
file separates what anyone can reproduce today from what still needs an owner
with a real machine, so nobody has to take the author's word for either.

## Reproducible today (no printer needed)

| Claim | How to check | Expected |
|---|---|---|
| Decision engine behaves as documented | `node tests/test_engine.js` | 28 tests pass, 0 dependencies |
| Runout at 97%, warm bed → resume; moved part → never resume; early adhesion → restart/segment | Tests 2–4, or the one-click presets in the demo | Verdicts as named |
| Verdict is falsifiable, not rigged | Sensitivity panel on the headline case | "Bed actually warm" flips segment → resume |
| G-code import reads real slicer metadata | Import any Snapmaker Orca / OrcaSlicer `.gcode` in the demo | Time, grams (summed per toolhead), material, layer height, total layers filled in; parsed locally, nothing uploaded |
| Segment advice is exact, not vague | Enter failure layer + total layers | Cut layer, cut height in mm, remaining layers, join checklist |
| 12 worked cases span the failure space | `CASES.md` (generated from `cases.js`) | ≥3 different winning options, stability 75–100% |

The G-code parser tests use a **synthetic fixture** in Orca metadata style,
labelled as such in `tests/test_engine.js` — it proves the parser, not that a
specific U1 file was tested. If your sliced file imports wrong, that report is
exactly the bug report we want (paste the metadata header lines, no model file
needed).

## Not yet verified (needs a U1 owner)

1. **Success/quality priors** (resume 88% runout … 18% adhesion, segment 78%
   PLA) are judgement, published in `MODEL.md` so they can be challenged.
   They become measured rates only through owner failure reports
   (`COMMUNITY_BACKTEST.md`: shrinkage-weighted calibration, negative results
   kept, method published before data arrives).
2. **Segment-join quality** assumes a clean split plane; overhang-heavy
   geometry will do worse.
3. **Linear progress assumption**: time/filament remaining scale with progress
   %; G-code import now fixes the *totals*, but purge overhead near the
   failure point is still approximated.

## 5-minute owner validation (no print at risk)

You do not need to break a print to help:

1. Think of your last failed long print (or import its G-code above).
2. Enter what happened; note what RescueDeck recommends vs what you actually
   did and how it ended.
3. Post the one-line report from the demo footer in the forum thread.
   Disagreements ("it said resume, I restarted, glad I did because…") are the
   most valuable data of all.

## Mapping to the Phase 2 judging dimensions (self-assessment)

- **Innovation**: the only Phase 2 entry answering the *post-failure* decision
  (resume / segment / restart / salvage) with numbers; adjacent tools prevent,
  record or explain failures.
- **Technical depth & explainability**: transparent formulas, priors and
  boundary conditions in `MODEL.md`; sensitivity analysis names what flips
  each verdict; G-code metadata import ties it to the real U1 slicing
  workflow. Weakness: priors unmeasured.
- **Completeness**: working no-install demo, 28 tests, model card, case
  library, exportable plan, shareable case links. Weakness: **not validated
  on physical U1 hardware** — stated everywhere, not hidden.
- **Ecosystem contribution**: free MIT tool every owner can use on their worst
  day, plus an open predicted-vs-actual failure dataset no single owner could
  build alone. Weakness: dataset is still empty; it needs owner reports.

AI coding assistance was used. Independent community project, not affiliated
with Snapmaker.
