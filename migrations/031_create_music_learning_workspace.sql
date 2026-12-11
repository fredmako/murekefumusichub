-- Murekefu Music Learning Workspace
-- Run after migrations 001-030. API access is mediated by the authenticated Laravel backend.
CREATE TABLE IF NOT EXISTS public.music_disciplines (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), slug VARCHAR(80) UNIQUE NOT NULL,
 name VARCHAR(120) NOT NULL, category VARCHAR(40) NOT NULL, assessment_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
 is_active BOOLEAN NOT NULL DEFAULT TRUE, sort_order INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO public.music_disciplines (slug,name,category,assessment_skills,sort_order) VALUES
('voice-singing','Voice & Singing','vocal','["Pitch accuracy","Rhythm and timing","Breath control","Diction","Expression"]',1),
('piano-keyboard','Piano & Keyboard','keyboard','["Posture and hand position","Technique","Scales","Rhythm","Sight-reading"]',2),
('brass','Brass','instrumental','["Breath support","Tone quality","Intonation","Articulation","Expression"]',3),
('woodwind','Woodwind','instrumental','["Breath control","Tone quality","Fingering","Articulation","Expression"]',4),
('strings','Strings','instrumental','["Posture","Bowing or picking","Fingering","Intonation","Rhythm"]',5),
('percussion','Percussion','instrumental','["Timing","Coordination","Rhythmic accuracy","Dynamics","Technique"]',6),
('ensemble','Ensemble','ensemble','["Listening","Timing","Coordination","Teamwork","Interpretation"]',7),
('composition','Composition & Music Theory','theory','["Musical ideas","Structure","Notation","Creativity","Development"]',8)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.music_learner_profiles (
 user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
 experience_level VARCHAR(24) NOT NULL DEFAULT 'beginner', goals TEXT,
 preferred_learning_mode VARCHAR(20) NOT NULL DEFAULT 'both',
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.music_trainer_profiles (
 user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
 bio TEXT, specialisms JSONB NOT NULL DEFAULT '[]'::jsonb, teaching_modes JSONB NOT NULL DEFAULT '["in_person","online"]'::jsonb,
 is_verified BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.music_classes (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), trainer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 discipline_id UUID REFERENCES public.music_disciplines(id), title VARCHAR(160) NOT NULL, description TEXT,
 delivery_mode VARCHAR(20) NOT NULL DEFAULT 'both', capacity INTEGER, status VARCHAR(20) NOT NULL DEFAULT 'active',
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.music_class_enrollments (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), class_id UUID NOT NULL REFERENCES public.music_classes(id) ON DELETE CASCADE,
 learner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, status VARCHAR(20) NOT NULL DEFAULT 'pending',
 enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(class_id,learner_id)
);
CREATE TABLE IF NOT EXISTS public.music_assignments (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), class_id UUID NOT NULL REFERENCES public.music_classes(id) ON DELETE CASCADE,
 trainer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, title VARCHAR(180) NOT NULL,
 instructions TEXT, resource_url TEXT, reference_audio_url TEXT, due_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.music_submissions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id UUID REFERENCES public.music_assignments(id) ON DELETE SET NULL,
 learner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, class_id UUID REFERENCES public.music_classes(id) ON DELETE SET NULL,
 media_url TEXT NOT NULL, media_type VARCHAR(20) NOT NULL DEFAULT 'audio', duration_seconds INTEGER,
 version INTEGER NOT NULL DEFAULT 1, status VARCHAR(20) NOT NULL DEFAULT 'submitted',
 submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE(assignment_id,learner_id,version)
);
CREATE TABLE IF NOT EXISTS public.music_assessment_results (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), submission_id UUID REFERENCES public.music_submissions(id) ON DELETE CASCADE,
 learner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, trainer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 discipline_slug VARCHAR(80) NOT NULL, rubric JSONB NOT NULL DEFAULT '[]'::jsonb,
 score NUMERIC(5,2), level VARCHAR(30), trainer_notes TEXT, assessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.music_feedback_comments (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), submission_id UUID NOT NULL REFERENCES public.music_submissions(id) ON DELETE CASCADE,
 trainer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, body TEXT NOT NULL,
 timestamp_seconds NUMERIC(10,2), created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.music_lesson_appointments (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), learner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 trainer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, class_id UUID REFERENCES public.music_classes(id) ON DELETE SET NULL,
 starts_at TIMESTAMPTZ NOT NULL, duration_minutes INTEGER NOT NULL DEFAULT 45, mode VARCHAR(20) NOT NULL DEFAULT 'in_person',
 location_or_link TEXT, purpose TEXT, status VARCHAR(20) NOT NULL DEFAULT 'requested',
 trainer_notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.music_attendance_records (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), appointment_id UUID NOT NULL REFERENCES public.music_lesson_appointments(id) ON DELETE CASCADE,
 learner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, status VARCHAR(20) NOT NULL DEFAULT 'present',
 notes TEXT, recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE(appointment_id,learner_id)
);
CREATE TABLE IF NOT EXISTS public.music_practice_sessions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), learner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 discipline_slug VARCHAR(80) NOT NULL, duration_minutes INTEGER NOT NULL, practice_date DATE NOT NULL DEFAULT CURRENT_DATE,
 reflection TEXT, recording_url TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_music_classes_trainer ON public.music_classes(trainer_id,status);
CREATE INDEX IF NOT EXISTS idx_music_assignments_class_due ON public.music_assignments(class_id,due_at);
CREATE INDEX IF NOT EXISTS idx_music_submissions_learner ON public.music_submissions(learner_id,submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_music_submissions_assignment ON public.music_submissions(assignment_id,status);
CREATE INDEX IF NOT EXISTS idx_music_appointments_trainer_date ON public.music_lesson_appointments(trainer_id,starts_at);
CREATE INDEX IF NOT EXISTS idx_music_appointments_learner_date ON public.music_lesson_appointments(learner_id,starts_at);
ALTER TABLE public.music_disciplines DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_learner_profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_trainer_profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_classes DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_class_enrollments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_assignments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_submissions DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_assessment_results DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_feedback_comments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_lesson_appointments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_attendance_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_practice_sessions DISABLE ROW LEVEL SECURITY;
