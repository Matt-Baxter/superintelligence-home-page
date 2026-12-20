// The app describing itself (REQ-030). One document a person or another agent can learn the whole web app from:
// every route the server really has (read from Express, so nothing can be left off), merged with the plain-words
// description a module gave it through the kernel's "meta.actions" point. Routes nobody has described yet are still
// listed, marked undescribed, so the gap shows instead of hiding. The control room builds a runnable form for each
// action from this same document, so what an agent reads and what a person clicks can't drift apart.
//
// A described action: { id, title, about, method, path, params: [{ name, in: "path"|"query"|"body", type, enum,
// required, about, example }], effect: "read"|"write", undo, req: ["REQ-030"], page,
// data: { reads, writes, note } or { none: "why it touches no table" } (only where the code can't be traced) }.
//
// Connections: which tables each action reads and writes come from the codebase map (modules/codemap/scan.js), which
// traces every route's SQL through the functions it calls, across files, at build time. From that the catalog links
// actions to each other: an action "affects" the ones that read what it writes, and is "affected by" the ones that
// write what it reads. An action the map can't trace must say why (data.none) or declare its tables (data.reads).

const fs = require("node:fs"), nodePath = require("node:path");
const norm = (m, p) => `${m.toUpperCase()} ${p}`;

// Route → { reads, writes } from the built codebase map; empty (and marked missing) when the map hasn't been built.
const MAP_FILE = nodePath.join(__dirname, "..", "modules", "codemap", "data", "codemap.json");
let map = null;
function dataMap() {
  if (map) return map;
  map = { routes: new Map(), tables: [], missing: false };
  try {
    const g = JSON.parse(fs.readFileSync(process.env.CODEMAP_FILE || MAP_FILE, "utf8"));
    map.tables = g.nodes.filter((n) => n.kind === "table").map((n) => n.label).sort();
    for (const e of g.edges) {
      if (e.kind !== "reads" && e.kind !== "writes") continue;
      const k = e.from.replace(/^route:/, ""), m = map.routes.get(k) || { reads: new Set(), writes: new Set() };
      m[e.kind].add(e.to.replace(/^table:/, "")); map.routes.set(k, m);
    }
  } catch (e) { map.missing = true; }
  return map;
}
// One action's tables: traced from the code, declared by its module, or declared as none (with the reason).
function dataOf(key, d) {
  const traced = dataMap().routes.get(key), decl = (d && d.data) || null;
  if (decl && decl.none) return { reads: [], writes: [], how: "none", note: decl.none };
  const writes = new Set([...(traced ? traced.writes : []), ...((decl && decl.writes) || [])]);
  const reads = new Set([...(traced ? traced.reads : []), ...((decl && decl.reads) || [])].filter((t) => !writes.has(t)));
  const how = traced && (traced.reads.size || traced.writes.size) ? (decl ? "traced and declared" : "traced") : decl ? "declared" : "unknown";
  return { reads: [...reads].sort(), writes: [...writes].sort(), how, ...(decl && decl.note ? { note: decl.note } : {}) };
}

// Every route mounted on the Express 4 app, in mount order.
function routesOf(app) {
  const out = [], seen = new Set();
  for (const layer of (app._router && app._router.stack) || []) {
    const r = layer.route;
    if (!r || typeof r.path !== "string") continue;
    for (const m of Object.keys(r.methods).filter((k) => r.methods[k] && k !== "_all")) {
      const key = norm(m, r.path);
      if (!seen.has(key)) { seen.add(key); out.push({ method: m.toUpperCase(), path: r.path }); }
    }
  }
  return out;
}

