-- The Report: one written answer per question, from the sources behind its saved answers. points are
-- [{ text, source }] (source: a key in sources); edited_text is set once someone edits it by hand.
CREATE TABLE question_answers (
	workstream_id uuid NOT NULL REFERENCES workstreams(id) ON DELETE CASCADE,
	question_id   text NOT NULL,
	short         text NOT NULL,
	points        jsonb NOT NULL DEFAULT '[]',
	gap           text,
	sources       jsonb NOT NULL DEFAULT '[]',
	edited_text   text,
	written_at    timestamptz NOT NULL DEFAULT now(),
	PRIMARY KEY (workstream_id, question_id)
);
