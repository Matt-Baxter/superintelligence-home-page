#!/usr/bin/env node
// Predict and confirm before any model call (lib/spend.js, lib/prices.json): nothing is called without a person
// confirming the exact predicted plan, prices come only from the listed table, and calls stop at the confirmed number.
// No network: a refused call never reaches fetch, and the watcher is run on a local input file.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { execFileSync } = require("node:child_process");
const S = require("../lib/spend"), root = path.join(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? "  ✓" : "  ✗", m); };
const quiet = { log: () => {} };

(async () => {
  // ---------- prices: only what a person listed ----------
  ok(S.priceOf("ollama:gemma3:12b").in === 0 && S.priceOf("lmstudio:any").out === 0 && S.priceOf("openrouter:google/gemma-3-12b-it:free").in === 0, "local models and OpenRouter ':free' variants are listed at $0");
  ok(S.priceOf("groq:llama-3.1-8b-instant") === null && S.priceOf("openrouter:google/gemma-3-12b-it") === null && S.priceOf("openai:gpt-x") === null, "a model nobody listed has no price (not a guessed one), including the paid version of a free model");

  // ---------- plans and confirmation ----------
  const free = S.plan("test", [{ model: "ollama:gemma3:12b", calls: 8, inTokens: 900, outTokens: 800 }]);
  ok(free.usd === 0 && free.calls === 8 && /^[0-9a-f]{8}$/.test(free.code), `a plan predicts calls, tokens and dollars ($0 for a local model, code ${free.code})`);
  ok(S.plan("test", [{ model: "ollama:gemma3:12b", calls: 8, inTokens: 900, outTokens: 800 }]).code === free.code && S.plan("test", [{ model: "ollama:gemma3:12b", calls: 9, inTokens: 900, outTokens: 800 }]).code !== free.code, "the code is the same for the same plan and changes when the plan changes (one more call)");
  S.reset(); ok(S.confirm(free, { env: {}, ...quiet }) === false && !S.meter.armed, "even a $0 plan doesn't run without a confirmation: nothing runs by itself");
  S.reset(); ok(S.confirm(free, { env: { SPEND_CONFIRM: "deadbeef" }, ...quiet }) === false && !S.meter.armed, "a code for a different plan is refused");
  const unknown = S.plan("test", [{ model: "groq:llama-3.1-8b-instant", calls: 2, inTokens: 900, outTokens: 800 }]);
  S.reset(); ok(unknown.usd === null && S.confirm(unknown, { env: { SPEND_CONFIRM: unknown.code }, ...quiet }) === false, "a plan with an unpriced model is never confirmed, even with its own code");
  let printed = ""; S.reset(); S.confirm(unknown, { env: {}, log: (s) => (printed += s + "\n") });
  ok(/no listed price for groq:llama-3.1-8b-instant/.test(printed) && /lib\/prices\.json/.test(printed), "the prediction says which model has no price and where to add it");
  printed = ""; S.reset(); S.confirm(free, { env: {}, log: (s) => (printed += s + "\n") });
  ok(new RegExp(`SPEND_CONFIRM=${free.code}`).test(printed) && /8 model call/.test(printed) && /\$0\.00/.test(printed), "the prediction prints the calls, the price and the exact code to confirm it");

  // ---------- the meter ----------
  S.reset(); let refused = ""; try { S.take("ollama:gemma3:12b"); } catch (e) { refused = e.message; }
  ok(/No model calls without a confirmed price/.test(refused), "with nothing confirmed, every call is refused");
  S.reset(); const two = S.plan("test", [{ model: "ollama:gemma3:12b", calls: 2, inTokens: 100, outTokens: 100 }]);
  S.confirm(two, { env: { SPEND_CONFIRM: two.code }, ...quiet }); S.take("ollama:gemma3:12b"); S.take("ollama:gemma3:12b");
  let third = ""; try { S.take("ollama:gemma3:12b"); } catch (e) { third = e.message; }
  ok(/Stopped at the 2 call/.test(third), "calls stop at the confirmed number even if the run wants more");

  // ---------- the real provider refuses before any request ----------
  S.reset(); const P = require("../lib/providers"); const llm = P.create("ollama", { model: "gemma3:12b", base: "http://127.0.0.1:9" });
  let err = ""; const t0 = Date.now(); try { await llm.chat([{ role: "user", content: "hi" }]); } catch (e) { err = e.message; }
  ok(/confirmed price/.test(err) && Date.now() - t0 < 1000, "a provider call with no confirmed plan fails at once, before any request is sent");

  // ---------- the watcher: predicts, isn't confirmed, carries on without models ----------
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "si-spend-")); process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, "in.json");
  fs.writeFileSync(input, JSON.stringify([{ kind: "paper", title: "Sample: agents on held-out tasks (test data)", url: "https://example.org/sample-1", summary: "We evaluated 3 agent variants on 500 held-out tasks; 41.2% versus 35.0% (95% confidence interval 3.9 to 8.5, across 5 seeds). Limitations: short tasks.", authors: ["Sample Author (test data)"] }]));
  const env = { ...process.env, DATABASE_URL: "", POSTGRES_URL: "", DATA_DIR: dir, SITE_PROFILE: "extended", PANEL_MODELS: "ollama:gemma3:12b,lmstudio:google/gemma-3-12b", OLLAMA_BASE: "http://127.0.0.1:9/v1", LMSTUDIO_BASE: "http://127.0.0.1:9/v1", SPEND_CONFIRM: "" };
  const out = execFileSync(process.execPath, ["--no-warnings", "scripts/watch.js", "--from", input], { cwd: root, env, encoding: "utf8", timeout: 60000 });
  ok(/paper watch panel: predicted 8 model call\(s\), at most \$0\.00/.test(out) && /nobody confirmed this price/.test(out) && /1 new/.test(out), "the paper watch predicts its panel's calls, isn't confirmed, and still judges and stores the piece with the rules judge");
  ok(!/ECONNREFUSED|fetch failed/.test(out), "and no model was contacted");

  console.log(`\nspend unit: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
