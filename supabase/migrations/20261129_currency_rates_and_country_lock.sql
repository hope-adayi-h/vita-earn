-- ==============================================================================
-- Vita Earn — Migration : Devises par pays (affichage) & verrouillage du pays
-- RÈGLE : Les montants stockés, SasPay et les calculs restent tous en FCFA (XOF).
--         Seul l'affichage utilisateur est converti via ces taux fixes.
-- ==============================================================================

-- 1. S'assurer que la colonne country existe sur profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'TG';

-- 2. Table des taux de change fixes par pays (modifiable uniquement par l'admin)
CREATE TABLE IF NOT EXISTS public.country_currency_rates (
  country_code TEXT PRIMARY KEY,
  country_name TEXT NOT NULL,
  currency_code TEXT NOT NULL,
  currency_symbol TEXT NOT NULL,
  rate_from_fcfa NUMERIC(18, 6) NOT NULL DEFAULT 1.0 CHECK (rate_from_fcfa > 0),
  decimals INT NOT NULL DEFAULT 0 CHECK (decimals >= 0 AND decimals <= 4),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.country_currency_rates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture publique des taux de devises" ON public.country_currency_rates;
CREATE POLICY "Lecture publique des taux de devises"
  ON public.country_currency_rates FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Seuls les admins modifient les taux de devises" ON public.country_currency_rates;
CREATE POLICY "Seuls les admins modifient les taux de devises"
  ON public.country_currency_rates FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- 3. Initialisation avec tous les pays existants (zone FCFA = taux 1, symbole FCFA)
INSERT INTO public.country_currency_rates (country_code, country_name, currency_code, currency_symbol, rate_from_fcfa, decimals)
VALUES
  ('TG', 'Togo', 'XOF', 'FCFA', 1.0, 0),
  ('BJ', 'Bénin', 'XOF', 'FCFA', 1.0, 0),
  ('BF', 'Burkina Faso', 'XOF', 'FCFA', 1.0, 0),
  ('CI', 'Côte d''Ivoire', 'XOF', 'FCFA', 1.0, 0),
  ('ML', 'Mali', 'XOF', 'FCFA', 1.0, 0),
  ('NE', 'Niger', 'XOF', 'FCFA', 1.0, 0),
  ('SN', 'Sénégal', 'XOF', 'FCFA', 1.0, 0),
  ('CM', 'Cameroun', 'XAF', 'FCFA', 1.0, 0),
  ('CG', 'Congo-Brazzaville', 'XAF', 'FCFA', 1.0, 0),
  ('GA', 'Gabon', 'XAF', 'FCFA', 1.0, 0),
  ('TD', 'Tchad', 'XAF', 'FCFA', 1.0, 0),
  ('CD', 'Congo-Kinshasa (RDC)', 'CDF', 'FC', 4.650000, 0),
  ('XC', 'RDC (USD)', 'USD', '$', 0.001650, 2),
  ('XY', 'Crypto (USDT / Stablecoin)', 'USD', '$', 0.001650, 2),
  ('XX', 'International (Carte Bancaire)', 'USD', '$', 0.001650, 2),
  ('GH', 'Ghana', 'GHS', 'GH₵', 0.025000, 2),
  ('GN', 'Guinée', 'GNF', 'FG', 14.200000, 0),
  ('KE', 'Kenya', 'KES', 'KSh', 0.215000, 2),
  ('MW', 'Malawi', 'MWK', 'MK', 2.880000, 2),
  ('MZ', 'Mozambique', 'MZN', 'MT', 0.105000, 2),
  ('NG', 'Nigéria', 'NGN', '₦', 2.650000, 2),
  ('UG', 'Ouganda', 'UGX', 'USh', 6.100000, 0),
  ('RW', 'Rwanda', 'RWF', 'FRw', 2.250000, 0),
  ('SL', 'Sierra Leone', 'SLE', 'Le', 0.037000, 2),
  ('TZ', 'Tanzanie', 'TZS', 'TSh', 4.350000, 0),
  ('ZM', 'Zambie', 'ZMW', 'ZK', 0.044000, 2)
ON CONFLICT (country_code) DO NOTHING;

-- 4. Verrouillage strict : un utilisateur normal ne peut jamais modifier son propre pays
CREATE OR REPLACE FUNCTION public.prevent_non_admin_profile_sensitive_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_is_admin BOOLEAN := FALSE;
BEGIN
  -- Autoriser les opérations serveur (service_role) lorsque auth.uid() est NULL
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Vérifier si l'appelant est admin
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    IF NEW.country IS DISTINCT FROM OLD.country THEN
      RAISE EXCEPTION 'Modification du pays interdite après inscription.';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Modification du rôle interdite.';
    END IF;
    IF NEW.is_activated IS DISTINCT FROM OLD.is_activated THEN
      RAISE EXCEPTION 'Modification du statut d''activation interdite.';
    END IF;
    IF NEW.kyc_status IS DISTINCT FROM OLD.kyc_status THEN
      RAISE EXCEPTION 'Modification du statut KYC interdite.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_protect_sensitive_fields ON public.profiles;
CREATE TRIGGER trg_profiles_protect_sensitive_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_non_admin_profile_sensitive_changes();
