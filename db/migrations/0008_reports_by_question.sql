-- Saved answers ("Save to report"): chats live in the workstream's session, not the chats table, so the
-- link to it goes; each saved answer keeps its chat's id, its question, and which answer it was.
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_chat_id_fkey;
ALTER TABLE reports ADD COLUMN turn_id text;
ALTER TABLE reports ADD COLUMN question text;
CREATE UNIQUE INDEX reports_turn ON reports (workstream_id, turn_id);
