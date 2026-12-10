-- Ephemeral Guest Workspaces with automatic 7-day inactivity cleanup
-- Allows trying MEMORYA immediately without registration, syncing progress,
-- and migrating cleanly when the guest creates a permanent account.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.guest_workspaces (
  guest_id UUID PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guest_workspaces_last_active
  ON public.guest_workspaces (last_active_at);

ALTER TABLE public.guest_workspaces ENABLE ROW LEVEL SECURITY;

-- Zero direct table access policies: all operations go exclusively through
-- strict secret-verified SECURITY DEFINER RPC functions below.

CREATE OR REPLACE FUNCTION public.purge_expired_guest_workspaces()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INTEGER := 0;
BEGIN
  DELETE FROM public.guest_workspaces
  WHERE last_active_at < now() - INTERVAL '7 days';

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_guest_workspaces() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.purge_expired_guest_workspaces() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_guest_workspace(
  p_guest_id UUID,
  p_secret TEXT,
  p_payload JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
  v_existing_hash TEXT;
BEGIN
  IF p_guest_id IS NULL OR p_secret IS NULL OR length(trim(p_secret)) < 16 THEN
    RETURN false;
  END IF;

  -- Clean up guests inactive for > 7 days automatically
  DELETE FROM public.guest_workspaces
  WHERE last_active_at < now() - INTERVAL '7 days';

  v_hash := encode(digest(p_secret, 'sha256'), 'hex');

  SELECT secret_hash INTO v_existing_hash
  FROM public.guest_workspaces
  WHERE guest_id = p_guest_id;

  IF NOT FOUND THEN
    INSERT INTO public.guest_workspaces (guest_id, secret_hash, payload, last_active_at)
    VALUES (p_guest_id, v_hash, COALESCE(p_payload, '{}'::jsonb), now());
    RETURN true;
  END IF;

  IF v_existing_hash <> v_hash THEN
    RETURN false;
  END IF;

  UPDATE public.guest_workspaces
  SET
    payload = COALESCE(p_payload, '{}'::jsonb),
    last_active_at = now()
  WHERE guest_id = p_guest_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.save_guest_workspace(UUID, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_guest_workspace(UUID, TEXT, JSONB) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.load_guest_workspace(
  p_guest_id UUID,
  p_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
  v_row RECORD;
BEGIN
  IF p_guest_id IS NULL OR p_secret IS NULL OR length(trim(p_secret)) < 16 THEN
    RETURN NULL;
  END IF;

  -- Clean up stale (>7d) workspaces on read
  DELETE FROM public.guest_workspaces
  WHERE last_active_at < now() - INTERVAL '7 days';

  v_hash := encode(digest(p_secret, 'sha256'), 'hex');

  SELECT guest_id, secret_hash, payload
  INTO v_row
  FROM public.guest_workspaces
  WHERE guest_id = p_guest_id;

  IF NOT FOUND OR v_row.secret_hash <> v_hash THEN
    RETURN NULL;
  END IF;

  UPDATE public.guest_workspaces
  SET last_active_at = now()
  WHERE guest_id = p_guest_id;

  RETURN v_row.payload;
END;
$$;

REVOKE ALL ON FUNCTION public.load_guest_workspace(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.load_guest_workspace(UUID, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.delete_guest_workspace(
  p_guest_id UUID,
  p_secret TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
  v_deleted INTEGER := 0;
BEGIN
  IF p_guest_id IS NULL OR p_secret IS NULL THEN
    RETURN false;
  END IF;

  v_hash := encode(digest(p_secret, 'sha256'), 'hex');

  DELETE FROM public.guest_workspaces
  WHERE guest_id = p_guest_id AND secret_hash = v_hash;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_guest_workspace(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_guest_workspace(UUID, TEXT) TO anon, authenticated;
