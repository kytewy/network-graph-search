-- Archive: a workstream out of the way (hidden from the list and the switcher) but kept, and restorable.
ALTER TABLE workstreams ADD COLUMN archived_at timestamptz;
