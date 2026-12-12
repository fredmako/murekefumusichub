-- OMR output is private and is not playable until a human review approves it.
CREATE TABLE IF NOT EXISTS public.composition_score_previews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    composition_id UUID NOT NULL REFERENCES public.compositions(id) ON DELETE CASCADE,
    requested_by_auth_uid TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'processing', 'review_required', 'approved', 'rejected', 'failed')),
    review_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (review_status IN ('pending', 'approved', 'rejected')),
    source_pdf_path TEXT NOT NULL,
    musicxml_path TEXT,
    engine_version TEXT,
    page_count INTEGER,
    error_message TEXT,
    reviewed_by_auth_uid TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_composition_score_previews_composition_created
    ON public.composition_score_previews (composition_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_composition_score_previews_status
    ON public.composition_score_previews (status);

ALTER TABLE public.composition_score_previews DISABLE ROW LEVEL SECURITY;
