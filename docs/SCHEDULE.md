# What runs, when and where

Every job this project runs without a person pressing a button, in one table. Each has one **id** used everywhere
(workflow and step names, the project tracker's `sync-key`, reports); **aliases** are the older names you may still
see in branches, issues or notes. `test/pipeline-unit.js` checks that this table and the configuration agree, so a
schedule can't change without this page changing too.

Rules it follows (CLAUDE.md, free tiers): nothing scheduled more often than daily, nothing running between jobs, the
database asleep when idle, secrets only in the job that needs them.

## The day, in order (UTC; Central is 6 hours behind in winter, 5 in summer)

| Time (UTC) | id | Where | What | Aliases |
| --- | --- | --- | --- | --- |
| about 01:00 | `arxiv-announce` | arXiv (not ours) | New papers appear, Sunday to Thursday evening New York time (Monday to Friday UTC) | |
| 01:07, within the hour | `vercel-fetch` | Vercel cron → `/api/cron/fetch` | Fetches every due source, 45-second budget; unreached sources stay due | `fetch slot 0..3`, `four daily crons` |
| 02:41, weekdays | `daily-pipeline` | GitHub Actions, `.github/workflows/daily.yml` | The stages below, in one run | `paper-watch.yml`, `daily-check.yml`, `Daily paper watch`, `Daily check` |
| 11:47 (5:47 AM Central) | `agent-daily-task` | Scheduled agent task (John's account) | Paper watch from search, one paper-to-code toy, a `feature/paper-watch-<date>` branch | `Daily paper watch, buzz and agent check-in` |

Once `daily-pipeline` is on main it does the watching and the check-in itself; `agent-daily-task` then only adds the
paper-to-code toy, and John can switch it off or narrow it to that.

## Stages of `daily-pipeline`

| Stage | id | Command | Output (shape) | REQ |
| --- | --- | --- | --- | --- |
| 1. Fetch | `catch-up` | `node scripts/harvest.js` | one JSON line: `{trigger, sources, ok, errors, stored, notReached, ms, failed[]}`, or `{skipped, reason}` without `DATABASE_URL` | REQ-001, REQ-008 |
| 2. Watch | `paper-watch` | `node scripts/watch.js` | `out/watch/<date>.md`; reviews in the catalog; paper-to-code jobs queued | REQ-028 |
| 3. Judge | `quality` | `node scripts/quality.js` | `out/quality/<date>.md` | REQ-029 |
| 4. Advise | `advise` | `node scripts/advise.js` | `out/advice/<date>.md` (proposals only, a person adopts them) | REQ-034 |
| 5. Report | `checkin` | `node scripts/checkin.js` | `out/checkin/<date>.md`: who is waiting on what | REQ-030 |
| 6. Keep | `reports` | upload artifact `daily-pipeline` | the four reports, kept 14 days | |
| 7. Check | `full-check` | preflight, bench, browser test on SQLite and Postgres | pass/fail lines in the run log | SC-008 |

Stage 7 also runs alone on every push to a `feature/` or `fix/` branch, with no secrets. Stage 5 runs even when an
earlier stage fails, so the people rows are never lost; stage 7 runs even when the pipeline fails.

## On demand

| id | Where | Trigger | Aliases |
| --- | --- | --- | --- |
| `preflight-on-push` | `.github/workflows/preflight.yml` | every push and pull request | `Preflight` |
| `interop` | `.github/workflows/interop.yml` | pushes touching rules, schemas or interop code | `Interop` |
| `harvest-now` | Admin → Sources → **Harvest all now** | an admin | |
| `local-timer` | `server.js`, every `FETCH_MINUTES` (default 30) | local development only, never on Vercel | |

## Trade-offs

- **Freshness:** stories are at most about a day old (was about 6 hours with four crons). The shared plan already
  fetches once a day on Vercel's free plan.
- **Weekends:** only `vercel-fetch` runs; arXiv announces nothing, so there is nothing for the pipeline to watch.
- **Overlap:** `daily-pipeline` runs one at a time (`concurrency`), and the scheduled times leave an hour between the
  Vercel fetch and the catch-up.
