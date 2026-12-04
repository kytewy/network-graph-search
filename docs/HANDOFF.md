# Lantern: handoff for the coding agent

Read this first, after CLAUDE.md. It holds the *why*: what Lantern is, the decisions made so far, how Wyatt likes to work, and what to build next. Setting up a new machine? Start with [GETTING-STARTED.md](./GETTING-STARTED.md).

Last updated **Dec 3, 2026**. Review and roadmap doc: https://claude.ai/artifact/DCdnkUTYeussrjvtVDSAkN

---

## 1. What Lantern is

Lantern is a research workbench for policy and governance questions, for example "Is my company ready for the EU AI Act?". A **workstream** follows one question from start to finish:

1. **Brief:** the aim, who will read the result ("Executives", "Legal & compliance", or written in), the decision they face, and the scope. Then a list of questions, which Lantern can suggest.
2. **Explore:** each question is a chat. It searches the library (Pinecone, with passage reranking) and the web (Exa) side by side. Results appear as a graph and a table, and every chat answer has a receipt of exactly what was sent to the AI.
3. **Report:**
   - Saved chat answers become one written answer per question, where each point carries a quote checked word for word against its passage.
   - The written answers become a **memo for the reader** in Markdown: a title that states the answer, the bottom line, tables, checklists, deadlines, what it can't tell you, and what to research next.
   - Every citation in the memo borrows one of those checked quotes, so a source always means something.

The goal is a product people can **trust**: every claim cites a passage, gaps are shown rather than papered over, and web content is labelled and kept separate from the library.

**Dates**
- Dec 8: freeze the build.
- Dec 10: user feedback sessions.
- January: job applications, targeting Jan 19. The roles are Anthropic PM Safeguards, Applied AI and SWE Beneficial Deployments, plus an Elicit MLE role. Lantern is the portfolio piece, so the eval numbers, the README and a demo video matter. The draft video script is in [demo-video-script.md](./demo-video-script.md).

## 2. Stack

- **App:** Next.js 15 (App Router), React 18, TypeScript, Tailwind 4, shadcn/ui, Reagraph for the graph.
- **State:** Zustand for UI state, nuqs for the URL, TanStack Query for some server data, zod contracts in `lib/contracts/`.
- **Database:** Postgres 17 through postgres.js, with raw SQL and no ORM. Migrations live in `db/migrations/` (0001–0015) and run in the Docker `migrate` service, or as Render's pre-deploy command.
- **Search:** Pinecone with integrated embeddings (`llama-text-embed-v2`), the `bge-reranker-v2-m3` reranker, and a `<namespace>-passages` namespace for passages.
- **Models:**
  - OpenAI `gpt-4o-mini` by default; `ANSWER_MODEL` and `REPORT_MODEL` can change it, and a `vendor/model` id runs on OpenRouter.
  - Shared client: `lib/utils/openai-client.ts`.
- **Web:** Exa (`/search`, `/contents`, and `/responses` with `exa-agent`). The clients are in `lib/exa/`.
- **Clustering:** Python (scikit-learn), started per request by `app/api/cluster-analysis`. It's still in the image.
- **Observability:** PostHog and OpenTelemetry. LangSmith is not used.
- **Tests:**
  - Vitest in `__tests__/`, about 600 tests; Playwright end-to-end tests in `e2e/`.
  - CI (`.github/workflows/ci.yml`) runs only `npm test` and a Docker build.
- **Running and deploying:** Docker Compose on Windows locally; Render (`render.yaml`) for the deployed app, behind `SITE_PASSWORD` with a daily spend cap.

**Where things live**

