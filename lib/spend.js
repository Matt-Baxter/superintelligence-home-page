// Predict and confirm before any model is called (all versions; background workers only).
// Nothing here runs by itself. A script that wants to call models first builds a plan (which models, how many calls,
// how many tokens at most), prints the predicted price, and calls models only if a person confirmed that exact plan by
// passing its code in SPEND_CONFIRM. Prices come only from lib/prices.json: a model with no listed price is never
// called. Once confirmed, every call through lib/providers.js is counted, and calls stop at the confirmed number even
// if the run would want more. Without a confirmation the script keeps going without models (the rules judge stands).
//   const S = require("./spend");
//   const plan = S.plan("paper watch", [{ model: "groq:llama-3.1-8b-instant", calls: 40, inTokens: 900, outTokens: 800 }]);
//   if (S.confirm(plan)) { ...call models... }        // prints the prediction either way
const crypto = require("crypto");
const PRICES = require("./prices.json").prices;

const glob = (pattern, s) => new RegExp(`^${pattern.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`).test(s);
// The listed price of one model ("provider:model"), or null when nobody has listed it.
function priceOf(model) {
  const p = PRICES.find((x) => glob(x.match, model));
  return p ? { in: Number(p.in), out: Number(p.out), why: p.why || "" } : null;
}

// A plan: each line is a model with how many calls it will make and the most tokens each call can use.
function plan(label, lines) {
  const rows = (lines || []).filter((l) => l && l.model && l.calls > 0).map((l) => {
    const price = priceOf(l.model), inTok = Math.ceil(l.calls * l.inTokens), outTok = Math.ceil(l.calls * l.outTokens);
    const usd = price ? (inTok * price.in + outTok * price.out) / 1e6 : null;
    return { model: l.model, calls: l.calls, inTokens: inTok, outTokens: outTok, usd, priced: !!price, why: price ? price.why : "no price listed in lib/prices.json" };
  });
  const unknown = rows.filter((r) => !r.priced).map((r) => r.model);
  const usd = unknown.length ? null : rows.reduce((a, r) => a + r.usd, 0);
  const calls = rows.reduce((a, r) => a + r.calls, 0);
  const code = crypto.createHash("sha1").update(JSON.stringify({ label, rows: rows.map(({ model, calls, inTokens, outTokens }) => [model, calls, inTokens, outTokens]) })).digest("hex").slice(0, 8);
  return { label, rows, calls, usd, unknown, code };
}

const money = (x) => (x == null ? "unknown" : x === 0 ? "$0.00" : x < 0.01 ? "under $0.01" : `$${x.toFixed(2)}`);
function describe(p) {
  const lines = [`${p.label}: predicted ${p.calls} model call(s), at most ${money(p.usd)}`];
  for (const r of p.rows) lines.push(`  ${r.model}: ${r.calls} calls, up to ${r.inTokens.toLocaleString("en")} tokens in and ${r.outTokens.toLocaleString("en")} out, ${money(r.usd)} (${r.why})`);
  if (p.unknown.length) lines.push(`  Not run: no listed price for ${p.unknown.join(", ")}. Add it to lib/prices.json from the provider's price page first.`);
  else if (p.calls) lines.push(`  To run these calls, confirm this exact plan: SPEND_CONFIRM=${p.code}`);
  return lines.join("\n");
}

// The meter every provider call goes through (lib/providers.js). Empty until a plan is confirmed.
const meter = { armed: false, left: 0, label: "", code: "", used: 0 };
function confirm(p, { env = process.env, log = console.log } = {}) {
  log(describe(p));
  if (!p.calls) return false;
  if (p.unknown.length) return false;
  const given = String(env.SPEND_CONFIRM || "").trim();
  if (!given) { log("  Not run: nobody confirmed this price. The run continues without models."); return false; }
  if (given !== p.code) { log(`  Not run: SPEND_CONFIRM=${given} was for a different plan (this one is ${p.code}; the work found today may have changed). The run continues without models.`); return false; }
  Object.assign(meter, { armed: true, left: p.calls, label: p.label, code: p.code, used: 0 });
  log(`  Confirmed (${p.code}): at most ${p.calls} calls.`);
  return true;
}
// Called by lib/providers.js before every request.
function take(model) {
  if (!meter.armed) throw new Error(`No model calls without a confirmed price: ${model} was not called. Run the script once to see its predicted price, then again with SPEND_CONFIRM set to the code it prints.`);
  if (meter.left <= 0) throw new Error(`Stopped at the ${meter.used} call(s) confirmed for "${meter.label}" (${meter.code}); ${model} was not called.`);
  meter.left--; meter.used++;
}
const reset = () => Object.assign(meter, { armed: false, left: 0, label: "", code: "", used: 0 });
// Rough token count for a prompt: about 4 characters a token, rounded up, plus room for the instructions.
const tokens = (chars, overhead = 400) => Math.ceil(Number(chars || 0) / 4) + overhead;

module.exports = { priceOf, plan, describe, confirm, take, reset, tokens, meter, money };
