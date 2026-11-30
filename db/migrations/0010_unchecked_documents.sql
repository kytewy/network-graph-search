-- Web sources used before anyone checked their labels ("+ Chat" on a found source): saved and cited like
-- any document, marked unchecked until approved on Sources. Everything already in the library is checked.
ALTER TABLE documents ADD COLUMN checked boolean NOT NULL DEFAULT true;
