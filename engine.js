/*
 * U1 RescueDeck — decision engine (prototype)
 * Estimates only. This tool does not control a printer and does not replace
 * Snapmaker's built-in filament-runout / power-loss recovery. It helps the
 * owner decide what to do when a failure is NOT a clean pause: the bed has
 * cooled, the part may have moved, a toolhead clogged, layers shifted, etc.
 *
 * All formulas are intentionally transparent so reviewers can audit them.
 */
(function (global) {
  "use strict";

  var FAILURE = {
    power:      { label: "Power outage",        resumeBase: 0.82, qualityHit: 8 },
    runout:     { label: "Filament runout",     resumeBase: 0.88, qualityHit: 6 },
    clog:       { label: "Toolhead clog",       resumeBase: 0.62, qualityHit: 15 },
    layershift: { label: "Layer shift",         resumeBase: 0.25, qualityHit: 35 },
    adhesion:   { label: "Adhesion failure",    resumeBase: 0.18, qualityHit: 40 },
    spaghetti:  { label: "Spaghetti / detached",resumeBase: 0.30, qualityHit: 30 }
  };

  // Material priors, relative to PLA (the neutral baseline, so existing
  // cases keep their numbers). cooledResume: extra resume-success delta
  // when the bed has cooled (warp / adhesion loss). segmentSuccess /
  // segmentQuality: how well a reprinted segment joins (glue vs weld).
  var MATERIAL = {
    pla:  { label: "PLA",     cooledResume: 0,     resumeQuality: 0,  segmentSuccess: 0.78, segmentQuality: 0 },
    petg: { label: "PETG",    cooledResume: -0.04, resumeQuality: -2, segmentSuccess: 0.74, segmentQuality: -4 },
    abs:  { label: "ABS/ASA", cooledResume: -0.12, resumeQuality: -6, segmentSuccess: 0.82, segmentQuality: 4 },
    tpu:  { label: "TPU",     cooledResume: -0.02, resumeQuality: -5, segmentSuccess: 0.66, segmentQuality: -8 }
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round1(v) { return Math.round(v * 10) / 10; }

  function evaluate(input) {
    var f = FAILURE[input.failureType] || FAILURE.power;
    var mat = MATERIAL[input.material] || MATERIAL.pla;
    var p = clamp(Number(input.progress) || 0, 0, 100) / 100;
    var totalMin = Math.max(10, Number(input.totalMinutes) || 480);
    var totalG = Math.max(5, Number(input.totalGrams) || 180);
    var pauseH = Math.max(0, Number(input.pauseHours) || 0);
    var deadlineMin = (Number(input.deadlineHours) || 0) * 60;

    var remainMin = totalMin * (1 - p);
    var remainG = totalG * (1 - p);
    var sunkG = totalG * p;

    // ---- Option 1: resume in place ----
    var resumeSuccess = f.resumeBase + (Number(input.resumePriorDelta) || 0);
    if (input.bedCooled) resumeSuccess += -0.18 + mat.cooledResume;
    if (input.partMoved) resumeSuccess -= 0.45;
    if (pauseH > 4) resumeSuccess -= 0.08;
    if (p < 0.15) resumeSuccess -= 0.05;
    resumeSuccess = clamp(resumeSuccess, 0.03, 0.95);

    var resumeQuality = 92 - f.qualityHit - (input.bedCooled ? 10 : 0) - (input.partMoved ? 40 : 0) + mat.resumeQuality;
    if (input.partType === "functional") resumeQuality -= 6; // weak restart layer matters more
    resumeQuality = clamp(resumeQuality, 5, 97);

    // ---- Option 2: reprint the missing segment and join ----
    var segmentFeasible = !!input.separable && p >= 0.35;
    var segmentSuccess = segmentFeasible ? mat.segmentSuccess : 0.20;
    var segmentQuality = input.partType === "assembly" ? 88
      : input.partType === "functional" ? 68 : 84;
    segmentQuality = clamp(segmentQuality + mat.segmentQuality, 5, 97);
    if (!segmentFeasible) segmentQuality = Math.min(segmentQuality, 45);

    // ---- Option 4: salvage as-is ----
    var salvageQuality = p >= 0.85 ? 70 : p >= 0.60 ? 45 : 20;
    if (input.partType === "functional") salvageQuality = Math.min(salvageQuality, 35);
    if (input.partType === "assembly") salvageQuality = Math.min(salvageQuality + 5, 75);

    var options = [
      {
        id: "resume", title: "Resume in place",
        detail: "Use the U1 recovery flow, reheat, purge, continue from the saved position.",
        timeMin: remainMin + 12, grams: remainG + 3,
        success: resumeSuccess, quality: resumeQuality,
        wasteG: 3, feasible: true
      },
      {
        id: "segment", title: "Reprint missing segment + join",
        detail: segmentFeasible
          ? "Keep the finished body, print only the missing top/section, then pin, glue or weld the joint."
          : "Only sensible if the part can be split at a clean plane and enough is already printed.",
        timeMin: remainMin * 1.05 + 25, grams: remainG * 1.05 + 6,
        success: segmentSuccess, quality: segmentQuality,
        wasteG: 6, feasible: segmentFeasible
      },
      {
        id: "restart", title: "Restart from zero",
        detail: "Scrap the partial print and run the whole job again. Slowest, cleanest result.",
        timeMin: totalMin + 10, grams: totalG + 5,
        success: 0.93, quality: 98,
        wasteG: sunkG + 5, feasible: true
      },
      {
        id: "salvage", title: "Salvage as-is",
        detail: "Stop here, clean up the partial part and downgrade its use (draft, prop, test fit).",
        timeMin: 15, grams: 2,
        // "Success" = delivers the intended finished part. Salvage by
        // definition does not, so its success is capped by its quality —
        // otherwise "stop now" wins every late failure just by being fast.
        success: clamp(salvageQuality / 100, 0.10, 0.80), quality: salvageQuality,
        wasteG: remainG, feasible: true
      }
    ];

    options.forEach(function (o) {
      var timeScore = clamp(100 * (1 - o.timeMin / (totalMin * 1.15)), 0, 100);
      var matScore = clamp(100 * (1 - o.grams / (totalG * 1.15)), 0, 100);
      // Quality is weighted highest: the user wants a finished part, so
      // "stop now and keep a half print" must not win just by being fast.
      o.score = 0.30 * o.success * 100 + 0.40 * o.quality + 0.17 * timeScore + 0.13 * matScore;
      o.missesDeadline = deadlineMin > 0 && o.timeMin > deadlineMin;
      if (o.missesDeadline) o.score -= 25;
      if (!o.feasible) o.score -= 18;
      o.score = round1(clamp(o.score, 0, 100));
      o.timeMin = Math.round(o.timeMin);
      o.grams = Math.round(o.grams);
      o.wasteG = Math.round(o.wasteG);
      o.successPct = Math.round(o.success * 100);
    });

    var ranked = options.slice().sort(function (a, b) { return b.score - a.score; });
    var best = ranked[0];
    var restart = options.filter(function (o) { return o.id === "restart"; })[0];

    // Expected total cost: if this option fails, you still pay for a restart
    // afterwards. This is the honest comparison sunk-cost thinking hides.
    options.forEach(function (o) {
      var failCostMin = o.id === "restart" || o.id === "salvage" ? 0 : restart.timeMin;
      var failCostG = o.id === "restart" || o.id === "salvage" ? 0 : restart.grams;
      o.expectedMinutes = Math.round(o.timeMin + (1 - o.success) * failCostMin);
      o.expectedGrams = Math.round(o.grams + (1 - o.success) * failCostG);
    });
    var margin = round1(ranked[0].score - ranked[1].score);
    var confidence = margin >= 8 ? "clear" : margin >= 3 ? "leaning" : "coin-flip";

    var warnings = [];
    if (input.partMoved) warnings.push("Part has moved: resuming in place will almost certainly print into air or collide with the shifted part. Do not resume blindly.");
    if (input.bedCooled) warnings.push("Bed has cooled: adhesion of the partial part is unreliable; a resumed print can detach mid-way.");
    if (input.failureType === "clog") warnings.push("Clear and test-extrude the clogged toolhead first; resuming with a partial clog repeats the failure.");
    if (input.bedCooled && (input.material === "abs")) warnings.push("ABS/ASA on a cooled bed warps and loses adhesion fast; check corners for lift before trusting a resume.");
    if (input.material === "tpu") warnings.push("TPU joints flex and peel: a glued segment joint will be the weak point. Prefer resume or restart for load-bearing TPU.");
    if (input.partType === "functional") warnings.push("Functional part: a restart layer / glued joint is a weak plane. Keep it out of the main load path or restart.");
    warnings.push("Hot nozzles and a heated bed: let the machine reach a safe state before touching the part. RescueDeck never controls the printer.");

    return {
      failureLabel: f.label,
      materialLabel: mat.label,
      progressPct: Math.round(p * 100),
      sunkGrams: Math.round(sunkG),
      remainingMinutes: Math.round(remainMin),
      remainingGrams: Math.round(remainG),
      options: ranked,
      recommendation: best,
      savingsVsRestart: {
        minutes: Math.max(0, restart.timeMin - best.timeMin),
        grams: Math.max(0, restart.grams - best.grams)
      },
      warnings: warnings,
      margin: margin,
      confidence: confidence,
      runnerUp: ranked[1]
    };
  }

  // Pre-print checkpoint plan: where to pause/inspect so a failure is salvageable.
  function checkpointPlan(totalMinutes, totalLayers) {
    totalMinutes = Math.max(10, Number(totalMinutes) || 480);
    totalLayers = Math.max(10, Number(totalLayers) || 600);
    var marks = [0.1, 0.35, 0.6, 0.85];
    // Long prints get an extra mid checkpoint every ~3 hours.
    if (totalMinutes > 600) marks = [0.08, 0.25, 0.45, 0.65, 0.85];
    return marks.map(function (m) {
      return {
        atPct: Math.round(m * 100),
        atMinute: Math.round(totalMinutes * m),
        atLayer: Math.round(totalLayers * m),
        check: m <= 0.1 ? "First-layer adhesion + all 4 toolheads feeding"
          : m >= 0.85 ? "Filament remaining on every used spool vs slicer estimate"
          : "Photo of the part + note layer number (your salvage reference)"
      };
    });
  }

  // Sensitivity: how stable is the verdict if the prior model is wrong?
  // Re-runs the decision under perturbed success priors and quality weights
  // (via input overrides) and reports how often the same option wins.
  function sensitivity(input) {
    var base = evaluate(input).recommendation.id;
    var variants = [];
    [-0.15, -0.08, 0.08, 0.15].forEach(function (d) {
      variants.push({ label: "resume prior " + (d > 0 ? "+" : "") + Math.round(d * 100) + " pts",
        input: Object.assign({}, input, { resumePriorDelta: d }) });
    });
    variants.push({ label: "bed actually warm", input: Object.assign({}, input, { bedCooled: false }) });
    variants.push({ label: "bed actually cooled", input: Object.assign({}, input, { bedCooled: true }) });
    variants.push({ label: "part cannot be split", input: Object.assign({}, input, { separable: false }) });
    variants.push({ label: "pause 3h longer", input: Object.assign({}, input, { pauseHours: (Number(input.pauseHours) || 0) + 3 }) });
    var results = variants.map(function (v) {
      var r = evaluate(v.input);
      return { label: v.label, winner: r.recommendation.id, winnerTitle: r.recommendation.title,
        score: r.recommendation.score, sameAsBase: r.recommendation.id === base };
    });
    var same = results.filter(function (r) { return r.sameAsBase; }).length;
    return { baseWinner: base, stableShare: Math.round(100 * same / results.length),
      flips: results.filter(function (r) { return !r.sameAsBase; }), results: results };
  }


  // ---- G-code header import (Snapmaker Orca / OrcaSlicer style) ----
  // Parses only slicer metadata comments + tool-change lines from text the
  // user picks locally; nothing is uploaded and the printer is never touched.
  // Every field is optional: missing metadata stays null instead of guessed.
  function parseGcode(text) {
    var out = { totalMinutes: null, totalGrams: null, material: null,
      materials: [], layerHeightMm: null, totalLayers: null, maxZMm: null,
      toolheads: [], fieldsFound: 0 };
    if (typeof text !== "string" || !text) return out;
    var m;
    m = text.match(/estimated printing time[^=\n]*=\s*(?:(\d+)d\s*)?(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?/i);
    if (m && (m[1] || m[2] || m[3] || m[4])) {
      out.totalMinutes = Math.round(((+m[1] || 0) * 24 + (+m[2] || 0)) * 60
        + (+m[3] || 0) + (+m[4] || 0) / 60);
    }
    m = text.match(/(?:total )?filament used \[g\]\s*=\s*([\d.,\s]+)/i);
    if (m) {
      var grams = m[1].split(",").map(function (x) { return parseFloat(x); })
        .filter(function (x) { return isFinite(x) && x > 0; });
      if (grams.length) out.totalGrams = Math.round(grams.reduce(function (a, b) { return a + b; }, 0) * 10) / 10;
    }
    m = text.match(/filament_type\s*=\s*([^\n;]+(?:;[^\n]+)?)/i);
    if (m) {
      var types = m[1].split(/[;,]/).map(function (x) { return x.trim().toUpperCase(); })
        .filter(Boolean);
      out.materials = types;
      var first = types[0] || "";
      out.material = /TPU/.test(first) ? "tpu" : /ABS|ASA/.test(first) ? "abs"
        : /PETG/.test(first) ? "petg" : /PLA/.test(first) ? "pla" : null;
    }
    m = text.match(/(?:^|;)\s*layer_height\s*=\s*([\d.]+)/im);
    if (m && parseFloat(m[1]) > 0) out.layerHeightMm = parseFloat(m[1]);
    m = text.match(/total layers? (?:count|number)\s*[:=]\s*(\d+)/i);
    if (m) out.totalLayers = parseInt(m[1], 10);
    if (!out.totalLayers) {
      var markers = text.match(/^;\s*(?:LAYER_CHANGE|CHANGE_LAYER)\b/gim);
      if (markers && markers.length > 1) out.totalLayers = markers.length;
    }
    var zs = text.match(/;Z:([\d.]+)/g);
    if (zs) out.maxZMm = Math.max.apply(null, zs.map(function (z) { return parseFloat(z.slice(3)); }));
    var heads = {};
    var tre = /^T([0-3])\b/gm, tm;
    while ((tm = tre.exec(text)) !== null) heads[tm[1]] = true;
    out.toolheads = Object.keys(heads).sort().map(function (h) { return "T" + h; });
    ["totalMinutes", "totalGrams", "material", "layerHeightMm", "totalLayers"]
      .forEach(function (k) { if (out[k] !== null) out.fieldsFound++; });
    return out;
  }

  // ---- Segment cut plan: turn "reprint the missing part" into exact numbers ----
  function segmentPlan(input) {
    input = input || {};
    var totalLayers = Math.round(Number(input.totalLayers) || 0);
    var failureLayer = Math.round(Number(input.failureLayer) || 0);
    if (!failureLayer && totalLayers && Number(input.progress) > 0) {
      failureLayer = Math.round(totalLayers * clamp(Number(input.progress), 0, 100) / 100);
    }
    if (totalLayers < 2 || failureLayer < 1 || failureLayer >= totalLayers) return null;
    var lh = Number(input.layerHeightMm) > 0 ? Number(input.layerHeightMm) : null;
    return {
      cutLayer: failureLayer,
      totalLayers: totalLayers,
      remainingLayers: totalLayers - failureLayer,
      layerHeightMm: lh,
      cutHeightMm: lh ? Math.round(failureLayer * lh * 100) / 100 : null,
      steps: [
        "Measure the partial part height and compare with the cut height before slicing anything.",
        "In Snapmaker Orca, sink/cut the model at the cut height so only layers above it remain; keep the same orientation and filament-to-toolhead mapping.",
        "Add a flat joining face (pins or a shallow recess if the geometry allows); do not scale the segment.",
        "Print the segment, dry-fit, then glue/weld. Keep the joint out of the main load path on functional parts.",
        "Report the outcome (worked? final quality?) so the segment prior can be calibrated."
      ]
    };
  }

  var api = { evaluate: evaluate, checkpointPlan: checkpointPlan, sensitivity: sensitivity, FAILURE: FAILURE, MATERIAL: MATERIAL, parseGcode: parseGcode, segmentPlan: segmentPlan };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.RescueDeck = api;
})(typeof window !== "undefined" ? window : globalThis);
