-- =====================================================
-- Ink story threads for quests (2026-12-18)
-- =====================================================
-- Authored, deterministic branching narrative written in ink
-- (https://www.inklestudios.com/ink/) and run during live sessions.
--
-- Both tables are DM-ONLY. The script holds every branch and ink variables
-- (spoilers), and run state holds variable values, so neither may live in
-- quests.metadata / quest_sessions.metadata, which players can read.
-- Players only see passages the DM posts to quest_messages.

CREATE TABLE IF NOT EXISTS public.quest_ink_scripts (
    quest_id    UUID PRIMARY KEY REFERENCES public.quests(id) ON DELETE CASCADE,
    source      TEXT NOT NULL DEFAULT '',
    -- Compiled ink JSON (null when the last saved source failed to compile)
    compiled    TEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT quest_ink_scripts_source_len CHECK (char_length(source) <= 100000)
);

CREATE TABLE IF NOT EXISTS public.quest_ink_runs (
    session_id  UUID PRIMARY KEY REFERENCES public.quest_sessions(id) ON DELETE CASCADE,
    quest_id    UUID NOT NULL REFERENCES public.quests(id) ON DELETE CASCADE,
    -- Serialized inkjs story state
    state       TEXT NOT NULL,
    -- Last presented passage: { lines: [{text, tags}], choices: [{index, text}], ended }
    current     JSONB NOT NULL DEFAULT '{}',
    -- Compiled script the state belongs to; a script edit invalidates the run
    script_updated_at TIMESTAMPTZ,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quest_ink_runs_quest ON public.quest_ink_runs(quest_id);

ALTER TABLE public.quest_ink_scripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_ink_runs    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "DM manages ink script" ON public.quest_ink_scripts;
CREATE POLICY "DM manages ink script" ON public.quest_ink_scripts
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.quests q WHERE q.id = quest_id AND q.dm_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.quests q WHERE q.id = quest_id AND q.dm_id = auth.uid()));

DROP POLICY IF EXISTS "DM manages ink runs" ON public.quest_ink_runs;
CREATE POLICY "DM manages ink runs" ON public.quest_ink_runs
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.quests q WHERE q.id = quest_id AND q.dm_id = auth.uid()))
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.quests q WHERE q.id = quest_id AND q.dm_id = auth.uid())
        AND EXISTS (SELECT 1 FROM public.quest_sessions s WHERE s.id = session_id AND s.quest_id = quest_ink_runs.quest_id)
    );

REVOKE ALL ON public.quest_ink_scripts, public.quest_ink_runs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quest_ink_scripts, public.quest_ink_runs TO authenticated;
