-- Migration: maintenance_settings
-- Table singleton pour gérer le mode maintenance de la plateforme

CREATE TABLE IF NOT EXISTS public.maintenance_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  reopening_at TIMESTAMPTZ,
  title TEXT NOT NULL DEFAULT 'Maintenance en cours',
  message TEXT NOT NULL DEFAULT 'Le site est temporairement indisponible. Merci de revenir bientôt.',
  bypass_user_ids TEXT[] NOT NULL DEFAULT '{}'
);

-- Contrainte : la clé primaire ne peut valoir que 1 (table singleton)
ALTER TABLE public.maintenance_settings
  ADD CONSTRAINT maintenance_settings_singleton CHECK (id = 1);

-- Ligne unique initialisée
INSERT INTO public.maintenance_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- RLS activée
ALTER TABLE public.maintenance_settings ENABLE ROW LEVEL SECURITY;

-- Lecture publique : seuls title, message, is_active, reopening_at sont utiles côté client
-- La politique retourne la ligne complète mais c'est le code serveur qui filtre les champs exposés
CREATE POLICY "maintenance_public_read" ON public.maintenance_settings
  FOR SELECT USING (true);

-- Écriture : uniquement via service_role (jamais depuis le client)
-- (Pas de policy INSERT/UPDATE/DELETE publique => seul service_role peut écrire)
