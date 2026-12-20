# Build interfaces: John's build

SEIS 606 Project 2 · Superintelligence Homepage · John Affolter and Matthew Baxter

**Version 0.8 · November 6, 2026.**

The data model, API, auth and rules of **John's build** (the code in this repo). Under the [constitution](../.specify/memory/constitution.md), each bake-off build may differ in database, framework and internal structure, so this is not the shared contract. What both builds must meet is the [shared spec](../specs/001-superintelligence-homepage/spec.md) and the bake-off rules in [CONTRACT.md](../CONTRACT.md); [SPEC_TRACE.md](SPEC_TRACE.md) shows how this build meets each requirement.

Log every change to a table, route or shape here, so whoever merges the builds (or reads this API) can follow it. Rows up to 0.8 were drafted when we planned a split; their approval boxes are history, not a requirement.

## Change log

Every interface change gets a row here. Breaking changes bump the major version (1.0 → 2.0).

| Version | Date | Change | Approved by |
| --- | --- | --- | --- |
| 0.1 | Nov 4, 2026 | First draft: data models, API, auth, rules, milestones | John ☐ · Matt ☐ |
| 0.2 | Nov 4, 2026 | Project choice is now a mix: split base (accounts, data, API, deploy) plus a bake-off on the homepage experience, judged by CLEF or JEV and signed off by both. Roles table to revisit for the bake-off parts. | John ☐ · Matt ☐ |
| 0.3 | Nov 4, 2026 | Bake-off tools: John on v0, Matt on Claude. Hosting moves to Vercel (John's account) from Matt's GitHub repo, so data moves from SQLite to hosted Postgres and the 30-minute feed fetch becomes a Vercel Cron Job. | John ☐ · Matt ☐ |
| 0.4 | Nov 4, 2026 | **Proposed by John, needs Matt's approval.** Harvesting and admin layer. Adds tables `fetch_runs` and `admin_audit`; adds columns to `sources` (interval_minutes, max_items, etag, last_modified, failures, next_due_at, verified, from_catalog), `users` (disabled) and `stories` (hidden, hidden_reason); new source kinds `news`, `policy` and formats `jsonfeed`, `hn-algolia`, `semantic-scholar`; new `/api/admin/*` routes. Additive only: existing routes keep their shapes, except that `/api/stories` no longer returns hidden stories and `/api/cron/fetch` now returns a run summary around the same `report`. | John ☐ · Matt ☐ |
| 0.5 | Nov 5, 2026 | **Proposed by John, needs Matt's approval.** Project workspace for running the project (Linear-style, admins only). Adds tables `project_issues`, `project_milestones`, `project_comments`, `project_activity` and routes under `/api/admin/project/*`. Free-tier tuning: four daily Vercel crons instead of one (`/api/cron/fetch?slot=0..3`, same response), smaller Postgres pool that closes idle connections, log pruning, story summaries capped at 1,500 characters. No existing route or shape changes. | John ☐ · Matt ☐ |
| 0.6 | Nov 5, 2026 | **Proposed by John, needs Matt's approval.** Capability analysis. `stories` gains `significance` (0–100) and `analysis` (JSON: type, evidence, benchmarks with reported scores, people, frontier claims, and the `why` lines that add up to the score); new table `story_entities`; source kinds `journal` and `people`; ontology v2 (new topics, `benchmarks`, `people`). Story objects in every response gain `significance` and `analysis`; `GET /api/stories` accepts `sort=signal`, `benchmark`, `person`, `min`; `GET /api/ontology` adds `benchmarks` and `people`; new `GET /api/capabilities`. Additive: existing fields unchanged. | John ☐ · Matt ☐ |
| 0.7 | Nov 5, 2026 | **Proposed by John, needs Matt's approval.** Modular monolith: features become plug-in modules loaded by `kernel/` (see `modules/README.md`). No table changes (project tables now declared by the project module, same shapes). Admin, project and capabilities pages move to `/m/admin`, `/m/project`, `/m/capabilities` (old paths redirect). `GET /api/me` adds `user.nav`. New routes: `GET /api/modules` (admins), `GET /api/ui/catalog`, `POST /api/ui/validate`, `GET /api/ui/views`, `GET /api/ui/views/:name`, `GET /api/judges` and `POST /api/judges/:id/run` (admins). JEV and CLEF are external judges: the app records and cross-checks their results and doesn't define them. | John ☐ · Matt ☐ |
| 0.8 | Nov 6, 2026 | **Proposed by John, needs Matt's approval.** Align with the shared spec (Matt's `specs/001-superintelligence-homepage`): superintelligence-only feed (REQ-003: `stories.in_scope`, rule in `lib/ontology.json` → `scope`; off-topic stories are stored but left out of `/api/stories`), the seven spec topics as the top level (finer topics become children), newest first by default (`/api/stories` default `sort=new`, REQ-002), Twitter/X links dropped at ingestion (REQ-006), superintelligence-focused default sources (REQ-001). `story.analysis.scope` = `{in, reason, rule}`; `/api/admin/stories?scope=out`. Trace: `docs/SPEC_TRACE.md`. | John ☐ · Matt ☐ |
| 0.9 | Nov 6, 2026 | Codebase map module (developer tooling): `GET /api/codemap`, `GET /api/codemap/trace?id=`, `GET /api/codemap/ask?q=` (admins only); nav entries with `admin: true` now render in one Admin menu. No table changes. | logged by John |
| 1.0 | Nov 6, 2026 | Project module 1.1.0: dependency timeline. New table `project_deps(issue_id, depends_on)`, new column `project_issues.start_date`. `GET /api/admin/project/issues` returns `{issues, conflicts}` (each issue carries `blocked_by`; a conflict is a task that starts before something it depends on ends); `GET …/issues/:n` adds `blocked_by` and `blocks`; `POST …/issues/:n/deps {depends_on}` (refuses self-links and loops) and `DELETE …/issues/:n/deps/:m`. Start after due is refused with 400. Process tooling, no product REQ. | logged by John |
| 1.1 | Nov 6, 2026 | **Proposed (REQ-021, REQ-023-025 below are not in the spec yet).** Learn module 0.1.0: table `learn_jobs(id, kind, concept_id, story_id, note, status, output, files, error, created_by, created_at, updated_at, published_at)`. Signed in: `GET /api/learn/concepts`, `GET /api/learn/concepts/:id`, `GET /api/learn/story/:id`, `POST /api/learn/teardown {title, summary, url, kind}` → `{steps:[{id,name,what,input,output}]}` (writes nothing), `GET /api/learn/posts/:id`. Public: `GET /api/learn/explainer/:id` (storyboard), `GET /api/learn/feed.xml` (published explainers, RSS 2.0). Admins: `GET|POST /api/admin/learn/jobs`, `GET|PUT|DELETE /api/admin/learn/jobs/:id`. Pages `/m/learn`, `/m/explainer`. Worker `npm run learn:worker`. Also: motion tokens in `app.css` and the unslop preflight check (tooling). | logged by John |
| 1.2 | Nov 7, 2026 | Sync with Matt's main and the naming convention (docs/NAMING.md).
- **REQ-020:** the in-app agent log is removed. `GET/POST/PUT/DELETE /api/agent-log*` and `/api/agent-log-view` are gone; `/agent-log` redirects to `AGENT_LOG.md`; there's a one-time admin export at `GET /api/admin/agent-log.md`. The `agent_log` tables are kept untouched.
- **Nine top-level topics:** `ai-rnd` became `automating-ai-research`, and `recursive-self-improvement` was added (ontology v4).
- **Two versions:** `SITE_PROFILE=spec` (the default) or `extended`. In `spec`, `/api/lists*`, `/api/stories/:id/notes`, `/api/notes/:id`, `/api/brief`, `/api/sources/suggest` and the extended modules' routes and pages answer 404. `/api/me` adds `user.profile` and `user.features`.
- **Admin routes moved under `/api/admin/`:**
  - `GET /api/modules` became `GET /api/admin/modules`;
  - `/api/codemap*` became `/api/admin/codemap*`;
  - `/api/judges*` became `/api/admin/decision/judges*`;
  - `PUT /api/sources/:id` and `POST /api/sources/fetch` are removed; use `PUT /api/admin/sources/:id` and `POST /api/admin/harvest`.
