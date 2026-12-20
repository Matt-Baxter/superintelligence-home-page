// "review-findings": the Review desk's checks as a swarm of agents over the latest reviews, with what each one found,
// as a json-render view (served by the generative-ui module at /m/view?name=review-findings). Every number comes from
// stored reviews; nothing is invented. Each guard ran over every review, so its row shows all of them checked.
const LATEST = 50;

// Which check found what, and how serious it is: text written to steer the judge or a withdrawn paper can't be relied
// on (critical); gaming or a piece sent to a person needs someone (warning); the rest is worth knowing (note).
const AGENTS = [
  { id: "prompt-injection", name: "Injection guard", step: "Looks for text addressed to the judge", severity: "critical" },
  { id: "withdrawn", name: "Withdrawal check", step: "Looks for withdrawal or retraction notices", severity: "critical" },
  { id: "gaming", name: "Gaming guards", step: "Keyword lists and checklist sentences", severity: "warning" },
  { id: "person", name: "Escalation", step: "Decides what a person should look at", severity: "warning" },
  { id: "unbacked-frontier", name: "Frontier-claim guard", step: "Frontier claims with no evidence beside them", severity: "note" },
  { id: "name-dropping", name: "Name guard", step: "Watched names outside the author list", severity: "note" },
];

// Reviews are stored with ISO times; older rows may have "2026-12-10 16:20:00" (UTC), and Postgres may hand back a Date.
const iso = (t) => {
  if (t instanceof Date) return t.toISOString();
  const s = String(t || "");
  return /^\d{4}-\d{2}-\d{2} \d/.test(s) ? `${s.replace(" ", "T")}Z` : s || undefined;
};
const parse = (s) => { try { return JSON.parse(s || "{}"); } catch { return {}; } };

function findingsFor(doc, review) {
  const fired = new Set((review.guards || []).filter((g) => g.fired).map((g) => g.id));
  const base = { title: String(doc.title || "Untitled").slice(0, 200), at: iso(doc.created_at), href: `/m/review#/doc/${doc.id}`, location: `${doc.kind}, ${doc.verdict}`.slice(0, 120) };
  const out = [];
  const add = (agentId) => out.push({ ...base, id: `${agentId}:${doc.id}`, agentId, severity: AGENTS.find((a) => a.id === agentId).severity });
  if (fired.has("prompt-injection")) add("prompt-injection");
  if (review.withdrawn) add("withdrawn");
  if (fired.has("keyword-stuffing") || fired.has("rigor-words")) add("gaming");
  // Escalation counts only what no other check already explains, so one review isn't counted twice in the totals.
  if (doc.needs_person && !out.length) add("person");
  if (fired.has("unbacked-frontier")) add("unbacked-frontier");
  if (fired.has("name-dropping")) add("name-dropping");
  return out;
}

async function build({ db }) {
  const docs = await db.all(`SELECT id, kind, title, verdict, needs_person, result, created_at FROM review_docs ORDER BY id DESC LIMIT ${LATEST}`);
  const findings = docs.flatMap((d) => findingsFor(d, parse(d.result))).slice(0, 200);
  const n = docs.length;
  const els = {}; let k = 0;
  const el = (type, props = {}, children = []) => { const id = `${type.toLowerCase()}-${++k}`; els[id] = { type, props, children }; return id; };
  const root = el("Stack", { gap: "md" }, [
    el("Text", { text: n ? `What the Review desk's checks found in the latest ${n} ${n === 1 ? "review" : "reviews"}. Click a check to see only its findings; click a finding to open the review.` : "No reviews yet. Paste a paper or article on the Review page and its checks show up here.", tone: "muted" }),
    el("AgentFindings", {
      title: "Review desk checks",
      rows: 6,
      agents: AGENTS.map(({ id, name, step }) => ({ id, name, step, done: n, total: n, status: n ? "done" : "running" })),
      findings,
    }),
  ]);
  return { root, elements: els };
}

module.exports = { build, findingsFor, AGENTS };
