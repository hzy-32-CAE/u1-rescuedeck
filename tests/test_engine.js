const assert = require("assert");
const { evaluate, checkpointPlan } = require("../engine.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("ok -", name); }

const base = { failureType: "power", progress: 68, totalMinutes: 540, totalGrams: 214,
  partType: "decorative", pauseHours: 3, deadlineHours: 0,
  bedCooled: true, partMoved: false, separable: true };

check("returns 4 ranked options, scores within 0..100", () => {
  const r = evaluate(base);
  assert.strictEqual(r.options.length, 4);
  r.options.forEach(o => assert.ok(o.score >= 0 && o.score <= 100));
  for (let i = 1; i < 4; i++) assert.ok(r.options[i - 1].score >= r.options[i].score);
});

check("runout at 97% with warm bed recommends resume", () => {
  const r = evaluate({ ...base, failureType: "runout", progress: 97, pauseHours: 0.2, bedCooled: false });
  assert.strictEqual(r.recommendation.id, "resume");
});

check("moved part kills resume success and it is not recommended", () => {
  const r = evaluate({ ...base, partMoved: true });
  const resume = r.options.find(o => o.id === "resume");
  assert.ok(resume.successPct <= 25, "resume success " + resume.successPct);
  assert.notStrictEqual(r.recommendation.id, "resume");
  assert.ok(r.warnings.some(w => w.includes("moved")));
});

check("early adhesion failure does not recommend resume or salvage", () => {
  const r = evaluate({ ...base, failureType: "adhesion", progress: 12, partMoved: true });
  assert.ok(["restart", "segment"].includes(r.recommendation.id));
});

check("segment option infeasible when part cannot be split", () => {
  const r = evaluate({ ...base, separable: false });
  assert.strictEqual(r.options.find(o => o.id === "segment").feasible, false);
});

check("tight deadline penalises restart", () => {
  const noDeadline = evaluate(base).options.find(o => o.id === "restart");
  const tight = evaluate({ ...base, deadlineHours: 2 }).options.find(o => o.id === "restart");
  assert.ok(tight.missesDeadline && tight.score < noDeadline.score);
});

check("savings vs restart are non-negative and consistent", () => {
  const r = evaluate(base);
  assert.ok(r.savingsVsRestart.minutes >= 0 && r.savingsVsRestart.grams >= 0);
});

check("functional part gets lower resume quality than decorative", () => {
  const d = evaluate(base).options.find(o => o.id === "resume");
  const f = evaluate({ ...base, partType: "functional" }).options.find(o => o.id === "resume");
  assert.ok(f.quality < d.quality);
});

check("checkpoint plan is ordered and within the print", () => {
  const cp = checkpointPlan(540, 600);
  assert.ok(cp.length >= 4);
  for (let i = 1; i < cp.length; i++) assert.ok(cp[i].atPct > cp[i - 1].atPct);
  assert.ok(cp[cp.length - 1].atMinute <= 540);
});

check("extreme inputs are clamped, never NaN", () => {
  const r = evaluate({ failureType: "bogus", progress: 500, totalMinutes: -5, totalGrams: 0,
    partType: "decorative", pauseHours: -1, deadlineHours: 0 });
  r.options.forEach(o => assert.ok(Number.isFinite(o.score) && Number.isFinite(o.timeMin)));
});

console.log("\n" + passed + " tests passed");

// --- optimisation round: expected cost, margin, sensitivity, cases ---
const { sensitivity } = require("../engine.js");
const CASES = require("../cases.js");

check("expected cost charges a restart after a failed resume/segment", () => {
  const r = evaluate(base);
  const seg = r.options.find(o => o.id === "segment");
  const restart = r.options.find(o => o.id === "restart");
  assert.ok(seg.expectedMinutes > seg.timeMin && seg.expectedMinutes < seg.timeMin + restart.timeMin);
  assert.strictEqual(restart.expectedMinutes, restart.timeMin);
});

check("margin and confidence agree with the ranking", () => {
  const r = evaluate(base);
  assert.ok(Math.abs(r.margin - (r.options[0].score - r.options[1].score)) < 0.11);
  assert.ok(["clear", "leaning", "coin-flip"].includes(r.confidence));
  assert.strictEqual(r.runnerUp.id, r.options[1].id);
});

check("salvage cannot win a mid-print failure just by being fast", () => {
  const r = evaluate(base);
  assert.notStrictEqual(r.recommendation.id, "salvage");
  const salvage = r.options.find(o => o.id === "salvage");
  assert.ok(salvage.successPct <= salvage.quality);
});

check("sensitivity reports stability and named flips", () => {
  const s = sensitivity(base);
  assert.ok(s.stableShare >= 0 && s.stableShare <= 100);
  assert.strictEqual(s.results.length, 8);
  s.flips.forEach(f => assert.notStrictEqual(f.winner, s.baseWinner));
});

check("warm bed flips the headline case to resume (model is falsifiable)", () => {
  const s = sensitivity(base);
  assert.ok(s.flips.some(f => f.label === "bed actually warm" && f.winner === "resume"));
});

check("case library: 12 cases, all produce finite ranked verdicts", () => {
  assert.strictEqual(CASES.length, 12);
  CASES.forEach(c => {
    const r = evaluate(c.input);
    assert.ok(Number.isFinite(r.recommendation.score), c.name);
    assert.ok(r.margin >= 0, c.name);
  });
});

check("case library verdicts are not all the same option", () => {
  const winners = new Set(CASES.map(c => evaluate(c.input).recommendation.id));
  assert.ok(winners.size >= 3, [...winners].join(","));
});

check("resume prior delta moves resume success monotonically", () => {
  const lo = evaluate({ ...base, resumePriorDelta: -0.15 }).options.find(o => o.id === "resume");
  const hi = evaluate({ ...base, resumePriorDelta: 0.15 }).options.find(o => o.id === "resume");
  assert.ok(hi.successPct > lo.successPct);
});

check("ABS on a cooled bed resumes worse than PLA; warm bed erases most of it", () => {
  const pla = evaluate({ ...base, material: "pla" }).options.find(o => o.id === "resume");
  const abs = evaluate({ ...base, material: "abs" }).options.find(o => o.id === "resume");
  const absWarm = evaluate({ ...base, material: "abs", bedCooled: false }).options.find(o => o.id === "resume");
  const plaWarm = evaluate({ ...base, material: "pla", bedCooled: false }).options.find(o => o.id === "resume");
  assert.ok(abs.successPct < pla.successPct);
  assert.strictEqual(absWarm.successPct, plaWarm.successPct);
});

check("material changes segment join: ABS welds best, TPU worst, PLA is the old baseline", () => {
  const seg = m => evaluate({ ...base, material: m }).options.find(o => o.id === "segment");
  assert.strictEqual(seg("pla").successPct, 78);
  assert.strictEqual(seg("pla").quality, 84);
  assert.ok(seg("abs").quality > seg("pla").quality && seg("abs").successPct > 78);
  assert.ok(seg("tpu").quality < seg("petg").quality && seg("tpu").successPct < seg("petg").successPct);
});

check("unknown material falls back to PLA baseline, never NaN", () => {
  const r = evaluate({ ...base, material: "unobtanium" });
  assert.strictEqual(r.materialLabel, "PLA");
  r.options.forEach(o => assert.ok(Number.isFinite(o.score)));
});

console.log("\n" + passed + " tests passed (total incl. optimisation rounds)");
