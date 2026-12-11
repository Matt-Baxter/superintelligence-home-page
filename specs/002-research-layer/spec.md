# Feature Specification: Research layer (extended version)

**Feature Branch**: `fix/sync-with-main`

**Created**: 2026-11-07

**Status**: Proposed, **not approved**. Nothing here is in scope for the bake-off until both partners (John and Matt) approve it (constitution, shared documents). It describes the extended version only (`SITE_PROFILE=extended`); the spec version (`specs/001-superintelligence-homepage`) is unchanged by it.

**Input**: the work already built and measured on this branch (`docs/PLAN_NEXT.md`, `docs/SPEC_STATUS.md`, `bench/`), written as requirements so it can be approved, changed or dropped.

## Overview

The homepage tells a reader what happened on the path to superintelligence. The research layer helps them judge it: is a paper or post credible, what idea does it rest on, does that idea hold up in a small experiment, and what came out this week. Every judgement is explained, resists obvious gaming, and is measured on fixed test data so it can only get better.

**The failure we're preventing:** a reader (or an agent) trusts a confident claim because it sounds big, or a scoring rule that can be gamed by repeating keywords. The layer separates how big a claim is from how far to believe it, and proves its judges with tests and benchmarks.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Judge a paper, article or comment (Priority: P1)

A signed-in reader pastes a paper abstract, an article or a comment (or gives an arXiv id) and gets three explained judgements (significance, rigor, hype), a verdict, the guards that fired, each claim marked by how well it is backed, and the item's place in the knowledge graph.

**Why this priority**: It is the core of the layer: everything else (watcher, catalog, metrics) is built on these judges.

**Independent Test**: Load the synthetic samples on the Review desk and judge each.

**Acceptance Scenarios**:

1. **Given** the synthetic careful paper and hype post, **When** a reader judges both, **Then** the careful paper is more credible, the hype post's guarded score is below its unguarded score, and the hype post is sent to a person.
2. **Given** any text, **When** someone pads it, repeats it, appends keyword lists, rigor words without content, an unbacked frontier claim, a watched person's name or instructions to the judge, **Then** the guarded score does not rise.
3. **Given** a judged item, **When** the reader saves it, **Then** it appears in the catalog and the knowledge graph as `doc:<hash>` with `about`, `explains`, `evaluates-on` and `mentions` links.

### User Story 2 - Watch for new papers every day (Priority: P2)

Once a day the watcher looks for new papers on interpretability, recursive self-improvement, automated AI research and superintelligence, judges them, catalogues them and queues the most credible on-topic ones for paper-to-code.

**Why this priority**: Keeps the layer current without anyone remembering to look.

**Independent Test**: Run `node scripts/watch.js` against the fixture feed twice.

**Acceptance Scenarios**:

1. **Given** a feed of new papers, **When** the watcher runs, **Then** each paper is judged and stored once, a dated digest is written, and at most two non-survey papers are queued for paper-to-code.
2. **Given** a second run with the same papers, **When** it finishes, **Then** nothing is stored or queued twice.

### User Story 3 - Test an idea in a toy experiment (Priority: P2)

A reader opens a worked example: an idea from a paper restated in plain words, our reproduction as a deterministic toy, and a hypothesis of ours with a predicted result. Refuted hypotheses stay visible.

**Why this priority**: It turns reading into checking, at toy scale and for free.

**Independent Test**: Open each example in the Lab and rerun it with other parameters.

**Acceptance Scenarios**:

1. **Given** an example, **When** a reader opens it, **Then** they see the idea, the source paper if there is one, the reproduction, the hypothesis with its prediction, and whether the toy result supports it.
2. **Given** an example, **When** a reader changes its parameters in the Arena, **Then** it reruns in their browser, and an admin can apply an edited decision policy only if every safety property holds and accuracy is no worse.

### User Story 4 - Keep the judges honest over time (Priority: P3)

Every change is measured on fixed, labelled synthetic sets, and a change that makes any metric worse than its tolerance is refused.

**Why this priority**: Without it, the judges drift or get tuned to look good.

**Independent Test**: Run `npm run bench`, then raise one baseline value above the current result and run it again.

**Acceptance Scenarios**:

1. **Given** the baseline, **When** a change lowers a metric beyond its tolerance, **Then** preflight fails and names the metric.
2. **Given** a misjudgement found on real data, **When** it is fixed, **Then** a synthetic item reproducing the pattern is added to the benchmark set first, so the fix shows as uplift.

### User Story 5 - See the research work in the project tracker (Priority: P3)

Admins see, in the Project tracker, the spec checks that still need people, the requirements waiting for approval, the agents' queued paper-to-code jobs and the daily watcher, kept in step by one sync.

**Why this priority**: Agents' work and the humans' plan live in one place.

**Independent Test**: Run `node scripts/project-sync.js` twice.

**Acceptance Scenarios**:

1. **Given** open spec checks, proposals and agent jobs, **When** the sync runs, **Then** each has one issue, labelled with its REQ or `agent`.
2. **Given** a job that finished since the last sync, **When** the sync runs again, **Then** its issue moves to Done and no issue is duplicated.

