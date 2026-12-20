// Plain-words descriptions of the codebase map's routes (mounted in module.js), for the catalog at /api/admin/meta (REQ-030).
// The map is developer tooling for the extended build and serves no spec requirement, so req is empty.
module.exports = [
  { id: "codemap.graph", data: { none: "Reads the code map built from the source files." }, method: "GET", path: "/api/admin/codemap", title: "The codebase map", effect: "read",
    about: "The whole repo as a graph: pages, routes, tables, modules, extension points, blocks, spec requirements and tests, with the links between them, counts per kind and problems found (such as a page calling a route that doesn't exist).",
    params: [{ name: "fresh", in: "query", type: "string", enum: ["", "1"], about: "1: rebuild the map instead of using the cached one." }], req: [], page: "/m/codemap" },
  { id: "codemap.trace", data: { none: "Reads the code map built from the source files." }, method: "GET", path: "/api/admin/codemap/trace", title: "Trace from one node", effect: "read",
    about: "Every node linked to the one you name, up to a number of steps away, for example from a page to the routes it calls and the tables they touch.",
    params: [{ name: "id", in: "query", type: "string", required: true, about: "A node id: kind:name.", example: "page:/m/project" },
      { name: "depth", in: "query", type: "number", about: "How many steps to follow (default 4).", example: 2 }], req: [] },
  { id: "codemap.ask", data: { none: "Reads the code map built from the source files." }, method: "GET", path: "/api/admin/codemap/ask", title: "Ask the map", effect: "read",
    about: "Searches the map for your words and returns up to 8 matching nodes, each with where it is in the code and its links.",
    params: [{ name: "q", in: "query", type: "string", about: "Words to look for.", example: "votes" }], req: [], page: "/m/codemap" },
];
