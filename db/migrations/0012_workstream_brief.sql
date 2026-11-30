-- The Brief: what the workstream is trying to answer (aim), what it's for (use case), and the scope its
-- searches start from (continents, published months), as { continents: [], published: [from, to] }.
ALTER TABLE workstreams ADD COLUMN aim text;
ALTER TABLE workstreams ADD COLUMN use_case text;
ALTER TABLE workstreams ADD COLUMN scope jsonb;
