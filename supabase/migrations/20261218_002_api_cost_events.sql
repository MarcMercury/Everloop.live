-- =====================================================
-- AI / API cost ledger for the Admin → Usage dashboard (2026-12-18)
-- =====================================================
-- One row per billable third-party call (OpenAI, Gemini, Stability, Meshy,
-- ElevenLabs, Resend), written server-side by lib/usage/record.ts with the
-- service role. `cost_usd` is an estimate from list prices in
-- lib/usage/pricing.ts. Per-user request counts stay in api_usage_events.

CREATE TABLE IF NOT EXISTS public.api_cost_events (
    id BIGSERIAL PRIMARY KEY,
    provider TEXT NOT NULL,
    feature TEXT NOT NULL,
    model TEXT,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    -- Non-token usage: images, characters, credits, emails (see unit_type).
    units NUMERIC NOT NULL DEFAULT 0,
    unit_type TEXT,
    cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
    ok BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_api_cost_events_time
    ON public.api_cost_events (created_at DESC);

ALTER TABLE public.api_cost_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view api cost events" ON public.api_cost_events;
CREATE POLICY "Admins can view api cost events"
    ON public.api_cost_events FOR SELECT
    USING (public.is_admin_check());

GRANT SELECT ON public.api_cost_events TO authenticated;
GRANT ALL ON public.api_cost_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.api_cost_events_id_seq TO service_role;

-- Daily rollup so the dashboard never has to page through raw rows.
CREATE OR REPLACE FUNCTION public.admin_api_cost_summary(p_since TIMESTAMPTZ)
RETURNS TABLE (
    day DATE,
    provider TEXT,
    feature TEXT,
    model TEXT,
    unit_type TEXT,
    calls BIGINT,
    failures BIGINT,
    input_tokens BIGINT,
    output_tokens BIGINT,
    units NUMERIC,
    cost_usd NUMERIC
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT
        (created_at AT TIME ZONE 'UTC')::date AS day,
        provider,
        feature,
        model,
        unit_type,
        count(*) AS calls,
        count(*) FILTER (WHERE NOT ok) AS failures,
        COALESCE(sum(input_tokens), 0)::bigint AS input_tokens,
        COALESCE(sum(output_tokens), 0)::bigint AS output_tokens,
        COALESCE(sum(units), 0) AS units,
        COALESCE(sum(cost_usd), 0) AS cost_usd
    FROM public.api_cost_events
    WHERE created_at >= p_since
    GROUP BY 1, 2, 3, 4, 5
    ORDER BY 1;
$$;

-- Requests per user from the rate-limit log (api_usage_events).
CREATE OR REPLACE FUNCTION public.admin_api_usage_by_user(p_since TIMESTAMPTZ, p_limit INTEGER DEFAULT 10)
RETURNS TABLE (
    user_id UUID,
    username TEXT,
    requests BIGINT,
    last_request TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT e.user_id, p.username, count(*) AS requests, max(e.created_at) AS last_request
    FROM public.api_usage_events e
    LEFT JOIN public.profiles p ON p.id = e.user_id
    WHERE e.created_at >= p_since
    GROUP BY e.user_id, p.username
    ORDER BY requests DESC
    LIMIT LEAST(GREATEST(p_limit, 1), 100);
$$;

-- Dashboard reads go through the service role only.
REVOKE ALL ON FUNCTION public.admin_api_cost_summary(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_api_usage_by_user(TIMESTAMPTZ, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_api_cost_summary(TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_api_usage_by_user(TIMESTAMPTZ, INTEGER) TO service_role;
