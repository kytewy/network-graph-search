-- Read and Analyze were one thing in Lantern (the chat reads and analyses in one answer): five steps now.
UPDATE workstreams SET step = 'analyze' WHERE step = 'read';
ALTER TABLE workstreams DROP CONSTRAINT IF EXISTS workstreams_step_check;
ALTER TABLE workstreams ADD CONSTRAINT workstreams_step_check CHECK (step IN ('brief', 'collect', 'analyze', 'report', 'monitor'));
