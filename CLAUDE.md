# CLAUDE.md

Guidance for Claude when working in this repository. At the start of every session, read this, then `docs/HANDOFF.md` (where things stand, decisions, what's next, when to stop and ask). On a new machine, start with `docs/GETTING-STARTED.md`.

## Project

Lantern: a research workbench for AI-governance questions. A workstream goes from a Brief (aim, reader, decision, questions) through Explore (library and web search, a Reagraph graph, chats with receipts) to a Report (answers with checked quotes, then a Markdown memo for the reader). The docs index is `docs/README.md`.

Stack: Next.js 15.5 (App Router, client-only graph page), React 18, TypeScript, Tailwind + shadcn/ui, Reagraph 4.32, Zustand 5, nuqs, TanStack Query, zod, Postgres (postgres.js, raw SQL), Pinecone (integrated embeddings, `llama-text-embed-v2`, passages namespace), OpenAI (OpenRouter for `vendor/model` ids), Exa, Python clustering, PostHog.

## Commands

| Task | Command |
|---|---|
| Run the app (Docker, hot reload) | `docker compose up --build -V` then open `localhost:3000/graph` |
| Unit tests | `MSYS_NO_PATHCONV=1 docker compose exec -T app npx vitest run [area]` (host Vitest is broken on Windows) |
| Type check | `docker compose exec -T app npx tsc --noEmit` |
| End-to-end tests | `npm run e2e` |
| Evals (password off) | `SITE_PASSWORD= docker compose up -d app`, then `npm run eval:retrieval` / `npm run eval:citations` (see `evals/README.md`) |
| Production build | `npm run build` |
| Task size | `npm run diff:size` |
| Load or rebuild data | `npm run db:*` scripts, in the order in `docs/data-pipeline.md` |
| Database (Postgres) | Starts with `docker compose up`; tables are set up by the `migrate` service from `db/migrations/` |
| New route returns 404 | `docker compose restart app` |
| Check the database | open `localhost:3000/api/db-health` |

Use `-V` after any dependency change; Docker otherwise keeps old `node_modules`. Before committing, check `git branch --show-current` and `git status`, and stage files by name (never `commit -a`): the developer may have their own work in the tree.

## Task rules

1. **One task per session.** Do only the task named in the prompt. Note anything else you find under "Follow-ups" in your summary; don't fix it.
2. **Line budget: at most 300 added lines of source code per task.** Tests, docs, data files, lockfiles and deleted lines don't count. Check with `npm run diff:size`.
3. **Estimate before coding.** List the files you'll change and an estimated line count. If the estimate is over 250, stop and propose a split instead.
4. **Check while working.** Run `npm run diff:size` after each file. If you pass 300, stop, commit nothing, and propose how to split the remaining work.
5. **Test first.** Write or update a failing test, then make it pass.
6. **Done means checked.** Before committing: the type check, the unit tests and `npm run diff:size` all pass (one known failure: the receipt test in `api-guard.test.ts`). For changes to answers or the report, run the citation eval too.
7. **Mechanical changes** (renames, moving files, codemods, generated migrations, test-framework migration) go on a `mech/` branch, change no behavior, and may exceed the budget.

## Branches and commits

- One branch per task: `p<phase>/<short-name>`, e.g. `p0/cluster-text-field`, `p1/search-contract`. Mechanical: `mech/<short-name>`.
- Never commit to `main`. The developer merges, or says "you can merge".
- Commit message: `<type>: <what changed>` (`fix`, `feat`, `refactor`, `test`, `docs`, `chore`), then a short body explaining why.

## Architecture rules

These describe where the code is going. Follow them in new code; don't rewrite old code outside your task.

- **Server data** lives in TanStack Query hooks (in `hooks/` and `lib/api/`) or comes from server components, never copied into Zustand.
- **Shareable state** (query, filters, topK, view modes) lives in the URL via nuqs.
- **Zustand** holds UI-only state, in small slices, selected with `useShallow`. Never mutate store objects in place.
- **API contracts** are zod schemas in `lib/contracts/`, shared by route handlers and the client. Route handlers validate with `safeParse` and return 400 on failure.
- **One place per concept**: nodes are built only by `toApiNode()`; view modes and filters are declared once in `lib/config/`.
- **Public routes** use `lib/utils/api-guard.ts` (rate limits, input caps, generic errors).
- **LLM calls** go through the shared client in `lib/utils/openai-client.ts` with a timeout. Source text in a prompt is wrapped as untrusted data (`lib/prompts/untrusted.ts`).
- **Citations are checked, never trusted:** a quote is shown as a source only if code found it in the passage (`foundQuote`), and the report memo only borrows those checked quotes.
- **Postgres** is the system of record; Pinecone holds vectors and filter fields only.

## Don't

- Edit `.env` or commit secrets.
- Edit `package-lock.json` by hand; change dependencies with `npm install`.
- Add a dependency without saying why in the summary.
- Leave `console.log`; use `debugLog` from `lib/utils/debug.ts`.
- Mix refactoring with behavior changes in one task.
