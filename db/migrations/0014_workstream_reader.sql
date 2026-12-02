-- The Brief's reader: who reads the work (a listed kind such as 'Executives', or their own words).
-- use_case stays, now asked as "What will they decide?".
ALTER TABLE workstreams ADD COLUMN reader text;