const area = (path) => {
  const p = path.replace(/^\/api\//, "").replace(/^admin\//, "").split("/")[0];
  return path.startsWith("/api/") ? p : path.split("/")[1] || "pages";
};
const pathParams = (path) => [...path.matchAll(/:([A-Za-z_]+)/g)].map((m) => ({ name: m[1], in: "path", type: "string", required: true }));

// Merge the live routes with the described actions. Descriptions for routes that don't exist are reported, not shown.
function catalog(app, described = []) {
  const byKey = new Map(described.map((a) => [norm(a.method || "GET", a.path), a]));
  const used = new Set();
  const actions = routesOf(app).map(({ method, path }) => {
    const key = norm(method, path), d = byKey.get(key);
    if (d) used.add(key);
    const declared = (d && d.params) || [];
    const params = [...pathParams(path).map((p) => ({ ...p, ...(declared.find((x) => x.name === p.name) || {}) })),
      ...declared.filter((x) => !pathParams(path).some((p) => p.name === x.name))];
    return {
      id: d ? d.id : key.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      title: d ? d.title : null, about: d ? d.about : null, described: !!d,
      method, path, area: area(path), module: d ? d.module : null,
      admin: path.startsWith("/api/admin/") || !!(d && d.admin),
      effect: d && d.effect ? d.effect : (method === "GET" ? "read" : "write"),
      undo: d ? d.undo || null : null, params, req: d ? d.req || [] : [], page: d ? d.page || null : null,
      data: dataOf(key, d),
    };
  });
  // Connections through shared tables, between API actions (pages served outside /api/ aren't actions).
  const tables = {}, inApi = (a) => a.path.startsWith("/api/");
  for (const a of actions.filter(inApi)) {
    for (const t of a.data.reads) (tables[t] ||= { readers: [], writers: [] }).readers.push(a.id);
    for (const t of a.data.writes) (tables[t] ||= { readers: [], writers: [] }).writers.push(a.id);
  }
  const modOf = new Map(actions.map((a) => [a.id, a.module]));
  for (const a of actions) {
    const affects = new Set(), by = new Set();
    for (const t of a.data.writes) for (const id of [...(tables[t]?.readers || []), ...(tables[t]?.writers || [])]) if (id !== a.id) affects.add(id);
    for (const t of a.data.reads) for (const id of tables[t]?.writers || []) if (id !== a.id) by.add(id);
    // Same module first, then by id: the nearest connections lead.
    const order = (ids) => [...ids].sort((x, y) => (modOf.get(y) === a.module) - (modOf.get(x) === a.module) || x.localeCompare(y));
    a.connects = { affects: order(affects), affectedBy: order(by) };
  }
  const stale = described.filter((a) => !used.has(norm(a.method || "GET", a.path))).map((a) => ({ id: a.id, method: a.method || "GET", path: a.path, module: a.module }));
  const api = actions.filter((a) => a.path.startsWith("/api/"));
  return {
    actions,
    coverage: { routes: api.length, described: api.filter((a) => a.described).length, writes: api.filter((a) => a.effect === "write").length,
      data: { traced: api.filter((a) => /traced/.test(a.data.how)).length, declared: api.filter((a) => a.data.how === "declared").length,
        none: api.filter((a) => a.data.how === "none").length, unknown: api.filter((a) => a.data.how === "unknown").length, mapBuilt: !dataMap().missing } },
    tables: Object.fromEntries(Object.entries(tables).sort(([a], [b]) => a.localeCompare(b))),
    stale,
  };
}

// How to use the catalog, said once, for whoever reads the JSON.
const HOW = [
  "Each action is one HTTP route. Path parameters go in the path (:id), query parameters in the query string, body parameters as a JSON body.",
  "Send the session cookie from /api/login. Routes under /api/admin/ need an admin account.",
  "effect 'read' never changes anything. effect 'write' changes data; 'undo' says how to reverse it when that's possible.",
  "Actions with described: false exist but nobody has explained them yet. Read the route in the module named by 'area' before using one.",
  "data says which tables an action reads and writes (traced from the code, or declared where it can't be traced); connects.affects lists the actions whose results it can change, connects.affectedBy the actions that can change its results; tables lists every table's readers and writers.",
  "Nothing here merges, deploys or publishes outside the app.",
];

module.exports = { routesOf, catalog, HOW, dataMap };
