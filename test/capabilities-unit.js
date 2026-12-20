#!/usr/bin/env node
// Every button is a capability (REQ-030): each route the server mounts is described in the action catalog (core or a
// module's actions.js), each page's API call reaches a mounted route, each described page exists, and every button says
// what kind it is. A new route, page or button that skips the catalog fails here. Synthetic data; no network.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const root = path.join(__dirname, "..");
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "si-caps-"));
process.on("exit", () => fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }));
process.env.SITE_PROFILE = process.env.SITE_PROFILE || "extended"; process.env.FETCH_MINUTES = "0";
delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL;
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? "  ✓" : "  ✗", m); };
const list = (xs, n = 8) => xs.slice(0, n).join(", ") + (xs.length > n ? ` … +${xs.length - n}` : "");

(async () => {
  const { app, boot, kernel } = require("../server"); await boot();
  const M = require("../lib/meta"), { readEnabled } = require("../kernel/kernel");
  const enabled = readEnabled();
  // What modules really registered through "meta.actions" (what /api/admin/meta serves), not their files read directly:
  // a module that forgets to register its actions.js fails here.
  const moduleActions = kernel.actions();
  const described = [...require("../lib/core-actions"), ...moduleActions];
  const notRegistered = enabled.filter((m) => fs.existsSync(path.join(root, "modules", m, "actions.js")) && !moduleActions.some((a) => a.module === m));
  ok(notRegistered.length === 0, `every switched-on module with an actions.js registers it${notRegistered.length ? ` (not registered: ${list(notRegistered)})` : ""}`);
  const c = M.catalog(app, described);

  // ---------- every route is a described capability ----------
  const api = c.actions.filter((a) => a.path.startsWith("/api/"));
  const undescribed = api.filter((a) => !a.described).map((a) => `${a.method} ${a.path}`);
  ok(undescribed.length === 0, `every API route the server mounts is described (${c.coverage.described} of ${c.coverage.routes}${undescribed.length ? `; missing: ${list(undescribed)}` : ""})`);
  ok(c.stale.length === 0, `no description points at a route that's gone${c.stale.length ? ` (${list(c.stale.map((s) => s.id))})` : ""}`);

  // ---------- connections: what each action reads and writes ----------
  const dm = M.dataMap();
  ok(!dm.missing && dm.tables.length > 20, `the codebase map is built and lists the tables (${dm.tables.length})`);
  const unknownData = api.filter((a) => a.data.how === "unknown").map((a) => a.id);
  ok(unknownData.length === 0, `every action says which tables it reads and writes, or why it touches none (${c.coverage.data.traced} traced, ${c.coverage.data.declared} declared, ${c.coverage.data.none} none${unknownData.length ? `; unknown: ${list(unknownData)}` : ""})`);
  const badTables = api.flatMap((a) => [...a.data.reads, ...a.data.writes].filter((t) => !dm.tables.includes(t)).map((t) => `${a.id}: ${t}`));
  ok(badTables.length === 0, `every declared table exists${badTables.length ? ` (${list(badTables)})` : ""}`);
  const wrongNone = api.filter((a) => a.data.how === "none" && dm.routes.get(`${a.method} ${a.path}`)).map((a) => a.id);
  ok(wrongNone.length === 0, `no action says it touches no table while the code shows it does${wrongNone.length ? ` (${list(wrongNone)})` : ""}`);
  const readWrites = api.filter((a) => a.effect === "read" && a.data.writes.some((t) => !["sessions", "admin_audit"].includes(t))).map((a) => `${a.id} writes ${a.data.writes.join(", ")}`);
  ok(readWrites.length === 0, `no read-only action writes data (expired sign-ins and the audit log aside)${readWrites.length ? ` (${list(readWrites)})` : ""}`);
  const W = (id) => c.actions.find((a) => a.id === id)?.data || { reads: [], writes: [] };
  if (process.env.SITE_PROFILE === "extended") {
    ok(W("review.save").writes.includes("review_docs") && W("review.case").writes.includes("review_cases") && W("project.update").writes.includes("project_issues") && W("admin.sources.add").writes.includes("admin_audit"),
      "traced across files: saving a review writes review_docs (store.js), a failure case review_cases, an issue update project_issues, adding a source the audit log (lib/audit.js)");
    const save = c.actions.find((a) => a.id === "review.save");
    ok(save.connects.affects.includes("review.list") && c.actions.find((a) => a.id === "review.list").connects.affectedBy.includes("review.save"), "connections run both ways: saving a review affects the review list, and the list is affected by saving");
    ok(c.tables.review_docs && c.tables.review_docs.writers.includes("review.save") && c.tables.review_docs.readers.includes("review.list"), "the table index lists each table's readers and writers");
  }
  ok(W("stories.submit").writes.includes("stories") && W("auth.login").writes.includes("sessions"), "core routes are traced too: submitting a story writes stories (through harvester.addItem), signing in writes sessions");
  const ids = described.map((a) => a.id), dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  ok(dup.length === 0, `capability ids are unique (${ids.length})${dup.length ? `: ${list(dup)}` : ""}`);
  const thin = described.filter((a) => !a.title || !a.about || !["read", "write"].includes(a.effect)).map((a) => a.id);
  ok(thin.length === 0, `each capability has a title, a plain-words description and an effect${thin.length ? ` (missing: ${list(thin)})` : ""}`);
  const noUndo = described.filter((a) => a.effect === "write" && !a.undo).map((a) => a.id);
  ok(noUndo.length === 0, `each write says how to undo it, or that it can't be undone${noUndo.length ? ` (${list(noUndo)})` : ""}`);
  const owned = described.filter((a) => a.path.startsWith("/api/") && !a.module && !require("../lib/core-actions").includes(a)).map((a) => a.id);
  ok(owned.length === 0, "each capability belongs to the core or to the module that mounts it");

  // ---------- every page's call reaches a route, and every named page exists ----------
  const pageFiles = [
    ...fs.readdirSync(path.join(root, "public")).filter((f) => f.endsWith(".html")).map((f) => path.join(root, "public", f)),
    ...fs.readdirSync(path.join(root, "public", "js")).filter((f) => f.endsWith(".js") && f !== "jr.js").map((f) => path.join(root, "public", "js", f)),
    ...enabled.flatMap((m) => ["pages", "client"].map((d) => path.join(root, "modules", m, d)).filter((d) => fs.existsSync(d))
      .flatMap((d) => fs.readdirSync(d).filter((f) => /\.(html|js|mjs|jsx)$/.test(f)).map((f) => path.join(d, f)))),
  ];
  const routeRes = api.map((a) => ({ a, re: new RegExp(`^${a.path.replace(/[.]/g, "\\.").replace(/:[A-Za-z_]+/g, "[^/]+")}$`) }));
  const calls = new Map();
  for (const f of pageFiles) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/["'`](\/api\/(?:[A-Za-z0-9_]|\$\{)[A-Za-z0-9_\-\/.:]*(?:\$\{[^}`]*\}[A-Za-z0-9_\-\/.:]*)*)/g)) {
      let p = m[1].replace(/\$\{[^}]*\}/g, "X").replace(/\?.*$/, "");
      if (p.endsWith("/")) p += "X"; // "/api/admin/sources/" + id
      if (!calls.has(p)) calls.set(p, new Set()); calls.get(p).add(path.relative(root, f));
    }
  }
  const dead = [...calls.keys()].filter((p) => !routeRes.some(({ re }) => re.test(p)));
  ok(calls.size > 20 && dead.length === 0, `every API call in a page or its script reaches a mounted route (${calls.size} distinct calls${dead.length ? `; dead: ${list(dead.map((p) => `${p} in ${[...calls.get(p)][0]}`))}` : ""})`);
  // A page is a static file (public/<name>.html or a module's pages/<name>.html) or a page the server renders itself.
  const rendered = new Set(c.actions.filter((a) => a.method === "GET" && !a.path.startsWith("/api/")).map((a) => a.path));
  const pageExists = (p) => {
    const bare = p.split("#")[0].split("?")[0];
    if (bare === "/" || rendered.has(bare)) return true;
    const name = bare.replace(/^\/(m\/)?/, "");
    // A core capability may name a page from a module this version switches off (the control room in the spec version).
    const allModules = fs.readdirSync(path.join(root, "modules")).filter((m) => fs.existsSync(path.join(root, "modules", m, "pages")));
    return fs.existsSync(path.join(root, "public", `${name}.html`)) || allModules.some((m) => fs.existsSync(path.join(root, "modules", m, "pages", `${name}.html`)));
  };
  const missingPages = described.filter((a) => a.page && !pageExists(a.page)).map((a) => `${a.id} → ${a.page}`);
  ok(missingPages.length === 0, `every capability's page exists${missingPages.length ? ` (${list(missingPages)})` : ""}`);
  // The named page really calls the route: its own markup or a script it loads mentions the path (a page the server
  // renders itself, or a server-built view, is checked by its route or its builder instead).
  const pageFile = (p) => { const n = p.split("#")[0].split("?")[0].replace(/^\/(m\/)?/, "") || "index";
    return [path.join(root, "public", `${n}.html`), ...fs.readdirSync(path.join(root, "modules")).map((m) => path.join(root, "modules", m, "pages", `${n}.html`))].find((f) => fs.existsSync(f)); };
  const loaded = (f) => { const src = fs.readFileSync(f, "utf8");
    const js = [...src.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]).map((x) => x.startsWith("/js/") ? path.join(root, "public", x) : x.startsWith("/m/") ? path.join(root, "modules", x.split("/")[2].replace(/\.js$/, ""), "pages", x.split("/").pop()) : null).filter((x) => x && fs.existsSync(x));
    return [src, ...js.map((x) => fs.readFileSync(x, "utf8")), fs.readFileSync(path.join(root, "public", "js", "api.js"), "utf8")].join("\n"); };
  const misattributed = described.filter((a) => a.page && !/[?]name=/.test(a.page) && !rendered.has(a.page.split("#")[0])).filter((a) => {
    const f = pageFile(a.page); if (!f) return false; const src = loaded(f), segs = a.path.split("/").filter((x) => x && !x.startsWith(":"));
    return !src.includes(a.path.split("/:")[0]) && !(src.includes(segs.slice(0, -1).join("/")) && src.includes(segs[segs.length - 1]));
  }).map((a) => `${a.id} → ${a.page}`);
  ok(misattributed.length === 0, `each capability's page really calls its route${misattributed.length ? ` (not called: ${list(misattributed)})` : ""}`);
  const withPage = described.filter((a) => a.page).length;
  ok(withPage >= 0.7 * described.length, `most capabilities name the page whose button calls them (${withPage} of ${described.length})`);

  // ---------- every button says what it is ----------
  const htmlish = pageFiles.filter((f) => /\.(html|js|jsx)$/.test(f));
  const untyped = htmlish.flatMap((f) => [...fs.readFileSync(f, "utf8").matchAll(/<button\b[^>]*>/g)].filter((m) => !/(?:^|\s)type=/.test(m[0])).map(() => path.relative(root, f)));
  ok(untyped.length === 0, `every button states its type, so none submits a form by accident${untyped.length ? ` (${list([...new Set(untyped)])})` : ""}`);
  const count = htmlish.reduce((n, f) => n + (fs.readFileSync(f, "utf8").match(/<button\b/g) || []).length, 0);
  ok(count > 30, `buttons checked: ${count}`);

  console.log(`\ncapabilities unit: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