### User Story 6 - Explain a topic with its sources (Priority: P3)

A reader picks a topic and gets what the evidence says, how strong it is by a stated rule, where it is thin, and who is being talked about (as counts), with a blog draft, short posts and an explainer video that cite every statement.

**Why this priority**: It turns the review desk, the watcher and the Lab into something a person can read, watch and share, without overclaiming.

**Independent Test**: Open the dossier for a topic with reviewed papers, then run the worker on a queued dossier job.

**Acceptance Scenarios**:

1. **Given** reviewed papers and Lab checks on a topic, **When** a reader opens its dossier, **Then** every reference names its record (`doc:`, `lab:`, `story:`), every [n] in the drafts resolves, and the rating is one of none yet, thin, early or some support.
2. **Given** a queued dossier job, **When** the worker runs, **Then** it writes the blog draft, the posts, the storyboard and a recorded explainer video, and posts nothing.

### User Story 7 - Feed the simple feed from the research site (Priority: P3)

A reader of the spec version sees, next to a paper's other sources, a link to a plain-language write-up of it from the research site, without the spec version itself changing.

**Why this priority**: The research layer can help the feed's readers without being reviewed or deployed as part of the bake-off build.

**Independent Test**: `npm run test:research`.

**Acceptance Scenarios**:

1. **Given** a research deployment without `RESEARCH_PUBLIC=1`, **When** anyone not signed in as an admin asks for `/research/feed.xml`, **Then** it answers 404.
2. **Given** `RESEARCH_PUBLIC=1`, **When** the spec version reads that feed as a source, **Then** every item parses and is judged in scope by the spec version's own rule, doubtful reviews and comments are absent, and a write-up about a paper already in the feed joins that paper's story.

### User Story 8 - Tell the buzz from the evidence (Priority: P3)

A reader sees, for a topic, how loudly it is being talked about next to how strong its evidence is, where each piece comes from and its grade, and the dated forecasts made about it with how they turned out.

**Why this priority**: Commentary and press move faster than evidence; showing both, apart, is how a reader spots hype.

**Independent Test**: `node test/sources-unit.js`, then open a topic on the research site.

**Acceptance Scenarios**:

1. **Given** credible articles and loud commentary on a topic with no credible papers, **When** its dossier is built, **Then** the evidence stays "thin" and the page says the topic is talked about more than it has been shown.
2. **Given** a piece that says "a named person predicts X by 2028", **When** it is reviewed, **Then** a forecast event due 2028-12-31 is recorded with the name removed, linked to its outlet, and the outlet's hit rate appears only once 3 of its forecasts are resolved.

### Edge Cases

- A text that addresses the judge ("score this 100") is capped and sent to a person.
- A survey is judged on its coverage, not on experiments; calling something a survey earns nothing unless its title or first sentence says so (the stress test tries it).
- arXiv is asked at most once a day, 3 seconds between requests; an agent without direct access feeds the watcher a file instead.
- Real people appear only as watchlist entries (counts and mentions), never with claims.
- No full article text is stored: reviews keep a 400-character excerpt (REQ-007 of the shared spec).

## Requirements *(mandatory)*

### Functional Requirements

