// Plain-words descriptions of the capability tracker's routes, for the catalog at /api/admin/meta (REQ-030).
// The tracker is an extended-build module and serves no spec requirement, so req is empty.
module.exports = [
  { id: "capabilities.snapshot", method: "GET", path: "/api/capabilities", title: "Capability snapshot", effect: "read",
    about: "Where capabilities are moving: story counts per capability area against the window before, benchmark mentions with reported scores, the most mentioned watched people and organisations, and the 10 strongest signals. Needs a signed-in user.",
    params: [{ name: "days", in: "query", type: "number", about: "The window in days, 7 to 90 (default 7).", example: 30 }], req: [], page: "/m/capabilities" },
];
