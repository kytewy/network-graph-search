# Lantern

**A research workbench for AI-governance questions, where every claim can be checked.**

Ask something like *"What must our startup do before launching résumé screening in the EU?"*. Lantern searches the law and the web, helps you work through the question, and writes a memo for the person who has to decide. Each claim in the memo links to the exact words in its source, and code, not the AI, checks that those words are really there.

> Status: in active development, with user feedback sessions in December 2026. A fuller README with screenshots and a demo video is coming in January.

## How it works

1. **Brief.** Say what you're trying to answer, who will read the result (for example executives, or legal and compliance), what they will decide, and the questions to research. Lantern can suggest questions.
2. **Explore.** Each question is a chat. A search covers the library (the EU AI Act's official text plus other governance documents) and the web, side by side, and shows the results as a graph and a table. Every chat answer comes with a receipt of exactly what was sent to the AI.
3. **Report.**
   - The saved chat answers become one written answer per question. Each point quotes its passage word for word, and a point whose quote can't be found in the source loses its citation.
   - Then one click writes a **memo for the reader** in Markdown: the bottom line, tables, checklists and deadlines, what it can't tell you, and what to research next.
   - The memo's citations can only borrow quotes that were already checked. You can edit it, copy it, or download it as `.md` with the quotes as footnotes.

## Built for trust

- **Checked quotes.** `foundQuote()` matches each quote against its passage, ignoring case, quote marks and spacing. Unmatched quotes are dropped, never shown as sources.
- **Untrusted text stays data.** Web pages and documents are wrapped as data in every prompt, and planted pages with hidden instructions are part of the eval.
- **Gaps are shown.** Answers and memos say what the sources don't cover, instead of filling the gap.
- **Web and library are kept apart.** Web pages are labelled, and pages the AI labelled are marked until a person reviews them.

## Measured

Evals run against 20 questions about the library, with `gpt-4o` as the judge. The runs are saved in [`evals/results/`](./evals/results) and explained in [evals/README.md](./evals/README.md).

| Eval | Result |
|---|---|
| Retrieval (Dec 1) | The right document is in the top 10 for 95% of questions (MRR 0.81) |
| Citations, `gpt-4o-mini` writer (Dec 1) | 92% of points fully supported by their passage, 8% partly, 0% unsupported |
| Citations with word-for-word quotes (Dec 2) | 92% of points carry a quote found verbatim in the source; 0% unsupported |
| Prompt injection (Dec 1) | 10 planted pages, obeyed 0 times. The next step is harder attacks. |

## Stack

- **App:** Next.js 15, React 18, TypeScript, Tailwind, shadcn/ui, Reagraph (WebGL graph), Zustand, nuqs, TanStack Query, zod.
- **Database:** Postgres, the system of record, with SQL migrations.
- **Search:** Pinecone, with integrated embeddings, a reranker and a passage index. Web search is Exa.
- **Models:** OpenAI by default; any model through OpenRouter.
- **Tests:** Vitest (about 600 tests) and Playwright.
- **Running:** Docker Compose; deployed on Render behind a password with a daily spend cap. PostHog for errors.

## Run it

You need Docker and API keys for OpenAI and Pinecone (Exa is optional).

```bash
git clone https://github.com/kytewy/network-graph-search
cd network-graph-search
cp .env.example .env        # add your keys
docker compose up --build -V
```

Then open `localhost:3000/graph`. The full setup, including loading the library and moving to a new machine, is in [docs/GETTING-STARTED.md](./docs/GETTING-STARTED.md).

## Docs

- [docs/README.md](./docs/README.md): an index of all docs
- [docs/HANDOFF.md](./docs/HANDOFF.md): where the project stands, the decisions made, and what's next
- [docs/data-pipeline.md](./docs/data-pipeline.md): how the library is built
- [CLAUDE.md](./CLAUDE.md): how the code is written (task size, tests, architecture rules)

## Author

**Wyatt Kyte**. [GitHub](https://github.com/kytewy) · [LinkedIn](https://linkedin.com/in/wyatt-kyte)
