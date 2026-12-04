# Data Pipeline

> Data collection and upload for the AI Governance Network Graph

## How data flows

Postgres holds every document's full text: it is the system of record. Pinecone holds a search copy of each
document (title, summary and filter fields, embedded with `llama-text-embed-v2`) in your namespace, and its
**passages** (each document split into chunks, embedded and reranked) in `<namespace>-passages`.

Pages saved from the web in the app go to both automatically. The scripts below are for loading or rebuilding
the library itself. **On a new computer, restore a database dump instead** ([GETTING-STARTED.md](./GETTING-STARTED.md)
step 3); Pinecone already holds the search copies and passages.

## Rebuilding the library, in order

Run these inside the app container (`docker compose exec app …`), or on the host with `DATABASE_URL` pointing
at `localhost:5433`. Each is safe to run again.

| Step | Command | What it does |
|---|---|---|
| 1 | `python scripts/upload_all_data.py` | Uploads the search copies to Pinecone (`--reset` empties the namespace first) |
| 2 | `python scripts/upload_all_data.py --export` | Writes the full records to `scripts/data/index-export.json` (gitignored) |
| 3 | `npm run db:import-index` | Loads that file into Postgres's `documents` table |
| 4 | `npm run db:import-ai-act -- --apply` | Replaces the AI Act articles with the official text and adds the 13 annexes (a dry run without `--apply`) |
| 5 | `npm run db:index-passages` | Splits every document into passages and indexes them. **Re-embeds everything:** pass an id pattern such as `'A%'` to limit it |
| 6 | `npm run db:index-dates` | Copies publication months into Pinecone so searches can filter by date |
| 7 | `npm run db:seed` | Adds the demo workstreams from `db/seeds/workstreams.json` (Brief and questions, no answers) |

## 📊 Data Sources

| Source                     | Count   | Description                                               |
| -------------------------- | ------- | --------------------------------------------------------- |
| **EU AI Act Articles**     | 113     | Complete text of EU AI Act articles with cross-references |
| **EU AI Act Recitals**     | 180     | Preamble recitals providing context and intent            |
| **Canadian AI Governance** | 4       | OSFI guidelines, DAIS submissions, ethics reports         |
| **IAPP Resources**         | 2       | Industry analysis and US state legislation trackers       |
| **Total (scraped)**        | **299** | Plus 13 AI Act annexes (R2) and pages saved from the web: **378** in Postgres on Dec 3 |

## 🔧 Prerequisites

Create a `.env` file in the project root:

```bash
PINECONE_API_KEY=your_api_key_here
PINECONE_INDEX_NAME=network-graph
PINECONE_NAMESPACE=example-namespace
```

Install dependencies:

```bash
pip install -r requirements.txt
```

## 🏗️ Data Schema

All records follow a standardized schema:

```python
{
    "_id": "A1",                    # Unique identifier
    "chunk_text": "...",            # Combined text for embedding
    "label": "Article 1",           # Display name
    "summary": "...",               # Brief description
    "content": "...",               # Full text
    "url": "https://...",           # Source link
    "publisher": "Government",      # Who published it
    "documentType": "Law",          # What kind: Law, Guidance, Interpretation
    "continent": "Europe",          # Geographic origin
    "country": "European Union",    # Country
    "connected_to": ["R1", "R5"]    # Cross-references (optional); draws graph edges
}
```

`publisher` and `documentType` must be values from
`lib/config/document-taxonomy.json`, which the app also reads for colours and
labels. The upload script rejects anything else. To add a publisher or type,
add it there (with a colour) first.

An interpretation of a law is just another document:
`documentType: "Interpretation"`, `publisher` set to whoever wrote it, and
`connected_to` listing the law it explains (e.g. `["A50"]`).

## 📦 Key Scripts

- **`scripts/upload_all_data.py`**: the Pinecone upload, and `--export` for Postgres
- **`scripts/scraper_eu_articles.py`**, **`scripts/scraper_eu_recitals.py`**: the original scrapes (articles since replaced by `import-ai-act.mjs`)
- **`scripts/import-ai-act.mjs`**: the official AI Act text (Regulation (EU) 2024/1689) from the Publications Office
- **`scripts/index-passages.mjs`**, **`scripts/index-dates.mjs`**: the passages and date fields
- **`scripts/test_pinecone_search.py`**: sample queries to check an upload

## 📝 Implementation Notes

- **Idempotent uploads**: Safe to re-run without duplicates
- **Full reset**: `--reset` deletes everything in the namespace first (including tags added in the app). Use it after changing fields, so old fields don't linger
- **Rate limiting**: 2-second delays between batches
- **Content truncation**: Handles Pinecone's 40KB metadata limit automatically

---

**Questions?** See [HANDOFF.md](./HANDOFF.md) for the stack and decisions.

**Last updated:** Dec 3, 2026
