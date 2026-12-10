-- Allow arrangers to attach or replace a MIDI preview on an existing arrangement.
ALTER TABLE arrangements ADD COLUMN midi_url TEXT;