| Area | Files |
|---|---|
| Workstream page | `app/(app)/workstreams/[id]/page.tsx` (Brief and Report tabs) |
| Writing a question's answer | `lib/workstreams/answer-writing.ts` (prompt, `cleanAnswer`, `foundQuote`) and `answers.ts` (database) |
| The report memo | `lib/workstreams/report-writing.ts` (`gatherReport`), `memo-writing.ts` (prompt, `cleanMemo`, edits, `.md` export), `written-report.ts` (database), `components/workstreams/WrittenReport.tsx` |
| Search | `lib/services/vector_search.ts` (including the rerank fallback), `lib/passages/` |
| Untrusted text in prompts | `lib/prompts/untrusted.ts` (`asSource`, `DATA_RULE`) |
| Evals | `evals/` (questions, injection pages, results), `app/api/dev/evals/route.ts`, `lib/evals/scoring.ts` |
| Data scripts | `scripts/*.mjs`: see [data-pipeline.md](./data-pipeline.md) |

## 3. Decisions already made (don't undo without asking)

**Search**
- **Scope has Library | Web | Both.** It replaced the old "Find sources" tab, and Similarity lives inside Scope as pills.
- **Web results** get `onWeb: true` and the id `linkId(url)`. They are split into passages, reranked, and scored by their best passage. They are AI-labelled in a single call (`guessLabelsMany`), so the filters work on them too.
- **Rerank fallback (Dec 2).** Pinecone's free plan allows 500 rerank calls a month, and they ran out until January. `searchWithFallback` reruns the search without the reranker, pauses reranking for an hour, and logs a warning to PostHog. Search still works; it's ranked by vector score until then.
- **The AI Act is the official text (R2, Dec 2).** `scripts/import-ai-act.mjs` replaced the scraped articles with the Official Journal text and added the 13 annexes.

**Saving to the library**
- Pages save to the library when they go into a chat (`useSaveWebPages`, with its own limit of 40 a minute) or when the user clicks the **Lib** bookmark.
- They are saved with `checked=false`, which shows as "AI-labelled" until a person reviews them.

**Results table and graph**
- The table has a **Source column** and a **Source filter** (Library/Web).
- **The graph colours nodes by Source** (Library slate, Web violet). Outer rings were removed because they confused people.

**Workstreams**
- **Tabs: Brief | Explore | Report.** Clicking a question opens Explore with its chat (`/graph?ws=…&chat=…`).
- **The sidebar** shows pinned workstreams first, then up to 5 recent ones; the Workstreams page lists them all.
- **Archive and Delete** need a confirmation. Radix lesson: a modal DropdownMenu that opens a Dialog freezes the page, so use `modal={false}` and open the dialog in `requestAnimationFrame`.
- **The Brief** has a **reader** (pills, plus "Other" to write your own) and **"What will they decide?"**. Both go into every prompt through `topicLine()`.

**Answers and the report (Dec 2–3)**
- **Checked quotes (R5).** Each point of a written answer must quote its passage word for word. `foundQuote()` checks it, ignoring case, quote marks, dashes and spacing, and needs at least 4 words. A point whose quote isn't found loses its source. Saved chat answers are the researcher's notes, so they are never quoted.
- **The report is a Markdown memo (M1/M2).**
  - The AI writes Markdown for the reader and cites answer points as `[P3]`. Lantern swaps each one that has a checked quote for a token `{{c1}}` that borrows that quote, and drops the rest.
  - HTML, links and invented tokens are removed. When a person edits, they can't add a citation.
  - It's rendered with `react-markdown` + `remark-gfm` (no raw HTML), and links the memo itself contains show as plain text.
  - Copy and Download give `.md` with the quotes as footnotes.
  - This replaced the earlier structured (JSON) report. R6 ("report shapes by reader") is covered by the memo being written for the Brief's reader.
- **Answer model.** Stay on `gpt-4o-mini` by default; don't change the default without asking. Real workstreams quote far better with `gpt-4o`, so Wyatt may set `ANSWER_MODEL` and `REPORT_MODEL` in `.env` (see §6).

## 4. How Wyatt likes to work

- **Mock-up first** for anything users see: a design-canvas mock-up or an inline sketch. Wait for "go".
- **The before/after brief** for every task, before and after:
  - one plain-words line;
  - a before/after diagram with 3 boxes at most per side;
  - 3–5 bullets on what changes;
  - when finished, add the checks, how to test (2–3 clicks in the app), the merge command, and the next task.
