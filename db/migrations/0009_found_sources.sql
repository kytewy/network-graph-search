-- Links found for a workstream ("Find sources", later the Monitor): each link once per workstream, so
-- running it again shows only what's new. status: new (in the inbox), added (to the library), dismissed.
CREATE TABLE found_sources (
	workstream_id uuid NOT NULL REFERENCES workstreams(id) ON DELETE CASCADE,
	url           text NOT NULL,
	title         text NOT NULL,
	publisher     text,
	published     text,
	why           text,
	question      text,
	found_by      text NOT NULL DEFAULT 'agent',
	status        text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'added', 'dismissed')),
	found_at      timestamptz NOT NULL DEFAULT now(),
	PRIMARY KEY (workstream_id, url)
);
