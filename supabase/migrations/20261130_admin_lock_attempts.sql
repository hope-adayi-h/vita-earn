-- Migration: compteur persistant anti-brute-force pour /admin/lock
-- Protège /admin/lock en environnement serverless (Netlify) : 5 échecs => blocage 15 min.
-- RLS activée sans politique publique : accès exclusif via service_role.

CREATE TABLE IF NOT EXISTS public.admin_lock_attempts (
  identifier TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_lock_attempts ENABLE ROW LEVEL SECURITY;
