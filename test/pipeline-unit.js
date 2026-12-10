#!/usr/bin/env node
// The daily pipeline (REQ-001, REQ-008, REQ-028): one Vercel fetch a day, one GitHub Actions run on weekdays after
// arXiv's announcement, nothing scheduled more often than daily, secrets only where they're used, and a catch-up
// harvest that fetches only what is still due. Hard cases included: cron strings that look daily but aren't, a feed
// that fails, a zero budget, no database. Synthetic fixtures only; no network.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { execFileSync } = require("node:child_process");
const root = path.join(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? "  ✓" : "  ✗", m); };

// ---------- schedules ----------
// At most once a day: the minute and the hour are single numbers (no "*", lists, ranges or steps).
const atMostDaily = (cron) => { const f = String(cron).trim().split(/\s+/); return f.length === 5 && /^\d{1,2}$/.test(f[0]) && /^\d{1,2}$/.test(f[1]); };
ok(["7 1 * * *", "41 2 * * 1-5", "0 0 * * 0"].every(atMostDaily), "daily and weekday schedules count as at most daily");
ok(!["*/30 * * * *", "0 * * * *", "0 0,12 * * *", "0 1-3 * * *", "0 */6 * * *", "7 1 * *", "* 1 * * *"].some(atMostDaily), "hard cases are refused: every 30 minutes, hourly, twice a day, a range of hours, every 6 hours, a malformed line, every minute of one hour");

const vercel = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
const fetchCrons = (vercel.crons || []).filter((c) => c.path.startsWith("/api/cron/fetch"));
ok(fetchCrons.length === 1 && atMostDaily(fetchCrons[0].schedule), `one Vercel fetch a day (${fetchCrons.map((c) => c.schedule).join(", ")})`);
ok((vercel.crons || []).every((c) => atMostDaily(c.schedule)), "every Vercel cron runs at most daily (the Hobby plan's limit and the project's free-tier rule)");

