# Community backtest pack — turning owners' failures into calibration data

Goal: replace RescueDeck's priors with measured rates, in public. This file is
the ready-to-post copy (forum reply / pinned comment) plus the data schema.
**Not posted yet — posting needs user approval like the entry itself.**

## Copy-paste post (English)

> **Help calibrate RescueDeck with your worst print failure 🙏**
>
> RescueDeck's success/quality numbers are a transparent prior model — I don't
> own a U1 yet, so they are *not* measured. Your real failures can fix that
> for every owner. If a U1 print of yours ever failed, reply with:
>
> `failure: power/runout/clog/layer-shift/adhesion/spaghetti · progress: __% ·
> total time/filament: __h / __g · part: decorative/functional/assembly ·
> bed cooled? y/n · part moved? y/n · could split & join? y/n ·
> you chose: resume/segment/restart/salvage · it worked? y/n ·
> final quality 0–100: __`
>
> I'll publish the running calibration table (predicted vs actual, by failure
> type) in this thread and update the priors in the open. Cases where the
> model would have told you the wrong thing are the most valuable — please
> post those especially.

## Schema (one row per report, `backtest.csv`)

| field | values |
|---|---|
| failure_type | power / runout / clog / layershift / adhesion / spaghetti |
| progress_pct | 1–99 |
| total_minutes, total_grams | slicer estimate |
| part_type | decorative / functional / assembly |
| material | PLA / PETG / TPU / other (v2 model input) |
| bed_cooled, part_moved, separable | y/n |
| pause_hours | number |
| chosen | resume / segment / restart / salvage |
| worked | y/n |
| final_quality | 0–100, owner's judgement |
| model_verdict, model_score | filled by maintainer from engine |
| verdict_would_have_helped | y/n/unclear, owner's judgement |

## Calibration method (published in advance, so it can't be gamed)

- Report predicted-vs-actual success by failure type once n ≥ 5 per type;
  below that, show raw cases only, no rates.
- Update a prior only toward the observed rate with a shrinkage weight
  `prior_new = (prior_old × 10 + successes) / (10 + n)` — 10 pseudo-observations,
  so a handful of anecdotes can't swing the model.
- Every prior change is a public commit citing the cases that caused it.
- Negative results (model verdict would have hurt) stay in the table.
