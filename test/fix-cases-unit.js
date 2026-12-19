// Replays bench/fix-cases.json: every error found and fixed on John's combined branch, one case each.
// For each case: the guard check it names must still exist in its file, and a case with a replay must still
// behave the fixed way. Synthetic test data only; no network, no database.
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const R = require("../modules/review/review.js"), P = require("../modules/review/report.js");
const SAMPLES = require("../modules/review/samples.json").samples;
const data = require("../bench/fix-cases.json");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ " + m); } };
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const sample = (id) => SAMPLES.find((s) => s.id === id);
const rigor = (text) => R.review({ kind: "paper", title: "Sample (test data)", text }).judges.find((j) => j.id === "rigor");

// Pull one `const name = ...;` arrow function out of a page or module and run it with stubs.
function inlineFn(file, name, stubs = {}) {
  const src = read(file), i = src.indexOf(`const ${name} = `);
  if (i < 0) throw new Error(`no const ${name} in ${file}`);
  let depth = 0, j = i, quote = null;
  for (; j < src.length; j++) {
    const ch = src[j];
    if (quote) { if (ch === "\\") j++; else if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    else if (ch === ";" && depth === 0) break;
  }
  const ctx = Object.fromEntries(Object.entries(stubs).map(([k, v]) => [k, v === "identity" ? (x) => String(x) : v]));
  return vm.runInNewContext(`${src.slice(i, j)}; ${name}`, ctx);
}

const REPLAY = {
  "report.quote"(r) {
    const s = sample(r.sample), doc = r.stored ? { title: s.title, url: s.url, excerpt: s.text } : s;
    const q = P.fieldsFor(R.review(s), doc).find((f) => f.id === r.field)?.quote || "";
    return r.equals ? q === r.equals : q.endsWith(r.endsWith);
  },
  "report.ids"(r) {
    const re = new RegExp(r.pattern);
    return SAMPLES.every((s) => P.fieldsFor(R.review(s), s).every((f) => re.test(f.id) && !f.id.includes(r.forbid)));
  },
  "inline-fn"(r) {
    const out = String(inlineFn(r.file, r.name, r.stubs)(...r.args));
    return r.equals != null ? out === r.equals : out.includes(r.contains);
  },
  "review.guard": (r) => r.cases.every((c) => R.review({ kind: "paper", title: "Sample (test data)", text: c.text }).guards.find((g) => g.id === r.guard).fired === c.fired),
  "review.noise": (r) => r.cases.every((c) => !!R.review({ kind: "paper", title: "Sample (test data)", text: c.text }).noise === c.capped),
  "review.check": (r) => r.cases.every((c) => rigor(c.text).why.some((w) => w.factor.startsWith(r.label)) === c.met),
  "review.points": (r) => r.cases.every((c) => rigor(c.text).why.find((w) => w.factor.startsWith(r.label))?.points === c.points),
  "file.contains": (r) => read(r.file).includes(r.text),
  // The committed copy, not the working one: preflight rebuilds some files (the default jr.js) before this runs.
  "committed.contains"(r) {
    let text; try { text = require("child_process").execFileSync("git", ["show", `HEAD:${r.file}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }); } catch (e) { text = read(r.file); }
    return text.includes(r.text);
  },
  syntax(r) { try { new vm.Script(read(r.file), { filename: r.file }); return true; } catch (e) { return false; } },
  "module.loads"(r) { try { require(path.join(ROOT, r.file)); return true; } catch (e) { return false; } },
};

console.log(`Fix cases (${data.cases.length}, synthetic test data)`);
const ids = data.cases.map((c) => c.id);
ok(new Set(ids).size === ids.length && ids.every((id) => /^[a-z0-9-]+$/.test(id)), "case ids are unique slugs");
const FIELDS = ["id", "req", "area", "kind", "symptom", "cause", "fix", "lesson", "guard"];
ok(data.cases.every((c) => FIELDS.every((f) => c[f]) && data.kinds[c.kind] && /^REQ-\d{3}$/.test(c.req)), "every case has a REQ, a kind, what went wrong, why, the fix, the lesson and a guard");
ok(!/\b(claude|anthropic|gpt|openai|gemini|ai-generated)\b/i.test(JSON.stringify(data)), "no case names an assistant, model or vendor");
const trace = read("docs/SPEC_TRACE.md");
ok(data.cases.every((c) => trace.includes(`| ${c.req} |`)), "every case's REQ is in docs/SPEC_TRACE.md");

for (const c of data.cases) {
  const own = c.guard.file === "test/fix-cases-unit.js";
  if (!own) ok(read(c.guard.file).includes(c.guard.check), `${c.id}: its guard is still in ${c.guard.file}`);
  if (c.replay) {
    let good = false; try { good = REPLAY[c.replay.type](c.replay); } catch (e) { console.log("    " + e.message); }
    ok(good, `replay: ${c.id} (${c.replay.type})`);
  } else if (own) ok(false, `${c.id}: names this file as its guard but has no replay`);
}

console.log(`\nfix cases unit: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