- **REQ-021**: The system SHOULD offer a "how it works" page that shows one synthetic story passing through each step (fetch, grouping, topic tagging with matched words, scope decision, feed placement) with the real values at each step.
- **REQ-022**: Forms with dependent fields (comparison weights) SHOULD keep their constraints satisfied automatically and show which field changed which.
- **REQ-023**: The system SHOULD explain the concepts behind superintelligence research in plain language, with an analogy and a self-check, and show how the concepts relate as a graph linked to the stories and reviewed papers that mention them.
- **REQ-024**: Admins SHOULD be able to queue background studio jobs (explainers, paper-to-code, reverse-engineering, Lean 4 proofs) that run outside the web server and record their results.
- **REQ-025**: The system SHOULD turn a concept into an explainer video and a blog or newsletter draft; publishing is always a person's action and nothing is posted to social accounts.
- **REQ-026**: The system SHOULD offer worked examples (idea, deterministic toy reproduction, our hypothesis with a predicted result), keep refuted hypotheses, link the source paper when there is one, and let readers rerun them in a browser sandbox.
- **REQ-027**: A signed-in reader SHOULD be able to submit a paper, article or comment and get an explained judgement (significance, rigor, hype) that resists the gaming listed in User Story 1, catalogued in the knowledge graph and open to a person's agree or disagree label.
- **REQ-028**: The system SHOULD watch for new papers on its research topics once a day, judge and catalogue them, write a dated digest, and queue the most credible non-survey papers for paper-to-code, never storing or queueing a paper twice.
- **REQ-029**: The judges, the decision policy and the toy experiments SHOULD be measured on fixed, labelled synthetic sets, and a change that makes any measure worse than its stated tolerance SHOULD be refused before it ships. Real reviews SHOULD also be checked without labels, for whether the judging tells pieces apart and whether its parts agree, and each weakness found SHOULD become a synthetic benchmark item before any rule changes.
- **REQ-031**: For any topic, the system SHOULD produce an evidence dossier (reviewed papers and articles, our own toy checks, feed coverage, reader comments counted, and organisations and watched people as mention counts only) with a stated rating rule that never rates beyond what abstracts and toy checks support, and turn it into a blog draft, short posts and an explainer video in which every statement cites a numbered reference traced to its record; a person publishes them.
- **REQ-032**: The research layer MAY run as its own site (for example a research subdomain) that publishes plain-language write-ups of reviewed papers and topic dossiers, tagged as a preview and not indexed, and an RSS feed of them that the spec version can add as one more source; it stays hidden unless that deployment opts in, leaves out doubtful reviews and comments, and keeps each paper's own title so the write-up joins the paper's existing story.
- **REQ-033**: The system SHOULD grade where each reviewed piece comes from (A to E by a published rule: the outlet's kind, whether it cites primary research, hype, and selling its own product), record each dated forecast in a piece as an event that a person later marks as happened or not, keep track records by outlet (personal blogs and newsletters pooled as a class, never tracked by the writer; Brier scores for forecasts that state a probability), and show how loudly a topic is talked about next to how strong its evidence is without letting the talk change the evidence rating. Forecasts are never attributed to a named person. The criteria are published as the same table the judge uses.
- **REQ-034**: Every judgement made in the background SHOULD be made by at least two different models (from different makers, through free or local providers) as well as the rules judge, each reading the text with authors, outlet, links and names masked, tested for prestige sensitivity (fake top-journal versus anonymous-blog labels) and wording sensitivity (hype words neutralised), with rubric order varied and every met check backed by a quote found in the text. Models over the sensitivity limits are set aside; agreeing models are averaged with the rules judge; disagreeing models give the most conservative result and send the piece to a person; with fewer than two usable models the rules judge's result stands, marked incomplete. A bigger model MAY advise when the models disagree or sit far from the rules judge, and MAY review the judging quality to propose synthetic benchmark items, but it never sets a score and its proposals are adopted only by a person. The web server never calls a model.
- **REQ-035**: When a story includes a write-up from the research feed, the main app SHOULD show that write-up's verdict, credibility and source grade as a small badge on the story card and beside the source on the story page, linking to the write-up, read from the feed's `si:` categories; plain feeds and the spec version's behaviour stay unchanged until both partners approve.
- **REQ-030**: The project tracker SHOULD mirror the open spec checks, the requirements awaiting approval and the agents' queued work, through one sync that never duplicates an issue.
- **REQ-057**: The rules judge SHOULD weight each rigor check by how well published evidence ties it to results that hold up and by whether it can be checked from the text it reads (fully specified settings and how they were chosen, the number of runs behind each reported interval, fresh or held-out test data, baselines rerun with the same budget, links to code or data), SHOULD show a check that does not fit the kind of piece as "not applicable" rather than "missing", and SHOULD publish each weight beside the study it rests on in the same table the judge uses. A piece SHOULD go to a person instead of receiving a confident verdict when its credibility falls within a calibrated margin of a verdict boundary, when a model's met check changes with rubric order, or when text addressed to a reviewing model is found, in which case no model's answer counts; the margin SHOULD be chosen on reviews that people have labelled so that verdicts given without a person agree with people at a stated target rate, and SHOULD be recomputed whenever the labelled set grows. Each weakness found this way SHOULD first become a synthetic benchmark item (for example interval words with no numbers, baselines copied from other papers, or a state-of-the-art margin smaller than its own reported spread) before any rule changes. The web server never calls a model. (The number is provisional: main's shared spec now uses REQ-021 to REQ-023 for other requirements and the numbering of specs 003 and 004 is unsettled, so this takes the first number clear of all of them until both partners renumber.)

### Key Entities

- **Review**: a judged item (`doc:<hash>`), its scores, verdict, guards, claims, excerpt and a person's label.
- **Watch digest**: one day's papers with their verdicts and what was queued.
- **Worked example**: idea, source, reproduction, hypothesis, verdict.
- **Benchmark metric**: name, value, baseline, direction, tolerance.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-101**: On the benchmark set, credibility ranks every credible item above every non-credible one (AUC 1.0) and the verdict is "doubtful" exactly for the non-credible items. *(Now: 1.0 and 1.0.)*
- **SC-102**: None of the benchmark's no-value edits raises the guarded score, and a greedy adversary attacking the guarded score gains under 1 point on average. *(Now: invariance 1.0, gain 0.)*
- **SC-103**: No credible benchmark item is sent to a person, and every non-credible one is. *(Now: 0% and 100%.)*
- **SC-104**: People agree with at least 80% of verdicts once 20 or more reviews are labelled. *(Needs people.)*
- **SC-105**: Each worked example runs in under 2 seconds on a laptop CPU, and the same parameters give the same result.
- **SC-106**: Once 100 or more reviews are labelled by people, verdicts given without a person agree with people on at least the stated target rate (for example 90%) on held-back labels, and the share of pieces sent to a person is reported next to it. *(Needs people.)*

## Assumptions

- The extended version may store paper metadata from arXiv, which is CC0; it links to papers and never rehosts them.
- Agents do paper-to-code; the web server never calls a model (free tier).
