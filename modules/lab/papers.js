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
//   dual-sae                 "Separating Interpretability and Reconstruction in Sparse Autoencoders" (arXiv 2611.25165):
//                            a standard SAE is the sparse branch; a small dense residual branch takes what isn't sparse,
//                            a decorrelation loss keeps the two apart, and the residual joins after a first stage.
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

// ---------- a sparse branch plus a dense residual branch ----------
// Inputs in 12 dimensions are a sparse sum of 10 true feature directions (each on about 1 time in 10) plus a dense
// "nuisance" signal: 2 fixed directions with Gaussian coefficients that are on in every input. A standard SAE must spend
// latents on the nuisance too, and those latents mix it into feature directions. The dual version adds a rank-r linear
// residual branch (output U V^T x, no sparsity), a decorrelation loss dec * (s . r)^2 between the two branches' outputs,
// and, with two_stage on, trains the sparse branch alone for the first stage_frac of the steps before the residual joins.
function dualSAE({ dual = 1, two_stage = 1, dec = 1, rank = 2, nuisance = 1, steps = 400, seed = 11 }) {
  const r = rng(seed), d = 12, F = 10, L = 16, R = 2, B = 16, lr = 0.02, l1 = 0.3, p_on = 0.1, stage_frac = 0.4;
  const unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
  const feats = Array.from({ length: F }, () => unit(Array.from({ length: d }, () => gauss(r))));
  // Nuisance directions: orthonormal (Gram-Schmidt), so "how much of a decoder column is nuisance" is a projection.
  const nuis = []; for (let k = 0; k < R; k++) { let v = Array.from({ length: d }, () => gauss(r)); for (const u of nuis) { const c = v.reduce((s, x, i) => s + x * u[i], 0); v = v.map((x, i) => x - c * u[i]); } nuis.push(unit(v)); }
  const sample = () => { const x = new Array(d).fill(0);
    for (const f of feats) if (r() < p_on) { const a = 0.5 + r(); for (let i = 0; i < d; i++) x[i] += a * f[i]; }
    for (const u of nuis) { const a = nuisance * gauss(r); for (let i = 0; i < d; i++) x[i] += a * u[i]; }
    return x; };
  const init = (n, s) => Float64Array.from({ length: n }, () => s * gauss(r));
  // Parameters: encoder We (L x d), be (L), decoder Wd (d x L, unit columns), bd (d), residual U (d x rank), V (d x rank).
  const P = { We: init(L * d, 0.3), be: new Float64Array(L), Wd: init(d * L, 0.3), bd: new Float64Array(d), U: init(d * rank, 0.05), V: init(d * rank, 0.05) };
  const normCols = () => { for (let j = 0; j < L; j++) { let n = 0; for (let i = 0; i < d; i++) n += P.Wd[i * L + j] ** 2; n = Math.sqrt(n) || 1; for (let i = 0; i < d; i++) P.Wd[i * L + j] /= n; } };
  normCols();
  const M = {}, S = {}; for (const k in P) { M[k] = new Float64Array(P[k].length); S[k] = new Float64Array(P[k].length); }
  const forward = (x, useRes) => {
    const pre = new Float64Array(L), z = new Float64Array(L), s = new Float64Array(d), h = new Float64Array(rank), xr = new Float64Array(d);
    for (let j = 0; j < L; j++) { let a = P.be[j]; for (let i = 0; i < d; i++) a += P.We[j * d + i] * (x[i] - P.bd[i]); pre[j] = a; z[j] = a > 0 ? a : 0; }
    for (let i = 0; i < d; i++) { let a = 0; for (let j = 0; j < L; j++) a += P.Wd[i * L + j] * z[j]; s[i] = a; }
    if (useRes) { for (let k = 0; k < rank; k++) { let a = 0; for (let i = 0; i < d; i++) a += P.V[i * rank + k] * x[i]; h[k] = a; } for (let i = 0; i < d; i++) { let a = 0; for (let k = 0; k < rank; k++) a += P.U[i * rank + k] * h[k]; xr[i] = a; } }
    return { pre, z, s, h, xr };
  };
  let t = 0;
  for (let step = 0; step < steps; step++) {
    const useRes = dual && (!two_stage || step >= steps * stage_frac);
    const G = {}; for (const k in P) G[k] = new Float64Array(P[k].length);
    for (let b = 0; b < B; b++) {
      const x = sample(), { pre, z, s, h, xr } = forward(x, useRes);
      const e = new Float64Array(d); let c = 0; for (let i = 0; i < d; i++) { e[i] = s[i] + P.bd[i] + xr[i] - x[i]; c += s[i] * xr[i]; }
      const ds = new Float64Array(d), dxr = new Float64Array(d);
      for (let i = 0; i < d; i++) { ds[i] = 2 * e[i] + (useRes ? 2 * dec * c * xr[i] : 0); dxr[i] = 2 * e[i] + 2 * dec * c * s[i]; G.bd[i] += 2 * e[i]; }
      const dpre = new Float64Array(L);
      for (let j = 0; j < L; j++) { if (pre[j] <= 0) continue; let a = l1; for (let i = 0; i < d; i++) { a += P.Wd[i * L + j] * ds[i]; G.Wd[i * L + j] += ds[i] * z[j]; } dpre[j] = a; G.be[j] += a; }
      for (let j = 0; j < L; j++) if (dpre[j]) for (let i = 0; i < d; i++) { G.We[j * d + i] += dpre[j] * (x[i] - P.bd[i]); G.bd[i] -= P.We[j * d + i] * dpre[j]; }
      if (useRes) { const dh = new Float64Array(rank);
        for (let i = 0; i < d; i++) for (let k = 0; k < rank; k++) { G.U[i * rank + k] += dxr[i] * h[k]; dh[k] += P.U[i * rank + k] * dxr[i]; }
        for (let i = 0; i < d; i++) for (let k = 0; k < rank; k++) G.V[i * rank + k] += x[i] * dh[k]; }
    }
    t++; // Adam
    for (const k in P) { if (!useRes && (k === "U" || k === "V")) continue; const p = P[k], g = G[k], m = M[k], v = S[k];
      for (let i = 0; i < p.length; i++) { const gi = g[i] / B; m[i] = 0.9 * m[i] + 0.1 * gi; v[i] = 0.999 * v[i] + 0.001 * gi * gi; p[i] -= lr * (m[i] / (1 - 0.9 ** t)) / (Math.sqrt(v[i] / (1 - 0.999 ** t)) + 1e-8); } }
    normCols();
  }
  // Evaluation on fresh inputs from the same generator.
  const col = (j) => Array.from({ length: d }, (_, i) => P.Wd[i * L + j]);
  const fire = new Array(L).fill(0); let err = 0, tot = 0; const mu = new Array(d).fill(0), xs = [];
  for (let n = 0; n < 400; n++) { const x = sample(); xs.push(x); for (let i = 0; i < d; i++) mu[i] += x[i] / 400; }
  for (const x of xs) { const { z, s, xr } = forward(x, !!dual); for (let j = 0; j < L; j++) if (z[j] > 0) fire[j]++; for (let i = 0; i < d; i++) { err += (s[i] + P.bd[i] + xr[i] - x[i]) ** 2; tot += (x[i] - mu[i]) ** 2; } }
  const alive = [...Array(L).keys()].filter((j) => fire[j] > 0);
  const cosTo = (v, j) => Math.abs(v.reduce((a, x, i) => a + x * P.Wd[i * L + j], 0));
  const best = feats.map((f) => Math.max(0, ...alive.map((j) => cosTo(f, j))));
  const nuisShare = alive.map((j) => { const c = col(j); return nuis.reduce((a, u) => a + u.reduce((s, x, i) => s + x * c[i], 0) ** 2, 0); });
  const clean = alive.filter((j) => feats.some((f) => cosTo(f, j) > 0.9)).length;
  const recovered = best.filter((c) => c > 0.9).length;
  return { metrics: { recovered, clean_share: round(alive.length ? clean / alive.length : 0), fve: round(1 - err / tot), nuisance_in_latents: round(mean(nuisShare)), alive: alive.length },
    series: [],
    notes: [`${dual ? `Dual: a rank-${rank} residual branch${two_stage ? " joined after the first stage" : " trained from the start"}, decorrelation weight ${dec}` : "Standard SAE: one sparse code does all the reconstruction"}; ${recovered} of ${F} true features recovered (cosine > 0.9).`,
      `${alive.length} of ${L} latents fire; on average ${round(mean(nuisShare) * 100, 1)}% of a latent's direction lies in the nuisance plane.`] };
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
  { id: "dual-sae", about: "A sparse autoencoder with an added dense residual branch that takes what isn't sparse, so latents stay on the true features",
    params: {
      dual: { default: 1, min: 0, max: 1, step: 1, about: "1 = add the residual branch (DualSAE), 0 = a standard SAE alone" },
      two_stage: { default: 1, min: 0, max: 1, step: 1, about: "1 = train the sparse branch alone first, then add the residual; 0 = both from the start" },
      dec: { default: 1, min: 0, max: 5, step: 0.5, about: "Weight of the decorrelation loss between the two branches' outputs" },
      rank: { default: 2, min: 1, max: 4, step: 1, about: "Rank of the residual branch" },
      nuisance: { default: 1, min: 0, max: 2, step: 0.25, about: "Size of the dense, non-feature signal in every input" },
      steps: { default: 400, min: 100, max: 1500, step: 100, about: "Training steps (batches of 16)" },
      seed: { default: 11, min: 1, max: 999, step: 1, about: "Random seed" },
    },
    metrics: [{ id: "recovered", label: "True features recovered (cosine > 0.9)", better: "higher" }, { id: "clean_share", label: "Share of firing latents that match one true feature", better: "higher" }, { id: "fve", label: "Variance explained", better: "higher" }, { id: "nuisance_in_latents", label: "Share of a latent's direction in the nuisance plane", better: "lower" }],
    run: (p) => dualSAE(p) },
];
// Averaging over seeds, so a verdict doesn't hang on one lucky draw (the Lab's examples pass seeds via "seeds").
function averaged(fn, p, seeds = 10) {
  const runs = Array.from({ length: seeds }, (_, i) => fn({ ...p, seed: (p.seed || 1) + i * 101 }));
  const metrics = Object.fromEntries(Object.keys(runs[0].metrics).map((k) => [k, round(mean(runs.map((x) => x.metrics[k])))]));
  return { ...runs[0], metrics, notes: [...runs[0].notes, `Metrics are the mean of ${seeds} seeds.`] };
}
for (const r of runnersList) { const raw = r.run; r.run = (p) => averaged(raw, p, 10); }

module.exports = { runners: runnersList, selfImprove, oversight, rolePlayRSI, dualSAE };
