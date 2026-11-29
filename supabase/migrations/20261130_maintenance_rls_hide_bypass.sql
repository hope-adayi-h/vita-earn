-- Migration: masquer bypass_user_ids de la lecture publique sur maintenance_settings
-- À exécuter APRÈS le déploiement du code (middleware.ts et maintenance-store.ts utilisent service_role).

-- 1. Supprimer la politique de lecture publique complète qui exposait bypass_user_ids
DROP POLICY IF EXISTS "maintenance_public_read" ON public.maintenance_settings;

-- 2. Vue publique exposant uniquement les champs non sensibles (sans bypass_user_ids)
CREATE OR REPLACE VIEW public.maintenance_public_status AS
SELECT
  id,
  is_active,
  reopening_at,
  title,
  message
FROM public.maintenance_settings
WHERE id = 1;

GRANT SELECT ON public.maintenance_public_status TO anon, authenticated;
