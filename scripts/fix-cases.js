#!/usr/bin/env node
// Export bench/fix-cases.json (errors found and fixed, one case each) as training or few-shot data.
//   node scripts/fix-cases.js            JSONL, one example per line: { id, kind, req, input, output, guard }
//   node scripts/fix-cases.js --lessons  the lessons as a plain checklist, grouped by kind
//   node scripts/fix-cases.js --kind code|test|process   only that kind (works with either output)
// Free and local: it reads one file and prints; no model calls.
const data = require("../bench/fix-cases.json");
const args = process.argv.slice(2), kind = args.includes("--kind") ? args[args.indexOf("--kind") + 1] : null;
if (kind && !data.kinds[kind]) { console.error(`--kind is one of: ${Object.keys(data.kinds).join(", ")}`); process.exit(2); }
const cases = data.cases.filter((c) => !kind || c.kind === kind);
if (args.includes("--lessons")) {
  for (const k of Object.keys(data.kinds)) {
    const ks = cases.filter((c) => c.kind === k); if (!ks.length) continue;
    console.log(`\n${k[0].toUpperCase() + k.slice(1)} (${data.kinds[k]})`);
    for (const c of ks) console.log(`- ${c.lesson} (${c.id}, ${c.req})`);
  }
} else {
  for (const c of cases) console.log(JSON.stringify({
    id: c.id, kind: c.kind, req: c.req,
    input: `Area: ${c.area}\nWhat went wrong: ${c.symptom}`,
    output: `Why: ${c.cause}\nFix: ${c.fix}\nLesson: ${c.lesson}`,
    guard: `${c.guard.file}: ${c.guard.check}`,
  }));
}
