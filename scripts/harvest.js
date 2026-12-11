#!/usr/bin/env node
// Catch-up harvest for the daily pipeline (.github/workflows/daily.yml), REQ-001 and REQ-008.
// The one Vercel cron (/api/cron/fetch, daily) stops starting fetches after 45 seconds, so a slow day can leave sources it didn't reach; they
// stay due (next_due_at), and this run fetches only those, with a longer budget, outside Vercel. Sources that aren't
// due are not fetched again, and conditional requests (ETag / Last-Modified) keep repeat fetches nearly free.
//   node scripts/harvest.js            fetch due sources into DATABASE_URL (Postgres); prints a one-line JSON summary
// Without DATABASE_URL it does nothing: fetching every feed into a throwaway database would spend time and the
// feeds' bandwidth for nothing. Exit code 0 unless the run itself breaks; a failing feed is reported, never fatal.
const BUDGET = Number(process.env.HARVEST_BUDGET_MS || 600000);

(async () => {
  const pg = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!pg && process.env.HARVEST_ALLOW_SQLITE !== "1") {
    console.log(JSON.stringify({ skipped: true, reason: "no DATABASE_URL: nothing to catch up" }));
    return;
  }
  const db = require("../lib/db"), { createKernel } = require("../kernel/kernel"), k = createKernel();
  db.extend({ sql: k.store.schema.join("\n"), columns: k.store.columns }); await db.ready();
  const r = await require("../lib/harvest").harvest({ trigger: "pipeline", budgetMs: BUDGET });
  const { report, ...summary } = r;
  const failed = (report || []).filter((x) => x.status === "error").map((x) => x.source || x.name || x.id).slice(0, 10);
  console.log(JSON.stringify({ ...summary, failed }));
  process.exit(0); // the Postgres pool keeps the process alive otherwise
})().catch((e) => { console.error(`harvest: ${e.message}`); process.exit(1); });
