# Getting started on a new computer

From a fresh machine to Lantern running at `localhost:3000/graph`, with your workstreams, answers and reports. Allow about 30 minutes; most of it is Docker downloading images.

Everything runs in Docker: the app (Next.js with hot reload), Postgres, and a `migrate` service that sets up the tables. Pinecone (search) and OpenAI live in the cloud, so they work as soon as the keys are in `.env`.

## 1. Install

- **Git.** Then run `git config --global core.autocrlf input`, so scripts keep Unix line endings (a CRLF in a shell script breaks it inside the container).
- **Docker Desktop** (on Windows, with the WSL 2 backend).
- **VS Code** with the Claude Code extension.
- **Node 24** is optional. Nothing needs it on the host, because tests and scripts run in the container.

## 2. Get the code and the keys

```bash
git clone https://github.com/kytewy/network-graph-search
cd network-graph-search
cp .env.example .env
```

Copy the values into `.env` from the old machine's `.env` by hand: a password manager, or a USB stick. **Never through git, chat or email.** `.env` is gitignored; keep it that way.

| Key | Needed? | What it does |
|---|---|---|
| `OPENAI_API_KEY` | Yes | Chat, answers, the report memo, labels |
| `PINECONE_API_KEY`, `PINECONE_INDEX_NAME`, `PINECONE_NAMESPACE` | Yes | Library search. Passages live in `<namespace>-passages`. |
| `PINECONE_INDEX_HOST` | No | Leave empty: the client looks the host up |
| `EXA_API_KEY` | For Web search | Web results and "Find sources" |
| `ANSWER_MODEL`, `REPORT_MODEL` | No | Default `gpt-4o-mini`. `gpt-4o` writes better reports; a `vendor/model` id runs on OpenRouter. |
| `OPENROUTER_API_KEY` | Only for `vendor/model` ids | Needs credit |
| `SITE_PASSWORD` | No locally | Leave empty locally. Set it to try the login page. |
| `NEXT_PUBLIC_POSTHOG_*` | No | Error tracking and page views |
| `DAILY_SPEND_CAP_USD`, `ALLOW_TAG_WRITES` | No locally | Production settings. Saving is always on in development. |

## 3. Bring the database across (recommended)

Postgres holds the library's full text (378 documents), the workstreams, chats, saved answers, written answers and report memos. Copying it over keeps everything as it was. The dump is about 2 MB. This path was tested on Dec 3: a restore into a fresh database brought back all 378 documents, 6 workstreams and the report memos.

**On the old machine**, with Docker running:

```bash
docker compose exec -T db pg_dump -U app -Fc network_graph > lantern.dump
```

Move `lantern.dump` across by USB or a cloud drive (not git). Then **on the new machine**:

```bash
docker compose up -d db
docker compose exec -T db pg_restore -U app -d network_graph --clean --if-exists --no-owner < lantern.dump
```

Then carry on with step 4. The `migrate` service applies any migrations the dump doesn't have yet.

**No dump?** Rebuild the library from the repo instead: follow the runbook in [data-pipeline.md](./data-pipeline.md), then run `docker compose exec app npm run db:seed` for the two demo workstreams. You lose your own workstreams and answers that way. Don't re-run the passage indexing unless you have to: Pinecone already holds the passages, and re-embedding uses up its free quota.

## 4. Run it

```bash
docker compose up --build -V
```

Open:
- `localhost:3000/api/db-health`, which should report the database as up;
- `localhost:3000/graph` (Explore);
- `localhost:3000/workstreams` (Brief and Report).

Use `-V` after any dependency change; otherwise Docker keeps the old `node_modules`.

## 5. Check it works

```bash
MSYS_NO_PATHCONV=1 docker compose exec -T app npx vitest run   # unit tests (about 600)
docker compose exec -T app npx tsc --noEmit                    # type check
npm run diff:size                                              # task size against main
```

- **Run tests in the container, not on the host.** On the Windows host, Vitest fails every file with "Cannot read properties of undefined (reading 'config')". `MSYS_NO_PATHCONV=1` stops Git Bash rewriting paths.
- **One test is known to fail:** `api-guard.test.ts › returns a receipt of exactly what was sent`. It fails on `main` too, because it reads the real database.
- `__tests__/sources/routes.test.ts` can flake under the full suite. It passes when run on its own.

## 6. Open Claude Code

Open the folder in VS Code and start Claude Code. It reads [CLAUDE.md](../CLAUDE.md), and CLAUDE.md sends it to [HANDOFF.md](./HANDOFF.md) for where things stand and what's next.

Claude's memory from the old machine doesn't travel. The facts it held are now in HANDOFF §5.

## Gotchas

| Symptom | Fix |
|---|---|
| A new API route returns 404 | `docker compose restart app`. The dev server doesn't see new folders on a Windows mount. |
| Evals or `curl` checks get redirected to `/login` | Start without the password for that run: `SITE_PASSWORD= docker compose up -d app`. Run `docker compose up -d app` afterwards to put it back. |
| Type errors in `.next/types` that make no sense | `rm -rf .next/types` |
| Search works, but results aren't reranked | Pinecone's free reranker allows 500 calls a month. Over the limit, search falls back to vector order for an hour and logs a warning. |
| `\r: command not found` in a script | CRLF line endings: see step 1, then `git checkout -- <file>` |
