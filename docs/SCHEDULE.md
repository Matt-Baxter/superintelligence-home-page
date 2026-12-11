# What runs, when and where

Every job this project runs without a person pressing a button, in one table. Each has one **id** used everywhere
(workflow and step names, the project tracker's `sync-key`, reports); **aliases** are the older names you may still
see in branches, issues or notes. `test/pipeline-unit.js` checks that this table and the configuration agree, so a
schedule can't change without this page changing too.

Rules it follows (CLAUDE.md, free tiers): nothing scheduled more often than daily, nothing running between jobs, the
database asleep when idle, secrets only in the job that needs them. Only the site's own fetch runs by itself (REQ-001
asks for fetching on a schedule; it is free on Vercel Hobby). Everything else a person starts, and **no model is
ever called without a price a person confirmed first** (see Prices below).

## The day, in order (UTC; Central is 6 hours behind in winter, 5 in summer)

| Time (UTC) | id | Where | What | Aliases |
| --- | --- | --- | --- | --- |
| about 01:00 | `arxiv-announce` | arXiv (not ours) | New papers appear, Sunday to Thursday evening New York time (Monday to Friday UTC) | |
| 01:07, within the hour | `vercel-fetch` | Vercel cron → `/api/cron/fetch` | Fetches every due source, 45-second budget; unreached sources stay due | `fetch slot 0..3`, `four daily crons` |
| by hand | `daily-pipeline` | GitHub Actions, `.github/workflows/daily.yml` (Run workflow) | The stages below, in one run; best on a weekday after 01:07 | `paper-watch.yml`, `daily-check.yml`, `Daily paper watch`, `Daily check` |
| off (by hand) | `agent-daily-task` | Scheduled agent task (John's account), switched off | Paper watch from search, one paper-to-code toy, a `feature/paper-watch-<date>` branch, when John runs it | `Daily paper watch, buzz and agent check-in` |

`agent-daily-task` is switched off; John runs it when he wants a paper-to-code toy. `daily-pipeline` does the watching
and the check-in when someone starts it.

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

Stage 7 also runs alone on every push to a `feature/` or `fix/` branch, with no secrets. Stages 2 and 4 call models only
with a confirmed price (below); without one they run on the rules judge alone. Stage 5 runs even when an
earlier stage fails, so the people rows are never lost; stage 7 runs even when the pipeline fails.

## On demand

| id | Where | Trigger | Aliases |
| --- | --- | --- | --- |
| `preflight-on-push` | `.github/workflows/preflight.yml` | every push and pull request | `Preflight` |
| `interop` | `.github/workflows/interop.yml` | pushes touching rules, schemas or interop code | `Interop` |
| `harvest-now` | Admin → Sources → **Harvest all now** | an admin | |
| `local-timer` | `server.js`, every `FETCH_MINUTES` (default 30) | local development only, never on Vercel | |

## Prices: predict, then confirm

Every model call goes through `lib/providers.js`, which refuses it unless the run's plan was confirmed (`lib/spend.js`):

1. A run that would call models first prints its plan: each model, how many calls, the most tokens in and out, and the
   price, from `lib/prices.json` only. A model with no listed price is never called; nobody guesses its price.
2. To run those calls, start the run again with the printed code (`confirm_code` in the workflow, `SPEND_CONFIRM`
   on the command line). A code from a different plan (the day's work changed) is refused.
3. The calls stop at the confirmed number, even if the run wants more.

Listed today: local models (Ollama, LM Studio) and OpenRouter's `:free` variants, all $0. Add a paid model to
`lib/prices.json` from its provider's price page, with the date you checked it, before using it.

## Trade-offs

- **Freshness:** stories are at most about a day old (was about 6 hours with four crons). The shared plan already
  fetches once a day on Vercel's free plan.
- **Weekends:** only `vercel-fetch` runs; arXiv announces nothing, so there is nothing for the pipeline to watch.
- **Overlap:** `daily-pipeline` runs one at a time (`concurrency`), and the scheduled times leave an hour between the
  Vercel fetch and the catch-up.
