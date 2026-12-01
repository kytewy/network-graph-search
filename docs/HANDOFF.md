# Lantern: handoff for the coding agent

Read this first, after CLAUDE.md. It holds the *why*: what Lantern is, the decisions made so far, how Wyatt likes to work, and what to build next. Put it at `docs/HANDOFF.md`, and add this line to CLAUDE.md: "Read docs/HANDOFF.md at the start of every session."

Review and roadmap doc: https://claude.ai/artifact/DCdnkUTYeussrjvtVDSAkN

---

## 1. What Lantern is

Lantern is a research workbench for policy and governance questions, for example "Is my company ready for the EU AI Act?". It does three things:
- **Search a library.** It searches the user's own documents (Pinecone, with passage reranking) and the web (Exa), side by side.
- **Show results as a graph.** Results appear as a graph and a table, with filters for labels, source, scope and dates.
- **Turn questions into a report.** Each question in a workstream becomes a chat in Explore, and then a cited answer in the Report.

The goal is a product people can **trust**: every claim cites a passage, gaps are shown rather than papered over, and web content is labelled and kept separate from the library.

**Dates**
- Dec 8: freeze the build.
- Dec 10: user feedback sessions.
- January: job applications, targeting Jan 19. The roles are Anthropic PM Safeguards, Applied AI and SWE Beneficial Deployments, plus an Elicit MLE role. The project is the portfolio piece, so the eval numbers and a clean README matter.

## 2. Stack

- Next.js 15, React 18, Tailwind 4, Zustand, nuqs, zod.
- Postgres (postgres.js) with migrations in `db/migrations`, run by the Docker `migrate` service.
- Pinecone with integrated embeddings, bge-reranker-v2-m3 and a `passages` namespace.
- OpenAI gpt-4o-mini via `getJSONCompletion`.
- Exa: `/search`, `/contents` and `/responses` with `exa-agent`. The clients are in `lib/exa/`.
- Tests: Vitest for unit tests (`__tests__/`), Playwright for e2e.
- It runs in Docker Compose on Windows.

## 3. Decisions already made (don't undo without asking)

**Search**
- **Scope has Library | Web | Both.** It replaced the old "Find sources" tab, and Similarity lives inside Scope as pills.
- **Web results** get `onWeb: true` and the id `linkId(url)`. They are split into passages, reranked, and scored by their best passage, with key sections. They are AI-labelled in a single call (`guessLabelsMany`) so the filters work on them too.

**Saving to the library**
- Pages save to the library when they go into a chat (`useSaveWebPages`) or when the user clicks the **Lib** bookmark (`saveToLibrary`).
- They are saved with `checked=false`, which shows as "AI-labelled" until a person reviews them.

**Results table and graph**
- The table has a **Source column** and a **Source filter** (Library/Web).
- The **Lib column** has its own bookmark, with a spinner while saving and a red retry on error.
- The table is `table-fixed`, and Ctx is hidden when the panel is narrow.
- **The graph colours nodes by Source** (Library slate, Web violet). Outer rings were removed because they confused people.

**Workstreams**
- **A workstream has three tabs: Brief | Explore | Report.** The old five-step bar is gone.
- **The sidebar** shows pinned workstreams first, then recent ones (5 at most). The **Workstreams page** lists them all, with search and sort.
- **Archive and Delete** need a confirmation. Radix lesson: a modal DropdownMenu that opens a Dialog freezes the page, so use `modal={false}` and open the dialog in `requestAnimationFrame`.
- **The Brief** holds the aim, use case and scope, a "Suggest questions" button, and a way to remove empty questions.
- **The Report** shows one answer card per question: source tags show the passage, gaps are linked, and answers can be edited or rewritten with a confirmation. Clicking a question opens Explore with that chat (`/graph?ws=…&chat=…`).

**Answer model (decided Dec 1)**
- **Stay on OpenAI `gpt-4o-mini`** for writing Report answers through the Dec 10 sessions. `ANSWER_MODEL` can switch it (a `vendor/model` id runs on OpenRouter), but don't change the default without asking.
- Citation evals, same 20 questions, judge `gpt-4o` (results in `evals/results/`):

  | Writer | Supported | Partial | Note |
  |---|---|---|---|
  | gpt-4o-mini, old prompt (baseline) | 92.0% | 8.0% | |
  | gpt-4o-mini, new prompt | 90.4% | 9.6% | Same as baseline within noise |
  | gpt-4.1-mini | 84.6% | 14.1% | Longer, denser points |
  | gpt-4o | 96.8% | 3.2% | Judged by itself, so not a fair score |
  | claude-haiku-5.5 (OpenRouter) | 96.1% | 3.9% | Best fair score; revisit after the sessions |

- The Sonnet 5.5 run did not finish because the OpenRouter key ran out of credit.
- Answers are capped at 1,200 output tokens (`ANSWER_MAX_TOKENS`).
- Missed by every OpenAI writer: "deep fake" disclosure widened to all AI content.

## 4. How Wyatt likes to work

- **Mock-up first** for anything visible: an inline sketch or a before/after picture. Wait for "go".
- **The before/after brief** for every task, before and after:
  - one plain-words line;
  - a before/after diagram with 3 boxes at most per side;
  - 3–5 bullets on what changes;
  - when finished, add the checks, how to test (2–3 clicks in the app), the merge command, and the next task.