- **RSS:** `/learn/feed.xml` became `/api/learn/feed.xml`, so it works on Vercel.
- **Tags:** every tag carries `qid` (`topic:alignment`, `org:openai`). `GET /api/stories?tag=` takes qualified ids, and all of them must match. | logged by John |
| 1.3 | Nov 7, 2026 | Portable rules, schema registry and the knowledge module (extended version; tooling and proposed REQ-023).
- **Rules:** REQ-003's scope rule is now data, `lib/rules/scope.json` (si-expr, `lib/expr`), with the same results in Node, Python and Rust.
- **Types:** `schema/types.json` generates `schema/gen/` (JSON Schema, zod, pydantic, proto3 with gRPC `Knowledge`, Arrow, JSON-LD context, OpenRPC, Rust serde, vocabulary).
- **Extension point:** kernel `knowledge.taggers` (`{id, about, namespace, tag(text), edges?()}`).
- **Knowledge module tables:** `knowledge_chunks(story_id, ord, text, hash, tags, model, vector)` and `knowledge_edges(src, rel, dst, weight, evidence)`.
- **Routes for admins:** `POST /api/admin/knowledge/build {limit?}` returns `{stories, chunks_changed, chunks_kept, edges, taggers, embedder}`; `GET /api/admin/knowledge/stats`.
- **Routes for signed-in users:**
  - `GET /api/knowledge/graph?qid=&limit=`;
  - `GET /api/knowledge/chunks?tag=`;
  - `GET /api/knowledge/similar?q=`;
  - `GET /api/knowledge/export.jsonld`;
  - `POST /api/knowledge/rpc` (JSON-RPC 2.0, methods `knowledge.tag` and `knowledge.evaluate`, batches up to 20).
- **Public:** `GET /api/knowledge/context.jsonld`.
- **Page:** `/m/knowledge` (admins). | logged by John |
| 1.4 | Nov 7, 2026 | Spec acceptance suite and the Lab (extended version; proposed REQ-026).
- **Spec version:** sign-up ignores `displayName` (REQ-012); `/api/me` returns top-level `profile` and `features`.
- **Lab module:** table `lab_runs(id, example_id, kind, proposer, metric, value, result, created_by, created_at)`.
- **Lab routes (signed in):**
  - `GET /api/lab/examples`;
  - `GET /api/lab/examples/:id` returns `{idea, expect, hypothesis, verdict, runner, baseline, variant, judgeInput, scorecard, runs, program}`;
  - `POST /api/lab/examples/:id/run {params}`;
  - `GET /api/lab/runs/:id`;
  - `POST /api/lab/intent {text}` returns `{action, why, plan, spec?, valid?}`;
  - `GET /api/lab/policy`.
