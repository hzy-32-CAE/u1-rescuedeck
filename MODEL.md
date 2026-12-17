# U1 RescueDeck — model, assumptions, and how to prove it wrong

**Validation status (honest): built without a physical Snapmaker U1 and not yet
validated on real hardware.** Every number below is a stated prior, published so
owners and reviewers can audit, challenge and calibrate it. That calibration —
real failure reports from U1 owners — is the project's core next step, and the
data schema for it is in `COMMUNITY_BACKTEST.md`.

## The decision

After a failure that is *not* a clean pause, four options are scored:
**resume in place · reprint the missing segment and join · restart from zero ·
salvage as-is (downgrade the partial part).**

```
Score = 0.30·success + 0.40·quality + 0.17·time + 0.13·material
        − 25 if the option misses your deadline
        − 18 if the option is infeasible here (e.g. part cannot be split)
```
Quality is weighted highest on purpose: the user wants a finished part, so
"stop now and keep a half print" must not win just by being fast. Salvage
"success" is additionally capped by its quality, because salvage by definition
does not deliver the intended part.

## Priors (all adjustable in one place: `engine.js`)

Base resume-success by failure type, before adjustments:
runout 88% · power outage 82% · toolhead clog 62% · spaghetti/detached 30% ·
layer shift 25% · adhesion failure 18%.

Adjustments: bed cooled −18 pts · part moved −45 pts · pause > 4 h −8 pts ·
failure before 15% progress −5 pts. Clamped to 3–95%.

Segment reprint: feasible only if the part can be split at a clean plane and
≥35% is printed; success prior 78% (PLA baseline); quality 88 (assembly) /
84 (decorative) / 68 (functional — a glued joint is a weak plane).

Material (added 2026-12-15, PLA is the neutral baseline): ABS/ASA on a cooled
bed resumes 12 pts worse (warp/adhesion) but welds best as a segment
(82% success, +4 quality); PETG joins worse (74%, −4 quality); TPU joints
flex and peel (66%, −8 quality) and resume quality drops 5 pts. Unknown
materials fall back to the PLA baseline.

Restart: success 93%, quality 98, pays full time + filament + sunk waste.
Salvage: quality 70 / 45 / 20 by progress band (≥85% / ≥60% / below),
functional parts capped at 35.

## Expected total cost (the sunk-cost antidote)

Each option also reports `expected = own cost + (1 − success) × restart cost`.
A cheap resume that probably fails is not cheap: in the headline case
(power cut at 68%, bed cooled) segment reprint expects 5 h 27 m / 126 g
all-in, versus 9 h 10 m / 219 g for restarting immediately — and versus a
resume whose expected cost is higher than its sticker cost because a failed
resume still ends in a restart.

## Sensitivity: what would flip the verdict?

Every verdict ships with a stability check: the decision is re-run under
8 wrong-model variants (resume prior ±8/±15 pts, bed warm/cooled, part
unsplittable, pause 3 h longer). The UI reports the share of variants keeping
the same winner and names each flip in plain language, e.g. for the headline
case: *"If bed actually warm → verdict flips to Resume in place"* — which is
exactly the physically correct behaviour, and tells the owner which fact to
check before deciding. Across the 12 worked cases (`CASES.md`) stability
ranges 75–100%.

## Known weaknesses of the model

1. Priors are judgement, not measurements — no U1 failure dataset exists yet.
2. One global prior per failure type; material is now an input (PLA/PETG/
   ABS-ASA/TPU), but chamber temperature and part geometry are not yet.
3. Segment-join quality assumes a clean split plane; overhang-heavy geometry
   will do worse than the prior.
4. Time/filament assume linear progress. Totals can now be imported from the
   sliced G-code metadata (2026-12-17), but multicolour purge overhead near
   the failure point is still approximated, not simulated layer by layer.

Each weakness maps to a field in the backtest schema, so community reports
directly repair the model. AI coding assistance was used; independent
community project, not affiliated with Snapmaker.
