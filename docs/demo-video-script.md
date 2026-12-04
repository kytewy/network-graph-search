# Lantern demo video: script (draft)

Audience: recruiters and hiring managers watching a portfolio video. 2–3 minutes, no setup assumed.

## Before recording

- Record on the deployed URL with the "Taking an AI startup into Europe" workstream.
- Record after R4c is done and `ANSWER_MODEL` / `REPORT_MODEL` are set to a stronger model, so the report looks its best.
- The day before: rewrite the answers and the report, then click every source chip you plan to show and check the claim fits its quote.
- Fill in the real eval numbers for scene 7 from the latest runs in `evals/results/`.

## Scenes

| # | Time | On screen | Voiceover |
|---|---|---|---|
| 1 | 0:00–0:15 | The finished report, slow scroll: checklist, table, timeline | "This report tells a startup what the EU AI Act means for its launch. Every claim links to the exact words in the law. An AI wrote it, and Lantern checked it." |
| 2 | 0:15–0:30 | You, or a title card: "Lantern: a research workbench for AI regulation" | "I'm Wyatt. I built Lantern because AI answers about regulation sound confident and are hard to trust. Lantern is built so you can check every answer." |
| 3 | 0:30–0:50 | Brief tab: the aim, the **Executives** pill, the decision, scope Europe | "You start with a Brief: the question, who will read the answer, and what they'll decide. The AI hears this with every question, so answers are aimed at the reader." |
| 4 | 0:50–1:20 | Explore: ask "What must we do before launching résumé screening?" The graph fills in; the chat answers; open the receipt | "Each question searches the official EU text and the web at once. Results show up as a network you can explore. Every answer comes with a receipt of exactly what was sent to the AI. Nothing hidden." |
| 5 | 1:20–1:40 | ★ save the answer → Report tab → "Write the answer" → click a source chip | "Saved answers become a report draft. The AI must quote the passage behind each point word for word, and Lantern checks the quote is really there. If it isn't, the citation comes off." |
| 6 | 1:40–2:05 | "Write the report" → the report appears → click the "Article 16" chip → the quote | "Then one click turns the answers into a report for the reader: a checklist, a product table, a timeline. Each claim borrows a quote that was already checked, so a source always means something." |
| 7 | 2:05–2:30 | The eval results, or a slide with 3 numbers | "I measure this. An AI judge checks every cited point against its passage, quotes are checked automatically, and planted web pages with hidden instructions test whether the writer can be hijacked." **(Fill in the numbers.)** |
| 8 | 2:30–2:45 | Architecture slide: Next.js · Postgres · Pinecone · OpenAI/Claude · evals | "Under the hood: Next.js, Postgres as the system of record, Pinecone for search, and a spend cap and password for the public demo." |
| 9 | 2:45–3:00 | Back to the report | "Lantern: research you can check. The link and code are below." |

## Tips

- One action per scene. Writing takes 5–10 seconds: speed it up or jump-cut.
- Zoom in when you click a source chip. The checked quote is the "aha" moment, so give it a beat of silence.
- Record at 1080p with the browser zoom around 110%, and hide the bookmarks bar.

## Open ideas

- A 90-second cut: scenes 1, 3, 5, 6, 9.
- A version for engineering roles: more time on scenes 7–8 (evals, prompt-injection safety, the quote check).
