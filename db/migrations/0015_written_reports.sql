-- The workstream's written report (R4): one per workstream, rewritten in place. report is the checked
-- WrittenReport (lib/workstreams/report-writing.ts): { summary, sections, gaps, next, sources, claims, quoted }.
CREATE TABLE written_reports (
	workstream_id uuid PRIMARY KEY REFERENCES workstreams(id) ON DELETE CASCADE,
	report        jsonb NOT NULL,
	model         text NOT NULL,
	written_at    timestamptz NOT NULL DEFAULT now()
);