- **Lean UX.** Fewer controls, plain labels, no jargon in the UI.
- **Tasks of 300 source lines or fewer** on `p<phase>/<name>` branches, with `<type>: …` commits.
- **Wyatt merges and pushes.** Give him the command:
  `git checkout main && git merge <branch> && git branch -d <branch> && git push`

**Never**
- Edit `.env` (Wyatt adds the keys).
- Put a secret in `NEXT_PUBLIC_*`, or commit secrets.
- Delete files without asking.
- Run `npm audit fix --force`.
- Hand-edit `package-lock.json`.
- Leave `console.log` in the code.

## 5. When to stop and ask (human in the loop)

**Run on your own *within* a task:** write → `npx tsc --noEmit` → `npx vitest run <area>` → fix → repeat until green. No need to report each loop.

**Stop and wait for Wyatt when:**
1. **Before** a task that changes what users see: show the mock-up and brief. Backend-only tasks can start straight away.
2. **After** each task: give the finished brief. Wyatt clicks through it in the app and merges.
3. Always, before:
   - touching `.env` or secrets, deleting files, or writing a migration that drops or rewrites data;
   - signing up for, paying for or deploying anything (Render, OpenRouter);
   - pushing, or merging to main;
   - **changing `evals/questions.json`, the judge prompt or the judge model.** Never tune the eval to raise the score; fix the product instead;
   - going over 300 lines: split the task and ask;
   - the same check failing 3 times: report what you tried.

**Batches are fine:** "do tasks 1–3" means build them one after another on separate branches, with a brief after each, without waiting in between, unless one of the rules above stops you.

**Clean up type errors first:** stale `.next/types` errors are expected; run `rm -rf .next/types` before blaming the code.

## 6. Where things stand

- **Dec 1:** tasks 1, 2, 5 and 6 below are done and merged:
  - evals run;
  - answer-model setting;
  - `render.yaml` deploy fix;
  - password, Sign out and $5 daily spend cap.
- Wyatt is setting up Render by hand on the old `network-graph-search` service. It needs:
  - `SITE_PASSWORD`;
  - `DATABASE_URL` from Render Postgres;
  - `PINECONE_HOST` renamed to `PINECONE_INDEX_HOST`;
  - the pre-deploy command `node scripts/migrate.mjs`;
  - the health check `/api/db-health`;
  - `ALLOW_TAG_WRITES=true`. Without it, production is read-only: no workstreams, saved answers, Report or added sources. The name is old; it now gates every save, and the password keeps strangers out.
- **Seeding the tester workstreams:** run `node scripts/seed-workstreams.mjs` once in the Render Shell, after the first deploy (`DATABASE_URL` is already set there). Locally it's `docker compose exec app npm run db:seed`. It adds the workstreams in `db/seeds/workstreams.json` (Brief and questions, no answers) and skips any whose name exists.
- To run evals locally with a password in `.env`, start with `SITE_PASSWORD= docker compose up -d app`.
- **`p7/evals` is merged.** It contains:
  - `evals/questions.json`: 20 questions, each with the title prefixes it should find;
  - `lib/evals/scoring.ts`: recall@10, MRR, the judge prompt and the verdict parser;
  - `app/api/dev/evals/route.ts` (dev only): `?kind=retrieval|citations&limit=N`. It writes answers with gpt-4o-mini from the top 6 results, judges each point with gpt-4o, and saves results to `evals/results/<date>-<kind>.json`;
  - `npm run eval:retrieval`, `npm run eval:citations`.

## 7. Next tasks, in order (Before Dec 10)

1. **Run the evals.**
   - Steps: `npx vitest run __tests__/evals`, then `npm run eval:retrieval`, then `npm run eval:citations` (try `?limit=3` first).
   - Report the scores and group the misses into three kinds: *not retrieved*, *loose paraphrase* and *model drift*.
   - Then Wyatt hand-checks 20 judgements, and merges `p7/evals`.
2. **Answer-model setting.**
   - Add `ANSWER_MODEL` and an optional OpenRouter base URL (`OPENROUTER_API_KEY`, which Wyatt adds), plus `&model=` on the eval.
   - Keep the judge fixed on gpt-4o.
   - Fix the biggest miss type first, for example a prompt asking for exact figures and phrases from the passage, then compare 2–3 models.
3. **Prompt-injection safety.**
   - Wrap all source text as data in every prompt.
   - Add 10 injection test pages, with a test that the answers ignore them.
4. **Report export** to Word or PDF.
5. **Deploy fix.**
   - Fix `render.yaml`:
     - `PINECONE_HOST` → `PINECONE_INDEX_HOST`;
     - add Render Postgres and run the migrations;
     - add `EXA_API_KEY`;
     - use the Starter plan.
   - Turn off the old onrender demo.
   - Wyatt does all the account and payment steps.
6. **Access and cost.** Add shared-password middleware and a daily spend cap.
7. **Seed data.** Done Dec 1. Two workstreams: "Taking an AI startup into Europe" and "AI and cloud at New York universities" (for Wyatt's friend selling Azure to universities). The New York one relies on Web search, since the library has little US law.
8. **Freeze on Dec 8.**

**Later**
- Dec 11–22: fix the top issues from the user sessions; label review; versioned sessions; evals 3–5; CI with tsc, e2e and ESLint.
- January: rewrite the README (it still says "RAG Quality Debugger"); decide on accounts; record a video; write a post; send the applications.
- After applying: Monitor, MCP server.