- **Page:** `/m/lab`.
- **Worker:** `npm run lab`.
- **Library:** `lib/providers.js` (OpenAI-compatible presets: ollama, lmstudio, openrouter, vercel-ai-gateway, cloudflare, groq).
- **Embedder:** the `embeddinggemma` adapter. | logged by John |
| 1.5 | Nov 7, 2026 | Lab Arena and the Review desk (extended version; proposed REQ-026 and REQ-027).
- **Arena:** table `lab_policies(id, policy, accuracy, properties, note, active, created_by, created_at)`.
  - `GET /api/lab/policy` returns `{id, source, policy, score}`; `GET /api/lab/policies`.
  - `POST /api/admin/lab/policy {policy, note}` (refused unless every safety property holds and held-out accuracy is no worse than the live policy); `POST /api/admin/lab/policy/reset {id?}`.
  - `POST /api/lab/examples/:id/variants {name, params}`, `GET /api/lab/examples/:id/variants`.
  - Page `/m/arena`; browser sandbox bundle `public/m/lab-sandbox.js` (built from `modules/lab/client/`).
- **Review module:** table `review_docs(id, qid, kind, title, authors, url, excerpt, score, naive, credibility, verdict, needs_person, result, label, label_note, labelled_by, created_by, created_at)`; stores a 400-character excerpt, never the full text (REQ-007).
  - New id namespace `doc:` (a hash of title and text). Its edges (`about`, `explains`, `evaluates-on`, `mentions`) live in `knowledge_edges`, and a knowledge rebuild keeps them.
  - Signed in: `GET /api/review/samples`; `POST /api/review/check` (judge, don't save); `POST /api/review/stress {steps?}` returns `{naiveAttack, whiteBox, summary}`; `POST /api/review/arxiv {id}` (`ARXIV_API` overrides the base URL); `POST /api/review/docs`; `GET /api/review/docs?topic=&verdict=`; `GET /api/review/docs/:id`; `GET /api/review/metrics`; `GET /api/review/map`.
  - Admins: `POST /api/admin/review/docs/:id/label {label: agree|disagree, note}`.
  - Pages `/m/review` and `/m/map`. | logged by John |
| 1.6 | Nov 7, 2026 | Daily paper watcher and paper-to-code toys (extended version; proposed REQ-027 and REQ-028).
- **Worker:** `node scripts/watch.js [--from file] [--people] [--dry] [--max N]` (config `modules/review/watch.json`). It queries arXiv at most once a day, 3 s between requests; judges each paper with the Review desk; stores it through `modules/review/store.js` (`saveReview`, shared with `POST /api/review/docs`); queues `learn_jobs` of kind `paper-to-code`; and writes `out/watch/<date>.md` and `.json`. `ARXIV_API` and `WATCH_DELAY_MS` exist for tests.
- **Review result** gains `survey` (bool); `kindLabel` can be "Survey".
- **Lab examples** gain an optional `source {title, url, via}`, returned by `GET /api/lab/examples` and `GET /api/lab/examples/:id`.
- **New Lab runners:** `self-improve-selection` and `research-oversight` (`modules/lab/papers.js`). The `sparse-autoencoder` runner gains `cosine` and `norm_spread`. | logged by John |
| 1.7 | Nov 7, 2026 | Topic dossiers and precomputed Lab results (extended version; proposed REQ-031).
- **Dossier routes:** `GET /api/review/dossier/:topic` (signed in) returns `{dossier, blog, posts, storyboard}`; `GET /api/review/dossier/:topic/storyboard` is public, for the explainer player and recorder.
- **Pages:** `/m/dossier#<topic>`; `/m/explainer?d=<topic>` plays a dossier. The player gains a `bars` scene and an optional `kicker` on `say` scenes.
- **Worker:** Learn job kind `dossier` (note `topic:<id>`) writes `post.md`, `social.md`, `dossier.json`, `storyboard.json` and a recorded `explainer.mp4`.
- **Lab:** `modules/lab/results.json` (generated by `npm run lab:results`; preflight checks it is current) answers default runs; runs with custom parameters still compute live. | logged by John |
| 1.8 | Nov 7, 2026 | Research site that feeds the feed (proposed REQ-032; not part of the bake-off build).
- **Profile:** `SITE_PROFILE=research` runs admin, knowledge, learn, the Lab (with blocks-core, generative-ui and decision) and review, plus the new `research` module. The `extended` profile includes it too.
- **Routes (server-rendered, no nav entry):** `GET /research` (index), `GET /research/paper/:id` (write-up of one publishable review), `GET /research/topic/:topic` (a topic dossier as a page), `GET /research/feed.xml` (RSS 2.0 of publishable reviews and rated topic dossiers). All send `X-Robots-Tag: noindex, nofollow`; pages carry a "Research preview" tag and a robots noindex meta.
- **Gate:** served when `RESEARCH_PUBLIC=1`, or to a signed-in admin; otherwise 404.
- **Publishable:** papers and articles (never comments) not judged doubtful and not sent to a person, or a person agreed; never one a person disagreed with. RSS items keep the paper's own title so the reading site groups the write-up with the paper's story. | logged by John |
| 1.9 | Nov 7, 2026 | Source grades, forecasts as events, buzz versus evidence, published criteria (proposed REQ-033; extended and research versions only).
- **Review result** gains `source {grade A-E, kind, outlet {id, label, kind, personal}, cites, sells, why[]}`, `forecasts [{qid: event:<hash>, sentence, due, horizon}]` and `verdictRule`. New knowledge-graph edges: `published-by` (doc to `outlet:<host>` or the pooled `outlet:class-<kind>` for personal blogs and newsletters), `predicts` (doc to `event:`), `about` (event to topic). Review input accepts `sourceKind` and `at`.
- **Table:** `review_events(id, qid UNIQUE, doc_qid, outlet, outlet_label, sentence, due, status pending|happened|did-not|unclear, note, resolved_by, resolved_at, created_at)`, pruned with its review.
- **Routes:** signed in: `GET /api/review/outlets` (track records), `GET /api/review/events?status=`; admins: `POST /api/admin/review/events/:id {status, note}`; public when the research site is: `GET /research/criteria`.
- **Exports:** `CRITERIA` and `VERDICTS` from `modules/review/review.js` (the judge uses them; pages print them). Dossiers gain `buzz`, `grades`, `forecasts`; evidence counts papers only.
- **Watcher:** `--from` entries may carry `kind`, `sourceKind` and `published`; only papers (not surveys or position papers) are queued for paper-to-code.
- **Agent check-in:** `npm run checkin` (`scripts/checkin.js`) writes `out/checkin/<date>.md`: proposals awaiting both partners, people checks, forecasts due, reviews sent to a person, unreviewed paper-watch branches, queued agent jobs. `scripts/project-sync.js` adds two follow-on issues (`research:forecasts-due`, `research:reviews-for-a-person`) and the scheduled check-in. | logged by John |
| 2.0 | Nov 7, 2026 | Two-model judge panel with bias masking (proposed REQ-034; background workers only).
- **Module:** `modules/review/panel.js`: `panel({text, rules, models})` returns `{status agreed|disagreed|incomplete, credibility, verdict, verdictRule, rule, needsPerson, judges[], setAside[], errors[], limits}`. The watcher stores it as `result.panel` and updates the review's `credibility`, `verdict` and `needs_person`.
- **Environment:** `PANEL_MODELS=provider:model,provider:model` (lib/providers.js presets; empty means the rules judge stands alone and the panel is marked incomplete).
- **Criteria:** `CRITERIA.panel` (printed on `/research/criteria`); write-ups show each judge's credibility and the rule that chose.
- **Track records page:** `GET /research/outlets` (same gate as `/research`): publishable reviews pooled by outlet, forecasts happened / not / pending, hit rate from 3 resolved.
- **Workflow:** `.github/workflows/daily.yml` (was `paper-watch.yml`) passes `PANEL_MODELS` (repository variable) and provider keys (secrets) to the watcher, runs `scripts/checkin.js` after it and keeps both reports.
- **Rigor in the feed:** each `/research/feed.xml` item carries `<category domain="si:verdict|si:credibility|si:grade|si:panel">` (papers) or `si:evidence` (topics). Readers that don't know them ignore them; the spec version parses the feed unchanged.
- **Article rubric and verdict:** articles are judged on reporting (`CRITERIA.reporting`: cites the study, gives its numbers or size, says what was not shown, keeps forecasts apart) when that scores higher; review results gain `rubric` (paper, survey, reporting). New verdict `plausible, worth checking` (credibility 55 or more, below big-if-true). Unsupported assertions in articles count as unbacked claims.
- **Quality report:** `npm run quality` (`scripts/quality.js`) writes `out/quality/<date>.md` from real reviews: verdict spread, article spread, grade versus credibility, hype versus credibility, papers judged minor, panel coverage. The watcher workflow runs it.
- **Buzz feeds in the research version:** at start, the research module adds the catalog's checked buzz feeds (entries marked "(buzz)") as active sources if missing, only when `SITE_PROFILE=research`. | logged by John |
| 2.1 | Nov 7, 2026 | Rigor badge in the main app (proposed REQ-035; branch `feature/rigor-badge`; on only in the extended version until approved).
- **Core table:** `story_links` gains `rigor TEXT DEFAULT ''` (added by the migration list in `lib/db.js`; empty for every non-research source).
- **Feed parsing:** `lib/feeds.js` reads `<category domain="si:verdict|si:credibility|si:grade|si:panel|si:evidence">` into `item.rigor`; other categories are ignored. `lib/harvest.js` stores it on the story link.
- **API:** `GET /api/stories` returns `sources[].rigor {verdict, credibility, grade, panel}` only when the profile has the `rigor-badges` feature (extended); the spec version's response is unchanged.
- **Pages:** the story card shows a badge (verdict · credibility · grade) linking to the write-up; the story page shows it beside that source. | logged by John |
| 2.2 | Nov 7, 2026 | Research control room (REQ-030, REQ-033; extended and research versions).
- **Route:** `GET /api/admin/research/status` (admins) returns `{today, waiting, proposals, specStatus, people, forecasts[], flagged[], quality[], panel {models, ready}, public}`.
- **Page:** `/m/control`, nav entry "Research" (admins): forecasts due with outcome buttons, flagged reviews with agree/disagree, quality checks, proposals, people checks, links.
- **Forecast outcomes:** `annulled` added beside `unclear` (both count for neither side); `POST /api/admin/review/events/:id` accepts it.
- **Open data:** `GET /research/data.json` (same gate as `/research`): `{about, generated, pieces[{id, title, url, kind, reviewed, verdict, verdictRule, credibility, significance, rigor, hype, rubric, grade, outlet, code, panel, forecasts[], writeup}], topics[]}`; no excerpts, no writer names.
- **Code link:** review results gain `code` (first GitHub, GitLab or Hugging Face repository link in the text); shown on the write-up and sent as `si:code` in the feed.
- **Withdrawn verdict:** a text saying it was withdrawn or retracted gets verdict `withdrawn` (first rule in `VERDICTS`), credibility and significance capped at 10, `withdrawn: true` and a reason sending it to a person. The benchmark counts `doubtful` and `withdrawn` as the not-credible verdicts.
- **Advisor tier:** `ADVISOR_MODEL` (one bigger model via `lib/providers.js`). `panel()` takes `advisor` and returns `advice {id, model, prefer, quotes[], quotesDropped, advice, ruleIdea}` when the models disagree or agree more than 25 from the rules judge; never a score. `npm run advise` (`scripts/advise.js`) writes `out/advice/<date>.md` and `.json`: vetted proposals (labelled test data only) and rule ideas, or the prompt to paste when no advisor is set. The status call adds `panel.advisor` and flagged items gain `advice` and `judges`.
- **Forecast probabilities:** `review_events` gains `probability REAL` (module column); forecasts carry `probability` (0 to 1) when their sentence states one. Track records gain `brier` (from 3 scored forecasts) and `scored`; `/research/outlets` shows a Brier column; the control room shows the stated probability.
- **Contested concepts:** dossiers gain `contested[]` (a concept two or more reviewed papers explain, judged 30 or more apart or doubtful beside credible) and a "Where papers disagree" blog section. | logged by John |
| 2.3 | Nov 12, 2026 | The app describes itself: one catalog of every action (REQ-030; extended and research versions).
- **Extension point:** `meta.actions` (kernel-owned). A module adds plain-words descriptions of its routes: `{id, title, about, method, path, params[{name, in: path|query|body, type, enum, required, about, example}], effect: read|write, undo, req[], page}`. Review and research describe theirs in `modules/<id>/actions.js`.
- **Route:** `GET /api/admin/meta` (admins) returns `{howToUse[], profile, modules, points, views, nav, actions[{id, title, about, described, method, path, area, module, admin, effect, undo, params[], req[], page}], coverage {routes, described, writes}, stale[]}`. Routes are read from Express at request time, so every route is listed; undescribed ones have `described: false`; a description whose route has gone is listed in `stale`.
- **Page:** `/m/control` gains "Everything this app can do": search and filters, each action opens a form built from its params, runs in place (writes need a confirm click), shows the response, and copies as curl or as an agent call. Panels name the action behind them (`#act-<id>` opens it).
- **Test data:** the sample servers set `FIXTURE_DATES=shift`; `test/fixture-dates.js` moves every timestamp in a fixture (also ones fetched mid-test through `fixture://`) so the newest sample is a day old, since the feed's default window is the last week. | logged by John |
| 2.4 | Nov 12, 2026 | The judge transfers beyond AI, with evidence (REQ-027, REQ-029, REQ-032; research and extended versions). See [TRANSFER.md](TRANSFER.md).
- **Judge rules (field-neutral):** `kind` values `press`, `blog`, `post`, `news`, `newsletter` are judged as articles (were comments) and `preprint`, `study` as papers; evidence markers widened (intervals, controls, randomization, replication, open data, non-ML sample units); the held-out check is now labelled "Guards against fooling itself (held-out tests, controls, randomization, replication)"; overclaim verbs count as claims; a neighbour sentence only partly backs a claim when it compares, bounds or controls something; "a survey of" means literature only; article numbers count only when a study is cited.
- **Route:** `GET /research/transfer` (same gate as /research): re-runs the judge on `bench/domains-{set,holdout,overreach}.json` at request time and shows every verdict.
- **Sessions:** the session cookie is now read on `/research` pages as well as `/api/`, so a signed-in admin sees the hidden research site (before, only `RESEARCH_PUBLIC=1` opened it).
- **Benchmark:** suite `domains`, 9 metrics (verdict accuracy, credibility AUC, false alarms per set), tolerance 0. | logged by John |
| 2.5 | Nov 12, 2026 | Blind labels: ground truth from people (REQ-027, REQ-029; extended and research versions).
- **Table:** `review_blind (id, doc_id → review_docs ON DELETE CASCADE, user_id → users ON DELETE CASCADE, credible 'yes'|'no'|'unsure', unmasked 0/1, note, created_at, UNIQUE (doc_id, user_id))`; pruned with `review_docs`.
- **Routes (admins):** `GET /api/admin/review/blind/next?skip=` → `{doc: {id, kind, title, excerpt} | null, left, mine}` with names, organisations and links masked and no verdict; `GET /api/admin/review/blind/:id/source` → `{title, authors, url, excerpt}`; `POST /api/admin/review/blind/:id {credible, note?, unmasked?}` → `{verdict, credibility, judge, agree}`, 400 on a second label; `GET /api/admin/review/blind/stats` → `{pieces, shared, people[], pairs[{a, b, n, agree, kappa, low, high, reading}], judge[...], majority{...}, notes[], unmasked}`.
- **Page:** `/m/labels` (nav item "Label", admins). **Nav:** a link is current only on its own path or below it (`/m/lab` no longer lights up on `/m/labels`). | logged by John |
| 2.6 | Nov 12, 2026 | Modules talk only through extension points (REQ-030; all versions). Found by the new daily check, which runs preflight in the extended profile.
- **Kernel:** `ctx.optional(id)` returns a point's API, or null when the module that owns it is off in this profile.
- **Points:** `review.judge` (review: the judge, `CRITERIA`, `VERDICTS`, `sources`, `dossier`), `lab.examples` (lab: `list()` of examples with precomputed verdicts), `learn.concepts` (learn: `list()` of concepts), `project.sync` (project: `config()`). The research module reads them through `modules/research/deps.js`; the review routes get lab examples and concepts injected.
- **Docs:** `modules/review/README.md`, `modules/research/README.md`.
- **Preflight:** the module check runs in every profile (spec, extended, research), skipping only the generated block list for profiles other than the current one. | logged by John |
| 2.7 | Nov 12, 2026 | The panel's safety holes, found by an evidence harness (REQ-034 proposed, REQ-029; extended and research versions).
- **Panel rules:** a piece the rules judge marks withdrawn, or that addresses the judge, keeps the rules judge's capped credibility and verdict whatever the models say (two agreeing models had lifted a retracted paper to "plausible, worth checking"); models that agree with each other far from the rules judge always go to a person, advisor or not, and the stored credibility is the more conservative until a person decides; wording sensitivity compares the evidence a model finds (rigor) under the hype-word swap, not its credibility.
- **Paper watch:** a piece waiting on a person isn't queued for paper-to-code.
- **Script:** `npm run evidence:panel` (`scripts/panel-evidence.js`) runs `PANEL_MODELS` on the 104 labelled synthetic pieces and writes `out/evidence/panel-<date>.{json,md}`: per-model verdict accuracy, credibility AUC, prestige and wording shifts, set-asides, kappa between models and with the rules judge, and the panel's final-decision accuracy. `--stand-in` uses two deterministic stand-ins (fair, prestige-biased) to show the harness tells them apart. | logged by John |
| 3.1 | Dec 19, 2026 | Every action says which tables it reads and writes, and which actions it connects to (REQ-030; all versions).
- **Shape:** `GET /api/admin/meta` actions gain `data: { reads: [table], writes: [table], how: "traced" | "declared" | "traced and declared" | "none" | "unknown", note? }` and `connects: { affects: [action id], affectedBy: [action id] }` (API actions only; same module first). The response gains `tables: { <table>: { readers, writers } }` and `coverage.data: { traced, declared, none, unknown, mapBuilt }`.
- **Where it comes from:** the codebase map (`modules/codemap/scan.js`, built by `npm run build`) now follows a route's calls across files: requires, destructured requires, the services server.js hands modules (harvester, audit…), `exports.x =` and object methods, four calls deep. An action the map can't trace declares `data: { reads, writes, note }` or `data: { none: "why" }` in its actions.js; a "none" the code contradicts fails the capabilities unit.
- **Page:** the control room's action list shows Writes, Reads, how it's known, "Changes what these show" and "Changed by"; a table chip or `table:name` in the search lists everything that touches that table.
| 3.0 | Dec 10, 2026 | Predict and confirm before any model call; nothing but the site's fetch runs by itself (all versions).
- **Gate:** `lib/spend.js` with prices only from `lib/prices.json` (local models and OpenRouter `:free`, $0). `lib/providers.js` refuses every request unless the run's plan (models, calls, most tokens, dollars) was confirmed with `SPEND_CONFIRM=<code>`; calls stop at the confirmed number. `scripts/watch.js`, `advise.js`, `panel-evidence.js` and `lab.js explore --provider` print their plan first and carry on without models when it isn't confirmed.
- **Schedules:** `.github/workflows/daily.yml` has no schedule: a person starts it, with an optional `confirm_code` input. The Vercel fetch stays daily (REQ-001). The scheduled agent task is switched off.
| 2.9 | Dec 10, 2026 | Review findings one by one, and failure cases (REQ-027, REQ-029; extended and research versions).
- **Table:** `review_cases(id, doc_id → review_docs ON DELETE CASCADE, field, label, source, wrong, fixed, reason, lesson, proposal, created_by, created_at)`, newest 2,000 kept, pruned with its review.
- **Routes (signed in):** `GET /api/review/docs/:id/report` → `{doc, fields: [{id, group, label, type, value, kind: input|looked|missing, quote?, from?: {source, call?, record?}}], cases, reasons}`; `POST /api/review/docs/:id/cases {field, reason, right?}` → `{case}` (the server takes the field's label and value from the stored review and writes the lesson and a proposed synthetic benchmark item; unknown fields or reasons are 400; one case per person per finding, a repeat returns `{case, existing: true}`); `GET /api/review/cases` → the latest 50, each with `seen`: how many different people marked the same finding (stable id, e.g. `check:uncertainty`) wrong for the same reason.
- **Block and view:** `ExtractionReview` (props: `judge`, `docs[{id, title, short?, meta?, text?, href?, fields[]}]`, `cases[]`, `reasons[{label, lesson}]`, `saveTo` only `/api/review/docs/{id}/cases`); view `review-extraction` at `/m/view?name=review-extraction`. Failure cases never change a judging rule.
| 2.8 | Dec 10, 2026 | One daily pipeline (REQ-001, REQ-008, REQ-028; all versions). **Needs both partners' OK: it changes `vercel.json`.**
- **Cron:** the four daily Vercel fetch crons (`/api/cron/fetch?slot=0..3`, row 0.5) become one, `/api/cron/fetch` at 01:07 UTC. Same route, same response; `slot` was never read. Trade-off: stories are at most about a day old instead of about 6 hours, and on weekends only the Vercel fetch runs.
- **Catch-up:** `scripts/harvest.js` fetches only sources still due after that run (10-minute budget, outside Vercel's 60 seconds), only when `DATABASE_URL` is set. Its `fetch_runs` rows carry `trigger = 'pipeline'`.
- **Catch-up output:** one JSON line, `{trigger: "pipeline", sources, ok, errors, stored, notReached, ms, failed: [source name, …up to 10]}`, or `{skipped: true, reason}` without a database. A budget of 0 starts no fetch.
- **Names:** each scheduled job and pipeline stage has one id (`vercel-fetch`, `daily-pipeline`, `catch-up`, `paper-watch`, `quality`, `advise`, `checkin`, `reports`, `full-check`, `agent-daily-task`) used in workflow step names, `modules/project/sync.json` (`id`, `aliases`; sync keys unchanged) and [SCHEDULE.md](SCHEDULE.md), which lists old names as aliases.
- **Workflow:** `.github/workflows/daily.yml` replaces `paper-watch.yml` and `daily-check.yml`: weekdays at 02:41 UTC, after arXiv's daily announcement and the Vercel fetch; catch-up, watch, quality, advisor, check-in, then the full check. Pushes to feature/ and fix/ branches run the check alone, with no secrets.

**Done means:** a classmate can sign up on the live site, see a grouped, tagged feed from at least 8 sources, and vote on and save stories that are still there the next time they sign in.

## Phases and gates

1. **Plan:** working agreement, spec and contract emailed to Paul by Nov 11. *Gate: Paul OKs the spec.*
2. **Core build:** accounts, sources, grouping and tags, votes, saves, agent log. *Gate: must-haves pass.*
3. **Deploy and share:** live URL with class accounts open, at least 2 weeks before our presentation. *Gate: class feedback in.*
4. **Polish and present:** weekly brief, lists, fixes from feedback, agent log complete.

The presentation date sets phases 3 and 4; we'll fill in exact dates once Paul confirms it.

## Acceptance criteria (the must-haves)

- [ ] A visitor can create an account; passwords are hashed; a session lasts across visits.
- [ ] At least 8 sources across at least 5 kinds (papers, lab, research org, forum, newsletter, academic, community) are fetched on a schedule. None are Twitter/X.
- [ ] One paper or announcement seen in several sources shows as one story listing every source.
- [ ] Every story has at least one topic tag or is marked untagged; each tag shows the words that matched.
- [ ] Votes and saves are stored per user and survive sign-out and redeploys.
- [ ] Users only edit or delete what they created; the server enforces it, not just the UI.
- [ ] The Agent log page lets each partner add, edit and export their own entries.
- [ ] The app is live at a public URL and shared with the class at least 2 weeks before our presentation.

## Integration milestones (decision points)

| # | Milestone | Proves the parts fit when | Decision |
| --- | --- | --- | --- |
| M1 | Contract approved | Both boxes in the change log are ticked | Freeze v1.0; build starts |
| M2 | Ingestion writes to the shared schema | The sample feeds load and `GET /api/stories` returns grouped, tagged stories | Build the UI against real data, not mocks |
| M3 | UI on the live API | Two test users vote and save, and see each other's votes counted | Cut should-haves if behind |
| M4 | Deployed and shared | A classmate signs up on the public URL | Open to the class |

## Data models

Hosted Postgres in production (Vercel functions can't keep a SQLite file between requests); SQLite locally and in tests, through the same queries (`lib/db.js`). Matt owns the schema. Ingestion code writes only to the three story tables.

| Table | Fields (type) | Written by |
| --- | --- | --- |
| users | id int, username text unique (case-insensitive), display_name text, pass_hash text, is_admin bool, disabled bool | API |
| sessions | token text, user_id int, expires_at bigint (ms) | API |
| sources | id, name, kind (papers, lab, research-org, forum, newsletter, academic, community, news, policy), format (rss, arxiv, hf-daily, jsonfeed, hn-algolia, semantic-scholar), url unique, status (active, paused, pending, rejected), last_ok, last_error; harvest settings and state: interval_minutes (default 360), max_items (default 50), etag, last_modified, failures, next_due_at, verified, from_catalog | API (admin); the harvester updates fetch state |
| stories | id, title, url, summary, authors, published_at ISO, first_seen ISO, topics JSON, orgs JSON, hidden bool, hidden_reason, significance int 0–100, analysis JSON | Ingestion (`lib/analysis.js` computes significance and analysis); `hidden` by admins only |
| story_keys | key text (arxiv:…, url:…, title:…), story_id | Ingestion |
| story_links | story_id, source_id, url, title, published_at | Ingestion |
| votes, saves | user_id, story_id | API |
| notes | id, user_id, story_id, text, private bool | API |
| lists, list_items, follows | list: id, owner_id, title, public bool; items: list_id, story_id, note | API |
| agent_log, agent_log_saves | entry: author_id, session_date, went_wrong, caught_how, fix, link, status; saves: chars typed, pasted, active ms | API |
| fetch_runs | id, source_id, trigger (cron, schedule, admin, pipeline), started_at, finished_at, status (ok, not_modified, error), items, stored, error, duration_ms; newest 2000 kept | Harvester |
| admin_audit | id, admin_id, action, target, detail, at | Admin API |
| project_issues | id, number unique (shown as SI-n), title, description, status (backlog, todo, in_progress, in_review, done, canceled), priority 0–4 (none, urgent, high, medium, low), assignee_id (admins only), creator_id, milestone_id, labels JSON, due_date YYYY-MM-DD, sort_order, created_at, updated_at, completed_at | Project API |
| project_milestones, project_comments, project_activity | milestone: name, description, target_date; comment: issue_id, author_id, body; activity: issue_id, actor_id, action, detail, at | Project API |
| story_entities | story_id, kind (benchmark, person), entity (ontology id), value real (reported score), unit (% or hours) | Ingestion |

All timestamps are ISO 8601 UTC strings (`2026-11-04T19:30:00Z`). A story's `topics` field is a list of `{"id":"reasoning","label":"Reasoning","matched":["chain of thought"]}`, so the UI can always show why a tag was applied.

**Ingestion interface.** Each feed item is normalized to `{title, url, summary, published, authors[], score?}` and stored with `addItem(item, sourceId)`. That function owns grouping: an arXiv id beats a URL, and a URL beats a normalized title.

## API

JSON over HTTPS. Requests send `Content-Type: application/json`.

| Method and path | Request | Response (200) |
| --- | --- | --- |
| POST /api/signup | `{username, password, displayName}` | `{user:{id, username, name, admin}}` + session cookie |
| POST /api/login, /api/logout | `{username, password}` | `{user}` / `{ok:true}` |
| GET /api/me | none | `{user}` or `{user:null}` |
| GET /api/stories | query: `topic, kind, org, q, days, saved=1, sort=top\|new\|votes\|signal, benchmark, person, min, offset` | `{stories:[{id, title, url, summary, topics, orgs, votes, voted, saved, notes, sources:[{name, kind, url}], nsources, significance, analysis}]}`, 40 per page |
| GET /api/stories/:id | none | `{story, notes:[…], lists:[…], inPublicLists:[…]}` |
| POST /api/stories/:id/vote, /save | none | `{voted, votes}` / `{saved}` (toggles) |
| POST /api/stories/:id/notes | `{text, private}` | `{ok:true}` |
| POST /api/stories | `{url, title, summary?}` (submit a link) | `{id}` |
| GET, POST /api/lists; GET /api/lists/:id | `{title, description, public}` | `{lists}` / `{id}` / `{list, stories}` |
| PUT /api/lists/:id/items/:storyId | `{note}` or `{remove:true}` | `{ok:true}` |
| GET /api/sources; POST /api/sources/suggest | `{name, url, kind, format}` | `{sources}` / `{ok, status}` |
| GET /api/brief | query: `week=YYYY-MM-DD` | `{spec, week}`: a json-render spec |
| GET /api/capabilities | query: `days=7\|30\|90` | `{areas:[{id,label,now,prev,top}], benchmarks:[{id,label,measures,mentions,best,latest}], people, orgs, signals:[story], watchlist}` |
| GET /api/modules (admins) | none | `{modules:[{id, version, description, requires, contributes}], points:[{id, owner, contributions}], views}` |
| GET /api/ui/catalog · POST /api/ui/validate | `{spec}` (validate) | `{blocks, actions, prompt, jsonSchema}` · `{ok, issues:[{path, message}], elements}` |
| GET /api/ui/views · GET /api/ui/views/:name | query passed to the view's builder | `{views:[{name, title, description, admin, module}]}` · `{view, spec}` (validated json-render spec) |
| GET /api/judges · POST /api/judges/:id/run (admins) | `{title, criteria:[{id,label,weight}], entries:[{id,label,link?}], scores:{entry:{criterion:{score 0-10, evidence}}}, external?:{recommendation, rationale, ranBy, runAt}}` | `{judges, sample}` · `{result:{judge, method, criteria, totals, ranking, margin, warnings, recommendation, agreement?}, spec}` |
| GET, POST /api/agent-log; PUT /api/agent-log/:id | `{went_wrong, caught_how, fix, link, typedDelta, pastedDelta, activeDeltaMs, submit?}` | `{entries}` / `{entry}` |
| GET /api/cron/fetch | header `Authorization: Bearer $CRON_SECRET` (sent by Vercel Cron) | `{trigger, sources, ok, errors, stored, notReached, ms, report:[…]}`; harvests only sources that are due |
| `/api/admin/*` (admins only, 403 otherwise) | overview; sources (list, test, discover, add, edit, delete, harvest one); harvest (due or all); runs; catalog and catalog/enable; opml export and import; users (admin, disabled); stories (hide, unhide); shared notes (delete); ontology; retag; audit | See `lib/admin.js`. Every change writes an `admin_audit` row. Admins can't read others' agent log drafts. |
| `/api/admin/project/*` (admins only) | meta; issues (list with filters `status, assignee=me\|none\|id, priority, label, milestone, q, sort=manual`; create; get by number; update; delete); comments; milestones; activity; starter (loads lib/project-starter.json into an empty tracker) | See `lib/project.js`. Field changes are written to `project_activity`. |

## Auth

Passwords are hashed with scrypt; sign-in sets an httpOnly session cookie that lasts 30 days. Every route except sign-up, sign-in and `/api/me` needs a session. The first account becomes the admin, who approves sources. Users can change only what they created (notes, lists, their own agent log entries), and the server checks this on every write.

## Rules

- **Errors:** every failure returns `{"error":"<a sentence a person can act on>"}` with 400 (bad input), 401 (not signed in), 403 (not yours), 404 (not found) or 429 (too many requests). 500 never includes internal details.
- **Mock data:** both of us develop against the synthetic sample feeds in `test/fixtures` and made-up users. Mock records are labelled "Sample" and never reach the live site.
- **Schema ownership:** Matt owns the schema. Changing a table or an API response shape means a pull request both of us approve, plus a new row in the change log above.
- **Twitter/X:** not a source, and submitted links to it are refused.

## Changes

Both partners approve every change, and each one gets a row in the change log with its date. Breaking changes bump the major version (1.0 → 2.0).

## Mini bake-offs

For a choice with two candidate builds:

1. Write a one-paragraph shared spec and its acceptance tests.
2. Agree on the comparison criteria and their weights before either of us builds (for example correctness on the tests, speed, code size, how well it fits the API above).
3. Both builds must meet this contract's API and data models; only the internals may differ.
4. CLEF or JEV scores both and recommends one, or a merge.
5. We both approve or override, and log the decision, its scores and our reason as a new version row.
