-- A workstream's working session in Explore: its searches, results, chats and collected documents, kept
-- as one saved copy so opening the workstream brings it all back (WS1). Rows for each come later (WS2).
ALTER TABLE workstreams ADD COLUMN session jsonb;
