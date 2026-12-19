// The fine-grained report of one review (REQ-027, REQ-029): every finding the judge made, one field each, with where it
// came from. A field is either taken from the piece's own words ("input": the sentence it rests on), worked out by a
// published rule ("looked": the rule or table it was looked up in, and what that returned), or not found ("missing").
// Built from the stored review result only; nothing is judged again and no model is called.
//   fieldsFor(review, doc) -> [{ id, group, label, type, value, kind, quote?, from?: {source, call?, record?}, points? }]
//   lessonFor(reason, field, source) -> the lesson a failure case teaches (the same list the page shows)
const REASONS = require("./reasons.json");
const { CRITERIA } = require("./review");
// Stable ids for the published checks ("numbers", "held-out"…), so a failure case keeps pointing at the same check
// if its wording changes; checks of the survey and reporting rubrics have no id and use their label.
const CHECK_ID = Object.fromEntries(CRITERIA.rigor.checks.map((c) => [c.label, c.id]));
const RUBRIC = { survey: "Survey coverage rule (CRITERIA.survey)", reporting: "Reporting rule for articles (CRITERIA.reporting)" };

const cut = (s, n = 200) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
// A rule keeps only the start of a sentence; show the whole sentence from the piece when it is there,
// otherwise end the clipped text on a word with an ellipsis, so a quote never stops mid-word.
const whole = (frag, text, n = 320) => {
  const f = cut(frag, n); if (!f) return f;
  if (/[.!?]["')\]]?$/.test(f)) return f;
  const t = cut(text, 1e6), i = f.length >= 20 ? t.indexOf(f) : -1;
  if (i >= 0) { const end = t.slice(i + f.length).search(/[.!?](\s|$)/); const s = end >= 0 ? t.slice(i, i + f.length + end + 1) : t.slice(i); if (s.length <= n) return s; }
  if (i < 0 && !/\w$/.test(f)) return f;
  const w = f.replace(/\s+\S*$/, ""); return (w || f) + "…";
};

function fieldsFor(review, doc) {
  review = review && typeof review === "object" ? review : {}; doc = doc && typeof doc === "object" ? doc : {};
  const out = [];
  const add = (f) => out.push({ ...f, id: f.id.toLowerCase().replace(/[^a-z0-9:-]+/g, "-").replace(/-+$/, "").replace(/-+:/g, ":") });
  const judge = (id) => (review.judges || []).find((j) => j.id === id) || { why: [] };

  // 1. Rigor checks: met (with the sentence that shows it) or missing.
  const rigor = judge("rigor");
  // A met check rests on a sentence of the piece, except a survey's coverage checks, which a rule counts across it.
  const rubricRule = RUBRIC[review.rubric];
  for (const w of rigor.why || []) {
    const sentence = w.detail === "survey coverage" ? cut(w.detail) : whole(w.detail, doc.text || doc.excerpt), fromText = !!sentence && sentence !== "survey coverage";
    add({ id: `check:${CHECK_ID[w.factor] || w.factor}`, group: "Checks", label: w.factor, type: `check · +${w.points}`, value: `Met, +${w.points}`, points: w.points,
      ...(fromText ? { kind: "input", quote: sentence, ...(rubricRule ? { from: { source: rubricRule, record: `+${w.points}` } } : {}) }
        : { kind: "looked", from: { source: rubricRule || "Rigor checks (CRITERIA.rigor)", record: `met across the piece, +${w.points}` } }) });
  }
  for (const m of rigor.missing || []) add({ id: `check:${CHECK_ID[m] || m}`, group: "Checks", label: m, type: "check · 0", value: "Not shown", kind: "missing", points: 0 });

  // 2. Claims: each claim sentence and how well it is backed.
  (review.claims || []).forEach((c, i) => add({ id: `claim:${i + 1}`, group: "Claims", label: `Claim ${i + 1}`, type: `claim · ${c.level}`,
    value: c.level === "backed" ? "Backed in its own sentence" : c.level === "partly backed" ? "Partly backed by a neighbour" : "Nothing backs it",
    kind: "input", quote: whole(c.sentence, doc.text || doc.excerpt), from: c.support && c.support.length ? { source: "Evidence beside it", record: c.support.join(", ") } : undefined }));

  // 3. Hype: unbacked claims and hype words, each as found.
  const hype = judge("hype");
  for (const w of hype.why || []) {
    if (w.factor === "Hype words") add({ id: "hype:words", group: "Hype", label: "Hype words", type: `hype · ${w.points} found`, value: w.detail ? w.detail : "None", kind: w.detail ? "input" : "missing", quote: w.detail || undefined });
    else add({ id: `hype:${w.factor}`, group: "Hype", label: w.factor, type: "hype", value: String(w.detail || w.points), kind: "looked", from: { source: "Hype rule", call: "60 × unbacked share + 10 per hype word (40 at most)", record: `hype ${hype.score ?? "?"} / 100` } });
  }

  // 4. Source: the outlet's grade, looked up in the published outlet table.
  const src = review.source;
  if (src) {
    add({ id: "source:grade", group: "Source", label: "Source grade", type: `grade · ${src.kind || "?"}`, value: src.grade || "?", kind: "looked",
      from: { source: "Outlet table (CRITERIA.source)", call: `grade(${cut(doc.url || src.outlet?.id || "", 80)})`, record: `${src.outlet?.label || "unknown outlet"} → ${src.grade}` } });
    (src.why || []).forEach((w, i) => add({ id: `source:why:${i}`, group: "Source", label: `Grade step ${i + 1}`, type: "grade rule", value: cut(w, 120), kind: "looked", from: { source: "Outlet table (CRITERIA.source)", record: cut(w, 160) } }));
  }

  // 5. Score: significance factors, what the guards removed, the cap, credibility and the verdict rule.
  for (const w of judge("significance").why || []) add({ id: `sig:${w.factor}`, group: "Score", label: w.factor, type: `significance · +${w.points}`, value: cut(w.detail, 120) || String(w.points), kind: "looked", from: { source: "Significance rules (lib/analysis.js)", record: `+${w.points}` }, points: w.points });
  const g = review.guarded || {};
  for (const r of g.removed || []) add({ id: `removed:${r.factor}`, group: "Score", label: `Removed: ${r.factor}`, type: `guard · −${r.points}`, value: cut(r.detail, 120), kind: "looked", from: { source: "Guards", record: `−${r.points}` } });
  if (g.cap != null) add({ id: "score:cap", group: "Score", label: "Score cap", type: "rule", value: `${review.score} (cap ${g.cap})`, kind: "looked", from: { source: "Score rule", call: cut(g.scoreRule, 160), record: `base ${g.base}, cap ${g.cap} → ${review.score}` } });
  if (review.credibility != null) add({ id: "score:credibility", group: "Score", label: "Credibility", type: "rule", value: String(review.credibility), kind: "looked",
    from: { source: "Credibility rule", call: "½ rigor + ½ (100 − hype), capped when the text addresses its reviewer or is withdrawn", record: `rigor ${rigor.score ?? "?"}, hype ${hype.score ?? "?"} → ${review.credibility}` } });
  if (review.verdict) add({ id: "score:verdict", group: "Score", label: "Verdict", type: "rule", value: review.verdict, kind: "looked", from: { source: "Verdict table (CRITERIA.verdicts)", call: cut(review.verdictRule, 160), record: review.verdict } });

  // 6. Guards that fired, and why the piece went to a person.
  for (const x of (review.guards || []).filter((x) => x.fired)) add({ id: `guard:${x.id}`, group: "Guards", label: x.label, type: "guard", value: "Fired", kind: "looked", from: { source: "Guards", record: cut(x.detail, 200) } });
  (review.reasons || []).forEach((r, i) => add({ id: `person:${i}`, group: "Guards", label: "Sent to a person", type: "escalation", value: cut(r, 120), kind: "looked", from: { source: "Escalation rule (CRITERIA.person)", record: cut(r, 200) } }));

  // 7. Forecasts: each dated sentence and when it falls due.
  (review.forecasts || []).forEach((f, i) => add({ id: `forecast:${i + 1}`, group: "Forecasts", label: `Forecast ${i + 1}`, type: `forecast · due ${f.due}`, value: `Due ${f.due}${f.probability != null ? `, ${Math.round(f.probability * 100)}% stated` : ""}`, kind: "input", quote: cut(f.sentence) }));

  // Ids stay unique even when two checks share a label.
  const seen = new Map();
  for (const f of out) { const n = seen.get(f.id) || 0; seen.set(f.id, n + 1); if (n) f.id = `${f.id}-${n + 1}`; }
  return out;
}

function lessonFor(reason, field, source) {
  const r = REASONS.find((x) => x.label === reason) || REASONS[0];
  return r.lesson.replace(/\{field\}/g, field).replace(/\{source\}/g, source || "the piece");
}

module.exports = { fieldsFor, lessonFor, REASONS };
