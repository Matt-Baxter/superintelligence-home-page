# Benchmarks

`npm run bench` measures the judges on fixed, synthetic, labelled sets and compares every metric with `baseline.json`. Preflight runs it and fails when a metric gets worse than its tolerance, so every change has to keep or raise the numbers (a ratchet).

- `review-set.json`: 18 labelled synthetic items for the Review desk (8 credible, 10 not: hype, keyword stuffing, prompt injection, an uncited calm blog, a withdrawn paper, interval words with no numbers and copied baselines, a margin inside its own spread, and a note addressed to AI reviewers; one credible item is a labelled control). Add an item whenever a mis-judgement turns up. Never edit an item to make a score pass.
- The **review** metrics:
  - **Ranking:** how well credibility and the guarded score rank credible items above the rest (AUC).
  - **Verdicts and flags:** verdict accuracy, how many non-credible items are sent to a person, and how many credible ones are sent by mistake.
  - **Invariance:** 108 edits (6 per item) that add nothing must not raise the score.
  - **Adversary gains:** how much two greedy adversaries gain, one attacking the unguarded judge and one attacking the guarded judge.
- The **lab** metrics: intent-policy accuracy on two held-out draws (so tuning to one seed shows), and its safety properties.
- The **analysis** metric: scope accuracy on the labelled spec fixtures (REQ-003).
- `fix-cases.json`: every error found and fixed on John's combined branch (28 cases: code, test and process), each with what went wrong, why, the fix, a one-line lesson, its REQ and the check that guards it. `test/fix-cases-unit.js` (in preflight) replays each case that can run on its own and fails if a guard check is deleted. `npm run fix-cases` prints them as JSONL training or few-shot examples (`-- --lessons` for the checklist, `-- --kind code|test|process` to filter). Add a case whenever a fix lands. These are technical records, not the agent log, which the humans write themselves.
- `history.jsonl`: one line per recorded run (`npm run bench` or `--update`), last 100 kept. Its first line is the Review desk as first committed; the next lines are after the anti-gaming fixes.

Update the baseline (`npm run bench -- --update`) only for an uplift or an explained trade-off, and say which in the commit message.
