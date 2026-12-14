/* U1 RescueDeck — worked failure case library.
 * Every case is a stated scenario run through the same public engine;
 * none of these are measured hardware results. They exist so reviewers
 * and owners can sanity-check the model's behaviour across the failure
 * space, and so real backtest reports have a template to match against. */
(function (global) {
  "use strict";
  var CASES = [
    { name: "Overnight power cut, bed cooled", note: "The headline case: long multicolour print, clean resume window missed.",
      input: { failureType: "power", progress: 68, totalMinutes: 540, totalGrams: 214, partType: "decorative", pauseHours: 3, bedCooled: true, separable: true } },
    { name: "Spool ran out at 97%, bed warm", note: "Clean pause, nearly done — built-in recovery should win.",
      input: { failureType: "runout", progress: 97, totalMinutes: 390, totalGrams: 160, partType: "decorative", pauseHours: 0.2, separable: true } },
    { name: "Clogged toolhead, functional bracket", note: "Load-bearing part + weak restart layer + deadline.",
      input: { failureType: "clog", progress: 45, totalMinutes: 240, totalGrams: 96, partType: "functional", pauseHours: 0.5, deadlineHours: 5, separable: false } },
    { name: "Spaghetti at 30%, part detached", note: "Nothing to resume onto; sunk cost must not win.",
      input: { failureType: "spaghetti", progress: 30, totalMinutes: 660, totalGrams: 260, partType: "decorative", pauseHours: 1, bedCooled: true, partMoved: true, separable: true } },
    { name: "Layer shift at 82%, gift deadline tomorrow", note: "Late shift on a display piece; segment join vs restart under time pressure.",
      input: { failureType: "layershift", progress: 82, totalMinutes: 480, totalGrams: 190, partType: "decorative", pauseHours: 0.5, deadlineHours: 10, separable: true } },
    { name: "Adhesion failure at 18%", note: "Early failure — restarting is cheap, salvage is worthless.",
      input: { failureType: "adhesion", progress: 18, totalMinutes: 420, totalGrams: 150, partType: "decorative", pauseHours: 0.3, partMoved: true, separable: true } },
    { name: "Power cut at 90%, assembly part", note: "Glue/pin joint is designed-in, so segment reprint is strong.",
      input: { failureType: "power", progress: 90, totalMinutes: 600, totalGrams: 240, partType: "assembly", pauseHours: 6, bedCooled: true, separable: true } },
    { name: "Runout at 55%, no spare spool until morning", note: "Long pause cools the bed; resume prior decays.",
      input: { failureType: "runout", progress: 55, totalMinutes: 510, totalGrams: 205, partType: "decorative", pauseHours: 8, bedCooled: true, separable: true } },
    { name: "Clog at 75%, decorative, bed warm", note: "Clear the clog first; resume is plausible if extrusion tests clean.",
      input: { failureType: "clog", progress: 75, totalMinutes: 360, totalGrams: 140, partType: "decorative", pauseHours: 0.4, separable: true } },
    { name: "Part shifted at 60%, functional", note: "Moved + load-bearing: resume is both unlikely and unsafe-quality.",
      input: { failureType: "layershift", progress: 60, totalMinutes: 300, totalGrams: 120, partType: "functional", pauseHours: 1, partMoved: true, separable: false } },
    { name: "Spaghetti at 88%, display model", note: "Very late failure; salvage-as-draft competes with segment reprint.",
      input: { failureType: "spaghetti", progress: 88, totalMinutes: 720, totalGrams: 300, partType: "decorative", pauseHours: 0.5, partMoved: true, separable: true } },
    { name: "Adhesion failure at 45%, assembly", note: "Mid-print detachment on a part designed to be joined.",
      input: { failureType: "adhesion", progress: 45, totalMinutes: 450, totalGrams: 175, partType: "assembly", pauseHours: 0.5, partMoved: true, separable: true } }
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = CASES;
  global.RescueDeckCases = CASES;
})(typeof window !== "undefined" ? window : globalThis);