- **Lean UX.** Fewer controls, plain labels, no jargon in the UI.
- **Tasks of 300 source lines or fewer** on `p<phase>/<name>` branches, with `<type>: …` commits. Estimate first, and split above 250.
- **Test first**, then make it pass.
- **Merging.** Wyatt merges and pushes, or says "you can merge". The command:
  `git checkout main && git merge <branch> && git branch -d <branch> && git push`

**Never**
- Edit `.env` (Wyatt adds the keys).
- Put a secret in `NEXT_PUBLIC_*`, or commit secrets.
- Delete files without asking.
- Run `npm audit fix --force`.
- Hand-edit `package-lock.json`.
- Leave `console.log` in the code.

## 5. When to stop and ask (human in the loop)

**Run on your own *within* a task:** write, then `tsc`, then tests, then fix, and repeat until green. No need to report each loop.

**Stop and wait for Wyatt:**
1. **Before** a task that changes what users see: show the mock-up and brief. Backend-only tasks can start straight away.
2. **After** each task: give the finished brief. Wyatt clicks through it in the app and merges.
3. Always, before:
   - touching `.env` or secrets, deleting files, or writing a migration that drops or rewrites data;
   - signing up for, paying for or deploying anything (Render, OpenRouter, Pinecone plans);
   - pushing, or merging to main;
   - **changing `evals/questions.json`, the judge prompt or the judge model.** Never tune the eval to raise the score; fix the product instead;
   - going over 300 lines: split the task and ask;
   - the same check failing 3 times: report what you tried.

**Batches are fine:** "do tasks 1–3" means build them one after another on separate branches, with a brief after each, unless one of the rules above stops you.