const wfDir = path.join(root, ".github", "workflows");
const workflows = fs.readdirSync(wfDir).filter((f) => /\.ya?ml$/.test(f)).map((f) => ({ f, text: fs.readFileSync(path.join(wfDir, f), "utf8") }));
const schedules = workflows.flatMap(({ f, text }) => [...text.matchAll(/cron:\s*"([^"]+)"/g)].map((m) => ({ f, cron: m[1] })));
ok(schedules.length === 1 && schedules[0].f === "daily.yml", `one scheduled workflow, the daily pipeline (${schedules.map((s) => `${s.f}: ${s.cron}`).join("; ")})`);
ok(schedules.every((s) => atMostDaily(s.cron)), "every scheduled workflow runs at most daily");

// Timing: Vercel's Hobby cron fires anywhere inside its hour; arXiv announces by 01:00 UTC on weekdays.
const [wm, wh, , , wdow] = schedules[0].cron.split(/\s+/).map(String), [, vh] = fetchCrons[0].schedule.split(/\s+/);
const pipelineAt = Number(wh) * 60 + Number(wm), vercelWindowEnds = (Number(vh) + 1) * 60;
ok(pipelineAt >= vercelWindowEnds && pipelineAt >= 60, `the pipeline (${wh}:${wm.padStart(2, "0")} UTC) starts after the Vercel fetch's hour and after arXiv's announcement`);
ok(Number(wm) !== 0 && Number(fetchCrons[0].schedule.split(/\s+/)[0]) !== 0, "neither schedule sits on the top of the hour, when GitHub delays or drops runs");
ok(wdow === "1-5", "the pipeline runs Monday to Friday, the days arXiv has new papers");

// ---------- the workflow's shape ----------
const daily = workflows.find((w) => w.f === "daily.yml").text;
const job = (name) => { const m = daily.match(new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z][\\w-]*:\\n|$)`)); return m ? m[1] : ""; };
const pipeline = job("pipeline"), check = job("check");
ok(/if: github\.event_name != 'push'/.test(pipeline) && /push:\s*\n\s*branches/.test(daily), "a push runs the check only: the pipeline (with the database and model keys) never runs for a branch push");
ok(!/secrets\./.test(check) && /secrets\.DATABASE_URL/.test(pipeline), "secrets appear only in the pipeline job, never in the check that runs on pushes");
const at = (s) => pipeline.indexOf(s);
ok(at("scripts/harvest.js") > 0 && at("scripts/harvest.js") < at("scripts/watch.js") && at("scripts/watch.js") < at("scripts/quality.js") && at("scripts/quality.js") < at("scripts/advise.js") && at("scripts/advise.js") < at("scripts/checkin.js"), "steps run in order: catch-up fetch, paper watch, quality, advisor, check-in");
ok(/concurrency:\s*\n\s*group: daily-pipeline\s*\n\s*cancel-in-progress: false/.test(daily), "one run at a time: a manual run waits for a scheduled one instead of overlapping it");
ok(!/pull_request_target|workflow_run|repository_dispatch/.test(daily), "no trigger that runs with secrets on someone else's code");
ok(/name: "5\. Report \(checkin\)[^\n]*\n\s*if: \$\{\{ !cancelled\(\) \}\}/.test(pipeline), "the check-in runs even when an earlier step fails, so the people rows are never lost");
ok(/needs: pipeline\s*\n\s*if: \$\{\{ !cancelled\(\) \}\}/.test(check), "the full check runs after the pipeline, and runs even if the pipeline failed or was skipped");
const minutes = [...daily.matchAll(/timeout-minutes:\s*(\d+)/g)].map((m) => Number(m[1]));
ok(minutes.length === 2 && minutes.reduce((a, b) => a + b, 0) <= 45, `every job has a timeout, under 45 minutes in all (${minutes.join(" + ")})`);
ok(!workflows.some((w) => ["paper-watch.yml", "daily-check.yml"].includes(w.f)), "the old separate workflows are gone, so nothing runs twice");

// ---------- labels, ids and aliases: docs/SCHEDULE.md and the configuration agree ----------
const SCHED = fs.readFileSync(path.join(root, "docs", "SCHEDULE.md"), "utf8");
const hhmm = (cron) => { const [m, h] = cron.split(/\s+/); return `${h.padStart(2, "0")}:${m.padStart(2, "0")}`; };
ok(SCHED.includes(`| ${hhmm(fetchCrons[0].schedule)}, within the hour | \`vercel-fetch\``) && SCHED.includes(`| ${hhmm(schedules[0].cron)}, weekdays | \`daily-pipeline\``), "the schedule page shows the same times as vercel.json and the workflow");
const stages = [...daily.matchAll(/name: "(\d)\. (\w+) \(([\w-]+)\)/g)].map((m) => ({ n: m[1], label: m[2], id: m[3] }));
ok(stages.map((x) => x.n).join("") === "1234567", `the workflow labels its stages 1 to 7 in order (${stages.map((x) => `${x.n}.${x.id}`).join(" ")})`);
ok(stages.every((x) => SCHED.includes(`| ${x.n}. ${x.label} | \`${x.id}\` |`)), "every stage label and id in the workflow is in the schedule page's stage table, with the same number");
ok(["paper-watch.yml", "daily-check.yml", "fetch slot 0..3"].every((a) => SCHED.includes(a)), "old names are kept as aliases, so older issues and notes still lead somewhere");
const SYNC = require("../modules/project/sync.json");
ok(SYNC.scheduled.every((x) => /^scheduled:[a-z-]+$/.test(x.key) && x.id && SCHED.includes(`\`${x.id}\``)), "each scheduled item in the project tracker carries an id from the schedule page (its sync-key stays, so no duplicate issue)");

// ---------- the catch-up harvest ----------
const run = (env) => execFileSync(process.execPath, ["--no-warnings", "scripts/harvest.js"], { cwd: root, env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "", ...env }, encoding: "utf8", timeout: 60000 }).trim().split("\n").at(-1);
const none = JSON.parse(run({}));
ok(none.skipped === true, "without a database the catch-up does nothing (no throwaway fetch of every feed)");

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "si-pipeline-"));
process.on("exit", () => fs.rmSync(DATA, { recursive: true, force: true }));
const env = { DATA_DIR: DATA, HARVEST_ALLOW_SQLITE: "1", ALLOW_FIXTURE_FEEDS: "1", SITE_PROFILE: "extended" };
const sql = (code) => execFileSync(process.execPath, ["--no-warnings", "-e", `(async()=>{const db=require("./lib/db"),{createKernel}=require("./kernel/kernel"),k=createKernel();db.extend({sql:k.store.schema.join("\\n"),columns:k.store.columns});await db.ready();${code}})().then(()=>process.exit(0),(e)=>{console.error(e);process.exit(1)})`], { cwd: root, env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "", ...env }, encoding: "utf8" }).trim();
const future = new Date(Date.now() + 864e5).toISOString();
sql(`await db.run("UPDATE sources SET status = 'paused'");
  await db.run("INSERT INTO sources (name, kind, format, url, home, status) VALUES ('Sample due feed (test data)', 'lab', 'rss', 'fixture://sample-rss.xml', '', 'active')");
  await db.run("INSERT INTO sources (name, kind, format, url, home, status, next_due_at) VALUES ('Sample not-due feed (test data)', 'papers', 'arxiv', 'fixture://sample-atom.xml', '', 'active', ?)", ${JSON.stringify(future)});
  await db.run("INSERT INTO sources (name, kind, format, url, home, status) VALUES ('Sample missing feed (test data)', 'news', 'rss', 'fixture://no-such-file.xml', '', 'active')");`);
const zero = JSON.parse(run({ ...env, HARVEST_BUDGET_MS: "0" }));
const stillDue = Number(sql(`const r = await db.all("SELECT name FROM sources WHERE status = 'active' AND (next_due_at IS NULL OR next_due_at <= ?)", new Date().toISOString()); console.log(r.length);`));
// The budget is checked before each new fetch: a zero budget starts nothing, and nothing unreached is lost.
ok(zero.notReached === 2 && zero.ok + zero.errors === 0 && stillDue === 2, `with no time left, unreached sources are reported and stay due for the next run (${zero.notReached} not reached, ${stillDue} still due)`);
const first = JSON.parse(run(env));
const both = { ok: zero.ok + first.ok, errors: zero.errors + first.errors, stored: zero.stored + first.stored };
ok(both.ok === 1 && both.errors === 1 && both.stored > 0, `over the two runs each due source is fetched once: one stores stories, one fails (${JSON.stringify(both)})`);
ok([...zero.failed, ...first.failed].length === 1 && /missing feed/.test([...zero.failed, ...first.failed][0]), "a failing feed is named in the summary and doesn't stop the run (exit 0)");
const runs = sql(`const r = await db.all("SELECT s.name, f.trigger FROM fetch_runs f JOIN sources s ON s.id = f.source_id"); console.log(JSON.stringify(r));`);
const R = JSON.parse(runs);
ok(R.every((r) => r.trigger === "pipeline") && !R.some((r) => /not-due/.test(r.name)), "each fetch is logged as the pipeline's, and the not-due source was left alone");
const second = JSON.parse(run(env));
ok(second.sources === 0, `a second run right after fetches nothing: the good feed is not due yet and the failing one is backing off (${second.sources} sources)`);

console.log(`\npipeline unit: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
