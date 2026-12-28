ALTER TABLE public.composition_score_previews
    ADD COLUMN IF NOT EXISTS midi_path TEXT;
