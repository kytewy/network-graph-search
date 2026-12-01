# Evals

Lantern's trust claims, measured. Run them with the app up and the password off (`SITE_PASSWORD= docker compose up -d app`; the blank
value in the shell overrides `.env` for this start only):

```
npm run eval:retrieval    # does search put the right document in the top 10? (about 1 minute)
npm run eval:citations    # does each point in a written answer match the passage it cites? (5 to 10 minutes)
```

Add `?limit=3` to the URL in `package.json` for a quick try, and `&model=<id>` to compare writers (an OpenAI id, or a
`vendor/model` id on OpenRouter); the judge stays `gpt-4o`. Each run is saved in `evals/results/` with its date,
the models used, the score and every case, so failures can be read and fixed.

- **questions.json**: 20 questions about the library, each with the documents that answer it (title prefixes).
- **Retrieval** reports recall@10 (share of questions with a right document in the top 10) and mean reciprocal rank.
- **Citations** writes each answer with the Report's own prompt from the top 6 search results, then `gpt-4o`
  (a stronger model than the writer) judges every point: supported, partial or unsupported. Hand-check 20
  judgements before trusting the judge.
