// Plain-words descriptions of the generative UI routes, for the catalog at /api/admin/meta (REQ-030).
// json-render tooling serves no spec requirement, so req is empty.
module.exports = [
  { id: "generative-ui.catalog", data: { none: "Lists the block catalog from the code." }, method: "GET", path: "/api/ui/catalog", title: "What a generated view may use", effect: "read",
    about: "The json-render blocks every module contributed, the actions a view can call, the JSON schema of a valid spec and a ready prompt for a model to generate one.",
    req: [], page: "/m/studio" },
  { id: "generative-ui.validate", data: { none: "Checks a spec against the catalog; nothing is stored." }, method: "POST", path: "/api/ui/validate", title: "Check a view spec", effect: "read",
    about: "Checks a json-render spec against the catalog and returns up to 30 problems (including children or a root that point at missing elements) instead of failing. Nothing is stored.",
    params: [{ name: "spec", in: "body", type: "json", required: true, about: "The spec as a JSON object: {root, elements}." }], req: [], page: "/m/studio" },
  { id: "generative-ui.views", data: { none: "Lists the views modules registered." }, method: "GET", path: "/api/ui/views", title: "List the views", effect: "read",
    about: "The views modules registered, with title, description and module. Admin-only views are left out for other users.",
    req: [], page: "/m/view" },
  { id: "generative-ui.view", data: { reads: ["review_docs", "review_cases", "stories", "story_topics", "story_entities"], note: "Depends on the view: the review views read review_docs (and review_cases); the capability snapshot reads stories with their topics and entities; the bake-off sample reads nothing." }, method: "GET", path: "/api/ui/views/:name", title: "Build a view", effect: "read",
    about: "Builds one registered view over live data and returns its checked json-render spec. Other query parameters are passed to the view's builder.",
    params: [{ name: "name", in: "path", type: "string", about: "The view's name.", example: "capability-snapshot" }], req: [], page: "/m/view" },
];
