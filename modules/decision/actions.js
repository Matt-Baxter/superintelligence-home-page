// Plain-words descriptions of the decision module's routes, for the catalog at /api/admin/meta (REQ-030).
// The judges support the bake-off comparison, which serves no spec requirement, so req is empty.
module.exports = [
  { id: "decision.judges", data: { none: "Lists the judges registered in the code." }, method: "GET", path: "/api/admin/decision/judges", title: "List the judges", effect: "read",
    about: "Every judge the modules registered (weighted-criteria, JEV, CLEF and any others), with what each needs, plus a sample bake-off on test data to try them on.",
    req: [], page: "/m/decide" },
  { id: "decision.run", data: { none: "Runs a judge on the options sent; nothing is stored." }, method: "POST", path: "/api/admin/decision/judges/:id/run", title: "Run a judge", effect: "read",
    about: "Judges the entries against weighted criteria (scores 0 to 10, weights scaled to 100) and returns the totals, ranking, warnings and a verdict view. External judges (JEV, CLEF) record the recommendation you enter and check it against the totals. Nothing is stored.",
    params: [{ name: "id", in: "path", type: "string", about: "The judge's id.", example: "weighted-criteria" },
      { name: "title", in: "body", type: "string", about: "What is being decided.", example: "Sample bake-off (test data)" },
      { name: "criteria", in: "body", type: "json", required: true, about: "A JSON list of {id, label, weight}; at least one with a weight above zero." },
      { name: "entries", in: "body", type: "json", required: true, about: "A JSON list of {id, label, link}; at least two." },
      { name: "scores", in: "body", type: "json", about: "JSON: {entryId: {criterionId: {score, evidence}}}. A missing score counts as 0." },
      { name: "external", in: "body", type: "json", about: "External judges only, JSON: {recommendation (an entry id or merge), rationale, ranBy, runAt}." }],
    req: [], page: "/m/decide" },
];
