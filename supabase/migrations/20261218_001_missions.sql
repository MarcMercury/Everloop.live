-- =====================================================
-- Missions (solo Shard-hunt RPG) — saves + shared AI media cache
-- =====================================================
-- mission_saves holds one server-authoritative save per user. The save
-- contains the puzzle seed, so it is NEVER readable by clients: there are no
-- user policies and no grants to anon/authenticated. lib/actions/missions.ts
-- reads and writes it with the service role after checking auth.
--
-- mission_media caches generated art / voice / ambience / 3D models for all
-- players (keyed by content, e.g. "scene:bellroot:Drelmere"), so each asset is
-- paid for once.

CREATE TABLE IF NOT EXISTS public.mission_saves (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    state JSONB NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.mission_saves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mission_saves FROM anon, authenticated;
GRANT ALL ON public.mission_saves TO service_role;

CREATE TABLE IF NOT EXISTS public.mission_media (
    key TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('art', 'voice', 'line', 'ambience', 'sfx', 'model')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'failed')),
    url TEXT,
    meta JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mission_media_kind ON public.mission_media (kind);

ALTER TABLE public.mission_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mission_media FROM anon, authenticated;
GRANT ALL ON public.mission_media TO service_role;

-- Public bucket for generated mission media; uploads only via the service role.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'mission-media',
    'mission-media',
    true,
    52428800,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'audio/mpeg', 'model/gltf-binary', 'application/octet-stream']
)
ON CONFLICT (id) DO NOTHING;
-- Public buckets serve /object/public/* without RLS policies; no client may upload.
