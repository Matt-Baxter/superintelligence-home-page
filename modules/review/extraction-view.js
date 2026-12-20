// "review-extraction": the Review desk's fine-grained reports as an ExtractionReview, at /m/view?name=review-extraction.
// The latest saved reviews are the documents; every finding is a field with where it came from (report.js); people's
// failure cases sit below. Built from stored reviews only: nothing is judged again here.
const P = require("./report");
const LATEST = 8;
const parse = (s) => { try { return JSON.parse(s || "{}"); } catch { return {}; } };

async function build({ db }) {
  const rows = await db.all(`SELECT * FROM review_docs ORDER BY id DESC LIMIT ${LATEST}`);
  const seen = Object.fromEntries((await db.all("SELECT field, reason, COUNT(DISTINCT COALESCE(created_by, -id)) AS n FROM review_cases GROUP BY field, reason")).map((r) => [`${r.field}|${r.reason}`, Number(r.n)]));
  const cases = (await db.all("SELECT * FROM review_cases ORDER BY id DESC LIMIT 40")).map((c) => ({ id: c.id, field: String(c.label).slice(0, 160), source: c.source ? String(c.source).slice(0, 160) : undefined,
    wrong: String(c.wrong || "").slice(0, 240), right: c.fixed ? String(c.fixed).slice(0, 240) : undefined, reason: String(c.reason).slice(0, 60), lesson: String(c.lesson).slice(0, 300), seen: seen[`${c.field}|${c.reason}`] || 1 }));
  // A tab or "from the text of" name: up to 40 characters, ending on a whole word.
  const shortTitle = (t) => { t = String(t || "Untitled").replace(/\s+/g, " ").trim(); return t.length <= 40 ? t : t.slice(0, 39).replace(/\s+\S*$/, "") + "…"; };
  const docs = rows.map((r) => {
    const review = parse(r.result), src = review.source;
    return {
      id: String(r.id), title: String(r.title || "Untitled").slice(0, 300), short: shortTitle(r.title),
      meta: `${r.kind}, ${r.verdict}, credibility ${r.credibility}${src ? `, source ${src.grade} (${String(src.outlet?.label || "").slice(0, 60)})` : ""}`.slice(0, 160),
      text: String(r.excerpt || "").slice(0, 2000), href: `/m/review#/doc/${r.id}`,
      fields: P.fieldsFor(review, r).slice(0, 120).map((f) => ({ ...f, id: f.id.slice(0, 140), group: f.group.slice(0, 40), label: f.label.slice(0, 160), type: f.type ? f.type.slice(0, 80) : undefined, value: String(f.value).slice(0, 240), quote: f.quote ? f.quote.slice(0, 400) : undefined,
        from: f.from ? { source: f.from.source.slice(0, 120), call: f.from.call ? f.from.call.slice(0, 240) : undefined, record: f.from.record ? String(f.from.record).slice(0, 240) : undefined } : undefined })),
    };
  });
  const els = {}; let k = 0;
  const el = (type, props = {}, children = []) => { const id = `${type.toLowerCase()}-${++k}`; els[id] = { type, props, children }; return id; };
  const root = el("Stack", { gap: "md" }, [
    el("Text", { text: docs.length ? `Every finding in the latest ${docs.length} ${docs.length === 1 ? "review" : "reviews"}, one by one: the sentence it rests on or the rule it came from. Mark one wrong and it becomes a failure case with a lesson and a proposed test item; a person decides whether that item joins the benchmark.` : "No reviews yet. Judge and save a piece on the Review page, and its findings show up here.", tone: "muted" }),
    el("ExtractionReview", { title: "Review findings", judge: { name: "The rules judge", subtitle: "each proposes a synthetic benchmark item; a person adopts it or not" },
      docs, cases, reasons: P.REASONS, saveTo: "/api/review/docs/{id}/cases" }),
  ]);
  return { root, elements: els };
}
module.exports = { build };
