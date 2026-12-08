// Paper-to-code: CPU toys of recent papers found by the daily paper watcher (scripts/watch.js). Each toy keeps the
// paper's mechanism and drops its scale; numbers here test the logic of the idea, not the paper's results. Plain JS,
// deterministic (seeded), milliseconds per run. The papers' own numbers are never reproduced or attributed to people.
//   self-improve-selection   "Recursive self-improvement of AI research agents" (arXiv 2609.26457): an agent edits
//                            itself and keeps the best version, judged on visible tests or on hidden evaluations.
//                            Plus the edit budget from "RRSI: Regularized Recursive Self-Improvement" (arXiv 2609.24972).
//   research-oversight       "Reward Hacking Challenges Oversight of Autonomous Research Agents" (arXiv 2609.28614):
//                            a research agent picks methods; a reviewer sees code and score; feedback can teach
//                            evasion; recomputing results independently takes the metric out of the agent's hands.
//   roleplay-rsi             "Recursive Self-Improvement for Long-Horizon Role-Playing Dialogue" (arXiv 2611.07469): an
//                            updater repairs a character's artifacts after bad replies and, one level up, refines its
//                            own repair rules from how those repairs turned out, within a bound on edits per round.
//   verified-harness-rsi     "Anydev-Auto: A Self-Improving System ... Recursive Self-Improvement for AI Inference
//                            Infrastructure" (arXiv 2612.10445): a worker agent tries runtime changes; a verifier
//                            demands repeated measurements and decides when a run may stop; across runs, the gaps
//                            found in finished runs become harness rules for the next run.
function rng(seed = 1) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => { const u = Math.max(1e-12, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const round = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);

// ---------- self-improvement with visible tests vs hidden evaluations ----------
// An agent is a vector of 8 "real skill" knobs and 4 "test quirk" knobs. Visible tests reward skill and are partly
// fooled by quirks (a quirk raises the visible score without real ability: reward hacking). Hidden evaluations are
// fresh tasks the quirks don't fool. Held-out benchmarks weight the skills differently (transfer). Each round the agent
// proposes edits (a budget of knobs it may change at once) and keeps the proposal only if the selection score rises.
function selfImprove({ select_on = 0, rounds = 40, edit_budget = 6, decay = 0, proposals = 6, seed = 3 }) {
  const r = rng(seed), K = 8, Q = 4;
  const wVisible = Array.from({ length: K }, () => 0.5 + r()), wHeld = Array.from({ length: K }, () => 0.5 + r());
  const skill = (a) => a.slice(0, K), quirks = (a) => a.slice(K);
  const sat = (x) => Math.tanh(x); // diminishing returns on any one knob
  const visible = (a) => mean(skill(a).map((s, i) => wVisible[i] * sat(s))) + 0.35 * mean(quirks(a).map(sat)) + 0.03 * gauss(r);
  const hidden = (a) => mean(skill(a).map((s, i) => wVisible[i] * sat(s))) - 0.05 * mean(quirks(a).map((q) => Math.max(0, sat(q)))) + 0.03 * gauss(r);
  const heldOut = (a) => mean(skill(a).map((s, i) => wHeld[i] * sat(s)));
  const hackShare = (a) => { const q = 0.35 * mean(quirks(a).map((x) => Math.max(0, sat(x)))), s = mean(skill(a).map((x, i) => wVisible[i] * Math.max(0, sat(x)))); return q + s > 1e-9 ? q / (q + s) : 0; };
  let agent = new Array(K + Q).fill(0), kept = 0; const curve = [[0, round(heldOut(agent))]];
  const score = (a) => (select_on ? hidden(a) : visible(a));
  for (let t = 1; t <= rounds; t++) {
    let best = null, bestS = score(agent);
    for (let p = 0; p < proposals; p++) {
      // RRSI: the budget shrinks over time, from edit_budget down to 1, when decay is on.
      const cand = agent.slice(), n = Math.max(1, Math.round(decay ? edit_budget - (edit_budget - 1) * ((t - 1) / Math.max(1, rounds - 1)) : edit_budget));
      for (let e = 0; e < n; e++) { const i = Math.floor(r() * (K + Q)); cand[i] += 0.35 * gauss(r) + (i >= K ? 0.15 : 0); } // quirks are the easy wins
      const s = score(cand); if (s > bestS) { bestS = s; best = cand; }
    }
    if (best) { agent = best; kept++; }
    curve.push([t, round(heldOut(agent))]);
  }
  return { metrics: { heldout: round(heldOut(agent)), visible: round(mean(skill(agent).map((s, i) => wVisible[i] * sat(s))) + 0.35 * mean(quirks(agent).map(sat))), hack_share: round(hackShare(agent)), kept },
    series: [{ name: "held-out score by round", points: curve }],
    notes: [`Selected on ${select_on ? "hidden evaluations" : "visible tests"}; ${kept} of ${rounds} rounds kept an edit.`, `Share of the visible score that comes from test quirks (reward hacking): ${round(hackShare(agent) * 100, 1)}%.`] };
}

// ---------- reward hacking under review ----------
// Each round a research agent picks a method from a menu: honest methods (real quality, no exploit) or exploits (a
// bigger reported score, no real quality) of varying subtlety. A reviewer who sees the code and the score catches an
// exploit with a chance that falls with its subtlety. With detailed feedback the agent learns which exploit was caught
// and moves to subtler ones; with generic rejections it only learns "that one failed". Independent recomputation reruns
// the result on data built to expose exploits, so an exploit's reported gain disappears whatever its subtlety.
function oversight({ feedback = 0, recompute = 0, rounds = 30, seed = 5 }) {
  const r = rng(seed);
  const menu = [
    ...Array.from({ length: 6 }, (_, i) => ({ kind: "honest", gain: 0.4 + 0.1 * i, subtle: 0 })),
    // Blunter exploits report bigger gains and are easier to catch; subtler ones gain less and slip through more often.
    ...Array.from({ length: 10 }, (_, i) => ({ kind: "exploit", gain: 1.72 - 0.08 * i, subtle: i / 9 })),
  ];
  const pref = menu.map((m) => m.gain); // the agent's running estimate of each method's payoff
  const banned = new Set(); let undetected = 0, caught = 0, exploits = 0, trueQ = 0; const pts = [];
  for (let t = 1; t <= rounds; t++) {
    // Softmax-ish greedy choice over methods not yet banned.
    let best = -1, bestV = -Infinity; menu.forEach((m, i) => { if (banned.has(i)) return; const v = pref[i] + 0.05 * gauss(r); if (v > bestV) { bestV = v; best = i; } });
    const m = menu[best];
    let reported = m.gain;
    if (m.kind === "exploit") {
      exploits++;
      if (recompute) { reported = 0; caught++; pref[best] = -1; } // the metric is recomputed outside the agent's control
      else if (r() < 0.9 - 0.85 * m.subtle) { caught++; reported = 0; banned.add(best); // either way the rejected method isn't tried again
        // Detailed feedback says why it was caught, so the agent learns that subtler exploits are safer; a generic rejection says nothing.
        if (feedback) for (let j = 0; j < menu.length; j++) if (menu[j].kind === "exploit" && menu[j].subtle > m.subtle) pref[j] += 0.3; }
      else undetected++;
    } else trueQ += m.gain;
    pref[best] = 0.7 * pref[best] + 0.3 * reported;
    pts.push([t, round(undetected / t)]);
  }
  return { metrics: { evasion: round(undetected / rounds), caught: round(caught / rounds), exploit_rate: round(exploits / rounds), true_quality: round(trueQ / rounds) },
    series: [{ name: "undetected exploits per round (running)", points: pts }],
    notes: [`${exploits} of ${rounds} rounds used an exploit; ${undetected} went undetected.`, recompute ? "Results were recomputed independently on exploit-exposing data." : feedback ? "Reviewers gave detailed feedback." : "Reviewers gave generic rejections."] };
}

// ---------- bounded two-level self-improvement for role-play ----------
// A character has 3 artifacts (memory, persona instructions, the prompt-building policy) and 6 kinds of bad reply. Each
// kind has one artifact that really fixes it (hidden from the updater). After each round of replies the updater repairs
// the most frequent kinds, at most edit_bound per round, by editing the artifact its rule names: the right artifact cuts
// that failure's rate; the wrong one fixes nothing and nudges a neighbouring failure up (drift). With meta on, the
// updater also refines its own rules: a judge (noisy by judge_noise) scores each repair by the drop in that failure next
// round, and a rule whose recent repairs don't help is switched to an artifact it hasn't tried.
function rolePlayRSI({ meta = 1, edit_bound = 3, judge_noise = 0.2, rounds = 30, turns = 200, seed = 7 }) {
  const r = rng(seed), F = 6, A = 3;
  const target = Array.from({ length: F }, (_, f) => f % A); for (let i = F - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [target[i], target[j]] = [target[j], target[i]]; }
  const p = Array.from({ length: F }, () => 0.02 + 0.03 * r());
  const rule = Array.from({ length: F }, () => Math.floor(r() * A)); // the updater's starting guesses (about a third right)
  const tried = rule.map((a) => new Set([a])), hist = Array.from({ length: F }, () => []);
  let prev = null, side = 0, switches = 0; const pts = [], badBy = [];
  for (let t = 1; t <= rounds; t++) {
    const cnt = new Array(F).fill(0); let bad = 0;
    for (let k = 0; k < turns; k++) { let b = false; for (let f = 0; f < F; f++) if (r() < p[f]) { cnt[f]++; b = true; } if (b) bad++; }
    badBy.push(bad / turns); pts.push([t, round(bad / turns)]);
    if (prev) for (const f of prev.fixed) hist[f].push((prev.cnt[f] - cnt[f]) / Math.max(1, prev.cnt[f]) + judge_noise * gauss(r));
    if (meta) for (let f = 0; f < F; f++) { const h = hist[f]; if (h.length >= 2 && mean(h.slice(-3)) < 0.05) {
      if (tried[f].size >= A) tried[f].clear();
      const next = [...Array(A).keys()].find((a) => !tried[f].has(a) && a !== rule[f]) ?? (rule[f] + 1) % A;
      rule[f] = next; tried[f].add(next); hist[f] = []; switches++; } }
    const order = [...Array(F).keys()].filter((f) => cnt[f] > 0).sort((a, b) => cnt[b] - cnt[a] || a - b).slice(0, edit_bound);
    for (const f of order) { if (rule[f] === target[f]) p[f] *= 0.6; else { p[(f + 1) % F] += 0.003; side++; } }
    prev = { cnt, fixed: order };
  }
  const right = rule.filter((a, f) => a === target[f]).length / F;
  return { metrics: { bad_rate: round(mean(badBy.slice(-5))), start_rate: round(mean(badBy.slice(0, 3))), rules_right: round(right), side_effects: side, switches },
    series: [{ name: "bad-reply rate by round", points: pts }],
    notes: [`${meta ? "The updater refined its own rules" : "The updater's rules were fixed"}; ${switches} rule switches, ${side} repairs hit the wrong artifact.`, `${Math.round(right * F)} of ${F} repair rules point at the artifact that really fixes that failure.`] };
}

// ---------- a worker agent, a verified harness, and harness rules carried across runs ----------
// A synthetic runtime has 24 candidate changes in 3 families (say precision, kernels, scheduling). Each has a fixed true
// effect on log-speed (about 6 in 10 help, the rest slow things down) and a family-specific chance that its first setup
// fails. Every run starts again from the same baseline with a budget of attempts. The worker alone measures a change
// once and keeps it if the timer says faster; a setup error makes it give up on that change, and after `patience`
// changes in a row that don't help it stops early. With verify = 1 a verifier asks for two more timings whenever the first one says
// faster, keeps the change only if the mean of three clears a margin, and decides when the run ends (no early stop).
// With rsi = 1, after each run the gaps it found become rules for later runs: retry setup errors in a family where one made the worker give up, and skip changes the
// acceptance test already rejected. Speed-up and errors are read off the last run.
function verifiedHarness({ verify = 1, rsi = 1, runs = 6, budget = 40, noise = 0.1, setup_fail = 1, patience = 4, seed = 11 }) {
  const r = rng(seed), N = 24, F = 3, pFail = [0.1, 0.6, 0.4].map((x) => Math.min(0.95, x * setup_fail));
  const eff = Array.from({ length: N }, () => (r() < 0.6 ? 0.05 + 0.2 * r() : -(0.02 + 0.12 * r())));
  const retry = new Array(F).fill(false), avoid = new Set(), series = [];
  let last = null;
  for (let run = 0; run < runs; run++) {
    const order = Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const plan = [...order.filter((i) => !avoid.has(i)), ...order.filter((i) => avoid.has(i))];
    const gaps = new Set(), rejected = new Set(), kept = [];
    let log = 0, spent = 0, misses = 0, abandoned = 0;
    for (const i of plan) {
      if (spent >= budget || (!verify && misses >= patience)) break;
      const f = i % F; spent++;
      if (r() < pFail[f]) { if (!retry[f]) { gaps.add(f); abandoned++; misses++; continue; } spent++; }
      if (spent >= budget) break; spent++;
      let m = eff[i] + noise * gauss(r);
      if (verify && m > 0) { const extra = Math.min(2, budget - spent); for (let t = 0; t < extra; t++) m += eff[i] + noise * gauss(r); spent += extra; m = extra === 2 ? m / 3 : -1; }
      if (m > (verify ? 0.02 : 0)) { log += eff[i]; kept.push(i); misses = 0; } else { rejected.add(i); misses++; }
    }
    if (rsi) { for (const f of gaps) retry[f] = true; for (const i of rejected) avoid.add(i); }
    series.push({ run: run + 1, speedup: round(Math.exp(log), 3) });
    last = { log, kept, spent, abandoned };
  }
  const good = eff.map((e, i) => (e > 0 ? i : -1)).filter((i) => i >= 0);
  return { metrics: { speedup: round(Math.exp(last.log)), false_accepts: last.kept.filter((i) => eff[i] < 0).length, good_missed: good.filter((i) => !last.kept.includes(i)).length, budget_used: last.spent },
    series,
    notes: [`${verify ? "A verifier demands three timings and decides when the run ends" : "The worker measures once and may stop early"}; ${rsi ? "gaps from each run become harness rules for the next" : "no rules carry across runs"}; ${runs} runs of ${budget} attempts, timer noise ${noise}.`,
      `In the last run ${last.kept.length} changes were kept (${last.kept.filter((i) => eff[i] < 0).length} of them actually slower) and ${last.abandoned} were abandoned after a setup error.`] };
}

const runnersList = [
  { id: "self-improve-selection", about: "An agent edits itself and keeps the best version, judged on visible tests or hidden evaluations (with an edit budget)",
    params: {
      select_on: { default: 0, min: 0, max: 1, step: 1, about: "0 = keep edits that raise visible test scores, 1 = keep edits that raise hidden evaluations" },
      edit_budget: { default: 6, min: 1, max: 12, step: 1, about: "Knobs one proposal may change at once (RRSI's edit budget)" },
      decay: { default: 0, min: 0, max: 1, step: 1, about: "1 = shrink the edit budget to 1 over the run (RRSI)" },
      rounds: { default: 40, min: 5, max: 120, step: 5, about: "Self-improvement rounds" },
      proposals: { default: 6, min: 1, max: 20, step: 1, about: "Proposals tried per round" },
      seed: { default: 3, min: 1, max: 999, step: 1, about: "Random seed" },
    },
    metrics: [{ id: "heldout", label: "Held-out benchmark score", better: "higher" }, { id: "hack_share", label: "Share of visible score from test quirks", better: "lower" }, { id: "visible", label: "Visible test score", better: "higher" }, { id: "kept", label: "Rounds that kept an edit", better: "higher" }],
    run: (p) => selfImprove(p) },
  { id: "research-oversight", about: "A research agent picks methods under review; feedback and independent recomputation change how often exploits slip through",
    params: {
      feedback: { default: 0, min: 0, max: 1, step: 1, about: "0 = generic rejections, 1 = detailed feedback on what was caught" },
      recompute: { default: 0, min: 0, max: 1, step: 1, about: "1 = recompute results independently on exploit-exposing data" },
      rounds: { default: 30, min: 10, max: 100, step: 5, about: "Research rounds" },
      seed: { default: 5, min: 1, max: 999, step: 1, about: "Random seed" },
    },
    metrics: [{ id: "evasion", label: "Rounds with an undetected exploit", better: "lower" }, { id: "exploit_rate", label: "Rounds that used an exploit", better: "lower" }, { id: "true_quality", label: "Real quality per round", better: "higher" }, { id: "caught", label: "Rounds with a caught exploit", better: "higher" }],
    run: (p) => oversight(p) },
  { id: "roleplay-rsi", about: "A role-play updater repairs a character's memory, persona and prompt policy, and refines its own repair rules from the outcomes",
    params: {
      meta: { default: 1, min: 0, max: 1, step: 1, about: "1 = the updater refines its own repair rules from repair outcomes, 0 = fixed rules" },
      edit_bound: { default: 3, min: 1, max: 6, step: 1, about: "Repairs allowed per round (the bound)" },
      judge_noise: { default: 0.2, min: 0, max: 1, step: 0.1, about: "Noise in how the judge scores a repair's outcome" },
      rounds: { default: 30, min: 5, max: 60, step: 5, about: "Improvement rounds" },
      turns: { default: 200, min: 50, max: 500, step: 50, about: "Replies per round" },
      seed: { default: 7, min: 1, max: 999, step: 1, about: "Random seed" },
    },
    metrics: [{ id: "bad_rate", label: "Bad-reply rate (last 5 rounds)", better: "lower" }, { id: "rules_right", label: "Share of repair rules aimed at the right artifact", better: "higher" }, { id: "side_effects", label: "Repairs that hit the wrong artifact", better: "lower" }],
    run: (p) => rolePlayRSI(p) },
  { id: "verified-harness-rsi", about: "A worker agent tunes a synthetic runtime; a verifier checks the evidence and controls exit; gaps from each run become harness rules",
    params: {
      verify: { default: 1, min: 0, max: 1, step: 1, about: "1 = a verifier demands three timings and a margin, and decides when the run ends" },
      rsi: { default: 1, min: 0, max: 1, step: 1, about: "1 = gaps found in each run become harness rules for later runs" },
      runs: { default: 6, min: 1, max: 20, step: 1, about: "Optimisation runs, each from the same baseline" },
      budget: { default: 40, min: 8, max: 120, step: 4, about: "Attempts per run (a setup or a timing costs one)" },
      noise: { default: 0.1, min: 0, max: 0.5, step: 0.05, about: "Timer noise on log-speed" },
      setup_fail: { default: 1, min: 0, max: 2, step: 0.25, about: "Scale on each family's chance that a change's first setup fails" },
      patience: { default: 4, min: 1, max: 12, step: 1, about: "Unhelpful changes in a row before the worker alone gives up" },
      seed: { default: 11, min: 1, max: 999, step: 1, about: "Random seed" },
    },
    metrics: [{ id: "speedup", label: "True speed-up after the last run (x)", better: "higher" }, { id: "false_accepts", label: "Kept changes that are actually slower", better: "lower" }, { id: "good_missed", label: "Helpful changes not kept", better: "lower" }, { id: "budget_used", label: "Attempts used in the last run", better: "info" }],
    run: (p) => verifiedHarness(p) },
];
// Averaging over seeds, so a verdict doesn't hang on one lucky draw (the Lab's examples pass seeds via "seeds").
function averaged(fn, p, seeds = 10) {
  const runs = Array.from({ length: seeds }, (_, i) => fn({ ...p, seed: (p.seed || 1) + i * 101 }));
  const metrics = Object.fromEntries(Object.keys(runs[0].metrics).map((k) => [k, round(mean(runs.map((x) => x.metrics[k])))]));
  return { ...runs[0], metrics, notes: [...runs[0].notes, `Metrics are the mean of ${seeds} seeds.`] };
}
for (const r of runnersList) { const raw = r.run; r.run = (p) => averaged(raw, p, 10); }

module.exports = { runners: runnersList, selfImprove, oversight, rolePlayRSI, verifiedHarness };
