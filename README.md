# U1 RescueDeck

**Salvage a failed multicolour print instead of restarting from zero.**

Your 9-hour, four-colour Snapmaker U1 print just failed at 68%. The bed has cooled.
Do you resume, reprint only the missing segment and join it, restart from zero, or
salvage the partial part? RescueDeck scores all four options by **time, new filament,
success chance and finished quality** — and shows its maths.

![RescueDeck cover](assets/cover.png)

![Demo](assets/demo.gif) · [13-second demo video](assets/demo.mp4)

## Try it

Open `index.html` in any browser. No install, no account, no network, sample data
pre-loaded. Pick a preset (overnight power cut, spool ran out at 97%, clogged
functional bracket, spaghetti) or enter your own failure.

## What it does

- **Decision engine** (`engine.js`): transparent multi-criteria scoring.
  Score = 0.30·success + 0.40·quality + 0.17·time + 0.13·material,
  with penalties for missing a deadline or an infeasible option.
  Quality is weighted highest on purpose: "stop now and keep a half print"
  must not win just by being fast.
- **Failure-aware risk model**: base resume success by failure type
  (runout 88% … adhesion failure 18%), adjusted for a cooled bed (−18 pts),
  a moved part (−45 pts), long pauses and functional/load-bearing parts.
- **Guardrails**: explicit warnings (moved part, cooled bed, clear the clog
  first, weak restart layer on functional parts).
- **Expected total cost**: each option also prices in failing and restarting
  afterwards (`expected = own cost + (1 − success) × restart cost`) — the
  sunk-cost antidote.
- **Confidence + sensitivity**: every verdict shows its margin over the
  runner-up and re-runs under 8 wrong-model variants, naming what would flip it.
- **12 worked cases** (`CASES.md`, generated from `cases.js`) across the
  failure space; **model card** in `MODEL.md`; **community backtest schema**
  in `COMMUNITY_BACKTEST.md` + `backtest.csv`.
- **Checkpoint plan**: where to pause/inspect during the *next* long print so a
  failure stays salvageable.
- **Exportable rescue plan**: copy or download a plain-text plan.
- **Material-aware** (PLA / PETG / ABS-ASA / TPU): cooled-bed resume risk and
  segment-join quality differ by material; PLA is the neutral baseline.
- **G-code import**: pick your Snapmaker Orca / OrcaSlicer `.gcode` and the
  slicer metadata (print time, filament grams per toolhead, material, layer
  height, total layers) fills the form — parsed locally, nothing uploaded.
- **Exact segment cut plan**: failure layer + total layers → cut layer, cut
  height in mm, remaining layers and a join checklist.
- **Evidence pack** (`EVIDENCE.md`): what is reproducible today vs what still
  needs a U1 owner, plus a 5-minute no-risk validation protocol.
- **Shareable cases**: "Copy share link" encodes the whole case in the URL, and
  "Copy one-line failure report" produces the backtest report line for the forum.

## What it deliberately does not do

RescueDeck **never controls the printer** and does not replace the U1's built-in
filament-runout / power-loss recovery. It is the decision layer for failures that
are *not* a clean pause — the bed cooled overnight, the part shifted, a toolhead
clogged, layers moved. All numbers are estimates from a stated model, not
guarantees.

## Tests

```bash
node tests/test_engine.js   # 28 tests, no dependencies
```

Covered: ranking sanity, runout-at-97% → resume, moved part kills resume,
early adhesion failure → restart, infeasible segment option, deadline penalty,
savings consistency, functional-part quality discount, checkpoint ordering,
extreme-input clamping, expected-cost accounting, margin/confidence,
salvage-cannot-win-by-speed, sensitivity flips, 12-case library sanity,
G-code metadata parsing (synthetic Orca-style fixture), segment cut plan.

## Honest limits / validation status

- Built without a physical U1; **not yet validated on real hardware**.
- Success/quality figures are a transparent prior model, ready to be calibrated
  against real failure reports from U1 owners (that calibration dataset is the
  next step — every submitted case makes the model better for everyone).
- AI coding assistance was used. Independent community project, not affiliated
  with Snapmaker.

## License

MIT (proposed for the public release).