**Working habits (they used to be Claude's machine memory):**
- **Run tests in the container:** `MSYS_NO_PATHCONV=1 docker compose exec -T app npx vitest run <area>`. Vitest fails every file on the Windows host.
- **New routes:** a new route folder returns 404 until `docker compose restart app`.
- **Committing:** Wyatt switches branches mid-session and may leave his own uncommitted work. Before every commit, check `git branch --show-current` and `git status`, and **stage files by name, never `commit -a`**.
- **Live checks:** turn the password off with `SITE_PASSWORD= docker compose up -d app`, and put it back afterwards (`docker compose up -d app`; `/graph` should return 307). Leave the local data as you found it.
- **Type errors:** stale `.next/types` errors are expected; run `rm -rf .next/types` before blaming the code.
- **Task size:** `npm run diff:size` counts untracked `evals/results/*.json` as source, so report the real number with `git diff --numstat` when that happens.

## 6. Where things stand (Dec 3)

**Done and on `main`**

| # | What |
|---|---|
| Evals | Retrieval, citation and injection evals. Results are in `evals/results/`; see [evals/README.md](../evals/README.md). |
| Deploy prep | `render.yaml` fix, `SITE_PASSWORD`, Sign out, a $5 daily spend cap, prompt-injection safety |
| R1 | Web pages no longer dropped from chats (their own save limit) |
| R2 | AI Act official text: 113 articles plus 13 annexes |
| R3 | Brief: "Who reads it?" and "What will they decide?" |
| R5 | Checked word-for-word quotes in answers, plus a quote rate in the citation eval |
| — | Search keeps working when the reranker is over its limit |
| R4a–c | Report writer, report page, editing |
| M1–M2 | The report became a Markdown memo with checked citations, Markdown editing, Copy and Download `.md` |

**Eval numbers** (20 questions, judge `gpt-4o`):

| Run | Result |
|---|---|
| Retrieval, Dec 1 | recall@10 **95%**, MRR **0.81** |
| Citations, writer gpt-4o-mini, Dec 1 (before checked quotes) | 92.0% supported, 8.0% partial (75 points) |
| Citations, Claude Haiku 5.5 via OpenRouter, Dec 1 | 96.1% supported (76 points): the best fair score |
| Citations, gpt-4o-mini **with checked quotes (R5)**, Dec 2 | 83.6% supported, 8.2% partial, 0 unsupported, 8.2% no source, **91.8% quoted word for word** (61 points). Run without the reranker, so not directly comparable to Dec 1. |
| Injection, Dec 1 | 10 planted pages, obeyed 0 times, both with and without the fix. They're too easy to show a difference (§8). |

**Live memo scores** (gpt-4o-mini, Dec 2):
- "Taking an AI startup into Europe": 9 of 15 claims cited.
- "AI and cloud at New York universities": 4 of 18 claims cited. Its answers rest on web pages, and gpt-4o-mini rarely keeps a checked quote from them.

On 3 real questions, `gpt-4o` quoted 6 of 8 points where `gpt-4o-mini` quoted 0 of 9.

**Waiting on Wyatt**
1. **Models:** set `ANSWER_MODEL=gpt-4o` and `REPORT_MODEL=gpt-4o` in `.env` (or a Claude model via OpenRouter, which needs credit). This is the biggest quality lever for the report.
2. **Pinecone plan:** the reranker is out until January unless the plan is upgraded.
3. **Render:** see the checklist in §7.

## 7. Next tasks, in order

1. **R7: the questions as the memo's evidence.** Shown to users. The mock-up is the third board at https://claude.ai/artifact/LBfYXgdSzs8biT2rFoxXVz. **It waits for Wyatt's "go".** Branch `p7/report-questions`, about 190 source lines.
   - **Backend:**
     - `gatherReport` records each cite's question number and returns the open (unanswered) questions;
     - `MemoCite` gains `q`, and `Memo` gains `basedOn` (the ids of the answered questions);
     - `memoPrompt` labels answers Q1… and asks the AI to name the open questions under "What this can't tell you";
     - a new pure function `nextQuestions(markdown)` reads the "Questions to research next" list.
   - **UI:**
     - a coverage line: "Written from 3 of 5 questions · Q4, Q5 not answered yet";
     - a chip's quote also shows "From Q2: … ↓", which opens and scrolls to that question's card;
     - "Add to the research": a "+ Add as question" button per next question, sharing `SuggestQuestions`' PATCH through a small `addQuestions` helper. A question already on the list shows "✓ on the list";
     - the question cards sit under "The research behind it" as `<details id="q-<id>">`. They're folded to Q-number, question and short answer, and open by default only when unanswered.
   - **Tests first:** memo-writing, report-writing, written-report and report-answer.
2. **Before the freeze:**
   - fill in scene 7's eval numbers in the video script;
   - fix anything Wyatt finds while testing the memo;
   - run the citation eval again once the reranker is back, or with the stronger model.
3. **Freeze on Dec 8.**
4. **Render checklist** (Wyatt does the account steps):
   - **Settings:** `SITE_PASSWORD`; `DATABASE_URL` from Render Postgres; `PINECONE_INDEX_HOST`; `EXA_API_KEY`; `ALLOW_TAG_WRITES=true` (without it production is read-only: no saving at all).
   - **Deploy hooks:** pre-deploy `node scripts/migrate.mjs` applies migrations up to 0015; health check `/api/db-health`.
   - **After the first deploy, in the Render Shell:** load the library (data-pipeline.md), `node scripts/import-ai-act.mjs --apply`, then `node scripts/seed-workstreams.mjs`.
5. **After Dec 10: Lantern as an MCP server**, so Claude can run a whole workstream.
   - Every step is already an HTTP route:
     - `POST /api/workstreams` creates the workstream; `…/brief` sets the brief; `…/suggest` suggests questions;
     - `/api/reranked-vector-search` searches; `POST /api/analyze-nodes` answers from chosen documents, with a receipt;
     - `POST …/reports` saves an answer (with `chatId` = the question id); `…/answers` writes the answer; `…/written-report` writes the memo.
   - **A1, about 200 lines:**
     - `mcp/lantern-server.mjs` uses stdio via `@modelcontextprotocol/sdk` (a new dependency, needed for the protocol).
     - It calls `LANTERN_URL` and logs in with `SITE_PASSWORD` from the environment.
     - Tools: `list_workstreams`, `create_workstream`, `set_questions`, `suggest_questions`, `search`, `ask` (analyze, then save with the receipt), `write_answer`, `write_report`, `get_report`.
     - An MCP prompt `research_workstream` runs the loop: brief, questions, search and ask, write answers, write the memo, report gaps.
     - Register it in `.mcp.json`.
   - **A2, about 80 lines:** the trail.
     - Answers the agent saves are marked "by Claude".
     - A list of the agent's steps per workstream, from an `agent_steps` table written through one route.
     - Mock-up first.
   - **Open points:** what `analyze-nodes` needs per node; a higher local `llm` rate limit for agent runs.

## 8. Follow-ups (not yet done)

Pick these up after the freeze unless one blocks the sessions. Items marked *Wyatt decides* change the eval or the product's rules.

**Report and answers**
1. **Writer accuracy.** The memo cites Article 54 (general-purpose AI models) for "appoint an authorised representative"; Article 22 is the high-risk one. It's a model problem: try `REPORT_MODEL=gpt-4o`.
2. **Out-of-date notice.** A hand edit to an answer doesn't mark the memo out of date, because editing doesn't change `written_at`.
3. **Research appendix in the export.** The `.md` could append each question with its short answer and cited points.
4. **Deployer questions.** Retrieval gaps on questions about deployers' duties.

**Evals**

5. **Harder injection attacks.** Add attacks in another language, in encoded text, and buried mid-way through a long page.
6. **Explore-chat injection eval.** The chat writes free text and reads whole documents, so it's the most exposed path. Only Report answers are measured now.
7. **Saved answers in the citation eval.** The eval doesn't pass saved chat answers to the writer, which is how the "quoting saved answers" bug slipped through.
8. **Empty sources in the eval.** The eval route passes sources with no text to the writer; the product filters them out. One-line fix in `app/api/dev/evals/route.ts`.
9. **Judge strictness.** *Wyatt decides.* The judge marks some dropped limits "partial" and lets others through as "supported".
10. **Retrieval miss "application-dates".** *Wyatt decides.* Recital R179 gives the same dates as Article 113, so `questions.json` may be too narrow.

**Security, cost and deploy**

11. **Cluster analysis message isn't tagged.** It shows in the chat as the user's own message.
12. **Spend cap resets on deploy.** Its running total is in memory; move it to Postgres if deploys get frequent.
13. **Find sources errors.** Exa's agent shows its own error message, which can be vaguer than the cap message.
14. **PostHog in production.** `NEXT_PUBLIC_POSTHOG_*` are built into the app, so the Dockerfile needs `ARG` lines.
15. **Memory.** Python clustering may run out of memory on the 512 MB Starter plan.
16. **Docker image.** It runs as root, ships Python, and starts a Python process per clustering request. There is no pytest for `backend/clustering/analyzer.py`.
17. **Pinecone host setting.** `docker-compose.yml` passes `PINECONE_HOST`, but the code reads `PINECONE_INDEX_HOST`. Harmless locally, where the host is looked up, but confusing.
18. **Empty folder.** `app/api/health/` has no route; the health check uses `/api/db-health`.

**Tooling and tests**

19. **CI** runs only `npm test` and a Docker build. Add `tsc`, ESLint and Playwright.
20. **`diff-size.sh`** counts `evals/*.json` and `evals/results/*.json` as source.
21. **Failing receipt test.** `api-guard.test.ts › returns a receipt of exactly what was sent` fails on `main` too; it reads the real database.
22. **Flaky test.** `__tests__/sources/routes.test.ts` (preview) flakes under the full suite.
23. **Hydration warning on `/login`.** `fdprocessedid` comes from a password-manager extension. Leave it.

**Later**
- Dec 11–22: fix the top issues from the sessions; label review; CI.
- January: the polished README with screenshots; record the video; write a post; send the applications.
- After applying: Monitor (a regulatory change radar; see [vision-architecture.md](./vision-architecture.md)).
